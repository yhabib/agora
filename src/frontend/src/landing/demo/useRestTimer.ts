import { useCallback, useSyncExternalStore } from "react";
import type { Send } from "./model";
import { REST_SECONDS, secondsLeft, type Demo } from "./state";

/** The seconds that the rest timer shows. It asks the clock only while the timer runs and the phone is not locked. */
export function useRestTimer(gym: Demo["gym"], send: Send): number {
  const counts = gym.running && !gym.locked;
  const subscribe = useCallback(
    (changed: () => void) => {
      if (!counts) return () => {};
      const id = setInterval(() => {
        changed();
        send({ type: "tick", now: Date.now() });
      }, 250);
      return () => clearInterval(id);
    },
    [counts, send],
  );
  return useSyncExternalStore(
    subscribe,
    () => secondsLeft(gym, Date.now()),
    () => REST_SECONDS,
  );
}
