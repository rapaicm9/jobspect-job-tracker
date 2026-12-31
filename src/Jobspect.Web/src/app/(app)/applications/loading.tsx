// By its own path and not through the slice's index, which would bring every Client
// Component on the list with it. Next writes the scripts of a loading screen into the
// page without the nonce, so the policy refuses them - and when the list then fails to
// load, what would have said so never runs.
//
// It also earns the route its partial prefetch: a dynamic route is only prefetched at
// all once it has one of these to prefetch.
import { ApplicationsSkeleton } from "@/features/applications/components/applications-skeleton";

export default function Loading() {
  return <ApplicationsSkeleton />;
}
