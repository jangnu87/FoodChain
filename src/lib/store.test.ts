import { test } from "node:test";
import assert from "node:assert/strict";
import { parseStudentId } from "./store";

test("학번 앞 세 자리(학년·반)로 학급 코드를 만든다", () => {
  assert.deepEqual(parseStudentId("10313"), { id: "10313", classCode: "1-3" });
  assert.deepEqual(parseStudentId(" 21105 "), { id: "21105", classCode: "2-11" });
});

test("다섯 자리 학번 형식이 아니면 거부한다", () => {
  for (const bad of ["1313", "103130", "00313", "10013", "10300", "abcde", "", undefined]) {
    assert.equal(parseStudentId(bad), null, String(bad));
  }
});
