export type AudioPlayerEvent = "play" | "pause" | "ended" | "error" | "timeupdate";
type AudioPlayerListener = () => void;

const NATIVE_EVENTS = ["play", "pause", "ended", "error", "timeupdate"] as const;

/**
 * Thin HTMLAudioElement wrapper. Owns exactly one <audio> element for its
 * lifetime — AudioAnalyzer (added in a later task) needs to call
 * createMediaElementSource() on this same element exactly once, so the
 * element must never be recreated on load().
 *
 * Native listeners are attached once in the constructor and deliberately
 * never removed: this instance is a long-lived singleton (created once via
 * useState in CoraController) that must keep working across React's
 * dev-mode effect double-invocation (mount -> cleanup -> mount). Detaching
 * native listeners in destroy() would permanently sever event forwarding on
 * the first simulated cleanup while the same instance kept being reused —
 * every subsequent .on() subscription would go nowhere. The element itself
 * (and its listeners) is simply garbage collected once dereferenced.
 */
export class AudioPlayer {
  private readonly element: HTMLAudioElement;
  private readonly listeners = new Map<AudioPlayerEvent, Set<AudioPlayerListener>>();

  constructor() {
    // "use client" components still render once on the server for the initial
    // HTML — Audio/HTMLAudioElement don't exist there, so this class must
    // tolerate being constructed in that pass. Real playback is only ever
    // triggered from client event handlers, well after hydration.
    if (typeof window === "undefined" || typeof Audio === "undefined") {
      this.element = null as unknown as HTMLAudioElement;
      return;
    }

    this.element = new Audio();
    this.element.preload = "auto";

    NATIVE_EVENTS.forEach((event) => {
      this.element.addEventListener(event, () => this.emit(event));
    });
  }

  load(src: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const onLoaded = () => {
        cleanup();
        resolve();
      };
      const onError = () => {
        cleanup();
        reject(new Error(`Failed to load audio: ${src}`));
      };
      const cleanup = () => {
        this.element.removeEventListener("loadedmetadata", onLoaded);
        this.element.removeEventListener("error", onError);
      };

      this.element.addEventListener("loadedmetadata", onLoaded);
      this.element.addEventListener("error", onError);
      this.element.src = src;
      this.element.load();
    });
  }

  play(): Promise<void> {
    return this.element.play();
  }

  pause(): void {
    this.element.pause();
  }

  stop(): void {
    this.element.pause();
    this.element.currentTime = 0;
  }

  getCurrentTime(): number {
    return this.element.currentTime;
  }

  getDuration(): number {
    return Number.isFinite(this.element.duration) ? this.element.duration : 0;
  }

  isPlaying(): boolean {
    return !this.element.paused && !this.element.ended;
  }

  /** Exposed so AudioAnalyzer can wire a MediaElementAudioSourceNode to this exact element. */
  getElement(): HTMLAudioElement {
    return this.element;
  }

  on(event: AudioPlayerEvent, listener: AudioPlayerListener): () => void {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event)!.add(listener);
    return () => this.listeners.get(event)?.delete(listener);
  }

  destroy(): void {
    if (!this.element) return;
    this.element.pause();
    // Remove the src attribute (rather than setting it to "") so the browser
    // aborts loading silently instead of firing a spurious `error` event.
    this.element.removeAttribute("src");
    this.element.load();
    this.listeners.clear();
  }

  private emit(event: AudioPlayerEvent): void {
    this.listeners.get(event)?.forEach((listener) => listener());
  }
}
