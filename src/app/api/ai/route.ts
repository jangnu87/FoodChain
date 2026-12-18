import { handle, readBody } from "@/lib/api";
import { aiTutor, requireGroup, requireScenario } from "@/lib/service";

export async function POST(request: Request) {
  return handle(async () => {
    const b = await readBody(request);
    return aiTutor(await requireGroup(b.groupId), requireScenario(b.scenarioId), b.kind, b.memo, b.message, b.wantMore);
  });
}
