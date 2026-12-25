import type { CustomFieldDefinition } from "@/features/applications";
import { UpgradePrompt } from "@/features/billing";
import { Badge } from "@/ui/badge";
import { Panel, PanelNote } from "@/ui/panel";

import { FIELD_TYPE_LABEL } from "../field-types";

import { CustomFieldRowControls, NewCustomFieldButton } from "./custom-field-controls";

export interface CustomFieldsPanelProps {
  fields: CustomFieldDefinition[];
  canDefine: boolean;
}

/**
 * Defining and changing a field are paid; the list is not. The names are what
 * make an account's own recorded answers mean anything.
 */
export function CustomFieldsPanel({ fields, canDefine }: CustomFieldsPanelProps) {
  // The ones in use first. Within each half the API's order stands.
  const ordered = [
    ...fields.filter((field) => !field.isArchived),
    ...fields.filter((field) => field.isArchived),
  ];

  return (
    <Panel title="Custom fields" action={canDefine ? <NewCustomFieldButton /> : undefined}>
      <div className="flex flex-col gap-4">
        <PanelNote>
          Your own fields, shown on every application. Archiving one stops new answers and keeps the
          ones you have given.
        </PanelNote>

        {ordered.length === 0 ? (
          canDefine && <PanelNote>None yet.</PanelNote>
        ) : (
          <ul className="divide-y divide-border">
            {ordered.map((field) => (
              <li
                key={field.id}
                className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3 first:pt-0 last:pb-0"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-foreground">
                    <span className="min-w-0 break-words">{field.label}</span>
                    {field.isArchived && <Badge variant="outline">Archived</Badge>}
                  </p>
                  <p className="text-sm break-words text-muted-foreground">
                    {field.type === null ? "Unknown kind" : FIELD_TYPE_LABEL[field.type]}
                    {field.options.length > 0 && `: ${field.options.join(", ")}`}
                  </p>
                </div>

                {/* A kind this build does not know cannot be edited without
                    guessing what its options mean. */}
                {canDefine && field.type !== null && <CustomFieldRowControls field={field} />}
              </li>
            ))}
          </ul>
        )}

        {!canDefine && <UpgradePrompt entitlement="CustomFields" />}
      </div>
    </Panel>
  );
}
