import { useEffect } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";

import { RoyaltyApp } from "@projects/royalty/royalty-app";
import { guestRoomHost } from "@/components/rooms/guest-rooms";

export const Route = createFileRoute("/royalty/")({
  component: RouteComponent,
});

function RouteComponent() {
  useEffect(() => {
    document.title = "Royalty";
  }, []);

  return (
    <div className="flex flex-col items-center">
      <RoyaltyApp />

      {guestRoomHost !== undefined && (
        <Link to="/royalty/m" className="text-muted-foreground pb-8 text-sm underline">
          Play with friends online
        </Link>
      )}
    </div>
  );
}
