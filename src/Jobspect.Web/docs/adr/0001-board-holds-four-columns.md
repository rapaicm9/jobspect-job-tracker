# 0001 — The board holds four columns, not eight

- **Status:** Accepted
- **Date:** 2026-08-08
- **Amended:** 2026-08-20 — the closed chip counts approximately and does not move optimistically,
  the unrecognised-stage column turned out to be unreachable, the close-out zone is revealed by the
  gesture and sits in a reserved rail after Offer, the target model is traversed by target rather
  than by distance and along one axis, and the board now moves cards in both directions.
- **Amended:** 2026-12-29 — the close-out area is always there, every card has a menu and the
  keyboard drag it replaces is gone, the board says what a move did, and Tab stops at one card in
  each column. See _Revision history_.

## Context

An application moves through a fixed pipeline. Four stages are _active_ and strictly ordered —
Applied, Screening, Interview, Offer — and four are _terminal_ outcomes with no order among
themselves: Accepted, Rejected, Withdrawn, Ghosted. The API models both as members of one stage
enum, and a transition to a terminal stage uses the same endpoint as an advance.

That shared representation invites a board with one column per stage. It is the wrong reading of
the domain.

## Decision

The board shows **four columns: Applied, Screening, Interview, Offer.**

- **Every card has a menu, and it holds everywhere the card can go**: the other active stages, and
  the outcomes the pipeline allows from this one. It is the way to move a card with a keyboard or a
  finger, and it needs no picker because it already names the outcome. **Dragging is a mouse's
  shortcut for the same moves**, not a second set of them.
- Closing an application is a **different gesture** from advancing it. Dropping a card on "Close out"
  opens an outcome picker; a terminal move is not four more columns. **The picker offers only the
  outcomes the pipeline allows from that stage**, so Accepted is on it from Offer and from nowhere
  else. The drop itself writes nothing: it asks the question, and the picker is where it is answered.
- **"Close out" is a narrow rail after Offer, always there and named level with the columns.** Most
  applications go straight to an outcome, so the place they go is not something to be found out by
  picking one up. One target at the end of the pipeline asserts no ordering among the outcomes — the
  picker is what chooses between them — so the argument below rules out four terminal columns and not
  this. It has a track of its own in the layout: one that appeared with the gesture would resize the
  four columns at the moment a card is lifted, moving every drop target after the drag library has
  measured it. On a touch screen, where nothing can be dropped on it, it is absent.
- **The board says what a move did, on the screen rather than on the board, and offers to take it
  back.** A column is longer than the screen, so a card often lands out of sight. Taking a move back
  is a move of its own under its own key, not a rollback.
- **Closed applications live in the Applications list**, behind an outcome filter. The board header
  carries a chip counting them, linking to that filtered list. **The count is an approximation and
  says so**: `GET /api/v1/applications` returns no totals (backend ADR 0008 settles paging as
  forward-only keyset with no count), so the chip is the length of one read bounded at the
  endpoint's ceiling — "87 closed" when the read ends inside it, "100+ closed" when the response
  still carries a cursor. A number the client cannot know is never asserted as one.
- **The board runs in both directions, and skips are legal in both.** The API permits a jump
  forward and, since the pipeline learned to be corrected, a move to any earlier active stage — so a
  drop is restricted neither to the adjacent column nor to one direction. Every active column except
  the card's own is a drop target, and the only refusal left is the column it already sits in, which
  is not a transition at all. The client gates the gesture; the server still judges the move, and a
  `422` is still handled.
- **The board reads one request per column**, each narrowed to a single stage, rather than walking
  a combined list. A combined walk fills unevenly — a page can come back almost entirely Applied,
  leaving Offer showing an empty state that is not true until the walk ends.

Three arguments fix this, in order of weight:

1. **Eight columns put unordered values on an axis that means order.** Left-to-right on a board is
   read as progression. Placing Accepted, Rejected, Withdrawn and Ghosted along it asserts a
   sequence among them that does not exist, and no amount of styling removes the implication.
2. **The terminal columns grow without bound while the active ones stay small.** Over a job search
   almost every application ends up terminal. A board whose four rightmost columns accumulate
   hundreds of cards while the working columns hold a handful is a board nobody scrolls.
3. **It matches how the API distinguishes the two.** Giving a close-out its own gesture makes the
   distinction visible rather than incidental, and an outcome picker is where the choice among four
   unordered values actually belongs.

