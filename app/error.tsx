"use client";

import { useEffect } from "react";
import { Header } from "@/components/Header";
import { StatusPage } from "@/components/StatusPage";

interface ErrorBoundaryProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function RouteError({ error, reset }: ErrorBoundaryProps) {
  useEffect(() => {
    console.error("KiraIPTV route error:", error);
  }, [error]);

  return (
    <>
      <Header />
      <StatusPage
        code="500"
        label="Playback Interrupted"
        title="Something went wrong loading this view"
        description="A temporary rendering or stream catalog error interrupted playback. Retry below or return to the main live broadcast guide."
        variant="error"
        onRetry={reset}
      />
    </>
  );
}
