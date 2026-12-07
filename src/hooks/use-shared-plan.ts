import { useEffect, useRef, useState } from 'react';
import type { JourneyBook } from '@/data/books';
import type { Memory } from '@/data/journey';
import { fromRow, loadPlan, watchPlan } from '@/lib/cloud';

export type PlanStatus = 'local' | 'syncing' | 'live' | 'offline' | 'removed';
type Update = (change: (books: JourneyBook[]) => JourneyBook[]) => unknown;

// Keeps a shared plan's places in step with everyone else's: loads them when the book opens,
// then reloads whenever someone adds, edits or removes a place. The local copy is kept too,
// so the plan still opens without internet.
export function useSharedPlan(book: JourneyBook | undefined, ready: boolean, update: Update): PlanStatus {
  const [status, setStatus] = useState<PlanStatus>('local');
  const latest = useRef(update); latest.current = update;
  const planId = book?.shared?.planId; const bookId = book?.id;
  useEffect(() => {
    if (!planId || !bookId || !ready) { setStatus('local'); return; }
    let live = true; let stop: (() => void) | undefined; let running = false; let again = false;
    setStatus('syncing');
    const pull = async () => {
      if (running) { again = true; return; }
      running = true;
      try {
        const result = await loadPlan(planId);
        if (!live) return;
        if (!result.plan) { setStatus('removed'); return; }
        const plan = result.plan;
        const places = result.rows.map(row => fromRow(row, result.me)).filter((place): place is Memory => place !== null);
        latest.current(books => books.map(item => item.id === bookId && item.shared ? {
          ...item, name: plan.name, places,
          ...(plan.trip_start ? { tripStart: plan.trip_start } : {}), ...(plan.trip_end ? { tripEnd: plan.trip_end } : {}),
          shared: { ...item.shared, token: plan.invite_token, owner: plan.owner_id === result.me, members: result.members.map(member => member.display_name) },
        } : item));
        setStatus('live');
      } catch { if (live) setStatus('offline'); }
      finally { running = false; if (again && live) { again = false; void pull(); } }
    };
    void pull();
    void watchPlan(planId, () => void pull()).then(unsubscribe => { if (live) stop = unsubscribe; else unsubscribe(); }).catch(() => {});
    const online = () => void pull();
    window.addEventListener('online', online);
    return () => { live = false; stop?.(); window.removeEventListener('online', online); };
  }, [planId, bookId, ready]);
  return status;
}
