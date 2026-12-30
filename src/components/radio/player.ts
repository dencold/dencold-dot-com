// One <audio> element shared by the hidden stations. Nothing is fetched until
// play(), and stop() unloads the stream, so a phone stops spending data as soon
// as the pointer moves off.
import type { DialStation } from "./tuning";

export type PlayerState = "idle" | "connecting" | "playing" | "error";

export interface Player {
  readonly state: PlayerState;
  readonly station: DialStation | undefined;
  play(station: DialStation): void;
  stop(): void;
}

/** A stream that hasn't started playing by now counts as off the air. */
const CONNECT_TIMEOUT_MS = 10_000;

export function createPlayer(onChange: (state: PlayerState) => void): Player {
  const audio = new Audio();
  audio.preload = "none";
  let state: PlayerState = "idle";
  let station: DialStation | undefined;
  let timer: number | undefined;

  const set = (next: PlayerState): void => {
    state = next;
    onChange(next);
  };

  // Clears `station` first, so events the unload itself fires are ignored.
  const unload = (): void => {
    window.clearTimeout(timer);
    station = undefined;
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    if ("mediaSession" in navigator) navigator.mediaSession.metadata = null;
  };

  const fail = (): void => {
    if (!station) return;
    unload();
    set("error");
  };

  audio.addEventListener("playing", () => {
    if (!station) return;
    window.clearTimeout(timer);
    set("playing");
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({ title: station.label, artist: station.place ?? "" });
    }
  });
  audio.addEventListener("error", fail);

  return {
    get state() {
      return state;
    },
    get station() {
      return station;
    },
    play(next) {
      unload();
      const stream = next.stream;
      if (!stream) return;
      const current = next;
      station = current;
      set("connecting");
      timer = window.setTimeout(fail, CONNECT_TIMEOUT_MS);
      audio.src = stream;
      // A stop() or a newer play() rejects this promise; only fail the stream it belongs to.
      audio.play().catch(() => {
        if (station === current) fail();
      });
    },
    stop() {
      if (state === "idle") return;
      unload();
      set("idle");
    },
  };
}
