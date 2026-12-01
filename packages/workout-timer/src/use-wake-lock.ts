import { useEffect } from "react";

function getApi(): WakeLock | null {
  if (typeof navigator === "undefined") {
    return null;
  }

  if (!("wakeLock" in navigator)) {
    return null;
  }

  return navigator.wakeLock;
}

export function useWakeLock(active: boolean): void {
  useEffect(() => {
    const api = active ? getApi() : null;

    if (!api) {
      return undefined;
    }

    let sentinel: WakeLockSentinel | null = null;
    let cancelled = false;

    const acquire = async () => {
      try {
        const s = await api.request("screen");

        if (cancelled) {
          void s.release().catch(() => {});

          return;
        }

        sentinel = s;
      } catch {
        // silently ignore — feature requires user activation, may reject
      }
    };

    void acquire();

    const onVisibility = () => {
      if (document.visibilityState === "visible" && !cancelled && sentinel?.released !== false) {
        void acquire();
      }
    };

    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);

      if (sentinel) {
        void sentinel.release().catch(() => {});
        sentinel = null;
      }
    };
  }, [active]);
}
