import { handle, readBody } from "@/lib/api";
import { check, requireGroup, requireScenario } from "@/lib/service";
import { checkTeacherPassword } from "@/lib/teacher";

/** 시연 발표용: 교사 비밀번호를 확인한 뒤 정답 관계도를 제출해 다음 단계(정체 공개)로 넘어간다. */
export async function POST(request: Request) {
  return handle(async () => {
    const b = await readBody(request);
    checkTeacherPassword(b.password);
    const s = requireScenario(b.scenarioId);
    const r = await check(await requireGroup(b.groupId), s, s.relations);
    return { ...r, relations: s.relations };
  });
}
