import { Skeleton } from "@/ui/skeleton";

// Below the frame, which has nothing to wait for: the heading and the sections
// stay where they are while one of them loads.
export default function Loading() {
  return (
    <>
      <Skeleton className="h-20 w-full" />
      <Skeleton className="h-64 w-full" />
    </>
  );
}
