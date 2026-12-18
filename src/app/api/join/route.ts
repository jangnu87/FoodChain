import { handle, readBody } from "@/lib/api";
import { ApiError, groupState } from "@/lib/service";
import { normalizeStudentName, parseStudentId, store } from "@/lib/store";

export async function POST(request: Request) {
  return handle(async () => {
    const body = await readBody(request);
    const groupNo = Number(body.groupNo);
    if (!Number.isInteger(groupNo) || groupNo < 1 || groupNo > 99)
      throw new ApiError(400, "조 번호는 1~99 사이의 숫자로 입력해 주세요.");
    const student = parseStudentId(body.studentId);
    if (!student)
      throw new ApiError(
        400,
        "학번을 다섯 자리 숫자로 입력해 주세요. (예: 1학년 3반 13번 → 10313)",
      );
    const name = normalizeStudentName(body.studentName).slice(0, 20);
    if (!name) throw new ApiError(400, "이름을 입력해 주세요.");
    const group = await store().joinGroup(
      student.classCode,
      groupNo,
      `${student.id} ${name}`,
    );
    return groupState(group);
  });
}
