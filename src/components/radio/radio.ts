// The tuning layer of the home page. The slider region over the scale tunes by
// drag or keys; letting go near a station snaps onto it; the lamps follow the
// signal. On a hidden station the ON AIR lamp becomes the play button.
// Tuning never navigates: the station links in Dial.astro do that, and they
// work without any of this.
import { clampFreq, freqToRatio, keyStep, nearest, ratioToFreq, signal, snap, tunedTo, type DialStation } from "./tuning";
import { createPlayer, type PlayerState } from "./player";

/** How long key presses have to pause before the readout is announced. */
const SETTLE_MS = 250;

const HINTS = {
  static: "Drag the dial, or use the arrow keys. Some frequencies aren't on the label.",
  main: "↵ / tap the station to go",
  hidden: "Press the lit lamp to listen.",
};

const LISTEN_LABELS: Record<PlayerState, string> = {
  idle: "▶ Listen",
  error: "▶ Listen",
  connecting: "Tuning in…",
  playing: "On air ■",
};

const required = <T extends Element>(root: ParentNode, selector: string): T => {
  const element = root.querySelector<T>(selector);
  if (!element) throw new Error(`radio: missing ${selector}`);
  return element;
};

export function initRadio(): void {
  const found = document.querySelector<HTMLElement>("[data-dial]");
  if (!found) return;
  // Narrowing on `found` doesn't carry into the closures below, so bind a non-null name.
  const dial: HTMLElement = found;

  const stations: DialStation[] = JSON.parse(dial.dataset.stations ?? "[]");
  const mains = stations.filter((station) => station.kind === "main");
  const track = required<HTMLElement>(dial, "[data-track]");
  const scale = required<HTMLElement>(dial, "[data-scale]");
  const slider = required<HTMLElement>(dial, "[data-slider]");
  const tunedLamp = required<HTMLElement>(dial, '[data-lamp="tuned"]');
  const mutingLamp = required<HTMLElement>(dial, '[data-lamp="muting"]');
  const onAirOff = required<HTMLElement>(dial, "[data-onair-off]");
  const listenButton = required<HTMLButtonElement>(dial, "button[data-listen]");
  const listenLabel = required<HTMLElement>(dial, "[data-listen-label]");
  const readoutTag = required<HTMLElement>(dial, "[data-readout-tag]");
  const readoutText = required<HTMLElement>(dial, "[data-readout-text]");
  const hint = required<HTMLElement>(dial, "[data-readout-hint]");
  const siteLink = required<HTMLAnchorElement>(dial, "a[data-site]");
  const announcer = required<HTMLElement>(dial, "[data-announce]");
  const links = new Map([...dial.querySelectorAll<HTMLAnchorElement>("a[data-station]")].map((link) => [link.dataset.station ?? "", link]));
  const marks = new Map([...dial.querySelectorAll<HTMLElement>("[data-mark]")].map((mark) => [mark.dataset.mark ?? "", mark]));

  let freq = clampFreq(Number(dial.dataset.initial ?? 89.3));
  let tuned: DialStation | undefined;
  let rendered = false;
  let dragging = false;
  let settleTimer: number | undefined;

  slider.setAttribute("role", "slider");
  slider.setAttribute("aria-label", "Tuner");
  slider.setAttribute("aria-valuemin", "88");
  slider.setAttribute("aria-valuemax", "108");
  slider.tabIndex = 0;

  const player = createPlayer(showPlayer);

  function showListen(station: DialStation | undefined): void {
    const onHidden = station?.kind === "hidden";
    listenButton.hidden = !onHidden;
    onAirOff.hidden = onHidden;
  }

  function showPlayer(state: PlayerState): void {
    listenLabel.textContent = LISTEN_LABELS[state];
    listenLabel.classList.toggle("is-red", state === "playing");
    if (tuned?.kind !== "hidden") return;
    if (state !== "error") readoutText.textContent = foundText(tuned);
    else if (tuned.site) {
      readoutText.textContent = `off the air right now — listen at ${new URL(tuned.site).host} ↗`;
      announcer.textContent = readoutText.textContent;
    }
  }

  function foundText(station: DialStation): string {
    return `${station.freq.toFixed(1)} · you found something: ${station.label}, ${station.place} — ${station.nowPlaying}`;
  }

  listenButton.addEventListener("click", () => {
    if (player.state === "connecting" || player.state === "playing") player.stop();
    else if (tuned?.kind === "hidden") player.play(tuned);
  });

  function render(station: DialStation | undefined): void {
    siteLink.hidden = station?.kind !== "hidden";
    showListen(station);
    if (!station) {
      readoutTag.textContent = "Searching";
      readoutText.textContent = `${freq.toFixed(1)} · · · static · · ·`;
      hint.textContent = HINTS.static;
      return;
    }
    readoutTag.textContent = "Now tuned";
    if (station.kind === "main") {
      readoutText.textContent = `${station.freq.toFixed(1)} ${station.label} — ${station.nowPlaying}`;
      hint.textContent = HINTS.main;
      return;
    }
    readoutText.textContent = foundText(station);
    hint.textContent = HINTS.hidden;
    if (station.site) {
      siteLink.href = station.site;
      siteLink.textContent = `${new URL(station.site).host} ↗`;
    }
    // Arriving on a station after a failed one starts fresh, with ▶ showing.
    if (player.state === "error") player.stop();
    else showPlayer(player.state);
  }

  function tune(next: number, { announce }: { announce: boolean }): void {
    freq = clampFreq(next);
    const hit = nearest(stations, freq);
    const strength = hit ? signal(hit.distance) : 0;
    const station = tunedTo(stations, freq);

    dial.style.setProperty("--pos", String(freqToRatio(freq)));
    dial.style.setProperty("--static", String(1 - strength));
    tunedLamp.classList.toggle("is-lit", strength > 0.75);
    mutingLamp.classList.toggle("is-lit", strength === 0);
    for (const [id, link] of links) link.classList.toggle("is-tuned", id === station?.id);
    for (const [id, mark] of marks) mark.classList.toggle("is-tuned", id === station?.id);

    // Moving off a playing station turns it off, like a real radio.
    if (player.station && player.station.id !== station?.id) player.stop();

    const name = !station ? "static" : station.kind === "main" ? station.label : "a hidden station";
    slider.setAttribute("aria-valuenow", freq.toFixed(1));
    slider.setAttribute("aria-valuetext", `${freq.toFixed(1)}, ${name}`);

    // Static text follows every step; a station's text only changes when the station does.
    if (!rendered || !station || station.id !== tuned?.id) {
      tuned = station;
      render(station);
    }
    tuned = station;
    rendered = true;

    if (announce) announcer.textContent = `${readoutTag.textContent} ${readoutText.textContent}`;
  }

  function settleSoon(): void {
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => tune(freq, { announce: true }), SETTLE_MS);
  }

  const freqAt = (clientX: number): number => {
    const box = scale.getBoundingClientRect();
    return ratioToFreq((clientX - box.left) / box.width);
  };

  track.addEventListener("pointerdown", (event) => {
    if (event.button !== 0 || (event.target as Element).closest("a, button")) return;
    event.preventDefault();
    dragging = true;
    dial.classList.add("is-dragging");
    track.setPointerCapture(event.pointerId);
    slider.focus({ preventScroll: true });
    tune(freqAt(event.clientX), { announce: false });
  });

  track.addEventListener("pointermove", (event) => {
    if (dragging) tune(freqAt(event.clientX), { announce: false });
  });

  const release = (): void => {
    if (!dragging) return;
    dragging = false;
    dial.classList.remove("is-dragging");
    tune(snap(stations, freq), { announce: true });
  };
  track.addEventListener("pointerup", release);
  track.addEventListener("pointercancel", release);

  slider.addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      if (tuned?.kind === "main" && tuned.href) window.location.assign(tuned.href);
      return;
    }
    const next = keyStep(mains, freq, event.key);
    if (next === undefined) return;
    event.preventDefault();
    tune(next, { announce: false });
    settleSoon();
  });

  for (const [id, link] of links) {
    const station = stations.find((candidate) => candidate.id === id);
    if (!station) continue;
    link.addEventListener("pointerenter", () => {
      if (!dragging) tune(station.freq, { announce: false });
    });
    link.addEventListener("focus", () => tune(station.freq, { announce: false }));
  }

  tune(freq, { announce: false });
}
