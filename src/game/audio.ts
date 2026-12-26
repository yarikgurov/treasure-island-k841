export class AudioManager {
  private context: AudioContext | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  muted = localStorage.getItem('treasure-muted') === 'true';

  private ensureContext(): AudioContext {
    if (!this.context) this.context = new AudioContext();
    if (this.context.state === 'suspended') void this.context.resume();
    return this.context;
  }

  private tone(frequency: number, duration: number, volume: number, type: OscillatorType = 'square'): void {
    if (this.muted) return;
    const context = this.ensureContext();
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + duration);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  }

  sfx(name: 'coin' | 'jump' | 'stomp' | 'hurt' | 'win' | 'click'): void {
    if (name === 'coin') { this.tone(880, 0.08, 0.055); setTimeout(() => this.tone(1320, 0.1, 0.04), 55); }
    if (name === 'jump') this.tone(240, 0.12, 0.04, 'triangle');
    if (name === 'stomp') this.tone(120, 0.12, 0.06, 'sawtooth');
    if (name === 'hurt') this.tone(90, 0.28, 0.07, 'sawtooth');
    if (name === 'click') this.tone(440, 0.05, 0.025);
    if (name === 'win') [523, 659, 784, 1047].forEach((note, index) => setTimeout(() => this.tone(note, 0.28, 0.05), index * 120));
  }

  startMusic(level: number): void {
    this.stopMusic();
    if (this.muted) return;
    const melodies = [
      [196, 247, 294, 247, 220, 262, 330, 262],
      [174, 220, 261, 220, 196, 233, 294, 233],
      [146, 174, 220, 174, 164, 196, 247, 196],
    ];
    this.timer = setInterval(() => {
      const note = melodies[level - 1][this.step % 8];
      this.tone(note, 0.22, 0.018, 'triangle');
      if (this.step % 2 === 0) this.tone(note / 2, 0.3, 0.012, 'sine');
      this.step += 1;
    }, 320);
  }

  stopMusic(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  toggle(): boolean {
    this.muted = !this.muted;
    localStorage.setItem('treasure-muted', String(this.muted));
    if (this.muted) this.stopMusic();
    return this.muted;
  }

  destroy(): void {
    this.stopMusic();
    void this.context?.close();
    this.context = null;
  }
}
