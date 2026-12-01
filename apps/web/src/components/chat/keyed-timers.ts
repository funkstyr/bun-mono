type KeyedTimers = {
  // (Re)starts the timer for `key`; a pending timer for the same key is cancelled.
  restart: (key: string, delayMs: number, onExpire: () => void) => void;
  clearAll: () => void;
};

// One pending timeout per key. Owners call `clearAll` on teardown so no
// timer outlives the component that scheduled it.
export function createKeyedTimers(): KeyedTimers {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();

  return {
    restart(key, delayMs, onExpire) {
      const existing = timers.get(key);

      if (existing !== undefined) {
        clearTimeout(existing);
      }

      timers.set(
        key,
        setTimeout(() => {
          timers.delete(key);
          onExpire();
        }, delayMs),
      );
    },
    clearAll() {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }

      timers.clear();
    },
  };
}
