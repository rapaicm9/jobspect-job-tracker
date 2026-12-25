using Jobspect.IntegrationTests.Infrastructure;
using Shouldly;

namespace Jobspect.IntegrationTests;

/// <summary>
/// Asking the application list for particular rows, against real PostgreSQL. It has
/// to narrow on both query paths - the custom-field sort writes its own SQL - and
/// an id is never a way around the ownership check.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class IdFilterTests(ApiFixture fixture)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private readonly HttpClient _client = fixture.CreateClient();

    [Fact]
    public async Task Returns_only_the_applications_named()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var first = await CreateAsync(tokens, "First");
        var second = await CreateAsync(tokens, "Second");
        await CreateAsync(tokens, "Third");

        (await RolesAsync(tokens, first, second, second)).ShouldBe(["First", "Second"], ignoreOrder: true);
    }

    [Fact]
    public async Task Leaves_out_what_the_caller_does_not_have()
    {
        var mine = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var theirs = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var held = await CreateAsync(mine, "Mine");
        var other = await CreateAsync(theirs, "Theirs");

        // Another account's application and one that never existed read the same way.
        (await RolesAsync(mine, held, other, Guid.CreateVersion7())).ShouldBe(["Mine"]);
        (await RolesAsync(mine, other)).ShouldBeEmpty();
    }

    [Fact]
    public async Task Composes_with_a_custom_field_sort_which_writes_its_own_sql()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await fixture.UnlockProAsync(_client, tokens, Ct);
        var field = await (await _client.CreateCustomFieldAsync(
            tokens.AccessToken, new { label = "Priority", type = "number" })).ReadCustomFieldAsync();
        var kept = await CreateAsync(tokens, "Kept");
        await CreateAsync(tokens, "Dropped");

        var rows = await (await _client.ListApplicationsAsync(
            tokens.AccessToken, sortCustomFieldId: field.Id, ids: [kept])).ReadApplicationListAsync();

        rows.Select(row => row.Role).ShouldBe(["Kept"]);
    }

    [Fact]
    public async Task Refuses_more_ids_than_a_page_can_hold()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);

        await (await _client.ListApplicationsAsync(
                tokens.AccessToken, ids: Enumerable.Range(0, 101).Select(_ => Guid.CreateVersion7())))
            .ShouldBeValidationProblemAsync("ids");
    }

    private async Task<Guid> CreateAsync(AuthTokens tokens, string role) =>
        (await (await _client.CreateApplicationAsync(tokens.AccessToken, new { role })).ReadApplicationAsync()).Id;

    private async Task<IEnumerable<string>> RolesAsync(AuthTokens tokens, params Guid[] ids) =>
        (await (await _client.ListApplicationsAsync(tokens.AccessToken, ids: ids)).ReadApplicationListAsync())
            .Select(row => row.Role);
}
