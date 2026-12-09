import { useEffect, useRef } from 'react';

// On a phone the back gesture is the main way out of anything. While an overlay (place card,
// My Places, a dialog) is open, it gets its own history entry at the same address, so Back closes
// the overlay instead of leaving the page. Closing it any other way takes that entry off again.
const live = new Set<string>();
const KEY = 'wanderOverlay';
let skipping = false;

function overlayKey(state: unknown): string | undefined {
  return state && typeof state === 'object' && KEY in state ? String((state as Record<string, unknown>)[KEY]) : undefined;
}

// An entry left behind by an overlay that has since closed (for example when a tap both closed
// a list and moved the map) is skipped, so Back never lands on a step that changes nothing.
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', event => {
    const key = overlayKey(event.state);
    if (key && !live.has(key) && !skipping) { skipping = true; window.history.back(); setTimeout(() => { skipping = false; }, 50); }
  });
}

export function useBackCloses(open: boolean, close: () => void) {
  const closeRef = useRef(close);
  closeRef.current = close;
  useEffect(() => {
    if (!open || typeof window === 'undefined') return;
    const key = Math.random().toString(36).slice(2);
    live.add(key);
    window.history.pushState({ ...(window.history.state ?? {}), [KEY]: key }, '');
    let popped = false;
    const onPop = (event: PopStateEvent) => { if (overlayKey(event.state) !== key) { popped = true; live.delete(key); closeRef.current(); } };
    window.addEventListener('popstate', onPop);
    return () => {
      window.removeEventListener('popstate', onPop);
      live.delete(key);
      if (popped) return;
      // Closed by a tap: drop the entry, unless a navigation already replaced it at the top.
      setTimeout(() => { if (overlayKey(window.history.state) === key) window.history.back(); }, 0);
    };
  }, [open]);
}
