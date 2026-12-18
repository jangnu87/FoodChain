import { handle, readBody } from "@/lib/api";
import { requireGroup, requireScenario, saveRecoveryLog } from "@/lib/service";

export async function POST(request: Request) {
  return handle(async () => {
    const b = await readBody(request);
    return saveRecoveryLog(
      await requireGroup(b.groupId),
      requireScenario(b.scenarioId),
      b.hypothesis,
      b.expNo,
      b.verdict,
      b.studentName,
    );
  });
}
