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
        label="Page Unavailable"
        title="Something went wrong loading this page"
        description="Try again, or return to Live TV and continue browsing."
        variant="error"
        onRetry={reset}
      />
    </>
  );
}
