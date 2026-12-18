// 외부 AI(LLM) 호출 (서버 전용).
// OpenAI 호환 Chat Completions API 형식을 사용한다. LLM_API_KEY가 없으면 호출하지 않고 null을 돌려주며,
// 이때 호출한 쪽은 규칙 기반 소크라테스식 발문 엔진으로 대체한다.

export function llmConfigured(): boolean {
  return Boolean(process.env.LLM_API_KEY);
}

export async function callLLMJson(system: string, user: string): Promise<Record<string, unknown> | null> {
  const key = process.env.LLM_API_KEY;
  if (!key) return null;
  const base = (process.env.LLM_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, "");
  const model = process.env.LLM_MODEL || "gpt-4o-mini";
  try {
    const res = await fetch(`${base}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: system },
          { role: "user", content: user },
        ],
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const content = data.choices?.[0]?.message?.content;
    if (!content) return null;
    const match = content.match(/\{[\s\S]*\}/);
    return match ? (JSON.parse(match[0]) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
