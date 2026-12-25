import { UpgradePrompt } from "@/features/billing";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/ui/button";
import { FormError } from "@/ui/fields/form-actions";
import { Panel, PanelNote } from "@/ui/panel";

export interface ExportPanelProps {
  entitled: boolean;
  /** What the download came back with, when it came back with no file. */
  problem: "locked" | "failed" | null;
}

export function ExportPanel({ entitled, problem }: ExportPanelProps) {
  return (
    <Panel title="Export your data">
      <div className="flex flex-col items-start gap-3">
        <PanelNote>
          Everything on your account as one JSON file: applications, contacts, interviews, notes,
          reminders and settings.
        </PanelNote>

        {problem === "failed" && (
          <FormError message="Your data could not be exported just now. Try again in a moment." />
        )}

        {entitled && problem !== "locked" ? (
          // An anchor rather than a Link, which would fetch it on sight. Without
          // `download` too: a refusal redirects back here, and that attribute
          // would save this page under the name of a file.
          <a href="/settings/export" className={cn(buttonVariants({ variant: "outline" }))}>
            Download export
          </a>
        ) : (
          <UpgradePrompt entitlement="Export" />
        )}
      </div>
    </Panel>
  );
}
