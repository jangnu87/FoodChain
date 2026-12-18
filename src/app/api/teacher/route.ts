import { handle, readBody } from "@/lib/api";
import { ApiError } from "@/lib/service";
import { checkTeacherPassword, overview, resetClass, setHintCap, setRevealed } from "@/lib/teacher";

export async function POST(request: Request) {
  return handle(async () => {
    const b = await readBody(request);
    checkTeacherPassword(b.password);
    switch (b.action) {
      case "overview":
        return overview(b.classCode);
      case "setHintCap":
        await setHintCap(b.classCode, b.hintCap);
        return overview(b.classCode);
      case "setRevealed":
        await setRevealed(b.classCode, b.revealed);
        return overview(b.classCode);
      case "resetClass":
        await resetClass(b.classCode);
        return overview(b.classCode);
      default:
        throw new ApiError(400, "알 수 없는 요청입니다.");
    }
  });
}
