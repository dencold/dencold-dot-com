// The tuning layer of the home page. The slider region over the scale tunes by
// drag or keys; letting go near a station snaps onto it; the lamps follow the
// signal. A mouse over the dial, or hovering or focusing a station preset, only
// previews: the pointer follows, wearing a frequency tag, and returns on leave. On a hidden station the ON AIR lamp becomes the play button.
// Tuning never navigates: the preset links in Dial.astro do that, and they
// work without any of this. The one exception is a mouse click (not a drag) on
// the dial where it is over a main station, which opens it like its preset. Each preset key and its marker on the scale light together.
import { clampFreq, freqToRatio, keyStep, nearest, ratioToFreq, signal, snap, tunedTo, type DialStation } from "./tuning";
import { createPlayer, type PlayerState } from "./player";

/** How long key presses have to pause before the readout is announced. */
const SETTLE_MS = 250;
/** How long the pointer's frequency tag stays up after the pointer stops. */
const TAG_MS = 800;
/** How far a press may wander before it counts as a drag rather than a click. */
const CLICK_SLOP_PX = 4;

const HINTS = {
  static: "Drag the dial, or use the arrow keys. Some frequencies aren't on the label.",
  main: (preset: number) => `↵ / press preset ${preset} to go`,
  mainHover: (label: string) => `Click to go to ${label}`,
  hidden: "Press the lit lamp to listen.",
  hiddenPreview: "Click the dial here to tune in.",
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
  const tag = required<HTMLElement>(dial, "[data-tag]");
  const links = new Map([...dial.querySelectorAll<HTMLAnchorElement>("a[data-station]")].map((link) => [link.dataset.station ?? "", link]));
  const marks = new Map([...dial.querySelectorAll<HTMLElement>("[data-mark]")].map((mark) => [mark.dataset.mark ?? "", mark]));
  const presetMarks = new Map(
    [...dial.querySelectorAll<HTMLElement>("[data-preset-mark]")].map((mark) => [mark.dataset.presetMark ?? "", mark]),
  );

  /** Lights a preset key and its marker on the scale together; no id clears them all. */
  function markPreset(className: "is-tuned" | "is-previewed", id: string | undefined): void {
    for (const [presetId, link] of links) link.classList.toggle(className, presetId === id);
    for (const [presetId, mark] of presetMarks) mark.classList.toggle(className, presetId === id);
  }

  // `resting` is where the tuner is set (drag, keys). A mouse over the dial, or
  // hovering or focusing a station preset, only previews: the pointer and readout
  // visit `previewing`, everything else (lamps, player, Listen lamp) keeps
  // following `resting`.
  let resting = clampFreq(Number(dial.dataset.initial ?? 89.3));
  let tuned: DialStation | undefined;
  let previewing: number | undefined;
  let rendered = false;
  let dragging = false;
  let settleTimer: number | undefined;
  let tagTimer: number | undefined;
  // Set while the mouse, not a preset key, is driving the preview.
  let following = false;
  // A mouse press on a main station that becomes a click unless it turns into a drag.
  let pressed: { station: DialStation; x: number } | undefined;
  // True while the slider holds focus that a press on the dial gave it, until a key is used.
  let pointerFocus = false;

  slider.setAttribute("role", "slider");
  slider.setAttribute("aria-label", "Tuner");
  slider.setAttribute("aria-valuemin", "88");
  slider.setAttribute("aria-valuemax", "108");
  slider.tabIndex = 0;

  const player = createPlayer(onPlayerChange);

  function showListen(station: DialStation | undefined): void {
    const onHidden = station?.kind === "hidden";
    listenButton.hidden = !onHidden;
    onAirOff.hidden = onHidden;
    // A hidden button can't keep focus; without this it would fall back to <body>.
    if (!onHidden && document.activeElement === listenButton) slider.focus({ preventScroll: true });
  }

  function listenAction(state: PlayerState, name: string): string {
    if (state === "connecting") return `Tuning in to ${name}, press to cancel`;
    if (state === "playing") return `Stop ${name}`;
    return `Listen to ${name}`;
  }

  function showListenState(state: PlayerState): void {
    listenLabel.textContent = LISTEN_LABELS[state];
    listenLabel.classList.toggle("is-red", state === "playing");
    if (tuned?.kind === "hidden") listenButton.setAttribute("aria-label", listenAction(state, tuned.label));
  }

  function onPlayerChange(state: PlayerState): void {
    showListenState(state);
    if (tuned?.kind !== "hidden") return;
    if (state === "connecting") announcer.textContent = `Tuning in to ${tuned.label}…`;
    else if (state === "playing") announcer.textContent = `Now playing ${tuned.label}`;
    else if (state === "error" && tuned.site) announcer.textContent = describe(tuned).text;
    // A preview owns the readout until it ends; endPreview restores the current state.
    if (!previewing) showReadout(tuned);
  }

  function foundText(station: DialStation): string {
    return `${station.freq.toFixed(1)} · you found something: ${station.label}, ${station.place} — ${station.nowPlaying}`;
  }

  function describe(station: DialStation | undefined, at = resting): { tag: string; text: string; hint: string } {
    if (!station) return { tag: "Searching", text: `${at.toFixed(1)} · · · static · · ·`, hint: HINTS.static };
    if (station.kind === "main") {
      const preset = mains.findIndex((candidate) => candidate.id === station.id) + 1;
      const hint = following ? HINTS.mainHover(station.label) : HINTS.main(preset);
      return { tag: "Now tuned", text: `${station.freq.toFixed(1)} ${station.label} — ${station.nowPlaying}`, hint };
    }
    // A hidden station the mouse is only passing over isn't tuned, so its lamp isn't lit yet.
    if (station.id !== tuned?.id) return { tag: "Now tuned", text: foundText(station), hint: HINTS.hiddenPreview };
    const text =
      player.state === "error" && station.site ? `off the air right now — listen at ${new URL(station.site).host} ↗` : foundText(station);
    return { tag: "Now tuned", text, hint: HINTS.hidden };
  }

  function showReadout(station: DialStation | undefined, at = resting): void {
    const lines = describe(station, at);
    readoutTag.textContent = lines.tag;
    readoutText.textContent = lines.text;
    hint.textContent = lines.hint;
  }

  function toggleListen(): void {
    if (player.state === "connecting" || player.state === "playing") {
      player.stop();
      announcer.textContent = "Stopped";
    } else if (tuned?.kind === "hidden") player.play(tuned);
  }
  listenButton.addEventListener("click", toggleListen);

  function render(station: DialStation | undefined): void {
    siteLink.hidden = station?.kind !== "hidden";
    showListen(station);
    if (station?.kind === "hidden" && station.site) {
      siteLink.href = station.site;
      siteLink.textContent = `${new URL(station.site).host} ↗`;
    }
    // Arriving on a station after a failed one starts fresh, with ▶ showing.
    if (station?.kind === "hidden" && player.state === "error") player.stop();
    showListenState(player.state);
    showReadout(station);
  }

  function paintPointer(at: number): void {
    const hit = nearest(stations, at);
    dial.style.setProperty("--pos", String(freqToRatio(at)));
    dial.style.setProperty("--static", String(1 - (hit ? signal(hit.distance) : 0)));
  }

  /** Puts the frequency tag over the pointer, then fades it once the pointer has been still for a moment. */
  function showTag(at: number): void {
    tag.textContent = at.toFixed(1);
    dial.classList.add("is-tagged");
    window.clearTimeout(tagTimer);
    tagTimer = window.setTimeout(hideTag, TAG_MS);
  }

  /**
   * The dial shows keyboard focus as hardware would: the glass backlights, the
   * pointer brightens and its frequency tag stays up. Focus from a press shows
   * none of it until a key is used.
   */
  function showKeyFocus(on: boolean): void {
    dial.classList.toggle("is-key-focus", on);
  }

  function hideTag(): void {
    window.clearTimeout(tagTimer);
    dial.classList.remove("is-tagged");
  }

  function previewFreq(at: number): void {
    const station = tunedTo(stations, at);
    previewing = at;
    markPreset("is-previewed", station?.kind === "main" ? station.id : undefined);
    dial.classList.toggle("is-over-station", following && station?.kind === "main");
    paintPointer(at);
    showReadout(station, at);
    showTag(at);
  }

  function stopFollowing(): void {
    following = false;
    dial.classList.remove("is-following", "is-over-station");
  }

  function previewStation(station: DialStation): void {
    previewFreq(station.freq);
  }

  function endPreview(): void {
    if (!previewing) return;
    previewing = undefined;
    stopFollowing();
    markPreset("is-previewed", undefined);
    hideTag();
    tag.textContent = resting.toFixed(1);
    paintPointer(resting);
    showReadout(tuned);
  }

  function tune(next: number, { announce }: { announce: boolean }): void {
    // Real tuning input supersedes any preview, which left its text in the readout.
    const hadPreview = previewing !== undefined;
    previewing = undefined;
    stopFollowing();
    markPreset("is-previewed", undefined);
    resting = clampFreq(next);
    tag.textContent = resting.toFixed(1);
    const hit = nearest(stations, resting);
    const strength = hit ? signal(hit.distance) : 0;
    const station = tunedTo(stations, resting);

    paintPointer(resting);
    tunedLamp.classList.toggle("is-lit", strength > 0.75);
    mutingLamp.classList.toggle("is-lit", strength === 0);
    markPreset("is-tuned", station?.id);
    for (const [id, mark] of marks) mark.classList.toggle("is-tuned", id === station?.id);

    // Moving off a playing station turns it off, like a real radio.
    if (player.station && player.station.id !== station?.id) player.stop();

    const name = !station ? "static" : station.kind === "main" ? station.label : "a hidden station";
    slider.setAttribute("aria-valuenow", resting.toFixed(1));
    slider.setAttribute("aria-valuetext", `${resting.toFixed(1)}, ${name}`);

    // Static text follows every step; a station's text only changes when the station does.
    if (!rendered || hadPreview || !station || station.id !== tuned?.id) {
      tuned = station;
      render(station);
    }
    tuned = station;
    rendered = true;

    if (announce) announcer.textContent = `${readoutTag.textContent} ${readoutText.textContent}`;
  }

  function settleSoon(): void {
    window.clearTimeout(settleTimer);
    settleTimer = window.setTimeout(() => tune(resting, { announce: true }), SETTLE_MS);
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
    pointerFocus = true;
    slider.focus({ preventScroll: true, focusVisible: false });
    showKeyFocus(false);
    const at = clampFreq(freqAt(event.clientX));
    const station = tunedTo(stations, at);
    pressed = event.pointerType === "mouse" && station?.kind === "main" ? { station, x: event.clientX } : undefined;
    tune(at, { announce: false });
    showTag(resting);
  });

  track.addEventListener("pointermove", (event) => {
    if (dragging) {
      if (pressed && Math.abs(event.clientX - pressed.x) > CLICK_SLOP_PX) pressed = undefined;
      tune(freqAt(event.clientX), { announce: false });
      showTag(resting);
      return;
    }
    // Only a mouse hovers; touch and pen move the pointer by dragging.
    if (event.pointerType !== "mouse" || (event.target as Element).closest("a, button")) return;
    following = true;
    dial.classList.add("is-following");
    previewFreq(clampFreq(freqAt(event.clientX)));
  });

  track.addEventListener("pointerleave", () => {
    if (!dragging) endPreview();
  });

  const release = (event: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    dial.classList.remove("is-dragging");
    tune(snap(stations, resting), { announce: true });
    const click = event.type === "pointerup" ? pressed : undefined;
    pressed = undefined;
    if (!click?.station.href) return;
    // A click on a main station opens it, as its preset key would; ⌘/Ctrl-click opens a new tab.
    if (event.metaKey || event.ctrlKey) window.open(click.station.href, "_blank", "noopener");
    else window.location.assign(click.station.href);
  };
  track.addEventListener("pointerup", release);
  track.addEventListener("pointercancel", release);

  function activateTuned(event: KeyboardEvent): void {
    if (event.key === " ") event.preventDefault();
    if (tuned?.kind === "hidden") {
      if (!event.repeat) toggleListen();
    } else if (event.key === "Enter" && tuned?.href) window.location.assign(tuned.href);
  }

  slider.addEventListener("focus", () => showKeyFocus(!pointerFocus && slider.matches(":focus-visible")));
  slider.addEventListener("blur", () => {
    pointerFocus = false;
    showKeyFocus(false);
  });

  slider.addEventListener("keydown", (event) => {
    pointerFocus = false;
    showKeyFocus(true);
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "Enter" || event.key === " ") return activateTuned(event);
    const next = keyStep(mains, resting, event.key);
    if (next === undefined) return;
    event.preventDefault();
    tune(next, { announce: false });
    showTag(resting);
    settleSoon();
  });

  for (const [id, link] of links) {
    const station = stations.find((candidate) => candidate.id === id);
    if (!station) continue;
    const preview = (): void => {
      if (!dragging) previewStation(station);
    };
    link.addEventListener("pointerenter", preview);
    link.addEventListener("focus", preview);
    link.addEventListener("pointerleave", endPreview);
    link.addEventListener("blur", endPreview);
  }

  tune(resting, { announce: false });
}