## Consequences

- The board route renders four columns; the drag-and-drop target model has four ordered targets
  plus one close-out zone, and the zone's drop handler opens a picker rather than committing a
  transition.
- **There is no keyboard drag, and nothing to announce about one.** The menu is reached with one key,
  read out as the menu it is, and works at any width without the board having to scroll a target into
  view. The two menus — on a card and on the application's own page — share their items, so the same
  choice reads the same in both.
- **Tab stops at one card in each column, and the arrow keys reach the rest**: up and down a column,
  across to the card the next one was left on. The card's menu is the next stop after it, rather than
  a key to be known about, since on a keyboard it is the only way to move a card. The arrows work
  from the card and not from the menu button, where they open the menu.
- **A card is a link from edge to edge**, with the menu on top of it. A press that moves is a drag and
  one that does not is a click, however long it is held. The cost is that text on a card cannot be
  selected.
- **Undoing a close-out does not bring back its reminders**, because reopening does not (backend ADR
  0006), and the message says so.
- **The closed chip is not corrected optimistically.** A close-out takes the card out of its column
  immediately and leaves the chip reporting its old number until the write's own re-render lands.
  Covering that window would mean putting the chip inside the optimistic subtree, which is a change
  to the page's structure to buy consistency for less time than the picker takes to animate closed —
  and the chip is an approximation that already says so.
- Reaching a closed application is a filter on the list, so the list's outcome filter is not
  optional polish — it is the only path to that data. The chip therefore renders even when its
  count could not be read, carrying no number rather than no link.
- **A stage this client does not ask for cannot appear on the board at all.** The five reads name
  the four active stages and the four terminal ones between them, so a ninth member added to the
  API's stage enum is invisible here until this client is rebuilt. It is visible in the list, which
  filters by stage rather than requesting one, and the stage guard reports each unrecognised value
  once so the gap reaches telemetry. This is the cost of one request per column and it is accepted:
  the alternative failure — a column silently showing a prefix of itself — is the one nobody can
  detect by looking.
- **A column whose read fails costs that column, not the board.** Five reads mean five things that
  can fail independently, and a board that blanked to report one outage would take away the three
  columns that answered. A failed column says so, and must never render as an empty one: "nothing
  in Offer" is a fact about the job search and must not be what an outage looks like.
- A column holding more than one page says so and links to the list filtered to that stage. The
  list is what walks a set that size, and it sorts and filters one; growing a second walk on the
  board would put a client-owned cache under every column, which a later server render cannot
  correct (see [0005](0005-a-write-shows-its-own-result.md)).
- Stage colour must split into two token families, since the four active stages want a sequential
  scale and the four outcomes want a categorical one. That is [0002](0002-design-token-architecture.md).
- The client's model of the state machine stays a convenience. The server's is the truth, so a
  refused move still has to be handled on a `422` even though the UI offered it.

## Alternatives considered

- **Eight columns.** Rejected for the three reasons above.
- **Four columns plus a single collapsed "Closed" column.** Better than eight, but a column implies
  droppability, and dropping onto it would still need a picker to choose among four outcomes — so
  it buys a worse affordance for the same interaction.
- **A separate archive route.** Rejected as a second place to look for applications; the list
  already filters, and a filter is one concept rather than two screens.
- **Counting the closed applications from `GET /api/v1/analytics/overview`**, which returns exact
  per-stage counts including the terminal four, is campaign-scoped, and is not gated. Rejected on
  consistency rather than cost: analytics is a projection built from events (backend ADR 0016), so
  its count lags the write. Closing an application would take the card out of its column
  immediately and leave the chip beside it reporting the old number, which puts two figures derived
  from different consistency domains on one screen. The bounded read is less precise and is on the
  same clock as the columns it sits above.
- **A "load more" under a truncated column.** Rejected because it makes each column a client-owned
  paginated cache, and the optimistic drag then has four caches to reconcile instead of a server
  render to receive.

## Revision history

- **2026-08-08 — original.** Four columns rather than eight, the close-out gesture, closed
  applications behind a filter on the list with a chip counting them, skips legal, and an
  unrecognised stage rendered in a fifth muted column.
- **2026-08-19 — the closed chip counts approximately.** The original said "a chip counting them"
  without asking what the API can count. It cannot: the list endpoint returns no totals, so the
  honest chip is one bounded read reporting "100+" above its ceiling. The analytics overview does
  return an exact figure and was rejected for being on a different clock; that is recorded under
  _Alternatives considered_ because it is the first thing a reader of the chip alone would propose.
