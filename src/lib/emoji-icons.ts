import type { IconName } from "@/lib/icon-names";

/**
 * The icon drawn in place of an emoji. The database, push notifications and e-mails keep the emoji:
 * only the screens draw the icon, so nothing stored has to change. Foods keep their emoji (Phosphor
 * has no chicken, no rice, no banana), and so does any emoji missing here.
 */
const EMOJI_ICONS: Record<string, IconName> = {
  // Habits, moments and the choices offered for them
  "✨": "sparkle", "📚": "books", "💧": "drop", "🧘": "flower-lotus", "🥗": "bowl-food", "🛏": "bed", "🛌": "bed", "🚭": "cigarette-slash",
  "✍": "pencil-line", "💊": "pill", "🎯": "target", "🏃": "person-simple-run", "🏋": "barbell", "🚴": "bicycle", "🎨": "palette", "🎸": "guitar",
  "🧠": "brain", "🌱": "plant", "💻": "laptop", "📵": "device-mobile-slash", "☀": "sun", "⚡": "lightning", "☕": "coffee", "🛍": "shopping-bag",
  "🚶": "person-simple-walk", "🎬": "film-slate", "🍽": "fork-knife", "🎉": "confetti", "👥": "users", "🚗": "car", "💬": "chat-circle", "🎧": "headphones",
  "🌳": "tree", "📸": "camera", "🛒": "shopping-cart", "🧹": "broom", "🐶": "dog", "🎮": "game-controller", "🍕": "pizza",
  "🌅": "sun-horizon", "🌙": "moon-stars", "🕑": "clock", "❤": "heart", "💼": "briefcase", "⭐": "star",
  // Badges
  "🔥": "flame", "🏔": "mountains", "💎": "sketch-logo", "🌟": "shooting-star", "🗓": "calendar-check", "💯": "seal-check", "🧩": "puzzle-piece",
  "✅": "check-circle", "🏅": "medal", "🏆": "trophy", "👟": "sneaker-move", "🛣": "road-horizon", "🎽": "t-shirt", "🗺": "map-trifold",
  "🤸": "person-arms-spread", "🪜": "ladder", "🌤": "cloud-sun", "📔": "notebook", "📒": "notebook", "💪": "barbell", "⚖": "scales",
  // Mood, from hard to great
  "😞": "smiley-sad", "😕": "smiley-nervous", "😐": "smiley-meh", "🙂": "smiley", "😄": "smiley-sticker",
  // Inside sentences and on buttons
  "👋": "hand-waving", "🍬": "cookie", "🌾": "grains", "🍎": "orange", "🌍": "globe-hemisphere-west", "🏷": "tag", "📥": "download-simple", "🔄": "arrows-clockwise",
  "⚙": "gear-six", "📄": "file-text", "📦": "package", "📋": "clipboard-text", "📖": "book-open-text", "📅": "calendar-dots", "📊": "chart-bar", "🔔": "bell",
  "🔐": "lock-key", "📬": "envelope-open", "➕": "plus", "💡": "lightbulb", "⚠": "warning", "🚨": "warning-octagon", "ℹ": "info",
  "✓": "check", "✕": "x", "★": "star-fill", "◆": "diamond-fill", "▲": "caret-up-fill", "▼": "caret-down-fill", "↑": "arrow-up", "↓": "arrow-down", "→": "arrow-right", "←": "arrow-left", "🔎": "magnifying-glass", "🚿": "shower",
};

/** The colour of an icon that stands alone; the others take the colour of the text around them. */
const ICON_TINTS: Partial<Record<IconName, string>> = {
  flame: "var(--nutrition)", drop: "var(--water)", sun: "var(--mood)", "sun-horizon": "var(--nutrition)", "cloud-sun": "var(--mood)", "moon-stars": "#818cf8",
  star: "var(--mood)", "shooting-star": "var(--mood)", trophy: "var(--mood)", medal: "var(--mood)", heart: "var(--danger)", smiley: "var(--mood)", confetti: "var(--mood)",
  "fork-knife": "var(--nutrition)", "bowl-food": "var(--sport)", orange: "var(--nutrition)", cookie: "var(--weight)", grains: "var(--mood)", coffee: "var(--nutrition)",
  barbell: "var(--sport)", "person-simple-run": "var(--sport)", "person-arms-spread": "var(--sport)", plant: "var(--success)", "check-circle": "var(--success)",
  "flower-lotus": "var(--habit)", target: "var(--accent)", scales: "var(--weight)", lightbulb: "var(--mood)", bell: "var(--accent)", clock: "var(--foreground-muted)",
  "hand-waving": "var(--mood)", "pencil-line": "var(--accent)", sparkle: "var(--habit)",
};

/** Emojis come with or without the "drawn in colour" mark (U+FE0F), and may carry a skin tone. */
const plain = (emoji: string) => emoji.replace(/[\u{FE0E}\u{FE0F}\u{1F3FB}-\u{1F3FF}]/gu, "").trim();

export const iconOfEmoji = (emoji: string | null | undefined): IconName | undefined => {
  const key = plain(emoji ?? "");
  return Object.hasOwn(EMOJI_ICONS, key) ? EMOJI_ICONS[key] : undefined;
};
export const tintOfIcon = (name: IconName) => ICON_TINTS[name];

const PATTERN = new RegExp(`(?:${Object.keys(EMOJI_ICONS).join("|")})[\\u{FE0E}\\u{FE0F}\\u{1F3FB}-\\u{1F3FF}]*(?!\\u{200D})`, "gu");

/** A sentence cut into its words and its icons, in order. */
export function splitEmojis(text: string): (string | { icon: IconName; emoji: string })[] {
  const parts: (string | { icon: IconName; emoji: string })[] = [];
  let from = 0;
  for (const match of text.matchAll(PATTERN)) {
    if (match.index > from) parts.push(text.slice(from, match.index));
    parts.push({ icon: iconOfEmoji(match[0])!, emoji: match[0] });
    from = match.index + match[0].length;
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

export const EMOJIS_WITH_ICON = Object.keys(EMOJI_ICONS);
