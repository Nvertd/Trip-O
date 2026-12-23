// Keeps the browser's address bar shrunk while playing on an iPhone.
// A page exactly as tall as the screen has nothing to scroll, and only a finger scrolling
// the page shrinks the bar. So here the page is much taller than the screen, with the game
// pinned on top. Once the bar is shrunk and the page is still, swipes no longer reach the page.
// The page must not be cut short or frozen while it glides: that broke taps in Vivaldi.
const agent = navigator.userAgent, html = document.documentElement;
const iPhone = /iPhone|iPod/.test(agent) && navigator.standalone !== true;
const safari = /Version\/\S+ Mobile\S* Safari/.test(agent);
const upright = matchMedia('(max-width: 860px) and (orientation: portrait)');
const REST = 600, STEP = 75, STILL_MS = 250; // px, px, ms. REST is a whole number of steps.

let wanted = false, on = false, down = false, from = null, block = null, timer, low = innerHeight, wide = innerWidth;

const typing = () => document.activeElement?.matches('input, textarea') ?? false;
// Screen heights with the bar showing and shrunk. Vivaldi reports the same number for both,
// so there the smallest height seen stands for "showing".
const probe = unit => {
  const d = document.createElement('div');
  d.style.cssText = `position:fixed;top:0;width:0;visibility:hidden;pointer-events:none;height:100${unit}`;
  document.body.append(d);
  return d;
};
let small, large;
const shrunk = () => innerHeight - (large.offsetHeight - small.offsetHeight > 20 ? small.offsetHeight : low) > 45;

function measure() {
  if (innerWidth !== wide) { wide = innerWidth; low = innerHeight; } // the phone was turned
  else if (!typing()) low = Math.min(low, innerHeight);
  // Safari takes taps near the bottom edge for itself while its bar is shrunk.
  html.classList.toggle('barstrip', on && safari && shrunk());
}
function settle() {
  clearTimeout(timer);
  timer = setTimeout(() => { if (on && !down && !typing() && Math.abs(scrollY - REST) > 1) scrollTo(0, REST); }, STILL_MS);
}
// Something under the finger, such as a long window, that can still scroll the way it moves.
function scrolls(node, dy) {
  for (let e = node; e && e !== document.body && e !== html; e = e.parentElement) {
    const room = e.scrollHeight - e.clientHeight;
    if (room > 1 && /auto|scroll/.test(getComputedStyle(e).overflowY) && (dy > 0 ? e.scrollTop > 0 : e.scrollTop < room - 1)) return true;
  }
  return false;
}
function update() {
  const now = wanted && upright.matches;
  if (now === on) return;
  on = now;
  html.classList.toggle('barroom', on);
  scrollTo(0, on ? REST : 0);
  measure();
}

// Call with true when the table opens and false when any other page does.
export function keepBarShrunk(yes) {
  if (!iPhone) return;
  wanted = yes;
  update();
}

if (iPhone) {
  small = probe('svh');
  large = probe('lvh');
  // Places to stop, close together, so a swipe never glides far.
  for (let y = 0; y <= REST * 2.5; y += STEP) {
    const d = document.createElement('i');
    d.className = 'barstop';
    d.style.top = y + 'px';
    document.body.append(d);
  }
  upright.addEventListener('change', update);
  addEventListener('resize', measure);
  addEventListener('scroll', settle, { passive: true });
  addEventListener('touchstart', e => {
    down = true;
    block = null;
    from = e.touches.length === 1 ? e.touches[0] : null;
  }, { passive: true });
  for (const type of ['touchend', 'touchcancel']) addEventListener(type, e => { down = e.touches.length > 0; settle(); }, { passive: true });
  addEventListener('touchmove', e => {
    if (!on || !from) return;
    const dx = e.touches[0].clientX - from.clientX, dy = e.touches[0].clientY - from.clientY;
    // Decided once, at the first movement: sideways ones belong to sliders.
    if (block === null && (dx || dy)) block = Math.abs(dy) >= Math.abs(dx) && (dy > 0 || shrunk()) && !scrolls(e.target, dy);
    if (block && e.cancelable) e.preventDefault();
  }, { passive: false });
}
