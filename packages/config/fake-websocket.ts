// A stand-in for the browser's WebSocket in jsdom tests. Install it with
// `vi.stubGlobal("WebSocket", FakeWebSocket)`; the code under test opens it
// as usual (PartySocket included), and the test plays the server's side on
// `latestSocket()`: `accept()`, `deliver(frame)`, `drop()`, and `sent`.
const opened: Array<FakeWebSocket> = [];

export class FakeWebSocket extends EventTarget {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;

  readonly url: string;
  readonly protocol = "";
  readonly extensions = "";
  readonly bufferedAmount = 0;

  binaryType: BinaryType = "blob";
  readyState: number = FakeWebSocket.CONNECTING;

  // Every frame the client sent, in order.
  readonly sent: Array<string> = [];

  constructor(url: string | URL) {
    super();

    this.url = String(url);
    opened.push(this);
  }

  send(data: string): void {
    this.sent.push(data);
  }

  close(code = 1000, reason = ""): void {
    if (this.readyState === FakeWebSocket.CLOSED) {
      return;
    }

    this.readyState = FakeWebSocket.CLOSED;
    this.dispatchEvent(new CloseEvent("close", { code, reason, wasClean: true }));
  }

  // The server accepts the handshake.
  accept(): void {
    this.readyState = FakeWebSocket.OPEN;
    this.dispatchEvent(new Event("open"));
  }

  // The server sends one text frame.
  deliver(frame: string): void {
    this.dispatchEvent(new MessageEvent("message", { data: frame }));
  }

  // The connection is lost without a close handshake.
  drop(): void {
    this.readyState = FakeWebSocket.CLOSED;
    this.dispatchEvent(new CloseEvent("close", { code: 1006, wasClean: false }));
  }
}

// The socket the code under test opened most recently.
export function latestSocket(): FakeWebSocket {
  const socket = opened.at(-1);

  if (socket === undefined) {
    throw new Error("no WebSocket was opened");
  }

  return socket;
}

export function openedSockets(): number {
  return opened.length;
}

export function forgetSockets(): void {
  opened.length = 0;
}
