// Which globe style the user picked. Kept apart from the map code so the page can show the
// switch before the (large) map bundle loads. ?look=night in the address also works, for sharing.
export type GlobeLook = 'map' | 'night' | 'satellite' | 'painted' | 'wind';
/** Looks drawn from the vector street map (light themes); the others are imagery on a dark sky. */
export const vectorLook = (look: GlobeLook | undefined) => look === 'map' || look === 'painted';
export const globeLooks: GlobeLook[] = ['wind', 'satellite', 'painted', 'map', 'night'];
export function savedLook(): GlobeLook {
  try {
    const asked = new URLSearchParams(window.location.search).get('look');
    const value = asked ?? localStorage.getItem('wanderme.look');
    return globeLooks.includes(value as GlobeLook) ? value as GlobeLook : 'wind';
  } catch { return 'wind'; }
}
export function saveLook(look: GlobeLook) { try { localStorage.setItem('wanderme.look', look); } catch { /* private mode: just this visit */ } }
