using System.Collections.Concurrent;
using System.Diagnostics;
using Jobspect.IntegrationTests.Infrastructure;
using Microsoft.Extensions.Hosting;
using OpenTelemetry.Trace;
using Shouldly;

namespace Jobspect.IntegrationTests;

/// <summary>
/// The spans the database driver writes, which the hosts export. They have to
/// belong to the request that caused them, and they have to say nothing about what
/// it carried: a parameter here is somebody's notes.
/// </summary>
[Collection(ApiCollection.Name)]
public sealed class DatabaseTracingTests(ApiFixture fixture)
{
    private static CancellationToken Ct => TestContext.Current.CancellationToken;

    private readonly HttpClient _client = fixture.CreateClient();

    [Fact]
    public async Task A_requests_queries_join_its_trace_without_their_values()
    {
        var tokens = await fixture.RegisterWithDefaultCampaignAsync(_client, Ct);
        var commands = new ConcurrentBag<Activity>();
        using var listener = new ActivityListener
        {
            ShouldListenTo = source => source.Name is "Npgsql" or "Microsoft.AspNetCore",
            Sample = (ref ActivityCreationOptions<ActivityContext> _) => ActivitySamplingResult.AllDataAndRecorded,
            ActivityStopped = activity =>
            {
                if (activity.Source.Name is "Npgsql")
                {
                    commands.Add(activity);
                }
            },
        };
        ActivitySource.AddActivityListener(listener);

        var trace = ActivityTraceId.CreateRandom();
        using var request = new HttpRequestMessage(HttpMethod.Post, "/api/v1/applications")
        {
            Content = System.Net.Http.Json.JsonContent.Create(
                new { role = "Quagga wrangler", companyName = "Okapi Ltd" }),
        };
        request.Headers.Authorization = new("Bearer", tokens.AccessToken);
        request.Headers.Add("traceparent", $"00-{trace}-{ActivitySpanId.CreateRandom()}-01");
        (await _client.SendAsync(request, Ct)).IsSuccessStatusCode.ShouldBeTrue();

        // Other tests may be talking to the database too; only this trace is ours.
        var ours = commands.Where(command => command.TraceId == trace).ToList();
        ours.ShouldNotBeEmpty();

        var recorded = string.Join(
            '\n', ours.SelectMany(command => command.TagObjects.Select(tag => $"{tag.Key}={tag.Value}")));
        recorded.ShouldContain("INSERT INTO applications.applications");
        recorded.ShouldNotContain("Quagga");
        recorded.ShouldNotContain("Okapi");
    }

    [Theory]
    [InlineData(ActivityKind.Client, false, SamplingDecision.Drop)]
    [InlineData(ActivityKind.Client, true, SamplingDecision.RecordAndSample)]
    [InlineData(ActivityKind.Server, false, SamplingDecision.RecordAndSample)]
    [InlineData(ActivityKind.Internal, false, SamplingDecision.RecordAndSample)]
    public void Only_an_outgoing_call_with_nothing_above_it_is_left_out(
        ActivityKind kind, bool hasParent, SamplingDecision expected)
    {
        var parent = hasParent
            ? new ActivityContext(
                ActivityTraceId.CreateRandom(), ActivitySpanId.CreateRandom(), ActivityTraceFlags.Recorded)
            : default;

        new RequestedWorkSampler()
            .ShouldSample(new SamplingParameters(parent, ActivityTraceId.CreateRandom(), "work", kind))
            .Decision.ShouldBe(expected);
    }
}
