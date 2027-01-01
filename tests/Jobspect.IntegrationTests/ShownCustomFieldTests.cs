using System.Net;
using Jobspect.IntegrationTests.Infrastructure;
using Jobspect.SharedKernel;
using Shouldly;

namespace Jobspect.IntegrationTests;

/// <summary>
/// Asking for custom-field answers with the rows of the application list. A row
/// carries none until a request names the fields, and then it carries those and no
/// others, whichever of the list's three queries found it.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class ShownCustomFieldTests(ApiFixture fixture)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private readonly HttpClient _client = fixture.CreateClient();

    [Theory]
    [InlineData("appliedDate")]
    [InlineData("nextDate")]
    [InlineData(null)]
    public async Task A_row_carries_the_answers_asked_for_and_no_others(string? sortBy)
    {
        var tokens = await ProUserAsync();
        var team = await DefineAsync(tokens, "Team", "text");
        var stack = await DefineAsync(tokens, "Stack", "multiSelect", ["Go", "Rust"]);
        var priority = await DefineAsync(tokens, "Priority", "number");
        await CreateAsync(tokens, "Answered", (team, "Platform"), (stack, new[] { "Go", "Rust" }), (priority, 3));
        await CreateAsync(tokens, "Silent", (priority, 4));

        var rows = await (await _client.ListApplicationsAsync(
                tokens.AccessToken,
                sortBy: sortBy,
                sortCustomFieldId: sortBy is null ? priority : null,
                sortDirection: "asc",
                shownFields: [team, stack]))
            .ReadApplicationListAsync();

        var answered = rows.Single(row => row.Role == "Answered").CustomFields;
        answered.Keys.ShouldBe([team, stack], ignoreOrder: true);
        answered[team].GetString().ShouldBe("Platform");
        answered[stack].EnumerateArray().Select(each => each.GetString()).ShouldBe(["Go", "Rust"]);
        rows.Single(row => row.Role == "Silent").CustomFields.ShouldBeEmpty();
    }

    [Fact]
    public async Task A_row_carries_none_unless_asked()
    {
        var tokens = await ProUserAsync();
        var team = await DefineAsync(tokens, "Team", "text");
        await CreateAsync(tokens, "Answered", (team, "Platform"));

        (await (await _client.ListApplicationsAsync(tokens.AccessToken)).ReadApplicationListAsync())
            .Single().CustomFields.ShouldBeEmpty();
    }

    [Fact]
    public async Task A_field_the_account_does_not_have_is_left_out()
    {
        var theirs = await ProUserAsync();
        var theirField = await DefineAsync(theirs, "Team", "text");
        var tokens = await ProUserAsync();
        var team = await DefineAsync(tokens, "Team", "text");
        await CreateAsync(tokens, "Answered", (team, "Platform"));

        var row = (await (await _client.ListApplicationsAsync(
            tokens.AccessToken, shownFields: [theirField, team])).ReadApplicationListAsync()).Single();

        row.CustomFields.Keys.ShouldBe([team]);
    }

    [Fact]
    public async Task Losing_the_plan_does_not_take_the_answers_away()
    {
        var tokens = await ProUserAsync();
        var team = await DefineAsync(tokens, "Team", "text");
        await CreateAsync(tokens, "Answered", (team, "Platform"));
        await fixture.SetTierToFreeAsync(UserId.From(tokens.UserId), Ct);

        var response = await _client.ListApplicationsAsync(tokens.AccessToken, shownFields: [team]);

        response.StatusCode.ShouldBe(HttpStatusCode.OK);
        (await response.ReadApplicationListAsync()).Single().CustomFields[team].GetString().ShouldBe("Platform");
    }

    [Fact]
    public async Task More_fields_than_an_account_can_hold_is_refused()
    {
        var tokens = await ProUserAsync();

        await (await _client.ListApplicationsAsync(
                tokens.AccessToken, shownFields: Enumerable.Range(0, 51).Select(_ => Guid.CreateVersion7())))
            .ShouldBeValidationProblemAsync("showCustomFieldId");
    }

    private async Task<AuthTokens> ProUserAsync()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await fixture.UnlockProAsync(_client, tokens, Ct);

        return tokens;
    }

    private async Task<Guid> DefineAsync(AuthTokens tokens, string label, string type, string[]? options = null) =>
        (await (await _client.CreateCustomFieldAsync(tokens.AccessToken, new { label, type, options }))
            .ReadCustomFieldAsync()).Id;

    private async Task CreateAsync(AuthTokens tokens, string role, params (Guid Field, object Value)[] answers) =>
        await (await _client.CreateApplicationAsync(tokens.AccessToken, new
        {
            role,
            customFields = answers.ToDictionary(answer => answer.Field.ToString(), answer => answer.Value),
        })).ReadApplicationAsync();
}
