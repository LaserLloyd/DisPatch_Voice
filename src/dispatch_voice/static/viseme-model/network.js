/* The viseme network of talking-avatar in plain JavaScript, for a worker.
   Rewritten from https://github.com/interviewflowai/talking-avatar (commit 489c0b8): src/visemeModel.ts, src/resampler.ts, src/visemeDetector.ts.
   MIT License, Copyright (c) 2026 InterviewFlowAI (https://interviewflowai.com); the text is in LICENSE beside this file.
   Changed: no types, no classes; the buffers are rings, and only the part of a filter that is not zero is multiplied. It answers as the original
   does on all 298 frames of the original's own test. */
(function (global) {
'use strict';

/* The file: how long its head is, the head as JSON, the numbers. */
function modelOf(buffer) {
  const long = new DataView(buffer).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, long))), t = {};
  head.tensors.forEach(({ name, shape, offset }) => { t[name] = new Float32Array(buffer, 4 + long + offset * 4, shape.reduce((a, b) => a * b, 1)); }); return Object.assign({}, head, { t });
}

/* Any rate to that of the model, as the sound comes: push(samples) → the new samples. */
function resamplerOf(from, to) {
  const PHASES = 128, step = from / to, cut = .9 * Math.min(from, to) / 2 / from, half = Math.ceil(12 / (2 * cut));
  const kernels = Array.from({ length: PHASES }, (_, p) => Float32Array.from({ length: 2 * half }, (_, i) => { const d = i - half + 1 - p / PHASES, x = 2 * cut * d; return 2 * cut * (x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x)) * (.42 + .5 * Math.cos(Math.PI * d / half) + .08 * Math.cos(2 * Math.PI * d / half)); }));
  let kept = new Float32Array(half - 1), at = half - 1;
  return (samples) => {
    const all = new Float32Array(kept.length + samples.length), out = []; all.set(kept); all.set(samples, kept.length);
    for (;;) { let base = Math.floor(at), phase = Math.round((at - base) * PHASES); if (phase === PHASES) { base++; phase = 0; } if (base + half >= all.length) break; const k = kernels[phase], first = base - half + 1; let sum = 0; for (let i = 0; i < k.length; i++) sum += k[i] * all[first + i]; out.push(sum); at += step; }
    const keep = Math.max(0, Math.floor(at) - half + 1); kept = all.slice(keep); at -= keep; return Float32Array.from(out);
  };
}

/* Which numbers of a spectrum each of the model's bands is made of. */
function bandsOf({ SR, NFFT, N_MELS, FMIN, FMAX }) {
  const mel = (f) => 2595 * Math.log10(1 + f / 700), hz = (m) => 700 * (10 ** (m / 2595) - 1), step = (mel(FMAX) - mel(FMIN)) / (N_MELS + 1), edge = (i) => hz(mel(FMIN) + step * i);
  return Array.from({ length: N_MELS }, (_, m) => { const a = edge(m), b = edge(m + 1), c = edge(m + 2), w = []; let from = -1; for (let k = 0; k <= NFFT / 2; k++) { const f = k * SR / NFFT, v = Math.max(0, Math.min((f - a) / (b - a), (c - f) / (c - b))); if (v > 0) { if (from < 0) from = k; w.push(v); } } return { from: Math.max(0, from), w: Float32Array.from(w) }; });
}

function fourierOf(n) {
  const co = new Float64Array(n / 2), si = new Float64Array(n / 2), turn = new Uint16Array(n); for (let k = 0; k < n / 2; k++) { co[k] = Math.cos(2 * Math.PI * k / n); si[k] = -Math.sin(2 * Math.PI * k / n); } for (let i = 1, j = 0; i < n; i++) { let bit = n >> 1; for (; j & bit; bit >>= 1) j ^= bit; j ^= bit; turn[i] = j; }
  return (re, im) => {
    for (let i = 1; i < n; i++) { const j = turn[i]; if (i < j) { const r = re[i], m = im[i]; re[i] = re[j]; im[i] = im[j]; re[j] = r; im[j] = m; } }
    for (let len = 2; len <= n; len <<= 1) for (let i = 0, half = len / 2, jump = n / len; i < n; i += len) for (let k = 0; k < half; k++) { const a = i + k, b = a + half, c = co[k * jump], s = si[k * jump], r = re[b] * c - im[b] * s, m = re[b] * s + im[b] * c; re[b] = re[a] - r; im[b] = im[a] - m; re[a] += r; im[a] += m; }
  };
}

