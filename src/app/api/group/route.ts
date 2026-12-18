import { handle } from "@/lib/api";
import { classRevealed, groupState, requireGroup } from "@/lib/service";

export async function GET(request: Request) {
  // request.url 접근은 동적 렌더링 신호이므로 handle()의 try/catch 밖에서 읽는다.
  const params = new URL(request.url).searchParams;
  const id = params.get("groupId");
  const lite = params.get("lite") === "1";
  return handle(async () => {
    const g = await requireGroup(id);
    // 학생 화면의 주기적 확인용: 교사 공개 여부만 가볍게 돌려준다.
    return lite ? { classRevealed: await classRevealed(g) } : groupState(g);
  });
}
