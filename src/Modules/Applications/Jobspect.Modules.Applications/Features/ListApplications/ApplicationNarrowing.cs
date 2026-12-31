using Jobspect.Modules.Applications.Domain;

namespace Jobspect.Modules.Applications.Features.ListApplications;

/// <summary>
/// Which of the caller's applications a list is asked for, apart from the
/// custom-field filter, which has to be resolved against its definition first.
/// Everything here composes, and an empty part narrows nothing.
/// </summary>
/// <param name="Ids">Particular rows, for a client holding ids from elsewhere.</param>
/// <param name="Terms">Words that each have to be in the role or the company's name.</param>
/// <param name="CampaignId">One campaign, or every one on the account.</param>
/// <param name="Stages">Where an application is now, outcomes included.</param>
/// <param name="PipelineStages">
/// How far along the pipeline it is, or was when it closed. Only ever active stages.
/// </param>
internal sealed record ApplicationNarrowing(
    IReadOnlyCollection<Guid> Ids,
    IReadOnlyCollection<string> Terms,
    Guid? CampaignId,
    IReadOnlyCollection<Stage> Stages,
    IReadOnlyCollection<Stage> PipelineStages);
