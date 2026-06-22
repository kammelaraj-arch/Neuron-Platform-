'use client';

// A lightweight WYSIWYG editor for the quick-card HTML template. Edit visually (bold, headings,
// colour, alignment, lists, links) on a contentEditable canvas; insert a record field with a
// click (drops a {{fieldKey}} token at the cursor). The output is the same HTML the template
// stores — rendered later with the field values substituted and scripts stripped. A Source toggle
// exposes the raw HTML for power users. Admin-only tooling.

import { useEffect, useRef, useState } from 'react';

export function HtmlWysiwyg({ value, onChange, fields }: {
  value: string; onChange: (html: string) => void; fields: { key: string; label: string }[];
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [source, setSource] = useState(false);

  // Push external value changes (switching templates / Source edits) into the canvas.
  useEffect(() => {
    if (!source && ref.current && ref.current.innerHTML !== value) ref.current.innerHTML = value || '';
  }, [value, source]);

  const sync = () => { if (ref.current) onChange(ref.current.innerHTML); };
  const exec = (cmd: string, arg?: string) => { ref.current?.focus(); document.execCommand(cmd, false, arg); sync(); };
  const insertField = (k: string) => {
    ref.current?.focus();
    document.execCommand('insertHTML', false, `<span style="background:#EEF2FF;color:#3538CD;border-radius:4px;padding:0 5px;font-weight:600">{{${k}}}</span>&nbsp;`);
    sync();
  };
  const link = () => { const url = window.prompt('Link URL'); if (url) exec('createLink', url); };

  const btn: React.CSSProperties = { fontSize: 12.5, fontWeight: 700, minWidth: 28, padding: '5px 8px', borderRadius: 7, cursor: 'pointer', border: '1px solid var(--glass-border)', background: 'var(--glass)', color: 'var(--text-secondary)' };
  const Btn = ({ cmd, arg, label, title, style }: { cmd: string; arg?: string; label: string; title: string; style?: React.CSSProperties }) => (
    <button type="button" title={title} style={{ ...btn, ...style }} onMouseDown={(e) => { e.preventDefault(); exec(cmd, arg); }}>{label}</button>
  );

  return (
    <div>
      <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap', alignItems: 'center', marginBottom: 8 }}>
        <Btn cmd="bold" label="B" title="Bold" style={{ fontWeight: 800 }} />
        <Btn cmd="italic" label="I" title="Italic" style={{ fontStyle: 'italic' }} />
        <Btn cmd="underline" label="U" title="Underline" style={{ textDecoration: 'underline' }} />
        <Btn cmd="formatBlock" arg="<h2>" label="H1" title="Heading" />
        <Btn cmd="formatBlock" arg="<h3>" label="H2" title="Subheading" />
        <Btn cmd="formatBlock" arg="<p>" label="¶" title="Paragraph" />
        <span style={{ width: 1, height: 20, background: 'var(--glass-border)', margin: '0 2px' }} />
        <Btn cmd="justifyLeft" label="⬅" title="Align left" />
        <Btn cmd="justifyCenter" label="⬌" title="Centre" />
        <Btn cmd="justifyRight" label="➡" title="Align right" />
        <Btn cmd="insertUnorderedList" label="•" title="Bullet list" />
        <Btn cmd="insertOrderedList" label="1." title="Numbered list" />
        <button type="button" title="Link" style={btn} onMouseDown={(e) => { e.preventDefault(); link(); }}>🔗</button>
        <label title="Text colour" style={{ ...btn, display: 'inline-flex', alignItems: 'center', gap: 4, cursor: 'pointer' }}>
          A<input type="color" onChange={(e) => exec('foreColor', e.target.value)} style={{ width: 18, height: 18, border: 'none', background: 'none', padding: 0 }} />
        </label>
        <Btn cmd="removeFormat" label="✕" title="Clear formatting" />
        <span style={{ flex: 1 }} />
        <button type="button" style={{ ...btn, fontWeight: 600 }} onClick={() => { if (source) sync(); setSource((s) => !s); }}>{source ? 'Visual' : '</> Source'}</button>
      </div>

      {/* Insert a record field at the cursor */}
      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginBottom: 8 }}>
        <span style={{ fontSize: 11, color: 'var(--text-secondary)', alignSelf: 'center' }}>Insert field:</span>
        {fields.map((f) => (
          <button key={f.key} type="button" title={`Insert {{${f.key}}}`} style={{ ...btn, padding: '3px 8px', fontSize: 11, fontWeight: 600 }}
            onMouseDown={(e) => { e.preventDefault(); insertField(f.key); }}>{f.label}</button>
        ))}
      </div>

      {source ? (
        <textarea value={value} onChange={(e) => onChange(e.target.value)}
          style={{ width: '100%', minHeight: 240, fontFamily: 'monospace', fontSize: 12.5, padding: 10, borderRadius: 8, border: '1px solid var(--glass-border)', background: '#fff', color: '#1f2937', resize: 'vertical' }} />
      ) : (
        <div ref={ref} contentEditable suppressContentEditableWarning onInput={sync}
          style={{ minHeight: 240, padding: 14, borderRadius: 8, border: '1px solid var(--glass-border)', background: '#fff', color: '#101828', fontSize: 14, lineHeight: 1.4, outline: 'none' }} />
      )}
    </div>
  );
}