/* streamOf(model): push(samples at the model's rate, tell): tell(number of the mouth) for each hundredth of a second. */
function streamOf(m) {
  const { WIN, HOP, NFFT, N_MELS, LOG_FLOOR, channels: C, kernel: K, dilations, classes, t } = m, window = Float32Array.from({ length: WIN }, (_, n) => .5 - .5 * Math.cos(2 * Math.PI * n / WIN)), bands = bandsOf(m), fourier = fourierOf(NFFT), ring = new Float32Array(WIN), re = new Float64Array(NFFT), im = new Float64Array(NFFT), mel = new Float32Array(N_MELS), out = new Float32Array(classes);
  const past = dilations.map((d) => ({ long: (K - 1) * d + 1, at: 0, x: new Float32Array(((K - 1) * d + 1) * C) })); let x = new Float32Array(C), y = new Float32Array(C), end = 0, filled = 0, since = 0;
  /* y += W x, for the inputs that are K - 1 - tap steps back. */
  const add = (y, W, x, from, outs, ins, taps, tap) => { for (let o = 0; o < outs; o++) { let sum = 0; for (let i = 0, w = o * ins * taps + tap; i < ins; i++, w += taps) sum += W[w] * x[from + i]; y[o] += sum; } };
  const step = () => {
    re.fill(0); im.fill(0); for (let n = 0; n < WIN; n++) re[n] = ring[(end + n) % WIN] * window[n]; fourier(re, im);
    for (let b = 0; b < N_MELS; b++) { const { from, w } = bands[b]; let sum = 0; for (let k = 0; k < w.length; k++) sum += w[k] * (re[from + k] ** 2 + im[from + k] ** 2); mel[b] = (Math.log(sum + LOG_FLOOR) - t.mean[b]) / t.std[b]; }
    x.set(t['inp.bias']); add(x, t['inp.weight'], mel, 0, C, N_MELS, 1, 0);
    dilations.forEach((d, l) => { const h = past[l], W = t[`blocks.${l}.weight`]; h.at = (h.at + 1) % h.long; h.x.set(x, h.at * C); y.set(t[`blocks.${l}.bias`]); for (let k = 0; k < K; k++) add(y, W, h.x, (h.at - (K - 1 - k) * d + h.long) % h.long * C, C, C, K, k); for (let c = 0; c < C; c++) y[c] = x[c] + Math.max(0, y[c]); const z = x; x = y; y = z; });
    out.set(t['out.bias']); add(out, t['out.weight'], x, 0, classes, C, 1, 0); let best = 0; for (let c = 1; c < classes; c++) if (out[c] > out[best]) best = c; return best;
  };
  return (samples, tell) => { for (let i = 0; i < samples.length; i++) { ring[end] = samples[i]; end = (end + 1) % WIN; filled = Math.min(WIN, filled + 1); since++; if (filled === WIN && since >= HOP) { since = 0; tell(step()); } } };
}

/* earOf(model, rate, tell): push(samples) and flush(); tell(number, ms since the first sample) when the mouth changes. One frame alone is taken for
   a slip, except lips that open after silence: of those only the opening can be heard. */
function earOf(m, rate, tell) {
  const LEAST = 2, SILENT = 0, LIPS = 21, to = resamplerOf(rate, m.SR), stream = streamOf(m); let frames = 0, last = -1, next = -1, run = 0;
  const frame = (v) => {
    if (++frames <= m.lookahead) return; run = v === next ? run + 1 : 1; next = v; if (v === last || (run < LEAST && !(v === LIPS && last === SILENT))) return; last = v;
    tell(v, ((frames - run - m.lookahead) * m.HOP + m.WIN / 2) / m.SR * 1000);
  };
  const push = (samples) => stream(to(samples), frame); return { push, frame, flush: () => push(new Float32Array(Math.ceil(((m.lookahead + LEAST) * m.HOP + m.WIN) * rate / m.SR) + 64)) };
}

global.visemeNetwork = { modelOf, earOf };
})(self);
