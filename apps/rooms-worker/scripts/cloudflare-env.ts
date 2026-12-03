// The Cloudflare account and API token the analytics scripts call with.
// Token needs Account Analytics: Read (and R2: Read for Game archives).
type CloudflareEnv = { accountId: string; token: string };

export type CloudflareEnvResult = { ok: true; env: CloudflareEnv } | { ok: false; message: string };

export function cloudflareEnv(env: Record<string, string | undefined>): CloudflareEnvResult {
  const accountId = env["CLOUDFLARE_ACCOUNT_ID"] ?? "";
  const token = env["CLOUDFLARE_API_TOKEN"] ?? "";

  if (accountId === "" || token === "") {
    return {
      ok: false,
      message:
        "Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (Account Analytics: Read, R2: Read).",
    };
  }

  return { ok: true, env: { accountId, token } };
}
