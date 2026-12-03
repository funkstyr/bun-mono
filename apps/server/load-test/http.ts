import { type } from "arktype";

import type { LoadKind } from "./options";

const createdRoom = type({ json: { slug: "string" } });

const signedUp = type({ user: { id: "string" } });

export type Player = { id: string; cookie: string };

// Signs up a fresh user. Better-auth checks the Origin against CORS_ORIGIN.
export async function signUp(base: string, origin: string, name: string): Promise<Player> {
  const res = await fetch(`${base}/api/auth/sign-up/email`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify({ email: `${name}@load.test`, password: "load-test-password", name }),
  });

  if (!res.ok) {
    throw new Error(`sign-up ${res.status}`);
  }

  const cookie = res.headers.get("set-cookie")?.split(";")[0];

  if (cookie === undefined) {
    throw new Error("sign-up set no cookie");
  }

  return { id: signedUp.assert(await res.json()).user.id, cookie };
}

// Calls the oRPC `room.create` procedure over its plain-JSON RPC wire format.
export async function createRoom(base: string, player: Player, kind: LoadKind): Promise<string> {
  const res = await fetch(`${base}/rpc/room/create`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Cookie: player.cookie },
    body: JSON.stringify({ json: { kind } }),
  });

  if (!res.ok) {
    throw new Error(`room.create ${res.status}`);
  }

  return createdRoom.assert(await res.json()).json.slug;
}
