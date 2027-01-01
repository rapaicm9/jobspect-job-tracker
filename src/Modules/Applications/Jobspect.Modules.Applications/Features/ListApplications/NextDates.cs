using Jobspect.Modules.Applications.Domain;
using Jobspect.Modules.Applications.Persistence;
using Jobspect.Modules.Identity.Contracts;
using Jobspect.SharedKernel;
using Microsoft.EntityFrameworkCore;
using Npgsql;

namespace Jobspect.Modules.Applications.Features.ListApplications;

/// <summary>One application and the instant its next date falls at, or null when nothing is ahead of it.</summary>
internal sealed record NextDate(Guid Id, DateTimeOffset? NextAt);

/// <summary>
/// The next thing with a date on each of an owner's applications, for ordering the
/// list by it.
/// <para>
/// Three things count, and only while the application is open: a pending interview,
/// the posting's closing date while it is still at <see cref="Stage.Applied"/>, and
/// the decision date while it is at <see cref="Stage.Offer"/>. The other two dates
/// stay on the row after the stage that gave them meaning, so the stage is part of
/// the question. The soonest one still ahead is the answer. An offer whose decision
/// date has gone keeps it, because an answer is still owed; a posting that has
/// closed asks nothing of anybody.
/// </para>
/// <para>
/// An interview that has been keeps its date for a week, unless its result has been
/// recorded, the application has moved on or another round has been arranged. That is
/// when there is something to write down. Waiting longer than that to hear back is
/// ordinary, and every such interview would otherwise stand in front of the next one.
/// </para>
/// </summary>
internal sealed class NextDates(ApplicationsDbContext dbContext, IUserProfileQuery profileQuery)
{
    private const int DaysToRecordAnInterview = 7;

    private const string OpenStages =
        $"'{nameof(Stage.Applied)}', '{nameof(Stage.Screening)}', '{nameof(Stage.Interview)}', '{nameof(Stage.Offer)}'";

    // A date is over at the end of its day, so an interview that day comes first.
    //
    // The end of the day is placed with the offset the account's zone has now rather
    // than by handing PostgreSQL the zone's name. Its zone data is not the host's -
    // Debian ships the older names as a package of their own - and a name it did not
    // know would fail the whole list. What that costs is an hour, across a
    // daylight-saving change, on an interview in the hour around midnight.
    private const string Sql = $"""
        SELECT a.id,
            COALESCE(
                LEAST(
                    (SELECT min(i.scheduled_at) FROM {ApplicationsDbContext.Schema}.interviews AS i
                     WHERE i.application_id = a.id
                         AND i.outcome = '{nameof(InterviewOutcome.Pending)}'
                         AND i.scheduled_at >= @asOf
                         AND a.stage IN ({OpenStages})),
                    CASE WHEN d.due >= @today THEN d.ends_at END),
                CASE WHEN a.stage = '{nameof(Stage.Offer)}' THEN d.ends_at END,
                CASE WHEN a.stage IN ({OpenStages})
                    AND latest.outcome = '{nameof(InterviewOutcome.Pending)}'
                    AND latest.scheduled_at >= @recent
                    AND a.stage = COALESCE(
                        (SELECT e.from_stage FROM {ApplicationsDbContext.Schema}.activity_log AS e
                         WHERE e.application_id = a.id
                             AND e.kind = '{nameof(ActivityKind.StageChanged)}'
                             AND e.created_at > latest.scheduled_at
                         ORDER BY e.created_at, e.id LIMIT 1),
                        a.stage)
                    THEN latest.scheduled_at END) AS next_at
        FROM {ApplicationsDbContext.Schema}.applications AS a
        CROSS JOIN LATERAL (
            SELECT due, (due + 1)::timestamp AT TIME ZONE 'UTC' - @offset AS ends_at
            FROM (SELECT CASE a.stage
                WHEN '{nameof(Stage.Applied)}' THEN a.application_deadline
                WHEN '{nameof(Stage.Offer)}' THEN a.offer_decision_deadline
            END AS due) AS of_stage) AS d
        LEFT JOIN LATERAL (
            SELECT i.scheduled_at, i.outcome FROM {ApplicationsDbContext.Schema}.interviews AS i
            WHERE i.application_id = a.id AND i.outcome <> '{nameof(InterviewOutcome.Cancelled)}'
            ORDER BY i.scheduled_at DESC, i.id DESC LIMIT 1) AS latest ON TRUE
        WHERE a.owner_id = @owner
        """;

    /// <summary>A composable query, one row per application, as things stand at <paramref name="asOf"/>.</summary>
    public async Task<IQueryable<NextDate>> ForAsync(
        UserId ownerId, DateTimeOffset asOf, CancellationToken cancellationToken)
    {
        var timeZoneId = await profileQuery.GetTimezoneAsync(ownerId, cancellationToken);
        var today = LocalDate.TodayIn(asOf, timeZoneId);
        var offset = OffsetIn(asOf, timeZoneId);
        var recent = today.AddDays(-DaysToRecordAnInterview).ToDateTime(TimeOnly.MinValue);

        return dbContext.Database.SqlQueryRaw<NextDate>(
            Sql,
            new NpgsqlParameter("owner", ownerId.Value),
            new NpgsqlParameter("asOf", asOf),
            new NpgsqlParameter("today", today),
            new NpgsqlParameter("offset", offset),
            new NpgsqlParameter("recent", new DateTimeOffset(recent, offset).ToUniversalTime()));
    }

    /// <summary>UTC for a zone the host cannot resolve, as <see cref="LocalDate.TodayIn"/> reads it.</summary>
    private static TimeSpan OffsetIn(DateTimeOffset asOf, string? timeZoneId) =>
        timeZoneId is not null && TimeZoneInfo.TryFindSystemTimeZoneById(timeZoneId, out var zone)
            ? zone.GetUtcOffset(asOf)
            : TimeSpan.Zero;
}
