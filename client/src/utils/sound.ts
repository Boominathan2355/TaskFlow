declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

class SoundManager {
  private audioCtx: AudioContext | null = null;
  private oscillator: OscillatorNode | null = null;
  private gainNode: GainNode | null = null;
  private ringInterval: ReturnType<typeof setInterval> | null = null;

  private init(): AudioContext {
    if (!this.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) {
        throw new Error('Web Audio API is not supported in this browser');
      }
      this.audioCtx = new AudioCtx();
    }
    if (this.audioCtx.state === 'suspended') {
      void this.audioCtx.resume();
    }
    return this.audioCtx;
  }

  playNotification(): void {
    const ctx = this.init();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);

    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(500, ctx.currentTime);
    gainNode.gain.setValueAtTime(0.1, ctx.currentTime);

    oscillator.start();
    gainNode.gain.exponentialRampToValueAtTime(0.00001, ctx.currentTime + 0.5);
    oscillator.stop(ctx.currentTime + 0.5);
  }

  playRing(): void {
    const ctx = this.init();
    if (this.ringInterval) return;

    const playTone = (): void => {
      this.stopActiveTone();

      this.oscillator = ctx.createOscillator();
      this.gainNode = ctx.createGain();

      this.oscillator.connect(this.gainNode);
      this.gainNode.connect(ctx.destination);

      const now = ctx.currentTime;
      this.oscillator.type = 'triangle';
      this.oscillator.frequency.setValueAtTime(440, now);
      this.oscillator.frequency.setValueAtTime(480, now + 0.4);

      this.gainNode.gain.setValueAtTime(0.2, now);
      this.gainNode.gain.linearRampToValueAtTime(0, now + 1.5);

      this.oscillator.start(now);
      this.oscillator.stop(now + 1.5);
    };

    playTone();
    this.ringInterval = setInterval(playTone, 2000);
  }

  stopActiveTone(): void {
    if (this.oscillator) {
      try {
        this.oscillator.stop();
        this.oscillator.disconnect();
      } catch {
        // Ignore errors when oscillator is already stopped
      }
      this.oscillator = null;
    }
    if (this.gainNode) {
      try {
        this.gainNode.disconnect();
      } catch {
        // Ignore errors when gainNode is already disconnected
      }
      this.gainNode = null;
    }
  }

  stopRing(): void {
    if (this.ringInterval) {
      clearInterval(this.ringInterval);
      this.ringInterval = null;
    }
    this.stopActiveTone();
  }
}

export const soundManager = new SoundManager();
