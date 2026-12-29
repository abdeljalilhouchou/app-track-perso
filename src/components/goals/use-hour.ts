import { useSyncExternalStore } from "react";

function subscribe(changed: () => void) {
  const timer = setInterval(changed, 30_000);
  document.addEventListener("visibilitychange", changed);
  return () => { clearInterval(timer); document.removeEventListener("visibilitychange", changed); };
}
/** To five minutes, so that nothing is drawn again for nothing. */
const read = () => { const now = new Date(); return now.getHours() + Math.floor(now.getMinutes() / 5) / 12; };

/** The hour on the person's phone, from 0 to 24; null on the server and at the very first picture. */
export const useHour = (): number | null => useSyncExternalStore<number | null>(subscribe, read, () => null);
