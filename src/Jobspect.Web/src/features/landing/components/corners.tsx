import { cn } from "@/lib/utils";

// As much of each corner is curve as in the mark, whatever its size.
const CORNERS = [
  "top-0 left-0 rounded-tl-[45%] border-t-2 border-l-2",
  "top-0 right-0 rounded-tr-[45%] border-t-2 border-r-2",
  "right-0 bottom-0 rounded-br-[45%] border-r-2 border-b-2",
  "bottom-0 left-0 rounded-bl-[45%] border-b-2 border-l-2",
];

/**
 * The corners of the brand mark, put around the one thing to look at.
 *
 * Placed and coloured by the caller. `arm` is how far each corner reaches along
 * its two sides.
 */
export function Corners({ arm, className }: { arm: string; className: string }) {
  return (
    <div className={cn("pointer-events-none absolute", className)}>
      {CORNERS.map((corner) => (
        <div key={corner} className={cn("absolute border-current", arm, corner)} />
      ))}
    </div>
  );
}
