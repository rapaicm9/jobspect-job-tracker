using System.Text.Json;
using Jobspect.Modules.Applications.Domain;

namespace Jobspect.Modules.Applications.Features;

/// <summary>
/// An application as a list row - what a board or table shows at a glance, not the
/// full record. Narrower than <see cref="ApplicationResponse"/> on purpose: no
/// posting url and no document labels, which belong to the one application a reader
/// has opened.
/// <para>
/// What it does carry is every column a table shows, because the alternative is a
/// screen that reads the detail of each row it renders. <see cref="CompanyName"/>
/// is the reason this matters more than convenience: company search is a
/// type-ahead with a minimum term and a result cap, so a client holding an id has
/// no way to turn it into a name.
/// </para>
/// <para>
/// <see cref="OfferDecisionDeadline"/> is here for the board. An offer waiting for
/// an answer is the one row where missing a date costs the job, and it is sent
/// whatever the stage because an application keeps it after leaving Offer.
/// </para>
/// <para>
/// <see cref="PipelineStage"/> is how far along the pipeline an application is, or
/// was when it closed. For an open one it is the stage. An outcome says how an
/// application ended and not where, so a list that shows where a search stalls has
/// to be told. Null only for a closed application with no record of the move.
/// </para>
/// <para>
/// <see cref="NextInterview"/> is the soonest round still pending and still ahead,
/// and null on a closed application whatever was left in its diary.
/// </para>
/// <para>
/// <see cref="LastInterview"/> is the round that has been and has no result on
/// record: the latest one not cancelled, while it is still pending and the
/// application is where it was at the time. Recording the result, moving the
/// application on or arranging another round each settles it. It is sent however
/// long ago the round was.
/// </para>
/// <para>
/// <see cref="CustomFields"/> holds the answers to the fields the request named and
/// to no others, so it is empty unless asked for. An account may hold fifty fields
/// of free text, and a page of rows that carried them all would be mostly those.
/// </para>
/// </summary>
internal sealed record ApplicationSummaryResponse(
    Guid Id,
    Guid CampaignId,
    Guid? CompanyId,
    string? CompanyName,
    Stage Stage,
    Stage? PipelineStage,
    string Role,
    MoneyResponse? Compensation,
    string? Location,
    WorkMode? WorkMode,
    string? Source,
    DateOnly AppliedDate,
    DateOnly? ApplicationDeadline,
    DateOnly? OfferDecisionDeadline,
    InterviewDateResponse? NextInterview,
    InterviewDateResponse? LastInterview,
    IReadOnlyDictionary<Guid, JsonElement> CustomFields,
    DateTimeOffset CreatedAt,
    DateTimeOffset? UpdatedAt);

/// <summary>When an interview on a list row is or was, and what kind.</summary>
internal sealed record InterviewDateResponse(DateTimeOffset ScheduledAt, InterviewType Type);

/// <summary>The two rounds a list row names, either of which may not be there.</summary>
internal sealed record RowInterviews(InterviewDateResponse? Next, InterviewDateResponse? Last);

internal static class ApplicationSummaryMapping
{
    /// <summary>
    /// The row as a list entry. What is not on the application itself arrives from
    /// the caller rather than from a navigation property: one lookup for a whole page
    /// beats one join this list cannot express on all of its query paths.
    /// </summary>
    public static ApplicationSummaryResponse ToSummary(
        this Application application,
        string? companyName,
        Stage? pipelineStage,
        RowInterviews? interviews,
        IReadOnlyCollection<Guid> shownFields) => new(
        application.Id,
        application.CampaignId,
        application.CompanyId,
        companyName,
        application.Stage,
        pipelineStage,
        application.Role,
        application.Compensation is { } money ? new MoneyResponse(money.Amount, money.Currency) : null,
        application.Location,
        application.WorkMode,
        application.Source,
        application.AppliedDate,
        application.ApplicationDeadline,
        application.OfferDecisionDeadline,
        interviews?.Next,
        interviews?.Last,
        application.CustomFieldValues.To(shownFields),
        application.CreatedAt,
        application.UpdatedAt);
}
