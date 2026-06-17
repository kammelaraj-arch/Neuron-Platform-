'use client';

import { useEffect, useState } from 'react';
import { PortalCard } from '@/components/PortalCard';
import {
  PORTAL_BLOCKS,
  CATEGORY_LABELS,
  type PortalCategory,
} from '@/lib/portal-config';

const CATEGORY_ORDER: PortalCategory[] = [
  'environments',
  'platform',
  'ops',
  'resources',
];

function LiveClock() {
  const [time, setTime] = useState<string>('');

  useEffect(() => {
    function tick() {
      setTime(
        new Date().toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          timeZoneName: 'short',
        }),
      );
    }
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  if (!time) return null;

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        padding: '6px 14px',
        borderRadius: '9999px',
        background: 'var(--glass)',
        border: '1px solid var(--glass-border)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, "SF Mono", monospace',
        fontVariantNumeric: 'tabular-nums',
        fontSize: '12px',
        color: 'var(--text-secondary)',
        letterSpacing: '0.03em',
      }}
    >
      {time}
    </span>
  );
}

export default function PortalPage() {
  const gitSha = process.env['NEXT_PUBLIC_GIT_SHA'];

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        zIndex: 1,
      }}
    >
      {/* ── Header ── */}
      <header
        style={{
          padding: '0 24px',
          position: 'relative',
        }}
      >
        <div
          style={{
            maxWidth: '1100px',
            margin: '0 auto',
            padding: '22px 0 0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap' as const,
          }}
        >
          {/* Left: wordmark + divider + subtitle */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            {/* Anvaya icon mark */}
            <svg
              width="30"
              height="30"
              viewBox="0 0 32 32"
              fill="none"
              aria-hidden="true"
            >
              <rect
                width="32"
                height="32"
                rx="8"
                fill="url(#logo-gradient)"
              />
              <path
                d="M8 24L16 8L24 24"
                stroke="white"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <path
                d="M11 19h10"
                stroke="white"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
              <defs>
                <linearGradient id="logo-gradient" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
                  <stop stopColor="#0A84FF" />
                  <stop offset="1" stopColor="#5E5CE6" />
                </linearGradient>
              </defs>
            </svg>

            <span
              style={{
                fontSize: '28px',
                fontWeight: 700,
                letterSpacing: '-0.03em',
                color: '#FFFFFF',
              }}
            >
              Anvaya
            </span>

            {/* Vertical divider */}
            <span
              aria-hidden="true"
              style={{
                display: 'inline-block',
                width: '1px',
                height: '20px',
                background: 'rgba(255,255,255,0.15)',
              }}
            />

            <span
              style={{
                fontSize: '14px',
                color: 'var(--text-muted)',
                fontWeight: 400,
                letterSpacing: '0.01em',
              }}
            >
              Internal Portal
            </span>
          </div>

          {/* Right: live clock pill */}
          <LiveClock />
        </div>

        {/* Gradient separator line */}
        <div
          style={{
            maxWidth: '1100px',
            margin: '18px auto 0',
            height: '1px',
            background: 'linear-gradient(90deg, transparent, rgba(10,132,255,0.4), rgba(94,92,230,0.4), transparent)',
            opacity: 0.6,
          }}
        />
      </header>

      {/* ── Main content ── */}
      <main
        style={{
          flex: 1,
          maxWidth: '1100px',
          width: '100%',
          margin: '0 auto',
          padding: '40px 24px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '40px' }}>
          {CATEGORY_ORDER.map((category) => {
            const blocks = PORTAL_BLOCKS.filter((b) => b.category === category);
            if (blocks.length === 0) return null;

            return (
              <section key={category}>
                {/* iOS-style section header */}
                <h2
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    letterSpacing: '0.10em',
                    textTransform: 'uppercase' as const,
                    color: 'var(--text-muted)',
                    marginBottom: '16px',
                  }}
                >
                  {CATEGORY_LABELS[category]}
                </h2>

                {/* Cards grid — 2 cols desktop, 1 col mobile */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))',
                    gap: '16px',
                  }}
                >
                  {blocks.map((block) => (
                    <PortalCard key={block.id} block={block} />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      </main>

      {/* ── Footer ── */}
      <footer
        style={{
          borderTop: '1px solid var(--glass-border)',
          padding: '24px',
        }}
      >
        <div
          style={{
            maxWidth: '1100px',
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '16px',
            flexWrap: 'wrap' as const,
          }}
        >
          <span
            style={{
              fontSize: '13px',
              color: 'var(--text-muted)',
            }}
          >
            Anvaya · OneNess Technologies · Internal Portal
          </span>

          {gitSha && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                padding: '2px 10px',
                borderRadius: '6px',
                background: 'var(--glass)',
                border: '1px solid var(--glass-border)',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, "SF Mono", monospace',
                fontSize: '11px',
                color: 'var(--text-muted)',
                letterSpacing: '0.03em',
              }}
            >
              Build: {gitSha.slice(0, 7)}
            </span>
          )}
        </div>
      </footer>
    </div>
  );
}
