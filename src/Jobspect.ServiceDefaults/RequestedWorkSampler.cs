using System.Diagnostics;
using OpenTelemetry.Trace;

namespace Microsoft.Extensions.Hosting;

/// <summary>
/// Records everything except an outgoing call that nothing asked for.
/// <para>
/// Both hosts poll the database all day - the outbox dispatcher in one, the
/// scheduler in the other - and each poll would be a trace of a single query with
/// nothing above it. A page's queries sit under the request that made them and are
/// kept; background work appears once it starts a span of its own to sit under.
/// </para>
/// </summary>
public sealed class RequestedWorkSampler : Sampler
{
    private static readonly Sampler Inner = new ParentBasedSampler(new AlwaysOnSampler());

    public override SamplingResult ShouldSample(in SamplingParameters samplingParameters) =>
        samplingParameters is { Kind: ActivityKind.Client } && samplingParameters.ParentContext.TraceId == default
            ? new SamplingResult(SamplingDecision.Drop)
            : Inner.ShouldSample(in samplingParameters);
}
