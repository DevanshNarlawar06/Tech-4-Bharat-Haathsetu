"use client";

import { useEffect } from "react";

/* The Android app opens the bare domain. Its bridge is how we know it is the
   app: an artisan there wants her studio, not the marketing page. */
export function OpenInApp() {
  useEffect(() => {
    if ("HaatSetuNative" in window) window.location.replace("/studio");
  }, []);
  return null;
}
