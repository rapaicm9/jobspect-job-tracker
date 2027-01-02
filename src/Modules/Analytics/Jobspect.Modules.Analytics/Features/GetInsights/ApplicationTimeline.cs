using Jobspect.Modules.Analytics.Features.ProjectApplicationFacts;

namespace Jobspect.Modules.Analytics.Features.GetInsights;

/// <summary>
/// One application's base row, reduced to the facts the paid figures are computed
/// from. Materialised in bulk and then aggregated in memory - see
/// <see cref="GetInsightsHandler"/> for why the work happens here rather than in
/// SQL.
/// </summary>
/// <param name="AppliedDate">
/// Null while the submission has not been delivered yet, which excludes the row
/// from every figure measured from it.
/// </param>
/// <param name="Stage">Where it is now, as the text the event carried.</param>
/// <param name="Outcome">What it ended on, or null while it is open.</param>
/// <param name="ClosedFrom">
/// The stage it was last closed from. Left over from an earlier closure while
/// <paramref name="Outcome"/> is null.
/// </param>
internal sealed record ApplicationTimeline(
    DateOnly? AppliedDate,
    DateTimeOffset? FirstResponseAt,
    DateTimeOffset? ReachedScreeningAt,
    DateTimeOffset? ReachedInterviewAt,
    DateTimeOffset? ReachedOfferAt,
    DateTimeOffset? ClosedAt,
    string? Stage,
    string? Outcome,
    string? ClosedFrom,
    string? Source,
    string? WorkMode)
{
    /// <summary>
    /// When the application was applied for, as an instant.
    /// <para>
    /// The date is the user's own - it is what they said, not when they recorded it
    /// - and a date only means something in a place. Reading it at midnight UTC is
    /// therefore an approximation, and a deliberate one: every figure measured from
    /// it is reported in days, where being out by part of a day cannot change what
    /// the number says.
    /// </para>
    /// </summary>
    public DateTimeOffset? AppliedAt =>
        AppliedDate is { } date ? new DateTimeOffset(date.ToDateTime(TimeOnly.MinValue), TimeSpan.Zero) : null;

    /// <summary>
    /// The live stage it is at, or was closed from. Null while the events that say
    /// so are still on their way, which leaves the reached-at columns as the only
    /// witness there is.
    /// </summary>
    public string? Position =>
        Outcome is not null ? ClosedFrom
        : Stage is not null && PipelineStages.IsLive(Stage) ? Stage
        : null;

    /// <summary>
    /// When it first reached a stage. Null for one it never reached, and for one it
    /// was moved back out of: the column cannot take that back, and the position
    /// can.
    /// </summary>
    public DateTimeOffset? ReachedAt(string stage) =>
        IsBeyondPosition(stage) ? null
        : stage switch
        {
            PipelineStages.Applied => AppliedAt,
            PipelineStages.Screening => ReachedScreeningAt,
            PipelineStages.Interview => ReachedInterviewAt,
            PipelineStages.Offer => ReachedOfferAt,
            _ => null,
        };

    /// <summary>
    /// Whether it got to a stage. Every application was applied for, and the stage
    /// it is at counts even when nothing has said yet when it got there.
    /// </summary>
    public bool HasReached(string stage) =>
        stage == PipelineStages.Applied || stage == Position || ReachedAt(stage) is not null;

    /// <summary>
    /// When the employer first came back. An application put back to Applied has
    /// not heard anything, whatever the move that was taken back said at the time -
    /// unless it was then refused from there, which is an answer of its own.
    /// </summary>
    public DateTimeOffset? RespondedAt =>
        Position == PipelineStages.Applied && (Outcome is null || !PipelineStages.IsResponse(Outcome))
            ? null
            : FirstResponseAt;

    private bool IsBeyondPosition(string stage) =>
        Position is not null && PipelineStages.Order(stage) > PipelineStages.Order(Position);
}
