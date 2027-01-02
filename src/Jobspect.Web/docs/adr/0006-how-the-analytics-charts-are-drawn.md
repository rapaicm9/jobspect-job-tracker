# 0006 — How the analytics charts are drawn, and what they may say

- **Status:** Accepted
- **Date:** 2026-12-24
- **Amended:** 2027-01-02 — the funnel says what became of the applications at each stage, and names the
  one where the search stalls. See _Revision history_.

## Context

Analytics is the first screen here with charts, and the first where a mistake is invisible. A board
with a missing card looks wrong. A chart with a missing value looks like a different, plausible
answer: a rate of 0% for an account that has no rate yet, or a funnel converting at 167%.

Two constraints come from elsewhere. The Content-Security-Policy is nonce-based, so the browser drops
any `style` attribute that arrives in server HTML. And the figures come from a read model (backend
ADR 0016) that distinguishes null from zero and leaves out weeks and stages it has nothing for.

## Decision

### Drawn in the browser, readable without the drawing

**Recharts, mounted on the client only.** It sizes its container with a `style` attribute. Rendered
on the server that attribute is dropped, the container measures no height, and nothing is drawn. Set
from script, the same style is allowed. Loading the drawing code on demand also keeps it away from
every screen without a chart.

**A chart over time is one labelled image beside a table.** The image carries a sentence stating its
figures. The table is server-rendered and holds every value, so it does not depend on the drawing
code arriving, and a drawing that cannot be fetched says so and leaves the table standing.

**In a bar chart only the bars are drawn.** Names and figures are text in the page, and the drawing is
hidden from assistive technology, which has the text. Text can wrap, be a link, grow with the reader's
font and take the colours of a high contrast theme, and Recharts' labels do none of the four. The
drawing asks where each row came out and puts its bar there, so a name on two lines moves nothing else. Recharts'
own accessibility layer is off: it makes each chart a focusable `application`, a second and worse
route to what the table already gives.

**Every mark prints its value**, zeros included. A tooltip is an extra for a pointer and never the
only place a figure appears.

**One chart has a list under it instead of a table.** A bar of the stall chart is in up to four parts,
and on a phone a part can be a few pixels wide, with no room for a figure. So each stage has a row under
the chart with every count beside a swatch of its part. The row is the key as well, and a table below it
would say the same things a third time.

### Absent is not zero

A figure that can be absent is typed as nullable from the response to the component, which has to say
something about it by name. Zeros are supplied in exactly two places, where an absence means one: a
stage missing from the snapshot, and a week or month missing between two known ones.

A true zero can mislead as well. Five applications sent last week with no reply are a rate of 0%, and a
median of two waits is two people's inboxes. Under ten applications the screen gives counts and no
percentages, and under five it gives no typical time. It says how many there are instead.

Only the drawn window is filled in: 26 weeks, or 24 months. Both dates are typed by the user, and
filling from the first of them could mean filling from the year 1. The table lists the drawn window,
zeros included and newest first. Whatever was recorded before it is behind a second press.

### A week that is not over is drawn apart

Its count is still going to move. As a point like the others, a Tuesday would end the line in a fall that
has not happened. It is a hollow point at the end of a dashed stretch, and the caption says what it is.
Which week is the current one comes from the goal, because it depends on the account's timezone. Without
that every point is drawn alike and the caption says nothing about it.

### The stall is a share of what has left a stage

A funnel invites the reader to take one step from the one before and call the difference lost. That
difference also holds the applications still waiting and the ones that skipped a stage, so two weeks into
a search with no replies it says that everything has been lost. Each bar is therefore split into what
went further, what is still waiting and what stopped.

- **Stopped is rejected or ghosted.** Withdrawing is the user's own choice. It is drawn and counted, and
  it never makes a stage the one where the search stalls.
- **The stage named is the one that stops the largest share of the applications that are no longer
  waiting there**, the earlier one on a tie. By number it would be Applied in nearly every search,
  because every application passes through it.
- **At least five have to have left a stage before it can be named.** Until then the sentence says that
  nothing has stopped yet, or that there are too few to tell.
