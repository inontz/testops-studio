"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

/**
 * True once the component has hydrated on the client, false on the server
 * render and the first (hydration) render.
 *
 * SSR-safe replacement for the `useEffect(() => setMounted(true), [])` guard,
 * which the react-hooks/set-state-in-effect rule now rejects.
 */
export function useMounted() {
  return useSyncExternalStore(
    noopSubscribe,
    () => true,
    () => false,
  );
}
