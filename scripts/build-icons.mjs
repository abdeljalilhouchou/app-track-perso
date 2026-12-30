// Builds the app's icon file from Phosphor (MIT, https://phosphoricons.com).
//   node scripts/build-icons.mjs           writes src/components/ui/phosphor.svg and src/lib/icon-names.ts
//   node scripts/build-icons.mjs --check   fails when they are not up to date
// To use a new icon, add its Phosphor name to one of the lists below and run the script.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ASSETS = join(root, "node_modules/@phosphor-icons/core/assets");
const SPRITE = join(root, "src/components/ui/phosphor.svg");
const NAMES = join(root, "src/lib/icon-names.ts");

const list = (text) => text.trim().split(/\s+/);

/** Two tones: everything that stands for a thing (a module, a habit, a category, a badge). */
const DUOTONE = list(`
  shower
  address-book archive arrow-counter-clockwise arrows-clockwise bank barbell barcode bed bell bicycle book-open-text
  bookmark-simple books bowl-food brain briefcase broom bus calendar-check calendar-dots camera car chart-bar chart-line-up
  chat-circle check-circle check-square cigarette-slash clipboard-text clock clock-counter-clockwise cloud cloud-moon cloud-snow cloud-sun coffee
  confetti cookie cooking-pot credit-card device-mobile-slash diamond dog dots-three-circle download-simple drop egg envelope-open
  export eye eye-slash file-text film-slate flag flame flower-lotus fork-knife game-controller gear-six gift globe-hemisphere-west
  hands-clapping share-network user-minus
  grains graduation-cap guitar hand-coins hand-waving handbag headphones heart heartbeat house house-line image info ladder laptop
  lightbulb lightning link list-checks lock-key lock-simple lock-simple-open map-trifold medal money monitor moon moon-stars
  mountains note-pencil notebook orange package palette paper-plane-tilt pause pencil-line pencil-simple person person-arms-spread
  person-simple-hike person-simple-run person-simple-walk pill pizza plant play plus-circle prohibit pulse push-pin puzzle-piece receipt repeat
  road-horizon scales seal-check shield-check shooting-star shopping-bag shopping-cart sign-out sketch-logo smiley smiley-meh
  smiley-nervous smiley-sad smiley-sticker sneaker-move sparkle speaker-high squares-four stack star sun sun-horizon t-shirt
  tag target tent ticket timer trash tree trophy user-circle users users-three wallet warning warning-circle warning-octagon wifi-slash
`);

/** One thick line: arrows and signs, read at a very small size. */
const BOLD = list(`
  arrow-bend-up-left arrow-bend-up-right arrow-down arrow-down-right arrow-left arrow-line-down arrow-line-up arrow-right arrow-up
  arrow-up-right arrows-in arrows-left-right arrows-out caret-down caret-left caret-right caret-up check dots-six-vertical
  dots-three equals funnel-simple list magnifying-glass minus plus x
`);

/** Solid: marks inside a line of text, and the tab that is open. */
const FILL = list(`
  barbell caret-down caret-up check-circle diamond flame heart house pause play push-pin squares-four star
`);

/** One thin line: the tabs that are closed. */
const REGULAR = list(`barbell check-circle house squares-four`);

function symbol(name, weight) {
  const file = join(ASSETS, weight, weight === "regular" ? `${name}.svg` : `${name}-${weight}.svg`);
  let source;
  try { source = readFileSync(file, "utf8"); } catch { throw new Error(`Phosphor has no icon named "${name}" (${weight})`); }
  // The second tone is drawn a little stronger than Phosphor's 20 %, to be seen on the dark theme.
  const body = source.replace(/^[\s\S]*?<svg[^>]*>|<\/svg>\s*$/g, "").replaceAll('opacity="0.2"', 'opacity=".32"');
  const id = weight === "fill" || weight === "regular" ? `${name}-${weight}` : name;
  return { id, markup: `<symbol id="${id}" viewBox="0 0 256 256">${body}</symbol>` };
}

export function build() {
  const symbols = [
    ...DUOTONE.map((name) => symbol(name, "duotone")), ...BOLD.map((name) => symbol(name, "bold")),
    ...FILL.map((name) => symbol(name, "fill")), ...REGULAR.map((name) => symbol(name, "regular")),
  ].sort((a, b) => (a.id < b.id ? -1 : 1));
  const twice = symbols.find((item, i) => item.id === symbols[i + 1]?.id);
  if (twice) throw new Error(`"${twice.id}" is listed twice`);
  return {
    sprite: `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><!-- Phosphor Icons, (c) 2020 Phosphor Icons, MIT License. Written by scripts/build-icons.mjs, do not edit. -->\n${symbols.map((item) => item.markup).join("\n")}\n</svg>\n`,
    names: `// Written by scripts/build-icons.mjs, do not edit.\nexport const ICON_NAMES = [\n${symbols.map((item) => `  "${item.id}",`).join("\n")}\n] as const;\n\nexport type IconName = (typeof ICON_NAMES)[number];\n`,
  };
}

const same = (file, text) => { try { return readFileSync(file, "utf8").replace(/\r\n/g, "\n") === text; } catch { return false; } };
export const upToDate = () => { const { sprite, names } = build(); return same(SPRITE, sprite) && same(NAMES, names); };

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (process.argv.includes("--check")) {
    if (!upToDate()) { console.error("Icons are not up to date: run node scripts/build-icons.mjs"); process.exit(1); }
  } else {
    const { sprite, names } = build();
    writeFileSync(SPRITE, sprite);
    writeFileSync(NAMES, names);
    console.log(`${names.match(/^ {2}"/gm).length} icons, ${Math.round(sprite.length / 1024)} KB`);
  }
}
