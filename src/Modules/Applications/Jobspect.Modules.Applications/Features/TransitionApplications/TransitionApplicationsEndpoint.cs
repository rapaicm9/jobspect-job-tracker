using Jobspect.Modules.Applications.Domain;
using Jobspect.Modules.Identity.Contracts;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Http.HttpResults;
using Microsoft.AspNetCore.Routing;

namespace Jobspect.Modules.Applications.Features.TransitionApplications;

/// <summary>
/// <c>POST /applications/transitions</c> - moves several of the caller's applications
/// in one request, each to the stage named for it. The answer is a 200 that says what
/// became of each, because some may be moved and others not; a 422 is for a request
/// that could not be read as moves at all.
/// </summary>
internal static class TransitionApplicationsEndpoint
{
    public static void Map(IEndpointRouteBuilder applications) =>
        applications.MapPost("/transitions", HandleAsync)
            .WithName("transitionApplications")
            .RequireAuthorization();

    private static async Task<Results<Ok<TransitionApplicationsResponse>, ProblemHttpResult>> HandleAsync(
        TransitionApplicationsRequest request,
        IUserContext userContext,
        TransitionApplicationsHandler handler,
        CancellationToken cancellationToken)
    {
        if (userContext.UserId is not { } ownerId)
        {
            return Caller.MissingSubject.ToProblem();
        }

        if (TransitionApplicationsRequestValidator.Validate(request) is { } errors)
        {
            return Problems.Validation(errors);
        }

        // Safe after validation, which has proven that every part is there and parses.
        var moves = request.Moves!
            .Select(move => (
                move!.ApplicationId!.Value,
                Enum.Parse<Stage>(move.TargetStage!, ignoreCase: true)))
            .ToArray();

        return TypedResults.Ok(await handler.HandleAsync(ownerId, moves, cancellationToken));
    }
}
