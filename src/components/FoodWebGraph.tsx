"use client";

import { useMemo } from "react";
import type { Relation } from "./client";

export interface GraphNode {
  id: string;
  label: string;
  name?: string;
  emoji?: string;
  level?: number;
  highlight?: boolean;
}

const W = 600;
const H = 440;
const R = 26;

type Pt = { x: number; y: number };

function permutations<T>(xs: T[]): T[][] {
  if (xs.length <= 1) return [xs];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

function cross(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const o = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function endpoints(r: Relation): [string, string] {
  return r.type === "eats" ? [r.prey, r.predator] : [r.a, r.b];
}

/** 층별 배치에서 같은 층 안의 순서를 바꿔 가며 선 교차, 경쟁 쌍 분리, 노드를 관통하는 선이 가장 적은 배치를 고른다. */
function layeredLayout(nodes: GraphNode[], relations: Relation[]): Record<string, Pt> {
  const levels = [...new Set(nodes.map((n) => n.level!))].sort((a, b) => b - a);
  const rows = levels.map((lv) => nodes.filter((n) => n.level === lv).map((n) => n.id));
  const place = (order: string[][]) => {
    const pos: Record<string, Pt> = {};
    order.forEach((ids, row) => {
      const y = 50 + (row * (H - 100)) / Math.max(1, levels.length - 1);
      ids.forEach((id, i) => (pos[id] = { x: ((i + 1) * W) / (ids.length + 1), y }));
    });
    return pos;
  };
  const cost = (order: string[][]) => {
    const pos = place(order);
    const segs = relations.map(endpoints).filter(([a, b]) => pos[a] && pos[b]);
    let c = 0;
    for (let i = 0; i < segs.length; i++)
      for (let j = i + 1; j < segs.length; j++) {
        const [a, b] = segs[i];
        const [d, e] = segs[j];
        if (new Set([a, b, d, e]).size === 4 && cross(pos[a], pos[b], pos[d], pos[e])) c += 1;
      }
    for (const [a, b] of segs)
      for (const n of nodes)
        if (n.id !== a && n.id !== b) {
          const p = pos[n.id];
          if (distToSegment(p, pos[a], pos[b]) < R + 6) c += 10;
          else if (distToSegment({ x: p.x, y: p.y + R + 12 }, pos[a], pos[b]) < 14) c += 2;
        }
    return c;
  };
  const choices = rows.map((r) => permutations(r));
  const total = choices.reduce((n, c) => n * c.length, 1);
  if (total > 20000) return place(rows);
  let best = rows;
  let bestCost = Infinity;
  const pick = (i: number, acc: string[][]) => {
    if (i === choices.length) {
      const c = cost(acc);
      if (c < bestCost) [best, bestCost] = [acc, c];
      return;
    }
    for (const p of choices[i]) pick(i + 1, [...acc, p]);
  };
  pick(0, []);
  return place(best);
}

function layout(nodes: GraphNode[], relations: Relation[], layered: boolean): Record<string, Pt> {
  if (layered && nodes.every((n) => n.level)) return layeredLayout(nodes, relations);
  const pos: Record<string, Pt> = {};
  nodes.forEach((n, i) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / nodes.length;
    pos[n.id] = { x: W / 2 + Math.cos(a) * (W / 2 - 60), y: H / 2 + Math.sin(a) * (H / 2 - 45) };
  });
  return pos;
}

function trimmed(a: { x: number; y: number }, b: { x: number; y: number }, pad: number) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy) || 1;
  return {
    x1: a.x + (dx / len) * pad,
    y1: a.y + (dy / len) * pad,
    x2: b.x - (dx / len) * (pad + 4),
    y2: b.y - (dy / len) * (pad + 4),
  };
}

export default function FoodWebGraph({
  nodes,
  relations,
  layered = false,
  showNames = false,
  title,
}: {
  nodes: GraphNode[];
  relations: Relation[];
  layered?: boolean;
  showNames?: boolean;
  title?: string;
}) {
  const pos = useMemo(() => layout(nodes, relations, layered), [nodes, relations, layered]);
  return (
    <figure className="graph">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title ?? "먹이 관계도"}>
        <defs>
          <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--eats)" />
          </marker>
        </defs>
        {layered &&
          [...new Set(nodes.map((n) => n.level))].map((lv) => {
            const any = nodes.find((n) => n.level === lv)!;
            return (
              <text key={`lv${lv}`} x={8} y={pos[any.id].y + 4} className="graph-level">
                {lv}단계
              </text>
            );
          })}
        {relations.map((r, i) => {
          if (r.type === "eats") {
            const a = pos[r.prey];
            const b = pos[r.predator];
            if (!a || !b) return null;
            const t = trimmed(a, b, R);
            if (showNames && a.y > b.y) {
              // 아래에서 올라오는 화살표가 이름표를 가리지 않도록 이름표 아래에서 멈춘다.
              const dx = a.x - b.x;
              const dy = a.y - b.y;
              const len = Math.hypot(dx, dy);
              const depth = R + 24;
              if (depth * Math.abs(dx / dy) < 48 && (depth * len) / dy < len - R - 8) {
                t.x2 = b.x + (dx / dy) * depth;
                t.y2 = b.y + depth;
              }
            }
            return <line key={i} {...t} className="edge-eats" markerEnd="url(#arrow)" />;
          }
          const a = pos[r.a];
          const b = pos[r.b];
          if (!a || !b) return null;
          const t = trimmed(a, b, R);
          return <line key={i} {...t} className="edge-competes" />;
        })}
        {nodes.map((n) => {
          const p = pos[n.id];
          return (
            <g key={n.id} className={`node${n.highlight ? " node-focus" : ""}`} style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
              <circle r={R} />
              {showNames && n.emoji ? (
                <text className="node-emoji" y={2}>
                  {n.emoji}
                </text>
              ) : (
                <text className="node-label" y={6}>
                  {n.label}
                </text>
              )}
            </g>
          );
        })}
        {showNames &&
          nodes.map((n) => {
            const p = pos[n.id];
            return (
              <g key={`name-${n.id}`} className={`node${n.highlight ? " node-focus" : ""}`} style={{ transform: `translate(${p.x}px, ${p.y}px)` }}>
                <text className="node-name" y={R + 15}>
                  {n.label !== n.name ? `${n.label} · ` : ""}
                  {n.name}
                </text>
              </g>
            );
          })}
      </svg>
      <figcaption>
        <span className="legend-eats">→ 화살표: 먹이 → 포식자 (에너지가 이동하는 방향)</span>
        {relations.some((r) => r.type === "competes") && <span className="legend-competes">- - 점선: 경쟁 관계</span>}
      </figcaption>
    </figure>
  );
}
