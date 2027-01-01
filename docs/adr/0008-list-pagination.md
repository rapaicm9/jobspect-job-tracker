# 0008 — List pagination

- **Status:** Accepted
- **Date:** 2026-07-24
- **Amended:** 2026-12-25 — the application list can be asked for particular rows. 2026-12-29 — and searched. 2026-12-30 — and ordered by what is due next, and narrowed by how far an application got. 2027-01-01 — and that order keeps an interview for a week after it. See *Revision history*.

## Context

Every list a client reads — applications, contacts, interview rounds, an application's activity timeline — has so far returned every matching row. That is fine while a user has a dozen applications and dishonest as a contract: nothing in the API says where the ceiling is, so a client cannot be written to handle one arriving. Two clients (Next.js, then Flutter) will codegen against this contract, and mobile in particular reads over links where a large response is expensive.

The lists also differ in what they are sorted by — an applied date, a name, a scheduled instant, a creation instant — so whatever paging scheme is chosen has to work for all four without each list inventing its own.

## Decision

**Keyset (cursor) pagination, with one envelope shared by every paged list.**

A list takes `limit` (default 25, maximum 100) and `cursor`, and returns:

```json
{ "items": [ … ], "nextCursor": "<opaque>" }
```

`nextCursor` is null when the feed is exhausted; that is the only signal a client needs to stop.

- **The cursor is a position, not an offset.** It carries the sort value of the last row returned plus that row's id, base64url-encoded into one opaque string. The next page is "everything ordered after this point", which is a range scan against the index rather than a count-and-skip.
- **Every paged list has a total order.** Each one sorts by its natural key *and then by id* (a UUIDv7, so time-ordered). Without that tiebreak, rows sharing a sort value — applications sent on the same day, two contacts with the same name — could be repeated or skipped at a page edge.
- **The cursor is opaque by contract.** Clients echo it back and never parse it, which leaves the encoding free to change without a version bump.
- **Cursors are not signed or encrypted.** A cursor carries only the caller's own row key, and every paged query is owner-scoped independently, so a forged or borrowed cursor can do nothing but reposition a user inside their own data. Signing would add key management to protect nothing.
- **A cursor is validated against the list it is used on.** It must decode, and its sort key must be the kind that list orders by, so a cursor from another list is a 422 rather than a silent restart from the top — a client looping forever on page one is worse than an error.
- **The envelope and the cursor codec are shared**, not copied per module, precisely because the value of a consistent envelope is that it cannot drift.
- **Indexes follow the order.** Each paged list has a composite index on `(owner or parent, sort key, id)` — the exact path the cursor walks.
- **The application list takes `ids`, up to one page of them.** Reminders carry an application's id and nothing else about it, because the module that raises them may not read the one that owns the rest; a client joins the two, and this lets it do so in one request instead of one per reminder. An id that names nothing of the caller's is left out rather than refused, so a row deleted between the two reads costs one label and not the page. It narrows like any other filter and changes nothing about the cursor.
- **The application list takes `query`, and matches it a word at a time.** Every word has to be somewhere in the role or in the company's name, in any order and either case, so that "designer quillon" finds the one application it names. It narrows like any other filter: it composes with them, with either ordering and with the cursor. A blank one is refused, because a client that asked for a match and received the whole list could not tell. No index serves it. A substring has no place in a B-tree, and what is scanned is one owner's own applications, which is what every query here is already narrowed to.
- **The application list can be ordered by its next date, `sortBy=nextDate`, which no column holds.** It is the soonest of three: an interview still pending, the closing date of a posting still at Applied, and the decision date of an offer. An offer keeps its date once that has gone, because an answer is still owed, and an interview keeps its own for seven days. Rows with nothing ahead of them come last whichever way the dates run: the open ones, and then the closed, each newest applied first.
  - **The cursor carries the instant the walk began**, and every page is read as of then. What is next depends on when it is asked, so a walk that read the clock on each page could drop a row whose interview started between two of them.
  - **A date is over at the end of its day where the account is.** The offset is worked out by the host and handed to the query, rather than the zone's name, because PostgreSQL's zone data is not the host's and a name it did not know would fail the list. The cost is at most an hour, across a daylight-saving change.
  - **An interview that has been is settled by its result, by another round, or by the application moving.** Until then there is something to write down, so its row stays with the dated ones. Seven days is where that stops: waiting weeks to hear back is ordinary, and every such interview would stand in front of the next one. Whether the application has moved is read from the timeline, by comparing the stage it was in at the time with the one it is in now, so a move that was taken back settles nothing.
  - It has no index. The order is worked out from two tables over one owner's applications, which is what every query here is already narrowed to.
