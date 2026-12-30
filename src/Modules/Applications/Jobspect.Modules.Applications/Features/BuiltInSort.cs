using Jobspect.Modules.Applications.Domain;

namespace Jobspect.Modules.Applications.Features;

/// <summary>Which of the list's own columns it is ordered by.</summary>
internal enum BuiltInSortKey
{
    AppliedDate,
    ApplicationDeadline,

    /// <summary>
    /// The soonest thing with a date on it. Worked out rather than stored, so it is
    /// ordered by a query of its own - see <see cref="ListApplications.NextDates"/>.
    /// </summary>
    NextDate,
}

/// <summary>
/// Ordering the application list by one of its own dates, which is what it does
/// when no custom-field sort was asked for.
/// <para>
/// The default order is an instance of this rather than a separate code path, so
/// "newest applied first" is the same machinery as every other choice and cannot
/// drift from it.
/// </para>
/// </summary>
internal sealed record BuiltInSort(BuiltInSortKey Key, bool Descending)
{
    /// <summary>Newest applied first, which is what a list of applications means by default.</summary>
    public static readonly BuiltInSort Default = new(BuiltInSortKey.AppliedDate, Descending: true);

    /// <summary>
    /// The names a client may ask for. The two columns are spelled as the response
    /// spells them, so nobody has to map between the sort and the field it sorts.
    /// </summary>
    public static BuiltInSort? Parse(string? sortBy, bool descending) => sortBy switch
    {
        "appliedDate" => new BuiltInSort(BuiltInSortKey.AppliedDate, descending),
        "applicationDeadline" => new BuiltInSort(BuiltInSortKey.ApplicationDeadline, descending),
        "nextDate" => new BuiltInSort(BuiltInSortKey.NextDate, descending),
        _ => null,
    };

    /// <summary>
    /// This sort's identity inside a cursor. The direction is part of it: the same
    /// date and id resume an ascending walk somewhere quite different from a
    /// descending one, so a cursor that crossed between them would repeat or skip
    /// the rows around its own position.
    /// </summary>
    public string Tag => $"{KeyTag}:{(Descending ? "desc" : "asc")}";

    private string KeyTag => Key switch
    {
        BuiltInSortKey.AppliedDate => "ad",
        BuiltInSortKey.ApplicationDeadline => "dl",
        _ => "nd",
    };

    /// <summary>
    /// Where a row sits in an order by one of its own columns, as the cursor records
    /// it. An applied date is always present; a deadline may not be, and those rows
    /// sort last, so the two keys are not interchangeable. The next date is not on
    /// the row, so its order writes its own.
    /// </summary>
    public string KeyFor(Application application)
    {
        ArgumentNullException.ThrowIfNull(application);

        return SortKeys.Tagged(
            Tag,
            Key is BuiltInSortKey.AppliedDate
                ? SortKeys.From(application.AppliedDate)
                : SortKeys.ForOptionalDate(application.ApplicationDeadline));
    }
}
