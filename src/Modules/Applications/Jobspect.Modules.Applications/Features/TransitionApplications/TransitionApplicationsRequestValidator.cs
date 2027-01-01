using Jobspect.Modules.Applications.Domain;

namespace Jobspect.Modules.Applications.Features.TransitionApplications;

/// <summary>
/// Checks the shape of the request and nothing about the applications in it: that
/// there are moves, no more than can be made at once, each naming an application and a
/// real stage, and no application twice. Two moves for one application would make the
/// answer depend on which came first, and no client has a reason to ask.
/// </summary>
internal static class TransitionApplicationsRequestValidator
{
    /// <summary>As many as one page of the list can show.</summary>
    public const int MaxMoves = 100;

    private const string Field = "moves";

    public static Dictionary<string, string[]>? Validate(TransitionApplicationsRequest request)
    {
        var errors = new ValidationErrors();

        if (request.Moves is not { Count: > 0 } moves)
        {
            errors.Add(Field, "At least one move is required.");
            return errors.ToResultOrNull();
        }

        if (moves.Count > MaxMoves)
        {
            errors.Add(Field, $"No more than {MaxMoves} applications can be moved at once.");
            return errors.ToResultOrNull();
        }

        if (moves.Any(move => move?.ApplicationId is null))
        {
            errors.Add(Field, "Every move needs the applicationId it is for.");
        }

        if (moves.Any(move => !IsKnownStage(move?.TargetStage)))
        {
            errors.Add(Field, "Every move needs a targetStage that is a known pipeline stage.");
        }

        if (moves.Select(move => move?.ApplicationId).OfType<Guid>().GroupBy(id => id).Any(same => same.Count() > 1))
        {
            errors.Add(Field, "An application can only be moved once in the same request.");
        }

        return errors.ToResultOrNull();
    }

    private static bool IsKnownStage(string? name) =>
        Enum.TryParse<Stage>(name, ignoreCase: true, out var stage) && Enum.IsDefined(stage);
}