- **Each row of it carries the interviews either side of now.** `nextInterview` is the soonest still ahead. `lastInterview` is the one that has been and is not settled, however long ago it was: the week above is about the order and not about the fact.
- **The application list takes `pipelineStage`, repeated like `stage`, for how far an application got.** At Interview it finds those there now and those that were closed from there, and each row carries the same answer. `stage` cannot say it, because an outcome replaces the stage it ended. The two compose. It is read from the timeline, which already records every move with the stage it left, rather than from a column that would be a second copy of the same fact. The last move that closed an application is the one that counts; correcting an outcome afterwards is not a close. An outcome is refused as a value, because nothing gets as far as Rejected.
- **No total count.** A keyset page is cheap because it never looks at the rows behind it; a count would put that cost back on every request.

The company type-ahead (`GET /companies?query=`) is deliberately excluded. It is a search affordance that returns a capped shortlist, not a collection being enumerated, and paging a picker is not a thing users do.

## Consequences

- Rows inserted or deleted while a client pages cannot shift a page under it — the common failure of offset paging, where a new row at the head makes page 2 repeat a row from page 1. This matters most on the activity timeline, which grows at the head while it is read.
- Pages can only be walked forward from a given position. There is no "jump to page 7", and providing one would mean offsets again. No screen in the product asks for it.
- Adding a paged list means choosing its sort key and giving it the matching composite index; the arithmetic of building a page is not rewritten each time.
- Changing a list's sort order invalidates cursors already in flight. They fail as invalid cursors rather than returning wrong rows.

## Alternatives considered

- **Offset/limit** (`?page=3&pageSize=25`) — rejected. Cheap to write and correct only for data that never changes underneath the reader; it degrades as the offset grows, since the database must walk and discard every skipped row.
- **A cursor that is just the last id** — rejected. It works only where the sort order matches the id order, which is true for the timeline and false for every other list here.
- **Signed or encrypted cursors** — rejected as protecting nothing, given the ownership check is in the query and the payload is the caller's own data.
- **Envelope with a total count** — rejected. It re-imposes the scan that keyset paging exists to avoid, for a number no current screen displays.

## Revision history

- **2027-01-01 — open before closed.** The undated rows were one run by applied date, so an application somebody might still answer stood among ones nobody would. In one account, 11 of the first 25 rows were closed.
- **2027-01-01 — an interview keeps its place for a week, and rows carry the last one.** Ordering by what is ahead dropped an application among the undated ones at the moment its interview ended, which is when there is a result to record. Leaving the order alone and sending only the date was the alternative. A client that reads one page to find what needs doing would then have missed it in an account with enough open applications.
- **2026-12-30 — next date and pipeline stage.** The web client's list was being redrawn to show where a search stalls and what is due, and could do neither: a closed row had lost the stage it stopped at, and a sort by closing date put interviews and offers nowhere. Sorting in the client was the alternative for the second, and cannot be done over a list that is read a page at a time. The rows gained their next interview in the same change.
- **2026-12-29 — search.** The web client could jump to a screen by name and not to an application. A search endpoint beside this one was the alternative, on the model of the company type-ahead; it would have returned the same rows under the same ownership rule, and left a client that wanted to search within a stage or a campaign with nowhere to ask.
- **2026-12-25 — rows by id.** The first client screen to show reminders had ids and no names. Copying the role and company onto each reminder was the alternative, and it would go stale the first time either was edited.
