export type Side = "X" | "O";

export type Cell = Side | null;

export type Board = readonly [Cell, Cell, Cell, Cell, Cell, Cell, Cell, Cell, Cell];

export type Difficulty = "easy" | "medium" | "hard";

export type WinningLine = readonly [number, number, number];

export type GameStatus =
  | { kind: "playing"; turn: Side }
  | { kind: "won"; winner: Side; line: WinningLine }
  | { kind: "draw" };

const LINES: ReadonlyArray<WinningLine> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function isBoard(cells: ReadonlyArray<Cell>): cells is Board {
  return cells.length === 9;
}

export function emptyBoard(): Board {
  return [null, null, null, null, null, null, null, null, null];
}

export function legalMoves(board: Board): Array<number> {
  const moves: Array<number> = [];

  for (let i = 0; i < 9; i++) {
    if (board[i] === null) {
      moves.push(i);
    }
  }

  return moves;
}

function expectDefined<T>(value: T | undefined, why: string): T {
  if (value === undefined) {
    throw new Error(why);
  }

  return value;
}

function opposite(side: Side): Side {
  return side === "X" ? "O" : "X";
}

function findImmediateWin(board: Board, side: Side): number | null {
  for (const move of legalMoves(board)) {
    const next = applyMove(board, move, side);
    const s = status(next);

    if (s.kind === "won" && s.winner === side) {
      return move;
    }
  }

  return null;
}

function findWinner(board: Board): { winner: Side; line: WinningLine } | null {
  for (const line of LINES) {
    const [a, b, c] = line;
    const cell = board[a];

    if (cell && cell === board[b] && cell === board[c]) {
      return { winner: cell, line };
    }
  }

  return null;
}

export function status(board: Board): GameStatus {
  const won = findWinner(board);

  if (won) {
    return { kind: "won", winner: won.winner, line: won.line };
  }

  const xCount = board.filter((c) => c === "X").length;
  const oCount = board.filter((c) => c === "O").length;

  if (xCount + oCount === 9) {
    return { kind: "draw" };
  }

  return { kind: "playing", turn: xCount === oCount ? "X" : "O" };
}

export function applyMove(board: Board, index: number, side: Side): Board {
  if (index < 0 || index > 8) {
    return board;
  }

  if (board[index] !== null) {
    return board;
  }

  if (status(board).kind !== "playing") {
    return board;
  }

  const next = board.map((cell, i) => (i === index ? side : cell));

  return isBoard(next) ? next : board;
}

function pickEasy(board: Board): number {
  const moves = legalMoves(board);

  return expectDefined(
    moves[Math.floor(Math.random() * moves.length)],
    "pickEasy called on a board with no legal moves",
  );
}

function pickMedium(board: Board, aiSide: Side): number {
  const win = findImmediateWin(board, aiSide);

  if (win !== null) {
    return win;
  }

  const block = findImmediateWin(board, opposite(aiSide));

  if (block !== null) {
    return block;
  }

  return pickEasy(board);
}

// Exact game value with `toMove` to play: 1 if X wins with best play, -1 if
// O does, 0 for a draw. Tic-tac-toe has only a few thousand reachable
// positions, so every value is cached for the session: after the first
// search from a position Hard answers instantly (a full search per move
// timed out tests on loaded CI runners).
const valuesForX = new Map<string, number>();

function valueForX(board: Board, toMove: Side): number {
  const s = status(board);

  if (s.kind === "won") {
    return s.winner === "X" ? 1 : -1;
  }

  if (s.kind === "draw") {
    return 0;
  }

  const key = `${board.map((cell) => cell ?? "-").join("")}${toMove}`;
  const cached = valuesForX.get(key);

  if (cached !== undefined) {
    return cached;
  }

  const replies = legalMoves(board).map((move) =>
    valueForX(applyMove(board, move, toMove), opposite(toMove)),
  );

  const value = toMove === "X" ? Math.max(...replies) : Math.min(...replies);

  valuesForX.set(key, value);

  return value;
}

// The first legal move with the best exact value for `aiSide`.
function bestMove(board: Board, aiSide: Side): number {
  const sign = aiSide === "X" ? 1 : -1;
  const moves = legalMoves(board);
  let best = expectDefined(moves[0], "bestMove reached a board with no legal moves");
  let bestScore = -Infinity;

  for (const move of moves) {
    const score = sign * valueForX(applyMove(board, move, aiSide), opposite(aiSide));

    if (score > bestScore) {
      bestScore = score;
      best = move;
    }
  }

  return best;
}

const HARD_SLIP_PROBABILITY = 0.2;

function pickHard(board: Board, aiSide: Side): number {
  if (Math.random() < HARD_SLIP_PROBABILITY) {
    return pickEasy(board);
  }

  return bestMove(board, aiSide);
}

export function nextAiMove(board: Board, aiSide: Side, difficulty: Difficulty): number {
  if (difficulty === "easy") {
    return pickEasy(board);
  }

  if (difficulty === "medium") {
    return pickMedium(board, aiSide);
  }

  return pickHard(board, aiSide);
}
