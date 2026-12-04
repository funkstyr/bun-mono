// A signed-in browser for the account integration tests: one device's cookies,
// kept up to date from every response, behind a typed `/rpc` client.

import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";

import type { AppRouter } from "@projects/api/routers/index";

export type Device = {
  rpc: RouterClient<AppRouter>;
  cookies: Map<string, string>;
  // `Set-Cookie` headers on the latest response this device received.
  lastSetCookies: Array<string>;
};

export const password = "password123";

// Each sign-up, sign-in and password change hashes a password (~1 s apiece on CI), so these tests
// run past bun's 5 s default.
export const hashHeavyTimeoutMs = 20_000;

export function storeCookies(cookies: Map<string, string>, headers: Headers): void {
  for (const header of headers.getSetCookie()) {
    const [pair = ""] = header.split(";");
    const separator = pair.indexOf("=");
    const name = pair.slice(0, separator);
    const value = pair.slice(separator + 1);

    if (value === "" || /max-age=0/i.test(header)) {
      cookies.delete(name);
    } else {
      cookies.set(name, value);
    }
  }
}

export function cookieHeader(cookies: Map<string, string>): string {
  return [...cookies].map(([name, value]) => `${name}=${value}`).join("; ");
}

async function deviceFetch(device: Device, request: Request): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.set("Cookie", cookieHeader(device.cookies));

  const response = await fetch(new Request(request, { headers }));
  device.lastSetCookies = response.headers.getSetCookie();
  storeCookies(device.cookies, response.headers);

  return response;
}

async function authPost(
  baseUrl: string,
  device: Device,
  path: string,
  body: Record<string, string>,
): Promise<void> {
  const response = await deviceFetch(
    device,
    new Request(`${baseUrl}/api/auth/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );

  if (!response.ok) {
    throw new Error(`${path} failed: ${response.status} ${await response.text()}`);
  }
}

function newDevice(baseUrl: string): Device {
  const link = new RPCLink({
    url: `${baseUrl}/rpc`,
    fetch: (request) => deviceFetch(device, request),
  });

  const device: Device = {
    rpc: createORPCClient<RouterClient<AppRouter>>(link),
    cookies: new Map(),
    lastSetCookies: [],
  };

  return device;
}

export async function signUp(
  baseUrl: string,
  name: string,
): Promise<{ email: string; device: Device }> {
  const email = `${name}@test.local`;
  const device = newDevice(baseUrl);

  await authPost(baseUrl, device, "sign-up/email", { email, password, name });

  return { email, device };
}

export async function signIn(
  baseUrl: string,
  email: string,
  withPassword: string,
): Promise<Device> {
  const device = newDevice(baseUrl);

  await authPost(baseUrl, device, "sign-in/email", { email, password: withPassword });

  return device;
}
