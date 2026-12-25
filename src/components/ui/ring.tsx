/** A circle filled up to `share`, laid over its parent. Colours come from `.hp-ring`. */
export function Ring({ share, width }: { share: number; width: number }) {
  const r = 18 - width / 2;
  return (
    <svg className="hp-ring" viewBox="0 0 36 36" aria-hidden>
      <circle cx="18" cy="18" r={r} strokeWidth={width} />
      {share > 0 && <circle cx="18" cy="18" r={r} strokeWidth={width} pathLength={100} strokeDasharray={`${share * 100} 100`} data-on />}
    </svg>
  );
}
