import { Skeleton } from "@/ui/skeleton";

// Shaped like the screen it stands in for, so the switch is content arriving
// rather than the page rearranging itself around it.
export default function Loading() {
  return (
    <div data-wide className="flex flex-col gap-6">
      <div className="space-y-2">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-4 w-96 max-w-full max-sm:hidden" />
      </div>
      <div className="flex gap-4 overflow-hidden lg:grid lg:grid-cols-4">
        {["Applied", "Screening", "Interview", "Offer"].map((stage) => (
          <Skeleton key={stage} className="h-96 w-72 shrink-0 lg:w-auto" />
        ))}
      </div>
    </div>
  );
}
