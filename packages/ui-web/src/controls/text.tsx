'use client';

// Text controls: multi-line plain text (textarea) and a lightweight rich-text editor
// (bold / italic / underline / lists via a small toolbar). Both render value/input only
// — chrome (label, info, tier) comes from FieldShell — and honour readOnly (a clean
// read-only view rather than a disabled box). Sleek styling via the shared `anv-*` CSS.
//
// The rich-text editor uses contentEditable for the demo; production would swap in a
// structured editor (e.g. Lexical/ProseMirror) and sanitise the stored HTML server-side.

import { useRef } from 'react';
import type { ControlContract } from '@anvaya/contracts';
import { colors } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';

interface ControlBodyProps {
  contract: ControlContract;
  value?: unknown;
  onChange?: (value: unknown) => void;
}

export function MultiLineTextControl({ contract, value, onChange }: ControlBodyProps) {
  const editable = contract.permissions.canEdit && !contract.readOnly;
  if (!editable) {
    return <span style={{ whiteSpace: 'pre-wrap', color: colors.neutral900 }}>{contract.displayValue || '—'}</span>;
  }
  const controlled = onChange !== undefined;
  return (
    <textarea
      className="anv-input"
      aria-label={contract.label}
      rows={4}
      style={{ resize: 'vertical', minHeight: 92, fontFamily: 'inherit', lineHeight: 1.5 }}
      {...(controlled ? { value: value === undefined || value === null ? '' : String(value), onChange: (e) => onChange(e.target.value) } : { defaultValue: contract.displayValue })}
    />
  );
}

const RT_TOOLS: { cmd: string; glyph: string; label: string; style?: React.CSSProperties }[] = [
  { cmd: 'bold', glyph: 'B', label: 'Bold', style: { fontWeight: 800 } },
  { cmd: 'italic', glyph: 'I', label: 'Italic', style: { fontStyle: 'italic' } },
  { cmd: 'underline', glyph: 'U', label: 'Underline', style: { textDecoration: 'underline' } },
];

export function RichTextControl({ contract }: ControlBodyProps) {
  const editable = contract.permissions.canEdit && !contract.readOnly;
  const ref = useRef<HTMLDivElement>(null);
  // execCommand is deprecated but universally available; fine for the demo editor.
  const exec = (cmd: string) => {
    if (typeof document !== 'undefined') document.execCommand(cmd, false);
    ref.current?.focus();
  };

  if (!editable) {
    return <div className="anv-rte-view" dangerouslySetInnerHTML={{ __html: contract.displayValue || '—' }} />;
  }
  return (
    <div className="anv-rte">
      <div className="anv-rte-bar">
        {RT_TOOLS.map((t) => (
          <button key={t.cmd} type="button" title={t.label} aria-label={t.label}
            onMouseDown={(e) => { e.preventDefault(); exec(t.cmd); }} style={t.style}>
            {t.glyph}
          </button>
        ))}
        <button type="button" title="Bulleted list" aria-label="Bulleted list"
          onMouseDown={(e) => { e.preventDefault(); exec('insertUnorderedList'); }}>
          <Icon name="view_list" size={15} color={colors.neutral700} />
        </button>
      </div>
      <div
        ref={ref}
        className="anv-rte-area"
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label={contract.label}
        dangerouslySetInnerHTML={{ __html: contract.displayValue }}
      />
    </div>
  );
}
