// By its own path and not through the slice's index: the scripts of a Client
// Component in a loading screen are written without the nonce, and refused.
import { PageIntro } from "@/features/analytics/components/page-intro";
import { Skeleton } from "@/ui/skeleton";

// One block and not the panels, because which ones there will be depends on the plan
// and on whether anything is recorded. Nothing stands under it to be pushed about.
export default function Loading() {
  return (
    <div className="flex flex-col gap-6">
      <PageIntro>
        <Skeleton className="h-5 w-56" />
      </PageIntro>
      <p role="status" className="sr-only">
        Loading your analytics…
      </p>
      <Skeleton className="h-120 w-full" />
    </div>
  );
}
