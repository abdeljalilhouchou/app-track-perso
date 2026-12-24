import { Icon, type IconName } from "@/components/ui/icon";

const ICONS = {
  strength: "barbell", running: "person-simple-run", calisthenics: "person-arms-spread", calendar: "calendar-dots", stats: "chart-line-up", activity: "pulse",
  anatomy: "person", program: "clipboard-text", exercise: "barbell", time: "timer", volume: "stack", trophy: "trophy", target: "target", bookmark: "bookmark-simple",
  image: "image", history: "clock-counter-clockwise", play: "play", info: "info", alert: "warning",
  check: "check", plus: "plus", minus: "minus", close: "x", expand: "arrows-out", chevron: "caret-right", retry: "arrow-counter-clockwise",
} as const satisfies Record<string, IconName>;

export type SportIconName = keyof typeof ICONS;

export function SportIcon({ name, className = "h-5 w-5" }: { name: SportIconName; className?: string }) {
  return <Icon name={ICONS[name]} className={className} />;
}
