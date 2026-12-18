import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "미지의 먹이 그물을 찾아라",
  description: "명제와 증거로 먹이 관계를 추론하는 수학·과학 융합 탐구 시뮬레이터",
};

export const viewport: Viewport = {
  themeColor: "#235e4f",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  );
}
