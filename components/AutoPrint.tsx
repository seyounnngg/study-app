"use client";

import { useEffect } from "react";

// Opens the browser's print dialog once the page (and its fonts) are ready.
export default function AutoPrint() {
  useEffect(() => {
    let cancelled = false;
    document.fonts.ready.then(() => {
      if (!cancelled) setTimeout(() => window.print(), 300);
    });
    return () => {
      cancelled = true;
    };
  }, []);
  return null;
}
