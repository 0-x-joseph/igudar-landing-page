// The site's own first-party analytics, bundled for the revamped page as the global `IGA`.
import { SESSION_KEY, UTM_KEY, VISITOR_KEY } from "@/lib/analytics";

export { startAnalytics, stopAnalytics, track, formAttribution } from "@/lib/analytics";
export { ticketBucket } from "@/lib/simulator";

/** Removes the measurement ids from the browser when the visitor refuses (or withdraws) consent. */
export function forgetVisitor(): void {
  const keys = { localStorage: [VISITOR_KEY], sessionStorage: [SESSION_KEY, UTM_KEY] } as const;
  for (const [area, list] of Object.entries(keys)) {
    for (const key of list) {
      try {
        window[area as keyof typeof keys].removeItem(key);
      } catch {
        // Storage blocked: nothing was stored there.
      }
    }
  }
}
