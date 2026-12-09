import { useEffect, useState } from 'react';
import { DEFAULT_LANDING, LANDING_STYLE_KEY, landingStyleSchema, readLandingStyle, type LandingStyle } from '@/data/landing-style';

// The landing page look chosen by prompt, kept on this device like books and profile.
const CHANGED = 'wanderme-landing-changed';
export function useLandingStyle() {
  const [style, setStyle] = useState<LandingStyle>(DEFAULT_LANDING);
  useEffect(() => {
    const refresh = () => setStyle(readLandingStyle());
    refresh(); window.addEventListener(CHANGED, refresh);
    return () => window.removeEventListener(CHANGED, refresh);
  }, []);
  function save(next: LandingStyle) {
    const parsed = landingStyleSchema.parse(next);
    try { localStorage.setItem(LANDING_STYLE_KEY, JSON.stringify(parsed)); } catch { /* storage blocked: keep it for this visit */ }
    setStyle(parsed); window.dispatchEvent(new Event(CHANGED));
  }
  function reset() {
    try { localStorage.removeItem(LANDING_STYLE_KEY); } catch { /* ignore */ }
    setStyle(DEFAULT_LANDING); window.dispatchEvent(new Event(CHANGED));
  }
  return { style, save, reset };
}
