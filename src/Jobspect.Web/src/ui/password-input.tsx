"use client";

// Client-owned for the one thing it adds: whether the password can be read.

import { useState } from "react";

import { cn } from "@/lib/utils";
import { Input } from "@/ui/input";

/** A password box with a way to check what was typed into it. */
export function PasswordInput({
  className,
  ...props
}: Omit<React.ComponentProps<typeof Input>, "type">) {
  const [shown, setShown] = useState(false);

  return (
    <div className="relative">
      <Input
        {...props}
        type={shown ? "text" : "password"}
        // A password box has none of these. A text box does, and each of them
        // changes what was typed or sends it somewhere.
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className={cn("pr-14 noscript:pr-2.5", className)}
      />
      <button
        type="button"
        onClick={() => {
          setShown(!shown);
        }}
        className="absolute inset-y-0 right-0 min-w-(--target-min) rounded-lg px-2.5 text-sm font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-focus-ring noscript:hidden"
      >
        {shown ? "Hide" : "Show"} <span className="sr-only">password</span>
      </button>
    </div>
  );
}
