const SMOOTHING_PREV_WEIGHT = 0.8;
const SMOOTHING_CURR_WEIGHT = 0.2;

/**
 * Wraps a single AnalyserNode fed by the given <audio> element via exactly one
 * MediaElementAudioSourceNode (creating a second source node on the same
 * element throws — this class must be constructed at most once per element).
 * The source is also connected to the AudioContext destination, otherwise
 * routing audio through the analyser would silence normal playback.
 */
export class AudioAnalyzer {
  private readonly audioContext: AudioContext;
  private readonly analyser: AnalyserNode;
  private readonly source: MediaElementAudioSourceNode;
  private readonly timeDomainData: Uint8Array<ArrayBuffer>;
  private readonly frequencyData: Uint8Array<ArrayBuffer>;
  private smoothedLevel = 0;

  constructor(element: HTMLAudioElement) {
    const AudioContextCtor =
      window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioContext = new AudioContextCtor();
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.7;

    this.source = this.audioContext.createMediaElementSource(element);
    this.source.connect(this.analyser);
    this.analyser.connect(this.audioContext.destination);

    this.timeDomainData = new Uint8Array(this.analyser.fftSize);
    this.frequencyData = new Uint8Array(this.analyser.frequencyBinCount);
  }

  /** Resumes a suspended AudioContext. Must be called from a user-gesture handler. */
  async resume(): Promise<void> {
    if (this.audioContext.state === "suspended") {
      await this.audioContext.resume();
    }
  }

  getState(): AudioContextState {
    return this.audioContext.state;
  }

  /** Smoothed 0.0 (silence) - 1.0 (loud) RMS level of the current audio frame. */
  getAudioLevel(): number {
    this.analyser.getByteTimeDomainData(this.timeDomainData);

    let sumSquares = 0;
    for (let i = 0; i < this.timeDomainData.length; i++) {
      const normalized = (this.timeDomainData[i] - 128) / 128;
      sumSquares += normalized * normalized;
    }
    const rms = Math.sqrt(sumSquares / this.timeDomainData.length);

    this.smoothedLevel = this.smoothedLevel * SMOOTHING_PREV_WEIGHT + rms * SMOOTHING_CURR_WEIGHT;
    return Math.min(1, this.smoothedLevel);
  }

  /** Raw frequency-bin bytes (0-255) for bar-style visualization. */
  getFrequencyData(): Uint8Array<ArrayBuffer> {
    this.analyser.getByteFrequencyData(this.frequencyData);
    return this.frequencyData;
  }

  /**
   * Deliberately a no-op. `AudioManager` (the owner of this instance) is a
   * long-lived singleton meant to survive React's dev-mode effect
   * double-invocation (mount -> cleanup -> mount), and its
   * `ensureAnalyzer()` reuses `this.analyzer` once created rather than
   * recreating it — so ANY teardown here is unsafe, not just closing the
   * context. Verified empirically: even just disconnecting the
   * source/analyser nodes (without closing the context) permanently starves
   * the routed <audio> element — it reports `paused: false` and a
   * "running" AudioContext, but `currentTime` freezes forever, because the
   * element's own playback clock depends on Web Audio actually consuming
   * its output once it's been routed through `createMediaElementSource`.
   * Same failure mode as AudioPlayer's native listeners and the
   * BroadcastChannel singleton; see their comments. Nothing here needs
   * explicit cleanup — everything is garbage collected once dereferenced.
   */
  destroy(): void {
    // Intentionally empty.
  }
}
