// ---------------------------------------------------------------------------
// Procedural audio (WebAudio) — no external sound files needed
// ---------------------------------------------------------------------------
HL.Audio = (function () {
  let ctx = null, master = null, crowdGain = null, crowdFilter = null, noiseBuf = null;
  let crowdExcite = 0;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Crowd bed
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf; src.loop = true;
    crowdFilter = ctx.createBiquadFilter();
    crowdFilter.type = 'bandpass'; crowdFilter.frequency.value = 700; crowdFilter.Q.value = 0.6;
    crowdGain = ctx.createGain(); crowdGain.gain.value = 0;
    src.connect(crowdFilter); crowdFilter.connect(crowdGain); crowdGain.connect(master);
    src.start();
    applySettings();
  }

  function applySettings() {
    if (!ctx) return;
    const s = HL.Save.get().settings;
    master.gain.value = s.volume;
  }

  let crowdOn = false;
  function setCrowd(on) { crowdOn = on; }

  function update(dt) {
    if (!ctx) return;
    crowdExcite = Math.max(0, crowdExcite - dt * 0.35);
    const s = HL.Save.get().settings;
    const target = crowdOn ? (0.05 + crowdExcite * 0.25) * s.crowd : 0;
    crowdGain.gain.value += (target - crowdGain.gain.value) * Math.min(1, dt * 4);
    crowdFilter.frequency.value = 600 + crowdExcite * 700;
  }

  function cheer(amount) { crowdExcite = Math.min(1.5, crowdExcite + amount); }

  function tone(freq, dur, type, vol, slide) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  }

  function noise(dur, freq, q, vol, type) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const s = ctx.createBufferSource(); s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  return {
    init, applySettings, setCrowd, update, cheer,
    dribble: () => { tone(90, 0.12, 'sine', 0.5, 45); noise(0.05, 1800, 1, 0.15); },
    swish: () => noise(0.35, 4000, 0.8, 0.35, 'highpass'),
    rim: () => { tone(420, 0.35, 'triangle', 0.25, 380); tone(910, 0.2, 'square', 0.05); noise(0.1, 2500, 2, 0.2); },
    board: () => { tone(160, 0.18, 'square', 0.12, 120); noise(0.12, 900, 1, 0.3); },
    dunk: () => { tone(200, 0.3, 'square', 0.18, 90); noise(0.4, 600, 0.7, 0.5); },
    whistle: () => { tone(2900, 0.45, 'sine', 0.18); tone(3050, 0.45, 'sine', 0.1); },
    buzzer: () => { tone(220, 1.1, 'sawtooth', 0.16); tone(223, 1.1, 'square', 0.08); },
    click: () => tone(1200, 0.05, 'square', 0.06),
    hover: () => tone(800, 0.03, 'sine', 0.04),
    coin: () => { tone(988, 0.08, 'square', 0.08); setTimeout(() => tone(1319, 0.25, 'square', 0.08), 80); },
    meterGreen: () => tone(1500, 0.12, 'sine', 0.15),
    steal: () => noise(0.12, 3000, 1.5, 0.25),
    sneaker: () => tone(1800 + Math.random() * 600, 0.06, 'sine', 0.025, 2600),
  };
})();
