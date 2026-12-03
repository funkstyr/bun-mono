import { useEffect, useState } from "react";

import type { Seat } from "../engine";
import type { PassEvent } from "../use-game-helpers";

const PASS_INDICATOR_MS = 900;

export function usePassIndicator(event: PassEvent | null): Seat | null {
  const [expired, setExpired] = useState<PassEvent | null>(null);

  useEffect(() => {
    const id = setTimeout(() => setExpired(event), PASS_INDICATOR_MS);

    return () => clearTimeout(id);
  }, [event]);

  return event === null || event === expired ? null : event.seat;
}
