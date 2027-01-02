using Jobspect.Modules.Applications.Contracts;
using Jobspect.SharedKernel.Events;

namespace Jobspect.Modules.Analytics.Features.ProjectApplicationFacts;

/// <summary>
/// An application closed on an outcome, which stops the clocks the time-based
/// figures were running and puts it in the funnel's last column.
/// <para>
/// It exists because <em>which stages are terminal</em> is the Applications
/// module's knowledge: given a pair of stage names this module cannot tell an
/// advance from an ending. It accompanies the stage change rather than replacing
/// it, arrives in either order, and writes only columns the stage change does not
/// - so whichever lands first, both facts survive.
/// </para>
/// <para>
/// The <em>from</em> end is where the application stopped. Unlike a stage change's,
/// reading it invents nothing: it is stored as the stage it names, with no claim
/// about when the application got there.
/// </para>
/// </summary>
internal sealed class ApplicationReachedTerminalProjection(ApplicationFactsWriter writer)
    : IEventHandler<ApplicationReachedTerminal>
{
    public Task HandleAsync(ApplicationReachedTerminal integrationEvent, CancellationToken cancellationToken) =>
        writer.OutcomeAsync(
            integrationEvent.ApplicationId,
            integrationEvent.OwnerId,
            integrationEvent.Outcome,
            PipelineStages.IsLive(integrationEvent.From) ? integrationEvent.From : null,
            integrationEvent.OccurredAt,
            cancellationToken);
}
