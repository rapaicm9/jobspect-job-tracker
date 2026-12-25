"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import { parseTheme, THEME_COOKIE, THEME_COOKIE_ATTRIBUTES } from "@/lib/theme";

/**
 * Writes the cookie the root layout reads, and nothing in the browser touches
 * the class: applied there it lands after first paint and animates out of the
 * old palette. Nothing to authorize - it is this browser's colour scheme.
 */
export async function setTheme(formData: FormData): Promise<void> {
  const value = formData.get("theme");
  const store = await cookies();

  store.set(
    THEME_COOKIE,
    parseTheme(typeof value === "string" ? value : null),
    THEME_COOKIE_ATTRIBUTES,
  );
  revalidatePath("/", "layout");
}
