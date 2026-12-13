import { useEffect, useRef, useState } from 'react';
import type { ComponentProps } from 'react';
import type { ExtraProps } from 'react-markdown';

export function InstructionCodeBlock({ node, children, ...props }: ComponentProps<'pre'> & ExtraProps) {
  const pre = useRef<HTMLPreElement>(null);
  const [status, setStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const hasCode = node?.children.some(child => child.type === 'element' && child.tagName === 'code');

  useEffect(() => {
    if (status !== 'copied') return;
    const timer = window.setTimeout(() => setStatus('idle'), 3000);
    return () => window.clearTimeout(timer);
  }, [status]);

  async function copyCode() {
    const code = pre.current?.querySelector('code')?.textContent;
    if (code == null) return;
    try {
      await navigator.clipboard.writeText(code);
      setStatus('copied');
    } catch {
      setStatus('error');
    }
  }

  if (!hasCode) return <pre {...props}>{children}</pre>;

  const message = status === 'copied' ? 'Skopiowano kod' : status === 'error' ? 'Nie udało się skopiować. Zaznacz kod i skopiuj go ręcznie.' : '';
  const label = status === 'copied' ? message : 'Kopiuj kod';

  return (
    <div className="instruction-code-block">
      <button type="button" className="instruction-code-copy" onClick={copyCode} aria-label={label} title={label}>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
          {status === 'copied' ? <path d="m5 12 4 4L19 6" /> : <><rect x="8" y="8" width="12" height="13" rx="2" /><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h3" /></>}
        </svg>
      </button>
      <pre {...props} className={`instruction-code-content ${props.className ?? ''}`} ref={pre}>{children}</pre>
      <span role="status" className={status === 'error' ? 'instruction-code-error' : 'sr-only'}>{message}</span>
    </div>
  );
}
