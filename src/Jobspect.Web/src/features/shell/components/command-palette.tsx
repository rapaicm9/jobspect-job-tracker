"use client";

// Client from top to bottom: it owns open state, a global key handler and what has
// been typed.

import { Combobox } from "@base-ui/react/combobox";
import { Dialog } from "@base-ui/react/dialog";
import { useRouter } from "next/navigation";
import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from "react";

import {
  ALL_CAMPAIGNS_LABEL,
  useCampaignScope,
  useScopedHref,
  type Campaign,
} from "@/features/campaigns";
import { shortcutHint } from "@/lib/shortcut";
import { cn } from "@/lib/utils";
import { DialogOverlay } from "@/ui/dialog";

import { findApplications } from "../actions/find-applications";
import {
  describeFound,
  MAX_SEARCH_LENGTH,
  MIN_SEARCH_LENGTH,
  stillMatching,
  type FoundApplication,
  type FoundApplications,
} from "../found-applications";
import { NAV_ITEMS } from "../nav-items";

interface Command {
  /** Tells it from every other row, an application of the same name included. */
  key: string;
  label: string;
  /** What kind of thing it is. */
  hint: string;
  run: () => void;
}

/** Long enough that a word is one request rather than one for each letter. */
const TYPING_PAUSE_MS = 200;

type Search =
  { kind: "idle" } | { kind: "searching"; last: FoundApplication[] } | FoundApplications;

export interface CommandPaletteProps {
  campaigns: Campaign[];
}

