import Link from "next/link";

import { PlanComparison } from "@/features/billing";
import { cn } from "@/lib/utils";
import { BrandMark } from "@/ui/brand-mark";
import { buttonVariants } from "@/ui/button";

import { BoardPicture, FunnelPicture, RemindersPicture } from "./previews";

const FEATURES = [
  {
    title: "Hear about it in time",
    text: "An interview reminds you the morning before and again an hour before. A deadline gives you three days. All in your own timezone.",
    picture: <RemindersPicture />,
  },
  {
    title: "See where it stalls",
    text: "How many applications get a reply, how far they go, and which stage most of them stop at. Part of Pro.",
    picture: <FunnelPicture />,
  },
];

interface LandingProps {
  /** Somebody with a session cookie, who has an account already. */
  returning: boolean;
}

function Start({ returning, className }: LandingProps & { className?: string }) {
  return (
    <Link
      href={returning ? "/applications" : "/register"}
      className={cn(buttonVariants({ size: "lg" }), "min-h-(--target-min)", className)}
    >
      {returning ? "Open Jobspect" : "Create an account"}
    </Link>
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
              Every job application in one pipeline
            </h1>
            <p className="text-lg text-pretty text-muted-foreground">
              Record what you applied for, move it along as you hear back, and stop keeping your
              search in a spreadsheet and your head.
            </p>
            <Start returning={returning} />
          </div>
          <BoardPicture />
        </div>

        {FEATURES.map(({ title, text, picture }) => (
          <section key={title} className="grid items-center gap-8 md:grid-cols-2">
            <div className="flex flex-col gap-3">
              <h2 className="text-2xl font-semibold tracking-tight text-foreground">{title}</h2>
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
            <p className="text-base text-pretty text-muted-foreground">
              Pro is a single unlock that does not expire. No payment is taken while Jobspect has no
              payment provider connected.
            </p>
          </div>
          <PlanComparison freeTitle="In every account" proTitle="Added by Pro" />
          <Start returning={returning} className="self-start" />
        </section>
      </main>
    </>
  );
}
