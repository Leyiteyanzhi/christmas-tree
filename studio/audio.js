/**
 * Lightweight zero-dependency Web Audio ambience & tactile ornament foley.
 * Stays muted by default until the user enables sound (auto-resumes cleanly on gesture).
 */
export function createStudioAudio() {
  let ctx = null;
  let master = null;
  let enabled = false;
  let ducked = false;
  let ambienceNodes = null;
  let melodyTimer = null;
  let currentWorld = 'room';

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = 0.0001;
    master.connect(ctx.destination);
    return ctx;
  }

  function startAmbience() {
    if (!ctx || !enabled || ducked) return;
    stopAmbience();

    // Soft filtered hearth crackle / winter wind bed (procedural noise buffer)
    const bufferSize = ctx.sampleRate * 3;
    const noiseBuf = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = noiseBuf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < bufferSize; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.025 * white) / 1.025;
      // Occasional tiny warm fireplace crackle pop for indoor rooms
      const pop = (currentWorld !== 'market' && Math.random() < 0.00045) ? (Math.random() - 0.5) * 0.45 : 0;
      data[i] = last * 1.8 + pop;
    }

    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuf;
    noise.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = currentWorld === 'market' ? 'bandpass' : 'lowpass';
    filter.frequency.value = currentWorld === 'market' ? 620 : 380;
    filter.Q.value = currentWorld === 'market' ? 1.4 : 0.7;

    const ambGain = ctx.createGain();
    ambGain.gain.value = currentWorld === 'market' ? 0.055 : 0.085;

    noise.connect(filter);
    filter.connect(ambGain);
    ambGain.connect(master);
    noise.start();
    ambienceNodes = { noise, filter, ambGain };

    // Delicate winter music-box phrase (gentle pentatonic celesta notes)
    const notes = [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33, 523.25, 587.33, 659.25, 392.0];
    let step = 0;
    const playTick = () => {
      if (!enabled || !ctx || document.hidden) return;
      const freq = notes[step++ % notes.length];
      playTone(freq, 0.032, 1.8, 'sine');
      playTone(freq * 2, 0.008, 0.9, 'triangle');
      melodyTimer = setTimeout(playTick, step % 4 === 0 ? 1500 : 880);
    };
    melodyTimer = setTimeout(playTick, 700);
  }

  function stopAmbience() {
    if (melodyTimer) {
      clearTimeout(melodyTimer);
      melodyTimer = null;
    }
    if (ambienceNodes) {
      try { ambienceNodes.noise.stop(); } catch {}
      ambienceNodes = null;
    }
  }

  function playTone(freq, gainPeak, duration, wave = 'sine', delay = 0) {
    if (!ctx || !master || !enabled) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  }

  return {
    isEnabled() {
      return enabled;
    },
    async toggle() {
      const c = ensureContext();
      if (!c) return false;
      enabled = !enabled;
      if (enabled) {
        if (c.state === 'suspended') await c.resume();
        master.gain.cancelScheduledValues(c.currentTime);
        master.gain.linearRampToValueAtTime(0.9, c.currentTime + 0.3);
        startAmbience();
        this.playLights();
      } else {
        master.gain.cancelScheduledValues(c.currentTime);
        master.gain.linearRampToValueAtTime(0.0001, c.currentTime + 0.2);
        stopAmbience();
      }
      return enabled;
    },
    setWorld(worldKey) {
      if (currentWorld === worldKey) return;
      currentWorld = worldKey;
      if (enabled && !ducked) startAmbience();
    },
    setDucked(isDucked) {
      const next = Boolean(isDucked);
      if (ducked === next) return;
      ducked = next;
      if (!ctx || !master || !enabled) return;
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      if (ducked) {
        master.gain.linearRampToValueAtTime(0.0001, now + 0.12);
        stopAmbience();
      } else {
        master.gain.linearRampToValueAtTime(0.9, now + 0.25);
        startAmbience();
      }
    },
    playPlace(category) {
      if (!enabled) return;
      const jitter = 0.96 + Math.random() * 0.08;
      if (category === 'topper') {
        playTone(659.25 * jitter, 0.08, 0.7, 'sine', 0);
        playTone(880.0 * jitter, 0.08, 0.8, 'sine', 0.07);
        playTone(1318.5 * jitter, 0.07, 1.1, 'triangle', 0.14);
      } else if (category === 'ball') {
        // Crystalline glass bauble chime
        playTone(1046.5 * jitter, 0.075, 0.55, 'sine', 0);
        playTone(2093.0 * jitter, 0.025, 0.35, 'triangle', 0.01);
      } else if (category === 'floor') {
        // Warm soft gift thump + ribbon chime
        playTone(196 * jitter, 0.09, 0.22, 'triangle', 0);
        playTone(587.33 * jitter, 0.04, 0.35, 'sine', 0.04);
      } else {
        playTone(784 * jitter, 0.065, 0.45, 'sine', 0);
        playTone(1174.6 * jitter, 0.03, 0.35, 'sine', 0.03);
      }
    },
    playLights() {
      if (!enabled) return;
      playTone(587.33, 0.055, 0.5, 'sine', 0);
      playTone(880.0, 0.055, 0.65, 'sine', 0.06);
      playTone(1174.66, 0.05, 0.85, 'triangle', 0.12);
    },
    playSoftClick() {
      if (!enabled) return;
      playTone(440, 0.045, 0.16, 'sine', 0);
    },
  };
}

