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
  nobody has replied to, or an offer's decision date, in the board's own wording. Before those come the
  dates that have gone and are still owed something: an offer nobody has answered, and for a week an
  interview with no result. Rows with nothing ahead follow, the open ones before the closed and each
  newest applied first. What counts is the API's rule, repeated in the client because the row carries
  the dates and not which of them won.
- **Only a date that asks something of the user stands out in the list.** An interview or a decision
  within three days is a chip, and an answer that is late is at full strength. A closing date is quiet
  however near, because the application is already in.
- **A strip over the list holds three dates that are the user's own**: late answers first, then
  interviews with no result, then what is ahead. What has gone takes two of the three at most while
  anything is ahead, so that it cannot hide the next interview. It is a read of its own, so that a
  filter or a search cannot hide what is due, and losing it costs the strip and not the list.
- **The strip is always there and always as tall.** The list is under it, and would otherwise jump once
  the dates arrived or the last of them was dealt with. Empty, it says that nothing is due.
- **Everything over the list fits in what is left once one application can be read whole.** On a phone,
  and on any screen under 32rem high, the strip is one line: the first date, what it is for in a word or
  two, and the other two behind a button. A phone's tools are one line as well, with the search behind a
  button and All, Active and Closed in a menu. A screen that is short and not narrow, which is a phone on
  its side or a laptop at 200%, puts the title, the strip and the way to add one on the same line.
- **A move that makes a date worth having offers to add it**, in the message that confirms the move.
  Nothing reminds anybody of a date that was never written down. The link opens the application with the
  form for it already open, and the address drops that once it is closed.
- **One table at every width.** Below 1024px the lanes go under the role, across the whole row, with
  their headings still over them; from there up they are a column. The lanes have to line up with each
  other to mean anything, so there is no second layout to switch to. A row laid out as a grid is no
  longer a row to every browser, so the roles are stated in the markup.
- **What a row says beyond its company goes on the line under the role** and not in columns: the
  campaign while the list may hold more than one, and location, work mode, source and the account's own
  fields for whoever asks. Columns would take the width from the lanes and could not be shown on a
  phone. Pay can be asked for there below 1280px, where its column is not. An own field is said with its
  label, and the one the list is sorted by is always said.
- **A cell with nothing to say is left empty.** Two columns in three rows of four held a dash, which is
  a column of marks to look past. Pay is shortened from a million up, and the day somebody applied joins
  its age from 1440px. It was a tooltip over the whole row, which a finger never saw.
- **Whatever narrows the list is on the screen while it does.** The lanes and All, Active and Closed
  show it themselves. What was picked in a panel stands beside the tools by name, and comes out again
  from there. One press clears everything, and an empty list names what made it so.
- **Each change to a filter is a step for the browser's Back**, and a search is one step however much was
  typed.
- **The way back from an application is to the list as it was left**, at the row that was opened, with
  every page that had been loaded. The tab remembers what was asked, by account, and the address of an
  application does not carry it: a link to one is about that application. Back puts up the pages that
  were there. Any other way reads the list again, as far as that row.
- **A row is a link from edge to edge with a menu on top of it**, as a card on the board is, and the
  menu holds the board's moves with Delete under them.
- **Several can be closed out at once**, which is what a search leaves most of. Select, in the tools,
  turns every open row into a box to tick from edge to edge, and a bar fixed to the bottom of the screen
  closes them out as Rejected, Withdrawn or Ghosted in one request (backend ADR 0019). One Undo puts each
  back in the stage it was in. A closed row cannot be picked, and is not a link for as long as this
  lasts, because opening it would lose what had been. A filter, a search or a sort empties the
  selection: nobody should close out an application they cannot see. The ones that could not be closed
  are named, and the rest are closed all the same.
- **The bar counts what is ticked**, where nothing else here gives a number. The list cannot know its own
  total, and it does know what somebody has picked out of it.
- **The list is one stop for Tab**, a row and its menu, and the arrow keys go between rows as they do
  between cards. Two stops a row were fifty to a page. A link at the start of the page skips to it.
- **An application is fetched ahead once somebody looks like opening it**, and not because it is on the
  screen. Its page reads it to name the browser's tab, so a list of links read every application in view.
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
- An account with nothing due gives the strip's height to saying so.

## Alternatives considered

- **Sections by what each application is waiting for** — coming up, waiting to hear, closed. It answers
  what to do next and not where the search stalls, and a sort and a filter mean little across sections.
- **A box on every row all the time.** One press fewer for something done once a month, and a column of
  boxes to look past on every other visit.
- **Moving or deleting several.** Moving several along the pipeline together is rare, and a deletion
  cannot be undone.
- **Bars on a calendar.** The age of everything at a glance, and a phone has no room for it.
- **A lane showing only what is there now.** One fewer parameter, at the cost of a heading that empties
  part of its own column.

## Revision history

- **2026-12-30 — original.** The lanes, what the headings filter to, the order, the strip, and one table
  at every width.
- **2027-01-01 — empty cells, pay and dates.** What the columns say when there is little to say, or a lot.
- **2027-01-01 — closing out several.** Ten applications nobody had answered took ten menus.
- **2027-01-01 — the keyboard, and what opening the list costs.** Two thirds of the API calls it made
  were for applications nobody had opened, and the rest waited for each other in three rounds.
- **2027-01-01 — small and short screens.** On the smallest phones, and on a laptop zoomed to 200%, what
  stood over the list filled the first screen and no application was on it.
- **2027-01-01 — filters that say what they are, and the way back.** A filter picked in a panel left only
  a tinted button behind it, the order by an own field left nothing at all, and the link back from an
  application led to the whole list. The campaign's name had gone by the rows that happened to be
  loaded, so the same row gained and lost it as the filters changed.
- **2027-01-01 — a failed read, and what is announced.** The original left a first page that could not be
  read to the route's error boundary, which took away the filters that would have undone it. It also said
  nothing to a screen reader about a list that had changed.
- **2027-01-01 — dates that have gone.** An offer whose decision date had passed left the strip, and with
  no other date the strip left the page, so the most urgent thing in the account was among the quietest
  text on it. An interview left both at the moment there was a result to record. The strip also stopped
  disappearing, and closing dates stopped competing with the user's own.
