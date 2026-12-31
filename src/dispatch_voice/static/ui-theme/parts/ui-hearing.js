/* GENERATED part ui-hearing.js: ThemeForge 2.6.3, drop-in bundle (ui-theme/).
   https://github.com/LaserLloyd/ThemeForge . Do not edit this copy: update the whole
   folder (python ui-theme/update.py) and keep app styles in the app.
   body sha256: cec2e6fd0fdf14e7 */
/* ui-hearing.js: mouth shapes heard in a voice by a small network, for speech that comes without times (optional
   part of ThemeForge; needs ui-stage.js, and the folder vendor/viseme-model on your server).
   Directions: docs/parts/hearing.md

     const ears = UIComponents.hearing({ from: '/static/viseme-model/' });
     bot.say({ visemes: await ears.hear(clip) }, () => player.currentTime * 1000);      // a finished clip: best
     bot.lips(ears);                                                                      // or a voice as it comes

   The network is a library of its own (InterviewFlowAI, MIT) and stays in that folder. It runs in a worker: this same file, started again. */
(function (global) {
  'use strict';

  /* ---- Away from the page ----
     In the audio thread this file only collects the sound, a hundredth of a second at a time, and hands it to the worker, where the network runs.
     So the page never waits for it, and a slow device drops mouths and not sound. */

  function collector() {
    registerProcessor('ui-hearing', class extends AudioWorkletProcessor {
      constructor() { super(); this.to = null; this.have = []; this.count = 0; this.port.onmessage = (e) => { if (e.data.port) this.to = e.data.port; if (e.data.end) { this.over = true; if (this.to) this.to.close(); } }; }
      process([input]) {
        if (this.over) return false; const n = input[0] ? input[0].length : 128, block = new Float32Array(n); input.forEach((c) => { for (let i = 0; i < n; i++) block[i] += c[i] / input.length; });
        if (!this.count) this.from = currentTime; this.have.push(block); this.count += n;
        if (this.count >= sampleRate / 100 && this.to) { const all = new Float32Array(this.count); let at = 0; this.have.forEach((b) => { all.set(b, at); at += b.length; }); this.to.postMessage({ sound: all, at: this.from }, [all.buffer]); this.have = []; this.count = 0; } return true;
      }
    });
  }

  /* The worker: { model, code } once, then { clip, rate, id } for a finished one, { port, rate } for a voice as it comes. */
  function serve(self) {
    let model = null; const waits = [];
    const quiet = (sound, rate) => {
      /* Where nothing is heard for a while the mouth is shut, whatever the network makes of the noise. */
      const n = Math.round(rate / 100), loud = []; for (let i = 0; i + n <= sound.length; i += n) { let sum = 0; for (let j = 0; j < n; j++) sum += sound[i + j] ** 2; loud.push(Math.sqrt(sum / n)); }
      const top = loud.slice().sort((a, b) => a - b)[Math.floor(loud.length * .95)] || 0, out = []; let from = -1; loud.concat(1).forEach((v, i) => { if (v < top * .03 + 1e-5) { if (from < 0) from = i; } else { if (from >= 0 && i - from >= 16) out.push([from * 10 + 20, i * 10 - 30]); from = -1; } }); return out;
    };
    const work = ({ clip, rate, id, port }) => {
      if (clip) {
        const got = [], ear = self.visemeNetwork.earOf(model, rate, (v, ms) => got.push([Math.round(ms), v])); for (let i = 0; i < clip.length; i += 4096) ear.push(clip.subarray(i, i + 4096)); ear.flush();
        const gaps = quiet(clip, rate), out = got.filter(([t]) => !gaps.some(([a, b]) => t >= a && t < b)); gaps.forEach(([a, b]) => { const after = got.filter(([t]) => t <= b).pop(); out.push([a, 0]); if (after && !out.some(([t]) => t >= b && t < b + 40)) out.push([b, after[1]]); }); out.sort((a, b) => a[0] - b[0]);
        out.push([Math.round(clip.length / rate * 1000), 0]); self.postMessage({ id, visemes: out }); return;
      }
      let ear = null, from = 0, expected = 0; port.onmessage = ({ data: { sound, at } }) => {
        if (!ear || Math.abs(at - expected) > .05) { from = at; ear = self.visemeNetwork.earOf(model, rate, (v, ms) => self.postMessage({ id, viseme: v, at: from + ms / 1000 })); } expected = at + sound.length / rate; ear.push(sound);
      };
    };
    self.onmessage = ({ data }) => { if (data.model) { try { self.importScripts(data.code); model = self.visemeNetwork.modelOf(data.model); } catch (e) { self.postMessage({ fault: String(e.message) }); return; } self.postMessage({ ready: true }); waits.splice(0).forEach(work); } else if (model) work(data); else waits.push(data); };
  }

  if (typeof registerProcessor === 'function') { collector(); return; }
  if (typeof document === 'undefined' && typeof global.importScripts === 'function') { serve(global); return; }

  /* ---- On the page ---- */
  const UI = global.UIComponents, doc = global.document;
  if (!UI || !UI.stage) { global.console.error('ui-hearing.js needs ui-stage.js of the same release before it'); return; }
  if (UI.hearing) return;

  const FILE = 'viseme-model.bin', CODE = 'network.js', here = doc.currentScript && doc.currentScript.src;
  /* early: s a mouth is shown before its sound leaves the speaker. pause: s after which a mouth that was heard no longer counts. */
  const FEEL = { early: .06, pause: .6 };

  /* hearing({ from, late, script }): from is the address of the folder vendor/viseme-model; late: s by which your speakers are behind the voice
     you hand over (a DelayNode of 0.06 makes the live mouth right far more often); script: the address of this file, when a bundler hides it. */
  function hearing(options = {}) {
    if (!options.from) throw new Error('hearing needs from: the address of the folder vendor/viseme-model on your server');
    const base = new URL(String(options.from).replace(/\/*$/, '/'), doc.baseURI).href, script = options.script || here, late = Number(options.late) || 0; let worker = null, count = 0, node = null, ctx = null, tap = null, turn = 0, heard = [], now = null; const asks = new Map();
    const me = { on: false, why: '', ready: null, hear, open, read, close, destroy };

    /* The worker and the model, once, at the first use. What fails is forgotten, so that a later call tries again. */
    let started = null;
    const start = () => started || (started = (async () => {
      const file = await global.fetch(base + FILE); if (!file.ok) throw new Error(FILE + ' could not be loaded (' + file.status + ')'); const model = await file.arrayBuffer(); if (!script) throw new Error('hearing needs script: the address of ui-hearing.js');
      const w = worker = new global.Worker(script); await new Promise((ok, no) => {
        w.onerror = (e) => { no(new Error(e.message || 'the worker could not start')); lost(new Error('the worker stopped')); };
        w.onmessage = ({ data }) => { if (data.ready) ok(); else if (data.fault) no(new Error(data.fault)); else if (data.visemes) { const a = asks.get(data.id); asks.delete(data.id); if (a) a[0](data.visemes); } else if (data.id === turn) heard.push(data); }; w.postMessage({ model, code: base + CODE }, [model]);
      });
    })().catch((e) => { started = null; if (worker) worker.terminate(); worker = null; throw e; }));
    const lost = (e) => { asks.forEach(([, no]) => no(e)); asks.clear(); me.on = false; me.why = e.message; started = null; worker = null; };

    /* A finished clip, an AudioBuffer or the bytes of a file, heard through before it plays → [[ms, number]], for say({ visemes }). */
    async function hear(clip) {
      let buffer = clip; if (clip instanceof global.Blob) buffer = await clip.arrayBuffer(); if (buffer instanceof ArrayBuffer) buffer = await new global.OfflineAudioContext(1, 1, 16000).decodeAudioData(buffer.slice(0));
      const all = new Float32Array(buffer.length); for (let c = 0; c < buffer.numberOfChannels; c++) { const from = buffer.getChannelData(c); for (let i = 0; i < all.length; i++) all[i] += from[i] / buffer.numberOfChannels; }
      await start(); return new Promise((ok, no) => { const id = 'clip' + ++count; asks.set(id, [ok, no]); worker.postMessage({ clip: all, rate: buffer.sampleRate, id }, [all.buffer]); });
    }

    /* The three calls of a reader for bot.lips(). Without worklets, or without the file, read() knows nothing and the mouth follows loudness. */
    function open(next) {
      close(); node = next; ctx = next.context; const mine = turn, c = ctx; me.why = '';
      me.ready = (async () => {
        if (!c.audioWorklet) throw new Error('it needs https or localhost, and a browser with audio worklets'); if (!loaded.has(c)) loaded.set(c, c.audioWorklet.addModule(script).catch((e) => { loaded.delete(c); throw e; })); await Promise.all([start(), loaded.get(c)]); if (mine !== turn) return false;
        const pipe = new global.MessageChannel(); tap = new global.AudioWorkletNode(c, 'ui-hearing', { numberOfOutputs: 0 }); tap.port.postMessage({ port: pipe.port1 }, [pipe.port1]); worker.postMessage({ port: pipe.port2, rate: c.sampleRate, id: mine }, [pipe.port2]); node.connect(tap); me.on = true; return true;
      })().catch((e) => { if (mine === turn) { me.why = String((e && e.message) || e); global.console.warn('hearing: ' + me.why + '. The mouth follows loudness.'); } return false; });
    }
    function read() {
      if (!me.on || /suspended|interrupted/.test(ctx.state)) return null; const t = ctx.currentTime; while (heard.length && heard[0].at + late - FEEL.early <= t) now = heard.shift();
      return now && t - now.at - late < FEEL.pause ? now.viseme : null;
    }
    function close() { turn++; if (tap) { try { node.disconnect(tap); } catch (e) { /* gone already */ } tap.port.postMessage({ end: true }); } tap = node = null; heard = []; now = null; me.on = false; }
    function destroy() { close(); if (worker) worker.terminate(); lost(new Error('hearing was ended')); }
    return me;
  }
  const loaded = new WeakMap();

  UI.hearing = Object.assign(hearing, { create: hearing, files: [FILE, CODE], feel: FEEL });

  UI.part('hearing', /*@version*/'2.6.3', false);
})(typeof window !== 'undefined' ? window : globalThis);
