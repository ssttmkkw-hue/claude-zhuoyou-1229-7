/* 全部音效由 WebAudio 实时合成（自制，无外部素材）。首个用户手势后启用；主音量、音效、环境三路独立。 */
(function (g) {
  'use strict';
  const STD = g.STD;
  const MAX_VOICES = 14, HARD_VOICES = 30;   /* 普通音效 14 路封顶；命中与破甲可以越过，但总数不超过 30 路 */
  let ctx = null, master = null, sfx = null, amb = null, noiseBuf = null, ambNode = null;
  const live = new Set();
  const last = {};
  const vol = { master: 0.8, sfx: 0.9, amb: 0.5 };
  let muted = false;

  function now() { return ctx.currentTime; }
  function track(node, stopAt) {
    live.add(node);
    node.onended = () => live.delete(node);
    node.stop(stopAt);
  }
  function env(gainNode, t0, peak, dur, attack) {
    const gp = gainNode.gain;
    gp.setValueAtTime(0.0001, t0);
    gp.linearRampToValueAtTime(peak, t0 + (attack || 0.004));
    gp.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }
  function tone(type, f0, f1, dur, peak, delay, attack) {
    const t0 = now() + (delay || 0), o = ctx.createOscillator(), gn = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    env(gn, t0, peak, dur, attack); o.connect(gn); gn.connect(sfx); o.start(t0); track(o, t0 + dur + 0.03);
  }
  function noise(ftype, f0, f1, q, dur, peak, delay, attack) {
    const t0 = now() + (delay || 0), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = ftype; f.Q.value = q || 0.8; f.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    env(gn, t0, peak, dur, attack); s.connect(f); f.connect(gn); gn.connect(sfx); s.start(t0, Math.random() * 0.8); track(s, t0 + dur + 0.03);
  }

  const SOUNDS = {
    hover() { noise('bandpass', 3200, 3200, 3, 0.03, 0.05); },
    select() { tone('sine', 520, 660, 0.07, 0.1); },
    pick() { tone('sine', 300, 430, 0.08, 0.13); noise('highpass', 2500, 2500, 1, 0.03, 0.04); },
    drop() { noise('lowpass', 520, 260, 1, 0.08, 0.3); tone('sine', 150, 88, 0.13, 0.32); },
    coin() { tone('triangle', 1568, 1568, 0.1, 0.13); tone('triangle', 2093, 2093, 0.17, 0.13, 0.07); tone('sine', 3136, 3136, 0.12, 0.04, 0.07); },
    error() { tone('triangle', 196, 170, 0.09, 0.16); tone('triangle', 165, 140, 0.12, 0.16, 0.11); },
    horn() { tone('sawtooth', 98, 98, 0.75, 0.07, 0, 0.09); tone('sine', 49, 49, 0.8, 0.22, 0, 0.09); tone('sawtooth', 147, 147, 0.6, 0.035, 0.12, 0.09); },
    whoosh() { noise('bandpass', 260, 900, 1.2, 0.95, 0.16, 0, 0.3); },
    windup() { noise('bandpass', 700, 1700, 2, 0.12, 0.06, 0, 0.05); },
    /* 轻击：低沉铜板闷响 */
    hit() { tone('sine', 118, 58, 0.14, 0.55); noise('bandpass', 1700, 1100, 2.2, 0.07, 0.32); tone('triangle', 640, 520, 0.06, 0.09); },
    /* 破甲：高频釉面碎裂 + 短低频 */
    shatter() {
      noise('highpass', 3600, 2600, 0.7, 0.24, 0.34);
      for (let i = 0; i < 6; i++) tone('sine', 2200 + Math.random() * 3200, 0, 0.06 + Math.random() * 0.12, 0.07, Math.random() * 0.1);
      tone('sine', 150, 72, 0.15, 0.36);
    },
    exit() { noise('bandpass', 950, 190, 1, 0.38, 0.17, 0, 0.04); tone('sine', 330, 105, 0.32, 0.1); },
    win() { [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => tone('triangle', f, f, 0.3, 0.12, i * 0.11)); },
    lose() { [392, 329.63, 261.63].forEach((f, i) => tone('triangle', f, f, 0.34, 0.12, i * 0.14)); },
    reset() { tone('sine', 660, 330, 0.13, 0.09); },
    /* 升降机换货：链条滑动 + 落位 */
    refresh() { noise('bandpass', 1400, 500, 2.5, 0.2, 0.14); tone('sine', 220, 150, 0.12, 0.14, 0.16); },
    freeze() { tone('sine', 1760, 1320, 0.18, 0.08); tone('triangle', 2640, 2640, 0.1, 0.05, 0.05); noise('highpass', 5200, 5200, 1, 0.07, 0.05); },
    upgrade() { [392, 523.25, 783.99].forEach((f, i) => tone('triangle', f, f, 0.22, 0.11, i * 0.08)); tone('sine', 98, 98, 0.4, 0.2); },
    merge() { [659.25, 880, 1318.5].forEach((f, i) => tone('triangle', f, f, 0.26, 0.11, i * 0.07)); noise('highpass', 4200, 6000, 1, 0.2, 0.05, 0.1); },
    /* 航线触发：两声上行的风铃 */
    route() { tone('sine', 783.99, 1174.7, 0.16, 0.09); tone('triangle', 1568, 1568, 0.12, 0.05, 0.08); noise('bandpass', 2400, 3600, 2, 0.14, 0.04); },
    trigger() { tone('triangle', 880, 990, 0.08, 0.07); },
    buff() { tone('sine', 587.33, 880, 0.14, 0.09); },
    glaze() { tone('sine', 1396.9, 2093, 0.16, 0.08); noise('highpass', 4800, 4800, 1, 0.06, 0.04); },
    summon() { tone('sine', 196, 392, 0.12, 0.16); noise('bandpass', 900, 1800, 1.5, 0.1, 0.08); }
  };

  function applyVol() {
    if (!ctx) return;
    master.gain.value = muted ? 0 : vol.master; sfx.gain.value = vol.sfx; amb.gain.value = vol.amb * 0.5;
  }

  const Audio = {
    vol,
    get ready() { return !!ctx && ctx.state === 'running'; },
    /* 必须在用户手势回调里调用 */
    unlock() {
      const AC = g.AudioContext || g.webkitAudioContext;
      if (!AC) return false;
      if (!ctx) {
        try {
          ctx = new AC();
          master = ctx.createGain(); sfx = ctx.createGain(); amb = ctx.createGain();
          sfx.connect(master); amb.connect(master); master.connect(ctx.destination);
          noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
          const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
          applyVol(); Audio.startAmbience();
        } catch (e) { ctx = null; return false; }
      }
      if (ctx.state === 'suspended' && !Audio.paused) ctx.resume();
      return true;
    },
    startAmbience() {
      if (!ctx || ambNode) return;
      /* 高空风声：低通噪声 + 缓慢起伏 */
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), gn = ctx.createGain(), lfo = ctx.createOscillator(), lg = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; f.Q.value = 0.4; gn.gain.value = 0.2;
      lfo.frequency.value = 0.13; lg.gain.value = 0.09; lfo.connect(lg); lg.connect(gn.gain);
      s.connect(f); f.connect(gn); gn.connect(amb); s.start(); lfo.start(); ambNode = s;
    },
    play(name) {
      if (!ctx || ctx.state !== 'running' || muted || !SOUNDS[name]) return false;
      const t = ctx.currentTime;
      if (last[name] != null && t - last[name] < 0.04) return false;   /* 防叠音 */
      if (live.size >= HARD_VOICES || (live.size >= MAX_VOICES && name !== 'hit' && name !== 'shatter')) return false;
      last[name] = t; SOUNDS[name](); return true;
    },
    stopAll() { live.forEach((n) => { try { n.onended = null; n.stop(); } catch (e) { /* 已停止 */ } }); live.clear(); for (const k in last) delete last[k]; },
    setVol(ch, v) { vol[ch] = STD.clamp(v, 0, 1); applyVol(); },
    setMuted(m) { muted = !!m; applyVol(); },
    paused: false,
    pause(p) { Audio.paused = p; if (!ctx) return; if (p) ctx.suspend(); else ctx.resume(); },
    voices() { return live.size; }
  };
  STD.Audio = Audio;
})(window);
