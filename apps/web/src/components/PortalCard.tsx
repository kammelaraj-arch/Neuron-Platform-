'use client';

import { useState } from 'react';
import type { PortalBlock } from '@/lib/portal-config';
import { StatusBadge } from './StatusBadge';

interface PortalCardProps {
  block: PortalBlock;
}

export function PortalCard({ block }: PortalCardProps) {
  const [hovered, setHovered] = useState(false);
  const isComingSoon = block.status === 'coming-soon';

  return (
    <a
      href={isComingSoon ? undefined : block.href}
      target={isComingSoon ? undefined : '_blank'}
      rel="noopener noreferrer"
      aria-label={`${block.title} — ${block.description}`}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onClick={isComingSoon ? (e) => e.preventDefault() : undefined}
      style={{
        /* Glassmorphism card */
        background: hovered && !isComingSoon
          ? 'var(--glass-hover)'
          : 'var(--glass)',
        border: `1px solid ${hovered && !isComingSoon ? 'var(--glass-border-hover)' : 'var(--glass-border)'}`,
        borderRadius: 'var(--radius-card)',
        backdropFilter: 'blur(20px)',
        WebkitBackdropFilter: 'blur(20px)',
        padding: '24px',
        cursor: isComingSoon ? 'default' : 'pointer',
        transition: 'all 0.2s cubic-bezier(0.25, 0.46, 0.45, 0.94)',
        boxShadow: hovered && !isComingSoon
          ? 'var(--shadow-card-hover)'
          : 'var(--shadow-card)',
        transform: hovered && !isComingSoon ? 'translateY(-2px)' : 'translateY(0)',
        textDecoration: 'none',
        display: 'flex',
        flexDirection: 'column' as const,
        gap: '16px',
        color: 'inherit',
        opacity: isComingSoon ? 0.6 : 1,
        position: 'relative' as const,
        overflow: 'hidden' as const,
      }}
    >
      {/* Top shine line */}
      <span
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: '1px',
          background: 'linear-gradient(90deg, transparent, rgba(255,255,255,0.15), transparent)',
          pointerEvents: 'none',
        }}
      />

      {/* Icon */}
      <div
        style={{
          width: '40px',
          height: '40px',
          borderRadius: '10px',
          background: 'linear-gradient(135deg, rgba(10,132,255,0.15) 0%, rgba(94,92,230,0.15) 100%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke={isComingSoon ? 'var(--text-muted)' : 'white'}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d={block.icon} />
        </svg>
      </div>

      {/* Content */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: '8px',
            marginBottom: '6px',
          }}
        >
          <h3
            style={{
              fontSize: '15px',
              fontWeight: 600,
              color: isComingSoon ? 'var(--text-secondary)' : 'var(--text-primary)',
              lineHeight: 1.3,
              margin: 0,
              letterSpacing: '-0.01em',
            }}
          >
            {block.title}
          </h3>
          <StatusBadge status={block.status} />
        </div>
        <p
          style={{
            fontSize: '13px',
            color: 'var(--text-secondary)',
            lineHeight: 1.5,
            margin: 0,
          }}
        >
          {block.description}
        </p>
      </div>

      {/* Arrow indicator for live/dev cards */}
      {!isComingSoon && (
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="var(--text-secondary)"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            style={{
              opacity: hovered ? 0.8 : 0.35,
              transition: 'opacity 0.2s ease',
            }}
          >
            <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
            <polyline points="15 3 21 3 21 9" />
            <line x1="10" y1="14" x2="21" y2="3" />
          </svg>
        </div>
      )}
    </a>
  );
}
