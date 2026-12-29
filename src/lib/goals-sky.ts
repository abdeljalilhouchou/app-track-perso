/**
 * The weather over the mountains: the sky follows the hour, the clouds follow the pace, the snow and
 * the golden trees follow the date. Pure: the 3D, the line under a goal's name and the tests agree.
 */
import { pace, type Goal, type Pace } from "@/lib/goals";
import type { IconName } from "@/lib/icon-names";

/** `hour` from 0 to 24, the rest from 0 to 1. */
export type Weather = { hour: number; cover: number; snow: number; autumn: number; aurora: number };

const SNOW = [1, .95, .6, .3, .12, .02, 0, 0, .05, .12, .45, .85], GOLD = [0, 0, 0, 0, 0, 0, 0, 0, .4, 1, .75, .15];
const COVER: Record<Pace["key"], number> = { reached: 0, ahead: .04, starting: .2, onTime: .42, late: .95, overdue: .95 };

/** The snow and the colours of a day: they slide from the middle of a month to the middle of the next. */
export function seasonOn(date: string): { snow: number; autumn: number } {
  const month = Number(date.slice(5, 7)) - 1, slide = (Number(date.slice(8, 10)) - 15) / 30, near = (month + (slide < 0 ? 11 : 1)) % 12, t = Math.min(.5, Math.abs(slide));
  const read = (values: number[]) => values[month] + (values[near] - values[month]) * t;
  return { snow: read(SNOW), autumn: read(GOLD) };
}

const paceOf = (goal: Goal, today: string): Pace["key"] => (goal.status === "paused" ? "onTime" : pace(goal, today).key);

/** The weather now over one goal, or over the whole range: the sky of all its goals together. */
export function weatherNow(goals: Goal[], today: string, hour: number): Weather {
  const paces = goals.map((goal) => paceOf(goal, today));
  return {
    hour, ...seasonOn(today), cover: paces.length ? paces.reduce((sum, key) => sum + COVER[key], 0) / paces.length : .1,
    aurora: paces.length && paces.every((key) => key === "ahead" || key === "reached") ? 1 : 0,
  };
}

/** The hours of the camps, one after the other, so that no two pictures of the logbook look the same. */
const HOURS = [11.5, 17.7, 21.6, 8.2, 14.5, 18.6, 9.6, 22.5];
/** The weather a page of the logbook keeps: that day's season and pace, at an hour of its own. */
export function weatherThen(date: string, page: "start" | "top" | number, then: Pace["key"]): Weather {
  const hour = page === "start" ? 6.9 : page === "top" ? 7.5 : HOURS[page % HOURS.length], cover = page === "start" ? .12 : page === "top" ? 0 : COVER[then];
  return { hour, ...seasonOn(date), cover, aurora: cover < .1 ? 1 : 0 };
}

export type SkyWord = "blue" | "clear" | "night" | "clouds" | "covered" | "snowing";
/** The sky in a word, with its icon. Without an hour (before the phone gives its own) it stays general. */
export function skyWord({ cover, snow }: Weather, hour: number | null): { word: SkyWord; icon: IconName } {
  const night = hour !== null && (hour < 6 || hour > 19.8);
  if (cover > .7) return snow > .3 ? { word: "snowing", icon: "cloud-snow" } : { word: "covered", icon: "cloud" };
  if (cover > .15) return { word: "clouds", icon: night ? "cloud-moon" : "cloud-sun" };
  if (night) return { word: "night", icon: "moon-stars" };
  return { word: hour !== null && hour > 9 && hour < 17 ? "blue" : "clear", icon: "sun" };
}
