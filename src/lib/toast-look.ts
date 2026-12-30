import type { IconName } from "@/lib/icon-names";

export type ToastKind = "success" | "error" | "warning" | "info";
type Look = { icon: IconName; color: string };

/** The icon and colour a message takes from the page it is sent from. */
const MODULES: [prefix: string, look: Look][] = [
  ["/habits", { icon: "check-circle", color: "var(--habit)" }],
  ["/nutrition", { icon: "fork-knife", color: "var(--nutrition)" }],
  ["/sport", { icon: "barbell", color: "var(--sport)" }],
  ["/humeur", { icon: "smiley", color: "var(--mood)" }],
  ["/journal", { icon: "book-open-text", color: "var(--mood)" }],
  ["/sommeil", { icon: "moon-stars", color: "var(--accent)" }],
  ["/budget", { icon: "wallet", color: "var(--sport)" }],
  ["/notes", { icon: "note-pencil", color: "#f472b6" }],
  ["/bilan", { icon: "chart-bar", color: "var(--accent)" }],
  ["/amis", { icon: "users", color: "var(--accent)" }],
  ["/objectifs", { icon: "mountains", color: "var(--go-rose)" }],
];

export function lookOf(kind: ToastKind, pathname: string | null): Look {
  if (kind === "error") return { icon: "warning-circle", color: "var(--danger)" };
  if (kind === "warning") return { icon: "warning", color: "var(--mood)" };
  if (kind === "info") return { icon: "info", color: "var(--accent)" };
  return MODULES.find(([prefix]) => pathname === prefix || pathname?.startsWith(`${prefix}/`))?.[1] ?? { icon: "check", color: "var(--success)" };
}

/** "Saved on the phone · sent later" reads as two lines: what happened, then the rest. */
export function splitMessage(message: string): { first: string; second?: string } {
  const at = message.indexOf(" · ");
  if (at < 1) return { first: message };
  const rest = message.slice(at + 3);
  return { first: message.slice(0, at), second: rest.charAt(0).toUpperCase() + rest.slice(1) };
}
