import type { Metadata } from "next";
import { cookies } from "next/headers";

import { DeleteAccountDialog, ExportPanel, ThemeForm, TimeZoneForm } from "@/features/account";
import { parseTheme, THEME_COOKIE } from "@/lib/theme";
import { timeZoneOptions } from "@/lib/time-zones";
import { getAccount, hasEntitlement, requireSession } from "@/server/dal";
import { Panel, PanelNote } from "@/ui/panel";

export const metadata: Metadata = { title: "Settings — Jobspect" };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  await requireSession();

  const [account, canExport, { export: outcome }, store] = await Promise.all([
    getAccount(),
    hasEntitlement("Export"),
    searchParams,
    cookies(),
  ]);
  if (account === null) return null;

  return (
    <>
      <Panel title="Account">
        <p className="text-sm break-all text-foreground">{account.email}</p>
      </Panel>

      <Panel title="Where you are">
        <TimeZoneForm
          timeZoneId={account.timeZoneId}
          options={timeZoneOptions(account.timeZoneId)}
        />
      </Panel>

      <Panel title="Theme">
        <ThemeForm theme={parseTheme(store.get(THEME_COOKIE)?.value)} />
      </Panel>

      <ExportPanel
        entitled={canExport}
        problem={outcome === "locked" || outcome === "failed" ? outcome : null}
      />

      <Panel title="Delete account">
        <div className="flex flex-col items-start gap-3">
          <PanelNote>
            Erases your account and everything in it, permanently. Available on every plan.
          </PanelNote>
          <DeleteAccountDialog email={account.email} />
        </div>
      </Panel>
    </>
  );
}