export function CommandPalette({ campaigns }: CommandPaletteProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [, setCampaignId] = useCampaignScope();
  const scopedHref = useScopedHref();

  const { contains } = Combobox.useFilter({ sensitivity: "base" });
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState<Search>({ kind: "idle" });
  const pause = useRef<ReturnType<typeof setTimeout>>(undefined);
  /** Counts what has been asked for, so that a late answer to an old question is dropped. */
  const asked = useRef(0);

  const goTo = (href: string) => () => {
    router.push(scopedHref(href));
  };
  const switchTo = (id: string | null) => () => {
    void setCampaignId(id);
  };

  const commands: Command[] = [
    // A route like the destinations beside it, which is what lets the palette reach
    // it from whichever screen the user is on.
    {
      key: "create",
      label: "Add application",
      hint: "Create",
      run: goTo("/applications/new"),
    },
    ...NAV_ITEMS.map(({ label, href }) => ({
      key: href,
      label,
      hint: "Go to",
      run: goTo(href),
    })),
    // Only offered when there is a choice, for the same reason the switcher is hidden
    // then: a command that changes nothing is noise in a list meant to be scanned.
    ...(campaigns.length > 1
      ? [
          { key: "all", label: ALL_CAMPAIGNS_LABEL, hint: "Campaign", run: switchTo(null) },
          ...campaigns.map(({ id, name }) => ({
            key: id,
            label: name,
            hint: "Campaign",
            run: switchTo(id),
          })),
        ]
      : []),
  ];

  const listed =
    search.kind === "found" ? search.applications : search.kind === "searching" ? search.last : [];
  const applications: Command[] = stillMatching(listed, query).map((application) => ({
    key: application.id,
    label: describeFound(application),
    hint: application.stage,
    run: goTo(`/applications/${application.id}`),
  }));

  const items = [
    ...commands.filter(({ label, hint }) => contains(`${hint} ${label}`, query)),
    ...applications,
  ];

  const lookFor = (text: string) => {
    setQuery(text);
    clearTimeout(pause.current);
    asked.current += 1;

    const question = asked.current;
    const words = text.trim();
    if (words.length < MIN_SEARCH_LENGTH) {
      setSearch({ kind: "idle" });
      return;
    }

    setSearch({ kind: "searching", last: listed });
    pause.current = setTimeout(() => {
      findApplications({ query: words })
        // The request itself not getting through, which an action cannot return.
        .catch((): FoundApplications => ({ kind: "failed" }))
        .then((answer) => {
          if (asked.current === question) setSearch(answer);
        });
    }, TYPING_PAUSE_MS);
  };

  const changeOpen = (next: boolean) => {
    setOpen(next);
    // Opened ready rather than where it was left.
    if (!next) lookFor("");
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;

    // Ctrl+K is the browser's own search shortcut, so this only works if the
    // event is claimed.
    event.preventDefault();
    changeOpen(!open);
  });

  useEffect(() => {
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  return (
    <>
      <PaletteTrigger
        onOpen={() => {
          setOpen(true);
        }}
      />

      <Dialog.Root open={open} onOpenChange={changeOpen}>
        <Dialog.Portal>
          <DialogOverlay />

          <Dialog.Popup
            className={cn(
              "fixed top-24 left-1/2 z-50 w-[min(32rem,calc(100vw-2rem))] -translate-x-1/2",
              "rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-lg",
            )}
          >
            {/* A dialog needs a name, and this one's is not on screen: the input
                below says what it is far better than a heading would. */}
            <Dialog.Title className="sr-only">Search</Dialog.Title>

            {/* Inside the dialog, so that it forgets the highlight and what was typed each
                time that closes. Around it, its hidden input was on every page from the
                start, with a style attribute the content security policy refuses.

                It is given what to show and filters nothing itself. Half of the list is
                the API's answer, which has already been matched. */}
            <Combobox.Root
              items={items}
              filter={null}
              itemToStringLabel={(item: Command) => item.label}
              // Picking one runs it. There is nothing to have selected the next time.
              value={null}
              inline
              open={open}
              onOpenChange={changeOpen}
              onInputValueChange={(text, { reason }) => {
                // Not when picking a row writes its name into the input on the way out.
                if (reason === "input-change" || reason === "input-clear") lookFor(text);
              }}
              onValueChange={(item: Command | null) => {
                if (item === null) return;
                changeOpen(false);
                item.run();
              }}
            >
              <Combobox.Input
                placeholder="Find an application, screen or campaign"
                maxLength={MAX_SEARCH_LENGTH}
                className={cn(
                  "h-(--control-height-lg) w-full rounded-md bg-transparent px-3 text-sm text-foreground",
                  "outline-none placeholder:text-muted-foreground",
                )}
              />

              <Combobox.Empty className="px-3 py-6 text-center text-sm text-muted-foreground empty:hidden">
                {search.kind === "found" && "Nothing matches that."}
                {/* Too little typed to have looked, which is not the same answer. */}
                {search.kind === "idle" && "Keep typing to search your applications."}
              </Combobox.Empty>

              <Combobox.List className="mt-1 max-h-72 overflow-y-auto">
                {(item: Command) => (
                  <Combobox.Item
                    key={item.key}
                    value={item}
                    className={cn(
                      "flex min-h-(--target-min) cursor-default items-center justify-between gap-4 rounded-md px-3 py-2 text-sm",
                      "group/row data-highlighted:bg-secondary data-highlighted:text-secondary-foreground",
                    )}
                  >
                    <span className="min-w-0 truncate">{item.label}</span>
                    {/* Full strength on the highlight, which muted text is too close to. */}
                    <span className="shrink-0 text-xs text-muted-foreground group-data-highlighted/row:text-secondary-foreground">
                      {item.hint}
                    </span>
                  </Combobox.Item>
                )}
              </Combobox.List>

              <Combobox.Status className="px-3 pt-2 pb-1 text-xs text-muted-foreground empty:hidden">
                {search.kind === "searching" && "Searching applications…"}
                {search.kind === "failed" && "Applications could not be searched just now."}
                {search.kind === "found" &&
                  search.more &&
                  "These are the newest that match. Keep typing to narrow them down."}
              </Combobox.Status>
            </Combobox.Root>
          </Dialog.Popup>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

/** The platform never changes under a session, so there is nothing to subscribe to. */
function subscribeToNothing(): () => void {
  return () => undefined;
}

/**
 * The palette is reachable by keyboard alone, which is the same as saying most
 * people will never find it. The button is how they do.
 */
function PaletteTrigger({ onOpen }: { onOpen: () => void }) {
  // The server has no idea whose keyboard this is, so it renders no hint at all
  // and the client fills one in. `useSyncExternalStore` is the shape for a value
  // that differs between the two: setting it from an effect would be a render
  // pass with the wrong answer in it, which React 19 lints against.
  const hint = useSyncExternalStore(
    subscribeToNothing,
    () => shortcutHint("K"),
    () => "",
  );

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex h-(--control-height-md) min-h-(--target-min) items-center gap-2 rounded-lg border border-input px-3",
        "text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-focus-ring",
        "max-sm:ml-auto",
      )}
    >
      Search
      {/* Its room is kept from the start. Without that the button grew once the hint
          arrived, and where the header was nearly full it pushed the page down a
          line. Not for a finger, which has no Ctrl to press. */}
      <kbd className="min-w-9 text-right font-sans text-xs pointer-coarse:hidden">{hint}</kbd>
    </button>
  );
}
