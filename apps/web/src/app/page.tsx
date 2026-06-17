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
        fontVariantNumeric: 'tabular-nums',
        fontSize: '13px',
        color: 'var(--anvaya-muted)',
        fontWeight: 500,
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
        backgroundColor: 'var(--anvaya-surface)',
      }}
    >
      {/* Header */}
      <header
        style={{
          backgroundColor: 'var(--anvaya-navy)',
          color: '#FFFFFF',
          padding: '0 24px',
        }}
      >
        <div
          style={{
            maxWidth: '1100px',
            margin: '0 auto',
            padding: '20px 0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            flexWrap: 'wrap',
          }}
        >
          {/* Logo + tagline */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              {/* Anvaya icon mark */}
              <svg
                width="28"
                height="28"
                viewBox="0 0 32 32"
                fill="none"
                aria-hidden="true"
              >
                <rect width="32" height="32" rx="8" fill="var(--anvaya-accent)" />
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
              </svg>
              <span
                style={{
                  fontSize: '22px',
                  fontWeight: 700,
                  letterSpacing: '-0.02em',
                  color: '#FFFFFF',
                }}
              >
                Anvaya
              </span>
            </div>
            <span
              style={{
                fontSize: '12px',
                color: '#94A3B8',
                fontWeight: 400,
                letterSpacing: '0.01em',
              }}
            >
              OneNess Technologies — Internal Portal
            </span>
          </div>

          {/* Right side: clock + internal chip */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              flexWrap: 'wrap',
            }}
          >
            <LiveClock />
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '4px 10px',
                borderRadius: '9999px',
                fontSize: '11px',
                fontWeight: 600,
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                backgroundColor: 'rgba(239, 68, 68, 0.15)',
                color: '#FCA5A5',
                border: '1px solid rgba(239, 68, 68, 0.25)',
              }}
            >
              <span
                style={{
                  width: '5px',
                  height: '5px',
                  borderRadius: '50%',
                  backgroundColor: '#FCA5A5',
                }}
              />
              Internal · Not for public distribution
            </span>
          </div>
        </div>
      </header>

      {/* Main content */}
      <main
        style={{
          flex: 1,
          maxWidth: '1100px',
          width: '100%',
          margin: '0 auto',
          padding: '36px 24px',
        }}
      >
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '40px',
          }}
        >
          {CATEGORY_ORDER.map((category) => {
            const blocks = PORTAL_BLOCKS.filter(
              (b) => b.category === category,
            );
            if (blocks.length === 0) return null;
            return (
              <section key={category}>
                {/* Section label */}
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '10px',
                    marginBottom: '16px',
                  }}
                >
                  <h2
                    style={{
                      fontSize: '12px',
                      fontWeight: 700,
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                      color: 'var(--anvaya-muted)',
                      margin: 0,
                    }}
                  >
                    {CATEGORY_LABELS[category]}
                  </h2>
                  <div
                    style={{
                      flex: 1,
                      height: '1px',
                      backgroundColor: 'var(--anvaya-border)',
                    }}
                  />
                </div>

                {/* Cards grid */}
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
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

      {/* Footer */}
      <footer
        style={{
          borderTop: '1px solid var(--anvaya-border)',
          padding: '20px 24px',
        }}
      >
        <div
          style={{
            maxWidth: '1100px',
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px',
            flexWrap: 'wrap',
          }}
        >
          <span
            style={{
              fontSize: '13px',
              color: 'var(--anvaya-muted)',
            }}
          >
            Anvaya · OneNess Technologies · Built on OneFabric
          </span>
          {gitSha && (
            <span
              style={{
                fontSize: '11px',
                color: 'var(--anvaya-grey)',
                fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
              }}
            >
              {gitSha.slice(0, 7)}
            </span>
          )}
        </div>
      </footer>
    </div>
  );
}
