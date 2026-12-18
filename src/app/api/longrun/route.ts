import { handle, readBody } from "@/lib/api";
import { longRun, requireGroup, requireScenario } from "@/lib/service";

export async function POST(request: Request) {
  return handle(async () => {
    const b = await readBody(request);
    return longRun(
      await requireGroup(b.groupId),
      requireScenario(b.scenarioId),
      b.optionKey,
      b.prediction,
      b.target,
      b.changePct,
    );
  });
}
