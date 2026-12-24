import { Icon, type IconName } from "@/components/ui/icon";

/** Spending and income categories: their colour and their drawing. */

export const CATEGORY_COLORS: Record<string, string> = {
  groceries: "#f59e0b", restaurant: "#fb7185", transport: "#38bdf8", housing: "#a78bfa", bills: "#facc15",
  health: "#f472b6", leisure: "#c084fc", family: "#f87171", education: "#818cf8", entertainment: "#e879f9", purchases: "#2dd4bf", shopping: "#fb923c", sport: "#34d399", other: "#94a3b8",
  salary: "#34d399", bonus: "#6ee7b7", sale: "#5eead4", gift: "#f9a8d4", refund: "#93c5fd", loan: "#fcd34d",
};

const CATEGORY_ICONS: Record<string, IconName> = {
  groceries: "shopping-cart", restaurant: "fork-knife", transport: "bus", housing: "house-line", bills: "receipt", health: "heartbeat", leisure: "star",
  family: "users-three", education: "graduation-cap", entertainment: "ticket", purchases: "handbag", shopping: "shopping-bag", sport: "barbell", other: "dots-three-circle",
  salary: "money", bonus: "sparkle", sale: "tag", gift: "gift", refund: "arrow-counter-clockwise", loan: "hand-coins",
};

/** The category's icon alone, in the category colour unless `color` says otherwise. */
export function CategoryGlyph({ category, size = 18, color }: { category: string; size?: number; color?: string }) {
  return <Icon name={CATEGORY_ICONS[category] ?? CATEGORY_ICONS.other} size={size} color={color ?? CATEGORY_COLORS[category] ?? "#94a3b8"} />;
}

export function CategoryIcon({ category, size = 40 }: { category: string; size?: number }) {
  const color = CATEGORY_COLORS[category] ?? "#94a3b8";
  return <span className="grid shrink-0 place-items-center rounded-[30%]" style={{ width: size, height: size, background: `color-mix(in srgb, ${color} 16%, transparent)`, border: `1px solid color-mix(in srgb, ${color} 28%, transparent)` }} aria-hidden>
    <CategoryGlyph category={category} size={Math.round(size * 0.54)} color={color} />
  </span>;
}
