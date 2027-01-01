# 0008 — The applications list is drawn in lanes

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

The list is the only screen that holds every application, open and closed. As a table with a Stage
column it was an archive: it said how each one ended and not where, so a page of rejections looked the
same whether they came before anybody replied or after the third interview. It carried the dates that
need acting on and showed one of them. Below 768px it became a list of cards, each a stack of labelled
facts, and a phone's first screen held none of them.

Where a search stalls and what is due next are the two things the product is for, and the API could
answer neither for a list. It now returns how far along the pipeline each application got, orders by
the next date on it, and carries its next interview (backend ADR 0008).

## Decision

**The Stage column is four lanes, Applied to Offer, and a line runs from Applied to the lane an
application is in.** Its chip sits at the end of the line. A closed application stops in the lane it was
closed from, with a grey line and its outcome, so the page shows where things end without anybody
counting. The drawing is hidden from a screen reader and said in words: "Rejected at Interview".

- **The lane headings are filters, and a lane is everything whose line ends in it**, open or closed.
  Filtering to what is there now would take rows out of the lane that the reader can see in it. All,
  Active and Closed narrow it from the other side, and the two compose.
- **The URL says these as two parameters.** `stage` is where an application is, outcomes included, and
  `lane` is how far it got. A link naming some of the active stages, which is how every link to this
  list was written before, is read as the open applications in those lanes.
- **It opens with what is due soonest.** The next date is an interview, the closing date of a posting
  nobody has replied to, or an offer's decision date, in the board's own wording. Rows with nothing
  ahead follow, newest applied first. What counts is the API's rule, repeated in the client because the
  row carries the dates and not which of them won.
- **A strip over the list holds the next three dates that are the user's own**: an interview or a
  decision, and never a closing date, because the application is already in. It is a read of its own, so
  that a filter or a search cannot hide what is due, and losing it costs the strip and not the list.
- **One table at every width.** Below 1024px the lanes go under the role, across the whole row, with
  their headings still over them; from there up they are a column. The lanes have to line up with each
  other to mean anything, so there is no second layout to switch to. A row laid out as a grid is no
  longer a row to every browser, so the roles are stated in the markup.
- **What a row says beyond its company goes on the line under the role** and not in columns: the
  campaign when more than one is in view, and location, work mode and source for whoever asks. Columns
  would take the width from the lanes and could not be shown on a phone.
- **A row is a link from edge to edge with a menu on top of it**, as a card on the board is, and the
  menu holds the board's moves with Delete under them.
- **A row that has been moved stays where it is**, even when it no longer belongs under the filter or in
  that place in the order. One that left as it was changed could not be checked or put back. The action
  returns the row as it now stands (ADR 0005), because a reopened application has an interview again and
  a closed row does not say so.
- **A read that fails costs the rows and nothing else.** The title, the strip and the filters stay,
  because a filter is often what was just pressed and pressing it again is the way back. The notice says
  how long to wait when the API did. Without the account's time zone the rows are not read at all: every
  date on them would be a guess, and a day out about an interview is worse than nothing.
- **What changes the list is said as well as shown.** A filter, a search or a sort is announced to a
  screen reader once its rows are there, as a list that was updated or one with nothing in it, and never
  with a number, because the API returns no total. A delete is announced in the message a move uses.

## Consequences

- Sorting by when a posting closes is gone. The next date answers the question it was asked for, and an
  old link that asks for it opens in the default order.
- A stage this build does not know, and a closed application with no record of how it was closed, are
  drawn in the first lane without a line.
- The list and the strip are two requests where there was one.
- Text in a row cannot be selected, as on the board.

## Alternatives considered

- **Sections by what each application is waiting for** — coming up, waiting to hear, closed. It answers
  what to do next and not where the search stalls, and a sort and a filter mean little across sections.
- **Bars on a calendar.** The age of everything at a glance, and a phone has no room for it.
- **A lane showing only what is there now.** One fewer parameter, at the cost of a heading that empties
  part of its own column.

## Revision history

- **2026-12-30 — original.** The lanes, what the headings filter to, the order, the strip, and one table
  at every width.
- **2027-01-01 — a failed read, and what is announced.** The original left a first page that could not be
  read to the route's error boundary, which took away the filters that would have undone it. It also said
  nothing to a screen reader about a list that had changed.
