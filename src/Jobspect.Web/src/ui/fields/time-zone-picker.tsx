"use client";

// Client-owned because the second list depends on the first, and each zone is
// shown with the time it is there.

import { useState } from "react";

import { clockIn, countryOf, placeName, type Country } from "@/lib/time-zones";
import { useMinute } from "@/lib/use-minute";
import { NativeSelect } from "@/ui/native-select";

import { FieldShell } from "./field-shell";

export interface TimeZonePickerProps {
  /** Null while a country with several zones is waiting for one of them. */
  zone: string | null;
  onChange: (zone: string | null) => void;
  /** From the server: a browser may not hold the data they come from. */
  countries: readonly Country[];
  /** What choosing decides, said under the country. */
  description: string;
  messages: string[];
}

/**
 * Asks for the country rather than the zone. Most have one zone, and nobody
 * outside its namesake city should have to know which city that is.
 */
export function TimeZonePicker({
  zone,
  onChange,
  countries,
  description,
  messages,
}: TimeZonePickerProps) {
  const now = useMinute();
  const [chosen, setChosen] = useState("");

  const picked = countries.find(({ code }) => code === chosen);
  // The zone decides where it can: a device's own can be set without a country
  // being picked, and some belong to no country at all.
  const country =
    zone === null || picked?.timeZoneIds.includes(zone) === true
      ? picked
      : (countryOf(zone, countries) ?? undefined);
  const several = country !== undefined && country.timeZoneIds.length > 1;

  const chooseCountry = (code: string) => {
    const zones = countries.find((candidate) => candidate.code === code)?.timeZoneIds ?? [];
    setChosen(code);
    onChange(zones.length === 1 ? (zones[0] ?? null) : null);
  };

  return (
    <>
      <FieldShell label="Country" description={description} messages={several ? [] : messages}>
        {(binding) => (
          <NativeSelect
            {...binding}
            className="w-full max-w-none border-input"
            value={country?.code ?? ""}
            onChange={(event) => {
              chooseCountry(event.target.value);
            }}
          >
            {country === undefined && (
              <option value="" disabled>
                Choose a country
              </option>
            )}
            {countries.map(({ code, name }) => (
              <option key={code} value={code}>
                {name}
              </option>
            ))}
          </NativeSelect>
        )}
      </FieldShell>

      {several && (
        <FieldShell
          label="Timezone"
          description={`${country.name} has more than one. Choose the place that shares your time.`}
          messages={messages}
        >
          {(binding) => (
            <NativeSelect
              {...binding}
              className="w-full max-w-none border-input"
              value={zone ?? ""}
              onChange={(event) => {
                onChange(event.target.value);
              }}
            >
              <option value="" disabled>
                Choose a timezone
              </option>
              {country.timeZoneIds.map((id) => {
                const time = now === null ? null : clockIn(id, now);

                return (
                  <option key={id} value={id}>
                    {time === null ? placeName(id) : `${placeName(id)}, ${time}`}
                  </option>
                );
              })}
            </NativeSelect>
          )}
        </FieldShell>
      )}
    </>
  );
}
