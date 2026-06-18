'use client';

// Lightweight numbered step indicator for the onboarding wizard (no external lib).

const STEPS = ['Register', 'About you', 'Your family', 'Connect accounts'];

export function Stepper({ current }: { current: number }) {
  // `current` is the wizard index where Register=0; onboarding steps map to 1..3.
  return (
    <ol style={{ display: 'flex', flexWrap: 'wrap', gap: 8, listStyle: 'none', padding: 0, margin: '0 0 22px' }}>
      {STEPS.map((label, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <li key={label} style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span style={{
              display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 24, height: 24, borderRadius: 999,
              fontSize: 12, fontWeight: 700,
              background: done ? '#1B7A3D' : active ? '#0A84FF' : '#E3E6EB',
              color: done || active ? '#fff' : '#5B6472',
            }}>{done ? '✓' : i + 1}</span>
            <span style={{ fontSize: 13, fontWeight: active ? 700 : 500, color: active ? '#101828' : '#667085' }}>{label}</span>
            {i < STEPS.length - 1 ? <span style={{ width: 22, height: 1, background: '#E3E6EB' }} /> : null}
          </li>
        );
      })}
    </ol>
  );
}
