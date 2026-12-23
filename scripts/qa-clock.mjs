/**
 * Moves the clock by a fixed amount, for checks that depend on the date. Loaded with `--import`
 * into the app's processes and injected into the page; does nothing without QA_CLOCK_SHIFT_MS.
 */
export function moveClock(shift) {
  const Real = Date;
  globalThis.Date = new Proxy(Real, {
    construct: (target, args, newTarget) => Reflect.construct(target, args.length ? args : [target.now() + shift], newTarget),
    get: (target, key) => (key === "now" ? () => target.now() + shift : Reflect.get(target, key)),
  });
}

const shift = Number(globalThis.process?.env.QA_CLOCK_SHIFT_MS ?? 0);
if (shift && !globalThis.__qaClockMoved) {
  globalThis.__qaClockMoved = true;
  moveClock(shift);
}
