"use client";

import { useCallback, useState } from "react";

export interface Box {
  width: number;
  height: number;
  /** One rem in pixels. A chart is laid out in pixels, and its text has to grow with the page's. */
  rem: number;
}

function read(element: HTMLElement): Box {
  const { width, height } = element.getBoundingClientRect();
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize);

  return { width, height, rem };
}

function nothing(): object {
  return {};
}

/**
 * How much room there is to draw in, from the moment it is known and as it changes.
 *
 * @param look Anything else to be known about the element, asked at the same moment.
 * The same function every time.
 */
export function useBox<T extends object = object>(
  look?: (element: HTMLElement) => T,
): [React.RefCallback<HTMLElement>, (Box & T) | null] {
  const [box, setBox] = useState<(Box & T) | null>(null);

  const ref = useCallback(
    (element: HTMLElement | null) => {
      if (element === null) return;

      const observer = new ResizeObserver(() => {
        setBox({ ...read(element), ...((look ?? nothing)(element) as T) });
      });
      observer.observe(element);

      return () => {
        observer.disconnect();
      };
    },
    [look],
  );

  return [ref, box];
}
