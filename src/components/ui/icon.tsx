import type { CSSProperties } from "react";
import type { IconName } from "@/lib/icon-names";
import { iconOfEmoji, splitEmojis, tintOfIcon } from "@/lib/emoji-icons";
import sprite from "./phosphor.svg";

export type { IconName };

type IconProps = {
  name: IconName;
  /** In pixels. Without it, the icon is as tall as the text, or takes the size given by `className`. */
  size?: number;
  color?: string;
  className?: string;
  style?: CSSProperties;
  /** Sits in a line of text instead of standing on its own. */
  inline?: boolean;
};

/** One Phosphor icon, taken from the app's single icon file (see scripts/build-icons.mjs). Always decorative. */
export function Icon({ name, size, color, className, style, inline, ...data }: IconProps & { [key: `data-${string}`]: string | undefined }) {
  return (
    <svg aria-hidden focusable="false" viewBox="0 0 256 256" width={size ?? "1em"} height={size ?? "1em"} fill="currentColor" className={className} data-icon={name} {...data}
      style={{ flexShrink: 0, ...(inline ? { display: "inline", verticalAlign: "-0.15em" } : {}), ...(color ? { color } : {}), ...style }}>
      <use href={`${sprite.src}#${name}`} />
    </svg>
  );
}

/** A colour deepened (or lightened on the dark theme) enough to be read on a tile of the same colour. */
export const inkOf = (color: string) => `color-mix(in srgb, ${color} 78%, var(--foreground))`;

/** The icon of a stored emoji, in its own colour unless told otherwise; the emoji itself when no icon matches. */
export function EmojiIcon({ emoji, color, ...props }: Omit<IconProps, "name"> & { emoji: string }) {
  const name = iconOfEmoji(emoji);
  if (!name) return <>{emoji}</>;
  const tint = color ?? tintOfIcon(name);
  return <Icon name={name} color={tint && inkOf(tint)} {...props} />;
}

/** A sentence whose emojis are drawn as icons. `plain`: in the colour of the text, for a coloured background. */
export function EmojiText({ children, plain }: { children: string; plain?: boolean }) {
  return <>{splitEmojis(children).map((part, i) => {
    if (typeof part === "string") return part;
    const tint = plain ? undefined : tintOfIcon(part.icon);
    return <Icon key={i} name={part.icon} inline color={tint && inkOf(tint)} />;
  })}</>;
}
