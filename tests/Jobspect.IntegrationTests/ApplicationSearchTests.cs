using Jobspect.IntegrationTests.Infrastructure;
using Shouldly;

namespace Jobspect.IntegrationTests;

/// <summary>
/// Finding applications by what they are called, against real PostgreSQL. The list
/// has two query paths - one LINQ, one written as SQL for a custom-field order - and
/// a narrowing left off either is one the client asked for and silently did not get,
/// so what the match means is asserted on both.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class ApplicationSearchTests(ApiFixture fixture)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private readonly HttpClient _client = fixture.CreateClient();

    [Theory]
    [InlineData("learning", new[] { "Learning Designer" })]
    [InlineData("DESIGN", new[] { "Learning Designer", "Product Designer" })]
    [InlineData("quill", new[] { "Product Designer" })]
    // A word from each, in either order: neither column holds both.
    [InlineData("designer pinepoint", new[] { "Learning Designer" })]
    [InlineData("pinepoint  designer", new[] { "Learning Designer" })]
    [InlineData("designer oakmere", new string[0])]
    [InlineData("ux", new[] { "UX Researcher" })]
    // What a LIKE would read as a wildcard is a character like any other.
    [InlineData("%", new[] { "100% Remote_Lead" })]
    [InlineData("_", new[] { "100% Remote_Lead" })]
    public async Task Finds_every_word_in_the_role_or_the_company(string query, string[] expected)
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await fixture.UnlockProAsync(_client, tokens, Ct);
        var field = await (await _client.CreateCustomFieldAsync(
            tokens.AccessToken, new { label = "Priority", type = "number" })).ReadCustomFieldAsync();

        await CreateAsync(tokens, "Learning Designer", "Pinepoint");
        await CreateAsync(tokens, "Product Designer", "Quillon");
        await CreateAsync(tokens, "UX Researcher", company: null);
        await CreateAsync(tokens, "100% Remote_Lead", "Oakmere");

        (await FoundAsync(tokens, query)).ShouldBe(expected, ignoreOrder: true);
        (await FoundAsync(tokens, query, sortedBy: field.Id)).ShouldBe(expected, ignoreOrder: true);
    }

    [Fact]
    public async Task Never_finds_another_users()
    {
        var mine = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var theirs = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await CreateAsync(theirs, "Frontend Engineer", "Brightloom");

        (await FoundAsync(mine, "frontend")).ShouldBeEmpty();
        (await FoundAsync(mine, "brightloom")).ShouldBeEmpty();
    }

    [Fact]
    public async Task Composes_with_a_stage_and_pages_like_any_other_list()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var first = await CreateAsync(tokens, "Engineer one", "Acme");
        await CreateAsync(tokens, "Engineer two", "Acme");
        await CreateAsync(tokens, "Engineer three", "Acme");
        await CreateAsync(tokens, "Accountant", "Acme");
        await _client.TransitionApplicationAsync(tokens.AccessToken, first.Id, "Rejected");

        var page = await (await _client.ListApplicationsAsync(
            tokens.AccessToken, limit: 1, matching: "engineer", stages: "Applied"))
            .ReadPageAsync<ApplicationSummaryView>();
        var rest = await (await _client.ListApplicationsAsync(
            tokens.AccessToken, limit: 1, cursor: page.NextCursor, matching: "engineer", stages: "Applied"))
            .ReadPageAsync<ApplicationSummaryView>();

        page.Items.Concat(rest.Items).Select(row => row.Role)
            .ShouldBe(["Engineer two", "Engineer three"], ignoreOrder: true);
        rest.NextCursor.ShouldBeNull();
    }

    [Fact]
    public async Task Refuses_a_query_that_asks_for_nothing_or_for_too_much()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);

        foreach (var query in (string[])[string.Empty, "   ", new string('a', 101)])
        {
            await (await _client.ListApplicationsAsync(tokens.AccessToken, matching: query))
                .ShouldBeValidationProblemAsync("query");
        }
    }

    private async Task<IEnumerable<string>> FoundAsync(AuthTokens tokens, string query, Guid? sortedBy = null) =>
        (await (await _client.ListApplicationsAsync(
            tokens.AccessToken, sortCustomFieldId: sortedBy, matching: query)).ReadApplicationListAsync())
            .Select(row => row.Role);

    private async Task<ApplicationView> CreateAsync(AuthTokens tokens, string role, string? company) =>
        await (await _client.CreateApplicationAsync(tokens.AccessToken, new { role, companyName = company }))
            .ReadApplicationAsync();
}
