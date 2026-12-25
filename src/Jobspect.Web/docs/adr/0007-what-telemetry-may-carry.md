# 0007 — What telemetry may carry

- **Status:** Accepted
- **Date:** 2026-12-25

## Context

This service sends traces, metrics and logs, and what it handles is a private job search: who
somebody applied to, what they wrote about it, and their email. The framework records on its own
account. It puts the full address on a request's span, and an address here can hold a filter
somebody typed, a campaign or an application's id. An exception's message can quote the value that
caused it.

## Decision

**Every span passes an allowlist on its way out** (`src/server/telemetry/scrub.ts`), wrapped around
the exporter so there is no route past it. An attribute that is not named is dropped. The one
address kept is the API call's, without its query and with ids replaced. Error messages and stacks
are removed; the error's type stays.

**Metric labels come from fixed sets**: failure kinds, error codes, union names and route patterns.

**Log lines are flat by type.** A field is a string, a number or a boolean, so a request or a
response cannot be handed to one. A reader is shown the error's digest and nothing else, and the
digest is in the log beside the trace.

**Page speed is reported to this service**, against the page's pattern. Never to a third party.

**The OpenTelemetry API is called directly wherever something is measured.** `instrumentation.ts` is
bundled apart from the application, so a recorder set in one of our modules from there reaches a copy
no page uses. OpenTelemetry keeps its providers on the global object, which both copies share.

## Consequences

- A new attribute is invisible until it is added to the list. That is the point, and it is the first
  place to look when one is missing.
- A failure is found by its digest or trace id. Neither says which application it concerned.
- An end-to-end test seeds distinctive values, uses them, and asserts that none was sent.
- The trace starts at this service and continues through the API to its database queries. It does not
  start in the browser, and does not follow an event into background work.

## Alternatives considered

- **A list of things to remove.** Rejected: the framework decides what it records, and its next
  release could record something the list has not heard of.
- **Turning the framework's own spans off.** Rejected: the route and the timing are what make a trace
  worth reading, and neither is private.
- **A hosted analytics or error service.** Rejected: an address alone can carry a company's name.
