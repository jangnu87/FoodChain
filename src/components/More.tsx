import type { ReactNode } from "react";

/** 부가 설명을 접어 두는 작은 토글. 내용은 지우지 않고 필요할 때만 펼쳐 본다. */
export default function More({ label = "설명 보기", children, className = "" }: { label?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <details className={`more ${className}`.trim()}>
      <summary>💡 {label}</summary>
      <div className="more-body">{children}</div>
    </details>
  );
}
