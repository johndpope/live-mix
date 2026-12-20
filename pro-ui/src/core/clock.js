// One clock for everything that moves by itself. A drawing runs only while it is
// in view and the window is seen, so what is hidden costs nothing.
const running = new Map();
const browser = typeof window !== 'undefined';
// Whether the person asked for less motion.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let seen = null, asked = 0, last = 0;

function tick(now) {
  asked = 0;
  const dt = Math.max(0, Math.min(100, now - last)); // A frame may have begun before what asked for it.
  last = now;
  let any = false;
  for (const [, r] of running) if (r.inView && r.el.isConnected) { any = true; r.fn(now, dt); }
  if (any) ask();
}
const ask = () => { if (asked || !browser) return; asked = requestAnimationFrame(tick); };

// `fn(now, dt)` before each frame, until the function that comes back is called.
export function onFrame(el, fn) {
  const key = {};
  seen ??= new IntersectionObserver((list) => {
    for (const { target, isIntersecting } of list) for (const [, r] of running) if (r.el === target) r.inView = isIntersecting;
    last = performance.now(); ask();
  });
  running.set(key, { el, fn, inView: false });
  // Asked anew each time, since an observer tells only what is new to it.
  seen.unobserve(el); seen.observe(el);
  return () => { running.delete(key); if (![...running.values()].some((r) => r.el === el)) seen.unobserve(el); };
}
