# 0019 — Moving several applications at once

- **Status:** Accepted
- **Date:** 2027-01-01

## Context

A job search leaves a tail of applications nobody is going to answer. Closing them out is one chore in the user's head and ten requests on the wire, each through a menu of its own, and putting them back after a slip is ten more.

A client can already loop over `POST /applications/{id}/transition`, and three things are wrong with that. The global rate limit counts requests per client address, and everybody who uses the web client shares its server's address, so one person's clear-out spends a budget that belongs to all of them. Ten requests have ten ways to stop half way, and no one answer says which were made. And an `Idempotency-Key` covers one request, so a retry would have to remember ten.

## Decision

**`POST /applications/transitions` takes up to a hundred moves, each naming an application and the stage it goes to, and answers for each of them.**

- **The stage is per move, not one for the request.** Closing out sends the same stage for all of them. Taking that back sends each to the stage it came from, which one shared stage could not say, and it would otherwise need an endpoint of its own.
- **Every move that can be made is made.** One may have been deleted or moved in another tab since the client last looked, and that is no reason to refuse the nine that were not. The response is a `200` with a result per move, in the order asked for: `Moved`, `Illegal` or `NotFound`, with the sentence the single transition would have refused it with.
- **The accepted moves are one save.** Their stages, timeline entries and outbox messages commit together or not at all, so a failure leaves nothing half done and the same request can simply be sent again.
- **A request that is not a list of moves is a `422` and moves nothing.** That covers an empty list, more than a hundred, an unknown stage, and the same application twice, which would make the answer depend on which line came first.
- **A move is the same move however many there are.** One class applies it, writes the timeline entry and announces it, and both endpoints call it. Consumers see the events they always have, one application at a time, and need to know nothing about this.
- **An application of somebody else's is `NotFound`**, like one that never existed.

The hundred is the largest page the list returns, so anything a client can have on one page it can move in one request.

## Consequences

- Closing out a page of silence, or putting it back, costs one request, one rate-limit permit and one idempotency key.
- A client has to read the results. A `200` says that the request was understood, not that everything in it moved.
- A hundred moves can put two hundred messages in the outbox at once. The dispatcher already keeps claiming until a batch comes back short, so they go out in the one tick.

## Alternatives considered

- **Leaving clients to loop over the single transition** — rejected for the reasons above.
- **One target stage and a list of ids** — rejected. It is the smaller body, and it cannot express the undo.
- **All or nothing** — rejected. It is simpler to describe, and it lets one stale row in the client block everything else the user picked.
- **`207 Multi-Status`** — rejected. It belongs to WebDAV, generated clients treat it as just another success, and the body has to be read either way.
- **Deleting several at once, by the same shape** — left out. A move can be taken back and a deletion cannot, so it needs a different conversation with the user before it needs an endpoint.
