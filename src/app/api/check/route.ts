import { handle, readBody } from "@/lib/api";
import { check, requireGroup, requireScenario } from "@/lib/service";

export async function POST(request: Request) {
  return handle(async () => {
    const b = await readBody(request);
    return check(await requireGroup(b.groupId), requireScenario(b.scenarioId), b.relations);
  });
}
