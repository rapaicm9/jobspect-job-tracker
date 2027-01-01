using System.Net;
using Jobspect.IntegrationTests.Infrastructure;
using Jobspect.SharedKernel;
using Shouldly;

namespace Jobspect.IntegrationTests;

/// <summary>
/// Ordering the application list by the next thing with a date on it, against real
/// PostgreSQL.
/// <para>
/// No column holds that date. It is the soonest of a pending interview, a posting
/// that is still open and an offer waiting for an answer, and which of the three
/// apply depends on the stage - so these pin what counts as much as what comes first.
/// </para>
/// <para>
/// The host runs on the real clock, so every date here is a number of days from
/// today, and none is today itself: a run that crossed midnight would move it into
/// the past.
/// </para>
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class NextDateSortTests(ApiFixture fixture)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private readonly HttpClient _client = fixture.CreateClient();

    [Fact]
    public async Task Interviews_closing_dates_and_decisions_share_one_order()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await AddAsync(tokens, "Closes in 6", closesIn: 6);
        await AddAsync(tokens, "Nothing");
        await WithInterviewAsync(tokens, "Interview in 4", DaysAhead(4));
        await WithDecisionAsync(tokens, "Decide in 5", 5);
        await AddAsync(tokens, "Closes in 3", closesIn: 3);

        (await RolesAsync(tokens, "asc"))
            .ShouldBe(["Closes in 3", "Interview in 4", "Decide in 5", "Closes in 6", "Nothing"]);

        // Nothing ahead is not the furthest ahead, so those rows stay at the end.
        (await RolesAsync(tokens, "desc"))
            .ShouldBe(["Closes in 6", "Decide in 5", "Interview in 4", "Closes in 3", "Nothing"]);
    }

    [Fact]
    public async Task A_date_counts_only_in_the_stage_that_gives_it_meaning()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);

        // Moved on, so when the posting closes no longer matters, though the row
        // still carries it.
        var answered = await AddAsync(tokens, "Answered", closesIn: 2, appliedDate: "2026-07-01");
        await MoveAsync(tokens, answered.Id, "Screening");

        // Stepped back out of Offer, which keeps the decision date the same way.
        var stepped = await WithDecisionAsync(tokens, "Stepped back", 2, appliedDate: "2026-07-02");
        await MoveAsync(tokens, stepped, "Interview");

        await AddAsync(tokens, "Closes in 9", closesIn: 9);

        (await RolesAsync(tokens, "asc")).ShouldBe(["Closes in 9", "Stepped back", "Answered"]);
    }

    [Fact]
    public async Task A_date_that_has_gone_is_not_next_unless_something_is_still_owed()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await AddAsync(tokens, "Closed", closesIn: -5, appliedDate: "2026-07-01");
        await WithInterviewAsync(tokens, "Interviewed", DaysAhead(-5), appliedDate: "2026-07-02");
        await AddAsync(tokens, "Closes in 3", closesIn: 3);
        await WithDecisionAsync(tokens, "Decision overdue", -2);

        (await RolesAsync(tokens, "asc"))
            .ShouldBe(["Interviewed", "Decision overdue", "Closes in 3", "Closed"]);
        (await RolesAsync(tokens, "desc"))
            .ShouldBe(["Closes in 3", "Decision overdue", "Interviewed", "Closed"]);
    }

    [Fact]
    public async Task An_interview_keeps_its_place_for_a_week_and_stays_on_the_row_after_it()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await WithInterviewAsync(tokens, "Long ago", DaysAhead(-9), appliedDate: "2026-07-01");
        await WithInterviewAsync(tokens, "Lately", DaysAhead(-6), appliedDate: "2026-07-02");
        await WithInterviewAsync(tokens, "Soon", DaysAhead(2));
        await AddAsync(tokens, "Undated", appliedDate: "2026-07-03");

        (await RolesAsync(tokens, "asc")).ShouldBe(["Lately", "Soon", "Undated", "Long ago"]);

        var last = (await RowsAsync(tokens)).ToDictionary(row => row.Role, row => row.LastInterview?.ScheduledAt);
        last["Lately"].ShouldBe(DaysAhead(-6));
        last["Long ago"].ShouldBe(DaysAhead(-9));
        last["Soon"].ShouldBeNull();
        last["Undated"].ShouldBeNull();
    }

    [Theory]
    [InlineData("recorded")]
    [InlineData("moved on")]
    [InlineData("closed")]
    [InlineData("another ahead")]
    [InlineData("a later one recorded")]
    public async Task An_interview_that_has_been_is_settled_by(string what)
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var id = await WithInterviewAsync(tokens, "Settled", DaysAhead(-4), appliedDate: "2026-07-01");
        var round = (await (await _client.ListInterviewsAsync(tokens.AccessToken, id)).ReadInterviewListAsync()).Single();

        (await RowsAsync(tokens)).Single().LastInterview.ShouldNotBeNull();

        switch (what)
        {
            case "recorded":
                await RecordAsync(tokens, id, round.Id, DaysAhead(-4), "passed");
                break;
            case "moved on":
                await MoveAsync(tokens, id, "Offer");
                break;
            case "closed":
                await MoveAsync(tokens, id, "Rejected");
                break;
            case "another ahead":
                await InterviewAsync(tokens, id, DaysAhead(6), "onsite");
                break;
            default:
                var later = await InterviewAsync(tokens, id, DaysAhead(-2), "onsite");
                await RecordAsync(tokens, id, later.Id, DaysAhead(-2), "passed");
                break;
        }

        (await RowsAsync(tokens)).Single().LastInterview.ShouldBeNull();

        // And in the order, where only the round still ahead has a date to give.
        await AddAsync(tokens, "Closes in 3", closesIn: 3);
        (await RolesAsync(tokens, "asc")).ShouldBe(["Closes in 3", "Settled"]);
    }

    [Fact]
    public async Task A_cancelled_round_and_a_move_taken_back_settle_nothing()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var id = await WithInterviewAsync(tokens, "Interviewed", DaysAhead(-4), appliedDate: "2026-07-01");
        var cancelled = await InterviewAsync(tokens, id, DaysAhead(-2), "onsite");
        await RecordAsync(tokens, id, cancelled.Id, DaysAhead(-2), "cancelled");
        await MoveAsync(tokens, id, "Rejected");
        await MoveAsync(tokens, id, "Applied");
        await AddAsync(tokens, "Closes in 3", closesIn: 3);

        (await RolesAsync(tokens, "asc")).ShouldBe(["Interviewed", "Closes in 3"]);
        var last = (await RowsAsync(tokens)).Single(row => row.Role == "Interviewed").LastInterview;
        last.ShouldNotBeNull();
        last.ScheduledAt.ShouldBe(DaysAhead(-4));
        last.Type.ShouldBe("Technical");
    }

    [Fact]
    public async Task Closing_an_application_takes_its_dates_out_of_the_order()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var closed = await WithInterviewAsync(tokens, "Rejected", DaysAhead(1), appliedDate: "2026-07-01");
        await MoveAsync(tokens, closed, "Rejected");
        await AddAsync(tokens, "Closes in 9", closesIn: 9);

        (await RolesAsync(tokens, "asc")).ShouldBe(["Closes in 9", "Rejected"]);
        (await RowsAsync(tokens)).Single(row => row.Role == "Rejected").NextInterview.ShouldBeNull();
    }

    [Fact]
    public async Task Rows_with_nothing_ahead_are_newest_applied_first_whichever_way_the_dates_run()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await AddAsync(tokens, "Middle", appliedDate: "2026-07-15");
        await AddAsync(tokens, "Newest", appliedDate: "2026-07-20");
        await AddAsync(tokens, "Oldest", appliedDate: "2026-07-10");

        (await RolesAsync(tokens, "asc")).ShouldBe(["Newest", "Middle", "Oldest"]);
        (await RolesAsync(tokens, "desc")).ShouldBe(["Newest", "Middle", "Oldest"]);
    }

    [Theory]
    [InlineData("asc")]
    [InlineData("desc")]
    public async Task Open_rows_with_nothing_ahead_come_before_closed_ones(string direction)
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await AddAsync(tokens, "Open, older", appliedDate: "2026-07-10");
        await AddAsync(tokens, "Open, newer", appliedDate: "2026-07-14");
        foreach (var (role, applied) in new[] { ("Closed, older", "2026-07-12"), ("Closed, newer", "2026-07-20") })
        {
            await MoveAsync(tokens, (await AddAsync(tokens, role, appliedDate: applied)).Id, "Rejected");
        }

        string[] expected = ["Open, newer", "Open, older", "Closed, newer", "Closed, older"];
        (await RolesAsync(tokens, direction)).ShouldBe(expected);
        (await WalkAsync(tokens, direction)).ShouldBe(expected);
    }

    [Theory]
    [InlineData("asc")]
    [InlineData("desc")]
    public async Task Every_page_boundary_repeats_nothing_and_drops_nothing(string direction)
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);

        // Two level on the date and apart on the applied date, two level on both, one
        // alone, and the same again with nothing ahead of them.
        await AddAsync(tokens, "A", closesIn: 3, appliedDate: "2026-07-10");
        await AddAsync(tokens, "B", closesIn: 3, appliedDate: "2026-07-12");
        await AddAsync(tokens, "C", closesIn: 3, appliedDate: "2026-07-12");
        await WithInterviewAsync(tokens, "D", DaysAhead(6));
        await AddAsync(tokens, "E", appliedDate: "2026-07-10");
        await AddAsync(tokens, "F", appliedDate: "2026-07-12");
        await AddAsync(tokens, "G", appliedDate: "2026-07-12");

        var whole = await RolesAsync(tokens, direction);
        whole.ShouldBe(direction is "asc"
            ? ["C", "B", "A", "D", "G", "F", "E"]
            : ["D", "C", "B", "A", "G", "F", "E"]);

        (await WalkAsync(tokens, direction)).ShouldBe(whole);
    }

    [Fact]
    public async Task A_day_ends_where_the_account_is()
    {
        // Thirteen hours or so ahead of UTC, so the end of the day there and here are
        // more than half a day apart.
        const string zoneId = "Pacific/Auckland";
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct, zoneId);
        var zone = TimeZoneInfo.FindSystemTimeZoneById(zoneId);

        var closes = LocalDate.TodayIn(DateTimeOffset.UtcNow, zoneId).AddDays(2);
        var morningAfter = closes.AddDays(1).ToDateTime(new TimeOnly(9, 0));

        await WithInterviewAsync(
            tokens,
            "The morning after",
            new DateTimeOffset(morningAfter, zone.GetUtcOffset(morningAfter)).ToUniversalTime());
        await AddAsync(tokens, "Closes the day before", closes: closes);

        (await RolesAsync(tokens, "asc")).ShouldBe(["Closes the day before", "The morning after"]);
    }

    [Fact]
    public async Task Composes_with_the_filters()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await AddAsync(tokens, "Designer", closesIn: 2);
        await AddAsync(tokens, "Engineer, later", closesIn: 5);
        await AddAsync(tokens, "Engineer, sooner", closesIn: 3);
        await WithInterviewAsync(tokens, "Engineer, interviewing", DaysAhead(1), stage: "Interview");

        var rows = await (await _client.ListApplicationsAsync(
                tokens.AccessToken,
                sortBy: "nextDate",
                sortDirection: "asc",
                matching: "engineer",
                stages: ["Applied"]))
            .ReadApplicationListAsync();

        rows.Select(row => row.Role).ShouldBe(["Engineer, sooner", "Engineer, later"]);
    }

    [Fact]
    public async Task A_cursor_does_not_cross_into_or_out_of_this_order()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await AddAsync(tokens, "One", closesIn: 2);
        await AddAsync(tokens, "Two", closesIn: 3);

        var next = await CursorAsync(tokens, "nextDate", "asc");
        var deadline = await CursorAsync(tokens, "applicationDeadline", "asc");

        foreach (var (cursor, sortBy, direction) in new[]
        {
            (next, "applicationDeadline", "asc"),
            (next, "nextDate", "desc"),
            (deadline, "nextDate", "asc"),
        })
        {
            await (await _client.ListApplicationsAsync(
                    tokens.AccessToken, cursor: cursor, sortBy: sortBy, sortDirection: direction))
                .ShouldBeProblemAsync(422, "cursor.sort_mismatch");
        }
    }

    [Fact]
    public async Task A_row_carries_the_soonest_interview_still_pending_and_ahead()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var id = await WithInterviewAsync(tokens, "Engineer", DaysAhead(9), type: "onsite");
        await InterviewAsync(tokens, id, DaysAhead(-3), "phoneScreen");
        await InterviewAsync(tokens, id, DaysAhead(5), "technical");
        var cancelled = await InterviewAsync(tokens, id, DaysAhead(2), "hrInterview");
        (await _client.UpdateInterviewAsync(tokens.AccessToken, id, cancelled.Id, new
        {
            scheduledAt = DaysAhead(2),
            type = "hrInterview",
            format = "remote",
            outcome = "cancelled",
        })).StatusCode.ShouldBe(HttpStatusCode.OK);

        var next = (await RowsAsync(tokens)).Single().NextInterview;

        next.ShouldNotBeNull();
        next.Type.ShouldBe("Technical");
        next.ScheduledAt.ShouldBe(DaysAhead(5));
    }

    [Fact]
    public async Task Never_reaches_another_users_applications()
    {
        var mine = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var theirs = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        await AddAsync(theirs, "Theirs", closesIn: 1);
        await AddAsync(mine, "Mine", closesIn: 2);

        (await RolesAsync(mine, "asc")).ShouldBe(["Mine"]);
    }

    /// <summary>Whole seconds, so that what comes back equals what was sent.</summary>
    private readonly DateTimeOffset _now =
        DateTimeOffset.FromUnixTimeSeconds(DateTimeOffset.UtcNow.ToUnixTimeSeconds());

    private DateTimeOffset DaysAhead(int days) => _now.AddDays(days);

    private async Task<ApplicationView> AddAsync(
        AuthTokens tokens, string role, int? closesIn = null, string? appliedDate = null, DateOnly? closes = null) =>
        await (await _client.CreateApplicationAsync(tokens.AccessToken, new
        {
            role,
            appliedDate,
            applicationDeadline = closes ?? (closesIn is { } days ? Day(days) : null),
        })).ReadApplicationAsync();

    private DateOnly? Day(int days) => DateOnly.FromDateTime(_now.UtcDateTime).AddDays(days);

    private async Task<Guid> WithInterviewAsync(
        AuthTokens tokens,
        string role,
        DateTimeOffset at,
        string type = "technical",
        string? appliedDate = null,
        string? stage = null)
    {
        var application = await AddAsync(tokens, role, appliedDate: appliedDate);
        await InterviewAsync(tokens, application.Id, at, type);
        if (stage is not null)
        {
            await MoveAsync(tokens, application.Id, stage);
        }

        return application.Id;
    }

    private async Task<InterviewView> InterviewAsync(AuthTokens tokens, Guid id, DateTimeOffset at, string type) =>
        await (await _client.CreateInterviewAsync(
            tokens.AccessToken, id, new { scheduledAt = at, type, format = "remote" })).ReadInterviewAsync();

    private async Task RecordAsync(AuthTokens tokens, Guid id, Guid interviewId, DateTimeOffset at, string outcome) =>
        (await _client.UpdateInterviewAsync(
            tokens.AccessToken, id, interviewId, new { scheduledAt = at, type = "technical", format = "remote", outcome }))
            .StatusCode.ShouldBe(HttpStatusCode.OK);

    private async Task<Guid> WithDecisionAsync(
        AuthTokens tokens, string role, int decideIn, string? appliedDate = null)
    {
        var application = await AddAsync(tokens, role, appliedDate: appliedDate);
        await MoveAsync(tokens, application.Id, "Offer");
        (await _client.UpdateApplicationAsync(tokens.AccessToken, application.Id, new
        {
            role,
            campaignId = application.CampaignId,
            appliedDate = application.AppliedDate,
            offerDecisionDeadline = Day(decideIn),
        })).StatusCode.ShouldBe(HttpStatusCode.OK);

        return application.Id;
    }

    private async Task MoveAsync(AuthTokens tokens, Guid id, string stage) =>
        (await _client.TransitionApplicationAsync(tokens.AccessToken, id, stage))
            .StatusCode.ShouldBe(HttpStatusCode.OK);

    private async Task<string?> CursorAsync(AuthTokens tokens, string sortBy, string direction) =>
        (await (await _client.ListApplicationsAsync(
            tokens.AccessToken, limit: 1, sortBy: sortBy, sortDirection: direction))
            .ReadPageAsync<ApplicationSummaryView>()).NextCursor.ShouldNotBeNull();

    /// <summary>The same list a row at a time, so that every row is a page boundary.</summary>
    private async Task<IReadOnlyList<string>> WalkAsync(AuthTokens tokens, string direction)
    {
        var walked = new List<string>();
        string? cursor = null;
        do
        {
            var page = await (await _client.ListApplicationsAsync(
                    tokens.AccessToken, limit: 1, cursor: cursor, sortBy: "nextDate", sortDirection: direction))
                .ReadPageAsync<ApplicationSummaryView>();
            walked.AddRange(page.Items.Select(row => row.Role));
            cursor = page.NextCursor;
        }
        while (cursor is not null);

        return walked;
    }

    private async Task<IReadOnlyList<ApplicationSummaryView>> RowsAsync(AuthTokens tokens) =>
        await (await _client.ListApplicationsAsync(tokens.AccessToken)).ReadApplicationListAsync();

    private async Task<IReadOnlyList<string>> RolesAsync(AuthTokens tokens, string direction) =>
        [.. (await (await _client.ListApplicationsAsync(
            tokens.AccessToken, sortBy: "nextDate", sortDirection: direction))
            .ReadApplicationListAsync()).Select(row => row.Role)];
}
