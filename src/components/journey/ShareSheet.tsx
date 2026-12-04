import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, LoaderCircle, Route, Share2, Star } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import type { Memory } from '@/data/journey';
import { drawShareCard, shareOrDownload, type ShareView } from '@/lib/share-card';

// One place to share from: pick Route (stops in date order) or Picks (best first), see the story image,
// then send it to the share sheet or copy the link. The choice is made here, not when the book is created.
export function ShareSheet({ open, onOpenChange, places, title, subtitle, makeLink, onShared }: {
  open: boolean; onOpenChange: (open: boolean) => void; places: Memory[]; title: string; subtitle: string;
  makeLink: (view: ShareView) => string; onShared: (message: string) => void;
}) {
  const [view, setView] = useState<ShareView>('route');
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const made = useMemo(() => {
    if (!open) return { link: '', problem: '' };
    try { return { link: makeLink(view), problem: '' }; } catch (cause) { return { link: '', problem: cause instanceof Error ? cause.message : 'Couldn’t make a link.' }; }
  }, [open, view, makeLink]);
  const link = made.link;
  const shortLink = link ? new URL(link).host : 'wanderme';
  useEffect(() => {
    if (!open) return;
    let cancelled = false; setPreview(''); setCopied(false);
    void drawShareCard({ places, view, title, subtitle, link: shortLink }).then(canvas => { if (!cancelled) setPreview(canvas.toDataURL('image/jpeg', 0.8)); }).catch(cause => { if (!cancelled) setError(cause instanceof Error ? cause.message : 'Couldn’t draw the image.'); });
    return () => { cancelled = true; };
  }, [open, view, places, title, subtitle, shortLink]);
  async function shareImage() {
    setBusy(true); setError('');
    try {
      const canvas = await drawShareCard({ places, view, title, subtitle, link: shortLink });
      const result = await shareOrDownload(canvas, `wanderme-${view}.png`, `${title} on WanderMe`, link);
      if (result === 'downloaded') onShared('Image saved. Post it to your story or send it on WhatsApp.');
      if (result === 'shared') { onShared('Shared'); onOpenChange(false); }
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Couldn’t share the image.'); }
    finally { setBusy(false); }
  }
  async function copyLink() {
    setError('');
    try { await navigator.clipboard.writeText(link); setCopied(true); onShared('Link copied'); }
    catch { setError('Couldn’t copy automatically. Long-press the link below to copy it.'); }
  }
  return <Dialog open={open} onOpenChange={value => { onOpenChange(value); if (!value) setError(''); }}>
    <DialogContent className="share-sheet">
      <DialogTitle className="onboarding-title">Share {title}</DialogTitle>
      <DialogDescription>Choose how your friends see it.</DialogDescription>
      <div className="book-kind-picker share-view-picker" role="radiogroup" aria-label="How to show it">
        <button type="button" role="radio" aria-checked={view === 'route'} className={view === 'route' ? 'selected' : ''} onClick={() => setView('route')}><Route /><b>Route</b><small>Stop to stop, in the order you went</small></button>
        <button type="button" role="radio" aria-checked={view === 'picks'} className={view === 'picks' ? 'selected' : ''} onClick={() => setView('picks')}><Star /><b>Picks</b><small>Your best places first</small></button>
      </div>
      <div className="share-preview">{preview ? <img src={preview} alt={`Story image: ${title}, ${view === 'route' ? 'route' : 'picks'}`} /> : <LoaderCircle className="search-spinner" />}</div>
      {(error || made.problem) && <p className="log-error" role="alert">{error || made.problem}</p>}
      <div className="share-actions">
        <Button variant="journal" onClick={() => void shareImage()} disabled={busy || !preview}>{busy ? <LoaderCircle className="search-spinner" /> : typeof navigator !== 'undefined' && 'canShare' in navigator ? <Share2 /> : <Download />}Share image</Button>
        <Button variant="journalIcon" onClick={() => void copyLink()} disabled={!link}>{copied ? <Check /> : <Copy />}{copied ? 'Copied' : 'Copy link'}</Button>
      </div>
      <p className="try-first-footnote">On a phone, Share image opens Instagram, WhatsApp and the rest. On a laptop it downloads the image.</p>
    </DialogContent>
  </Dialog>;
}
