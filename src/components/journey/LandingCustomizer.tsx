import { useEffect, useRef, useState } from 'react';
import { Paintbrush, RotateCcw, Sparkles, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { customizeLanding, DEFAULT_LANDING, type BookRef, type LandingStyle } from '@/data/landing-style';

// "Describe your landing page" panel. The prompt is mapped onto fixed settings; it never runs as code.
export function LandingCustomizer({ style, books, onApply, onReset }: { style: LandingStyle; books: BookRef[]; onApply: (style: LandingStyle) => void; onReset: () => void }) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [understood, setUnderstood] = useState<string[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const panel = useRef<HTMLDivElement>(null);
  const customized = JSON.stringify({ ...style, prompt: '' }) !== JSON.stringify(DEFAULT_LANDING);
  const suggestions = [
    'Moody monsoon vibes',
    books[0] ? `Starry night, feature my ${books[0].name}` : 'Starry night, handwritten font',
    'Golden sunset, headline "Chasing light"',
    'Clean modern ocean blue',
  ];
  useEffect(() => { if (open) setDraft(style.prompt); }, [open, style.prompt]);
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey); return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  async function apply(prompt: string) {
    if (!prompt.trim()) return;
    setBusy(true);
    try {
      const result = await customizeLanding(prompt, books, style);
      if (result.ignored) { setUnderstood([]); setSkipped([]); setNote('I couldn’t match that to a look yet. Try a mood (monsoon, sunset, night, forest, ocean, pastel, desert), a font (modern, handwritten), a headline in quotes, or a trip name.'); return; }
      if (result.understood.length) onApply(result.style);
      setUnderstood(result.understood); setSkipped(result.skipped); setNote('');
    } finally { setBusy(false); }
  }
  return <>
    <button type="button" className="landing-customize-trigger" aria-expanded={open} aria-label="Customize your landing page" title="Customize your landing page" onClick={() => setOpen(value => !value)}>
      <Paintbrush size={14} /><span>{customized ? 'Restyle' : 'Customize'}</span>
    </button>
    {open && <div className="landing-customizer" role="dialog" aria-label="Customize your landing page" ref={panel}>
      <div className="landing-customizer-head">
        <p className="welcome-eyebrow"><span /> MAKE IT YOURS</p>
        <button type="button" className="landing-customizer-close" aria-label="Close" onClick={() => setOpen(false)}><X size={16} /></button>
      </div>
      <h2>Describe your landing page</h2>
      <p className="landing-customizer-hint">Mood, colours, font, a headline in quotes, or a trip to feature. It stays on this device.</p>
      <form onSubmit={event => { event.preventDefault(); void apply(draft); }}>
        <label className="sr-only" htmlFor="landing-prompt">Your prompt</label>
        <textarea id="landing-prompt" rows={3} maxLength={400} autoFocus placeholder={'e.g. Moody and monsoon-themed, feature my Goa trip, headline "Rain on red roofs"'} value={draft} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) { event.preventDefault(); void apply(draft); } }} />
        <div className="landing-customizer-chips">{suggestions.map(s => <button type="button" key={s} onClick={() => { setDraft(s); void apply(s); }}>{s}</button>)}</div>
        <div className="landing-customizer-actions">
          <Button variant="journal" type="submit" disabled={!draft.trim() || busy}><Sparkles />{busy ? 'Styling…' : 'Apply'}</Button>
          {customized && <Button variant="journalIcon" type="button" onClick={() => { onReset(); setUnderstood(['Back to the original look']); setSkipped([]); setDraft(''); setNote(''); }}><RotateCcw />Reset</Button>}
        </div>
      </form>
      {note && <p className="landing-customizer-note" role="status">{note}</p>}
      {understood.length > 0 && <ul className="landing-customizer-understood" aria-live="polite">{understood.map(line => <li key={line} className={line.startsWith('Kept') ? 'kept' : undefined}>{line}</li>)}</ul>}
      {skipped.length > 0 && <div className="landing-customizer-skipped" aria-live="polite"><p>Couldn’t do exactly</p><ul>{skipped.map(line => <li key={line}>{line}</li>)}</ul></div>}
    </div>}
  </>;
}
