/** Spending and income categories: their colour and their drawing. */

export const CATEGORY_COLORS: Record<string, string> = {
  groceries: "#f59e0b", restaurant: "#fb7185", transport: "#38bdf8", housing: "#a78bfa", bills: "#facc15",
  health: "#f472b6", leisure: "#c084fc", family: "#f87171", education: "#818cf8", entertainment: "#e879f9", purchases: "#2dd4bf", shopping: "#fb923c", sport: "#34d399", other: "#94a3b8",
  salary: "#34d399", bonus: "#6ee7b7", sale: "#5eead4", gift: "#f9a8d4", refund: "#93c5fd", loan: "#fcd34d",
};

/** One drawing per category, in a 24 × 24 box, stroked. */
export const CATEGORY_PATHS: Record<string, string[]> = {
  housing: ["M3 11l9-8 9 8v10H3z", "M9 21v-6h6v6"],
  groceries: ["M3 4h2l2.5 11h11L21 8H7", "M9 17.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z", "M17 17.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"],
  family: ["M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z", "M9.5 11.5h5M12 9v5"],
  education: ["M2 9l10-5 10 5-10 5z", "M6 11v5c3 2.5 9 2.5 12 0v-5"],
  transport: ["M6 7h12a3 3 0 0 1 3 3v4a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3v-4a3 3 0 0 1 3-3z", "M7.5 16a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM16.5 16a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"],
  entertainment: ["M4 7h16v4a2 2 0 0 0 0 4v4H4v-4a2 2 0 0 0 0-4z", "M10 7v2M10 12v2M10 17v2"],
  purchases: ["M5 8h14l-1.2 12H6.2z", "M9 8V6a3 3 0 0 1 6 0v2"],
  restaurant: ["M6 2v8a3 3 0 0 0 6 0V2M9 10v12M18 2c-3 3-3 9 0 10v10"],
  bills: ["M6 2h12v20l-3-2-3 2-3-2-3 2z", "M9 7h6M9 11h6"],
  health: ["M12 21s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 6-8 11-8 11z"],
  leisure: ["M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"],
  shopping: ["M4 7l2-3h12l2 3v13H4z", "M4 7h16M9 11a3 3 0 0 0 6 0"],
  sport: ["M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"],
  other: ["M6 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM12 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3zM18 10.5a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3z"],
  salary: ["M3 7h18v10H3z", "M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5zM6 10v4M18 10v4"],
  bonus: ["M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z"],
  sale: ["M3 12V4h8l10 10-8 8z", "M7.5 6.5a1 1 0 1 0 0 2 1 1 0 0 0 0-2z"],
  gift: ["M4 11h16v10H4zM3 7h18v4H3zM12 7v14", "M12 7S10 3 7.5 4 9 7 12 7zM12 7s2-4 4.5-3S15 7 12 7z"],
  refund: ["M4 12a8 8 0 1 0 2.3-5.7", "M4 4v4h4"],
  loan: ["M7 11l3-3a2.5 2.5 0 0 1 3.5 0l.5.5", "M3 12l4-4 3 1 4-1 7 6-3 3", "M8 15l2 2M11 14l2 2M14 13l2 2"],
};

/** The category drawing alone, in the category colour unless `color` says otherwise. */
export function CategoryGlyph({ category, size = 18, color }: { category: string; size?: number; color?: string }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color ?? CATEGORY_COLORS[category] ?? "#94a3b8"} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {(CATEGORY_PATHS[category] ?? CATEGORY_PATHS.other).map((d) => <path key={d} d={d} />)}
  </svg>;
}

export function CategoryIcon({ category, size = 40 }: { category: string; size?: number }) {
  const color = CATEGORY_COLORS[category] ?? "#94a3b8";
  return <span className="grid shrink-0 place-items-center rounded-[30%]" style={{ width: size, height: size, background: `color-mix(in srgb, ${color} 16%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 28%, transparent)` }} aria-hidden>
    <CategoryGlyph category={category} size={Math.round(size * 0.46)} color={color} />
  </span>;
}
