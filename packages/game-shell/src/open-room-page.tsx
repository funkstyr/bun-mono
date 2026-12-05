import { useCallback, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { UsersIcon } from "lucide-react";

import { Button } from "@projects/core-ui/button";
import { toast } from "@projects/core-ui/toast";
import type { RoomVisibility } from "@projects/room-client/room-endpoint";
import { lobbyQueryKey } from "@projects/room-client/use-open-games";
import { useQuickMatch } from "@projects/room-client/use-quick-match";
import type { QuickMatchRoom } from "@projects/room-client/use-quick-match";

import { ROOM_ROUTE } from "./game-routes";
import { OpenGames } from "./lobby/open-games";
import { openRoomLabel } from "./lobby/open-room-label";
import { RoomOptions } from "./lobby/room-options";
import type { RoomBackend, RoomKind, RoomLobby } from "./room-backend";
import { RoomsUnavailable } from "./rooms-unavailable";
import { useDocumentTitle } from "./use-document-title";

type Copy = {
  title: string;
  label: string;
  heading: string;
  lobbyHeading: string;
  blurb: string;
  lobbyBlurb: string;
};

const COPY: Readonly<Record<RoomKind, Copy>> = {
  tictactoe: {
    title: "Tic-tac-toe online",
    label: "tic-tac-toe",
    heading: "Tic-tac-toe — play a friend",
    lobbyHeading: "Tic-tac-toe — play online",
    blurb:
      "Open a Room and you play X. Share its link: the first other player to move on O's turn plays O.",
    lobbyBlurb:
      "Open a Room and you play X. A private Room is reached only by its link, so share it with a friend. A public Room is listed in Open games until someone joins; Quick match joins the one that has waited longest, or opens one for you. The first other player to move on O's turn plays O.",
  },
  royalty: {
    title: "Royalty online",
    label: "Royalty",
    heading: "Royalty — Rooms",
    lobbyHeading: "Royalty — play with friends",
    blurb:
      "Open a Room, take a seat and share its link. Friends take the other Seats; bots play any that are empty. Deal when everyone's sitting.",
    lobbyBlurb:
      "Open a Room, take a seat and share its link. Friends take the other Seats; bots play any that are empty. A public Room stays in Open games while anyone can sit or queue; Quick match takes you to a table with a free Seat, or opens one.",
  },
};

type OpenRoomPageProps = { kind: RoomKind; backend: RoomBackend | undefined };

// Where a game's online play starts: open a Room (and share its link). With
// a Lobby, Quick match is the main action, opening a Room the second (its
// Visibility tucked into Room options), then the Open games to join.
export function OpenRoomPage({ kind, backend }: OpenRoomPageProps): React.ReactElement {
  useDocumentTitle(COPY[kind].title);

  if (backend === undefined) {
    return <RoomsUnavailable kind={kind} />;
  }

  if (backend.lobby === undefined) {
    return <OpenRoom kind={kind} backend={backend} />;
  }

  return <OpenRoomWithLobby kind={kind} backend={backend} lobby={backend.lobby} />;
}

function OpenRoom({ kind, backend }: { kind: RoomKind; backend: RoomBackend }): React.ReactElement {
  const { open, isPending } = useOpenRoom(kind, backend, useGoToRoom(kind));

  const handleOpen = useCallback(() => open("private"), [open]);

  return (
    <OpenRoomLayout heading={COPY[kind].heading} blurb={COPY[kind].blurb}>
      <Button disabled={isPending} onClick={handleOpen}>
        Open a Room
      </Button>
    </OpenRoomLayout>
  );
}

type OpenRoomWithLobbyProps = { kind: RoomKind; backend: RoomBackend; lobby: RoomLobby };

function OpenRoomWithLobby({ kind, backend, lobby }: OpenRoomWithLobbyProps): React.ReactElement {
  const goToRoom = useGoToRoom(kind);

  const { open, isPending } = useOpenRoom(kind, backend, goToRoom);

  const quickMatch = useQuickMatch(lobby.roomHost, kind, goToRoom);

  const [visibility, setVisibility] = useState<RoomVisibility>("private");

  const handleOpen = useCallback(() => open(visibility), [open, visibility]);

  return (
    <OpenRoomLayout heading={COPY[kind].lobbyHeading} blurb={COPY[kind].lobbyBlurb}>
      <div className="flex w-full max-w-xs flex-col gap-2">
        <Button className="w-full" disabled={quickMatch.isPending} onClick={quickMatch.start}>
          Quick match
        </Button>

        <Button variant="outline" className="w-full" disabled={isPending} onClick={handleOpen}>
          {openRoomLabel(visibility)}
        </Button>
      </div>

      <RoomOptions visibility={visibility} onVisibilityChange={setVisibility} />

      <OpenGames roomHost={lobby.roomHost} kind={kind} />
    </OpenRoomLayout>
  );
}

type OpenRoomLayoutProps = { heading: string; blurb: string; children: React.ReactNode };

const STEPS = ["Open a Room", "Share its link", "Play together"] as const;

function OpenRoomLayout({ heading, blurb, children }: OpenRoomLayoutProps): React.ReactElement {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-4 px-4 py-12 text-center sm:py-16">
      <span className="bg-primary/10 text-primary grid size-12 place-items-center rounded-full">
        <UsersIcon aria-hidden="true" className="size-6" />
      </span>

      <h1 className="text-2xl font-semibold tracking-tight">{heading}</h1>

      <p className="text-muted-foreground text-sm">{blurb}</p>

      <ol className="text-muted-foreground flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs">
        {STEPS.map((step, index) => (
          <li key={step} className="flex items-center gap-1.5">
            <span className="bg-muted text-foreground grid size-5 place-items-center rounded-full text-[0.65rem] font-semibold">
              {index + 1}
            </span>
            {step}
          </li>
        ))}
      </ol>

      {children}
    </div>
  );
}

function useGoToRoom(kind: RoomKind): (room: QuickMatchRoom) => void {
  const navigate = useNavigate();

  return useCallback(
    ({ slug, search }: QuickMatchRoom) => {
      void navigate({ to: ROOM_ROUTE[kind], params: { slug }, search });
    },
    [navigate, kind],
  );
}

type OpenRoom = { open: (visibility: RoomVisibility) => void; isPending: boolean };

// Opens a Room on the backend, then goes to it. A public Room's page founds
// it public (`?visibility=public`).
function useOpenRoom(
  kind: RoomKind,
  backend: RoomBackend,
  goToRoom: (room: QuickMatchRoom) => void,
): OpenRoom {
  const queryClient = useQueryClient();

  const { mutate, isPending } = useMutation({
    mutationFn: async (visibility: RoomVisibility) => ({
      slug: await backend.openRoom(kind),
      visibility,
    }),
    onSuccess: ({ slug, visibility }) => {
      // A public Room joins Open games once its page founds it.
      if (backend.lobby !== undefined) {
        void queryClient.invalidateQueries({ queryKey: lobbyQueryKey(backend.lobby.roomHost) });
      }

      goToRoom({ slug, search: visibility === "public" ? { visibility } : {} });
    },
    onError: (error) => {
      toast.error(error.message || `Failed to open a ${COPY[kind].label} Room`);
    },
  });

  const open = useCallback((visibility: RoomVisibility) => mutate(visibility), [mutate]);

  return { open, isPending };
}
