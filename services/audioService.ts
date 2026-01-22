
class AudioService {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientOsc: OscillatorNode | null = null;
  private ambientGain: GainNode | null = null;

  private init() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    this.masterGain = this.ctx.createGain();
    this.masterGain.gain.value = 0.3; // Low global volume
    this.masterGain.connect(this.ctx.destination);
  }

  private playTone(freq: number, type: OscillatorType, duration: number, volume: number = 1) {
    this.init();
    if (!this.ctx || !this.masterGain) return;

    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();

    osc.type = type;
    osc.frequency.setValueAtTime(freq, this.ctx.currentTime);
    
    g.gain.setValueAtTime(volume, this.ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.01, this.ctx.currentTime + duration);

    osc.connect(g);
    g.connect(this.masterGain);

    osc.start();
    osc.stop(this.ctx.currentTime + duration);
  }

  // --- UI Sounds ---

  playKeyPress() {
    this.playTone(880, 'sine', 0.05, 0.5);
  }

  playEnter() {
    this.playTone(440, 'square', 0.1, 0.4);
    setTimeout(() => this.playTone(880, 'square', 0.1, 0.3), 50);
  }

  playDelete() {
    this.playTone(220, 'sawtooth', 0.05, 0.3);
  }

  playBack() {
    this.playTone(330, 'sine', 0.1, 0.4);
    setTimeout(() => this.playTone(220, 'sine', 0.1, 0.4), 80);
  }

  playVictory() {
    const tones = [523.25, 659.25, 783.99, 1046.50];
    tones.forEach((f, i) => {
      setTimeout(() => this.playTone(f, 'sine', 0.4, 0.5), i * 100);
    });
  }

  playFailure() {
    this.playTone(110, 'sawtooth', 0.5, 0.6);
    this.playTone(115, 'sawtooth', 0.5, 0.6);
  }

  // --- Ambient Loops ---

  startMatchmakingSound() {
    this.init();
    if (!this.ctx || !this.masterGain) return;
    if (this.ambientOsc) return;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0;
    this.ambientGain.gain.linearRampToValueAtTime(0.1, this.ctx.currentTime + 1);
    this.ambientGain.connect(this.masterGain);

    this.ambientOsc = this.ctx.createOscillator();
    this.ambientOsc.type = 'sine';
    this.ambientOsc.frequency.setValueAtTime(60, this.ctx.currentTime);
    
    // Low thrum pulse
    const lfo = this.ctx.createOscillator();
    lfo.frequency.setValueAtTime(2, this.ctx.currentTime);
    const lfoGain = this.ctx.createGain();
    lfoGain.gain.value = 10;
    lfo.connect(lfoGain);
    lfoGain.connect(this.ambientOsc.frequency);
    
    lfo.start();
    this.ambientOsc.connect(this.ambientGain);
    this.ambientOsc.start();
  }

  stopMatchmakingSound() {
    if (this.ambientOsc && this.ambientGain && this.ctx) {
      this.ambientGain.gain.linearRampToValueAtTime(0, this.ctx.currentTime + 0.5);
      this.ambientOsc.stop(this.ctx.currentTime + 0.6);
      this.ambientOsc = null;
    }
  }
}

export const audio = new AudioService();
