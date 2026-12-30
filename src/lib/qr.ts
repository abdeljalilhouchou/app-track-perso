import "server-only";
import { QRCodeDecoderErrorCorrectionLevel, QRCodeEncoder } from "@zxing/library";

/** A QR code as one SVG path in a `size` × `size` square, its three corner marks slightly rounded. */
export function qrPath(text: string): { path: string; size: number } {
  const matrix = QRCodeEncoder.encode(text, QRCodeDecoderErrorCorrectionLevel.M).getMatrix(), size = matrix.getWidth();
  const corners = [[0, 0], [size - 7, 0], [0, size - 7]];
  const dark = (x: number, y: number) => matrix.get(x, y) === 1 && !corners.some(([a, b]) => x >= a && x < a + 7 && y >= b && y < b + 7);
  let path = "";
  // One bar per run of dark squares, a hair taller than a square so that no line shows between two rows.
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (!dark(x, y)) continue;
    const from = x;
    while (x + 1 < size && dark(x + 1, y)) x += 1;
    path += `M${from} ${y}h${x - from + 1}v1.02h${from - x - 1}z`;
  }
  const square = (x: number, y: number, side: number, r: number) => { const h = side - 2 * r; return `M${x + r} ${y}h${h}a${r} ${r} 0 0 1 ${r} ${r}v${h}a${r} ${r} 0 0 1 ${-r} ${r}h${-h}a${r} ${r} 0 0 1 ${-r} ${-r}v${-h}a${r} ${r} 0 0 1 ${r} ${-r}z`; };
  for (const [a, b] of corners) path += square(a, b, 7, 1.4) + square(a + 1, b + 1, 5, 0.7) + square(a + 2, b + 2, 3, 0.6);
  return { path, size };
}