- **2026-08-19 — a step back is not a drop target.** The original said only that skips are legal,
  which is half the rule and the half that guards against over-restricting. Building the drag made
  the other half concrete: the pipeline has no backward move for a live application, so offering the
  gesture would mean deliberately inviting a refusal the transition menu pointedly does not offer.
  Recorded here because the two are one decision about where the client's model of the state machine
  is allowed to act.
- **2026-08-20 — the target model is traversed by target.** Building the keyboard path turned up
  that the drag library moves a lifted item by a pixel offset rather than between drop targets, so
  "four ordered targets plus a close-out zone" said nothing about how anyone without a pointer gets
  from one to the next. Recorded under _Consequences_ because a reader would otherwise assume the
  library supplies it, which is the assumption that cost this a rewrite.
- **2026-08-20 — the close-out zone, as built.** The original named a drop zone that opens an
  outcome picker and left three things open that building it settled. The zone is **revealed by the
  gesture** rather than standing permanently: closing happens once per application, and a strip
  across the board the rest of the time is weight for a rare action. The picker is **filtered by the
  state machine** rather than offering all four outcomes, which is the same rule the transition menu
  follows — offering Accepted from Applied would be inviting a refusal. And the closed chip beside
  it is **left to the re-render**, recorded under _Consequences_ because a reader of the columns
  alone would expect it to move with them.
- **2026-08-20 — the close-out zone moves beside Offer.** The original put it below the columns and
  that placement did not survive a real job search: with twenty-six applications on the board,
  closing one at the bottom of a full column meant scrolling past every card to reach the target.
  It now sits in a narrow rail after Offer. This does **not** reopen what the record rejected — four
  terminal columns would still assert an order among four unordered outcomes, and one target that
  opens a picker asserts nothing of the kind. The reserved track is recorded under _Decision_
  rather than left to the implementation because the reason for it is not aesthetic: a track
  conjured up by the gesture would move the four columns, and their measured rectangles, out from
  under the card being dragged.
- **2026-08-20 — steps back are offered after all.** The original reasoned from what the API allowed
  and got the client right; what was wrong was the API. Refusing a backward move assumed every move
  is deliberate, and in use the common case is the opposite — a card dropped in the wrong column, a
  stage picked in error — with no way to undo it, on a board whose whole gesture invites a slip. The
  aggregate now permits an active application to move to any earlier active stage and records it as
  its own kind of transition, so every active column but the card's own is a drop target and the
  left arrow walks the row the way the right one does. The paragraph this replaces is left below,
  since it was true of the pipeline that existed when it was written.
- **2026-08-19 — the unrecognised-stage column is struck.** It cannot be reached. The board reads
  one request per column, each naming a single stage, and the endpoint narrows to the stages it was
  given — so no read can answer with a row in a stage that was not asked for. The instruction
  described a board that walked a combined list, which is not the board that was built. What
  replaces it is the limitation stated plainly under _Consequences_: a stage this client never asks
  for is invisible here, and the list is where it surfaces.
- **2026-12-29 — the close-out area is always there.** It was revealed by the gesture on the grounds
  that closing happens once per application and is therefore rare. Once per application is every
  application, and most of them go nowhere else first: it is the commonest move there is, and nothing
  on the board at rest said it could be made. The heading is permanent and quieter than a column's;
  only the outline still waits for a card to be lifted.
- **2026-12-29 — a menu on the card, in place of the grip and the keyboard drag.** This record named
  a transition menu on the card from the start and it had not been built, which left dragging as the
  only way to move one. On a phone that meant holding a card against the edge of the screen until the
  board scrolled round. The keyboard drag worked, by overriding how the library measures and picks its
  targets, and took more key presses than a menu to reach the same places. The paragraph on traversal
  by target went with it, along with the entry above that explains why it was needed, which is left as
  it was written.
- **2026-12-29 — the board says what a move did.** The only sign of a successful move had been the card
  itself, and of a refused one a banner above the columns. Both are off the screen from low in a long
  column, so neither was seen.
- **2026-12-29 — one stop in each column.** Every card was two stops, so the first offer was sixty
  presses of Tab from the top of an ordinary board and two hundred on a full one. One stop a column
  with the menu behind an arrow key was the tighter form of this, and would have hidden the one
  control a keyboard cannot do without.
