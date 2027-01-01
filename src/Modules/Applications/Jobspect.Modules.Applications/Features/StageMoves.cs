using Jobspect.Infrastructure.Outbox;
using Jobspect.Modules.Applications.Contracts;
using Jobspect.Modules.Applications.Domain;
using Jobspect.Modules.Applications.Persistence;
using Jobspect.SharedKernel;

namespace Jobspect.Modules.Applications.Features;

/// <summary>
/// A pipeline move and everything that goes with one, for an application that has
/// already been loaded and is being tracked. The aggregate owns the rule -
/// <see cref="Application.TransitionTo"/> either applies the move or refuses it -
/// and an accepted move takes its activity entry and the events it owes other
/// modules with it.
/// <para>
/// Nothing is saved here. Whoever asked for the move saves, so that one application
/// or a hundred of them commit together with what they announce.
/// </para>
/// </summary>
internal sealed class StageMoves(ApplicationsDbContext dbContext)
{
    /// <param name="application">The application to move, tracked by the context.</param>
    /// <param name="target">Where to.</param>
    /// <param name="now">
    /// One instant, read once by the caller: the stamp on the application, the
    /// timeline entry and the events all describe the same move and must not disagree
    /// about when it happened.
    /// </param>
    public Result<StageTransition> Apply(Application application, Stage target, DateTimeOffset now)
    {
        ArgumentNullException.ThrowIfNull(application);

        var move = application.TransitionTo(target, now);
        if (move.IsSuccess)
        {
            dbContext.ActivityLog.Add(
                ActivityLogEntry.ForStageChange(application.Id, application.OwnerId, move.Value));
            Announce(application.Id, application.OwnerId, move.Value, now);
        }

        return move;
    }

    /// <summary>
    /// Records what other modules are owed by this move. Every accepted move is
    /// announced as a stage change; a move that closes an application, or brings a
    /// closed one back, is announced a second time as that fact in its own right -
    /// which stages count as terminal is knowledge that lives here, and a consumer
    /// holding two stage names cannot recover it.
    /// </summary>
    private void Announce(Guid applicationId, UserId ownerId, StageTransition move, DateTimeOffset now)
    {
        var from = move.From.ToString();
        var to = move.To.ToString();

        dbContext.Outbox.Add(OutboxMessage.For(
            new ApplicationStageChanged(Guid.CreateVersion7(), applicationId, ownerId, from, to, now)));

        if (move.Kind is TransitionKind.Terminal or TransitionKind.Reclassify)
        {
            dbContext.Outbox.Add(OutboxMessage.For(
                new ApplicationReachedTerminal(Guid.CreateVersion7(), applicationId, ownerId, from, to, now)));
        }
        else if (move.Kind is TransitionKind.Reopen)
        {
            dbContext.Outbox.Add(OutboxMessage.For(
                new ApplicationReopened(Guid.CreateVersion7(), applicationId, ownerId, from, to, now)));
        }
    }
}
