using System.Net;
using Jobspect.IntegrationTests.Infrastructure;
using Shouldly;

namespace Jobspect.IntegrationTests;

/// <summary>
/// How far along the pipeline an application got, against real PostgreSQL - as a
/// column on every list row and as a filter over the list.
/// <para>
/// For an open application that is its stage. For a closed one it is the stage it was
/// closed from, which the application itself no longer knows and the timeline does,
/// so most of these are about reading the right entry out of a history that has more
/// than one close in it.
/// </para>
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class PipelineStageFilterTests(ApiFixture fixture)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private readonly HttpClient _client = fixture.CreateClient();

    [Theory]
    [InlineData("Applied")]
    [InlineData("Interview", "Interview")]
    [InlineData("Applied", "Rejected")]
    [InlineData("Interview", "Screening", "Interview", "Ghosted")]
    [InlineData("Offer", "Offer", "Accepted")]
    // Corrected afterwards, which is a move between two outcomes.
    [InlineData("Screening", "Screening", "Ghosted", "Rejected")]
    // Reopened and closed again, further on and then further back.
    [InlineData("Interview", "Rejected", "Interview", "Withdrawn")]
    [InlineData("Applied", "Interview", "Rejected", "Applied", "Ghosted")]
    // Reopened and left open.
    [InlineData("Screening", "Interview", "Rejected", "Screening")]
    public async Task A_row_says_how_far_it_got(string expected, params string[] moves)
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await AtAsync(tokens, "Engineer", moves);

        var row = (await (await _client.ListApplicationsAsync(tokens.AccessToken)).ReadApplicationListAsync())
            .Single();
        row.PipelineStage.ShouldBe(expected);

        // The filter and the column are two readings of one fact.
        (await RolesAsync(tokens, [expected])).ShouldBe(["Engineer"]);
        (await RolesAsync(tokens, AllBut(expected))).ShouldBeEmpty();
    }

    [Fact]
    public async Task Finds_those_there_now_and_those_that_ended_there()
    {
        var tokens = await SearchAsync();

        (await RolesAsync(tokens, ["Interview"]))
            .ShouldBe(["At interview", "Rejected at interview"], ignoreOrder: true);
        (await RolesAsync(tokens, ["Applied", "Interview"])).ShouldBe(
            ["At interview", "Rejected at interview", "At applied", "Ghosted at applied"], ignoreOrder: true);
    }

    [Fact]
    public async Task Composes_with_a_stage()
    {
        var tokens = await SearchAsync();

        (await RolesAsync(tokens, ["Interview"], "Rejected", "Ghosted")).ShouldBe(["Rejected at interview"]);
        (await RolesAsync(tokens, ["Interview"], "Interview")).ShouldBe(["At interview"]);
    }

    [Fact]
    public async Task Composes_with_a_custom_field_sort_which_writes_its_own_sql()
    {
        var tokens = await SearchAsync();
        await fixture.UnlockProAsync(_client, tokens, Ct);
        var field = await (await _client.CreateCustomFieldAsync(
            tokens.AccessToken, new { label = "Priority", type = "number" })).ReadCustomFieldAsync();

        var rows = await (await _client.ListApplicationsAsync(
                tokens.AccessToken, sortCustomFieldId: field.Id, pipelineStages: ["Interview"]))
            .ReadApplicationListAsync();

        rows.Select(row => row.Role).ShouldBe(["At interview", "Rejected at interview"], ignoreOrder: true);
        rows.ShouldAllBe(row => row.PipelineStage == "Interview");
    }

    [Theory]
    [InlineData("Wishlist")]
    // A stage, and not one anything gets as far as.
    [InlineData("Rejected")]
    public async Task A_value_that_is_not_on_the_pipeline_is_refused(string value)
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);

        await (await _client.ListApplicationsAsync(tokens.AccessToken, pipelineStages: [value]))
            .ShouldBeValidationProblemAsync("pipelineStage");
    }

    [Fact]
    public async Task Never_reaches_another_users_applications()
    {
        var mine = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var theirs = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await AtAsync(theirs, "Theirs", "Interview", "Rejected");
        await AtAsync(mine, "Mine", "Interview", "Rejected");

        (await RolesAsync(mine, ["Interview"])).ShouldBe(["Mine"]);
    }

    private async Task<AuthTokens> SearchAsync()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await AtAsync(tokens, "At applied");
        await AtAsync(tokens, "Ghosted at applied", "Ghosted");
        await AtAsync(tokens, "At interview", "Interview");
        await AtAsync(tokens, "Rejected at interview", "Interview", "Rejected");
        await AtAsync(tokens, "At offer", "Offer");
        return tokens;
    }

    private async Task AtAsync(AuthTokens tokens, string role, params string[] moves)
    {
        var application = await (await _client.CreateApplicationAsync(tokens.AccessToken, new { role }))
            .ReadApplicationAsync();

        foreach (var stage in moves)
        {
            (await _client.TransitionApplicationAsync(tokens.AccessToken, application.Id, stage))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
        }
    }

    private static string[] AllBut(string stage) =>
        [.. new[] { "Applied", "Screening", "Interview", "Offer" }.Where(other => other != stage)];

    private async Task<IReadOnlyList<string>> RolesAsync(
        AuthTokens tokens, string[] pipelineStages, params string[] stages) =>
        [.. (await (await _client.ListApplicationsAsync(
            tokens.AccessToken, pipelineStages: pipelineStages, stages: stages))
            .ReadApplicationListAsync()).Select(row => row.Role)];
}
