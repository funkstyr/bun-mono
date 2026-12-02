import { useEffect, useState } from "react";
import { PartySocket } from "partysocket";

import { env } from "@projects/env/web";
import { decodeEvent } from "@projects/room-protocol/kinds";
import type { StateSnapshotPayload } from "@projects/room-protocol/royalty";
import type { RoomConnection } from "@projects/royalty/royalty-room";

type UseRoyaltySocket = {
  connection: RoomConnection;
  table: StateSnapshotPayload | null;
};

// Subscribes to a Royalty Room over the shared Room WebSocket. The server
// sends this viewer's Table (`royalty.state_snapshot`) on connect and after
// every change, so the latest one is the whole view; the other events are
// for later slices (animations, toasts) and are ignored here. State starts
// fresh per mount, so callers key the component by `slug`.
export function useRoyaltySocket(slug: string): UseRoyaltySocket {
  const [connection, setConnection] = useState<RoomConnection>("connecting");

  const [table, setTable] = useState<StateSnapshotPayload | null>(null);

  useEffect(() => {
    const url = new URL(env.VITE_SERVER_URL);

    const socket = new PartySocket({
      host: url.host,
      room: slug,
      basePath: `ws/room/${slug}`,
      protocol: url.protocol === "https:" ? "wss" : "ws",
    });

    const onOpen = (): void => setConnection("open");
    const onClose = (): void => setConnection("closed");

    const onMessage = (ev: MessageEvent): void => {
      const parsed = decodeEvent(String(ev.data));

      if (parsed.ok && parsed.value.kind === "royalty.state_snapshot") {
        setTable(parsed.value.payload);
      }
    };

    socket.addEventListener("open", onOpen);
    socket.addEventListener("close", onClose);
    socket.addEventListener("message", onMessage);

    return () => {
      socket.removeEventListener("open", onOpen);
      socket.removeEventListener("close", onClose);
      socket.removeEventListener("message", onMessage);
      socket.close();
    };
  }, [slug]);

  return { connection, table };
}
