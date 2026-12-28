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
          title="The site encountered an unexpected error"
          description="Try again, or return to Live TV and reload the page."
          variant="server-error"
          onRetry={reset}
          standalone
        />
      </body>
    </html>
  );
}
