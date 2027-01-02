using Jobspect.Modules.Analytics.Features.GetInsights;
using Shouldly;

namespace Jobspect.Modules.Analytics.Tests;

/// <summary>
/// What became of the applications that reached each stage: some went further, some
/// are still there, and the rest ended there. Every application has to be exactly
/// one of the three at every stage it reached, so most of these check that the
/// parts add up to the whole.
/// </summary>
public sealed class PipelineProgressTests
{
    private static readonly DateOnly Applied = new(2026, 3, 2);

    private static DateTimeOffset Day(int day) => new(2026, 3, day, 0, 0, 0, TimeSpan.Zero);

    private static ApplicationTimeline Open(
        string stage,
        DateTimeOffset? screening = null,
        DateTimeOffset? interview = null,
        DateTimeOffset? offer = null,
        DateTimeOffset? response = null) =>
        new(Applied, response, screening, interview, offer, null, stage, null, null, null, null);

    private static ApplicationTimeline Closed(
        string from,
        string outcome,
        DateTimeOffset? screening = null,
        DateTimeOffset? interview = null,
        DateTimeOffset? offer = null,
        DateTimeOffset? response = null) =>
        new(Applied, response, screening, interview, offer, Day(30), outcome, outcome, from, null, null);

    private static StageProgressResponse At(string stage, params ApplicationTimeline[] timelines) =>
        PipelineProgress.Of(timelines).Single(progress => progress.Stage == stage);

    private static int EndedAt(StageProgressResponse progress) => progress.Ended.Sum(ended => ended.Count);

    [Fact]
    public void Every_live_stage_is_there_in_order_with_nothing_recorded()
    {
        var progress = PipelineProgress.Of([]);

        progress.Select(stage => stage.Stage).ShouldBe(["Applied", "Screening", "Interview", "Offer"]);
        progress.ShouldAllBe(stage =>
            stage.Reached == 0 && stage.WentFurther == 0 && stage.StillThere == 0 && stage.Ended.Count == 0);
    }

    [Fact]
    public void An_application_still_waiting_has_not_stopped()
    {
        var applied = At("Applied", Open("Applied"), Closed("Applied", "Rejected"), Closed("Applied", "Ghosted"));

        applied.Reached.ShouldBe(3);
        applied.StillThere.ShouldBe(1);
        applied.WentFurther.ShouldBe(0);
        applied.Ended.ShouldBe([new("Ghosted", 1), new("Rejected", 1)]);
    }

    [Fact]
    public void Skipping_a_stage_is_going_further_and_not_stopping()
    {
        var skipped = Open("Interview", interview: Day(9));

        At("Applied", skipped).WentFurther.ShouldBe(1);
        At("Screening", skipped).Reached.ShouldBe(0);
        At("Interview", skipped).StillThere.ShouldBe(1);
    }

    [Fact]
    public void A_closed_application_ended_at_the_stage_it_was_closed_from_and_nowhere_else()
    {
        var closed = Closed("Interview", "Rejected", screening: Day(4), interview: Day(9));

        At("Applied", closed).WentFurther.ShouldBe(1);
        At("Screening", closed).WentFurther.ShouldBe(1);
        At("Interview", closed).Ended.ShouldBe([new("Rejected", 1)]);
        At("Offer", closed).Reached.ShouldBe(0);
    }

    [Fact]
    public void A_stage_it_was_moved_back_out_of_was_not_reached()
    {
        // Open: moved to Interview by mistake and put back.
        var open = Open("Screening", screening: Day(4), interview: Day(5));
        At("Interview", open).Reached.ShouldBe(0);
        At("Screening", open).StillThere.ShouldBe(1);

        // And the same application once it is closed.
        var closed = Closed("Screening", "Rejected", screening: Day(4), interview: Day(5));
        At("Interview", closed).Reached.ShouldBe(0);
        EndedAt(At("Screening", closed)).ShouldBe(1);
    }

    [Fact]
    public void Where_it_is_counts_as_reached_before_the_move_that_took_it_there_arrives()
    {
        At("Interview", Closed("Interview", "Rejected")).Reached.ShouldBe(1);
    }

    [Fact]
    public void The_parts_add_up_to_the_whole_at_every_stage()
    {
        ApplicationTimeline[] search =
        [
            Open("Applied"),
            Open("Screening", screening: Day(4)),
            Open("Offer", screening: Day(4), interview: Day(9), offer: Day(16)),
            Open("Applied", screening: Day(4)),
            Closed("Applied", "Ghosted"),
            Closed("Applied", "Withdrawn", screening: Day(4)),
            Closed("Screening", "Rejected", screening: Day(4)),
            Closed("Interview", "Ghosted", interview: Day(9)),
            Closed("Offer", "Accepted", screening: Day(4), offer: Day(16)),
        ];

        var progress = PipelineProgress.Of(search);

        progress[0].Reached.ShouldBe(search.Length);
        progress.ShouldAllBe(stage => stage.Reached == stage.WentFurther + stage.StillThere + EndedAt(stage));
    }

    [Fact]
    public void An_application_whose_stage_has_not_arrived_is_counted_and_placed_nowhere()
    {
        var unplaced = new ApplicationTimeline(
            Applied, null, null, null, null, null, null, null, null, null, null);
        var applied = At("Applied", unplaced);

        applied.Reached.ShouldBe(1);
        (applied.WentFurther + applied.StillThere + EndedAt(applied)).ShouldBe(0);
    }

    [Fact]
    public void A_reply_taken_back_is_not_a_reply()
    {
        // Moved on by mistake and put back: still waiting to hear anything.
        Open("Applied", screening: Day(4), response: Day(4)).RespondedAt.ShouldBeNull();
        Closed("Applied", "Ghosted", screening: Day(4), response: Day(4)).RespondedAt.ShouldBeNull();

        // A refusal straight from Applied is one.
        Closed("Applied", "Rejected", response: Day(30)).RespondedAt.ShouldBe(Day(30));
        Open("Screening", screening: Day(4), response: Day(4)).RespondedAt.ShouldBe(Day(4));
    }
}
