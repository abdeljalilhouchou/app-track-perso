import { useCallback, useMemo } from "react";
import { useLanguage } from "@/components/language-provider";
import { formatLocalizedDate, formatLocalizedNumber } from "@/lib/format-date";
import type { Challenge, Line, Moment } from "@/lib/friends";
import type { IconName } from "@/lib/icon-names";
import type { Language } from "@/lib/language";

type Translate = (path: string, vars?: Record<string, string | number>) => string;

/** Every sentence about friends, in the person's language. */
export function friendText(t: Translate, language: Language) {
  const f: Translate = (key, vars) => t(`friends.${key}`, vars);
  const rules = new Intl.PluralRules(language), number = (value: number) => formatLocalizedNumber(value, language, 1);
  /** A sentence that depends on a count. */
  const count = (key: string, n: number, vars?: Record<string, string | number>) => f(`${key}.${rules.select(n)}`, { n: number(n), ...vars });
  /** The same, with its own words for nothing. */
  const orNone = (key: string, n: number, vars?: Record<string, string | number>) => (n > 0 ? count(key, n, vars) : f(`${key}.zero`));
  const day = (date: string) => formatLocalizedDate(date, language, { day: "numeric", month: "long" });
  const lineValue = (line: Line) => (line.kind === "run" ? orNone("line.sorties", line.n, { km: number(line.km) })
    : line.kind === "sport" ? orNone("line.seances", line.n)
    : line.kind === "habit" ? orNone(line.weekly ? "line.weeks" : "line.streak", line.streak)
    : f("line.percent", { n: line.percent }));
  const lineName = (line: Line) => (line.kind === "run" ? f("sport.running") : line.kind === "sport" ? f(`sport.${line.sport}`) : line.name);
  /** Names keep their own direction without turning the sentence around (Arabic). */
  const own = (text: string) => `\u2068${text}\u2069`;
  const momentText = (moment: Moment, who: string, name = own(who)): { title: string; sub: string; icon: IconName } => (
    moment.kind === "run" ? { title: f("moment.run", { name, km: number(moment.km) }), sub: f("moment.minutes", { n: moment.minutes }), icon: "person-simple-run" }
    : moment.kind === "sport" ? { title: f(`moment.${moment.sport}`, { name }), sub: f("moment.minutes", { n: moment.minutes }), icon: moment.sport === "running" ? "person-simple-run" : "barbell" }
    : moment.kind === "habit" ? { title: f("moment.habit", { name, habit: own(moment.name) }), sub: f("moment.habitDone"), icon: "check-circle" }
    : { title: f("moment.cheer", { name }), sub: f("moment.cheerSub"), icon: "hands-clapping" });
  const challengeTitle = (challenge: Pick<Challenge, "kind" | "target">, name: string) => f(`challenge.${challenge.kind}`, { n: number(challenge.target), name });
  const error = (code: string) => { const text = f(`errors.${code}`); return text.startsWith("friends.") ? f("errors.generic") : text; };
  return { f, count, number, day, lineValue, lineName, momentText, challengeTitle, error, nameOf: (friend: { name: string | null }) => friend.name ?? f("aFriend") };
}

export function useFriendText() {
  const { t, language } = useLanguage();
  const text = useMemo(() => friendText(t, language), [t, language]);
  const time = useCallback((at: string) => formatLocalizedDate(new Date(at), language, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" }), [language]);
  return { ...text, language, time };
}
