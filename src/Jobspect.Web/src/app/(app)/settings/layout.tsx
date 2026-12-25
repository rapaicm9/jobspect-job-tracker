import { SettingsNav } from "@/features/shell";

/** The frame only. Each section checks its own session, as every page does. */
export default function SettingsLayout({ children }: LayoutProps<"/settings">) {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-semibold tracking-tight text-foreground">Settings</h1>
      <SettingsNav />
      {children}
    </div>
  );
}
