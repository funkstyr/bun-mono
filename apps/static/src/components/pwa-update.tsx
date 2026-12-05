/// <reference types="vite-plugin-pwa/react" />
import { useEffect } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";

import { toast } from "@projects/core-ui/toast";

const OFFLINE_TOAST_ID = "pwa-offline-ready";
const UPDATE_TOAST_ID = "pwa-update-available";

// Set once "Ready to use offline." has shown, so a later service worker (an update) doesn't
// announce it again on this install.
const OFFLINE_SHOWN_KEY = "pwa:offline-ready-shown";

// How long the offline notice stays. ui-sdk pauses a toast's timer while the pointer rests on
// it or the window is inactive, so the notice is also dismissed outright once this has passed.
const OFFLINE_TOAST_MS = 4000;

function offlineNoticeShown(): boolean {
  try {
    return localStorage.getItem(OFFLINE_SHOWN_KEY) !== null;
  } catch {
    return false;
  }
}

function markOfflineNoticeShown(): void {
  try {
    localStorage.setItem(OFFLINE_SHOWN_KEY, "1");
  } catch {
    // Storage blocked (private mode): the notice may show again on a later install.
  }
}

export default function PwaUpdate() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    offlineReady: [offlineReady, setOfflineReady],
    updateServiceWorker,
  } = useRegisterSW();

  // Once per install, briefly, and (via the Toaster) at the top of a phone's screen.
  useEffect(() => {
    if (!offlineReady) {
      return undefined;
    }

    if (offlineNoticeShown()) {
      setOfflineReady(false);

      return undefined;
    }

    markOfflineNoticeShown();

    toast.success("Ready to use offline.", {
      id: OFFLINE_TOAST_ID,
      duration: OFFLINE_TOAST_MS,
      onDismiss: () => setOfflineReady(false),
    });

    const timer = setTimeout(() => toast.dismiss(OFFLINE_TOAST_ID), OFFLINE_TOAST_MS);

    return () => clearTimeout(timer);
  }, [offlineReady, setOfflineReady]);

  useEffect(() => {
    if (!needRefresh) {
      return;
    }

    toast("New version available.", {
      id: UPDATE_TOAST_ID,
      duration: Infinity,
      action: {
        label: "Reload",
        onAction: () => {
          void updateServiceWorker(true);
        },
      },
      onDismiss: () => setNeedRefresh(false),
    });
  }, [needRefresh, setNeedRefresh, updateServiceWorker]);

  return null;
}
