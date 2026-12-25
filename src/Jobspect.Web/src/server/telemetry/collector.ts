import "server-only";

export interface Collector {
  url: string;
  headers: Record<string, string>;
  json: boolean;
}

/**
 * Where telemetry goes, read from the variables every OpenTelemetry SDK shares.
 *
 * Read here because the exporters are built by hand, to put the scrub in front of
 * them, and one built that way does not read these for itself. Null when no
 * collector is configured.
 */
export function readCollector(
  signal: "traces" | "metrics",
  env: Readonly<Record<string, string | undefined>> = process.env,
): Collector | null {
  const endpoint = env.OTEL_EXPORTER_OTLP_ENDPOINT?.trim() ?? "";
  if (endpoint === "") return null;

  return {
    url: `${endpoint.replace(/\/+$/, "")}/v1/${signal}`,
    headers: parseHeaders(env.OTEL_EXPORTER_OTLP_HEADERS ?? ""),
    json: env.OTEL_EXPORTER_OTLP_PROTOCOL === "http/json",
  };
}

/** `name=value,name=value`, percent-encoded. A value may itself contain `=`. */
function parseHeaders(text: string): Record<string, string> {
  const headers: Record<string, string> = {};

  for (const pair of text.split(",")) {
    const split = pair.indexOf("=");
    if (split <= 0) continue;

    headers[pair.slice(0, split).trim()] = decodeURIComponent(pair.slice(split + 1).trim());
  }

  return headers;
}
