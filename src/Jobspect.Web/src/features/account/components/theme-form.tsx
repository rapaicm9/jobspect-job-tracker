import { THEMES, type Theme } from "@/lib/theme";
import { Button } from "@/ui/button";

import { setTheme } from "../actions/set-theme";

const LABEL: Record<Theme, string> = { dark: "Dark", light: "Light" };

/** Submit buttons carrying their own value, so a choice is one click. */
export function ThemeForm({ theme }: { theme: Theme }) {
  return (
    <form action={setTheme}>
      <fieldset className="flex items-center gap-2">
        <legend className="sr-only">Theme</legend>
        {THEMES.map((option) => (
          <Button
            key={option}
            type="submit"
            name="theme"
            value={option}
            size="sm"
            variant={theme === option ? "secondary" : "ghost"}
            aria-pressed={theme === option}
          >
            {LABEL[option]}
          </Button>
        ))}
      </fieldset>
    </form>
  );
}
