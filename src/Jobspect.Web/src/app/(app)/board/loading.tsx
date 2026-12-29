// By its own path and not through the slice's index, which would bring every Client
// Component on the board with it. Next writes the scripts of a loading screen into the
// page without the nonce, so the policy refuses them - and when the board then fails to
// load, what would have said so never runs.
import { BoardSkeleton } from "@/features/board/components/board-skeleton";

export default function Loading() {
  return <BoardSkeleton />;
}
