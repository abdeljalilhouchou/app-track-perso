"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { useT } from "@/components/language-provider";
import { EmojiIcon, EmojiText, Icon, type IconName } from "@/components/ui/icon";
import { lookOf, splitMessage, type ToastKind } from "@/lib/toast-look";

export type { ToastKind };

type ToastAction = { label: string; onClick: () => unknown };

export type ToastOptions = {
  /** Bold first line; the message then goes under it. */
  title?: string;
  /** Second line, under the message. */
  detail?: string;
  action?: ToastAction;
  duration?: number;
  /** What the message is about: an icon, or the emoji of a habit. Without it, the module's own icon. */
  icon?: IconName;
  emoji?: string;
  color?: string;
  /** Draws a ring around the icon, filling from one share to the other (0 to 1). */
  ring?: [from: number, to: number];
};

type ToastItem = ToastOptions & { id: number; kind: ToastKind; message: string };

export type ToastApi = {
  success: (message: string, options?: ToastOptions) => void;
  error: (message: string, options?: ToastOptions) => void;
  warning: (message: string, options?: ToastOptions) => void;
  info: (message: string, options?: ToastOptions) => void;
  dismiss: (id: number) => void;
};

const ToastContext = createContext<ToastApi | null>(null);

/** An error stays until it is closed, or until the next message. */
const DURATION: Record<ToastKind, number> = { success: 4200, info: 4800, warning: 7000, error: Infinity };
const MAX_KEPT = 4;

function useIsClient() {
  return useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
}

function Ring({ from, to }: { from: number; to: number }) {
  const length = 2 * Math.PI * 15.25;
  const offset = (share: number) => length * (1 - Math.min(1, Math.max(0, share)));
  const circle = { cx: 17, cy: 17, r: 15.25, fill: "none", stroke: "var(--toast-ring)", strokeWidth: 3.5 };
  return (
    <svg viewBox="0 0 34 34" className="absolute inset-0 -rotate-90" aria-hidden>
      <circle {...circle} strokeOpacity={0.24} />
      <motion.circle {...circle} strokeLinecap="round" strokeDasharray={length} initial={{ strokeDashoffset: offset(from) }} animate={{ strokeDashoffset: offset(to) }} transition={{ duration: 0.7, delay: 0.15, ease: "easeOut" }} />
    </svg>
  );
}

/** One banner. `depth`: 0 for the newest, the older ones wait behind it. */
function Toast({ item, depth, onDismiss }: { item: ToastItem; depth: number; onDismiss: () => void }) {
  const t = useT();
  const look = lookOf(item.kind, usePathname());
  const [held, setHeld] = useState(false);
  const duration = item.duration ?? DURATION[item.kind];
  const dismiss = useRef(onDismiss);
  useEffect(() => { dismiss.current = onDismiss; });

  // Read at one's own pace: the time starts again when the finger or the pointer leaves.
  useEffect(() => {
    if (held || !Number.isFinite(duration)) return;
    const timer = setTimeout(() => dismiss.current(), duration);
    return () => clearTimeout(timer);
  }, [held, duration]);

  const { first, second } = item.title ? { first: item.title, second: item.message } : item.detail ? { first: item.message, second: item.detail } : splitMessage(item.message);
  const size = item.ring ? 16 : 20;

  return (
    <motion.li
      initial={{ opacity: 0, y: -64, scale: 0.88 }}
      animate={{ opacity: depth > 2 ? 0 : 1, y: depth * 7, scale: 1 - depth * 0.06 }}
      exit={{ opacity: 0, y: -64, scale: 0.92, transition: { duration: 0.2, ease: "easeIn" } }}
      transition={{ type: "spring", stiffness: 420, damping: 27 }}
      drag={depth ? false : "y"}
      dragConstraints={{ top: 0, bottom: 0 }}
      dragElastic={{ top: 0.9, bottom: 0.12 }}
      onDragStart={() => setHeld(true)}
      onDragEnd={(_, { offset, velocity }) => { if (offset.y < -20 || velocity.y < -350) onDismiss(); else setHeld(false); }}
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHeld(true); }}
      onPointerLeave={(event) => { if (event.pointerType === "mouse" && !event.buttons) setHeld(false); }}
      onFocus={(event) => { if (event.target.matches(":focus-visible")) setHeld(true); }}
      onBlur={() => setHeld(false)}
      role={item.kind === "error" ? "alert" : undefined}
      inert={depth > 0}
      className="toast"
      style={{ "--c": item.color ?? look.color, zIndex: MAX_KEPT - depth, gridArea: "1 / 1" } as CSSProperties}
      data-toast={item.kind}
    >
      <span className={`toast-symbol ${item.ring ? "is-ring" : ""}`} aria-hidden>
        {item.ring && <Ring from={item.ring[0]} to={item.ring[1]} />}
        {item.emoji ? <EmojiIcon emoji={item.emoji} size={size} color="currentColor" /> : <Icon name={item.icon ?? look.icon} size={size} />}
        {item.kind === "success" && !item.ring && (item.emoji || item.icon || look.icon !== "check") && (
          <span className="toast-tick">
            <svg viewBox="0 0 24 24"><motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.3, delay: 0.3, ease: "easeOut" }} /></svg>
          </span>
        )}
      </span>
      <div className="min-w-0 flex-1">
        <p className="toast-title"><EmojiText plain>{first}</EmojiText></p>
        {second && <p className="toast-detail"><EmojiText plain>{second}</EmojiText></p>}
      </div>
      {item.action && <button type="button" className="toast-action" onClick={() => { onDismiss(); void item.action!.onClick(); }} data-toast-action>{item.action.label}</button>}
      {item.kind === "error"
        ? <button type="button" className="toast-close" onClick={onDismiss} aria-label={t("toast.close")} data-toast-close><Icon name="x" size={14} /></button>
        : !item.action && <span className="toast-when" aria-hidden>{t("toast.now")}</span>}
    </motion.li>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const isClient = useIsClient();

  const dismiss = useCallback((id: number) => setItems((prev) => prev.filter((item) => item.id !== id)), []);

  const push = useCallback((kind: ToastKind, message: string, options?: ToastOptions) => {
    const id = Date.now() + Math.random();
    // A new message replaces its twin, and the errors read before it.
    setItems((prev) => [...prev.filter((item) => item.kind !== "error" && !(item.kind === kind && item.message === message)), { ...options, id, kind, message }].slice(-MAX_KEPT));
  }, []);

  const api = useMemo<ToastApi>(
    () => ({
      success: (m, o) => push("success", m, o),
      error: (m, o) => push("error", m, o),
      warning: (m, o) => push("warning", m, o),
      info: (m, o) => push("info", m, o),
      dismiss,
    }),
    [push, dismiss]
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      {isClient &&
        createPortal(
          <MotionConfig reducedMotion="user">
            <div aria-live="polite" className="toast-area" data-toasts>
              <ul className="grid w-full">
                <AnimatePresence initial={false}>
                  {items.map((item, i) => (
                    <Toast key={item.id} item={item} depth={items.length - 1 - i} onDismiss={() => dismiss(item.id)} />
                  ))}
                </AnimatePresence>
              </ul>
            </div>
          </MotionConfig>,
          document.body
        )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside <ToastProvider>");
  return ctx;
}
