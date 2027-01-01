"use client";

// The list owns client state for one reason §5 names: pages 2..n arrive after
// the render that produced page 1, and a keyset walk has to accumulate.

import { useInfiniteQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { unstable_rethrow } from "next/navigation";
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
} from "react";

import { useScopedHref } from "@/features/campaigns";
import { isTerminalStage, UNKNOWN_STAGE, type Stage } from "@/lib/enums";
import { handFocusOn } from "@/lib/hand-focus-on";
import { keyForIntent, type Intent } from "@/lib/idempotency";
import { isWorthRetrying, problemFor, successFor, undoneFor } from "@/lib/move-outcome";
import { tooManyRequests } from "@/lib/rate-limit";
import { Button } from "@/ui/button";
import { createDropdownMenuHandle } from "@/ui/dropdown-menu";
import { MoveMessage, type Message } from "@/ui/move-message";
import { RefreshButton } from "@/ui/refresh-button";

import { advanceRow } from "../actions/advance-row";
import { closeRow } from "../actions/close-row";
import { deleteApplication } from "../actions/delete-application";
import { fetchApplicationsPage } from "../actions/fetch-applications-page";
import { addingHref, type Adding } from "../adding";
import { CursorResetError } from "../cursor-reset";
import type { CustomFieldDefinition } from "../custom-field-answers";
import { filterNames, nothingFound } from "../describe-filters";
import { applicationsQueryKey, NOT_NARROWED, toSearch, type ApplicationFilters } from "../filters";
import type { Reading } from "../next-date";
import type { FirstPage, FirstPageProblem } from "../queries/list-applications";
import type { RowMoveResult } from "../row-after-move";
import { rowLink, rowMenu } from "../row-keyboard";
import { legalMoves } from "../stage-moves";
import { describeRow, type ApplicationRow } from "../to-application-row";
import { fieldsToShow, type ViewPreferences } from "../view-preferences";
import { rememberList, rememberOpened, takeReturning } from "../way-back";

import { ApplicationsTable } from "./applications-table";
import { DeleteApplicationDialog } from "./delete-application-dialog";
import { LanesExplained } from "./lanes-explained";
import { searchControl } from "./list-tools";
import { RowMenu } from "./row-menu";
import type { ListFilters, SetFilters } from "./use-list-filters";

interface Page {
  rows: ApplicationRow[];
  nextCursor: string | null;
}

type Pages = InfiniteData<Page, string | null>;

/**
 * Every page that was on the screen, by the first of them.
 *
 * The browser's Back hands the list the very page it was first given, and the rest had
 * gone with the list. Keyed by that page and not by what it was asked for, so that one
 * read again after a change brings nothing old along with it.
 */
const walked = new WeakMap<FirstPage, Pages>();

const EVERY_CAMPAIGN_THE_SAME: ReadonlyMap<string, string> = new Map();

export interface ApplicationsListProps {
  /** What the first page was fetched for, which the controls may already be ahead of. */
  filters: ApplicationFilters;
  controls: ListFilters;
  preferences: ViewPreferences;
  definitions: readonly CustomFieldDefinition[];
  campaigns: { id: string; name: string }[];
  reading: Reading;
  /** Null when it could not be read, and then nothing is remembered for it. */
  accountId: string | null;
  /** Page one, rendered by the server. Seeds the cache rather than refetching. */
  initialPage: FirstPage;
}

/**
 * A first page that was not read is not the list, so it is not kept as the list. Seeded
 * under the same key it would still be there, empty, once the real one had been read.
 */
function keyFor(
  filters: ApplicationFilters,
  fields: readonly string[],
  problem: FirstPageProblem | null,
): readonly unknown[] {
  // The fields as well, because rows read without one have no answer to it.
  return [...applicationsQueryKey(filters), fields, problem?.kind ?? null];
}

/** What a page that did not arrive says for itself, when it could say anything. */
class NextPageError extends Error {
  constructor(readonly wait: string | null) {
    super("The next page could not be read.");
    this.name = "NextPageError";
  }
}

