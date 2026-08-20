import { AudioPlayer, type AudioPlayerEvent } from "@/src/audio/AudioPlayer";
import { AudioAnalyzer } from "@/src/audio/AudioAnalyzer";

/**
 * Composes AudioPlayer + AudioAnalyzer behind plan.md §8's interface. One
 * instance should live for the lifetime of the display tab (created once via
 * useRef) — the analyser is created lazily on first play() since
 * MediaElementAudioSourceNode requires the element to exist, and AudioContext
 * creation is cheapest done in response to the first user-triggered play.
 */
export class AudioManager {
  private readonly player = new AudioPlayer();
  private analyzer: AudioAnalyzer | null = null;

  private ensureAnalyzer(): AudioAnalyzer {
    if (!this.analyzer) {
      this.analyzer = new AudioAnalyzer(this.player.getElement());
    }
    return this.analyzer;
  }

  /**
   * Browsers only honor AudioContext.resume() as part of a "trusted user
   * gesture" — a synchronous call stack originating from a real click/tap.
   * Once you `await` anything (e.g. a load() network request) before calling
   * resume(), that window has closed and the context stays silently
   * suspended forever. Callers MUST invoke this synchronously as the very
   * first statement of a click handler, before any await — see
   * CoraController.playResponse for the required call order.
   */
  unlockAudioContext(): void {
    void this.ensureAnalyzer().resume();
  }

  /**
   * Eagerly creates the AudioContext (safe — creation itself never requires
   * a gesture, only *resuming* a suspended one does) and reports its current
   * state. Some environments (e.g. OBS's embedded Chromium Browser Source)
   * permit audio without any gesture at all, in which case this comes back
   * "running" immediately and the display never needs to show an unlock
   * prompt. In a plain browser tab it comes back "suspended" until a real
   * click resumes it.
   */
  probeAudioContextState(): AudioContextState {
    // Defensive SSR guard: this must never be called during the server
    // render pass (AudioContext doesn't exist there), but callers should
    // never crash the whole page if it happens anyway.
    if (typeof window === "undefined") return "suspended";
    return this.ensureAnalyzer().getState();
  }

  load(src: string): Promise<void> {
    return this.player.load(src);
  }

  async play(): Promise<void> {
    this.ensureAnalyzer();
    await this.player.play();
  }

  pause(): void {
    this.player.pause();
  }

  stop(): void {
    this.player.stop();
  }

  getCurrentTime(): number {
    return this.player.getCurrentTime();
  }

  getDuration(): number {
    return this.player.getDuration();
  }

  isPlaying(): boolean {
    return this.player.isPlaying();
  }

  /** 0.0 (silence) - 1.0 (loud). Returns 0 before the analyser exists (before first play). */
  getAudioLevel(): number {
    return this.analyzer?.getAudioLevel() ?? 0;
  }

  getFrequencyData(): Uint8Array | null {
    return this.analyzer?.getFrequencyData() ?? null;
  }

  on(event: AudioPlayerEvent, listener: () => void): () => void {
    return this.player.on(event, listener);
  }

  destroy(): void {
    this.player.destroy();
    this.analyzer?.destroy();
  }
}
