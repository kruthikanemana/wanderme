import { useEffect, useState } from 'react';
import { z } from 'zod';

// Who is using WanderMe on this device. Asked for once, on the landing page.
export const PROFILE_KEY = 'wanderme.profile.v1';
const profileSchema = z.object({ name: z.string().trim().min(1).max(40) });
export type Profile = z.infer<typeof profileSchema>;
const CHANGED = 'wanderme-profile-changed';
export function readProfile(): Profile | null {
  try { const raw = localStorage.getItem(PROFILE_KEY); return raw ? profileSchema.parse(JSON.parse(raw)) : null; } catch { return null; }
}
export function useProfile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const refresh = () => { setProfile(readProfile()); setLoaded(true); };
    refresh(); window.addEventListener(CHANGED, refresh);
    return () => window.removeEventListener(CHANGED, refresh);
  }, []);
  function save(name: string): string | null {
    const parsed = profileSchema.safeParse({ name });
    if (!parsed.success) return 'Tell us a name, up to 40 letters.';
    try { localStorage.setItem(PROFILE_KEY, JSON.stringify(parsed.data)); } catch { /* storage blocked: keep it for this visit */ }
    setProfile(parsed.data); window.dispatchEvent(new Event(CHANGED)); return null;
  }
  return { profile, loaded, save };
}
