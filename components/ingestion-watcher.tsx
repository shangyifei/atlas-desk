"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * 有文档在处理中时，每 3 秒刷新一次服务端数据。
 * 全部就绪后自动停止。
 */
export function IngestionWatcher({ active }: { active: boolean }) {
  const router = useRouter();

  useEffect(() => {
    if (!active) {
      return;
    }

    const timer = setInterval(() => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    }, 3000);

    return () => clearInterval(timer);
  }, [active, router]);

  return null;
}