/**
 * An action's answer, or that there was none.
 *
 * Without a connection an action rejects instead of answering, and left alone that
 * takes the whole page with it.
 */
async function answerTo<T>(asked: Promise<T>): Promise<T | { kind: "unavailable" }> {
  try {
    return await asked;
  } catch (cause) {
    // A session that has ended sends the browser to log in by the same way out.
    unstable_rethrow(cause);
    return { kind: "unavailable" };
  }
}

/** Each action is bounded to its own kind of stage, so the destination picks between them. */
function write(applicationId: string, to: Stage, idempotencyKey: string): Promise<RowMoveResult> {
  return answerTo(
    isTerminalStage(to)
      ? closeRow({ applicationId, outcome: to, idempotencyKey })
      : advanceRow({ applicationId, targetStage: to, idempotencyKey }),
  );
}

/**
 * The date a move has made worth having, when it is not there yet. Nothing reminds
 * anybody of one that was never written down.
 */
function missingDate(moved: ApplicationRow, to: Stage): { label: string; adding: Adding } | null {
  if (to === "Interview" && moved.nextInterview === null) {
    return { label: "Add interview date", adding: "interview" };
  }
  if (to === "Offer" && moved.offerDecisionDeadline === null) {
    return { label: "Add decision date", adding: "decision" };
  }

  return null;
}

/** The row as the move leaves it, for when it could not be read again. */
function movedTo(row: ApplicationRow, to: Stage): ApplicationRow {
  return isTerminalStage(to)
    ? { ...row, stage: to, nextInterview: null, lastInterview: null }
    : { ...row, stage: to, pipelineStage: to, lastInterview: null };
}

