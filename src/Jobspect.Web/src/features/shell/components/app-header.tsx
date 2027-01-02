import { logout } from "@/features/auth";
import { CampaignSwitcher, type Campaign } from "@/features/campaigns";
import { Button } from "@/ui/button";

import { AppNav } from "./app-nav";
import { BrandLink } from "./brand-link";
import { CommandPalette } from "./command-palette";

export interface AppHeaderProps {
  /** Null when the account could not be read. The header still renders. */
  email: string | null;
  /** Read once by the layout and shared by both consumers below. */
  campaigns: Campaign[];
}

/**
 * The frame every signed-in screen renders inside.
 *
 * As wide as the widest screen, which is the board, and the same on all of them so
 * that nothing in it moves between one and the next.
 */
export function AppHeader({ email, campaigns }: AppHeaderProps) {
  return (
    <header className="border-b border-border bg-background print:hidden">
      <div className="mx-auto flex w-full max-w-384 flex-wrap items-center gap-x-6 gap-y-3 px-6 py-3 max-sm:gap-x-3 max-sm:gap-y-2">
        <BrandLink />

        <AppNav />

        {/* A row of its own beside the navigation. On a phone that is somewhere else,
            and what is in here shares the lines with the wordmark. */}
        <div className="ml-auto flex max-w-full flex-wrap items-center justify-end gap-3 max-sm:contents">
          {/* The campaign is the context every scoped screen is read through, so
              it sits with the account rather than in any one screen's filters. */}
          <CampaignSwitcher campaigns={campaigns} />

          <CommandPalette campaigns={campaigns} />
          {email !== null && (
            // Hidden on narrow screens rather than truncated: an address cut to
            // "mihajlo.rap…" identifies nobody, and the account it names is
            // reachable from Settings either way. On a short one as well, where it is
            // usually what puts the header on another line.
            <span className="hidden text-sm text-muted-foreground sm:inline short:hidden">
              {email}
            </span>
          )}

          <form action={logout}>
            <Button type="submit" variant="outline" size="sm">
              Sign out
            </Button>
          </form>
        </div>
      </div>
    </header>
  );
}
