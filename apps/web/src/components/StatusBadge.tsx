import type { PortalStatus } from '@/lib/portal-config';

interface StatusBadgeProps {
  status: PortalStatus;
}

const STATUS_CONFIG: Record<
  PortalStatus,
  { label: string; color: string; bg: string; dot: string; pulse: boolean }
> = {
  live: {
    label: 'Live',
    color: '#30D158',
    bg: 'rgba(48, 209, 88, 0.15)',
    dot: '#30D158',
    pulse: true,
  },
  dev: {
    label: 'Dev',
    color: '#FF9F0A',
    bg: 'rgba(255, 159, 10, 0.15)',
    dot: '#FF9F0A',
    pulse: false,
  },
  'coming-soon': {
    label: 'Coming Soon',
    color: '#64748B',
    bg: 'rgba(72, 80, 94, 0.30)',
    dot: '#48505E',
    pulse: false,
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const config = STATUS_CONFIG[status];

  return (
    <span
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: '3px 10px',
        borderRadius: '9999px',
        fontSize: '11px',
        fontWeight: 600,
        letterSpacing: '0.04em',
        textTransform: 'uppercase' as const,
        color: config.color,
        backgroundColor: config.bg,
        whiteSpace: 'nowrap' as const,
        flexShrink: 0,
      }}
    >
      <span
        style={{
          width: '6px',
          height: '6px',
          borderRadius: '50%',
          backgroundColor: config.dot,
          flexShrink: 0,
          animation: config.pulse ? 'pulse-dot 1.8s ease-in-out infinite' : 'none',
        }}
      />
      {config.label}
    </span>
  );
}