export function ApplicationsList({
  filters,
  controls,
  preferences,
  definitions,
  campaigns,
  reading,
  accountId,
  initialPage,
}: ApplicationsListProps) {
  const queryClient = useQueryClient();
  const scoped = useScopedHref();
  const { problem } = initialPage;
  const queryKey = keyFor(filters, fieldsToShow(preferences, filters.sortCustomFieldId), problem);
  const walk = JSON.stringify(queryKey);

  const {
    data,
    error,
    errorUpdateCount,
    fetchNextPage,
    hasNextPage,
    isFetchNextPageError,
    isFetchingNextPage,
  } = useInfiniteQuery({
    queryKey,
    enabled: problem === null,
    queryFn: async ({ pageParam }) => {
      const result = await fetchApplicationsPage({ filters, cursor: pageParam });

      // Thrown here rather than returned, so that TanStack treats it as a failed
      // fetch and the effect below can recognise it. On the server it was a
      // value, because a class does not survive an action.
      if (result.kind === "reset") throw new CursorResetError();
      if (result.kind === "rate-limited") {
        throw new NextPageError(tooManyRequests(result.retryAfterSeconds));
      }
      if (result.kind !== "page") throw new NextPageError(null);

      return { rows: result.rows, nextCursor: result.nextCursor };
    },
    // The cursor is a position in a walk rather than a page number, so the first
    // request carries none at all.
    initialPageParam: null as string | null,
    getNextPageParam: (lastPage: Page) => lastPage.nextCursor ?? undefined,
    // What the server already rendered. Keyed by the same filters, so changing
    // one starts a new walk with its own server-rendered first page rather than
    // seeding the new key from the old one.
    initialData: walked.get(initialPage) ?? { pages: [initialPage], pageParams: [null] },
    // A stale cursor is not worth retrying: the answer is a new walk, and the
    // effect below starts one.
    retry: false,
  });

  useEffect(() => {
    if (!(error instanceof CursorResetError)) return;

    // Drop every page and walk again from the top. The user sees the list
    // refresh; nothing tells them about a cursor, which is not a thing they have
    // one of.
    void queryClient.resetQueries({ queryKey });
  }, [error, queryClient, queryKey]);

  const rows = data.pages.flatMap((page) => page.rows);

  // Said when the list becomes another one, and not when it first arrives.
  const [told, setTold] = useState({ walk, hasChanged: false });
  if (told.walk !== walk) setTold({ walk, hasChanged: true });

  const frame = useRef<HTMLDivElement>(null);
  const [isHeld, setIsHeld] = useState(false);

  /**
   * For the headings alone, which stay at the top of the screen while the rows go by.
   *
   * Fewer rows than that make the page too short to be scrolled so far, and the heading
   * that was pressed would go off down the screen. The list keeps a screen's height for
   * as long as it takes, and the new rows start right under the headings.
   */
  const setFromHeading: SetFilters = (changes, options) => {
    setIsHeld((frame.current?.getBoundingClientRect().top ?? 0) < 0);

    return controls.setFilters(changes, options);
  };

  const toFirstRow = useEffectEvent(() => {
    if (isHeld) frame.current?.scrollIntoView({ block: "start" });
  });
  useLayoutEffect(() => {
    toFirstRow();
  }, [walk]);

  /** The button that asked for more, until they are here. */
  const asked = useRef<{ button: HTMLElement; byKeyboard: boolean } | null>(null);
  const pageCount = data.pages.length;
  const newest = data.pages.at(-1)?.rows[0]?.id;

  useEffect(() => {
    const from = asked.current;
    asked.current = null;
    // One page again is a walk that started over, and its rows are not what was asked for.
    if (from === null || newest === undefined || pageCount === 1) return;

    // Anybody who has gone somewhere else since is left there.
    const { activeElement } = document;
    if (activeElement !== from.button && activeElement !== document.body) return;

    rowLink(newest)?.focus({ preventScroll: !from.byKeyboard });
  }, [pageCount, newest]);

  // What the rows are of, and what the controls ask for. The address is neither: while
  // two changes overlap it goes back to the first as that arrives.
  const shownFor = toSearch(filters);

  useEffect(() => {
    walked.set(initialPage, data as Pages);
  }, [initialPage, data]);

  /** The row the reader has come back from, until they have been shown it. */
  const returning = useRef<{ id: string; pages: number } | null>(null);

  // Before it is remembered again, and once: by the next time this has changed the
  // reader is asking for something else.
  const begin = useEffectEvent(() => {
    if (accountId !== null) returning.current ??= takeReturning(accountId, shownFor);
  });
  useEffect(() => {
    begin();
  }, []);

  useEffect(() => {
    if (accountId !== null) rememberList(accountId, shownFor);
  }, [accountId, shownFor]);

  const showReturned = useEffectEvent(() => {
    if (returning.current === null || isFetchingNextPage) return;

    const { id, pages } = returning.current;
    const link = rowLink(id);

    if (link === null && pageCount < pages && hasNextPage && !isFetchNextPageError) {
      void fetchNextPage();
      return;
    }

    returning.current = null;
    if (link === null) return;

    link.focus({ preventScroll: true });
    const { top, bottom } = link.getBoundingClientRect();
    if (top < 0 || bottom > window.innerHeight) link.scrollIntoView({ block: "center" });
  });
  useEffect(() => {
    showReturned();
  }, [pageCount, isFetchingNextPage, isFetchNextPageError]);

  /**
   * Changes rows of the walk where they are.
   *
   * An action revalidating `/applications` cannot do this. The pages here were
   * seeded once from the server's first page and accumulated by the browser
   * after it; a query already holding data ignores a fresh `initialData`, so a
   * re-render leaves every row exactly as it was. Whoever owns the cache repairs
   * the cache.
   *
   * The walk is not restarted. A reset would refetch every page the reader has
   * loaded and scroll them back to the top, which is a heavy answer to one row
   * changing - and the cursors stay valid, because a keyset walk is positioned by
   * the last row it returned rather than by an offset that a delete would shift.
   */
  const changeRows = (change: (rows: ApplicationRow[]) => ApplicationRow[]) => {
    queryClient.setQueryData<Pages>(queryKey, (current) =>
      current === undefined
        ? current
        : {
            ...current,
            pages: current.pages.map((page) => ({ ...page, rows: change(page.rows) })),
          },
    );
  };

  /** The one menu every row's button opens. */
  const [menu] = useState(() => createDropdownMenuHandle<ApplicationRow>());

  /**
   * Where focus belongs once the dialog has closed or the message has been answered: the
   * button of the row it was about, or the row that took its place. Looked up at the
   * time, because that row may be gone.
   */
  const returnTo = useRef<{ rowId: string; removed: boolean } | null>(null);

  const returnFocus = (): HTMLElement | null => {
    if (returnTo.current === null) return null;

    const { rowId, removed } = returnTo.current;
    return removed ? rowLink(rowId) : rowMenu(rowId);
  };

  /** What the last move or delete did, and what can be done about it. */
  const [message, setMessage] = useState<Message | null>(null);
  const dismiss = useCallback(() => {
    setMessage(null);
  }, [setMessage]);

  const [movingId, setMovingId] = useState<string | null>(null);
  const [, startMoving] = useTransition();

  // The key belongs to the destination, so asking for the same move twice is one intent
  // and asking for another is a second.
  const intent = useRef<Intent | null>(null);

  /**
   * One move, whether it was picked from the menu or asked for by the message.
   *
   * The row stays where it is, even when it no longer belongs under the filter or in
   * that place in the order. One that left as it was changed could not be checked, or
   * put back.
   */
  const move = (row: ApplicationRow, to: Stage, { undoing = false } = {}) => {
    const from = row.stage;
    // The menu offers no move out of a stage this build does not know.
    if (from === UNKNOWN_STAGE) return;

    returnTo.current = { rowId: row.id, removed: false };

    const subject = describeRow(row);

    intent.current = keyForIntent(intent.current, `${row.id}:${to}`);
    const { key } = intent.current;

    setMovingId(row.id);

    startMoving(async () => {
      const result = await write(row.id, to, key);
      const moved =
        result.kind !== "moved"
          ? row
          : result.row === null
            ? movedTo(row, to)
            : // Read again without them, and a move changes none of them.
              { ...result.row, customFields: row.customFields };

      setMovingId(null);

      if (result.kind === "moved") {
        intent.current = null;
        changeRows((current) => current.map((each) => (each.id === row.id ? moved : each)));
      }

      const answer =
        (next: ApplicationRow, target: Stage, options?: { undoing: boolean }) => () => {
          setMessage((current) => (current === null ? null : { ...current, answering: true }));
          move(next, target, options);
        };

      const problem = problemFor(result, subject, to);
      if (problem !== null) {
        setMessage({
          kind: "refused",
          answering: false,
          text: problem,
          action: isWorthRetrying(result)
            ? { kind: "retry", run: answer(row, to, { undoing }) }
            : null,
        });
        return;
      }

      // An accepted offer that was reopened cannot go straight back: the pipeline lets
      // one be accepted from Offer alone. Nor is an undo offered on an undo, which would
      // be a button for changing one's mind for ever.
      const { advanceTo, closeAs } = legalMoves(to);
      const canUndo = !undoing && [...advanceTo, ...closeAs].includes(from);
      const missing = undoing ? null : missingDate(moved, to);

      setMessage({
        kind: "done",
        answering: false,
        text: undoing ? undoneFor(subject, from, to) : successFor(subject, to),
        action: canUndo ? { kind: "undo", run: answer(moved, from, { undoing: true }) } : null,
        next: missing && {
          label: missing.label,
          href: scoped(addingHref(row.id, missing.adding)),
        },
      });
    });
  };

  const [deleting, setDeleting] = useState<ApplicationRow | null>(null);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);

  // By what the list may hold and not by what it happens to. The same row would
  // otherwise gain and lose the name as the filters around it changed.
  const campaignNames =
    filters.campaignId === null && campaigns.length > 1
      ? new Map(campaigns.map(({ id, name }) => [id, name]))
      : EVERY_CAMPAIGN_THE_SAME;

  const isSearched = (filters.query ?? "").trim() !== "";
  const hasOtherFilters = filterNames(filters, definitions).length > 0;

  return (
    <div ref={frame} className={isHeld ? "min-h-dvh" : undefined}>
      {/* Live as well as a status, so that an open dialog does not hide it. New each time,
          so that the same answer to another question is said again. */}
      <p id="list-status" role="status" aria-live="polite" className="sr-only">
        {told.hasChanged && problem === null && (
          <span key={walk}>{rows.length === 0 ? "No applications match." : "List updated."}</span>
        )}
      </p>

      <ApplicationsTable
        {...controls}
        setFilters={setFromHeading}
        rows={rows}
        density={preferences.density}
        details={preferences.shown}
        definitions={definitions}
        campaignNames={campaignNames}
        reading={reading}
        menu={menu}
        movingId={movingId}
        onOpen={(rowId) => {
          if (accountId !== null) {
            rememberOpened(accountId, toSearch(controls.filters), rowId, pageCount);
          }
        }}
      />

      {problem?.kind === "unread" && (
        // In place of the rows and of nothing else. The headings above are filters, and
        // pressing one again may be the way back.
        <div
          role="alert"
          className="mt-4 rounded-lg border border-border px-6 py-12 text-center text-sm"
        >
          <p className="font-medium text-foreground">We could not load your applications</p>
          <p className="mx-auto mt-1 mb-4 max-w-prose text-balance text-muted-foreground">
            {problem.text}
          </p>
          <RefreshButton ref={handFocusOn(() => rowLink() ?? searchControl())} />
        </div>
      )}

      {rows.length === 0 && problem === null && (
        // Distinct from the empty account, which the page renders instead of this whole
        // component. Nothing is wrong here - the filters just do not match anything - and
        // what is above stays on screen so that it can be undone.
        <div className="mt-4 flex flex-col items-center gap-4 rounded-lg border border-dashed border-border px-6 py-12 text-center">
          <p className="max-w-prose text-sm text-balance wrap-anywhere text-muted-foreground">
            {nothingFound(filters, definitions)}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            {/* Whichever of these is pressed takes them both away. Not under a finger,
                where a field that takes focus brings up a keyboard over the list that has
                just come back. */}
            {isSearched && (
              <Button
                ref={handFocusOn((byKeyboard) => (byKeyboard ? searchControl() : null))}
                type="button"
                variant="outline"
                onClick={() => {
                  void controls.setFilters({ query: null });
                }}
              >
                Clear search
              </Button>
            )}
            {hasOtherFilters && (
              <Button
                ref={handFocusOn((byKeyboard) => (byKeyboard ? searchControl() : null))}
                type="button"
                variant="outline"
                onClick={() => {
                  void controls.setFilters(NOT_NARROWED);
                }}
              >
                Clear all
              </Button>
            )}
          </div>
        </div>
      )}

      <LoadMore
        // Remounted when the filters change, which is what gives a new walk its
        // own automatic first step. Holding that in state and clearing it from
        // an effect would be the same thing with a render in between.
        key={walk}
        hasNextPage={hasNextPage}
        isFetching={isFetchingNextPage}
        hasFailed={isFetchNextPageError && !(error instanceof CursorResetError)}
        failures={errorUpdateCount}
        wait={error instanceof NextPageError ? error.wait : null}
        onLoadMore={(button) => {
          asked.current = button && { button, byKeyboard: button.matches(":focus-visible") };
          void fetchNextPage();
        }}
      />

      {!hasNextPage && pageCount > 1 && (
        <p className="pt-4 text-center text-sm text-muted-foreground">That is all of them.</p>
      )}

      {rows.length > 0 && !preferences.lanesExplained && (
        <LanesExplained returnFocus={() => rowLink(rows.at(-1)?.id)} />
      )}

      <RowMenu
        menu={menu}
        onMove={(row, to) => {
          setMessage(null);
          move(row, to);
        }}
        onDelete={(row) => {
          setMessage(null);
          returnTo.current = { rowId: row.id, removed: false };
          setDeleting(row);
          setIsDeleteOpen(true);
        }}
      />

      {deleting !== null && (
        <DeleteApplicationDialog
          subject={describeRow(deleting)}
          open={isDeleteOpen}
          onOpenChange={setIsDeleteOpen}
          returnFocus={returnFocus}
          onConfirm={async () => {
            const result = await answerTo(deleteApplication({ applicationId: deleting.id }));

            if (result.kind === "deleted") {
              const at = rows.findIndex((row) => row.id === deleting.id);
              const beside = rows[at + 1] ?? rows[at - 1];

              returnTo.current = beside === undefined ? null : { rowId: beside.id, removed: true };
              changeRows((current) => current.filter((row) => row.id !== deleting.id));
              setMessage({
                kind: "done",
                answering: false,
                text: `${describeRow(deleting)} was deleted.`,
                action: null,
              });
            }

            return result;
          }}
        />
      )}

      <MoveMessage message={message} onDismiss={dismiss} returnFocus={returnFocus} />
    </div>
  );
}

