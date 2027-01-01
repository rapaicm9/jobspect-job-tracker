using Jobspect.Modules.Applications.Domain;
using Jobspect.Modules.Applications.Persistence;
using Jobspect.SharedKernel;
using Microsoft.EntityFrameworkCore;

namespace Jobspect.Modules.Applications.Features.TransitionApplication;

/// <summary>
/// Moves one of the caller's applications to a new stage, or refuses the move as
/// illegal (a 422). <see cref="StageMoves"/> holds what a move is, so this handler
/// only loads the right application, asks for it, and saves. Ownership is the query,
/// so another user's application is a 404. The accepted move, its activity entry
/// and the events it owes other modules commit together, keeping the timeline
/// honest and the announcement inseparable from the fact.
/// </summary>
internal sealed class TransitionApplicationHandler(
    ApplicationsDbContext dbContext,
    StageMoves stageMoves,
    CompanyNameLookup companyNames,
    TimeProvider timeProvider)
{
    public async Task<Result<ApplicationResponse>> HandleAsync(
        UserId ownerId, Guid id, Stage target, CancellationToken cancellationToken)
    {
        var application = await dbContext.Applications
            .FirstOrDefaultAsync(a => a.Id == id && a.OwnerId == ownerId, cancellationToken);
        if (application is null)
        {
            return ApplicationErrors.NotFound(id);
        }

        var move = stageMoves.Apply(application, target, timeProvider.GetUtcNow());
        if (move.IsFailure)
        {
            return move.Error;
        }

        await dbContext.SaveChangesAsync(cancellationToken);

        // A move says nothing about the company, and the response still carries
        // its name: the client replaces what it holds with what comes back, so a
        // name left out here would disappear from the screen on every transition.
        var companyName = await companyNames.ForAsync(ownerId, application.CompanyId, cancellationToken);

        return application.ToResponse(companyName);
    }
}
