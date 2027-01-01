namespace Jobspect.Modules.Applications.Features.TransitionApplications;

/// <summary>
/// The moves to make, each naming an application and the stage it goes to. The stage
/// is per application rather than one for all of them, so that several can be put back
/// where they each were by the same request that moved them away.
/// </summary>
internal sealed record TransitionApplicationsRequest(IReadOnlyList<ApplicationMoveRequest?>? Moves);

/// <summary>One move: which application, and the name of the stage it goes to.</summary>
internal sealed record ApplicationMoveRequest(Guid? ApplicationId, string? TargetStage);
