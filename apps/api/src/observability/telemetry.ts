/* eslint-disable @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-explicit-any */
// OpenTelemetry — traces + metrics, ENV-GATED. When OTEL_EXPORTER_OTLP_ENDPOINT is set the
// service exports OTLP/HTTP to that collector; otherwise it's a no-op (the heavy SDK isn't
// even loaded). Imported FIRST in main.ts so http/express are instrumented before use.
// service.name identifies each fabric role/region so spans/metrics are attributable per cell.

let started = false;

export function startTelemetry(): void {
  if (started) return;
  const endpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  if (!endpoint) return; // disabled unless a collector is configured
  started = true;
  try {
    const { NodeSDK } = require('@opentelemetry/sdk-node');
    const { OTLPTraceExporter } = require('@opentelemetry/exporter-trace-otlp-http');
    const { OTLPMetricExporter } = require('@opentelemetry/exporter-metrics-otlp-http');
    const { PeriodicExportingMetricReader } = require('@opentelemetry/sdk-metrics');
    const { HttpInstrumentation } = require('@opentelemetry/instrumentation-http');
    const { ExpressInstrumentation } = require('@opentelemetry/instrumentation-express');
    const resMod = require('@opentelemetry/resources');
    const sem = require('@opentelemetry/semantic-conventions');

    const role = process.env.FABRIC_ROLE ?? (process.env.FABRIC_REGION ? 'cell' : 'mono');
    const region = process.env.FABRIC_REGION ?? '';
    const serviceName = region ? `anvaya-fabric-${region.toLowerCase()}` : role === 'gateway' ? 'anvaya-fabric-gateway' : 'anvaya-fabric';
    const nameKey = sem.ATTR_SERVICE_NAME ?? 'service.name';
    const attrs = { [nameKey]: serviceName, 'service.version': '1.0.0', 'deployment.environment': process.env.NODE_ENV ?? 'development' };
    const resource = typeof resMod.resourceFromAttributes === 'function'
      ? resMod.resourceFromAttributes(attrs)
      : new resMod.Resource(attrs);

    const base = endpoint.replace(/\/$/, '');
    const sdk = new NodeSDK({
      resource,
      traceExporter: new OTLPTraceExporter({ url: `${base}/v1/traces` }),
      metricReader: new PeriodicExportingMetricReader({ exporter: new OTLPMetricExporter({ url: `${base}/v1/metrics` }) }),
      instrumentations: [new HttpInstrumentation(), new ExpressInstrumentation()],
    });
    sdk.start();
    // eslint-disable-next-line no-console
    console.log(JSON.stringify({ level: 'info', msg: 'otel started', service: serviceName, endpoint: base }));
  } catch (e) {
    // Never let telemetry break startup.
    // eslint-disable-next-line no-console
    console.warn('otel start skipped:', e instanceof Error ? e.message : e);
  }
}

// Self-start on import so instrumentation patches http/express before Nest loads them.
startTelemetry();
