import Link from "next/link";

import { PlanComparison, PRO_TERMS } from "@/features/billing";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { buttonVariants } from "@/ui/button";
import { Corners } from "@/ui/corners";
import { SiteHeader } from "@/ui/site-header";

import { BoardPicture, FunnelPicture, RemindersPicture } from "./previews";

const HEADING = "text-2xl font-semibold tracking-tight text-balance text-foreground";
const PARAGRAPH = "max-w-xl text-base text-pretty text-muted-foreground";

/** The way in: to a new account, or back to the one they have. */
function Start({ returning, className }: { returning: boolean; className?: string }) {
  return (
    <Link
      href={returning ? "/applications" : "/register"}
      className={cn(
        buttonVariants({ size: "xl" }),
        // Clear of the header when a keyboard brings it back into view.
        "scroll-mt-20 max-sm:w-full",
        className,
      )}
    >
      {returning ? "Open Jobspect" : "Create an account"}
    </Link>
  );
}

export interface LandingProps {
  /** Somebody with a session cookie, who has an account already. */
  returning: boolean;
}

export function Landing({ returning }: LandingProps) {
  return (
    <>
      <SiteHeader>
        <div className="flex items-center gap-1 sm:gap-2">
          {returning ? (
            <Link
              href="/applications"
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              Open Jobspect
            </Link>
          ) : (
            <>
              <Link href="/login" className={buttonVariants({ variant: "ghost", size: "sm" })}>
                Sign in
              </Link>
              {/* Quieter than the page's own, which is often in view with it. */}
              <Link href="/register" className={buttonVariants({ variant: "outline", size: "sm" })}>
                Create an account
              </Link>
            </>
          )}
        </div>
      </SiteHeader>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-20 px-6 py-12 sm:gap-28 sm:py-20">
        <div className="flex flex-col gap-10">
          <div className="flex max-w-2xl flex-col items-start gap-5">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl">
              Know where every job application stands
            </h1>
            <p className="text-lg text-pretty text-muted-foreground">
              Stop keeping your search in a spreadsheet and your head. Jobspect reminds you before
              interviews and deadlines, and shows how far your applications get.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-3 max-sm:w-full">
              <Start returning={returning} />
              {!returning && (
                <p className="text-sm text-muted-foreground">
                  Free for unlimited applications. No ads, no trial.
                </p>
              )}
            </div>
          </div>
          <BoardPicture />
        </div>

        <section className="grid items-center gap-8 md:grid-cols-2">
          <div className="flex flex-col gap-3">
            <h2 className={HEADING}>See what&apos;s coming up</h2>
            <p className={PARAGRAPH}>
              You get a reminder the day before an interview and again an hour before. For a
              deadline, it&apos;s three days before and again on the day. Reminders appear when you
              open Jobspect. It doesn&apos;t send email or phone alerts yet.
            </p>
          </div>
          <RemindersPicture />
        </section>

        <section className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3">
              <h2 className={HEADING}>See where it stalls</h2>
              <Badge variant="outline">Pro</Badge>
            </div>
            <p className={PARAGRAPH}>
              See how many applications get a reply, how far they go, and where most of them stop.
              On the free plan, you see how many are at each stage.
            </p>
          </div>
          <FunnelPicture />
        </section>

        <section aria-labelledby="plans" className="flex flex-col gap-8">
          <div className="flex flex-col gap-3">
            <h2 id="plans" className={HEADING}>
              Free to use, with one unlock for more
            </h2>
            <p className={PARAGRAPH}>{PRO_TERMS}</p>
          </div>
          <PlanComparison
            freeTitle="In every account"
            proTitle="Added by Pro"
            level={3}
            titleSize="lg"
          />
        </section>

        {!returning && (
          // The frame the page opened with, with nothing in it yet.
          <section className="relative flex flex-col items-start gap-6 px-6 py-10 sm:px-12 sm:py-14 md:flex-row md:items-center md:justify-between md:gap-12">
            <Corners arm="size-8" className="inset-0 text-border-strong" />
            <div className="flex flex-col gap-3">
              <h2 className={HEADING}>Start with one application</h2>
              <p className={PARAGRAPH}>
                You enter each one yourself, and all it needs is a role. Your account has no sharing
                and no ads, and you can delete it on any plan.
              </p>
            </div>
            <Start returning={false} className="shrink-0" />
          </section>
        )}
      </main>
    </>
  );
}
