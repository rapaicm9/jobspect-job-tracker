import "server-only";

import { BatchSpanProcessor } from "@opentelemetry/sdk-trace-base";
import { OTLPHttpJsonTraceExporter, OTLPHttpProtoTraceExporter, registerOTel } from "@vercel/otel";

import { OTLPMetricExporter as JsonMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { OTLPMetricExporter as ProtoMetricExporter } from "@opentelemetry/exporter-metrics-otlp-proto";
import { PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";
import { requireBaseUrl } from "@/server/api/client";

import { readCollector, type Collector } from "./collector";
import { scrubbing } from "./scrub";

/**
 * Starts tracing, when there is somewhere to send it.
 *
 * Endpoint, headers and protocol come from the standard OTEL_* variables, which
 * the AppHost supplies. Without them nothing is registered at all, and every
 * call into the OpenTelemetry API elsewhere does nothing.
 *
 * Called from `instrumentation.ts`, which is bundled apart from the application.
 * That is safe here and only here: OpenTelemetry keeps its providers on the
 * global object, so both copies of the API find the same ones.
 */
export function registerTelemetry(): void {
  const collector = readCollector("traces");
  if (collector === null) return;

  // Next would record each call to the API a second time, under its own span.
  process.env.NEXT_OTEL_FETCH_DISABLED = "1";

  const { url, headers, json } = collector;
  const exporter = json
    ? new OTLPHttpJsonTraceExporter({ url, headers })
    : new OTLPHttpProtoTraceExporter({ url, headers });

  const metrics = readCollector("metrics");

  registerOTel({
    serviceName: "jobspect-web",
    // Our own trace headers only. The default list also reads a hosting
    // provider's request context, which is not where this runs.
    propagators: ["tracecontext"],
    spanProcessors: [new BatchSpanProcessor(scrubbing(exporter))],
    metricReaders: metrics === null ? [] : [metricReader(metrics)],
    instrumentationConfig: {
      fetch: {
        // The API and nobody else: a trace id is for this system.
        propagateContextUrls: [requireBaseUrl()],
        // Or exporting a batch would record itself for the next one.
        ignoreUrls: metrics === null ? [url] : [url, metrics.url],
      },
    },
  });
}

const METRIC_INTERVAL_MS = 60_000;

function metricReader({ url, headers, json }: Collector): PeriodicExportingMetricReader {
  // Another variable the SDK reads only when it builds this for itself.
  const interval = Number(process.env.OTEL_METRIC_EXPORT_INTERVAL);
  const exportIntervalMillis = interval > 0 ? interval : METRIC_INTERVAL_MS;

  return new PeriodicExportingMetricReader({
    exporter: json
      ? new JsonMetricExporter({ url, headers })
      : new ProtoMetricExporter({ url, headers }),
    exportIntervalMillis,
    // The reader refuses a timeout longer than its own interval.
    exportTimeoutMillis: Math.min(exportIntervalMillis, 10_000),
  });
}
