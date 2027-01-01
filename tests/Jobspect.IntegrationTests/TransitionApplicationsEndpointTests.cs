using System.Net;
using System.Net.Http.Json;
using Jobspect.IntegrationTests.Infrastructure;
using Jobspect.Modules.Applications.Contracts;
using Jobspect.Modules.Applications.Domain;
using Jobspect.Modules.Applications.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Shouldly;

namespace Jobspect.IntegrationTests;

/// <summary>
/// <c>POST /api/v1/applications/transitions</c> against a real database: several moves
/// in one request, each answered for itself. The claims: every move that can be made is
/// made whatever becomes of the rest, each goes where its own line says, and one made
/// here leaves the same timeline entry and the same events behind as one made alone.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class TransitionApplicationsEndpointTests(ApiFixture fixture)
{
    private const string Route = "/api/v1/applications/transitions";

    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private readonly HttpClient _client = fixture.CreateClient();

    [Fact]
    public async Task Moves_each_application_to_the_stage_named_for_it()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var first = await AnApplicationAsync(tokens.AccessToken, "Screening");
        var second = await AnApplicationAsync(tokens.AccessToken, "Interview");

        var closed = await ResultsAsync(
            await _client.TransitionApplicationsAsync(tokens.AccessToken, (first, "Ghosted"), (second, "Ghosted")));
        closed.ShouldBe([new(first, "Moved", null), new(second, "Moved", null)]);

        // And back, which is one request as well although they came from two stages.
        await _client.TransitionApplicationsAsync(
            tokens.AccessToken, (first, "Screening"), (second, "Interview"));

        (await StageOfAsync(tokens.AccessToken, first)).ShouldBe("Screening");
        (await StageOfAsync(tokens.AccessToken, second)).ShouldBe("Interview");
    }

    [Fact]
    public async Task Makes_the_moves_it_can_and_says_what_became_of_the_others()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var other = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var open = await AnApplicationAsync(tokens.AccessToken);
        var already = await AnApplicationAsync(tokens.AccessToken, "Ghosted");
        var foreign = await AnApplicationAsync(other.AccessToken);
        var gone = Guid.NewGuid();

        var results = await ResultsAsync(await _client.TransitionApplicationsAsync(
            tokens.AccessToken, (gone, "Ghosted"), (already, "Ghosted"), (foreign, "Ghosted"), (open, "Ghosted")));

        // In the order they were asked for, and somebody else's is one that is not there.
        results.ShouldBe(
        [
            new(gone, "NotFound", $"No application with id {gone} exists."),
            new(already, "Illegal", "An application cannot move from Ghosted to Ghosted."),
            new(foreign, "NotFound", $"No application with id {foreign} exists."),
            new(open, "Moved", null),
        ]);
        (await StageOfAsync(tokens.AccessToken, open)).ShouldBe("Ghosted");
        (await StageOfAsync(other.AccessToken, foreign)).ShouldBe("Applied");
    }

    [Fact]
    public async Task Leaves_the_same_entry_and_events_as_a_move_made_alone()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var alone = await AnApplicationAsync(tokens.AccessToken);
        var together = await AnApplicationAsync(tokens.AccessToken);
        var refused = await AnApplicationAsync(tokens.AccessToken);

        await _client.TransitionApplicationAsync(tokens.AccessToken, alone, "Rejected");
        await _client.TransitionApplicationsAsync(
            tokens.AccessToken, (together, "Rejected"), (refused, "Accepted"));

        var events = await EventsOfAsync(together);
        events.ShouldBe(await EventsOfAsync(alone));
        events.ShouldContain(ApplicationReachedTerminal.EventType);
        (await EventsOfAsync(refused)).ShouldBe([ApplicationSubmitted.EventType]);

        (await MovesOfAsync(together)).ShouldBe([(Stage.Applied, Stage.Rejected, TransitionKind.Terminal)]);
        (await MovesOfAsync(refused)).ShouldBeEmpty();
    }

    [Fact]
    public async Task Answers_a_retry_with_what_it_answered_the_first_time()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var id = await AnApplicationAsync(tokens.AccessToken);
        var body = new { moves = new[] { new { applicationId = id, targetStage = "Withdrawn" } } };
        var key = Guid.NewGuid().ToString();

        var first = await _client.SendWithKeyAsync(HttpMethod.Post, Route, tokens.AccessToken, body, key);
        var second = await _client.SendWithKeyAsync(HttpMethod.Post, Route, tokens.AccessToken, body, key);

        // Without the key the second would say that it could not be moved, which is no
        // answer to somebody whose connection dropped.
        (await ResultsAsync(first)).ShouldBe([new(id, "Moved", null)]);
        (await ResultsAsync(second)).ShouldBe([new(id, "Moved", null)]);
        (await MovesOfAsync(id)).ShouldHaveSingleItem();
    }

    [Fact]
    public async Task Takes_as_many_as_a_page_of_the_list_and_no_more()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var moves = Enumerable.Range(0, 101).Select(_ => (Guid.NewGuid(), "Ghosted")).ToArray();

        var full = await _client.TransitionApplicationsAsync(tokens.AccessToken, moves[..100]);
        (await ResultsAsync(full)).Count.ShouldBe(100);

        var over = await _client.TransitionApplicationsAsync(tokens.AccessToken, moves);
        await over.ShouldBeValidationProblemAsync("moves");
    }

    public static TheoryData<string> Unreadable =>
    [
        """{}""",
        """{ "moves": null }""",
        """{ "moves": [] }""",
        """{ "moves": [null] }""",
        """{ "moves": [{ "targetStage": "Ghosted" }] }""",
        """{ "moves": [{ "applicationId": "019c0000-0000-7000-8000-000000000001" }] }""",
        """{ "moves": [{ "applicationId": "019c0000-0000-7000-8000-000000000001", "targetStage": "Banana" }] }""",
        """
        { "moves": [
            { "applicationId": "019c0000-0000-7000-8000-000000000001", "targetStage": "Ghosted" },
            { "applicationId": "019c0000-0000-7000-8000-000000000001", "targetStage": "Rejected" }
        ] }
        """,
    ];

    [Theory]
    [MemberData(nameof(Unreadable))]
    public async Task Refuses_a_request_that_is_not_a_list_of_moves(string body)
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);

        var response = await _client.SendContentWithKeyAsync(
            HttpMethod.Post,
            Route,
            tokens.AccessToken,
            new StringContent(body, System.Text.Encoding.UTF8, "application/json"),
            idempotencyKey: null);

        await response.ShouldBeValidationProblemAsync("moves");
    }

    [Fact]
    public async Task Moves_nothing_when_one_of_them_cannot_be_read()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var fine = await AnApplicationAsync(tokens.AccessToken);
        var misnamed = await AnApplicationAsync(tokens.AccessToken);

        var response = await _client.TransitionApplicationsAsync(
            tokens.AccessToken, (fine, "Ghosted"), (misnamed, "Banana"));

        await response.ShouldBeValidationProblemAsync("moves");
        (await StageOfAsync(tokens.AccessToken, fine)).ShouldBe("Applied");
    }

    [Fact]
    public async Task Requires_authentication()
    {
        var response = await _client.TransitionApplicationsAsync(accessToken: null, (Guid.NewGuid(), "Ghosted"));

        response.StatusCode.ShouldBe(HttpStatusCode.Unauthorized);
    }

    private async Task<Guid> AnApplicationAsync(string? accessToken, string stage = "Applied")
    {
        var created = await (await _client.CreateApplicationAsync(
            accessToken, new { role = "Backend Engineer" })).ReadApplicationAsync();

        if (stage != "Applied")
        {
            (await _client.TransitionApplicationAsync(accessToken, created.Id, stage))
                .StatusCode.ShouldBe(HttpStatusCode.OK);
        }

        return created.Id;
    }

    private async Task<string> StageOfAsync(string? accessToken, Guid id) =>
        (await (await _client.GetApplicationAsync(accessToken, id)).ReadApplicationAsync()).Stage;

    private async Task<IReadOnlyList<string>> EventsOfAsync(Guid id) =>
        [.. (await fixture.EventTypesForAsync(id, Ct)).Order(StringComparer.Ordinal)];

    private async Task<IReadOnlyList<(Stage?, Stage?, TransitionKind?)>> MovesOfAsync(Guid id)
    {
        using var scope = fixture.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationsDbContext>();
        var moves = await db.ActivityLog
            .Where(entry => entry.ApplicationId == id && entry.Kind == ActivityKind.StageChanged)
            .OrderBy(entry => entry.CreatedAt)
            .ToListAsync(Ct);

        return [.. moves.Select(entry => (entry.FromStage, entry.ToStage, entry.TransitionKind))];
    }

    private static async Task<IReadOnlyList<MoveView>> ResultsAsync(HttpResponseMessage response)
    {
        response.StatusCode.ShouldBe(HttpStatusCode.OK);

        return (await response.Content.ReadFromJsonAsync<MovesView>(Ct))!.Results;
    }

    private sealed record MovesView(IReadOnlyList<MoveView> Results);

    private sealed record MoveView(Guid ApplicationId, string Outcome, string? Detail);
}
