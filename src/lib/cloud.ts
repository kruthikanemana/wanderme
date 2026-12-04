import type { RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import type { Memory } from '@/data/journey';
import { placeSchema } from '@/data/places';

// Planning with friends, on Supabase. Only plans someone chooses to share go online; every other
// book stays on the device. People join with a name (an anonymous sign-in, no password) and can
// add an email later to keep access on other devices. The publishable key is safe in the browser:
// the database's row level security decides what each person can see (supabase/migrations).
const URL_ = import.meta.env['VITE_SUPABASE_URL'] as string | undefined;
const KEY = (import.meta.env['VITE_SUPABASE_PUBLISHABLE_KEY'] || import.meta.env['VITE_SUPABASE_ANON_KEY']) as string | undefined;
export const cloudEnabled = Boolean(URL_ && KEY);

let client: Promise<SupabaseClient> | null = null;
function supabase(): Promise<SupabaseClient> {
  if (!cloudEnabled) return Promise.reject(new Error('Planning with friends isn’t switched on yet.'));
  client ??= import('@supabase/supabase-js').then(({ createClient }) => createClient(URL_!, KEY!, { auth: { persistSession: true, autoRefreshToken: true, storageKey: 'wanderme.auth' } }));
  return client;
}
// Signed in as someone: reuse the saved session, otherwise sign in anonymously.
export async function ensureUser(): Promise<{ id: string; email: string | null }> {
  const sb = await supabase();
  const { data } = await sb.auth.getSession();
  if (data.session) return { id: data.session.user.id, email: data.session.user.email ?? null };
  const { data: created, error } = await sb.auth.signInAnonymously();
  if (error || !created.user) throw new Error(error?.message.includes('disabled') ? 'Joining with just a name is switched off for this app.' : 'Couldn’t connect. Check your internet and try again.');
  return { id: created.user.id, email: null };
}
// Keep this plan on other devices: links the anonymous account to an email (Supabase sends a sign-in link).
export async function addEmail(email: string): Promise<void> {
  const sb = await supabase();
  const { error } = await sb.auth.updateUser({ email }, { emailRedirectTo: `${window.location.origin}${import.meta.env.BASE_URL}` });
  if (error) throw new Error(error.message);
}

export interface CloudPlan { id: string; name: string; invite_token: string; owner_id: string; trip_start: string | null; trip_end: string | null }
export interface PlanMember { user_id: string; display_name: string }
export interface PlanRow { id: string; plan_id: string; added_by: string; added_by_name: string; place: unknown; created_at: string }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// A place as stored online: the app's own fields, with a database-friendly id.
export function toRow(place: Memory): { id: string; place: Omit<Memory, 'id'> } {
  const { id, ...rest } = place;
  return { id: UUID.test(id) ? id : crypto.randomUUID(), place: rest };
}
// And back: places a friend added say who they came from on the card.
export function fromRow(row: PlanRow, me: string): Memory | null {
  const parsed = placeSchema.safeParse({ ...(row.place as object), id: row.id });
  if (!parsed.success) return null;
  return row.added_by === me ? parsed.data : { ...parsed.data, tag: `From ${row.added_by_name}` };
}
export const inviteLink = (planId: string, token: string) => `${window.location.origin}${import.meta.env.BASE_URL}plan/${planId}#t=${token}`;

function failed(error: { message: string } | null, fallback: string): never | void { if (error) throw new Error(error.message || fallback); }

export async function createPlan(name: string, displayName: string, tripStart: string | undefined, tripEnd: string | undefined, places: Memory[]): Promise<{ plan: CloudPlan; ids: Map<string, string> }> {
  const me = await ensureUser(); const sb = await supabase();
  const { data, error } = await sb.rpc('create_shared_plan', { p_name: name, p_display_name: displayName, p_trip_start: tripStart ?? null, p_trip_end: tripEnd ?? null });
  failed(error, 'Couldn’t put this plan online.');
  const plan = data as CloudPlan;
  const ids = new Map<string, string>();
  if (places.length) {
    const rows = places.map(place => { const row = toRow(place); ids.set(place.id, row.id); return { ...row, plan_id: plan.id, added_by: me.id, added_by_name: displayName }; });
    const { error: insertError } = await sb.from('plan_places').insert(rows);
    failed(insertError, 'The plan is online, but some places didn’t upload.');
  }
  return { plan, ids };
}
export async function previewInvite(planId: string, token: string): Promise<{ name: string; owner_name: string | null; places: number; trip_start: string | null; trip_end: string | null } | null> {
  await ensureUser(); const sb = await supabase();
  const { data, error } = await sb.rpc('plan_invite', { p_plan: planId, p_token: token });
  failed(error, 'Couldn’t open this invite.');
  return (data as { name: string; owner_name: string | null; places: number; trip_start: string | null; trip_end: string | null }[])[0] ?? null;
}
export async function joinPlan(planId: string, token: string, displayName: string): Promise<CloudPlan> {
  await ensureUser(); const sb = await supabase();
  const { data, error } = await sb.rpc('join_plan', { p_plan: planId, p_token: token, p_display_name: displayName });
  failed(error, 'Couldn’t join this plan.');
  return data as CloudPlan;
}
export async function loadPlan(planId: string): Promise<{ plan: CloudPlan | null; members: PlanMember[]; rows: PlanRow[]; me: string }> {
  const me = await ensureUser(); const sb = await supabase();
  const [plan, members, rows] = await Promise.all([
    sb.from('shared_plans').select('id,name,invite_token,owner_id,trip_start,trip_end').eq('id', planId).maybeSingle(),
    sb.from('plan_members').select('user_id,display_name').eq('plan_id', planId).order('joined_at'),
    sb.from('plan_places').select('id,plan_id,added_by,added_by_name,place,created_at').eq('plan_id', planId).order('created_at'),
  ]);
  failed(plan.error ?? members.error ?? rows.error, 'Couldn’t load this plan.');
  return { plan: plan.data as CloudPlan | null, members: (members.data ?? []) as PlanMember[], rows: (rows.data ?? []) as PlanRow[], me: me.id };
}
export async function addPlace(planId: string, place: Memory, displayName: string): Promise<string> {
  const me = await ensureUser(); const sb = await supabase(); const row = toRow(place);
  const { error } = await sb.from('plan_places').insert({ ...row, plan_id: planId, added_by: me.id, added_by_name: displayName });
  failed(error, 'Couldn’t add this place to the shared plan.');
  return row.id;
}
export async function updatePlace(place: Memory): Promise<void> {
  const sb = await supabase(); const { place: body } = toRow(place);
  const { error } = await sb.from('plan_places').update({ place: body }).eq('id', place.id);
  failed(error, 'Couldn’t save your change to the shared plan.');
}
export async function removePlace(id: string): Promise<void> {
  const sb = await supabase();
  const { error } = await sb.from('plan_places').delete().eq('id', id);
  failed(error, 'Couldn’t remove this place from the shared plan.');
}
export async function resetInvite(planId: string): Promise<string> {
  const sb = await supabase();
  const { data, error } = await sb.rpc('reset_invite', { p_plan: planId });
  failed(error, 'Couldn’t make a new link.');
  return data as string;
}
// Calls back whenever someone in the plan adds, edits or removes a place, or joins.
export async function watchPlan(planId: string, changed: () => void): Promise<() => void> {
  const sb = await supabase();
  const channel: RealtimeChannel = sb.channel(`plan-${planId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'plan_places', filter: `plan_id=eq.${planId}` }, changed)
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'plan_places', filter: `plan_id=eq.${planId}` }, changed)
    // Deletes can't be filtered by plan (only the row id is sent), so any delete triggers a reload.
    .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'plan_places' }, changed)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'plan_members', filter: `plan_id=eq.${planId}` }, changed)
    .subscribe();
  return () => { void sb.removeChannel(channel); };
}
