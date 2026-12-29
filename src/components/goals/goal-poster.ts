import { posterShot } from "@/lib/goals-film";
import type { Weather } from "@/lib/goals-sky";
import type { ReliefWorld } from "@/lib/relief/scene";

const W = 1080, H = 1920, SIDE = 80;

/** The words of a text on lines no wider than the poster. */
function lines(x: CanvasRenderingContext2D, text: string, most: number): string[] {
  const all: string[] = [];
  for (const word of text.split(" ")) {
    const last = all.at(-1);
    if (last !== undefined && x.measureText(`${last} ${word}`).width <= W - SIDE * 2) all[all.length - 1] = `${last} ${word}`; else all.push(word);
  }
  return all.length > most ? [...all.slice(0, most - 1), `${all[most - 1]}…`] : all;
}

/** A picture to share: the summit in the evening, the goal, and how long it took. */
export async function drawPoster(world: ReliefWorld | null, weather: Weather, words: { name: string; days: string; dates: string; rtl: boolean }): Promise<Blob> {
  const canvas = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = canvas.getContext("2d")!;
  const font = (weight: number, size: number) => { x.font = `${weight} ${size}px ${getComputedStyle(document.body).fontFamily}`; };
  const fade = (stops: [number, string][]) => { const shade = x.createLinearGradient(0, 0, 0, H); for (const [at, color] of stops) shade.addColorStop(at, color); x.fillStyle = shade; x.fillRect(0, 0, W, H); };
  if (!world?.postcard(posterShot(weather), canvas)) {
    fade([[0, "#1c1547"], [.45, "#7a3a68"], [.7, "#e07a55"], [1, "#241a3c"]]);
    for (const [color, points] of [["#1a1535", [[0, 1500], [260, 1180], [400, 1010], [560, 720], [700, 940], [840, 1100], [1080, 1420], [1080, H], [0, H]]], ["#fff", [[560, 720], [700, 940], [620, 910], [570, 1010], [510, 890], [440, 960], [400, 1010]]]] as [string, number[][]][]) {
      x.fillStyle = color; x.beginPath(); points.forEach(([a, b]) => x.lineTo(a, b)); x.fill();
    }
  }
  fade([[0, "#05060da6"], [.3, "#05060d00"], [.6, "#05060d00"], [1, "#05060ddd"]]);
  x.fillStyle = "#fff"; x.direction = words.rtl ? "rtl" : "ltr"; x.textAlign = "start";
  const at = words.rtl ? W - SIDE : SIDE;
  font(800, 98); lines(x, words.name, 4).forEach((line, i) => x.fillText(line, at, 200 + i * 108));
  font(800, 160); x.fillText(words.days, at, 1640, W - SIDE * 2);
  font(500, 48); x.fillText(words.dates, at, 1722, W - SIDE * 2);
  font(700, 44); x.fillText("track.perso", at, 1830);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("poster"))), "image/jpeg", .92));
}
