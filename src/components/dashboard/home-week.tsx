"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import Link from "next/link";
import { useLanguage } from "@/components/language-provider";
import { useModulesOff } from "@/components/modules/modules-provider";
import { Face, RATING_COLORS } from "@/components/evening/evening-ui";
import type { WeekDay } from "@/lib/home";
import { Icon } from "@/components/ui/icon";

/** This week in seven columns: habits, sport and mood of each day. A day says what it was made of. */
export function HomeWeek({ days, today, review, tip }: { days: WeekDay[]; today: string; review: { href: string; ready: boolean } | null; tip: ReactNode }) {
  const { t, language } = useLanguage();
  const w = (key: string, vars?: Record<string, string | number>) => t(`home.week.${key}`, vars);
  const mood = !useModulesOff().includes("humeur");
  const [picked, setPicked] = useState(today);
  const locale = language === "ar" ? "ar" : language === "en" ? "en-US" : "fr-FR";
  const weekday = (date: string, style: "long" | "narrow") => new Intl.DateTimeFormat(locale, { weekday: style, timeZone: "UTC" }).format(new Date(`${date}T12:00:00Z`));
  const cap = (text: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);

  const say = (day: WeekDay) => {
    const name = cap(weekday(day.date, "long"));
    if (day.date > today) return w("ahead", { day: name });
    const { habits } = day;
    const parts = [!habits ? w("habitsRest") : !habits.done ? w("habitsNone") : habits.done === 1 ? w("habitsOne", { total: habits.total }) : w("habitsLine", habits)];
    if (day.sport) parts.push(day.sport === 1 ? w("sportOne") : w("sportMany", { count: day.sport }));
    if (mood && day.mood) parts.push(w("moodLine", { label: t(`evening.rating.labels.${day.mood}`).toLocaleLowerCase(locale) }));
    else if (mood && day.date === today) parts.push(w("moodLeft"));
    return w("line", { day: name, parts: parts.join(w("and")) });
  };
  const chosen = days.find((day) => day.date === picked) ?? days[0];

  return <section aria-labelledby="home-week" data-home-week>
    <div className="hm-head"><h2 id="home-week">{w("title")}</h2>
      {review && <Link href={review.href} className={`hm-link ${review.ready ? "is-ready" : ""}`} data-home-review>{w(review.ready ? "reviewReady" : "review")}<Icon name="caret-right" size={16} className="rtl:rotate-180" /></Link>}
    </div>
    <div className="hm-card px-2.5 pt-3">
      <div className="hm-week" style={{ "--rows": mood ? "24px 62px 30px 34px" : "24px 62px 30px" } as CSSProperties}>
        <div className="hm-labels" aria-hidden><span /><span>{w("habits")}</span><span>{w("sport")}</span>{mood && <span data-home-week-mood>{w("mood")}</span>}</div>
        {days.map((day) => {
          const ahead = day.date > today;
          return <button key={day.date} type="button" className={`hm-day ${ahead ? "is-ahead" : ""}`} aria-pressed={day.date === chosen.date} aria-label={weekday(day.date, "long")} onClick={() => setPicked(day.date)} data-home-day-of={day.date}>
            <span>{weekday(day.date, "narrow")}</span>
            <span className="hm-bar">{!ahead && day.habits && <i style={{ transform: `scaleY(${day.habits.total ? day.habits.done / day.habits.total : 0})` }} />}</span>
            <span className={`hm-dot ${day.sport ? "is-on" : ""}`} />
            {mood && (day.mood ? <span style={{ color: RATING_COLORS[day.mood] }}><Face rating={day.mood} size={26} /></span> : <span className="hm-dot is-mood" />)}
          </button>;
        })}
      </div>
      <p className="px-2 pb-3.5 pt-3 text-[15px] leading-snug" aria-live="polite" data-home-week-line>{say(chosen)}</p>
      {tip}
    </div>
  </section>;
}
