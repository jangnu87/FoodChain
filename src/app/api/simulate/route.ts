import { handle, readBody } from "@/lib/api";
import { requireGroup, requireScenario, simulate } from "@/lib/service";

export async function POST(request: Request) {
  return handle(async () => {
    const b = await readBody(request);
    return simulate(await requireGroup(b.groupId), requireScenario(b.scenarioId), b.target, b.changePct);
  });
}
