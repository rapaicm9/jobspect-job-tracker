using Jobspect.Modules.Applications.Domain;
using Jobspect.Modules.Applications.Persistence;
using Jobspect.SharedKernel;
using Microsoft.EntityFrameworkCore;

namespace Jobspect.Modules.Applications.Features.TransitionApplications;

/// <summary>
/// Moves several of the caller's applications, each to a stage of its own. Every move
/// that can be made is made, whatever becomes of the others: a row that is out of date
/// in the client is no reason to refuse the ones that are not, and the answer says
/// which was which.
/// <para>
/// The accepted ones are saved together, with their activity entries and events, so a
/// failure to save leaves all of them where they were and the request safe to repeat.
/// Ownership is the query, so another user's application is one that was not found.
/// </para>
/// </summary>
internal sealed class TransitionApplicationsHandler(
    ApplicationsDbContext dbContext, StageMoves stageMoves, TimeProvider timeProvider)
{
    public async Task<TransitionApplicationsResponse> HandleAsync(
        UserId ownerId, IReadOnlyList<(Guid Id, Stage Target)> moves, CancellationToken cancellationToken)
    {
        ArgumentNullException.ThrowIfNull(moves);

        var ids = moves.Select(move => move.Id).ToArray();
        var applications = await dbContext.Applications
            .Where(a => a.OwnerId == ownerId && ids.Contains(a.Id))
            .ToDictionaryAsync(a => a.Id, cancellationToken);

        var now = timeProvider.GetUtcNow();
        var results = moves
            .Select(move => applications.TryGetValue(move.Id, out var application)
                ? Answer(move.Id, stageMoves.Apply(application, move.Target, now))
                : new ApplicationMoveResponse(
                    move.Id, MoveOutcome.NotFound, ApplicationErrors.NotFound(move.Id).Message))
            .ToArray();

        await dbContext.SaveChangesAsync(cancellationToken);

        return new TransitionApplicationsResponse(results);
    }

    private static ApplicationMoveResponse Answer(Guid id, Result<StageTransition> move) =>
        move.IsSuccess
            ? new ApplicationMoveResponse(id, MoveOutcome.Moved, null)
            : new ApplicationMoveResponse(id, MoveOutcome.Illegal, move.Error.Message);
}
