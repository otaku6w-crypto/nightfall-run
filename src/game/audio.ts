export class HighwayAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private subOsc: OscillatorNode | null = null;
  private engineOsc1: OscillatorNode | null = null;
  private engineOsc2: OscillatorNode | null = null;
  private turboOsc: OscillatorNode | null = null;
  private turboGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;
  private engineGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private rainFilter: BiquadFilterNode | null = null;
  private nitroGain: GainNode | null = null;
  private nitroFilter: BiquadFilterNode | null = null;
  private muted = false;
  private initialized = false;
  private lastGear = 1;
  private lastScrapeTime = 0;
  private lastScreechTime = 0;

  public unlock() {
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    const masterGain = ctx.createGain();
    masterGain.gain.value = this.muted ? 0 : 0.45;
    masterGain.connect(ctx.destination);

    // Rich 3-oscillator GT3 boxer/V8 engine rig
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 380;
    engineFilter.Q.value = 3.8;

    const engineGain = ctx.createGain();
    engineGain.gain.value = 0.0;

    const subOsc = ctx.createOscillator();
    subOsc.type = 'sine';
    subOsc.frequency.value = 36;

    const osc1 = ctx.createOscillator();
    osc1.type = 'sawtooth';
    osc1.frequency.value = 72;

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.value = 144.8;

    subOsc.connect(engineFilter);
    osc1.connect(engineFilter);
    osc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(masterGain);
    subOsc.start();
    osc1.start();
    osc2.start();

    // High-frequency turbo spool whistle
    const turboOsc = ctx.createOscillator();
    turboOsc.type = 'sine';
    turboOsc.frequency.value = 1600;
    const turboGain = ctx.createGain();
    turboGain.gain.value = 0.0;
    turboOsc.connect(turboGain);
    turboGain.connect(masterGain);
    turboOsc.start();

    // Filtered pink/white noise for wet rain & tire spray
    const bufferSize = ctx.sampleRate * 2;
    const noiseBuffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuffer.getChannelData(0);
    let lastOut = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.08 * white) / 1.08;
      lastOut = data[i];
      data[i] *= 2.5;
    }

    const rainSource = ctx.createBufferSource();
    rainSource.buffer = noiseBuffer;
    rainSource.loop = true;

    const rainFilter = ctx.createBiquadFilter();
    rainFilter.type = 'bandpass';
    rainFilter.frequency.value = 1150;
    rainFilter.Q.value = 0.65;

    const rainGain = ctx.createGain();
    rainGain.gain.value = 0.14;

    rainSource.connect(rainFilter);
    rainFilter.connect(rainGain);
    rainGain.connect(masterGain);
    rainSource.start();

    // Continuous Nitro jet whoosh / roar layer reusing noise buffer
    const nitroSource = ctx.createBufferSource();
    nitroSource.buffer = noiseBuffer;
    nitroSource.loop = true;

    const nitroFilter = ctx.createBiquadFilter();
    nitroFilter.type = 'bandpass';
    nitroFilter.frequency.value = 480;
    nitroFilter.Q.value = 1.1;

    const nitroGain = ctx.createGain();
    nitroGain.gain.value = 0.0;

    nitroSource.connect(nitroFilter);
    nitroFilter.connect(nitroGain);
    nitroGain.connect(masterGain);
    nitroSource.start();

    this.ctx = ctx;
    this.masterGain = masterGain;
    this.subOsc = subOsc;
    this.engineOsc1 = osc1;
    this.engineOsc2 = osc2;
    this.turboOsc = turboOsc;
    this.turboGain = turboGain;
    this.engineFilter = engineFilter;
    this.engineGain = engineGain;
    this.rainGain = rainGain;
    this.rainFilter = rainFilter;
    this.nitroGain = nitroGain;
    this.nitroFilter = nitroFilter;
    this.initialized = true;
  }

  public resetGear() {
    this.lastGear = 1;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.45, this.ctx.currentTime, 0.05);
    }
  }

  public update(
    speedNorm: number,
    gear: number,
    rpmRatio: number,
    isPlaying: boolean,
    isBoosting: boolean,
    isStorm: boolean,
    inCockpit: boolean,
  ) {
    if (
      !this.initialized ||
      !this.ctx ||
      !this.subOsc ||
      !this.engineOsc1 ||
      !this.engineOsc2 ||
      !this.turboOsc ||
      !this.turboGain ||
      !this.engineFilter ||
      !this.engineGain ||
      !this.rainGain ||
      !this.rainFilter ||
      !this.nitroGain ||
      !this.nitroFilter
    ) {
      return;
    }

    const now = this.ctx.currentTime;
    const clamped = Math.max(0, Math.min(1.3, speedNorm));
    const rpmClamped = Math.max(0, Math.min(1.15, rpmRatio));

    // Fire crisp exhaust pop when shifting up a gear
    if (isPlaying && gear > this.lastGear && clamped > 0.14) {
      this.playShiftPop();
    }
    this.lastGear = gear;

    // Dynamic engine pitch tied directly to live RPM + gear band
    const baseFreq = isPlaying
      ? 52 + gear * 10 + rpmClamped * 96 + clamped * 38 + (isBoosting ? 24 : 0)
      : 48;

    this.subOsc.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.045);
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.045);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 2.015, now, 0.045);

    const muffling = inCockpit ? 0.72 : 1.0;
    this.engineFilter.frequency.setTargetAtTime(
      (isPlaying ? 290 + rpmClamped * 880 + clamped * 360 + (isBoosting ? 580 : 0) : 190) * muffling,
      now,
      0.06,
    );
    this.engineGain.gain.setTargetAtTime(
      isPlaying ? 0.13 + rpmClamped * 0.1 + clamped * 0.08 + (isBoosting ? 0.08 : 0) : 0.04,
      now,
      0.07,
    );

    // Subtle turbo spool whine ramping with RPM & boost
    this.turboOsc.frequency.setTargetAtTime(1350 + rpmClamped * 1200 + clamped * 950 + (isBoosting ? 750 : 0), now, 0.07);
    this.turboGain.gain.setTargetAtTime(
      isPlaying ? (clamped > 0.42 ? (clamped - 0.42) * 0.028 : 0) + (isBoosting ? 0.032 : 0) : 0,
      now,
      0.08,
    );

    // Soft background rain ambience
    this.rainFilter.frequency.setTargetAtTime(
      ((isStorm ? 1480 : 1060) + clamped * 480) * (inCockpit ? 0.65 : 1.0),
      now,
      0.1,
    );
    this.rainGain.gain.setTargetAtTime(
      ((isStorm ? 0.22 : 0.12) + (isPlaying ? clamped * 0.07 : 0)) * (inCockpit ? 0.68 : 1.0),
      now,
      0.1,
    );

    // Nitro jet whoosh / roar when boost is active
    this.nitroFilter.frequency.setTargetAtTime(
      (isBoosting ? 640 + clamped * 360 : 380) * (inCockpit ? 0.78 : 1.0),
      now,
      0.08,
    );
    this.nitroGain.gain.setTargetAtTime(
      isPlaying && isBoosting ? 0.36 * (inCockpit ? 0.76 : 1.0) : 0.0,
      now,
      0.07,
    );
  }

  public playShiftPop() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const len = Math.floor(this.ctx.sampleRate * 0.065);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.25));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 620;
    const g = this.ctx.createGain();
    g.gain.value = 0.22;
    src.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  public playScrape() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastScrapeTime < 0.16) return;
    this.lastScrapeTime = now;

    const len = Math.floor(this.ctx.sampleRate * 0.12);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.55));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 2400;
    filt.Q.value = 2.5;
    const g = this.ctx.createGain();
    g.gain.value = 0.18;
    src.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  public playBrakeScreech() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (now - this.lastScreechTime < 0.22) return;
    this.lastScreechTime = now;

    const len = Math.floor(this.ctx.sampleRate * 0.18);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      const env = Math.sin((i / len) * Math.PI);
      ch[i] = (Math.random() * 2 - 1) * env;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(1450, now);
    filt.frequency.linearRampToValueAtTime(1180, now + 0.18);
    filt.Q.value = 8.5;
    const g = this.ctx.createGain();
    g.gain.value = 0.08;
    src.connect(filt);
    filt.connect(g);
    g.connect(this.masterGain);
    src.start(now);
  }

  public playNearMiss(combo: number) {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'triangle';
    const startFreq = 480 + Math.min(combo, 5) * 95;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(startFreq * 0.36, now + 0.28);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.32, now + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.34);
  }

  public playCrash() {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;

    // 1) Tire screech squeal immediately on impact
    const screechOsc = this.ctx.createOscillator();
    const screechGain = this.ctx.createGain();
    screechOsc.type = 'triangle';
    screechOsc.frequency.setValueAtTime(1320, now);
    screechOsc.frequency.exponentialRampToValueAtTime(760, now + 0.34);
    screechGain.gain.setValueAtTime(0.001, now);
    screechGain.gain.linearRampToValueAtTime(0.18, now + 0.02);
    screechGain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    screechOsc.connect(screechGain);
    screechGain.connect(this.masterGain);
    screechOsc.start(now);
    screechOsc.stop(now + 0.38);

    const screechLen = Math.floor(this.ctx.sampleRate * 0.36);
    const screechBuf = this.ctx.createBuffer(1, screechLen, this.ctx.sampleRate);
    const sCh = screechBuf.getChannelData(0);
    for (let i = 0; i < screechLen; i++) {
      sCh[i] = (Math.random() * 2 - 1) * Math.exp(-i / (screechLen * 0.5));
    }
    const screechSrc = this.ctx.createBufferSource();
    screechSrc.buffer = screechBuf;
    const screechFilt = this.ctx.createBiquadFilter();
    screechFilt.type = 'bandpass';
    screechFilt.frequency.setValueAtTime(1750, now);
    screechFilt.frequency.linearRampToValueAtTime(1120, now + 0.36);
    screechFilt.Q.value = 6.5;
    const snGain = this.ctx.createGain();
    snGain.gain.value = 0.24;
    screechSrc.connect(screechFilt);
    screechFilt.connect(snGain);
    snGain.connect(this.masterGain);
    screechSrc.start(now);

    // 2) Heavy chassis thud
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(26, now + 0.52);
    gain.gain.setValueAtTime(0.62, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.58);

    // 3) Metal crunch burst
    const len = Math.floor(this.ctx.sampleRate * 0.44);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.26));
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const filt = this.ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.value = 1050;
    const nGain = this.ctx.createGain();
    nGain.gain.value = 0.58;
    src.connect(filt);
    filt.connect(nGain);
    nGain.connect(this.masterGain);
    src.start(now);
  }

  public dispose() {
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.initialized = false;
    }
  }
}
