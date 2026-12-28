/**
 * Resolve public metadata URLs without requiring a deployment-specific default.
 * A configured URL wins; otherwise use the request Host and proxy protocol.
 */
export function resolveSiteOrigin(
  configuredUrl: string | undefined,
  host: string | null,
  forwardedProtocol: string | null
): string | null {
  if (configuredUrl?.trim()) {
    try {
      const url = new URL(configuredUrl.trim());
      if (
        (url.protocol === "http:" || url.protocol === "https:") &&
        !url.username &&
        !url.password &&
        url.pathname === "/" &&
        !url.search &&
        !url.hash
      ) {
        return url.origin;
      }
    } catch {
      // A malformed optional override falls back to the request host.
    }
  }

  // Host must be an authority, never a full URL, path, credentials or list.
  if (!host || /[\s/@\\?#,]/.test(host)) return null;

  const local = /^(?:localhost|[\w-]+\.localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d+)?$/i.test(
    host
  );
  const protocol =
    forwardedProtocol === "http" || forwardedProtocol === "https"
      ? forwardedProtocol
      : local
        ? "http"
        : "https";

  try {
    const url = new URL(`${protocol}://${host}`);
    return url.host && !url.username && !url.password ? url.origin : null;
  } catch {
    return null;
  }
}
