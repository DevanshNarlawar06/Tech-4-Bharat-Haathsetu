"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { SetuGuide } from "@/components/katha/setu-guide";
import { ToastHost } from "@/components/katha/ui";
import { useStage } from "@/components/katha/use-stage";

/* Every studio screen sits behind sign-in. Anyone not through onboarding is
   sent there, and comes back to the page they asked for. */
export default function StudioLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { stage } = useStage();

  useEffect(() => {
    if (stage === null || stage === "app") return;
    const { pathname, search } = window.location;
    const params = new URLSearchParams(search);
    params.set("next", pathname + search);
    router.replace(`/onboarding?${params}`);
  }, [stage, router]);

  if (stage !== "app") return <div className="kh-desk min-h-dvh" />;
  return (
    <ToastHost>
      <SetuGuide>{children}</SetuGuide>
    </ToastHost>
  );
}
