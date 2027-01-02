using Jobspect.Modules.Analytics.Features.ProjectApplicationFacts;

namespace Jobspect.Modules.Analytics.Features.GetInsights;

/// <summary>
/// Sorts the applications that reached each stage into the ones that went further,
/// the ones still there and the ones that ended there.
/// <para>
/// The difference between two steps of a funnel is not how many stopped between
/// them. It also holds the applications still waiting at the first step and the
/// ones that skipped the second, so a client left to subtract would report both as
/// lost.
/// </para>
/// </summary>
internal static class PipelineProgress
{
    public static StageProgressResponse[] Of(IReadOnlyCollection<ApplicationTimeline> timelines) =>
        [.. PipelineStages.Live.Select(stage => At(stage, timelines))];

    private static StageProgressResponse At(string stage, IReadOnlyCollection<ApplicationTimeline> timelines)
    {
        var order = PipelineStages.Order(stage);
        var reached = timelines.Where(timeline => timeline.HasReached(stage)).ToArray();

        return new StageProgressResponse(
            stage,
            reached.Length,
            reached.Count(timeline =>
                timeline.Position is { } position && PipelineStages.Order(position) > order),
            reached.Count(timeline => timeline.Outcome is null && timeline.Position == stage),
            [.. reached
                .Where(timeline => timeline.Outcome is not null && timeline.Position == stage)
                .GroupBy(timeline => timeline.Outcome!)
                .Select(ended => new StageOutcomeCount(ended.Key, ended.Count()))
                .OrderByDescending(ended => ended.Count)
                .ThenBy(ended => ended.Outcome, StringComparer.Ordinal)]);
    }
}