interface LoadMoreProps {
  hasNextPage: boolean;
  isFetching: boolean;
  hasFailed: boolean;
  /** How many times so far, so that failing again is said again. */
  failures: number;
  /** What the API said about trying again, if it said anything. */
  wait: string | null;
  /** With the button that was pressed, or without one when nobody asked. */
  onLoadMore: (button: HTMLElement | null) => void;
}

/**
 * Page two arrives on its own; every page after it waits to be asked for.
 *
 * Keyset paging is forward-only and there is no total, so a footer that never
 * arrives is worse than a button - but making somebody click for the second
 * screenful of a list they have just opened is worse again. One automatic page
 * covers the common case and the button keeps the long case controllable.
 *
 * The automatic step is spent **once per walk**, tracked here rather than
 * inferred from how many pages are loaded. Those two are not the same thing: a
 * stale cursor resets the list back to one page while the reader is still at the
 * bottom of it, and a count-based rule reads that as "first time at the end" and
 * immediately fetches again - so a reset nobody asked for turns into another
 * request, and the reset itself is never visible. Spending it once means the
 * button is what appears instead, which is also the honest offer: the list moved
 * under them, and going further is now their call.
 *
 * No count on the button, for the same reason there is none anywhere else: the
 * only number available is how many rows happen to be loaded, and that reads as
 * a total.
 */
