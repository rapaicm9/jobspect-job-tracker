/** The same words while the figures load as when they are here. */
export function PageIntro({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-2">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground outline-none">
        Analytics
      </h1>
      <p className="text-sm text-muted-foreground">
        How the search is going: where applications stall, and how long each stage takes.
      </p>
      {children}
    </div>
  );
}
