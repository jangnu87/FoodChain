import { handle, readBody } from "@/lib/api";
import { requireGroup, requireScenario, saveMemo } from "@/lib/service";

export async function POST(request: Request) {
  return handle(async () => {
    const b = await readBody(request);
    return saveMemo(await requireGroup(b.groupId), requireScenario(b.scenarioId), b.content, b.linkedExperiments);
  });
}
