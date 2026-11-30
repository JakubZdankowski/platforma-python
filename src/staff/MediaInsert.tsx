import { useState } from 'react';
import { Button } from '../app/ui/Button';

const escapeHtml = (value: string) => value.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

export function MediaInsert({ onInsert }: { onInsert: (markdown: string) => void }) {
  const [kind, setKind] = useState<'image' | 'video'>();
  const [url, setUrl] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  return <div className="authoring-media">
    <div className="authoring-format" role="group" aria-label="Multimedia">
      <Button size="compact" onClick={() => { setKind('image'); setError(''); }}>Grafika / GIF</Button>
      <Button size="compact" onClick={() => { setKind('video'); setError(''); }}>Film / animacja</Button>
    </div>
    {kind && <form aria-label="Wstaw multimedia" onSubmit={event => {
      event.preventDefault();
      let address: URL;
      try { address = new URL(url); if (!['http:', 'https:'].includes(address.protocol)) throw new Error(); }
      catch { setError('Podaj pełny adres pliku zaczynający się od https:// lub http://.'); return; }
      const title = description.trim();
      if (!title) { setError('Dodaj opis materiału.'); return; }
      const markdown = kind === 'image'
        ? `![${title.replace(/[\\\[\]]/g, '\\$&')}](<${address.href}>)`
        : `<video controls preload="metadata" src="${escapeHtml(address.href)}" title="${escapeHtml(title)}">${escapeHtml(title)}</video>`;
      onInsert(`\n\n${markdown}\n\n`);
      setKind(undefined); setUrl(''); setDescription(''); setError('');
    }}>
      <label className="field">{kind === 'image' ? 'Adres grafiki lub GIF' : 'Adres filmu (MP4 / WebM)'}<input type="url" required value={url} placeholder="https://…" onChange={event => setUrl(event.target.value)} /></label>
      <label className="field">{kind === 'image' ? 'Opis grafiki' : 'Tytuł filmu'}<input required value={description} onChange={event => setDescription(event.target.value)} /></label>
      {error && <p role="alert">{error}</p>}
      <div className="authoring-format"><Button type="submit" size="compact">{kind === 'image' ? 'Wstaw grafikę' : 'Wstaw film'}</Button><Button size="compact" onClick={() => setKind(undefined)}>Anuluj</Button></div>
    </form>}
  </div>;
}
