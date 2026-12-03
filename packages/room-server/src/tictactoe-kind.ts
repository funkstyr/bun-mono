import type { RoomKindModule } from "@projects/room-protocol/room-kind";

import { tictactoeReducer } from "./tictactoe-reducer";
import type { TicTacToeState } from "./tictactoe-reducer";

// Tic-tac-toe: two Members, no bots, no Seats to free.
export const tictactoeRoomKind: RoomKindModule<TicTacToeState> = {
  kind: "tictactoe",
  reducer: tictactoeReducer,
  // O is seated by the first other player to move on O's turn.
  hasOpenSeat: (state) => state.players.O === null,
};
