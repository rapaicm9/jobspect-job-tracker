"use client";

// Client-owned because only the browser knows the zone it is in.

import { useId, useState } from "react";

import { placeName, type Country } from "@/lib/time-zones";
import { useDeviceZone } from "@/lib/use-device-zone";
import { Button } from "@/ui/button";
import { TimeZonePicker } from "@/ui/fields/time-zone-picker";

export interface AccountTimeZoneProps {
  countries: readonly Country[];
  messages: string[];
}

/**
 * The zone a new account starts in: this device's, unless somebody changes it.
 *
 * Said out loud rather than sent quietly. It decides when every reminder comes
 * and how every interview time is read, and a device can be set to the wrong
 * place.
 */
export function AccountTimeZone({ countries, messages }: AccountTimeZoneProps) {
  const device = useDeviceZone();
  const pickerId = useId();
  const [open, setOpen] = useState(false);
  /** Undefined until somebody chooses, and null while a choice is half made. */
  const [chosen, setChosen] = useState<string | null>();

  // Not known until the page is running in a browser. The space is kept so that
  // nothing moves when it is, and without scripts it never will be.
  if (device === null) {
    return (
      <>
        <div aria-hidden="true" className="h-7 min-h-(--target-min) noscript:hidden" />
        <p className="hidden text-sm text-muted-foreground noscript:block">
          Reminders will use UTC until you choose a timezone in Settings.
        </p>
      </>
    );
  }

  const zone = chosen === undefined ? device : chosen;
  const expanded = open || messages.length > 0;

  return (
    <div className="flex flex-col gap-5">
      {/* Blank while a choice is half made, which the server refuses. Leaving it
          out would read as a browser that could not say. */}
      <input type="hidden" name="timeZoneId" value={zone ?? ""} />

      <div className="flex items-center justify-between gap-3">
        <p className="min-w-0 text-sm text-muted-foreground">
          {zone === null ? (
            "Choose a timezone for your reminders."
          ) : (
            <>
              Reminders will use{" "}
              <span className="font-medium text-foreground">{placeName(zone)}</span> time.
            </>
          )}
        </p>
        {/* Not while there is something in there to fix. */}
        {messages.length === 0 && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-expanded={open}
            aria-controls={pickerId}
            onClick={() => {
              setOpen(!open);
            }}
          >
            {open ? "Close" : "Change"} <span className="sr-only">timezone</span>
          </Button>
        )}
      </div>

      <div id={pickerId} hidden={!expanded} className="space-y-5">
        <TimeZonePicker
          zone={zone}
          onChange={setChosen}
          countries={countries}
          description="Interview times are read in this timezone too."
          messages={messages}
        />
      </div>
    </div>
  );
}
