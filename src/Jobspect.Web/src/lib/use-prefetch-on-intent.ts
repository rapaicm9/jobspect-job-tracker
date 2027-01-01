"use client";

import { useEffect, useRef, useState } from "react";

/** Long enough that a pointer on its way somewhere else asks for nothing. */
const DWELL_MS = 80;

interface IntentProps {
  prefetch: false | null;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  onTouchStart: () => void;
}

/**
 * Props for a `<Link>` that is one of many like it, so that it is fetched ahead once
 * somebody looks like following it and not because it is on the screen.
 *
 * An application's page reads the application to name the browser's tab, and a loading
 * screen does not hold that back. So a list of them read every application in view, each
 * time it was opened, for pages that mostly never were.
 */
export function usePrefetchOnIntent(): IntentProps {
  const [isLikely, setIsLikely] = useState(false);
  const dwell = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(
    () => () => {
      clearTimeout(dwell.current);
    },
    [],
  );

  return {
    // Null is the link's own default, which is to fetch as far as the loading screen.
    prefetch: isLikely ? null : false,
    onMouseEnter: () => {
      dwell.current = setTimeout(() => {
        setIsLikely(true);
      }, DWELL_MS);
    },
    onMouseLeave: () => {
      clearTimeout(dwell.current);
    },
    onTouchStart: () => {
      setIsLikely(true);
    },
  };
}
