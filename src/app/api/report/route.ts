import { handle, readBody } from "@/lib/api";
import { requireGroup, requireScenario, submitReport } from "@/lib/service";

export async function POST(request: Request) {
  return handle(async () => {
    const b = await readBody(request);
    return submitReport(
      await requireGroup(b.groupId),
      requireScenario(b.scenarioId),
      b.reflection,
      b.studentName,
      b.discussion,
    );
  });
}
