// Copperhead Circuit: sound, synthesised with WebAudio — no audio files.
// A two-oscillator engine whose pitch follows speed, wind noise, a skid
// hiss, countdown beeps and a little finish fanfare. Silent until the
// player first interacts, as browsers require.
export class RaceAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.engineGain = null;
    this.wind = null;
    this.windGain = null;
    this.skidGain = null;
  }

  /** Create the context on first user gesture; safe to call repeatedly. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    const ctx = this.ctx;

    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineGain.connect(ctx.destination);
    this.engine = ctx.createOscillator();
    this.engine.type = 'sawtooth';
    this.engine.frequency.value = 55;
    const engineLow = ctx.createBiquadFilter();
    engineLow.type = 'lowpass';
    engineLow.frequency.value = 900;
    this.engine.connect(engineLow);
    engineLow.connect(this.engineGain);
    this.engine.start();

    const engine2 = ctx.createOscillator();
    engine2.type = 'square';
    engine2.frequency.value = 110;
    const engine2Gain = ctx.createGain();
    engine2Gain.gain.value = 0.25;
    engine2.connect(engine2Gain);
    engine2Gain.connect(engineLow);
    engine2.start();
    this.engine2 = engine2;

    const windBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = windBuffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    this.wind = ctx.createBufferSource();
    this.wind.buffer = windBuffer;
    this.wind.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.frequency.value = 500;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    this.wind.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(ctx.destination);
    this.wind.start();

    const skidBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const skidData = skidBuffer.getChannelData(0);
    for (let i = 0; i < skidData.length; i += 1) skidData[i] = Math.random() * 2 - 1;
    const skid = ctx.createBufferSource();
    skid.buffer = skidBuffer;
    skid.loop = true;
    const skidFilter = ctx.createBiquadFilter();
    skidFilter.type = 'highpass';
    skidFilter.frequency.value = 1800;
    this.skidGain = ctx.createGain();
    this.skidGain.gain.value = 0;
    skid.connect(skidFilter);
    skidFilter.connect(this.skidGain);
    this.skidGain.connect(ctx.destination);
    skid.start();
  }

  /** Called every frame while racing: speed in px/s, 0..1 skid amount. */
  setDrive(speedRatio, skidding) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const rpm = 55 + speedRatio * 165;
    this.engine.frequency.setTargetAtTime(rpm, t, 0.05);
    this.engine2.frequency.setTargetAtTime(rpm * 2, t, 0.05);
    this.engineGain.gain.setTargetAtTime(0.05 + speedRatio * 0.05, t, 0.1);
    this.windGain.gain.setTargetAtTime(speedRatio * speedRatio * 0.12, t, 0.15);
    this.skidGain.gain.setTargetAtTime(skidding ? 0.06 : 0, t, 0.05);
  }

  silence() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.engineGain.gain.setTargetAtTime(0, t, 0.1);
    this.windGain.gain.setTargetAtTime(0, t, 0.1);
    this.skidGain.gain.setTargetAtTime(0, t, 0.05);
  }

  beep(final) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = final ? 880 : 440;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (final ? 0.5 : 0.18));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + (final ? 0.5 : 0.2));
  }

  fanfare() {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    [523, 659, 784, 1047].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const gain = ctx.createGain();
      const start = ctx.currentTime + i * 0.13;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.45);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.5);
    });
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted) this.silence();
    return this.muted;
  }
}
