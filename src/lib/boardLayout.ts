// 학생 관계도 판의 배치 계산 (순수 함수)

/** layers[0] = 가장 아래 칸(생산자 쪽), layers[n-1] = 가장 위 칸 */
export type BoardLayout = string[][];

export const BOARD_W = 600;
export const BAND = 110;
const W = BOARD_W;

type Pt = { x: number; y: number };

/** 같은 칸의 생물은 가운데 세로축을 기준으로 대칭이 되도록 놓는다. */
export function layoutPositions(layers: BoardLayout): Record<string, Pt> {
  const n = layers.length;
  const pos: Record<string, Pt> = {};
  layers.forEach((ids, li) => {
    const y = (n - 1 - li) * BAND + BAND / 2;
    const gap = Math.min(130, (W - 40) / Math.max(1, ids.length));
    ids.forEach((id, i) => (pos[id] = { x: W / 2 + (i - (ids.length - 1) / 2) * gap, y }));
  });
  return pos;
}

/** id를 layer 칸의 x 위치에 끼워 넣은 새 배치를 돌려준다. layer가 null이면 판에서 뺀다. */
export function placeNode(layers: BoardLayout, id: string, layer: number | null, x: number): BoardLayout {
  const pos = layoutPositions(layers);
  const next = layers.map((ids) => ids.filter((o) => o !== id));
  if (layer === null) return next;
  const row = next[layer];
  const at = row.filter((o) => pos[o].x < x).length;
  next[layer] = [...row.slice(0, at), id, ...row.slice(at)];
  return next;
}