- **Nothing goes further than an offer**, so there the first part is the offers accepted.

### Every panel waits for itself

The plan and the overview decide which panels there are, so the page waits for those two. Each of the
others has a boundary of its own and a placeholder of its final height, so a slow read holds up one panel
and moves none. A panel that fails says so without vouching for the rest, unless it has asked. When
everything has failed it is said once.

### Funnel percentages are of everything applied to

Not of the stage before. The pipeline lets an application skip a stage, and the read model records
only stages actually reached, so more can reach Interview than Screening. Conversion between the two
would then pass 100%.

### The weekly goal is drawn only against every campaign

The goal belongs to the account. Drawn across one campaign's line it would measure that campaign
against a number nobody set for it, so with a campaign chosen the line is left out and the caption
says why.

It starts in the week the target was last changed. Run across the whole chart, a goal set this morning
would read as half a year of missing it.

### Sources and work modes say how many heard back

Each bar is what was sent, with the part that got a reply solid, and it prints both counts. Which board
most applications went through is something the user already knows. There is no percentage, because most
sources hold a handful.

### The figures say what period they cover, and compare it with nothing

The page names the earliest applied date. It does not set the last three months against the ones before:
recent applications are the ones still waiting, so the comparison would always say that things are
getting worse.

## Consequences

- A chart appears a moment after its panel. The space is held at its final height, so nothing moves.
- Recharts brings Redux Toolkit and immer with it. They are its internals. Nothing here programs
  against them, and this application still has no global state manager.
- A bar of zero needs a custom shape, or Recharts drops the bar and its label with it.
- Tests assert each of the above in a browser, against a production build: chart size, no new policy
  violations, the zero labels, the table with the drawing refused, and no Recharts on a screen
  without a chart.

## Alternatives considered

- **Hand-written SVG, rendered on the server.** No client code and no policy question, since geometry
  goes in attributes rather than styles. Rejected in favour of a maintained library that supplies
  axes and tooltips. If the library's weight or a major version becomes a problem, the frame, the
  tables and the arithmetic do not depend on it.
- **Conversion from the previous stage**, with a note wherever it passes 100%. Rejected: a figure
  that needs an apology is the wrong figure.
- **A date-range control on the trend.** Not built. Nobody has asked for one, and the table already
  holds what falls outside the window.

## Revision history

- **2026-12-24 — original.** Recharts on the client, a table beside every chart, absent told from zero,
  percentages of everything applied to, and a goal that is never drawn against one campaign.
- **2027-01-02 — where the search stalls.** The largest drop was worked out by taking one step of the
  funnel from the one before. Of 35 applications it called lost in a search of 57, 21 had stopped, 11 were
  waiting and 3 had gone further without that stage. The API now says what became of them (backend ADR
  0016), the chart draws it, and the stage is picked by share. Recharts stayed for it, with the chips and
  the times in a list under the chart, because nothing it draws can hold them. Source and work mode gained
  their replies, the goal line its start, and the page the period it covers.
- **2027-01-02 — short searches, slow reads and failures.** The original told a search two weeks old that
  0% of it had worked. It also read everything before drawing anything, and had each of four failed panels
  say that the rest of the page was up to date.
- **2027-01-02 — narrow screens, large text, high contrast and paper.** Every label was part of the
  drawing. On a phone the names and the room kept for figures took 216 of 308 pixels, names were cut at 16
  characters at any width, and at twice the text size nothing in a chart grew. In a high contrast theme of
  the other lightness, and printed from dark, the names and figures were not there at all.
- **2027-01-02 — in plainer words.** The table left out the weeks the chart drew as zeros. A custom field
  drew the applications without an answer as a bar, which was often the longest, and a number field was
  given in quartiles. Those without an answer are a count beside the chart, as they already were for
  numbers and dates, and a number field says what the middle one is and what half of them are between.
- **2027-01-02 — a week that is not over.** It was a point like the others, and it is drawn apart. The
  table ran oldest first, so after a year and a half this week was the last of 76 rows. It runs newest
  first, and keeps what came before the chart behind a press.
