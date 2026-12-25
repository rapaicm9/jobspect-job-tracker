import type { Metadata } from "next";

import { listCustomFieldDefinitions } from "@/features/applications";
import { CustomFieldsPanel } from "@/features/custom-fields";
import { hasEntitlement, requireSession } from "@/server/dal";
import { Panel, PanelUnavailable } from "@/ui/panel";

export const metadata: Metadata = { title: "Custom fields — Jobspect" };

export default async function CustomFieldSettingsPage() {
  await requireSession();

  const [read, canDefine] = await Promise.all([
    listCustomFieldDefinitions(),
    hasEntitlement("CustomFields"),
  ]);

  if (read.kind === "failed") {
    return (
      <Panel title="Custom fields">
        <PanelUnavailable subject="Your custom fields" />
      </Panel>
    );
  }

  return <CustomFieldsPanel fields={read.items} canDefine={canDefine} />;
}
