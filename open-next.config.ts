import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Default configuration: the channel catalog is static per deployment, so no
// incremental cache or queue bindings are needed.
export default defineCloudflareConfig({});
