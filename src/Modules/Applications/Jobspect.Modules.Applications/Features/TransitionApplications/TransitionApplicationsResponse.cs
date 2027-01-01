namespace Jobspect.Modules.Applications.Features.TransitionApplications;

/// <summary>What became of one move in a request for several.</summary>
internal enum MoveOutcome
{
    /// <summary>The application is at the stage that was asked for.</summary>
    Moved,

    /// <summary>The pipeline does not allow it from where the application is.</summary>
    Illegal,

    /// <summary>The caller has no such application, or no longer has it.</summary>
    NotFound,
}

/// <summary>What became of each move, in the order they were asked for.</summary>
internal sealed record TransitionApplicationsResponse(IReadOnlyList<ApplicationMoveResponse> Results);

/// <summary>
/// One application's answer. <see cref="Detail"/> says why a move was not made, in the
/// words the single transition would have used, and is null for one that was.
/// </summary>
internal sealed record ApplicationMoveResponse(Guid ApplicationId, MoveOutcome Outcome, string? Detail);