/**
 * Procedural Swiss crystal music-box soundtrack for exported 3D snowglobe videos.
 * Must be instantiated synchronously inside the user's click gesture so AudioContext unlocks cleanly.
 * Plays "We Wish You a Merry Christmas" (traditional public domain) tailored to 4s or 8s clips,
 * routed into a MediaStreamAudioDestinationNode for MediaRecorder muxing.
 */
export function createGiftVideoSoundtrack(durationSec = 8, { monitor = false } = {}) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;

  const ctx = new AudioCtx();
  if (typeof ctx.createMediaStreamDestination !== 'function') {
    try { ctx.close(); } catch {}
    return null;
  }

  // Trigger resume immediately within the user gesture stack
  const resumePromise = ctx.state === 'suspended' ? ctx.resume().catch(() => {}) : Promise.resolve();

  const dest = ctx.createMediaStreamDestination();

  // Gentle studio compressor + master bus for crisp, loud, clip-free export audio
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -14;
  compressor.knee.value = 18;
  compressor.ratio.value = 3.2;
  compressor.attack.value = 0.004;
  compressor.release.value = 0.18;

  const masterGain = ctx.createGain();
  masterGain.gain.value = 0.88;

  // Dry + lush crystal snowglobe stereo reverb
  const dryBus = ctx.createGain();
  dryBus.gain.value = 0.82;
  const wetBus = ctx.createGain();
  wetBus.gain.value = 0.34;

  const convolver = ctx.createConvolver();
  const irLen = Math.floor(ctx.sampleRate * 1.45);
  const irBuf = ctx.createBuffer(2, irLen, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = irBuf.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < irLen; i++) {
      const t = i / irLen;
      const env = Math.pow(1 - t, 2.7);
      const white = Math.random() * 2 - 1;
      lp = lp * 0.72 + white * 0.28;
      data[i] = lp * env * 0.6;
    }
  }
  convolver.buffer = irBuf;

  dryBus.connect(compressor);
  convolver.connect(wetBus);
  wetBus.connect(compressor);
  compressor.connect(masterGain);
  masterGain.connect(dest);

  // Keep Web Audio graph actively pulled in Chrome/Safari even when monitor=false
  const monitorGain = ctx.createGain();
  monitorGain.gain.value = monitor ? 0.52 : 0.00001;
  masterGain.connect(monitorGain);
  monitorGain.connect(ctx.destination);

  // Continuous silent carrier so MediaRecorder detects live audio frames immediately from t=0
  let keepAlive = null;
  if (typeof ctx.createConstantSource === 'function') {
    keepAlive = ctx.createConstantSource();
    keepAlive.offset.value = 0;
    const keepAliveGain = ctx.createGain();
    keepAliveGain.gain.value = 0;
    keepAlive.connect(keepAliveGain);
    keepAliveGain.connect(dest);
    keepAlive.start();
  }

  const NOTE = {
    G3: 196.00, A3: 220.00, B3: 246.94,
    C4: 261.63, D4: 293.66, E4: 329.63, Fs4: 369.99, G4: 392.00, A4: 440.00, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, Fs5: 739.99, G5: 783.99, A5: 880.00, B5: 987.77,
    C6: 1046.50, D6: 1174.66, G6: 1567.98, B6: 1975.53, D7: 2349.32,
  };

  function scheduleMusicBoxNote(freq, startTime, ringSec, velocity = 0.26, pan = 0) {
    // Stereo placement for shimmering celesta width
    const out = typeof ctx.createStereoPanner === 'function' ? ctx.createStereoPanner() : null;
    if (out) {
      out.pan.setValueAtTime(pan, startTime);
      out.connect(dryBus);
      out.connect(convolver);
    }
    const target = out || dryBus;
    const targetWet = out ? null : convolver;

    const partials = [
      { mult: 1.0, amp: velocity, decay: ringSec, type: 'sine' },
      { mult: 2.0, amp: velocity * 0.26, decay: Math.min(ringSec * 0.45, 0.55), type: 'sine' },
      { mult: 3.0, amp: velocity * 0.085, decay: Math.min(ringSec * 0.22, 0.24), type: 'sine' },
      // Tiny metallic pin-pluck transient
      { mult: 5.4, amp: velocity * 0.045, decay: 0.045, type: 'triangle' },
    ];

    for (const p of partials) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = p.type;
      osc.frequency.setValueAtTime(freq * p.mult, startTime);
      g.gain.setValueAtTime(0.0001, startTime);
      g.gain.linearRampToValueAtTime(p.amp, startTime + 0.005);
      g.gain.exponentialRampToValueAtTime(0.0001, startTime + p.decay);
      osc.connect(g);
      g.connect(target);
      if (targetWet) g.connect(targetWet);
      osc.start(startTime);
      osc.stop(startTime + p.decay + 0.04);
    }
  }

  function scheduleWarmBellBass(freq, startTime, ringSec, velocity = 0.14) {
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, startTime);
    osc2.frequency.setValueAtTime(freq * 2, startTime);
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1100, startTime);

    g.gain.setValueAtTime(0.0001, startTime);
    g.gain.linearRampToValueAtTime(velocity, startTime + 0.014);
    g.gain.exponentialRampToValueAtTime(0.0001, startTime + ringSec);

    const g2 = ctx.createGain();
    g2.gain.value = 0.16;

    osc.connect(lp);
    osc2.connect(g2);
    g2.connect(lp);
    lp.connect(g);
    g.connect(dryBus);
    g.connect(convolver);

    osc.start(startTime);
    osc2.start(startTime);
    osc.stop(startTime + ringSec + 0.04);
    osc2.stop(startTime + ringSec + 0.04);
  }

  let started = false;
  let stopped = false;

  async function start() {
    if (started || stopped) return;
    started = true;
    await resumePromise;
    if (stopped) return;

    const t0 = ctx.currentTime + 0.05;
    const dur = Math.max(2, durationSec);

    // Smooth fade-in and click-free fade-out timed to video duration
    masterGain.gain.cancelScheduledValues(t0);
    masterGain.gain.setValueAtTime(0.0001, t0);
    masterGain.gain.linearRampToValueAtTime(0.88, t0 + 0.08);
    masterGain.gain.setValueAtTime(0.88, Math.max(t0 + 0.15, t0 + dur - 0.55));
    masterGain.gain.linearRampToValueAtTime(0.0001, t0 + dur + 0.08);

    // Delicate snowglobe-shake crystal shimmer at opening
    const shimmer = [NOTE.D6, NOTE.G6, NOTE.B6, NOTE.D7];
    shimmer.forEach((f, i) => {
      scheduleMusicBoxNote(f, t0 + 0.02 + i * 0.045, 0.75, 0.085, (i - 1.5) * 0.25);
    });

    const isShort = dur <= 5.2;
    const beat = isShort ? 0.285 : 0.305;
    const melodyStart = t0 + 0.16;

    // "We Wish You a Merry Christmas" (G major, 3/4 waltz time)
    const melody = isShort
      ? [
          [0.0, NOTE.D5, 1.0, 0.23],
          [1.0, NOTE.G5, 1.0, 0.28], [2.0, NOTE.G5, 0.5, 0.24], [2.5, NOTE.A5, 0.5, 0.25],
          [3.0, NOTE.G5, 0.5, 0.24], [3.5, NOTE.Fs5, 0.5, 0.23],
          [4.0, NOTE.E5, 1.0, 0.27], [5.0, NOTE.E5, 1.0, 0.24],
          [6.0, NOTE.D5, 0.5, 0.22], [6.5, NOTE.D5, 0.5, 0.23],
          [7.0, NOTE.E5, 1.0, 0.26], [8.0, NOTE.A5, 1.0, 0.28], [9.0, NOTE.Fs5, 1.0, 0.27],
          [10.0, NOTE.G5, 2.5, 0.31],
        ]
      : [
          [0.0, NOTE.D5, 1.0, 0.23],
          [1.0, NOTE.G5, 1.0, 0.28], [2.0, NOTE.G5, 0.5, 0.24], [2.5, NOTE.A5, 0.5, 0.25],
          [3.0, NOTE.G5, 0.5, 0.24], [3.5, NOTE.Fs5, 0.5, 0.23],
          [4.0, NOTE.E5, 1.0, 0.27], [5.0, NOTE.E5, 1.0, 0.24], [6.0, NOTE.E5, 1.0, 0.24],
          [7.0, NOTE.A5, 1.0, 0.28], [8.0, NOTE.A5, 0.5, 0.24], [8.5, NOTE.B5, 0.5, 0.25],
          [9.0, NOTE.A5, 0.5, 0.24], [9.5, NOTE.G5, 0.5, 0.23],
          [10.0, NOTE.Fs5, 1.0, 0.27], [11.0, NOTE.D5, 1.0, 0.24], [12.0, NOTE.D5, 1.0, 0.24],
          [13.0, NOTE.B5, 1.0, 0.29], [14.0, NOTE.B5, 0.5, 0.25], [14.5, NOTE.C6, 0.5, 0.26],
          [15.0, NOTE.B5, 0.5, 0.25], [15.5, NOTE.A5, 0.5, 0.24],
          [16.0, NOTE.G5, 1.0, 0.27], [17.0, NOTE.E5, 1.0, 0.24],
          [18.0, NOTE.D5, 0.5, 0.22], [18.5, NOTE.D5, 0.5, 0.23],
          [19.0, NOTE.E5, 1.0, 0.27], [20.0, NOTE.A5, 1.0, 0.28], [21.0, NOTE.Fs5, 1.0, 0.27],
          [22.0, NOTE.G5, 2.6, 0.31],
        ];

    const chords = isShort
      ? [
          [1.0, [NOTE.G3, NOTE.D4, NOTE.B4]],
          [4.0, [NOTE.C4, NOTE.G4, NOTE.C5]],
          [7.0, [NOTE.C4, NOTE.G4, NOTE.C5]],
          [8.0, [NOTE.D4, NOTE.A4, NOTE.C5]],
          [9.0, [NOTE.D4, NOTE.A4, NOTE.Fs4]],
          [10.0, [NOTE.G3, NOTE.D4, NOTE.G4, NOTE.B4, NOTE.D5, NOTE.B5, NOTE.D6]],
        ]
      : [
          [1.0, [NOTE.G3, NOTE.D4, NOTE.B4]],
          [4.0, [NOTE.C4, NOTE.G4, NOTE.C5]],
          [7.0, [NOTE.A3, NOTE.E4, NOTE.C5]],
          [10.0, [NOTE.D4, NOTE.A4, NOTE.D5]],
          [13.0, [NOTE.B3, NOTE.G4, NOTE.D5]],
          [16.0, [NOTE.E4, NOTE.B4, NOTE.E5]],
          [19.0, [NOTE.C4, NOTE.G4, NOTE.C5]],
          [20.0, [NOTE.D4, NOTE.A4, NOTE.C5]],
          [21.0, [NOTE.D4, NOTE.A4, NOTE.Fs4]],
          [22.0, [NOTE.G3, NOTE.D4, NOTE.G4, NOTE.B4, NOTE.D5, NOTE.B5, NOTE.D6]],
        ];

    for (let i = 0; i < melody.length; i++) {
      const [b, freq, len, vel] = melody[i];
      const when = melodyStart + b * beat;
      const ring = Math.max(0.75, len * beat * 2.1);
      const pan = Math.sin(i * 0.7) * 0.22;
      scheduleMusicBoxNote(freq, when, ring, vel, pan);
    }

    for (let c = 0; c < chords.length; c++) {
      const [b, notes] = chords[c];
      const baseTime = melodyStart + b * beat;
      const isFinal = c === chords.length - 1;
      if (isFinal) {
        // Lush rolled tonic crystal arpeggio on the final chord
        scheduleWarmBellBass(notes[0], baseTime, 1.8, 0.18);
        notes.slice(1).forEach((f, idx) => {
          scheduleMusicBoxNote(f, baseTime + idx * 0.048, 1.6, idx < 3 ? 0.14 : 0.12, (idx - 2.5) * 0.14);
        });
      } else {
        // Warm bass on downbeat + gentle music-box waltz accompaniment
        scheduleWarmBellBass(notes[0], baseTime, beat * 2.9, 0.145);
        if (notes[1]) scheduleMusicBoxNote(notes[1], baseTime + beat * 0.02, beat * 2.2, 0.09, -0.25);
        if (notes[2]) scheduleMusicBoxNote(notes[2], baseTime + beat * 1.0, beat * 1.8, 0.085, 0.25);
      }
    }
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    try { keepAlive?.stop(); } catch {}
    try { ctx.close(); } catch {}
  }

  return {
    stream: dest.stream,
    start,
    stop,
  };
}
