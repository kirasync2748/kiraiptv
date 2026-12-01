"use client";

import "./styles/globals.scss";
import { StatusPage } from "@/components/StatusPage";

interface GlobalErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

export default function GlobalError({ reset }: GlobalErrorProps) {
  return (
    <html lang="en">
      <body suppressHydrationWarning>
        <StatusPage
          code="500"
          label="Server Error"
          title="Broadcast server encountered an unexpected error"
          description="Our server-side broadcast index hit an unexpected interruption. Retry now or reload the Live TV guide."
          variant="server-error"
          onRetry={reset}
          standalone
        />
      </body>
    </html>
  );
}
