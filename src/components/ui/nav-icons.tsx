import { Icon, type IconName } from "@/components/ui/icon";

type NavIconProps = {
  className?: string;
  /** On a tab bar only: solid when the tab is open, a thin line when it is not. Elsewhere the icon has two tones. */
  active?: boolean;
};

const navIcon = (name: IconName, tab?: { open: IconName; closed: IconName }) => function NavIcon({ className, active }: NavIconProps) {
  return <Icon name={tab && active !== undefined ? (active ? tab.open : tab.closed) : name} className={className} />;
};

export const HomeIcon = navIcon("house", { open: "house-fill", closed: "house-regular" });
export const HabitsIcon = navIcon("check-circle", { open: "check-circle-fill", closed: "check-circle-regular" });
export const DumbbellIcon = navIcon("barbell", { open: "barbell-fill", closed: "barbell-regular" });
export const MoreIcon = navIcon("squares-four", { open: "squares-four-fill", closed: "squares-four-regular" });
export const CalendarIcon = navIcon("calendar-dots");
export const SparkleIcon = navIcon("sparkle");
export const ActivityIcon = navIcon("pulse");
export const SmileIcon = navIcon("smiley");
export const UtensilsIcon = navIcon("fork-knife");
export const SleepIcon = navIcon("moon-stars");
export const ReviewIcon = navIcon("chart-bar");
export const GoalIcon = navIcon("mountains");
export const FriendsIcon = navIcon("users");
export const WalletIcon = navIcon("wallet");
export const NoteIcon = navIcon("note-pencil");
export const JournalIcon = navIcon("book-open-text");
export const ModulesIcon = navIcon("puzzle-piece");
export const UserCircleIcon = navIcon("user-circle");
export const RunIcon = navIcon("person-simple-run");
export const ChartIcon = navIcon("chart-line-up");
export const SunIcon = navIcon("sun");
export const MoonIcon = navIcon("moon");
export const MonitorIcon = navIcon("monitor");
export const SettingsIcon = navIcon("gear-six");
export const AwardIcon = navIcon("medal");
export const LogOutIcon = navIcon("sign-out");
