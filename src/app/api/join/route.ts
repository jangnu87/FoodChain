import { handle, readBody } from "@/lib/api";
import { ApiError, groupState } from "@/lib/service";
import { normalizeClassCode, normalizeStudentName, store } from "@/lib/store";

export async function POST(request: Request) {
  return handle(async () => {
    const body = await readBody(request);
    const groupNo = Number(body.groupNo);
    if (!Number.isInteger(groupNo) || groupNo < 1 || groupNo > 99) throw new ApiError(400, "조 번호는 1~99 사이의 숫자로 입력해 주세요.");
    const name = normalizeStudentName(body.studentName);
    if (!name) throw new ApiError(400, "이름을 입력해 주세요.");
    const group = await store().joinGroup(normalizeClassCode(body.classCode), groupNo, name);
    return groupState(group);
  });
}
