import { handle } from "@/lib/api";
import { groupState, requireGroup } from "@/lib/service";

export async function GET(request: Request) {
  // request.url 접근은 동적 렌더링 신호이므로 handle()의 try/catch 밖에서 읽는다.
  const id = new URL(request.url).searchParams.get("groupId");
  return handle(async () => groupState(await requireGroup(id)));
}
