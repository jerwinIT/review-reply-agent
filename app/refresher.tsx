"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Picks up new reviews while the page is open. Text being edited is not affected. */
export function Refresher() {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 15_000);
    return () => clearInterval(timer);
  }, [router]);
  return null;
}
