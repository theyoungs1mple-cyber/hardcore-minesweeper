const MUTE_STORAGE_KEY = "hardcore-mines.sound-muted.v1";

export class SoundManager {
  constructor(button, onError = () => {}) {
    this.button = button;
    this.onError = onError;
    this.context = null;
    this.muted = false;
    this.unavailableReported = false;

    try {
      this.muted = window.localStorage.getItem(MUTE_STORAGE_KEY) === "true";
    } catch (error) {
      this.onError(new Error(`Sound preference could not be loaded: ${error.message}`));
    }

    this.#updateButton();
    this.button.addEventListener("click", () => this.toggleMute());
  }

  unlock() {
    this.#getContext();
  }

  toggleMute() {
    this.muted = !this.muted;
    try {
      window.localStorage.setItem(MUTE_STORAGE_KEY, String(this.muted));
    } catch (error) {
      this.onError(new Error(`Sound preference could not be saved: ${error.message}`));
    }
    this.#updateButton();
    if (!this.muted) this.unlock();
  }

  playReveal() {
    const context = this.#getContext();
    if (!context) return;
    this.#tone(context, 920, context.currentTime, .045, .035, "sine");
  }

  playFlag() {
    const context = this.#getContext();
    if (!context) return;
    this.#tone(context, 620, context.currentTime, .055, .045, "triangle");
  }

  playChord() {
    const context = this.#getContext();
    if (!context) return;
    this.#tone(context, 760, context.currentTime, .05, .04, "sine");
  }

  playVictory() {
    const context = this.#getContext();
    if (!context) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    const start = context.currentTime;
    notes.forEach((frequency, index) => {
      this.#tone(context, frequency, start + index * .14, .16, .12, "triangle");
    });
  }

  playExplosion() {
    const context = this.#getContext();
    if (!context) return;
    const start = context.currentTime;
    const bass = context.createOscillator();
    const bassGain = context.createGain();
    bass.type = "sine";
    bass.frequency.setValueAtTime(115, start);
    bass.frequency.exponentialRampToValueAtTime(32, start + .6);
    bassGain.gain.setValueAtTime(.62, start);
    bassGain.gain.exponentialRampToValueAtTime(.0001, start + .6);
    bass.connect(bassGain);
    bassGain.connect(context.destination);
    bass.start(start);
    bass.stop(start + .61);

    const frameCount = Math.floor(context.sampleRate * .6);
    const noiseBuffer = context.createBuffer(1, frameCount, context.sampleRate);
    const noiseData = noiseBuffer.getChannelData(0);
    for (let index = 0; index < frameCount; index += 1) {
      noiseData[index] = Math.random() * 2 - 1;
    }
    const noise = context.createBufferSource();
    const filter = context.createBiquadFilter();
    const noiseGain = context.createGain();
    noise.buffer = noiseBuffer;
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(1900, start);
    filter.frequency.exponentialRampToValueAtTime(180, start + .6);
    noiseGain.gain.setValueAtTime(.34, start);
    noiseGain.gain.exponentialRampToValueAtTime(.0001, start + .6);
    noise.connect(filter);
    filter.connect(noiseGain);
    noiseGain.connect(context.destination);
    noise.start(start);
    noise.stop(start + .61);
  }

  #getContext() {
    if (this.muted) return null;
    if (!this.context) {
      const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextConstructor) {
        if (!this.unavailableReported) {
          this.unavailableReported = true;
          this.onError(new Error("Web Audio is not supported by this browser."));
        }
        return null;
      }
      try {
        this.context = new AudioContextConstructor();
      } catch (error) {
        this.onError(new Error(`Audio could not be initialized: ${error.message}`));
        return null;
      }
    }
    if (this.context.state === "suspended") {
      this.context.resume().catch(error => {
        this.onError(new Error(`Audio could not be unlocked: ${error.message}`));
      });
    }
    return this.context;
  }

  #tone(context, frequency, start, duration, volume, type) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + .008);
    gain.gain.exponentialRampToValueAtTime(.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + .01);
  }

  #updateButton() {
    this.button.textContent = this.muted ? "🔇" : "🔊";
    this.button.setAttribute("aria-label", this.muted ? "Unmute sounds" : "Mute sounds");
    this.button.title = this.muted ? "Unmute sounds" : "Mute sounds";
  }
}
