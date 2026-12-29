namespace Jobspect.Modules.Applications.Features.ListApplications;

/// <summary>
/// What a client typed to find an application, as the words to look for.
/// <para>
/// Words rather than the phrase, because a role and its company are two columns: a
/// search for "designer quillon" is somebody naming one application, and as a phrase
/// it is in neither.
/// </para>
/// </summary>
internal static class SearchTerms
{
    /// <summary>Longer than any search somebody types, and what bounds the number of words.</summary>
    public const int MaxLength = 100;

    /// <summary>Lower-cased, since both sides of the match are.</summary>
    public static IReadOnlyCollection<string> From(string? query) =>
        query is null
            ? []
            : [.. query
                .ToLowerInvariant()
                .Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries)
                .Distinct()];
}
