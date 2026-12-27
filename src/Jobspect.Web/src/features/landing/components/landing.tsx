import Link from "next/link";

import { PlanComparison, PRO_TERMS } from "@/features/billing";
import { cn } from "@/lib/utils";
import { Badge } from "@/ui/badge";
import { BrandMark } from "@/ui/brand-mark";
import { buttonVariants } from "@/ui/button";

import { BoardPicture, FunnelPicture, RemindersPicture } from "./previews";

const FEATURES = [
  {
    title: "See what's coming up",
    pro: false,
    text: "You get a reminder the day before an interview and again an hour before. For a deadline, it's three days before and again on the day. Reminders appear when you open Jobspect. It doesn't send email or phone alerts yet.",
    picture: <RemindersPicture />,
  },
  {
    title: "See where it stalls",
    pro: true,
    text: "See how many applications get a reply, how far they go, and where most of them stop. On the free plan, you see how many are at each stage.",
    picture: <FunnelPicture />,
  },
];

interface LandingProps {
  /** Somebody with a session cookie, who has an account already. */
  returning: boolean;
}

/** The way in, with what somebody without an account would want to know first. */
function Start({ returning, note }: LandingProps & { note: string }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <Link
        href={returning ? "/applications" : "/register"}
        className={cn(buttonVariants({ size: "lg" }), "min-h-(--target-min)")}
      >
        {returning ? "Open Jobspect" : "Create an account"}
      </Link>
      {!returning && <p className="text-sm text-muted-foreground">{note}</p>}
    </div>
  );
}

export function Landing({ returning }: LandingProps) {
  return (
    <>
      <header className="border-b border-border">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-6 py-3">
          <p className="flex items-center gap-2 text-base font-semibold tracking-tight text-foreground">
            <BrandMark className="size-5 text-primary" />
            Jobspect
          </p>
          {!returning && (
            <Link
              href="/login"
              className={cn(buttonVariants({ variant: "outline" }), "min-h-(--target-min)")}
            >
              Sign in
            </Link>
          )}
        </div>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-16 px-6 py-12 sm:gap-24 sm:py-20">
        <div className="flex flex-col gap-10">
          <div className="flex max-w-2xl flex-col items-start gap-5">
            <h1 className="text-4xl font-semibold tracking-tight text-balance text-foreground sm:text-5xl">
              Know where every job application stands
            </h1>
            <p className="text-lg text-pretty text-muted-foreground">
              Stop keeping your search in a spreadsheet and your head. Jobspect reminds you before
              interviews and deadlines, and shows how far your applications get.
            </p>
            <Start
              returning={returning}
              note="Free for unlimited applications. No ads, no trial."
            />
          </div>
          <BoardPicture />
        </div>

        {FEATURES.map(({ title, pro, text, picture }) => (
          <section key={title} className="grid items-center gap-8 md:grid-cols-2">
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h2>
                {pro && <Badge variant="outline">Pro</Badge>}
              </div>
              <p className="text-base text-pretty text-muted-foreground">{text}</p>
            </div>
            {picture}
          </section>
        ))}

        <section aria-labelledby="plans" className="flex flex-col gap-6">
          <div className="flex max-w-2xl flex-col gap-3">
            <h2 id="plans" className="text-2xl font-semibold tracking-tight text-foreground">
              Free to use, with one unlock for more
            </h2>
            <p className="text-base text-pretty text-muted-foreground">{PRO_TERMS}</p>
          </div>
          <PlanComparison freeTitle="In every account" proTitle="Added by Pro" />
          <Start
            returning={returning}
            note="You enter each application yourself, and all it needs is a role."
          />
        </section>
      </main>
    </>
  );
}
