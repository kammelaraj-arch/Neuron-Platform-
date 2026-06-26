'use client';

// FamilyTree — a connected, generation-layered family tree drawn with SVG: parent→child elbow
// connectors, spouse links, nodes laid out by generation relative to YOU. Nodes are clickable
// (open the person's profile). A first connected version — clean for typical families.

import { useMemo } from 'react';
import type { FamilyGraph, FamilyGraphNode } from '@/lib/api';

const NODE_W = 152;
const NODE_H = 68;
const H_GAP = 30;
const V_GAP = 76;

function initials(name: string): string {
  const parts = (name ?? '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return (parts[0]![0]! + (parts.length > 1 ? parts[parts.length - 1]![0]! : '')).toUpperCase();
}

export function FamilyTree({ graph, onOpen }: { graph: FamilyGraph; onOpen: (id: string) => void }) {
  const layout = useMemo(() => {
    const byGen = new Map<number, FamilyGraphNode[]>();
    for (const n of graph.nodes) (byGen.get(n.generation) ?? byGen.set(n.generation, []).get(n.generation)!).push(n);
    const gens = [...byGen.keys()].sort((a, b) => a - b);
    const rowWidth = (n: number) => n * NODE_W + Math.max(0, n - 1) * H_GAP;
    const maxW = Math.max(NODE_W, ...gens.map((g) => rowWidth(byGen.get(g)!.length)));
    const pos = new Map<string, { x: number; y: number; cx: number; cy: number }>();
    gens.forEach((g, ri) => {
      const row = byGen.get(g)!;
      const start = (maxW - rowWidth(row.length)) / 2;
      row.forEach((node, i) => {
        const x = start + i * (NODE_W + H_GAP);
        const y = ri * (NODE_H + V_GAP);
        pos.set(node.personId, { x, y, cx: x + NODE_W / 2, cy: y + NODE_H / 2 });
      });
    });
    const height = Math.max(NODE_H, gens.length * (NODE_H + V_GAP) - V_GAP);
    return { pos, width: maxW, height };
  }, [graph]);

  const { pos, width, height } = layout;

  return (
    <div style={{ overflowX: 'auto', paddingBottom: 8 }}>
      <div style={{ position: 'relative', width, height, margin: '0 auto', minWidth: '100%' }}>
        <svg width={width} height={height} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} aria-hidden>
          {graph.edges.map((e, idx) => {
            const a = pos.get(e.from);
            const b = pos.get(e.to);
            if (!a || !b) return null;
            if (e.type === 'parent') {
              const py = a.y + NODE_H;
              const ty = b.y;
              const midY = (py + ty) / 2;
              return <path key={idx} d={`M ${a.cx} ${py} V ${midY} H ${b.cx} V ${ty}`} fill="none" stroke={e.step ? '#C7B6F5' : '#CBD5E1'} strokeWidth={1.6} {...(e.step ? { strokeDasharray: '4 3' } : {})} />;
            }
            if (e.type === 'spouse') {
              return <line key={idx} x1={a.cx} y1={a.cy} x2={b.cx} y2={b.cy} stroke="#F4A8C0" strokeWidth={2.2} />;
            }
            return null;
          })}
        </svg>
        {graph.nodes.map((n) => {
          const p = pos.get(n.personId)!;
          return (
            <button
              key={n.personId}
              type="button"
              onClick={() => onOpen(n.personId)}
              title={`${n.name}${n.label ? ` · ${n.label}` : ''}`}
              style={{
                position: 'absolute', left: p.x, top: p.y, width: NODE_W, height: NODE_H,
                display: 'flex', alignItems: 'center', gap: 8, padding: '8px 10px', cursor: 'pointer', textAlign: 'left',
                background: '#fff', borderRadius: 12, border: n.isYou ? '2px solid #0A6CE0' : '1px solid #E4E7EC',
                boxShadow: n.isYou ? '0 4px 14px rgba(10,108,224,.18)' : '0 1px 3px rgba(16,24,40,.08)',
              }}
            >
              <span style={{ width: 38, height: 38, borderRadius: '50%', overflow: 'hidden', flexShrink: 0, background: 'linear-gradient(135deg,#EAF0FB,#EDE9FE)', display: 'grid', placeItems: 'center' }}>
                {n.photo ? <img src={n.photo} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontWeight: 700, color: '#5B5BD6', fontSize: 14 }}>{initials(n.name)}</span>}
              </span>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 700, fontSize: 12.5, color: '#101828', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{n.name}</span>
                <span style={{ display: 'block', fontSize: 10.5, color: n.isYou ? '#0A6CE0' : '#667085', textTransform: 'capitalize', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{n.label || '—'}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginTop: 8, fontSize: 11.5, color: '#667085' }}>
        <span><span style={{ display: 'inline-block', width: 18, borderTop: '2px solid #CBD5E1', verticalAlign: 'middle', marginRight: 4 }} /> parent–child</span>
        <span><span style={{ display: 'inline-block', width: 18, borderTop: '2px solid #F4A8C0', verticalAlign: 'middle', marginRight: 4 }} /> spouse</span>
        <span><span style={{ display: 'inline-block', width: 18, borderTop: '2px dashed #C7B6F5', verticalAlign: 'middle', marginRight: 4 }} /> step</span>
      </div>
    </div>
  );
}
