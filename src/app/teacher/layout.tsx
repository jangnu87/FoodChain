import type { Metadata } from "next";

export const metadata: Metadata = { title: "교사용 대시보드 · 미지의 먹이 그물을 찾아라" };

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  return children;
}