function LoadMore({
  hasNextPage,
  isFetching,
  hasFailed,
  failures,
  wait,
  onLoadMore,
}: LoadMoreProps) {
  const sentinel = useRef<HTMLDivElement>(null);
  const [autoLoadSpent, setAutoLoadSpent] = useState(false);

  useEffect(() => {
    if (autoLoadSpent || !hasNextPage || isFetching) return;

    const target = sentinel.current;
    if (target === null) return;

    const observer = new IntersectionObserver((entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;

      setAutoLoadSpent(true);
      onLoadMore(null);
    });

    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, [autoLoadSpent, hasNextPage, isFetching, onLoadMore]);

  if (!hasNextPage) return null;

  return (
    <div ref={sentinel} className="flex flex-col items-center gap-3 py-4">
      {hasFailed && (
        <p key={failures} role="alert" className="text-center text-sm text-muted-foreground">
          The next applications could not be loaded.{wait !== null && ` ${wait}`}
        </p>
      )}
      {autoLoadSpent && (
        <Button
          type="button"
          variant="outline"
          disabled={isFetching}
          focusableWhenDisabled
          onClick={(event) => {
            onLoadMore(event.currentTarget);
          }}
        >
          {isFetching ? "Loading…" : hasFailed ? "Try again" : "Load more"}
        </Button>
      )}
    </div>
  );
}
