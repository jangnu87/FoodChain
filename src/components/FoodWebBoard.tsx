"use client";

import { useEffect, useRef, useState } from "react";
import type { Relation } from "./client";
import { BAND, BOARD_W as W, layoutPositions, placeNode, type BoardLayout } from "@/lib/boardLayout";

export type { BoardLayout };

export interface BoardNode {
  id: string;
  label: string;
  emoji?: string;
}

export type DrawMode = "off" | "eats" | "competes";

const R = 26;

type Pt = { x: number; y: number };

function trimmed(a: Pt, b: Pt, pad: number) {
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

interface Drag {
  id: string;
  start: Pt;
  at: Pt;
  moved: boolean;
  /** 지금 가리키고 있는 칸 (판 밖이면 null) */
  layer: number | null;
}

export default function FoodWebBoard({
  nodes,
  layers,
  setLayers,
  relations,
  mode,
  picked,
  onPick,
  disabled,
}: {
  nodes: BoardNode[];
  layers: BoardLayout;
  setLayers: (l: BoardLayout) => void;
  relations: Relation[];
  mode: DrawMode;
  picked: string | null;
  onPick: (id: string) => void;
  disabled?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const H = BAND * layers.length;
  const pos = layoutPositions(layers);
  const placed = new Set(layers.flat());
  const tray = nodes.filter((n) => !placed.has(n.id));
  const byId = Object.fromEntries(nodes.map((n) => [n.id, n]));

  /** 화면 좌표 → 판(SVG) 좌표. 판 밖이면 null */
  const toBoard = (p: Pt): Pt | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const r = svg.getBoundingClientRect();
    if (p.x < r.left || p.x > r.right || p.y < r.top || p.y > r.bottom) return null;
    return { x: ((p.x - r.left) / r.width) * W, y: ((p.y - r.top) / r.height) * H };
  };
  const layerAt = (b: Pt) => layers.length - 1 - Math.min(layers.length - 1, Math.max(0, Math.floor(b.y / BAND)));

  useEffect(() => {
    if (!drag) return;
    const move = (e: PointerEvent) => {
      const at = { x: e.clientX, y: e.clientY };
      const b = toBoard(at);
      setDrag((d) => d && { ...d, at, moved: d.moved || Math.hypot(at.x - d.start.x, at.y - d.start.y) > 5, layer: b ? layerAt(b) : null });
    };
    const up = (e: PointerEvent) => {
      setDrag(null);
      if (!drag.moved && Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) <= 5) return;
      const b = toBoard({ x: e.clientX, y: e.clientY });
      setLayers(placeNode(layers, drag.id, b ? layerAt(b) : null, b?.x ?? 0));
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  });

  const startDrag = (id: string) => (e: React.PointerEvent) => {
    if (disabled || mode !== "off") return;
    e.preventDefault();
    const p = { x: e.clientX, y: e.clientY };
    setDrag({ id, start: p, at: p, moved: false, layer: null });
  };

  const dragging = drag?.moved ? drag : null;
  const hoverLayer = dragging?.layer ?? null;

  return (
    <div className={`board mode-${mode}`}>
      <div className="board-tray" aria-label="아직 배치하지 않은 생물">
        {tray.length ? (
          tray.map((n) => (
            <button
              key={n.id}
              className={`tray-chip${dragging?.id === n.id ? " is-dragging" : ""}`}
              onPointerDown={startDrag(n.id)}
              onClick={() => mode !== "off" && onPick(n.id)}
            >
              {n.emoji && <span>{n.emoji}</span>}
              {n.label}
            </button>
          ))
        ) : (
          <span className="muted small">모든 생물을 배치했어요. 판 밖으로 끌어 놓으면 이곳으로 돌아옵니다.</span>
        )}
      </div>

      <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="board-svg" role="img" aria-label="먹이 관계도 판">
        <defs>
          <marker id="board-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
            <path d="M0,0 L10,5 L0,10 z" fill="var(--eats)" />
          </marker>
        </defs>
        {hoverLayer !== null && (
          <rect className="board-band" x={0} y={(layers.length - 1 - hoverLayer) * BAND} width={W} height={BAND} />
        )}
        {relations.map((r) => {
          const [a, b] = r.type === "eats" ? [pos[r.prey], pos[r.predator]] : [pos[r.a], pos[r.b]];
          if (!a || !b) return null;
          const k = r.type === "eats" ? `e${r.predator}>${r.prey}` : `c${r.a}~${r.b}`;
          return r.type === "eats" ? (
            <line key={k} {...trimmed(a, b, R)} className="edge-eats" markerEnd="url(#board-arrow)" />
          ) : (
            <line key={k} {...trimmed(a, b, R)} className="edge-competes" />
          );
        })}
        {layers.flat().map((id) => {
          const p = pos[id];
          const n = byId[id];
          if (!n) return null;
          return (
            <g
              key={id}
              className={`node board-node${picked === id ? " is-picked" : ""}${dragging?.id === id ? " is-dragging" : ""}`}
              style={{ transform: `translate(${p.x}px, ${p.y}px)` }}
              onPointerDown={startDrag(id)}
              onClick={() => mode !== "off" && onPick(id)}
            >
              <circle r={R} />
              {n.emoji ? (
                <>
                  <text className="node-emoji" y={-2}>
                    {n.emoji}
                  </text>
                  <text className="node-name" y={R + 15}>
                    {n.label}
                  </text>
                </>
              ) : (
                <text className="node-label" y={6}>
                  {n.label}
                </text>
              )}
            </g>
          );
        })}
        {placed.size === 0 && (
          <text x={W / 2} y={H / 2} textAnchor="middle" className="board-hint">
            위의 생물을 이 판 안으로 끌어다 놓으세요
          </text>
        )}
      </svg>

      {dragging && (
        <div className="drag-ghost" style={{ left: dragging.at.x, top: dragging.at.y }}>
          {byId[dragging.id]?.emoji} {byId[dragging.id]?.label}
        </div>
      )}
    </div>
  );
}
