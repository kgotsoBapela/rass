"use client";

import { useEffect, useState } from "react";
import { removePushSubscription, savePushSubscription, sendTestPush } from "@/app/push-actions";

const KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

type State = "loading" | "unsupported" | "ios-install" | "blocked" | "off" | "on";

function keyBytes(base64: string) {
  const b = (base64 + "=".repeat((4 - (base64.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(b), (c) => c.charCodeAt(0));
}

async function registration() {
  return navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
}

/**
 * Turn race reminders on or off for this phone. `compact` (home page) shows
 * only the invitation to turn them on, and nothing once they're on.
 */
export function PushToggle({ compact = false }: { compact?: boolean }) {
  const [state, setState] = useState<State>("loading");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const supported = KEY && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
      if (!supported) {
        const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent);
        const installed = window.matchMedia("(display-mode: standalone)").matches;
        if (!cancelled) setState(KEY && iOS && !installed ? "ios-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        if (!cancelled) setState("blocked");
        return;
      }
      const reg = await registration();
      const sub = await reg.pushManager.getSubscription();
      if (!cancelled) setState(sub ? "on" : "off");
    })().catch(() => !cancelled && setState("unsupported"));
    return () => {
      cancelled = true;
    };
  }, []);

  async function turnOn() {
    setBusy(true);
    setNote("");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "blocked" : "off");
        return;
      }
      const reg = await registration();
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(KEY) }));
      const result = await savePushSubscription(JSON.parse(JSON.stringify(sub)));
      if (result.error) {
        await sub.unsubscribe();
        setNote(result.error);
        return;
      }
      setState("on");
      setNote(compact ? "Reminders are on." : "");
    } catch {
      setNote("Reminders couldn't be turned on on this phone.");
    } finally {
      setBusy(false);
    }
  }

  async function turnOff() {
    setBusy(true);
    setNote("");
    try {
      const sub = await (await registration()).pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } finally {
      setBusy(false);
    }
  }

  async function test() {
    setBusy(true);
    const result = await sendTestPush().catch(() => ({ error: "Couldn't reach the server.", ok: undefined }));
    setNote(result.error ?? result.ok ?? "");
    setBusy(false);
  }

  if (state === "loading" || state === "unsupported") return null;
  if (compact && state === "on") return note ? <p className="text-sm text-peloton-800">{note}</p> : null;
  if (compact && state === "blocked") return null;

  const button =
    "inline-flex min-h-11 items-center justify-center rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-peloton-600 disabled:opacity-60";

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-peloton-200 bg-paper p-4 text-sm">
      <div className="min-w-0 flex-1 basis-60">
        <p className="font-semibold">Race reminders</p>
        <p className="mt-0.5 text-slate-600">
          {state === "on" && "On for this phone. You'll get a reminder a week before entries close for each race you're riding."}
          {state === "off" && "Get a pop-up on this phone a week before entries close for each race you're riding."}
          {state === "blocked" && "Notifications are blocked for RASS-DC. Allow them in your phone's settings, then come back here."}
          {state === "ios-install" &&
            "On iPhone, reminders work once RASS-DC is on your Home Screen: tap Share, then “Add to Home Screen”, and open it from there."}
        </p>
        {note && (
          <p role="status" className="mt-1 font-medium text-peloton-800">
            {note}
          </p>
        )}
      </div>
      {state === "off" && (
        <button type="button" onClick={turnOn} disabled={busy} className={`${button} bg-ink text-paper hover:bg-peloton-800`}>
          {busy ? "Turning on…" : "Turn on reminders"}
        </button>
      )}
      {state === "on" && (
        <div className="flex gap-2">
          <button type="button" onClick={test} disabled={busy} className={`${button} border border-peloton-200 bg-paper hover:bg-peloton-50`}>
            Send a test
          </button>
          <button type="button" onClick={turnOff} disabled={busy} className={`${button} text-peloton-800 hover:bg-peloton-50`}>
            Turn off
          </button>
        </div>
      )}
    </div>
  );
}
