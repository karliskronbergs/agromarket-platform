"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter, usePathname } from "@/i18n/navigation";

export function DashboardToast({ messages }: { messages: Record<string, string> }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const key = searchParams.get("toast");
  // Hidden once its time is up; any change of ?toast= (including it being
  // stripped and the same toast coming back) shows it again.
  const [hidden, setHidden] = useState(false);
  const [prevKey, setPrevKey] = useState(key);
  if (key !== prevKey) {
    setPrevKey(key);
    setHidden(false);
  }
  const visible = !!key && !hidden;

  useEffect(() => {
    if (!key) return;
    const hide = setTimeout(() => setHidden(true), 2400);
    const strip = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      next.delete("toast");
      const qs = next.toString();
      router.replace(pathname + (qs ? `?${qs}` : ""), { scroll: false });
    }, 2500);
    return () => {
      clearTimeout(hide);
      clearTimeout(strip);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!key || !visible) return null;
  const text = messages[key];
  if (!text) return null;

  return (
    <div className="fixed bottom-24 left-1/2 z-[3100] -translate-x-1/2 whitespace-nowrap rounded-xl bg-[rgba(29,35,41,0.86)] px-[18px] py-3 text-sm font-medium text-white shadow-[0_10px_24px_rgba(29,35,41,0.25)] backdrop-blur-[16px] backdrop-saturate-[1.8] sm:bottom-8">
      {text}
    </div>
  );
}
