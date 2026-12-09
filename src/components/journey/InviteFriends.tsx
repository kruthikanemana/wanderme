import { useState } from 'react';
import { Check, Copy, LoaderCircle, Mail, RefreshCw, Share2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { setBookShared, type JourneyBook } from '@/data/books';
import { addEmail, cloudEnabled, createPlan, inviteLink, resetInvite } from '@/lib/cloud';
import { readProfile } from '@/hooks/use-profile';

type Update = (change: (books: JourneyBook[]) => JourneyBook[]) => unknown;

// "Invite friends" on a planning book. The first time, it puts the plan online (with its places)
// and gives a private link; after that it shows the link, who has joined, and lets the owner make
// a new link. An email is optional and only keeps the plan on your other devices.
export function InviteFriends({ open, onOpenChange, book, update, onNotice }: {
  open: boolean; onOpenChange: (open: boolean) => void; book: JourneyBook; update: Update; onNotice: (message: string) => void;
}) {
  const [name, setName] = useState(() => book.shared?.me || readProfile()?.name || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [email, setEmail] = useState('');
  const [emailSent, setEmailSent] = useState(false);
  const shared = book.shared;
  const link = shared ? inviteLink(shared.planId, shared.token) : '';

  async function goOnline() {
    if (!name.trim()) { setError('Tell your friends who’s inviting them.'); return; }
    setBusy(true); setError('');
    try {
      const { plan, ids } = await createPlan(book.name, name.trim(), book.tripStart, book.tripEnd, book.places);
      const places = book.places.map(place => ({ ...place, id: ids.get(place.id) ?? place.id }));
      update(books => setBookShared(books, book.id, { planId: plan.id, token: plan.invite_token, me: name.trim().slice(0, 40), owner: true, members: [name.trim()] }, places));
      onNotice('Your plan is online. Send the link to your friends.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Couldn’t put this plan online.'); }
    finally { setBusy(false); }
  }
  async function share() {
    setError('');
    const text = `Help me plan ${book.name} on WanderMe`;
    try {
      if (navigator.share) { await navigator.share({ title: book.name, text, url: link }); return; }
      await navigator.clipboard.writeText(link); setCopied(true);
    } catch (cause) { if (!(cause instanceof DOMException && cause.name === 'AbortError')) setError('Couldn’t share automatically. Long-press the link to copy it.'); }
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setError('Couldn’t copy automatically. Long-press the link to copy it.'); }
  }
  async function newLink() {
    if (!shared) return;
    setBusy(true); setError('');
    try { const token = await resetInvite(shared.planId); update(books => setBookShared(books, book.id, { ...shared, token })); setCopied(false); onNotice('New link made. The old one no longer lets anyone join.'); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Couldn’t make a new link.'); }
    finally { setBusy(false); }
  }
  async function saveEmail() {
    setBusy(true); setError('');
    try { await addEmail(email.trim()); setEmailSent(true); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Couldn’t send the email.'); }
    finally { setBusy(false); }
  }

  return <Dialog open={open} onOpenChange={onOpenChange}>
    <DialogContent className="invite-dialog">
      <DialogTitle className="onboarding-title">{shared ? 'Planning together' : 'Plan this trip with friends'}</DialogTitle>
      <DialogDescription>{shared ? 'Anyone with the link can join and add places. Everyone sees new places as they’re added.' : 'Friends open a link, type their name and add places to this plan. No accounts.'}</DialogDescription>
      {!cloudEnabled ? <p className="log-error" role="alert">Planning with friends isn’t switched on for this site yet.</p> : !shared ? <form className="journey-creation-form" onSubmit={event => { event.preventDefault(); void goOnline(); }}>
        <label className="log-label" htmlFor="invite-name">Your name, as friends will see it</label>
        <input id="invite-name" maxLength={40} value={name} onChange={event => setName(event.target.value)} placeholder="Your first name" />
        <p className="try-first-footnote">This puts the plan and its {book.places.length} {book.places.length === 1 ? 'place' : 'places'} online so friends can see them. Your other books stay on this device.</p>
        {error && <p className="log-error" role="alert">{error}</p>}
        <Button variant="journal" type="submit" disabled={busy}>{busy ? <LoaderCircle className="search-spinner" /> : <Users />}Make an invite link</Button>
      </form> : <div className="invite-ready">
        <div className="invite-members"><Users size={14} />{shared.members.length ? shared.members.join(', ') : shared.me}</div>
        <input className="invite-link" aria-label="Invite link" readOnly value={link} onFocus={event => event.target.select()} />
        <div className="share-actions">
          <Button variant="journal" onClick={() => void share()}><Share2 />Send invite</Button>
          <Button variant="journalIcon" onClick={() => void copy()}>{copied ? <Check /> : <Copy />}{copied ? 'Copied' : 'Copy link'}</Button>
        </div>
        {shared.owner && <Button variant="ghost" size="sm" className="invite-reset" disabled={busy} onClick={() => void newLink()}><RefreshCw />Make a new link (the old one stops working)</Button>}
        <details className="invite-email"><summary><Mail size={14} />Keep this plan on your other devices</summary>
          {emailSent ? <p className="try-first-footnote">Check your inbox and tap the link to confirm. Your place in this plan is then tied to your email, not just this browser.</p> : <form onSubmit={event => { event.preventDefault(); void saveEmail(); }}>
            <input type="email" required maxLength={120} value={email} onChange={event => setEmail(event.target.value)} placeholder="you@example.com" aria-label="Your email" />
            <Button variant="journalIcon" type="submit" disabled={busy || !email.trim()}>Send link</Button>
          </form>}
        </details>
        {error && <p className="log-error" role="alert">{error}</p>}
      </div>}
    </DialogContent>
  </Dialog>;
}
