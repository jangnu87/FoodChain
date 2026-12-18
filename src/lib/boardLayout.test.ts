import { test } from "node:test";
import assert from "node:assert/strict";
import { BOARD_W, layoutPositions, placeNode, type BoardLayout } from "./boardLayout";

test("같은 칸의 생물은 가운데 세로축 기준으로 대칭이다", () => {
  for (const row of [["A"], ["A", "B"], ["A", "B", "C"], ["A", "B", "C", "D"]]) {
    const pos = layoutPositions([row, [], []]);
    const xs = row.map((id) => pos[id].x);
    xs.forEach((x, i) => assert.ok(Math.abs(x + xs[xs.length - 1 - i] - BOARD_W) < 1e-9));
  }
});

test("가장 아래 칸이 판의 아래쪽에 그려진다", () => {
  const pos = layoutPositions([["P"], [], ["T"]]);
  assert.ok(pos.P.y > pos.T.y);
});

test("놓은 x 위치에 맞춰 칸 안에 끼워 넣는다", () => {
  const l: BoardLayout = [["A", "B"], [], []];
  assert.deepEqual(placeNode(l, "C", 0, 0)[0], ["C", "A", "B"]);
  assert.deepEqual(placeNode(l, "C", 0, BOARD_W / 2)[0], ["A", "C", "B"]);
  assert.deepEqual(placeNode(l, "C", 0, BOARD_W)[0], ["A", "B", "C"]);
});

test("배치된 생물을 다른 칸으로 옮기거나 판 밖으로 뺄 수 있다", () => {
  const l: BoardLayout = [["A", "B"], ["C"], []];
  assert.deepEqual(placeNode(l, "A", 2, 300), [["B"], ["C"], ["A"]]);
  assert.deepEqual(placeNode(l, "C", null, 0), [["A", "B"], [], []]);
});
