/* GENERATED part ui-stage.js: CoreForge 3.0.0, drop-in bundle (ui-theme/).
   https://github.com/LaserLloyd/CoreForge . Do not edit this copy: update the whole
   folder (python ui-theme/update.py) and keep app styles in the app.
   body sha256: 14297eeef6258477 */
/* ui-stage.js: a character in a circle that waits, listens, thinks and talks: from a picture and a
   sound alone, or from a rig drawn in layers (optional part of CoreForge; needs ui-components.js).
   Directions: docs/parts/stage.md. The rig format: docs/RIGS.md

     const bot = UIComponents.stage(host, { avatar: rigOrPicture, audio: player });   // this much is enough
     bot.state('thinking');  bot.mood('happy');  bot.play('nod');                       // more when you have it
*/
(function (global) {
  'use strict';
  const UI = global.UIComponents;
  if (!UI || !UI.node) { global.console.error('ui-stage.js needs ui-components.js of the same release before it'); return; }
  if (UI.stage) return;
  const doc = global.document;
  const { node, t } = UI;
  const { PI, abs, min, max, sin, cos, round, floor, exp, sqrt } = Math;
  const clamp = (v, lo = 0, hi = 1) => (v > lo ? (v < hi ? v : hi) : lo);
  const num = (v, or = 0) => (typeof v === 'number' && v - v === 0 ? v : or);
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const plain = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

  /* Every number that decides how it moves. Seconds, unless it says otherwise. */
  const FEEL = {
    snap: [.2, .3], softer: 2.3, dip: .05, over: 1.35, hold: [2, 8], head: [3.1, 7.7], body: [5, 7.9], extra: [7, 17], scene: [18, 42],
    blink: { shut: .07, stay: .04, open: .11, every: [2, 6], twice: .15 }, breath: [3.2, 4.8],
    mouthHold: .083, voiceLost: .24, leaveTalking: 2, afterStop: .12, between: 3.5, failed: 4, minMouth: 12, minView: 1 / .45
  };

  /* ---- The package: checked whole before anything of it is used ---- */

  const FORMAT = 'forge-rig', VERSION = 1;
  const MAX = { text: 12e6, parts: 160, shapes: 1500, path: 20000, images: 60, clips: 200, keys: 4000, rows: 512, dots: 64e6 };
  /* What turns an older package into the next version: MIGRATE[1] = (rig) => rig as version 2. */
  const MIGRATE = {};
  const SHAPES = ['closed', 'smile', 'frown', 'small', 'open', 'wide', 'round', 'teeth'];
  /* Other pictures of a head that is bent, by what they show. */
  const TAKES = { mouth: SHAPES.filter((k) => k !== 'closed').concat('soft'), eyes: ['shut', 'half'], looks: ['happy', 'laugh', 'relaxed', 'sad', 'concerned', 'surprised', 'angry'], turns: ['left', 'right'] };
  const MOVES = ['x', 'y', 'rotate', 'scaleX', 'scaleY', 'skewX', 'opacity'];
  const LIMIT = { x: .3, y: .3, rotate: 60, scaleX: .6, scaleY: .95, skewX: 20, opacity: 1 };

  /* check(rig): a clean copy and what was wrong with it. Throws when nothing can be shown.
     What it does not know stays in the copy, so an older kit does not eat a newer tool's work. */
  /* What went wrong, with a short word for the app beside the text for its log. */
  const flaw = (word, text) => Object.assign(new Error(text), { word });
  const wordOf = (e, where) => (e && e.word) || (where === 'drawing' ? 'drawing' : e instanceof TypeError ? 'load' : 'format');

  /* check(rig, { dataOnly }): dataOnly takes only pictures that are in the package itself, for one that came from a person. */
  function check(raw, more = {}) {
    const base = typeof more === 'string' ? more : '', dataOnly = plain(more) && !!more.dataOnly;
    if (!plain(raw) || raw.format !== FORMAT) throw new Error('not a character package');
    const text = JSON.stringify(raw);
    if (text.length > MAX.text) throw flaw('large', 'the package is too large');
    let rig = JSON.parse(text), notes = [];
    const from = num(rig.version, 1);
    if (!(from >= 1) || from % 1) throw flaw('version', 'the package has no version');
    if (from > VERSION) throw flaw('version', 'the package needs a newer CoreForge (version ' + from + ')');
    for (let v = from; v < VERSION; v++) if (MIGRATE[v]) rig = MIGRATE[v](rig);
    rig.version = VERSION;
    const size = Array.isArray(rig.size) ? rig.size.map((n) => num(n)) : [];
    if (!(size[0] > 0 && size[1] > 0 && size[0] <= 8192 && size[1] <= 8192)) throw new Error('the package has no size');
    rig.size = size; const big = max(size[0], size[1]);
    if (!Array.isArray(rig.parts) || !rig.parts.length) throw new Error('the package has no parts');
    if (rig.parts.length > MAX.parts) throw flaw('large', 'the package has too many parts');
    rig.name = String(rig.name || '').slice(0, 80);
    for (const k of ['images', 'palette', 'mouth', 'clips', 'features', 'personality']) if (!plain(rig[k])) rig[k] = {};
    const pictures = Object.keys(rig.images);
    if (pictures.length > MAX.images) throw flaw('large', 'the package has too many pictures');
    if (dataOnly && pictures.map((k) => rig.images[k]).concat(rig.still || []).some((x) => typeof x !== 'string' || !/^data:/i.test(x))) throw flaw('address', 'a picture in the package is not inside it');
    /* A sheet of frames comes after everything else and may be missing: so a bad address of one is not the end of the character. */
    const late = sheetsOf(rig); pictures.forEach((k) => { try { rig.images[k] = pictureUrl(rig.images[k], base); } catch (e) { if (!late.has(k)) throw e; delete rig.images[k]; notes.push('the picture ' + k + ' is left out'); } });

    let shapes = 0;
    const art = (a, where) => {
      if (!a) return null;
      if (Array.isArray(a.draw)) {
        a.draw = a.draw.filter((s) => plain(s) && typeof s.path === 'string' && s.path.length <= MAX.path && /^[\sMmLlHhVvCcSsQqTtAaZz0-9eE.,+-]*$/.test(s.path));
        shapes += a.draw.length; if (shapes > MAX.shapes) throw flaw('large', 'the package has too many shapes');
        return a;
      }
      if (Array.isArray(a.rows)) { a.rows = a.rows.slice(0, MAX.rows).map((r) => String(r).slice(0, MAX.rows)); a.at = pair(a.at, [0, 0]); return a; }
      if (typeof a.image === 'string' && own(rig.images, a.image)) { a.at = Array.isArray(a.at) && a.at.length === 4 ? a.at.map((n) => num(n)) : [0, 0, size[0], size[1]]; if (a.crop) a.crop = Array.isArray(a.crop) && a.crop.length === 4 ? a.crop.map((n) => num(n)) : null; if (a.face) { a.face = cleanFace(a.face, a.at[2], a.at[3], rig.images, (what) => notes.push(where + ': ' + what)); delete a.crop; if (!a.face) { delete a.face; notes.push(where + ': its face cannot be read, so it does not move'); } } return a; }
      notes.push(where + ': a drawing it cannot show'); return null;
    };
    const ids = new Set();
    rig.parts = rig.parts.filter((p, i) => {
      if (!plain(p) || typeof p.id !== 'string' || ids.has(p.id)) { notes.push('part ' + i + ' left out'); return false; }
      ids.add(p.id);
      p.tags = Array.isArray(p.tags) ? p.tags.filter((x) => typeof x === 'string') : [];
      p.pivot = pair(p.pivot, [size[0] / 2, size[1] / 2]); p.z = num(p.z, i); p.opacity = clamp(num(p.opacity, 1));
      const arts = plain(p.arts) ? p.arts : {};
      if (p.art) arts.rest = p.art;
      delete p.art; p.arts = {};
      Object.keys(arts).forEach((k) => { const a = art(arts[k], p.id + '.' + k); if (a) p.arts[k] = a; });
      if (plain(p.moves)) {
        Object.keys(p.moves).forEach((c) => {
          const m = p.moves[c], out = {};
          if (plain(m)) MOVES.forEach((k) => { if (own(m, k)) { const lim = k === 'x' || k === 'y' ? LIMIT[k] * big : LIMIT[k]; out[k] = clamp(num(m[k]), -lim, lim); } });
          p.moves[c] = out;
        });
      } else p.moves = {};
      if (plain(p.lag)) p.lag = Object.assign({}, p.lag, { hz: clamp(num(p.lag.hz, 2.4), .3, 8), damp: clamp(num(p.lag.damp, .35), .05, 1), turn: num(p.lag.turn, 1), shift: num(p.lag.shift, .6), most: clamp(num(p.lag.most, 8), 0, 40) });
      else delete p.lag;
      return true;
    });
    // A parent that is not there, or a ring of parents, hangs on nothing instead.
    const by = new Map(rig.parts.map((p) => [p.id, p]));
    rig.parts.forEach((p) => {
      if (p.parent !== undefined && !by.has(p.parent)) { notes.push(p.id + ': its parent is missing'); delete p.parent; }
      if (p.mask !== undefined && !by.has(p.mask)) delete p.mask;
      for (let q = p, n = 0; q && q.parent !== undefined; q = by.get(q.parent)) if (++n > rig.parts.length) { notes.push(p.id + ': its parents go round'); delete p.parent; break; }
    });
    if (!rig.parts.some((p) => Object.keys(p.arts).length)) throw new Error('nothing in the package can be drawn');
    const f = plain(rig.focus) ? rig.focus : {};
    rig.focus = { x: num(f.x, size[0] / 2), y: num(f.y, size[1] / 2), w: clamp(num(f.w, min(size[0], size[1])), big / 64, big * 2), face: num(f.face, 0) };
    if (rig.focus.face > 0 && rig.focus.w > rig.focus.face * FEEL.minView) { rig.focus.w = rig.focus.face * FEEL.minView; notes.push('moved closer: the face was too small to see it talk'); }
    rig.style = rig.style === 'stepped' ? 'stepped' : 'smooth'; rig.rate = clamp(num(rig.rate, 12), 6, 24); rig.pixel = rig.pixel === true;
    const clips = {};
    Object.keys(rig.clips).slice(0, MAX.clips).forEach((k) => { const c = cleanClip(rig.clips[k]); if (c) clips[k] = c; else notes.push('clip ' + k + ' left out'); });
    rig.clips = clips;
    rig.extras = (Array.isArray(rig.extras) ? rig.extras : []).filter((x) => plain(x) && typeof x.channel === 'string').slice(0, 40);
    if (rig.moods !== undefined) rig.moods = Array.isArray(rig.moods) ? rig.moods.filter((m) => typeof m === 'string') : undefined;
    return { rig, notes };
  }
  /* The pictures a character can start without: its sheets of frames. */
  function sheetsOf(rig) { const out = new Set(); (rig.parts || []).forEach((p) => { if (plain(p)) [p.art].concat(plain(p.arts) ? Object.values(p.arts) : []).forEach((a) => { if (plain(a) && plain(a.face) && plain(a.face.strips)) Object.values(a.face.strips).forEach((s) => { if (plain(s) && typeof s.sheet === 'string' && s.sheet !== a.image) out.add(s.sheet); }); }); }); return out; }
  const pair = (v, or) => (Array.isArray(v) && v.length >= 2 ? [num(v[0], or[0]), num(v[1], or[1])] : or);

  /* Where the face is on a picture, in the picture's own units (RIGS.md, "A face on a picture"). Null when it does not say enough. */
  function cleanFace(raw, w, h, images = {}, note = () => {}) {
    if (!plain(raw) || !plain(raw.head)) return null;
    const point = (v) => (Array.isArray(v) && num(v[0], NaN) === v[0] && num(v[1], NaN) === v[1] ? [clamp(v[0], -w, 2 * w), clamp(v[1], -h, 2 * h)] : null), colour = (v, or) => (typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v : or);
    const H = raw.head, head = { x: num(H.x, w / 2), y: num(H.y, h / 2), w: clamp(num(H.w, w / 2), w / 50, w * 2), h: clamp(num(H.h, h / 2), h / 50, h * 2), turn: clamp(num(H.turn), -180, 180) }, apart = (a, b) => abs(a[0] - b[0]) + abs(a[1] - b[1]) > 1;
    const eyesOf = (list) => (Array.isArray(list) ? list : []).filter(plain).map((e) => ({ from: point(e.from), to: point(e.to), up: point(e.up), down: point(e.down), iris: point(e.iris), brow: point(e.brow), lid: colour(e.lid, ''), lash: colour(e.lash, '#2a1c22') })).filter((e) => e.from && e.to && e.up && e.down && apart(e.from, e.to)).slice(0, EYES);        /* theme-lint: allow */
    const eyes = eyesOf(raw.eyes), M = plain(raw.mouth) ? raw.mouth : {}, m = { from: point(M.from), to: point(M.to), top: point(M.top), bottom: point(M.bottom), chin: point(M.chin) };
    const mouth = m.from && m.to && m.top && m.bottom && m.chin && apart(m.from, m.to) ? Object.assign(m, { nose: num(M.nose, .7), open: clamp(num(M.open, 1), .1, 2), inside: colour(M.inside, '#3a1218'), tongue: colour(M.tongue, '#b4545c'), teeth: colour(M.teeth, '') }) : null;        /* theme-lint: allow */
    const rect = (v) => (Array.isArray(v) && v.length === 4 && v.every((n) => num(n, NaN) === n) && v[2] > 0 && v[3] > 0 ? v.slice() : null);
    const bones = (Array.isArray(raw.bones) ? raw.bones : []).filter(plain).map((b) => ({ name: String(b.name || '').slice(0, 40), at: point(b.at), tip: point(b.tip), wide: num(Array.isArray(b.wide) ? b.wide[0] : b.wide), wide2: Array.isArray(b.wide) ? max(0, num(b.wide[1])) : 0, soft: max(0, num(b.soft)), piece: rect(b.piece), from: rect(b.from) || rect(b.piece), how: own(WAYS, b.how) ? b.how : 'sways', spring: cleanSpring(b.spring) })).filter((b) => b.at && b.tip && apart(b.at, b.tip)).slice(0, BONES);
    bones.forEach((b) => { const l = Math.hypot(b.tip[0] - b.at[0], b.tip[1] - b.at[1]); b.wide = clamp(b.wide || l * .4, l * .05, l * 3); });
    /* Takes: other pictures of this head. One that lacks its picture or the points it is for is left out, and the picture is bent as before. */
    const takes = { mouth: {}, eyes: {}, looks: {}, turns: {} }, given = plain(raw.takes) ? raw.takes : {}, fits = { mouth: (t) => mouth && t.mouth, eyes: (t) => eyes.length && t.eyes.length === eyes.length, looks: (t) => t.eyes.length || t.mouth, turns: (t) => t.nose || t.eyes.length };
    Object.keys(takes).forEach((kind) => { if (plain(given[kind])) Object.keys(given[kind]).forEach((name) => {
      const t = given[kind][name], at = plain(t) && Array.isArray(t.at) && t.at.length === 4 && t.at.every((n) => num(n, NaN) === n) && t.at[2] > 0 && t.at[3] > 0 ? t.at.slice() : null, q = plain(t) && plain(t.mouth) ? { from: point(t.mouth.from), to: point(t.mouth.to), top: point(t.mouth.top), bottom: point(t.mouth.bottom), chin: point(t.mouth.chin) } : {};
      const got = at && typeof t.image === 'string' && own(images, t.image) && Object.assign({}, t, { at, mouth: q.from && q.to && q.top && q.bottom && apart(q.from, q.to) ? q : null, eyes: eyesOf(t.eyes), nose: point(t.nose), head: plain(t.head) ? { x: num(t.head.x, head.x), y: num(t.head.y, head.y), w: num(t.head.w, head.w), h: num(t.head.h, head.h), turn: num(t.head.turn) } : null, amount: num(t.amount, .35) });
      if (own(TAKES, kind) && TAKES[kind].includes(name) && got && fits[kind](got)) takes[kind][name] = got; else note('the take ' + kind + '.' + name + ' is left out');
    }); });
    /* Strips: sheets of frames (docs/BETWEEN.md). One whose numbers do not fit together is left out, with the same end. */
    const strips = {}, whole = (n, most) => num(n, -1) === n && n >= 0 && n < most && n % 1 === 0; Object.keys(plain(raw.strips) ? raw.strips : {}).forEach((name) => {
      const t = raw.strips[name], four = (v, n) => Array.isArray(v) && v.length === n && v.every((x) => num(x, NaN) === x), count = plain(t) ? num(t.count) : 0, keys = {}; if (plain(t) && plain(t.keys)) Object.keys(t.keys).forEach((k) => { if (whole(t.keys[k], count)) keys[k] = t.keys[k]; });
      const ways = plain(t) && Array.isArray(t.ways) ? t.ways.filter((x) => Array.isArray(x) && Array.isArray(x[2]) && x[2].length > 1 && x[2].every((n) => whole(n, count))) : [], links = plain(t) && Array.isArray(t.links) ? t.links.filter((x) => Array.isArray(x) && whole(x[0], count) && whole(x[1], count)) : [];
      const needs = name === 'mouth' ? ['shut'] : name === 'lids' ? ['up', 'down'] : name === 'turn' ? ['front'] : TAKES.looks.includes(name) ? ['rest', name] : ['']; if (plain(t) && own(images, t.sheet) && four(t.cell, 2) && t.cell[0] > 0 && t.cell[1] > 0 && four(t.at, 4) && t.at[2] > 0 && t.at[3] > 0 && count > 1 && count < 4000 && ways.length && needs.every((k) => own(keys, k)) && (name !== 'mouth' || mouth) && (name !== 'lids' || eyes.length)) strips[name] = Object.assign({}, t, { keys, ways, links }); else note('the strip ' + name + ' is left out');
    });
    const softs = cleanSofts(raw.soft, point, images, note);
    const down = plain(raw) && Array.isArray(raw.gravity) && raw.gravity.length === 2 && raw.gravity.every((n) => num(n, NaN) === n) ? { gravity: raw.gravity.map((n) => clamp(n, -4, 4)) } : {};
    return { ...down, bones, soft: softs, pieces: typeof raw.pieces === 'string' && own(images, raw.pieces) ? raw.pieces : '', takes, strips, speaks: /^(still|bent)$/.test(raw.speaks) ? raw.speaks : '', drawn: raw.drawn === true, keep: typeof raw.keep === 'string' ? raw.keep : '', keeps: (Array.isArray(raw.keeps) ? raw.keeps : []).filter((k) => Array.isArray(k) && k.length === 3 && k.every((x) => num(x, NaN) === x)), head, neck: point(raw.neck) || [head.x, head.y + head.h * .6], eyes, mouth };
  }

  /* Pictures are raster data in the package, or files beside it. Nothing is asked of another site. */
  function pictureUrl(src, base) {
    if (typeof src !== 'string') throw flaw('address', 'a picture in the package has no address');
    if (/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/=\s]+$/i.test(src)) return src;
    let url, home; try { home = new URL(base || doc.baseURI, doc.baseURI); url = new URL(src, home); } catch (e) { throw flaw('address', 'a picture in the package has a bad address'); }
    if (/^(data|javascript|blob):/i.test(src) || url.origin !== home.origin || !/^(https?|file):$/.test(url.protocol)) throw flaw('address', 'a picture in the package is on another site');
    return url.href;
  }

  /* A clip is data: { length, tracks: { channel: [[ms, value, ease]] }, swap, hide, order, mask: { tag: [[ms, value]] }, marks: [[ms, name]] }. */
  function cleanClip(c) {
    if (!plain(c) || !(num(c.length) > 0)) return null;
    const keys = (list, value) => (Array.isArray(list) ? list.filter((k) => Array.isArray(k) && num(k[0], NaN) >= 0 && value(k[1])).slice(0, MAX.keys).sort((a, b) => a[0] - b[0]) : []);
    const map = (o, value) => { const out = {}; if (plain(o)) Object.keys(o).forEach((k) => { const l = keys(o[k], value); if (l.length) out[k] = l; }); return out; };
    const name = (v) => v === null || typeof v === 'string';
    return Object.assign({}, c, {
      length: min(num(c.length), 60000), layer: String(c.layer || 'gesture'), priority: num(c.priority), tracks: map(c.tracks, (v) => num(v, NaN) === v),
      swap: map(c.swap, name), hide: map(c.hide, (v) => typeof v === 'boolean'), order: map(c.order, (v) => v === null || num(v, NaN) === v), mask: map(c.mask, name), marks: keys(c.marks, (v) => typeof v === 'string')
    });
  }

  /* A clip at a moment, added to what is there already: its values, and which drawings, order and masks it asks for. */
  function at(c, ms, m, weight = 1, side = 1, words = true) {
    Object.keys(c.tracks).forEach((x) => { const v = num(keyed(c.tracks[x], ms)) * weight * (/\.(turn|tilt|lean|x)$/.test(x) ? side : 1); m.ch[x] = (m.ch[x] || 0) + v; });
    if (words) [[c.swap, m.art], [c.hide, m.hide], [c.order, m.order], [c.mask, m.mask]].forEach(([from, to]) => Object.keys(from).forEach((x) => { const v = latest(from[x], ms); if (v !== undefined && v !== null) to[x] = v; }));
  }

  /* ---- What it knows how to do, as data. A rig can bring more of each. ---- */

  /* Head and body take their poses apart from each other: 8 by 8 makes 64 ways to stand there. */
  const H = (turn, tilt, nod) => ({ 'head.turn': turn, 'head.tilt': tilt, 'head.nod': nod });
  const B = (lean, rise, turn) => ({ 'body.lean': lean, 'body.rise': rise, 'body.turn': turn });
  const HEADS = { center: H(0, 0, 0), left: H(-.6, .12, 0), right: H(.6, -.12, 0), tiltLeft: H(-.15, -.7, .05), tiltRight: H(.15, .7, .05), down: H(.1, .15, .6), up: H(-.2, .2, -.5), near: H(.2, -.25, .25) };
  const BODIES = { rest: B(0, 0, 0), leanLeft: B(-.55, 0, -.2), leanRight: B(.55, 0, .2), tall: B(0, .6, 0), forward: B(.15, -.15, .1), slump: B(-.15, -.8, 0), turnLeft: B(.1, .1, -.7), turnRight: B(-.1, .1, .7) };

  /* For each state: the poses it takes, how large, how long it holds them, where it looks, the lids and brows. */
  const S = (heads, bodies, more) => Object.assign({ heads: heads.split(' '), bodies: bodies.split(' '), size: 1, hold: 1, gaze: 'around', lids: 0, lift: 0, tilt: 0 }, more);
  const ACTS = {
    neutral: S('center center left right tiltLeft tiltRight near', 'rest leanLeft leanRight turnLeft turnRight', {}),
    attentive: S('center tiltRight tiltLeft near', 'tall forward rest', { size: .6, gaze: 'you', lift: .15 }),
    curious: S('tiltLeft tiltRight up left right', 'tall forward leanLeft leanRight', { gaze: 'around', lift: .45, hold: .75 }),
    eager: S('center tiltLeft tiltRight up near', 'tall forward tall leanLeft leanRight', { gaze: 'you', lift: .5, hold: .55, mouth: 'smile' }),
    bored: S('down left right tiltRight tiltLeft', 'slump leanLeft slump leanRight', { gaze: 'away', lids: .28, lift: -.15, hold: 1.05 }),
    drowsy: S('down tiltLeft down tiltRight', 'slump rest', { gaze: 'down', lids: .55, lift: -.1, size: .8, hold: 1.1 }),
    asleep: S('down', 'slump', { gaze: 'down', lids: 1, hold: 3, breath: 1.5 }),
    waking: S('up center', 'tall', { gaze: 'you', lids: .12, lift: .6 }),
    listening: S('tiltLeft tiltRight near center', 'forward tall leanLeft leanRight', { gaze: 'you', lift: .3, size: .75, hold: .9 }),
    thinking: S('up tiltRight left tiltLeft right', 'rest leanRight turnLeft turnRight', { gaze: 'up', lids: .1, lift: .25, tilt: -.15, hold: .7 }),
    talking: S('center left right tiltLeft tiltRight near', 'rest tall leanLeft leanRight forward', { gaze: 'you', size: .7, lift: .1, hold: .6 }),
    working: S('down near down tiltRight', 'forward leanLeft leanRight', { gaze: 'work', lids: .12, lift: -.1, size: .8, hold: .8 }),
    error: S('tiltLeft tiltRight', 'slump rest', { gaze: 'you', lift: .35, tilt: -.7, lids: .1, mouth: 'frown', size: .7 })
  };
  const IDLE = ['neutral', 'attentive', 'curious', 'eager', 'bored', 'drowsy', 'asleep', 'waking'];
  /* Words other apps use for the same thing. A word it does not know is waiting. */
  const ALIAS = { speaking: 'talking', hearing: 'listening', transcribing: 'thinking', connecting: 'working', loading: 'working', tool: 'working', drafting: 'thinking', failed: 'error', offline: 'error', paused: 'idle', waiting: 'idle', stopped: 'idle', locked: 'idle' };
  const STATES = ['idle', 'listening', 'thinking', 'talking', 'working', 'error'];
  /* What a character does while a waiting line (the part waits) says each of its states; a state not here is working. */
  const FOLLOWS = { queued: 'idle', thinking: 'thinking', model: 'thinking', connecting: 'thinking', working: 'working', tool: 'working', searching: 'working', reading: 'working', loading: 'working', picture: 'working', saving: 'working', drafting: 'talking', speaking: 'talking', listening: 'listening', failed: 'error' };
  const WORDS = { listening: 'waitListening', thinking: 'waitThinking', talking: 'waitSpeaking', working: 'waitWorking' };
  const MOODS = {
    neutral: {}, happy: { lift: .35, mouth: 'smile', size: 1.15 }, relaxed: { lift: .05, lids: .18, mouth: 'smile', size: .8 }, sad: { lift: .25, tilt: -.9, lids: .2, nod: .3, mouth: 'frown', size: .7 },
    concerned: { lift: .35, tilt: -.65, nod: .12, mouth: 'frown', size: .7 },
    angry: { lift: -.5, tilt: 1, lids: .16, nod: .15, mouth: 'frown' }, surprised: { lift: 1, nod: -.2, mouth: 'small' }
  };
  const MOOD_ALIAS = { joy: 'happy', fun: 'happy', excited: 'happy', sorrow: 'sad', sleepy: 'relaxed', surprise: 'surprised', mad: 'angry', worried: 'concerned', sorry: 'concerned' };
  /* Answers to something that happened: a movement and a mood that goes again by itself. */
  const REACTIONS = { agree: ['agree', 'happy', 900], disagree: ['shake', 'neutral', 900], laugh: ['laugh', 'happy', 1800], surprise: ['gasp', 'surprised', 1300], celebrate: ['celebrate', 'happy', 2000], wink: ['wink', 'happy', 1100], greet: ['greet', 'happy', 1500], sympathy: ['sigh', 'concerned', 2200] };

  /* The clips every rig has. They only name channels, so a rig without that part leaves it out. */
  const CLIPS = {
    nod: { length: 620, tracks: { 'head.nod': [[0, 0], [90, -.12], [230, .65], [400, -.08], [620, 0]] } },
    shake: { length: 900, tracks: { 'head.turn': [[0, 0], [180, -.55], [420, .55], [650, -.3], [900, 0]] } },
    hop: { length: 520, tracks: { 'body.rise': [[0, 0], [90, -.5], [230, 1], [380, -.25], [520, 0]], 'brows.lift': [[0, 0], [160, .7], [520, 0]] } },
    yawn: { length: 2600, tracks: { 'head.nod': [[0, 0], [700, -.7], [1700, -.75], [2300, .15], [2600, 0]], lids: [[0, 0], [600, .8], [1800, 1], [2400, .2], [2600, 0]], 'body.rise': [[0, 0], [800, .6], [2600, 0]] }, swap: { mouth: [[500, 'small'], [800, 'open'], [1900, 'small'], [2150, null]] } },
    sigh: { length: 1700, tracks: { 'body.rise': [[0, 0], [600, .5], [1100, -.45], [1700, 0]], 'head.nod': [[0, 0], [600, -.15], [1100, .4], [1700, 0]], lids: [[600, 0], [1000, .45], [1700, 0]] }, swap: { mouth: [[950, 'small'], [1300, null]] } },
    lookAround: { length: 4200, tracks: { 'head.turn': [[0, 0], [260, -.8], [1500, -.8], [1780, .8], [3500, .8], [3780, 0]], 'eyes.x': [[0, 0], [120, -.7], [1500, -.7], [1600, .7], [3500, .7], [3600, 0]] } },
    wakeUp: { length: 900, tracks: { 'head.nod': [[0, 0], [110, .2], [300, -.45], [620, .1], [900, 0]], 'body.rise': [[0, 0], [110, -.2], [320, .6], [900, 0]] } },
    dozeOff: { length: 2400, tracks: { 'head.nod': [[0, 0], [1500, .5], [1620, -.2], [1900, 0]], lids: [[0, 0], [1400, .5], [1560, -.6], [2400, 0]] } },
    stretch: { length: 1900, tracks: { 'body.rise': [[0, 0], [250, -.2], [700, 1], [1300, 1], [1900, 0]], 'head.tilt': [[250, 0], [700, .4], [1300, .4], [1900, 0]], lids: [[300, 0], [650, .7], [1300, .7], [1600, 0]] } },
    agree: { length: 980, tracks: { 'head.nod': [[0, 0], [80, -.1], [220, .6], [380, .05], [560, .5], [760, -.05], [980, 0]] } },
    laugh: { length: 1700, tracks: { 'head.nod': [[0, 0], [200, -.45], [360, -.25], [520, -.5], [680, -.25], [840, -.45], [1000, -.2], [1700, 0]], 'body.rise': [[0, 0], [200, .5], [360, .1], [520, .5], [680, .1], [840, .4], [1000, 0]], lids: [[0, 0], [220, .55], [1100, .55], [1500, 0]] }, swap: { mouth: [[140, 'wide'], [360, 'open'], [520, 'wide'], [680, 'open'], [840, 'wide'], [1150, 'smile'], [1650, null]] } },
    gasp: { length: 1100, tracks: { 'head.nod': [[0, 0], [130, -.4], [700, -.35], [1100, 0]], 'brows.lift': [[0, 0], [110, .8], [750, .7], [1100, 0]], 'body.rise': [[0, 0], [130, .5], [800, .3], [1100, 0]] }, swap: { mouth: [[90, 'round'], [820, null]] } },
    celebrate: { length: 1500, tracks: { wave: [[0, 0], [150, 1], [300, -1], [450, 1], [600, -1], [750, 1], [950, 0]], 'body.rise': [[0, 0], [90, -.5], [250, 1], [420, -.3], [560, .9], [740, -.2], [1000, 0]], 'head.tilt': [[0, 0], [250, -.6], [560, .6], [1000, 0]], 'brows.lift': [[0, 0], [200, .7], [1100, 0]] }, swap: { mouth: [[160, 'open'], [900, 'smile'], [1450, null]] } },
    wink: { length: 620, tracks: { wink: [[0, 0], [110, 1], [330, 1], [500, 0]], 'head.tilt': [[0, 0], [140, .45], [400, .4], [620, 0]] }, swap: { mouth: [[80, 'smile'], [600, null]] } },
    greet: { length: 1200, tracks: { wave: [[0, 0], [150, 1], [320, -.6], [490, 1], [660, -.6], [830, .6], [1000, 0]], 'head.nod': [[0, 0], [150, -.35], [420, .3], [700, 0]], 'head.tilt': [[0, 0], [300, .35], [900, .3], [1200, 0]], 'brows.lift': [[0, 0], [160, .8], [500, .2], [1200, 0]] }, swap: { mouth: [[100, 'smile'], [1150, null]] } },
    notice: { length: 420, tracks: { 'head.nod': [[0, 0], [70, .12], [200, -.3], [420, 0]], 'brows.lift': [[0, 0], [140, .6], [420, 0]] } }
  };
  Object.keys(CLIPS).forEach((k) => { CLIPS[k] = cleanClip(CLIPS[k]); });
  const SCENES = { neutral: ['lookAround', 'stretch'], curious: ['lookAround'], eager: ['hop', 'nod'], bored: ['sigh', 'yawn', 'lookAround'], drowsy: ['dozeOff', 'yawn'], attentive: ['nod'] };

  /* ---- The mouth ---- */

  /* The fifteen mouth shapes speech engines name, VRM's five vowels and Azure's numbers. */
  const VISEMES = {
    sil: 'closed', PP: 'closed', FF: 'teeth', TH: 'small', DD: 'small', kk: 'small', CH: 'round', SS: 'teeth', nn: 'small', RR: 'round', aa: 'open', E: 'wide', I: 'wide', O: 'round', U: 'round',
    ih: 'wide', ou: 'round', ee: 'wide', oh: 'round'
  };
  const AZURE = ['sil', 'aa', 'aa', 'O', 'E', 'RR', 'I', 'U', 'O', 'aa', 'O', 'aa', 'kk', 'RR', 'nn', 'SS', 'CH', 'TH', 'FF', 'DD', 'kk', 'PP'];
  const LETTERS = { a: 'aa', e: 'E', i: 'I', o: 'O', u: 'U', y: 'I', w: 'U', q: 'U', m: 'PP', b: 'PP', p: 'PP', f: 'FF', v: 'FF', s: 'SS', z: 'SS', c: 'SS', x: 'SS', r: 'RR' };
  const shapeOf = (v) => { const k = typeof v === 'number' ? AZURE[v] : v; return own(VISEMES, k) ? VISEMES[k] : SHAPES.indexOf(k) >= 0 ? k : 'closed'; };
  /* The sound itself, for a picture that is bent: it tells more of them apart than there are drawings of a mouth. */
  const soundOf = (v) => { const k = typeof v === 'number' ? AZURE[v] : v; return own(VISEMES, k) || SHAPES.indexOf(k) >= 0 ? k : 'sil'; };
  /* What a rig without that mouth shows instead. */
  const INSTEAD = { closed: ['smile', 'frown'], smile: ['closed'], frown: ['closed'], small: ['open', 'wide'], open: ['wide', 'small'], wide: ['open', 'small'], round: ['small', 'open'], teeth: ['small', 'closed'] };

  /* The sounds of a word from its spelling: pairs of letters that are one sound, a silent e left out. Vowels last longer. */
  const PAIRS = { th: 'TH', sh: 'CH', ch: 'CH', ph: 'FF', wh: 'U', ck: 'kk', ng: 'nn', qu: 'U', oo: 'U', ou: 'O', ow: 'O', oa: 'O', ee: 'I', ea: 'I', ie: 'I', ai: 'E', ay: 'E', ey: 'E', er: 'RR', ir: 'RR', ur: 'RR' };
  function soundsOf(word) {
    const out = [], put = (sound, long) => { const last = out[out.length - 1], shape = shapeOf(sound); if (last && last[0] === shape && last[2] === sound) last[1] += long * .5; else out.push([shape, long, sound]); };
    const w = /[^e]e$/.test(word) && word.length > 3 && /[aeiouy].*[^aeiouy]e$/.test(word) ? word.slice(0, -1) : word;
    for (let i = 0; i < w.length; i++) {
      const two = w.slice(i, i + 2), c = w[i];
      if (own(PAIRS, two)) { put(PAIRS[two], /[aeiou]/.test(c) ? 1.7 : .9); i++; }
      else if (own(LETTERS, c)) put(LETTERS[c], /[aeiouy]/.test(c) ? 1.5 : .8);
      else put(c < '\u0250' && !(c >= '0' && c <= '9') ? (/[kghj]/.test(c) ? 'kk' : /[nl]/.test(c) ? 'nn' : 'DD') : i % 2 ? 'DD' : 'aa', 1);
    }
    return out;
  }

  /* plan({ visemes: [[ms, name]], words: [{ text, start, end }] }): the mouths of one utterance, in ms. */
  function plan(given) {
    const out = [];
    if (Array.isArray(given.visemes) && given.visemes.length) given.visemes.forEach((v) => { const at = Array.isArray(v) ? v : [v.at !== undefined ? v.at : v.start, v.viseme !== undefined ? v.viseme : v.id]; if (num(at[0], -1) >= 0) out.push([at[0], shapeOf(at[1]), soundOf(at[1])]); });
    else (Array.isArray(given.words) ? given.words : []).forEach((w) => {
      const a = num(w.start), b = max(num(w.end, a), a), letters = String(w.text || '').toLowerCase().normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');
      const seq = soundsOf(letters), all = seq.reduce((n, s) => n + s[1], 0); let gone = 0;
      seq.forEach(([s, long, sound]) => { out.push([a + (b - a) * gone / all, s, sound]); gone += long; }); out.push([b, 'closed', 'sil']);
    });
    return out.sort((x, y) => x[0] - y[0]);
  }

  /* Text as it arrives, cut anywhere, to words with times for plan(). A word counts once something ends it; the scripts written
     without spaces give a beat for each character. Stops make pauses. */
  const UNSPACED = /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}\p{scx=Thai}\p{scx=Laoo}\p{scx=Khmr}\p{scx=Mymr}]/u;
  const CUTS = /[、。，．！？；：｡､។။၊]/, LONG = /[.!?…。．！？｡؟۔।॥។။]/, SHORT = /[,;:，、；：､،؛၊]/;
  /* pacer({ pace, behind }): add(chunk, now, fresh) and end(now, fresh) give the new words. Times are ms on the caller's clock;
     fresh says that what was planned before is no longer being spoken. */
  function pacer(o = {}) {
    const unit = 1000 / (num(o.pace) > 0 ? o.pace : 2.5), behind = o.behind >= 0 ? o.behind : 3000;
    let word = '', half = '', said = 0, free = 0, out = [];
    const pause = (beats) => { free = max(free, said + beats * unit); };
    // What would start too late is left out, so a fast stream is skimmed and the mouth does not trail far behind.
    const put = (text, now, beats, open) => { const start = max(now, free); if (start - now > behind) return; const long = min(1200, beats * unit); out.push({ text, start, end: start + long * open }); said = free = start + long; };
    const close = (now) => {
      if (!word) return; const w = word, n = (w.match(/[\p{L}\p{N}]/gu) || []).length, after = w.match(/[^\p{L}\p{N}\p{M}]*$/u)[0]; word = '';
      if (n) put(w, now, clamp(n / 5, .6, 3), .85);
      if (LONG.test(after)) pause(1.25); else if (SHORT.test(after)) pause(.6);
    };
    const taken = () => { const got = out; out = []; return got; };
    return {
      add(chunk, now = 0, fresh = false) {
        if (fresh) said = free = min(free, now);
        let text = half + chunk; half = /[\ud800-\udbff]$/.test(text) ? text.slice(-1) : ''; if (half) text = text.slice(0, -1);
        for (const c of text) {
          if (/\s/.test(c)) { close(now); if (c === '\n') pause(1.25); }
          else if (CUTS.test(c)) { close(now); word = c; close(now); }
          else if (UNSPACED.test(c) && /[\p{L}\p{N}]/u.test(c)) { close(now); put(c, now, .5, .55); }
          else { word += c; if (word.length > 200) word = word.slice(0, 40) + word.slice(-8); }      // no word lasts longer for being longer
        }
        return taken();
      },
      end(now = 0, fresh = false) { if (fresh) said = free = min(free, now); half = ''; close(now); return taken(); }
    };
  }

  /* ---- What a sentence calls for ----
     Data: a pattern and the reaction it brings; the first that fits counts. An app replaces the table (UIComponents.stage.senses) or gives a
     function of its own. It reads signs and a few plain words, nothing more: no model, nothing leaves the page. */
  const SENSES = [
    [/[\u{1F602}\u{1F923}\u{1F606}\u{1F604}\u{1F601}]|\b(?:ha(?:ha)+|he(?:he)+|lol|lmao|rofl)\b|\b(?:laughs?|giggles?|chuckles?)\b/iu, 'laugh'],
    [/[\u{1F389}\u{1F38A}\u{1F973}\u{1F3C6}\u{1F64C}]|\b(?:congrat\w*|hooray|hurray|woo ?hoo|well done|we did it|it worked|happy birthday)\b/iu, 'celebrate'],
    [/[\u{1F622}\u{1F62D}\u{1F61E}\u{1F614}\u{1F494}]|\b(?:sorry|unfortunately|sadly|i'?m afraid|my condolences|regret|that(?:'s| is| must be| sounds) (?:hard|tough|awful|terrible|sad|difficult)|sighs?)\b/iu, 'sympathy'],
    [/[\u{1F609}\u{1F61C}\u{1F92B}]|\b(?:just kidding|between (?:you and me|us)|winks?|our (?:little )?secret)\b/iu, 'wink'],
    [/[\u{1F62E}\u{1F632}\u{1F631}\u{1F92F}]|\b(?:wow|whoa|oh my|incredible|unbelievable|amazing|no way|gasps?|who knew)\b|\?!|!\?/iu, 'surprise'],
    [/^\W*(?:hi|hello|hey|welcome|good (?:morning|afternoon|evening)|greetings)\b|\u{1F44B}|\bwaves?\s*(?:$|[*)])/iu, 'greet'],
    [/^\W*(?:no\b(?! (?:problem|worries|doubt))|nope|not (?:quite|really|exactly)|i disagree|that(?:'s| is) (?:not (?:right|true|correct)|wrong|incorrect))|\u{1F44E}|\bshakes? (?:his|her|their|my) head\b/iu, 'disagree'],
    [/^\W*(?:yes|yeah|yep|sure|of course|absolutely|exactly|certainly|definitely|right|agreed|no problem|you(?:'re| are) right)\b|[\u{1F44D}\u{2705}]|\bnods?\b/iu, 'agree'],
    [/[\u{1F600}\u{1F603}\u{1F60A}\u{1F642}\u{1F970}\u{2764}]|\b(?:great|glad|good news|wonderful|lovely|excellent|perfect)\b/iu, 'agree']
  ];
  /* sense(text): the reaction, or '' for none. */
  const sense = (text) => { const hit = UI.stage.senses.find(([sign]) => sign.test(text)); return hit ? hit[1] : ''; };

  /* The marks of Markdown, links and code are not said aloud. */
  const sayable = (text) => text.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/https?:\/\/\S+/g, '').replace(/[*_`#>|~]+/g, '').replace(/\p{Extended_Pictographic}\uFE0F?/gu, '');

  /* ---- The mind: what it does, as numbers. No page and no drawing in here, so tests run it alone. ---- */

  /* What is taken over, not jumped to. */
  const OVER = ['head.turn', 'head.tilt', 'head.nod', 'body.lean', 'body.rise', 'brows.lift', 'brows.tilt'];

  /* 0 to 1 with a small dip first, a small overshoot, and one settle. */
  function snap(k) {
    if (k <= 0) return 0; if (k >= 1) return 1;
    if (k < .18) return -FEEL.dip * sin((PI * k) / .18);
    const u = (k - .18) / .82 - 1, c = FEEL.over;
    return 1 + (c + 1) * u * u * u + c * u * u;
  }
  const smooth = (k) => k * k * (3 - 2 * k);
  /* From 0 to 1 the way a head turns: soon under way, slow to arrive. */
  const glide = (k) => { const v = clamp(k); return v * v * v * (v * (6 * v - 15) + 10) * .55 + (1 - (1 - v) ** 3) * .45; };
  function keyed(keys, ms) {
    if (ms <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (ms < keys[i][0]) { const a = keys[i - 1], b = keys[i], k = (ms - a[0]) / (b[0] - a[0]); return b[2] === 'hold' ? a[1] : a[1] + (b[1] - a[1]) * (b[2] === 'linear' ? k : b[2] === 'snap' ? snap(k) : smooth(k)); }
    return keys[keys.length - 1][1];
  }
  const latest = (keys, ms) => { let v; for (const k of keys) { if (k[0] > ms) break; v = k[1]; } return v; };

  function mind(o = {}) {
    let r = (num(o.seed, 1) * 2654435761) >>> 0 || 1;
    const rnd = () => { r ^= r << 13; r >>>= 0; r ^= r >>> 17; r ^= r << 5; r >>>= 0; return r / 4294967296; };
    const between = (a) => a[0] + (a[1] - a[0]) * rnd();
    const pick = (list, not) => { const l = list.length > 1 ? list.filter((x) => x !== not) : list; return l[floor(rnd() * l.length)] || list[0]; };
    const has = o.has || (() => true), tell = o.tell || (() => {}), clips = Object.assign({}, CLIPS, o.clips), extras = o.extras || [];
    const who = Object.assign({ energy: .5, curiosity: .5, sleepiness: .5, sleep: true }, o.personality);
    const still = () => !!o.still, soft = !!o.soft;           // soft: a picture of someone moves like a person, not like a puppet
    const lips = () => (o.lips ? o.lips() : true);

    const ch = {}, art = {}, hide = {}, order = {}, mask = {};
    let now = 0, state = 'idle', idle = 'attentive', mood = 'neutral', much = 1, active = 0, idleAt = 0, idleNext = 14;
    let mouth = 'closed', mouthAt = -9;
    const lane = (every, table) => ({ every, table, name: '', from: {}, to: {}, val: {}, at: -9, dur: .25, due: 0, busy: false });
    const head = lane(FEEL.head, HEADS), body = lane(FEEL.body, BODIES);
    const eyes = { x: 0, y: 0, tx: 0, ty: 0, due: 0, off: 0 }; let look = null;
    let blinkAt = 1.4, blinkT = -1, again = false, breathT = 0, breathDur = 4;
    let lids = 0, lift = 0, tilt = 0, dip = 0, dipV = 0;
    let level = 0, levelAt = -9, peak = .2, env = 0, slow = 0, quiet = 9, open = false, vowel = 'open', beatAt = -9, voice = 0;
    let mic = 0, micSoft = 0, heard = 0, nodAt = -9;
    let live = null, liveAt = -9, sound = 'sil', mouthNow = null, script = null, scriptClock = null;
    /* A picture of someone (soft) keeps its own time: timing.js has the numbers, score.js reads a sentence. */
    const lipsOf = mouthOf(), aim = { sound: 'closed', size: 0, at: -9 }, late = { turn: 0, tilt: 0, nod: 0 }, went = {}, gaps = {}, speeds = {}, seed = num(o.seed, 1) % 997; let blinked = -9, shuts = [0, 0], under = [0, 0], over = false, overAt = 0, side = 0, sideAt = 0, sideDue = 3, sideEyes = 0, ahead = 1, calmer = 1, volume = 1, phraseAt = -1, dice = [];
    const scoreOf = () => { if (!script.score || script.count !== script.keys.length) { script.count = script.keys.length; script.score = score(script.keys, script.words); } return script.score; };
    const playing = new Map(); let sceneAt = between(FEEL.scene);
    const flicks = extras.map((x) => ({ x, due: between(Array.isArray(x.every) ? x.every.map((n) => num(n, 9)) : FEEL.extra), t: -1, way: 1 }));

    const act = () => ACTS[state === 'idle' ? idle : state];
    const feel = () => MOODS[mood] || MOODS.neutral;

    /* A lane holds a named pose, then snaps to the next one. */
    function send(l, name, wait = 0) {
      const a = act(), size = a.size * (feel().size || 1) * (still() ? 1 : .8 + rnd() * .4), to = l.table[name] || {};
      l.name = name; l.from = Object.assign({}, l.val); l.to = {};
      const talks = soft && l === head && state === 'talking'; Object.keys(to).forEach((k) => { l.to[k] = to[k] * size * (talks ? PACE.head.talk[k.slice(5)] : 1); });
      l.at = now + wait + (soft && l === head ? PACE.head.after : 0); l.dur = soft ? between(PACE.head.move) : between(FEEL.snap); l.busy = true;
      l.due = l.at + l.dur + clamp(between(l.every) * a.hold, FEEL.hold[0], FEEL.hold[1]);
      if (l === head) { const g = l.to['head.turn'] || 0; if ((a.gaze !== 'you' || (soft && abs(g - (l.from['head.turn'] || 0)) > .25)) && !look) { eyes.tx = clamp(g * (a.gaze === 'you' ? .8 : 1.3), -1, 1); eyes.due = now + (soft && a.gaze === 'you' ? PACE.head.after + l.dur * .6 : .5 + rnd()); } if (abs(g) > .4 && rnd() < .5) blinkAt = min(blinkAt, now + wait); }
    }
    function run(l) {
      const k = clamp((now - l.at) / l.dur);
      Object.keys(l.to).concat(Object.keys(l.from)).forEach((c) => { const a = l.from[c] || 0, b = l.to[c] || 0; l.val[c] = a + (b - a) * (soft ? eased(k) : snap(k)); });
      if (k >= 1) l.busy = false;
    }
    function repose(fast) { const a = act(); send(head, pick(a.heads, head.name), fast ? 0 : .07); send(body, pick(a.bodies, body.name), fast ? .05 : .18); eyes.due = 0; }

    function setIdle(next) {
      if (next === idle) return; idle = next; idleAt = now; idleNext = between([20, 45]);
      if (state !== 'idle') return;
      tell('state', { state, idle }); if (!still()) repose();
      if (next === 'waking') play('wakeUp');
    }
    function poke() { active = now; if (state === 'idle') { if (idle === 'asleep' || idle === 'drowsy') setIdle('waking'); else if (idle !== 'waking' && idle !== 'eager') setIdle('attentive'); } }
    function minded() {
      if (state !== 'idle' || still()) return;
      const gone = now - active, f = 1.6 - clamp(who.sleepiness), here = now - idleAt;
      if (idle === 'waking') { if (here > .9) { active = now; setIdle('attentive'); } return; }
      if (who.sleep !== false && gone > 300 * f) { setIdle('asleep'); return; }
      if (who.sleep !== false && gone > 190 * f) { setIdle('drowsy'); return; }
      if (here < idleNext || idle === 'asleep') return;
      if (gone > 80 * f) { setIdle(idle === 'bored' ? (rnd() < who.curiosity ? 'curious' : 'neutral') : 'bored'); idleAt = now; return; }
      setIdle(idle !== 'neutral' ? 'neutral' : rnd() < who.curiosity ? 'curious' : rnd() < who.energy ? 'eager' : 'attentive'); idleAt = now;
    }

    function setState(next) {
      const s = STATES.indexOf(next) >= 0 ? next : own(ALIAS, next) ? ALIAS[next] : 'idle';
      if (s === state) return s;
      over = true; const was = state, slept = was === 'idle' && (idle === 'asleep' || idle === 'drowsy'); state = s; active = now; idle = 'attentive'; idleAt = now;
      if (was === 'talking') hush();
      if (!(was === 'talking' && s === 'idle')) playing.forEach((p, k) => { if (p.clip.interrupt !== false) p.end = p.end || now; });
      quiet = 9; heard = 0;
      tell('state', { state, idle: s === 'idle' ? idle : null });
      if (still()) { rest(); return s; }
      repose(true); if (slept && s !== 'talking') play('wakeUp'); else if (s === 'listening') play('notice');
      sceneAt = now + between(FEEL.scene); if (s === 'thinking') sideDue = now + .35;
      return s;
    }
    /* The still picture of a state, for people who asked for less motion. */
    function rest() { const a = act(); [[head, a.heads[0]], [body, a.bodies[0]]].forEach(([l, n]) => { send(l, n); l.at = now - 1; run(l); }); }

    /* The word that is being said, told once: for captions, or to mark a text. */
    function tellWords(at) { const w = script.words; if (!w) return; while (script.word < w.length && num(w[script.word].start) <= at) { const x = w[script.word++]; if (at < num(x.end, x.start) + 400) tell('word', { text: String(x.text || ''), index: script.first + script.word - 1, start: num(x.start), end: num(x.end), cue: x.cue || '' }); } if (script.word > 60) { w.splice(0, script.word); script.first += script.word; script.word = 0; } }

    function hush() { over = true; level = 0; env = 0; live = null; script = null; open = false; }

    function play(what, more = {}) {
      const clip = typeof what === 'string' ? (own(clips, what) ? clips[what] : null) : cleanClip(what);
      if (!clip || still()) return false;
      const cur = playing.get(clip.layer);
      if (cur && !cur.end && cur.clip.priority > clip.priority) return false;
      over = true; playing.set(clip.layer, { name: typeof what === 'string' ? what : '', clip, t: 0, end: 0, w: 1, side: more.mirror ? -1 : 1, mark: 0 });
      return true;
    }

    /* Between two phrases: the head takes a new place just before the next one, the eyes first; at an end there is often a blink. */
    function phrased({ phrases }, at) {
      let n = -1; phrases.forEach((f, i) => { if (at >= f.from - PACE.phrase.before * 1000) n = i; }); if (n > phraseAt) { phraseAt = n; if (!still() && !head.busy && rnd() < (n ? PACE.phrase.turn : 1)) send(head, pick(act().heads, head.name)); if (!body.busy && rnd() < .5) send(body, pick(act().bodies, body.name), .3); }
      const f = phrases[n]; if (f && at > f.to && f.done !== true) { f.done = true; if (blinkT < 0 && now - blinked > PACE.blink.least && rnd() < PACE.phrase.blink) blinkAt = now + .04; }
    }

    /* A quick dip of the head on a stressed word. Without lips it is all there is, so it is larger. */
    function beat(size) { if (soft && script) return; if (soft && now - beatAt < PACE.accent.apart) return; if (still() || now - beatAt < .34) return; beatAt = now; dipV += size * (lips() ? 9 : 17); if (rnd() < .35) lift += .4; }

    function step(dt) { let left = clamp(num(dt), 0, .5); while (left > 1e-6) { const d = min(left, 1 / 60); left -= d; tick(d); } return out; }

    function tick(dt) {
      now += dt;
      const a = act(), m = feel(), w = still() ? 0 : 1;
      minded();

      // The voice: loudness against the loudest of late, so a quiet voice still moves the mouth.
      const said = state === 'talking', fresh = said && now - levelAt < FEEL.voiceLost ? level : 0;
      peak = max(.08, fresh, peak - peak * .1 * dt);
      const loud = clamp((fresh / peak - .12) / .75);
      env += (loud - env) * (1 - exp(-dt / (loud > env ? .02 : .05))); slow += (loud - slow) * (1 - exp(-dt / .3)); voice = env;
      let shape = null, saying = null, read1 = null; shuts = [0, 0]; under = [0, 0];
      if (script) {
        let at = (now - script.at) * 1000 + script.from; if (scriptClock) { try { at = num(scriptClock(), -1); } catch (e) { at = -1; } }
        if (at !== script.seen) { script.seen = at; script.stuck = 0; } else script.stuck += dt;                       // the player waits, so the mouth does
        if (at >= 0) tellWords(at);
        shape = at < 0 || script.stuck > .3 ? 'closed' : latest(script.keys, at + 15) || 'closed'; if (soft && at >= 0 && script.stuck <= .3) { const S = scoreOf(); read1 = { score: S, at }; saying = aimAt(S, at); shuts = shutAt(S, at); under = underline(S, at, (i) => { while (dice.length <= i) dice.push(rnd()); return dice[i]; }); phrased(S, at); }
        const end = script.keys[script.keys.length - 1][0]; if (at > end + 200) { script = null; over = true; }
        else if (script.read) { const k = script.keys; let n = 0; while (n + 1 < k.length && k[n + 1][0] <= at) n++; if (n > 16) k.splice(0, n); }      // a long reply keeps only what is to come
        if (shape !== 'closed') { if (quiet > .1 || (shape === 'open' && rnd() < .06)) beat(.35 + rnd() * .3); quiet = 0; voice = max(voice, .6); }
      } else if (live && now - liveAt < FEEL.voiceLost) { shape = live; if (soft) { if (sound === 'PP') shuts = [1, PACE.shut.press]; else { if (sound !== aim.sound && now - aim.at > PACE.speech.apart) { aim.sound = sound; aim.at = now; } saying = sound === 'sil' ? null : { sound: aim.sound === 'sil' ? sound : aim.sound, size: .85 }; } } if (loud - slow > .25) beat(.4 + rnd() * .3); }
      else if (loud > (open ? .1 : .18)) {
        if (!open || loud - slow > .22) { if (loud - slow > .22) beat(.3 + loud * .4); if (now - mouthAt > FEEL.mouthHold) vowel = pick(['open', 'open', 'wide', 'round', 'small'], vowel); }
        open = true; shape = loud < .4 ? 'small' : vowel; if (soft) { if (vowel !== aim.sound && now - aim.at > PACE.speech.apart * 1.3) { aim.sound = vowel; aim.at = now; } saying = { sound: aim.sound, size: clamp(.25 + env * .9) }; }
      } else open = false;
      if (soft) { volume += ((said && now - levelAt < FEEL.voiceLost ? clamp(slow * 1.5) : .8) - volume) * (1 - exp(-dt / .12)); const m = lipsOf.step(dt, saying, volume, saying ? 0 : PACE.speech.end); mouthNow = m.jaw > .004 || saying || shuts[0] || !m.lips.closed || m.lips.closed < .99 ? m : null; }
      const speaks = !!shape && shape !== 'closed';
      if (said) { if (speaks) { if (quiet > .3) quiet = 0; quiet = 0; } else { const q = quiet; quiet += dt; if (w && !(soft && script) && q <= .32 && quiet > .32 && !head.busy) send(head, pick(a.heads, head.name)); } }
      // Closed lips carry the mood. A mouth stays at least two drawings long, so it never flickers.
      const shut = m.mouth || a.mouth || 'closed', want = !w ? shut : speaks ? shape : said && quiet < .5 ? 'closed' : shut;
      if (want !== mouth && now - mouthAt >= FEEL.mouthHold) { mouth = want; mouthAt = now; }

      // Listening: it nods in the pauses, as people do.
      mic *= exp(-dt / .25); micSoft += (mic - micSoft) * (1 - exp(-dt / .1));
      if (state === 'listening' && w) { if (micSoft > .08) heard += dt; else if (heard > 1.1 && micSoft < .04) { heard = 0; if (now - nodAt > 2.5 && rnd() < .75) { nodAt = now; play('nod'); } } }

      if (w) {
        if (now >= head.due && !body.busy && !(soft && script && state === 'talking')) send(head, pick(a.heads, head.name), .09);
        else if (now >= body.due && !head.busy) send(body, pick(a.bodies, body.name));
        if (now >= sceneAt) { sceneAt = now + between(FEEL.scene); const mine = Object.keys(clips).filter((k) => { const g = clips[k].trigger; return g && [].concat(g.state || []).indexOf(state === 'idle' ? idle : state) >= 0; }); const l = (state === 'idle' ? SCENES[idle] || [] : []).concat(mine); if (l.length) play(pick(l), { mirror: rnd() < .5 }); }
      }
      run(head); run(body);

      // The eyes jump, and lead the head.
      if (look && soft && w) { if (now >= eyes.due) { eyes.due = now + between(PACE.eyes.every); const off = eyes.off ? 0 : (rnd() < .5 ? -1 : 1) * between(PACE.eyes.far); eyes.off = off; } eyes.tx = clamp(look[0] + eyes.off, -1, 1); eyes.ty = look[1]; }
      else if (look) { eyes.tx = look[0]; eyes.ty = look[1]; }
      else if (!w) [eyes.tx, eyes.ty] = a.gaze === 'up' ? [.5, -.6] : a.gaze === 'work' || a.gaze === 'down' ? [0, .5] : [0, 0];
      else if (now >= eyes.due) {
        eyes.due = now + between(soft ? PACE.eyes.every : [1.1, 4.2]); const g = a.gaze, j = (n) => (rnd() * 2 - 1) * n;
        [eyes.tx, eyes.ty] = g === 'you' && soft ? (rnd() < PACE.eyes.away && !(eyes.tx || eyes.ty) ? [(rnd() < .5 ? -1 : 1) * between(PACE.eyes.far), j(PACE.eyes.high)] : [0, 0]) : g === 'you' ? (rnd() < .8 ? [0, 0] : [j(.35), j(.2)]) : g === 'up' ? [(rnd() < .5 ? -1 : 1) * (.45 + rnd() * .4), -.6 - rnd() * .3] : g === 'down' ? [j(.2), .5] : g === 'work' ? [j(.6), .55] : g === 'away' ? [(rnd() < .5 ? -1 : 1) * (.5 + rnd() * .4), .15 + j(.2)] : rnd() < .45 ? [0, 0] : [j(.8), j(.35)];
      }
      /* A head that is drawn from several sides looks around while it does not speak: the eyes first, then the head. It speaks from the front. */
      if (soft && w && has('head.around')) {
        const A = PACE.around, partner = look && abs(look[0]) > .3 ? (look[0] < 0 ? -1 : 1) * .5 : 0;
        if (state === 'talking') { sideEyes = 0; sideDue = now + between(A.every); }
        else if (now >= sideDue) { sideEyes = sideEyes ? 0 : (rnd() < .5 ? -1 : 1) * (state === 'thinking' ? A.think : between(A.far)); sideAt = now; sideDue = now + between(sideEyes ? A.hold : A.every); }
        if (state === 'talking' || now - sideAt >= A.lead) side = sideEyes || (state === 'talking' ? 0 : partner);
        if (sideEyes) { eyes.tx = clamp(sideEyes * 1.4, -1, 1); eyes.ty = 0; } if ((side || now - sideAt < A.go) && (!has('lids.around') || now - sideAt < A.lead + A.go)) { blinkT = -1; blinkAt = max(blinkAt, now + .3); }                 // the lids are those of the front, or of a side it stands at
      }
      const jump = w ? 1 - exp(-dt / .022) : 1; eyes.x += (eyes.tx - eyes.x) * jump; eyes.y += (eyes.ty - eyes.y) * jump;

      // Blinks.
      let blink = 0; const bl = soft ? PACE.blink : FEEL.blink;
      if (w && a.lids < .9) {
        if (soft && blinkT < 0 && !again && now >= blinkAt && now - blinked < PACE.blink.least) blinkAt = blinked + PACE.blink.least; if (blinkT < 0 && now >= blinkAt) blinkT = 0;
        if (blinkT >= 0) {
          blinkT += dt; const b = blinkT;
          blink = b < bl.shut ? b / bl.shut : b < bl.shut + bl.stay ? 1 : 1 - (b - bl.shut - bl.stay) / bl.open; if (soft) blink = b < bl.shut ? 1 - (1 - blink) ** 2 : smooth(clamp(blink));
          if (b >= bl.shut + bl.stay + bl.open) { blink = 0; blinkT = -1; blinked = now; again = !soft && !again && rnd() < FEEL.blink.twice; blinkAt = now + (again ? .09 : between(soft ? bl.every[state === 'talking' ? 'talking' : 'other'] : bl.every)); }
        }
      }
      const ease = w ? 1 - exp(-dt / (state === 'idle' ? .12 : .05)) : 1;
      lids += (clamp(a.lids + num(m.lids) * much) - lids) * ease; lift += (clamp(a.lift + num(m.lift) * much, -1, 1) - lift) * ease; tilt += (clamp(a.tilt + num(m.tilt) * much, -1, 1) - tilt) * ease;
      dipV += (-dip * 190 - dipV * 17) * dt; dip += dipV * dt;

      if (w) { breathT += dt / breathDur; if (breathT >= 1) { breathT -= 1; breathDur = between(FEEL.breath) * (a.breath || 1); } }

      Object.keys(ch).forEach((k) => { ch[k] = 0; }); [art, hide, order, mask].forEach((x) => Object.keys(x).forEach((k) => delete x[k]));
      [head, body].forEach((l) => Object.keys(l.val).forEach((k) => { ch[k] = (ch[k] || 0) + l.val[k]; }));
      ch['head.nod'] = (ch['head.nod'] || 0) + (dip + num(m.nod) * much) * (w || .5);
      /* Nobody holds still like a photograph: the smallest sway, never the same twice. */
      if (soft && w) {
        const mute = lips() ? 1 : PACE.still.more, L = PACE.life, calm = L.size * (L.least + (1 - L.least) * (.5 + .5 * wander(now, L.lull, seed + 9))) * (calmer += ((speaks ? .6 : 1) - calmer) * (1 - exp(-dt / .3))), life = (n) => (wander(now, L.slow, seed + n) * .75 + wander(now, L.quick, seed + n + 40) * .25) * calm, add = (k, v) => { ch[k] = (ch[k] || 0) + v; };
        add('head.turn', life(1)); add('head.tilt', life(2)); add('head.nod', life(3) * .8 + under[0] * mute); add('head.tilt', under[0] * .12);
        /* The shoulders come after the head, and a little. */
        const go = 1 - exp(-dt / PACE.body.late); late.turn += ((ch['head.turn'] || 0) - late.turn) * go; late.nod += ((ch['head.nod'] || 0) - late.nod) * go; add('body.lean', late.turn * PACE.body.share); add('body.rise', -late.nod * PACE.body.rise); out.shoulders = late.turn;
      }
      const you = soft && w && a.gaze === 'you' ? PACE.head.back : 0; ch['eyes.x'] = eyes.x - (head.val['head.turn'] || 0) * you; ch['eyes.y'] = eyes.y - (ch['head.nod'] || 0) * you * .6; ch.lids = max(lids, blink); if (has('head.around')) { /* The small turn of the front picture goes before the drawn ones come. */ ahead += ((sideEyes || side ? 0 : 1) - ahead) * (1 - exp(-dt / .045)); ch['head.turn'] = (ch['head.turn'] || 0) * ahead; ch['head.around'] = w ? side : 0; if (side) ch['body.lean'] = (ch['body.lean'] || 0) + side * .12; } ch['brows.lift'] = lift + (soft ? under[1] * (lips() ? 1 : PACE.still.more) : 0); ch['brows.tilt'] = tilt; ch.voice = voice * w; ch.breath = w ? .5 - .5 * cos(2 * PI * breathT) : 0;
      // Eyes nobody can see, behind dark glasses: the head shows where it looks.
      if (!has('eyes.x')) { ch['head.turn'] = (ch['head.turn'] || 0) + eyes.x * .3; ch['head.nod'] += eyes.y * .25; }

      flicks.forEach((f) => {
        if (!w) return; const kind = f.x.kind || 'flick', long = kind === 'sway' ? 2.6 : kind === 'puff' ? 1 : .34;
        if (kind !== 'flick' && kind !== 'sway' && kind !== 'puff') return;                    // a kind from a newer kit or an add-on
        if (f.t < 0) { if (now < f.due || (state === 'idle' && idle === 'asleep' && rnd() < .7)) return; f.t = 0; f.way = rnd() < .5 ? -1 : 1; }
        f.t += dt; const k = f.t / long;
        if (k >= 1) { f.t = -1; f.due = now + between(Array.isArray(f.x.every) ? f.x.every.map((n) => num(n, 9)) : FEEL.extra); return; }
        const v = kind === 'puff' ? sin(PI * k) : kind === 'flick' ? sin(PI * 2 * k) * (1 - k * .4) : sin(PI * 3 * k) * (1 - k);
        ch[f.x.channel] = (ch[f.x.channel] || 0) + v * num(f.x.size, 1) * (kind === 'puff' ? 1 : f.way);
      });

      let laugh = null; playing.forEach((p, k) => {
        p.t += dt * 1000; const c = p.clip;
        if (p.end) { p.w = 1 - (now - p.end) / .12; if (p.w <= 0) { playing.delete(k); over = true; return; } }
        if (p.t >= c.length) { playing.delete(k); over = true; tell('clip', { name: p.name, on: false }); }
        while (p.mark < c.marks.length && c.marks[p.mark][0] <= p.t) tell('mark', { clip: p.name, name: c.marks[p.mark++][1] });
        if (p.t >= c.length) return;
        const ha = soft && p.name === 'laugh' ? laughAt(p.t / 1000) : null; if (ha) laugh = ha; if (soft && p.name === 'laugh') { if (ha) { const n = PACE.laugh; ch['head.nod'] = (ch['head.nod'] || 0) - n.nod * ha.size + n.nod * .5 * ha.shake; ch['body.rise'] = (ch['body.rise'] || 0) + n.shake * .5 * ha.shake; if (!speaks && !p.end) art.mouth = ha.open > .3 ? 'wide' : 'smile'; } return; }
        at(c, p.t, out, p.w * (soft && own(PACE.clips, p.name) ? PACE.clips[p.name] : 1), p.side, !p.end); if (soft && ch.lids > 1) ch.lids = 1;
      });
      if (soft && read1) delete art.mouth;                                                       // a sentence keeps the mouth to its end, also where the lips close
      /* For a picture that is bent: how much of each sound is in the mouth, and the mood that stays in its corners while it talks. */
      const said1 = w && mouthNow && !(art.mouth && !speaks) ? mouthNow : null; out.lips = said1 && said1.lips; out.jaw = said1 ? said1.jaw : null; out.shut = shuts[0]; out.press = shuts[1];
      /* The same for a mouth that plays pictures (strip.js): the sentence and the moment in it, or the one sound that is heard now. */
      out.say = !w || (art.mouth && !speaks) ? null : read1 ? Object.assign(read1, { volume }) : shuts[0] ? { sound: 'PP', size: 0 } : saying; out.mien = shut; out.look = { name: mood, much }; out.laugh = laugh; out.talks = w && state === 'talking';
      if (speaks) delete art.mouth;                                                             // a yawn never hides a word
      /* Whoever begins to move the head takes it over from where it is, and with the speed it has. */
      if (soft && w) {
        OVER.forEach((k) => { const [g, v] = gaps[k] || [0, 0], t = now - overAt, to = num(ch[k]); if (over) gaps[k] = k in went ? [went[k] - to, speeds[k] || 0] : [0, 0]; ch[k] = to + (over ? gaps[k][0] : (g + v * t) * (1 - eased(t / PACE.over))); speeds[k] = k in went && dt > 0 ? (ch[k] - went[k]) / dt : 0; went[k] = ch[k]; }); if (over) overAt = now; over = false;
      }
      Object.keys(ch).forEach((k) => { ch[k] = clamp(num(ch[k]), k === 'lids' || k === 'breath' || k === 'voice' ? 0 : -1.25, k === 'lids' || k === 'breath' || k === 'voice' ? 1 : 1.25); });
      out.mouth = art.mouth || mouth; out.still = !w;
      rests = !head.busy && !body.busy && blinkT < 0 && !speaks && !playing.size && abs(dip) < .01 && abs(eyes.tx - eyes.x) < .02 && !flicks.some((f) => f.t >= 0);
    }
    /* Whether nothing moves that is seen: what the mind does, and what the drawing still has on its way (a drawn turn, a swing). The stage and an app
       both read it here, at the moment they ask, so they cannot differ. */
    let rests = false; const out = { ch, art, hide, order, mask, mouth, get calm() { return rests && !(o.moves && o.moves()); } };
    if (still()) rest(); else { repose(true); [head, body].forEach((l) => { l.at = -1; run(l); l.busy = false; }); }

    return {
      out, step, play, poke, state: setState, stop: hush,
      mood(name, amount = 1) { let k = own(MOOD_ALIAS, name) ? MOOD_ALIAS[name] : name; if (!own(MOODS, k) || (o.moods && k !== 'neutral' && o.moods.indexOf(k) < 0)) k = 'neutral'; const turn = k !== mood; mood = k; if (turn) over = true; much = clamp(num(amount, 1)); if (turn && still()) rest(); else if (turn && state !== 'talking' && !head.busy) send(head, pick(act().heads, head.name)); return k; },
      level(v) { level = clamp(num(+v)); levelAt = now; if (level > .02) active = now; }, hear(v) { mic = max(mic, clamp(num(+v))); active = now; },
      viseme(v) { if (plain(v)) { let best = 'sil', most = .1; Object.keys(v).forEach((k) => { if (num(v[k]) > most) { most = v[k]; best = k; } }); v = best; } live = shapeOf(v); sound = soundOf(v); liveAt = now; if (live !== 'closed') active = now; },
      say(given, clock) { const keys = plan(given || {}); if (!keys.length) return false; phraseAt = -1; dice = []; script = { keys, at: now, from: num(given.from), seen: -1, stuck: 0, words: Array.isArray(given.words) ? given.words.filter(plain).slice() : null, word: 0, first: 0 }; scriptClock = typeof clock === 'function' ? clock : null; return true; },
      /* More words of a text that is still coming in, their times counted from now: the plan goes on, the word being spoken too. */
      feed(words) {
        const keys = plan({ words }); if (!keys.length) return;
        if (!script || !script.read) { script = { keys: [], at: now, from: 0, seen: -1, stuck: 0, read: true, words: [], word: 0, first: 0 }; scriptClock = null; }
        const from = (now - script.at) * 1000 + script.from; keys.forEach((k) => script.keys.push([k[0] + from, k[1], k[2]])); words.forEach((x) => script.words.push({ text: x.text, start: x.start + from, end: x.end + from, cue: x.cue }));
      },
      /* Something to do at the last word that was given; false when it is over already. */
      cue(name) { const w = script && script.words; if (!w || script.word >= w.length) return false; w[w.length - 1].cue = name; return true; },
      get reading() { return !!script && !!script.read; }, get saying() { return !!script; },
      look(x, y) { look = x === null || x === undefined ? null : [clamp(num(x), -1, 1), clamp(num(y), -1, 1)]; if (look) active = now; },
      idle(name) { if (IDLE.indexOf(name) >= 0) { active = now - (name === 'asleep' ? 1e6 : name === 'drowsy' ? 220 * (1.6 - clamp(who.sleepiness)) : name === 'bored' ? 90 * (1.6 - clamp(who.sleepiness)) : 0); setIdle(name); } },
      /* There is more to say: also in a pause, and while a player is still loading. */
      get speaks() { return !!script && state === 'talking' && script.stuck < 30; },
      /* What was going on, for the mind of the next character. */
      get talk() { return { much, live: live && now - liveAt < FEEL.voiceLost ? live : null, script: script && { keys: script.keys, from: (now - script.at) * 1000 + script.from, clock: scriptClock, read: script.read, words: script.words, word: script.word, first: script.first } }; },
      take(t) { much = t.much; if (t.live) { live = t.live; liveAt = now; } if (t.script) { script = { keys: t.script.keys, at: now, from: t.script.from, seen: -1, stuck: 0, read: t.script.read, words: t.script.words, word: t.script.word, first: t.script.first }; scriptClock = t.script.clock; } },
      get now() { return { state, idle: state === 'idle' ? idle : null, mood, mouth: out.mouth, time: now, calm: out.calm }; }
    };
  }

  /* ---- Sounds as lips: for a picture that is bent, where one mouth flows into the next ---- */

  /* What each sound (and each quiet mouth) does with the lips. In this order:
     drop   how far the jaw goes, 1 is the most this jaw drops        wide   how much wider (or narrower) the mouth gets
     corner how far its corners go up                                 lift   which share of the opening is the upper lip going up
     upper, lower  how much of the teeth shows                        tongue how high it lies      full   lips pushed out (or rolled in) */
  const LOOKS = {
    closed: [0, 0, 0, .2, 0, 0, 0, 0], smile: [0, .08, .3, .2, 0, 0, 0, 0], frown: [0, -.03, -.26, .2, 0, 0, 0, 0],
    PP: [0, -.02, 0, .2, 0, 0, 0, -.5], FF: [.24, .02, 0, .8, 1, 0, 0, -.25], TH: [.32, .01, 0, .3, .6, .2, .95, 0], DD: [.33, .02, 0, .28, .8, .3, .7, 0], kk: [.4, 0, 0, .26, .6, .2, .5, 0], CH: [.3, -.17, 0, .36, .7, .5, .1, .5],
    SS: [.27, .08, 0, .42, 1, 1, 0, 0], nn: [.33, .01, 0, .28, .7, .2, .85, 0], RR: [.36, -.12, 0, .36, .4, .1, .4, .3], aa: [1.25, -.03, 0, .22, .8, .25, .4, 0], E: [.78, .07, .03, .26, 1, .3, .45, 0], I: [.46, .14, .08, .3, 1, .6, .5, 0],
    O: [.74, -.24, 0, .32, .12, 0, .2, .7], U: [.42, -.31, 0, .3, 0, 0, .1, .9]
  };
  Object.assign(LOOKS, { sil: LOOKS.closed, small: LOOKS.DD, open: LOOKS.aa, wide: [.45, .12, .07, .28, 1, .4, .45, 0], round: LOOKS.O, teeth: LOOKS.SS, ih: LOOKS.I, ee: LOOKS.I, oh: LOOKS.O, ou: LOOKS.U });

  /* ---- How a picture of someone moves in time ----
     Every number that decides the timing of a picture that is bent, in one place. Seconds, unless it says otherwise.
     Taken from measurements and from people who animate speech: lead, shut and the few shapes from JALI (Edwards and others, 2016) and from a study
     of live 2D lip sync (Aneja and Li, 2019); blinks from Kwon and others (2013) and Bentivoglio and others (1997); brows from a 2023 study of
     stress. The head, the shoulders and the drift are judged by eye. A drawn character
     keeps the snappier numbers in FEEL. The rule behind them: few movements, each with a beginning, a middle and an end, and rest between. */
  const PACE = {
    speech: {
      lead: .12,              // the mouth starts for a sound this long before it is heard
      apart: .16,            // two mouth movements are at least this far apart (six a second); weaker ones in between are left out
      lips: .11, jaw: .17,   // how long lips and jaw take for nine tenths of a movement: light lips, a heavy jaw
      small: .8, stress: .5,        // how far a mouth opens for a vowel that hardly counts, and how much more for one that does
      relax: .45, fall: .12, dip: .5,            // what is left of an opening when nothing new comes, how soon, and how far the mouth gives way between two sounds
      quiet: .6, loud: .5,   // the share of it a low voice gets, and what a full voice adds
      pause: .16, wait: .22, end: .24   // a silence that ends a phrase; how long the mouth then stays a little open, and takes to close
    },
    shut: { hold: [.06, .09], close: .115, open: .11, near: .2, press: .7 },     // p b m: lips really shut, the way there and back (two that are nearer than near take a little less, so that the mouth opens between them), how hard they press
    strip: { each: .0115, top: .0105, drift: 1.2, swell: .34, quick: .07, slow: .26, after: .015, least: .083, reach: 1, clear: 1, mix: [.4, .49], still: .066 },       // pictures between: the time from one to the next, and at the very fastest (a drawn mouth is four further: 0.042 s); how far a held sound breathes, and how long a breath is; the shortest and the longest walk (it takes the time there is), how late after its sound a mouth arrives, the least time for one, and how much of the way a size of 1 goes (clear: when the last pictures are of clear speech); mix: from which part of a step to the next picture both are seen, for the mouth and for a mood: less than the whole step, so that teeth are not long seen through a lip; still: the least time for a drawing where there are no pictures between
    talk: { in: .16, out: .45 },                                       // how soon a mood gives the mouth and the chin to the words, and takes them back after them
    takes: { change: .14, stay: .22, from: .4, until: .16, wide: [1.35, 1.9] },           // pictures of the mouth: a change-over, the least time for one, the share that brings it and the one that ends it, and how much wider than drawn it may be pulled before it goes
    accent: { apart: .95, down: .23, up: .42, nod: [.45, .9], brows: .7, before: .22, rise: .18, high: .14, fall: .22, lift: .95 },      // a stressed word: a dip of the head, and for some of them the brows, which begin before it
    phrase: { turn: .7, before: .28, settle: .16, blink: .65 },        // the head takes a new place before a phrase (how often), sinks a little at its end, and often blinks there
    head: { move: [.5, .85], after: .16, talk: { turn: .22, tilt: .5, nod: .6 }, back: .42 },       // a movement; the eyes go this long before it; how much of a pose is left while talking (a tilt of one or two degrees, hardly a turn); how much the eyes stay on you
    still: { more: 1.35 },                                             // how much more head and brows do for a face whose mouth stays shut
    looks: { alive: .55, breath: .46, go: .28, change: .16, linger: .7, whole: 1.1, laugh: .045, eyes: .13, words: .4, calm: .5, ease: 1.4, wake: [.7, .9] },                        // how much and how fast a delighted mouth laughs along while it is whole; a mood on its way, its picture fading in, and how long a face keeps it after the mood is over: two laughs are one; how long a glad face is whole before it calms down, how fast the mouth and the eyes follow a laugh, and how narrow the eyes are, as a share of the quiet laugh, while it speaks and when it has calmed down, and how slowly they open for that; between the two numbers of wake a blink grows less until there is none
    laugh: { low: .22, in: .3, bounces: 5, first: .22, slower: 1.12, fade: .84, out: .4, nod: .34, shake: 1.2, body: .008 },   // how far the jaw stays open between two breaths, the way in, how many breaths, the first one, how much longer and smaller each next one is, the way out, how much the head does and how much the chest heaves; body: how far shoulders, collar and scarf jump with each breath, in heights of the head
    clips: { laugh: 2.4, celebrate: 1.1 },                             // movements that a person makes larger than a drawing
    body: { late: .3, share: .5, side: .33, rise: .8 },                // the shoulders follow the head: how much later, how much of its turn leans, and goes sideways, and how much of a nod
    around: { go: .55, back: .26, now: .14, every: [2.4, 6], hold: [1.1, 2.6], far: [.45, 1], lead: .14, think: .6 },      // a head drawn from several sides: a turn, the way back before it speaks, and when the voice is already there, how often it looks to a side and for how long, how far, how much earlier the eyes go, and how far it looks away to think
    over: .35,                                                         // when something else begins to move the head it goes over to that in this time, never at once
    eyes: { every: [1, 3], away: .65, far: [.55, 1], high: .3 },     // glances: how long the eyes hold a place, how often the next one is beside you, how far that is (1 is a quarter of an eye) and how much of it up or down
    life: { size: .13, slow: 3.6, quick: 1.3, lull: 7, least: .65 },               // what moves in someone who holds still: no wave; it lulls, but never to a dead stop
    blink: { shut: .08, stay: .04, open: .16, every: { talking: [1.2, 3.4], other: [2, 5.6] }, least: 1.5 }           // about 26 a minute while talking, 17 at rest; one that ends a phrase only when the last is least ago
  };
  /* Slow at both ends. */
  const eased = (k) => { const v = clamp(k); return v * v * v * (v * (6 * v - 15) + 10); };
  /* A wandering number from -1 to 1 that never repeats: a new goal every `span` seconds, gone to smoothly. */
  const wander = (t, span, seed) => { const at = (n) => { const v = sin(n * 127.1 + seed * 311.7) * 43758.5453; return (v - floor(v)) * 2 - 1; }, k = t / span, n = floor(k); return at(n) + (at(n + 1) - at(n)) * eased(k - n); };

  /* ---- The score of a sentence: which of its sounds the mouth plays ----
     Nobody shapes every sound. score(keys, words) reads the sounds of a sentence once and writes down the few movements there are, in ms:
       moves    [{ from, at, long, sound, size }]   the vowels that count, larger where the word is stressed, and a few consonants that show
       shuts    [{ from, to }]                p, b and m
       accents  [{ at, size, brows }]         the words the head and the brows underline
       phrases  [{ from, to }]                from silence to silence */
  const VOWEL = { aa: 1, E: .78, I: .6, O: .85, U: .62, ih: .6, ee: .6, oh: .85, ou: .62, open: 1, wide: .75, round: .8 };
  const LIGHT = new Set('a an the of to and or but is are was were be been am it its i you he she we they me my your his her our their in on at for with from by as that this these so do did does have has had will would can could if then than there'.split(' '));
  function score(keys, words = null) {
    const P = PACE.speech, H = PACE.shut.hold.map((v) => v * 1000), moves = [], ready = [], shuts = [], accents = [], phrases = [], named = (k) => k[2] || k[1], sounds = keys.map((k, i) => ({ at: k[0], long: i + 1 < keys.length ? keys[i + 1][0] - k[0] : 0, sound: named(k), quiet: k[1] === 'closed' && !/^(PP|closed)$/.test(named(k)) })).filter((s) => s.long > 0 || s.quiet);
    let phrase = null; sounds.forEach((s, i) => { if (s.quiet && (s.long >= P.pause * 1000 || i === sounds.length - 1)) { if (phrase) phrase.to = s.at; phrase = null; } else if (!phrase && !s.quiet) { phrase = { from: s.at, to: s.at + s.long }; phrases.push(phrase); } else if (phrase && !s.quiet) phrase.to = s.at + s.long; });
    /* How much a word counts. Without words every vowel counts by its length. */
    const list = (words || []).filter((w) => plain(w) && num(w.end) > num(w.start)).map((w) => { const t = String(w.text || ''), bare = t.toLowerCase().replace(/[^\p{L}\p{N}']/gu, ''); return { from: num(w.start), to: num(w.end), count: bare ? (LIGHT.has(bare) ? .35 : clamp(.72 + bare.length * .03 + (/!/.test(t) ? .15 : 0), 0, 1.1)) : 0, best: null }; });
    const wordAt = (t) => list.find((w) => t >= w.from - 20 && t < w.to + 20), vowels = [];
    sounds.forEach((s, i) => {
      if (s.sound === 'PP' || s.sound === 'closed') { if (s.quiet) return; const hold = clamp(s.long * .8, H[0], H[1]), from = s.at, last = shuts[shuts.length - 1]; if (last && from - last.to < 50) last.to = from + hold; else shuts.push({ from, to: from + hold }); return; }
      if (!own(VOWEL, s.sound)) { const near = [sounds[i - 1], sounds[i + 1]].some((o) => o && own(VOWEL, o.sound) && o.long > 60); if ((s.sound === 'FF' && s.long > 45) || (/^(CH|SS)$/.test(s.sound) && s.long > (near ? 105 : 80))) moves.push({ from: s.at, at: s.at + s.long * .4, long: s.long, sound: s.sound, size: .8, count: s.sound === 'FF' ? 1.2 : .4 }); return; }
      const before = sounds[i - 1], after = sounds[i + 1]; if (/^[UI]$/.test(s.sound) && s.long < 90 && after && own(VOWEL, after.sound) && !(before && own(VOWEL, before.sound))) { s.glide = true; if (s.sound === 'U' && phrases.some((f) => f.from === s.at)) ready.push({ from: s.at - 105, at: s.at - 30, long: s.long + 60, sound: 'U', size: .9, count: .5 }); return; }        // the w of "was", the y of "you": the vowel after it counts; a sentence that begins with a w has the lips ready before it
      if (before && own(VOWEL, before.sound) && !before.glide && s.long < 95) { if (vowels.length) vowels[vowels.length - 1].long += s.long * .5; return; }        // the end of "ay", "ow"
      const w = wordAt(s.at + s.long * .4), first = phrases.some((f) => s.at >= f.from && s.at < f.from + 260) ? 1.25 : 1, v = { from: s.at, at: s.at + s.long * .4, long: s.long, sound: s.sound, count: VOWEL[s.sound] ** .5 * clamp(s.long / 105, .7, 1.2) * (w ? w.count : .75) * first, w };          // the beginning of a phrase is never mumbled
      vowels.push(v); if (w && (!w.best || v.count > w.best.count)) w.best = v;
    });
    vowels.forEach((v) => { if (v.w && v.w.best !== v) v.count *= .55; v.size = P.small + P.stress * clamp(v.count, 0, 1.1); if (/^(U|O|ou|oh)$/.test(v.sound) && v.count < .22) { v.sound = 'E'; v.size *= .75; } moves.push(v); });          // a weak "was" or "to" is no pucker
    /* The strongest first; what comes too close to one that is there already is left out, unless the lips shut between them. */
    const kept = []; moves.sort((a, b) => b.count - a.count).forEach((m) => { if (kept.every((o) => { const gap = abs(o.at - m.at), split = shuts.some((s) => s.from > min(o.at, m.at) && s.to < max(o.at, m.at)); return gap >= P.apart * 1000 * (split || m.sound === 'FF' || o.sound === 'FF' ? .55 : 1); })) kept.push(m); });
    kept.push(...ready); kept.sort((a, b) => a.at - b.at);
    /* Underlined words: the first strong one of a phrase, then no more than one a second. */
    phrases.forEach((f) => { let last = -1e9; const here = kept.filter((m) => own(VOWEL, m.sound) && m.at >= f.from && m.at <= f.to), top = max(0, ...here.map((m) => m.count)); here.forEach((m) => { if (m.count >= max(.62, top * .8) && m.at - last >= PACE.accent.apart * 1000) { accents.push({ at: m.at, size: clamp(m.count) }); last = m.at; } }); });
    return { moves: kept.map(({ from, at, long, sound, size }) => ({ from, at, long, sound, size })), shuts, accents, phrases };
  }

  /* The mouth as something with weight. aim is where it should be: { sound, size }, or nothing for a closed one. Lips and jaw go there on springs of
     their own, so one movement flows into the next. step(dt, aim, volume) → { lips: { sound: share }, jaw }. */
  function mouthOf() {
    const share = {}, jaw = { x: 0, v: 0 }, spring = (s, to, dt, span) => { const w = 3.9 / span; s.v += (w * w * (to - s.x) - 2 * w * s.v) * dt; s.x += s.v * dt; };
    return {
      step(dt, aim, volume = 1, span = 0) {
        const P = PACE.speech, sound = aim ? aim.sound : 'closed'; if (!share[sound]) share[sound] = { x: 0, v: 0 }; const lips = {}; let all = 0;
        for (const k of Object.keys(share)) { spring(share[k], k === sound ? 1 : 0, dt, span || P.lips); if (k !== sound && share[k].x < .004 && abs(share[k].v) < .1) { delete share[k]; continue; } lips[k] = max(0, share[k].x); all += lips[k]; }
        for (const k in lips) lips[k] /= all || 1;
        spring(jaw, aim ? num((LOOKS[aim.sound] || LOOKS.DD)[0]) * aim.size * (P.quiet + P.loud * volume) : 0, dt, span || P.jaw); return { lips, jaw: max(0, jaw.x) };
      },
      reset() { Object.keys(share).forEach((k) => delete share[k]); jaw.x = jaw.v = 0; }
    };
  }
  /* What the mouth aims at, and how far the lips are shut, at a moment of a score. The aim is ahead of the sound, the shutting is with it. */
  function aimAt({ moves, phrases }, at) {
    const P = PACE.speech, t = at + P.lead * 1000, f = phrases.find((x) => t >= x.from - 40 && at < x.to + 30); if (!f) return phrases.some((x) => at >= x.to && at < x.to + P.wait * 1000) ? { sound: 'DD', size: .3 } : null; let m = null; for (const x of moves) { if (x.at - x.long * .4 > t) break; m = x; } if (!m || m.at < f.from - 200) return { sound: 'DD', size: .5 };
    const over = clamp((t - m.at - m.long * .55 - 40) / (P.fall * 1000)); const next = moves[moves.indexOf(m) + 1], near = next && next.at - m.at < 420 ? next : null, dip = near && t > m.at ? P.dip * sin(PI * clamp((t - m.at) / (near.at - near.long * .4 - m.at))) : 0;        // between two sounds the mouth gives way a little, also when they are the same
    return { sound: m.sound, size: m.size * (1 - (1 - P.relax) * over) * (1 - dip) };
  }
  function shutAt({ shuts }, at) {
    const S = PACE.shut; let most = 0, press = 0; for (let i = 0; i < shuts.length; i++) { const s = shuts[i], way = (o, ms) => ms * (o && min(abs(o.from - s.to), abs(s.from - o.to)) < S.near * 1000 ? 850 : 1000), close = way(shuts[i - 1], S.close), open = way(shuts[i + 1], S.open); if (at < s.from - S.close * 1000) break; if (at > s.to + open) continue; most = max(most, at < s.from ? smooth(clamp(1 - (s.from - at) / close)) : at <= s.to ? 1 : 1 - smooth(clamp((at - s.to) / open))); if (at >= s.from && at <= s.to) press = S.press * sin(PI * clamp((at - s.from) / (s.to - s.from))); } return [most, press];
  }
  /* A dip of the head and a lift of the brows around the stressed words, and the sinking at the end of a phrase. Both 0 to about .5. */
  function underline({ accents, phrases }, at, brow) {
    const A = PACE.accent, bump = (t, up, high, down) => (t < -up || t > high + down ? 0 : t < 0 ? eased(1 + t / up) : t < high ? 1 : 1 - eased((t - high) / down)); let nod = 0, lift = 0;
    accents.forEach((a, i) => { const t = (at - a.at) / 1000; if (abs(t) > 1.2) return; nod = max(nod, (A.nod[0] + (A.nod[1] - A.nod[0]) * a.size) * bump(t, A.down, .04, A.up)); if (brow(i) < A.brows) lift = max(lift, A.lift * bump(t + A.before - A.rise, A.rise, A.high + A.before - A.rise, A.fall)); });
    phrases.forEach((f) => { nod = max(nod, PACE.phrase.settle * bump((at - f.to) / 1000 - .12, .3, .12, .7)); }); return [nod, lift];
  }

  /* ---- Strips as a graph ----
     A strip is a sheet of frames (docs/BETWEEN.md): some are key shapes, the others lie on the ways between them. Every frame is a place, frames
     that follow each other on a way are neighbours, and so are frames of different ways that look alike. So from any shape to any other there
     is a shortest way of pictures that exist, and a vowel goes to a vowel without shutting. Sums only, no pictures. */

  /* What a sound needs: the shapes it can take, the best first, and how much of the way there it goes. */
  const STEPS = {
    PP: [['shut'], 0], sil: [['shut'], 0], closed: [['shut'], 0], smile: [['shut'], 0], frown: [['shut'], 0],
    aa: [['open', 'wide', 'ajar'], 1], E: [['wide', 'open', 'ajar'], .92], I: [['wide', 'open', 'teeth', 'ajar'], .8], O: [['round', 'soft', 'ajar'], .9], U: [['round', 'soft', 'ajar'], .95], RR: [['soft', 'round', 'ajar'], .8], CH: [['soft', 'round', 'teeth'], .9],
    FF: [['teeth', 'ajar', 'wide'], .6], SS: [['teeth', 'ajar', 'wide'], .8], TH: [['ajar', 'teeth', 'open'], .8], DD: [['ajar', 'open', 'wide'], .8], nn: [['ajar', 'open', 'wide'], .8], kk: [['ajar', 'open', 'wide'], .8]
  };
  Object.assign(STEPS, { small: [['ajar', 'open', 'wide'], 1], open: [['open', 'wide', 'ajar'], 1], wide: [['wide', 'open', 'ajar'], 1], round: [['round', 'soft', 'ajar'], 1], teeth: [['teeth', 'wide', 'ajar'], 1], ih: STEPS.I, ee: STEPS.I, oh: STEPS.O, ou: STEPS.U });

  /* graphOf(strip) → { way(a, b), place(sound, share), key(name), cut(a, b), reach }: way gives the frames from a to b, both included. */
  function graphOf({ count, keys, ways, links }) {
    const near = Array.from({ length: count }, () => new Set()), known = new Map(), join = (a, b) => { near[a].add(b); near[b].add(a); };
    ways.forEach(([, , frames]) => frames.forEach((f, i) => { if (i) join(frames[i - 1], f); })); links.forEach(([a, b]) => join(a, b));
    /* All the shortest ways that start at a, found once. */
    const from = (a) => { if (!known.has(a)) { const back = new Array(count).fill(-1), line = [a]; back[a] = a; for (const x of line) near[x].forEach((y) => { if (back[y] < 0) { back[y] = x; line.push(y); } }); known.set(a, back); } return known.get(a); };
    const way = (a, b) => { const back = from(a); if (back[b] < 0) return [a, b]; const out = [b]; while (out[0] !== a) out.unshift(back[out[0]]); return out; };
    const key = (name) => (own(keys, name) ? keys[name] : -1);
    /* With clear mouths behind the calm ones ordinary speech stays in the middle, and only what is stressed goes to the end. */
    const reach = key('openMid') >= 0 ? PACE.strip.clear : PACE.strip.reach;
    /* A strip whose drawings follow each other without pictures between: each step is as long as a whole way. */
    const long1 = ways.reduce((n, w) => n + w[2].length - 1, 0) / max(1, ways.length), pace = clamp(4 / max(1, long1), 1, 4);
    /* Two drawings that follow each other with no picture between: one or the other is shown, never a mixture. */
    const cuts = new Set(ways.filter((w) => w[2].length === 2).map((w) => w[2].slice().sort((a, b) => a - b).join())), cut = (a, b) => cuts.has((a < b ? [a, b] : [b, a]).join());
    return { way, key, reach, pace, cut, place(sound, share = 1) { const [shapes, most] = STEPS[sound] || STEPS.DD, to = shapes.map(key).find((k) => k >= 0); if (!most || to === undefined) return key('shut'); if (pace > 2 && most * share < .55) return key('shut'); const road = way(key('shut'), to); return road[round(clamp(most * share) * (road.length - 1))]; } };
  }

  /* ---- A mouth that plays pictures ----
     The mouth is always somewhere on the graph: at a frame, or between two neighbours, which are then mixed. It has a goal and a moment to be
     there, and moves so that it arrives exactly then and stands still. A new goal takes the speed along. So no picture is ever jumped to. */

  /* stepsOf(score, graph): where the mouth has to be, and when, in ms: [{ from, due, sound, size }]. It leaves for a place at `from`. */
  function stepsOf(S, graph) {
    const P = PACE.speech, G = PACE.strip, S1 = PACE.shut, list = [], add = (due, hold, sound, size, firm) => list.push({ due, hold, sound, size, firm: !!firm });
    S.moves.forEach((m) => add(m.from + G.after * 1000, m.from + m.long * .55, m.sound, m.size)); S.shuts.forEach((s) => add(s.from, s.to, 'PP', 0, true));
    S.phrases.forEach((f, i) => { const next = S.phrases[i + 1], shut = f.to + (P.wait + P.end) * 1000; if (!next || next.from > f.to + 260) add(f.to + 110, f.to + P.wait * 1000, 'DD', .55); if (!next || next.from > shut + 120) add(shut, shut, 'sil', 0); });
    list.sort((a, b) => a.due - b.due || b.firm - a.firm);
    /* Nothing is shown for less than two drawings of a film, except lips that have to meet: then what came before gives way. After them the mouth needs a moment to open. */
    const kept = []; list.forEach((e) => { const last = kept[kept.length - 1]; if (last && last.firm && !e.firm) e.due = max(e.due, last.hold + S1.open * 1000); else if (last && e.due - last.due < G.least * 1000) { if (!e.firm || last.firm) return; if (e.due - last.due < G.least * 600) kept.pop(); } kept.push(e); });
    /* Between two sounds that are far apart, or the same, the mouth gives way. */
    const out = []; kept.forEach((e, i) => {
      out.push(e); const next = kept[i + 1]; if (!next || !e.size || !next.size) return; const free = next.due - 100 - max(e.hold, e.due + 60);
      if (free > P.fall * 1000) add2(e.hold + P.fall * 1000, e, P.relax); else if (next.due - e.due > 150 && graph.way(graph.place(e.sound, e.size * graph.reach), graph.place(next.sound, next.size * graph.reach)).length < 5) add2((e.due + next.due) / 2, e, 1 - P.dip);
    });
    function add2(due, e, share) { out.push({ due, hold: due, sound: e.sound, size: e.size * share }); }
    /* It leaves as soon as the last sound lets go of it, and takes the time there is: so it is always on its way, and rests only on a sound. */
    let at = graph.key('shut'), free = -1e9, before = -1e9; out.forEach((e) => {
      const to = graph.place(e.sound, e.size * graph.reach), far = graph.way(at, to).length - 1, least = clamp(far * G.each * graph.pace, e.firm && far ? S1.close * .85 : G.quick, G.slow) * 1000, most = (e.firm ? max(S1.close, G.quick) : G.slow) * 1000;
      e.from = max(before, min(max(free, e.due - most), e.due - least)); free = e.firm ? e.hold : max(e.due, min(e.hold, e.due + 90)); before = e.firm ? e.hold : e.due; at = to;
    }); return out;
  }

  /* As far towards `to` as there is time for: from a, and so that it is still possible to be at `next` in time. ms: the time for either. */
  function within(graph, a, to, next, before, after) {
    const G = PACE.strip, some = (ms) => max(1, floor(ms / 1000 / G.each / graph.pace)), out = graph.way(a, to), near = out[min(out.length - 1, some(before))]; if (next < 0) return near; const back = graph.way(near, next); return back[max(0, back.length - 1 - some(after))];
  }

  function walkerOf(graph) {
    let shows = -1, shown = 0, held = 0, road = [graph.key('shut')], x = 0, v = 0, goal = road[0], left = 0, plan = null, planned = null, now = null;
    /* Turn towards another place: on from the neighbour that is nearer to it. */
    const head = (to) => {
      if (to === goal) return; goal = to; const i = min(floor(x), max(0, road.length - 2)), a = road[i], b = road.length > 1 ? road[i + 1] : a, u = x - i; if (a === b) { road = graph.way(a, to); x = v = 0; return; }
      const A = graph.way(a, to), B = graph.way(b, to); if (u + A.length <= 1 - u + B.length) { road = [b].concat(A); x = 1 - u; v = -v; } else { road = [a].concat(B); x = u; }
    };
    return {
      /* step(dt, { score, at, volume } or { sound, size }) → [frame, its neighbour, how far towards it]. */
      step(dt, ask) {
        const G = PACE.strip; let to = graph.key('shut'), due = 0;
        if (ask.score) {
          if (planned !== ask.score) { planned = ask.score; plan = stepsOf(ask.score, graph); } let e = null; for (const s of plan) { if (s.from > ask.at) break; e = s; }
          if (e !== now) { const last = now; now = e; if (e) { const next = plan[plan.indexOf(e) + 1], loud = graph.reach * (PACE.speech.quiet + PACE.speech.loud * ask.volume); e.place = e.firm || !e.size ? graph.key('shut') : within(graph, last && last.place !== undefined ? last.place : graph.key('shut'), graph.place(e.sound, e.size * loud), next && next.firm ? graph.key('shut') : -1, e.due - (last ? last.firm ? last.hold : last.due : e.due - 1e3), next && next.firm ? next.due - e.due : 0); } } if (e) { to = e.place; due = (e.due - ask.at) / 1000; }
        } else { now = null; to = graph.place(ask.sound, ask.size * graph.reach); }
        const was = goal; head(to); const last1 = road.length - 1; held = to !== graph.key('shut') && last1 && left <= 0 && goal === was ? held + max(0, dt) : 0;
        /* A sound that is held breathes a little: nobody holds a mouth like a photograph. */
        const end = last1 - min(last1, G.drift / graph.pace) * sin(PI * held / G.swell) ** 2; if (ask.score) left = due; else if (goal !== was) left = clamp((end - x) * G.each * graph.pace, G.quick, G.slow); else left -= dt; if (ask.score && due <= 0 && end - x > .02) left = max(left, .001);
        if (!(dt > 0)) { x = end; v = 0; }
        for (let t = dt; t > 1e-6; t -= 1 / 240) { const h = min(t, 1 / 240), T = max(left + t - h, 0), d = end - x; if (T < 1 / 120) { const most = h / G.top / graph.pace; x += clamp(d, -most, most); v = 0; continue; } v += (6 * d - 4 * v * T) / (T * T) * h; v = clamp(v, -1 / G.top / graph.pace, 1 / G.top / graph.pace); x = clamp(x + v * h, 0, last1); }
        /* Drawing to drawing: each one is seen for a moment at least, or it reads as a fault. */
        if (graph.pace > 2) { const next = road[round(x)]; shown += max(0, dt); if (next !== shows && (shown >= G.still || shows < 0 || !(dt > 0))) { shows = next; shown = 0; } return [shows, shows, 0]; }
        const i = min(floor(x), max(0, last1 - 1)); return [road[i], road[min(i + 1, last1)], last1 ? x - i : 0];
      },
      /* How many pictures it is away from shut. */
      get open() { const i = min(floor(x), max(0, road.length - 2)), far = (f) => graph.way(graph.key('shut'), f).length - 1; return road.length > 1 ? far(road[i]) + (far(road[i + 1]) - far(road[i])) * (x - i) : far(road[0]); },
      reset() { shows = -1; shown = 0; road = [graph.key('shut')]; x = v = held = 0; goal = road[0]; plan = planned = now = null; left = 0; }
    };
  }

  /* ---- A laugh ----
     A laugh is a row of short breaths: quick at first, then slower and smaller, and the shoulders shake with each. laughAt(t) says, t seconds
     after it began, how far the face is open (0 the quiet laugh, 1 the whole one; between two breaths the jaw rises, but does not close) and how the body shakes (-1 to 1); null when it is over. */
  function laughAt(t) {
    const L = PACE.laugh; if (t < L.in) return { open: eased(t / L.in), shake: .6 * sin(PI * t / L.in), size: eased(t / L.in), first: true };
    let at = t - L.in, long = L.first, size = 1; for (let i = 0; i < L.bounces; i++) { if (at < long) return { open: 1 - (1 - L.low) * size * (.5 - .5 * cos(2 * PI * at / long)), shake: size * sin(2 * PI * at / long), size }; at -= long; long *= L.slower; size *= L.fade; }
    return at < L.out ? { open: 1 - eased(at / L.out), shake: 0, size: size * (1 - at / L.out) } : null;
  }

  /* A mood as a sheet of frames: rest, the quiet laugh, the whole one, and what lies between. Mouth and eyes each have their place on that line and move
     on it like things with weight. The first picture after the quiet laugh is passed over when there are more: in it the teeth come through a lip that is
     still shut. The mouth starts from rest and only when the words have let go of it, so a shut mouth is never seen through an open
     one; the eyes go with it as far as the quiet laugh and stay narrow there, and while it speaks they smile a little.
     A laugh takes the pictures from rest to the whole one evenly; one that begins in a laughing face goes on from there. step(dt, { much, laugh, words, free }) → [frame of the mouth, its neighbour, how far towards it, how far from rest, and the same four for the eyes]. */
  function moodOf(strip, name) {
    const graph = graphOf(strip), past = (way) => way.slice(way.length > 4 ? 2 : 1), last = own(strip.keys, name) ? name : Object.keys(strip.keys).find((k) => k !== 'rest' && k !== 'laugh'), some = graph.key('laugh'), line = some < 0 ? graph.way(graph.key('rest'), graph.key(last)) : graph.way(graph.key('rest'), some).concat(past(graph.way(some, graph.key(last)))), end = line.length - 1, half = some < 0 ? Math.ceil(end / 2) : line.indexOf(some), top = some < 0 ? end : half; let glad = 0; const mouth = { x: 0, v: 0 }, eyes = { x: 0, v: 0 };
    const go = (s, to, dt, w) => { if (!(dt > 0)) { s.x = to; s.v = 0; } for (let t = dt; t > 1e-6; t -= 1 / 240) { const h = min(t, 1 / 240); s.v += (w * w * (to - s.x) - 2 * w * s.v) * h; s.x = clamp(s.x + s.v * h, 0, end); } const i = min(floor(s.x), end - 1); const u = s.x - i; return [line[i], line[i + 1], graph.cut(line[i], line[i + 1]) ? round(u) : u, s.x]; };          // what follows in one step is never seen through what came before
    return {
      cuts: graph.pace > 2,
      get narrow() { return some < 0 ? 0 : eyes.x / half; },
      step(dt, { much, laugh, words, free, lids = 0 }) {
        const L = PACE.looks, w = 3.9 / (laugh ? L.laugh : L.go), on = clamp(much); glad = on > 0 && !words ? glad + max(0, dt) : 0; const whole = glad < L.whole || !(dt > 0);
        const m = go(mouth, words || !free ? 0 : laugh ? (laugh.first && some >= 0 ? max(end * laugh.size, min(mouth.x, half + (end - half) * PACE.laugh.low)) : half + (end - half) * laugh.open) : (!whole ? half : some < 0 ? end : half + (end - half) * (1 - L.alive * (.5 - .5 * cos(2 * PI * glad / L.breath)))) * on, dt, w);
        const to = graph.pace > 2 && !words && on && mouth.x > .5 ? top : words ? round(top * L.words * on) : max(min(mouth.x, laugh || whole ? top : round(top * L.calm)), round(top * L.words * on)); /* Under a shut lid the eyes are changed at once, so that a blink opens into the laugh and not to a wide eye. */
        const glad1 = on > 0 && !words && free; if (glad1 && lids > .6) { eyes.x = top; eyes.v = 0; } return m.concat(go(eyes, glad1 && lids > .6 ? top : to, dt, on && !laugh && to < eyes.x ? 3.9 / L.ease : 3.9 / (graph.pace > 2 ? L.laugh : max(L.eyes, laugh ? L.laugh : L.go))));
      },
      reset() { mouth.x = mouth.v = eyes.x = eyes.v = glad = 0; }
    };
  }

  /* ---- A head that is drawn from several sides ----
     The strip `turn`: the whole head as frames, from one side over the front to the other. The number in the name of a key is its angle in degrees, and the
     frames between two keys lie evenly between their angles; so the head turns evenly however the frames are spread. It moves like a head: soon under
     way, slow to arrive. Lids, mouth, moods and the parts that move by themselves belong to the front, so they are seen there only.
     step(dt, side, home) → the frame to show, or -1 at the front. side: -1 all the way to the left of the picture, 1 to the right.
     home: 'back' when it is about to speak, 'now' when the voice is already there: the mouth is drawn from the front only. */
  function aroundOf(strip) {
    const graph = graphOf(strip), front = graph.key('front'), places = [[0, -1]]; let x = 0, v = 0, goal = 0;
    ['left', 'right'].forEach((s, n) => {
      let from = 0, last = front; const sign = n ? 1 : -1; Object.keys(strip.keys).filter((k) => k.startsWith(s)).map((k) => [num(parseFloat(k.slice(s.length)), 30), strip.keys[k]]).sort((a, b) => a[0] - b[0])
        .forEach(([to, f]) => { const way = graph.way(last, f); way.forEach((g, i) => { if (i) places.push([sign * (from + (to - from) * i / (way.length - 1)), g]); }); from = to; last = f; });
    });
    const ends = [min(...places.map((p) => p[0])), max(...places.map((p) => p[0]))];
    return {
      step(dt, side, home) {
        const to = clamp(side, -1, 1) * (side < 0 ? -ends[0] : ends[1]), w = 3.9 / PACE.around[home || 'go']; goal = to; if (!(dt > 0)) { x = to; v = 0; }
        for (let t = dt; t > 1e-6; t -= 1 / 240) { const h = min(t, 1 / 240); v += (w * w * (to - x) - 2 * w * v) * h; x += v * h; } if (abs(to - x) < .05 && abs(v) < .5) { x = to; v = 0; }
        return places.reduce((a, b) => (abs(b[0] - x) < abs(a[0] - x) ? b : a))[1];
      },
      /* The same side with its lids down, where that is drawn: only where a key stands, so not on the way. */
      lidded(frame, much) { const at = Object.keys(strip.lids || {}).find((k) => own(strip.keys, k) && strip.keys[k] === frame), l = at && strip.lids[at], is = (n) => Number.isInteger(n) && n >= 0 && n < strip.count; if (!plain(l) || !is(l.down)) return frame; return is(l.half) ? (much > .7 ? l.down : much > .25 ? l.half : frame) : much > .5 ? l.down : frame; },
      get angle() { return x; }, get rests() { return x === goal; }, reset() { x = v = goal = 0; }
    };
  }

  /* ---- What belongs to the person, and what stands still ----
     A room does not move when somebody turns their head. figureOf finds the background of a picture that is not cut out: what hangs together
     with its upper edge and is of one kind. It gives a small sheet, white where the figure is and a little around it, black where nothing
     may move; null where the background is too busy to tell. */
  function figureOf(image, size, h) {
    const N = 128, c = canvasOf(N, N), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(image, 0, 0, N, N); const m = g.getImageData(0, 0, N, N), d = m.data, back = new Uint8Array(N * N), list = [], apart = (i, j) => abs(d[i * 4] - d[j * 4]) + abs(d[i * 4 + 1] - d[j * 4 + 1]) + abs(d[i * 4 + 2] - d[j * 4 + 2]);
    const from = (i, j) => { if (!back[i]) { back[i] = 1; list.push([i, j]); } }; for (let i = 0; i < N; i++) { from(i, i); if (i < h.y / size[1] * N) { from(i * N, i * N); from(i * N + N - 1, i * N + N - 1); } }
    while (list.length) { const [i, seed] = list.pop(), x = i % N; for (const j of [x ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) if (j >= 0 && j < N * N && !back[j] && apart(i, j) < 20 && apart(j, seed) < 90) { back[j] = 1; list.push([j, seed]); } }
    let inside = 0, wrong = 0, all = 0; for (let i = 0; i < N * N; i++) { all += back[i]; const x = ((i % N + .5) / N * size[0] - h.x) / (h.w * .42), y = ((floor(i / N) + .5) / N * size[1] - h.y) / (h.h * .42); if (x * x + y * y < 1) { inside++; wrong += back[i]; } } if (all < N * N * .08 || wrong > inside * .03) return null;
    let f = Float32Array.from(back, (v) => 1 - v); const wide = (r, how) => { for (const step of [1, N]) f = f.map((_, i) => { const at = step === 1 ? i % N : floor(i / N); let v = how === 'most' ? 0 : 0, n = 0; for (let k = max(-r, -at); k <= min(r, N - 1 - at); k++) { v = how === 'most' ? max(v, f[i + k * step]) : v + f[i + k * step]; n++; } return how === 'most' ? v : v / n; }); };
    wide(8, 'most'); wide(3, 'mean'); wide(3, 'mean'); f.forEach((v, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v * 255; d[i * 4 + 3] = 255; }); g.putImageData(m, 0, 0); return c;
  }

  /* ---- Pieces of a picture that move by themselves ---- */

  /* A bone: a piece of the picture that turns about the place where it is attached, softer towards there: an ear, a tail, a lock of
     hair, a hand. Each way of moving gives its turn in radians and how much longer it gets, from what is going on:
     c the channels, t the time, up which way is up, s a small memory of its own, dt. */
  const WAYS = {
    sways(c, t, up, s, dt) { const pull = c('head.turn') * .22 + c('head.tilt') * .25 + c('body.lean') * .2; s.v = num(s.v) + ((pull - num(s.x)) * 90 - num(s.v) * 5) * dt; s.x = num(s.x) + s.v * dt; return [(s.x - pull) * 1.5 + .045 * sin(t * 1.4 + s.n * 2), 0]; },
    twitches(c, t, up, s) { if (!(s.due >= 0)) s.due = t + 1 + s.n * 1.3; const k = (t - s.due) / .4; if (k > 1) s.due = t + 2.5 + 5 * abs(sin(t * 7.3 + s.n * 3)); return [k > 0 && k < 1 ? .2 * sin(PI * 2 * k) * (1 - k * .4) : 0, 0]; },
    bounces: (c, t, up, s) => [up * .16 * c('voice') + .02 * sin(t * 1.1 + s.n), .07 * c('voice')],
    wags(c, t, up, s, dt) { const glad = clamp(c('brows.lift') * 1.6 + c('voice')); s.x = num(s.x) + (glad - num(s.x)) * min(1, dt * 3); s.p = num(s.p) + dt * (3 + 11 * s.x); return [(.06 + .2 * s.x) * sin(s.p), 0]; },
    feels: (c, t, up) => { const mood = clamp(c('brows.lift') * .9 + min(0, c('brows.tilt')) * 1.5, -1, 1); return [up * .32 * mood, .1 * mood]; },
    waves: (c) => [.27 * c('wave'), 0],
    /* A long thing that hangs from the head, a pigtail or a scarf's end: the top goes along, the middle comes later and the tip last, each swings out, and
       a tilt leaves it hanging down. The third number is how much further the tip has turned than the middle. */
    hangs(c, t, up, s, dt, b) { const pull = (c('head.turn') * .1 + c('head.tilt') * .17 + c('body.lean') * .05) * b.reach; [['x', 'v', pull, 62, 5.2], ['y', 'w', num(s.x), 34, 3.6]].forEach(([x, v, to, k, damp]) => { s[v] = num(s[v]) + ((to - num(s[x])) * k - num(s[v]) * damp) * dt; s[x] = num(s[x]) + s[v] * dt; }); return [(s.x - pull) + .008 * sin(t * .9 + s.n * 2), 0, (s.y - s.x) * .9 + .014 * sin(t * .9 - 1.1 + s.n * 2)]; },
    /* An animal's ear: up with a glad face, back with a sad or an angry one, and now and then a quick twitch of one of them. */
    perks(c, t, up, s, dt) {
      const mood = clamp(c('brows.lift') * .9 + min(0, c('brows.tilt')) * 1.5 + c('voice') * .12, -1, 1); s.x = num(s.x) + (mood - num(s.x)) * min(1, dt * 9); if (!(s.due >= 0)) s.due = t + 1.2 + s.n * 1.7; const k = (t - s.due) / .34; if (k > 1) s.due = t + 2.2 + 5 * abs(sin(t * 7.3 + s.n * 3));
      return [up * .22 * s.x - (k > 0 && k < 1 ? up * .17 * sin(PI * 2.5 * k) * (1 - k) ** 1.2 * 1.6 : 0), .07 * s.x];
    },
    stays: () => [0, 0]
  };
  const BONES = 12;

  /* ---- Springs: the solver, and nothing else ----
     Based on: the damped harmonic oscillator held at a moving base ("second-order dynamics"; D. Holden, Spring Roll Call), with semi-implicit Euler in small
     fixed steps (G. Fiedler, Fix Your Timestep; Macklin and others, Small Steps in Physics Simulation, 2019).
     A mass on a damped spring that is held by something that moves. It stays behind when that starts, goes too far when it stops, and comes to rest.
     It knows no pictures: numbers in, numbers out, so it serves a pigtail, a chest or a jaw alike.

       const s = springOf({ hz: 2, damp: .3 });
       const [x, y] = s.step(dt, [goalX, goalY], [pullX, pullY]);      // how far it is from its goal now, in the units of the goal

     hz: how often it swings in a second; damp: 0 swings for ever, 1 comes to rest without a swing. After 3 / (6.3 * hz * damp) seconds a twentieth is left.
     pull: where it would rest, counted from the goal (weight, a breath). heavy, over: above its rest it is softer and below it stiffer, by the share
     heavy, whole at the distance over: so it goes round over the top and turns quickly at the bottom, as a thing with weight does.
     s.rests is true when it stands still; then it gives exactly its pull. s.reset() puts it at its goal at the next step. */
  const STEP = 1 / 240;
  function springOf({ hz, damp, heavy = 0, over = 1 }) {
    const w = 2 * PI * hz, k = w * w, d = 2 * damp * w; let at = null, v = [0, 0], was = null, left = 0, rests = true;
    const still = (goal, pull) => { was = [goal[0] + pull[0], goal[1] + pull[1]]; at = was.slice(); v = [0, 0]; left = 0; rests = true; return pull.slice(); };
    return {
      get rests() { return rests; }, get speed() { return v; }, reset() { at = null; },
      /* Steps of one length, and between two pictures the goal moves evenly: so it is the same at 30 and at 120 pictures a second. */
      step(dt, goal, pull = [0, 0]) {
        const to = [goal[0] + pull[0], goal[1] + pull[1]], sound = to[0] - to[0] === 0 && to[1] - to[1] === 0; if (!at || !(dt > 0) || dt > .4 || !sound) return still(goal.map((n) => num(n)), pull.map((n) => num(n)));
        const go = [(to[0] - was[0]) / dt, (to[1] - was[1]) / dt], from = was, before = left; left += dt; let n = 0;
        while (left >= STEP) { left -= STEP; n++; const t = n * STEP - before; for (let i = 0; i < 2; i++) { const off = from[i] + go[i] * t - at[i], own1 = i && heavy ? 1 - heavy * clamp(off / over, -1, 1) : 1; v[i] += (k * own1 * off + d * (go[i] - v[i])) * STEP; at[i] += v[i] * STEP; } }
        was = to; rests = max(abs(at[0] - to[0]), abs(at[1] - to[1])) < .02 && max(abs(v[0]), abs(v[1]), abs(go[0]), abs(go[1])) < .2; if (rests) return still(goal, pull);
        return [0, 1].map((i) => at[i] + (v[i] - go[i]) * left - to[i] + go[i] * left + pull[i]);          // what is left of a step is carried on
      }
    };
  }
  /* A second spring that hangs on the first, softer and later: what is far from where a thing is held. Gives both: [[x, y], [x, y]], the second counted
     from the first. */
  function chainOf(how, softer = .78) {
    const one = springOf(how), two = springOf(Object.assign({}, how, { hz: how.hz * softer }));
    return { get rests() { return one.rests && two.rests; }, reset() { one.reset(); two.reset(); }, step(dt, goal, pull) { const a = one.step(dt, goal, pull), b = two.step(dt, [goal[0] + a[0], goal[1] + a[1]]); return [a, b]; } };
  }
  /* Whether things still swing so that it is seen: step(dt, their places) at every picture. Turns in radians and ways in heights of the head: the slow ways
     of a character at rest stay below `least` a second. At its far end a swing stands for a moment and is not over yet: so it counts for `lasts` longer. */
  function stirsOf(least = .16, lasts = .3) {
    let was = null, left = 0;
    return { get on() { return left > 0; }, reset() { was = null; left = 0; }, step(dt, now) { if (dt > 0) left = was && now.some((n, i) => abs(n - num(was[i])) > least * dt) ? lasts : max(0, left - dt); was = now; } };
  }
  /* Near its most it goes on ever more slowly, and never beyond. */
  const nearing = (n, most) => (most > 0 ? most * Math.tanh(n / most) : 0);
  /* ---- Springs: a soft body, for whatever is round and full ----
     Based on: linear elasticity (the Navier-Cauchy equation) on a grid, with waves that run out from a blow as in Dynamic Kelvinlets (de Goes and James,
     SIGGRAPH 2018), a tie to what carries it (a Winkler foundation), soft tissue that gets stiffer the more it is stretched and is already stretched by its
     own weight (Y. C. Fung, Biomechanics), inner friction that grows with the change of shape (Kelvin and Voigt), frames that turn and speed up (d'Alembert),
     and semi-implicit Euler in small fixed steps, with implicit sums for what could grow without end (Baraff and Witkin, SIGGRAPH 1998). Own code.
     One spring moves a part as one lump. Here every place of it has its own weight and hangs on its neighbours, so a blow starts where it lands and runs
     through the rest, what is pressed in comes out around it, and what is far from the bone comes last. It knows no pictures, no body and no up or down:

       const b = fleshOf({ w, h, free, hold, thick, hz: 2, damp: .2, ripple: .45, firm: 1, most: 6, drawn: [0, 1] });
       b.step(dt, [x, y, angle], [gx, gy]);      // where what carries it is now, and which way weight pulls it, seen from the part
       b.hit({ at, to: [1, 0, -.6], size, hard });      // a slap, a poke, a drop of water
       const p = b.press({ at, size }); p.to([x, y, z]); p.free();      // a hand that stays: pushes, pulls, lets go

     Lengths in cells of its grid. free: 0 where it is held fast, 1 where it may move. hold: how firmly each place is tied to what is behind it, 1 as usual:
     the same all over for what faces us, more towards one side for what hangs from there. thick: how thick it is there; thin places stay flat. weighs: how
     much of its own weight a place feels, 0 for a background that only goes along. joined: how well a place hands on to its neighbours, low in a fold
     between two halves, so that each half swings by itself and still knocks on the other; apart: how unlike the two halves are, 0 for twins in step.
     x, y of what carries it: where the pivot is, in the picture; angle in radians, from x towards y. The grid turns with it.
     hz: how often it swings in a second, measured on this very shape and not guessed. ripple: how much of its stiffness lies between neighbours: 0 a lump
     of jelly on many springs, 1 a drum. firm: how hard it is to press together. most: beyond this it gets stiffer and stiffer. sag: the share of its most
     that a weight of 1 makes it hang. drawn: the weight it was drawn under. Under that same weight it stands as drawn, at nothing but noughts, and as it
     hangs already it turns slowly at the top and quickly at the bottom. Left out, it was drawn without weight, and any weight makes it sag.
     late: how many seconds after the rest each place feels what its carrier does: a jerk runs through it from where it hangs. rise: how much stiffer it is
     against going up than down, seen from its weight: 1 twice as much, and what holds it catches it there; it sinks deep and is thrown up little. open: its border is free and not held.
     b.at: x, y, z of every place, z towards us. After hit or step the same calls give the same numbers, always. */
  function fleshOf({ w, h, free, hold, thick, weighs, joined, hz = 2, damp = .2, ripple = .45, firm = 1, most = 6, sag = .5, drawn = [0, 0], apart = .16, late, rise = 0, open = false, pivot = [w / 2, h / 2] }) {
    const n = w * h, all = (list, v) => list || new Float32Array(n).fill(v), may = all(free, 1), deep = all(thick, max(w, h) * .3), feels = all(weighs, 1), joins = all(joined, 1), tie = Float32Array.from(all(hold, 1));
    const live = Int32Array.from({ length: n }, (_, i) => i).filter((i) => may[i] > .5), many = live.length, at = new Float32Array(n * 3), p = new Float32Array(n * 3), v = new Float32Array(n * 3), f = new Float32Array(n * 3), lies = new Float32Array(n * 3), base0 = new Float32Array(n * 3);
    /* The halves: what hangs together without a fold and has weight of its own. They are never twins: every other one, by size, is a little firmer. */
    const seen = new Uint8Array(n), half = new Int8Array(n), lobes = [], whole = (i) => may[i] > .5 && joins[i] >= .5 && feels[i] > .5;
    live.forEach((s) => { if (seen[s] || !whole(s)) return; const todo = [s], lobe = []; seen[s] = 1; lobes.push(lobe); while (todo.length) { const i = todo.pop(), x = i % w; lobe.push(i); [x && i - 1, x < w - 1 && i + 1, i >= w && i - w, i < n - w && i + w].forEach((j) => { if (j !== false && !seen[j] && whole(j)) { seen[j] = 1; todo.push(j); } }); } });
    lobes.sort((a, b) => b.length - a.length || a[0] - b[0]).forEach((lobe, q) => lobe.forEach((i) => { half[i] = q % 2 ? -1 : 1; }));
    const own1 = (i) => (lobes.length > 1 ? 1 + half[i] * apart / 2 : 1); live.forEach((i) => { tie[i] = max(.01, tie[i]) * own1(i); });
    /* Neighbours: the two places and how well they are joined; those of a fold last, with the way they face. Then squares of four, for what is pressed together. */
    const near = [], fold = [], square = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; [[x < w - 1, i + 1], [y < h - 1, i + w]].forEach(([in1, j], a) => { if (in1 && (open ? may[i] > .5 && may[j] > .5 : may[i] > .5 || may[j] > .5)) { const c = min(joins[i], joins[j]); (c < .5 ? fold : near).push([i * 3, j * 3, c < .5 ? c * c : c * own1(may[i] > .5 ? i : j), a]); } });
      if (x < w - 1 && y < h - 1) { const q = [i, i + 1, i + w, i + w + 1]; if (open ? q.every((k) => may[k] > .5) : q.some((k) => may[k] > .5)) square.push([i * 3, min(...q.map((k) => joins[k])), .25 / max(1, q.reduce((s, k) => s + deep[k], 0) / 4)]); }
    }
    const links = near.concat(fold), plain = near.length, LI = Int32Array.from(links, (l) => l[0]), LJ = Int32Array.from(links, (l) => l[1]), LC = Float32Array.from(links, (l) => l[2]), LA = Int8Array.from(links, (l) => l[3]), QI = Int32Array.from(square, (q) => q[0]), QC = Float32Array.from(square, (q) => q[1]), QT = Float32Array.from(square, (q) => q[2]);
    /* What is in a half stays in it: which way each place of its surface must go to make room, and how much room that is. */
    const rooms = lobes.map((lobe) => { const way = new Float32Array(lobe.length * 3); let all = 0; lobe.forEach((i, q) => { const x = i % w; way[q * 3] = x && x < w - 1 ? (deep[i - 1] - deep[i + 1]) / 2 : 0; way[q * 3 + 1] = i >= w && i < n - w ? (deep[i - w] - deep[i + w]) / 2 : 0; way[q * 3 + 2] = 1; for (let a = 0; a < 3; a++) all += way[q * 3 + a] ** 2; }); return { at: Int32Array.from(lobe, (i) => i * 3), way, all }; });
    let K = 1, C = 0, B = 0, P = 0;           // the tie, between neighbours, against being pressed together, against losing what is in it
    /* What pulls every place back, for places `p`, and the friction `rub` between neighbours at speeds `u`. What one place gives the next one gets, so
       nothing is won or lost but by friction. In a fold two halves part easily and meet hard; `shut` is false where only the parting counts. */
    function tugs(p, u, out, rub, shut) {
      out.fill(0);
      for (let q = 0; q < many; q++) { const j = live[q] * 3, k = K * tie[live[q]]; out[j] = -k * p[j]; out[j + 1] = -k * p[j + 1]; out[j + 2] = -k * 1.6 * p[j + 2]; }
      for (let q = 0; q < LI.length; q++) {
        const i = LI[q], j = LJ[q], c = C * LC[q], r = rub * LC[q]; let x = (p[j] - p[i]) * c + (u[j] - u[i]) * r, y = (p[j + 1] - p[i + 1]) * c + (u[j + 1] - u[i + 1]) * r; const z = (p[j + 2] - p[i + 2]) * c + (u[j + 2] - u[i + 2]) * r;
        if (q >= plain && shut) { const a = LA[q], d = p[j + a] - p[i + a]; if (d < 0) { const s = d * C + min(0, u[j + a] - u[i + a]) * rub; if (a) y = s; else x = s; } }
        out[i] += x; out[i + 1] += y; out[i + 2] += z; out[j] -= x; out[j + 1] -= y; out[j + 2] -= z;
      }
      const row = w * 3;
      if (B) for (let q = 0; q < QI.length; q++) {
        const a = QI[q], b = a + 3, d = a + row, e = d + 3, t = QT[q], swell = (p[b] + p[e] - p[a] - p[d] + p[d + 1] + p[e + 1] - p[a + 1] - p[b + 1]) / 2 + (p[a + 2] + p[b + 2] + p[d + 2] + p[e + 2]) * t, m = B * QC[q] * swell / 2, z = m * 2 * t;
        out[a] += m; out[a + 1] += m; out[b] -= m; out[b + 1] += m; out[d] += m; out[d + 1] -= m; out[e] -= m; out[e + 1] -= m; out[a + 2] -= z; out[b + 2] -= z; out[d + 2] -= z; out[e + 2] -= z;
      }
      if (P) for (let k = 0; k < rooms.length; k++) {
        const o = rooms[k], g = o.way, l = o.at; let s = 0; for (let q = 0, r = 0; q < l.length; q++, r += 3) { const j = l[q]; s += p[j] * g[r] + p[j + 1] * g[r + 1] + p[j + 2] * g[r + 2]; }
        s *= P / o.all; for (let q = 0, r = 0; q < l.length; q++, r += 3) { const j = l[q]; out[j] -= s * g[r]; out[j + 1] -= s * g[r + 1]; out[j + 2] -= s * g[r + 2]; }
      }
    }
    /* How it lies under a pull (conjugate gradients), with `more` stiffness of its own at each place; it starts from what x holds. */
    const own = new Int32Array(many * 3); live.forEach((i, q) => { for (let a = 0; a < 3; a++) own[q * 3 + a] = i * 3 + a; });
    const dot = (a, b) => { let s = 0; for (let q = 0; q < own.length; q++) s += a[own[q]] * b[own[q]]; return s; };
    function settle(load, more, x) {
      const r = new Float32Array(n * 3), d = new Float32Array(n * 3), g = new Float32Array(n * 3), m = own.length, tug = (a) => { tugs(a, a, g, 0, false); for (let q = 0; q < m; q++) { const k = own[q]; g[k] -= more[k] * a[k]; } };
      tug(x); own.forEach((k) => { d[k] = r[k] = load[k] + g[k]; }); let rr = dot(r, r); const enough = dot(load, load) * 1e-6;
      for (let k = 0; k < 400 && rr > enough; k++) { tug(d); const s = -rr / dot(d, g); for (let q = 0; q < m; q++) { const k = own[q]; x[k] += s * d[k]; r[k] += s * g[k]; } const now = dot(r, r), b = now / rr; rr = now; for (let q = 0; q < m; q++) { const k = own[q]; d[k] = r[k] + b * d[k]; } }
      return x;
    }
    /* Everything is scaled so that hz is true for small swings about the way it was drawn, and so that a weight of 1 makes it hang by its sag. */
    const wide = sqrt(max(1, live.filter((i) => feels[i] > .5).length)), one = lobes.length ? sqrt(lobes[0].length) : wide, spread = clamp(ripple, 0, .98); C = spread / (1 - spread) * wide * wide / 40; B = C * 3 * max(0, firm); P = (1 + 18 * C / wide / wide) * 100 * max(0, firm);
    const w0 = PI * hz * (1 + 1 / sqrt(1 + rise)), w2 = w0 * w0, heavy = Math.hypot(drawn[0], drawn[1]), way = heavy ? [drawn[0] / heavy, drawn[1] / heavy] : [0, 1], load = new Float32Array(n * 3), more = new Float32Array(n * 3), even = new Float32Array(n * 3), slow1 = new Float32Array(n * 3), far1 = sag * most * (heavy || 1); let scale = 1, G = 0;
    const most2 = 1 / (most * most), much = .6 * w2, stiffer = (far) => much * far * (1 + far);          // beyond its most: the stiffness that comes on top, by how far it is, squared
    const some = live.some((i) => feels[i] > 0); live.forEach((i) => { const k = some ? feels[i] : 1; load[i * 3] = way[0] * k; load[i * 3 + 1] = way[1] * k; });
    if (many) for (let turn = 0; turn < (far1 ? 4 : 1); turn++) {
      const fit = () => { settle(load, more, even); const s = settle(even, more, slow1); scale = w2 * dot(s, s) / dot(even, s); };          // the slowest swing (inverse iteration, Rayleigh's quotient)
      if (!turn) fit(); else if (heavy) { live.forEach((i) => { const j = i * 3, far = (lies[j] ** 2 + lies[j + 1] ** 2 + lies[j + 2] ** 2) * most2; for (let a = 0; a < 3; a++) more[j + a] = (stiffer(far) + much * (1 + 2 * far) * 2 * lies[j + a] ** 2 * most2) / scale; }); fit(); }
      if (!far1) break;
      live.forEach((i) => { const j = i * 3; more[j] = more[j + 1] = more[j + 2] = stiffer((lies[j] ** 2 + lies[j + 1] ** 2 + lies[j + 2] ** 2) * most2) / scale; });
      if (turn) live.forEach((i) => { for (let a = 0; a < 3; a++) lies[i * 3 + a] *= 1 / G; }); settle(load, more, lies); let top = 0; live.forEach((i) => { top = max(top, Math.hypot(lies[i * 3], lies[i * 3 + 1])); }); G = far1 / top; own.forEach((k) => { lies[k] *= G; });
    }
    K *= scale; C *= scale; B *= scale; P *= scale; const pull1 = G * scale / (heavy || 1), hangs = heavy && far1; if (!hangs) lies.fill(0);
    live.forEach((i) => { const j = i * 3, s = stiffer((lies[j] ** 2 + lies[j + 1] ** 2 + lies[j + 2] ** 2) * most2); for (let a = 0; a < 3; a++) base0[j + a] = s * lies[j + a]; });
    /* The step follows from the stiffest swing this grid can make: beside each other 4 (C + B), crosswise 8 C. Friction is never more than an eighth a step,
       and what grows with the way (stiffer, hands) is summed with how it will grow in the step: so no option, blow or hand can shake it to pieces. */
    const stiff = live.reduce((s, i) => max(s, tie[i]), 0) * K * 1.6 + rise * w2 + max(8 * C, 4 * (C + B)) * (1 + apart / 2) + P, inner = max(1, Math.ceil(STEP * sqrt(stiff / 1.3))), dt1 = STEP / inner, drag = 2 * damp * w0, thickAir = drag * .35 / w2 * C * dt1, rub = thickAir / (1 + 8 * thickAir) / dt1;
    /* What is softly tied is mostly fat, and loses more of its swing: that is why the far end comes last. But not so much that it creeps. */
    const meant = live.reduce((s, i) => s + tie[i], 0) / max(1, many), loss = Float32Array.from(live, (i) => min(max(drag, 1.4 * w0), drag * min(3, meant / tie[i]) ** .75));
    const still = .003 * most, reach = max(w, h) / 2, RX = Float32Array.from(live, (i) => (i % w - pivot[0]) * feels[i]), RY = Float32Array.from(live, (i) => (floor(i / w) - pivot[1]) * feels[i]), grip = new Float32Array(n), none = [0, 0, 0];
    /* What the carrier did in the last steps, for the places that hear of it later. */
    const wait = Float32Array.from(live, (i) => (late ? max(0, late[i]) / dt1 : 0)), LW = Int32Array.from(wait, floor), old = Math.ceil(wait.reduce((a, b) => max(a, b), 0)) + 2, heard = new Float64Array(old * 3), soft1 = rise * w2, catches = rise * w0 * .6, brake = 6 / most; let tick = 0, quiet = old, dx = 0, dy = 0;
    let was = null, moves = none, felt = null, left = 0, rests = true, hung = drawn, hands = [], blows = [];
    const rest = () => { v.fill(0); heard.fill(0); quiet = old; left = 0; rests = true; }, reset = () => { at.fill(0); p.fill(0); rest(); was = felt = null; moves = none; hung = drawn; blows = []; };
    /* A soft round spot: 1 in its middle. */
    const spot = (c, size) => { const list = []; live.forEach((i) => { const x = i % w - c[0], y = floor(i / w) - c[1], g = exp(-(x * x + y * y) / (size * size)); if (g > .01) list.push([i, g]); }); return list; };
    function small(px, py, spin, last) {
      tugs(p, v, f, rub, true);
      if (blows.length) { blows.forEach((b) => { const k = sin(PI * clamp((b.t + dt1 / 2) / b.long)) * PI / 2 / b.long; b.where.forEach(([i, g]) => { for (let a = 0; a < 3; a++) f[i * 3 + a] += b.to[a] * g * k; }); b.t += dt1; }); blows = blows.filter((b) => b.t < b.long); }
      const held = hands.length > 0; if (held) { grip.fill(0); hands.forEach((o) => { for (let a = 0; a < 3; a++) o.now[a] += o.go[a] * dt1; o.where.forEach(([i, g]) => { const k = o.k * (g - .35), c = 2 * sqrt(o.k) * (g - .35); grip[i] += (k * dt1 + c) * dt1; for (let a = 0; a < 3; a++) f[i * 3 + a] += k * (o.now[a] * g - p[i * 3 + a]); }); }); }
      let stirs = 0; const out = spin * spin, told = quiet < old, h0 = tick % old;
      for (let q = 0; q < many; q++) {
        const i = live[q], j = i * 3; if (told) { const o = LW[q], r = wait[q] - o, m = ((h0 - o + old) % old) * 3, l = ((h0 - o - 1 + old * 2) % old) * 3, k = feels[i], jr = heard[m + 2] * (1 - r) + heard[l + 2] * r; v[j] -= (heard[m] * (1 - r) + heard[l] * r) * k - jr * RY[q]; v[j + 1] -= (heard[m + 1] * (1 - r) + heard[l + 1] * r) * k + jr * RX[q]; }
        const over = soft1 ? min(0, p[j] * dx + p[j + 1] * dy) : 0, up = over * soft1, x = p[j] + lies[j], y = p[j + 1] + lies[j + 1], z = p[j + 2] + lies[j + 2], far = (x * x + y * y + z * z) * most2, s = much * far * (1 + far), d = 1 / (1 + (loss[q] + min(1, -over * brake) * catches) * dt1 + much * far * (3 + 5 * far) * dt1 * dt1 + (held ? grip[i] : 0)), a = v[j], b = v[j + 1], c = v[j + 2];
        const vx = v[j] = (a + (f[j] - s * x + base0[j] + px * feels[i] + out * RX[q] - up * dx) * dt1) * d, vy = v[j + 1] = (b + (f[j + 1] - s * y + base0[j + 1] + py * feels[i] + out * RY[q] - up * dy) * dt1) * d, vz = v[j + 2] = (c + (f[j + 2] - s * z + base0[j + 2]) * dt1) * d;
        p[j] += vx * dt1; p[j + 1] += vy * dt1; p[j + 2] += vz * dt1;
        if (last) stirs = max(stirs, (vx * vx + vy * vy + vz * vz) / w2 + ((vx - a) ** 2 + (vy - b) ** 2 + (vz - c) ** 2) / (dt1 * dt1 * w2 * w2));
      }
      tick++; quiet++; const n1 = (tick % old) * 3; heard[n1] = heard[n1 + 1] = heard[n1 + 2] = 0; return stirs;
    }
    return {
      w, h, at, get rests() { return rests; }, get inner() { return inner; }, reset,
      /* The energy in it, for checks: it only ever falls when nothing pushes. A speed belongs half a step before its place, so half a step is added. */
      get stir() {
        let e = 0; const g = new Float32Array(n * 3), held = (r) => much * r * r * most2 * (1 / 4 + r * most2 / 6), gx = felt ? (felt[0] - drawn[0]) * pull1 : 0, gy = felt ? (felt[1] - drawn[1]) * pull1 : 0; tugs(p, p, g, 0, true);
        live.forEach((i) => { const j = i * 3; let r = 0, r0 = 0; for (let a = 0; a < 3; a++) r += (p[j + a] + lies[j + a]) ** 2; const s = stiffer(r * most2); for (let a = 0; a < 3; a++) { e += (v[j + a] + (g[j + a] - s * (p[j + a] + lies[j + a]) + base0[j + a] + (a > 1 ? 0 : a ? gy : gx) * feels[i]) * dt1 / 2) ** 2 / 2 - g[j + a] * p[j + a] / 2 - base0[j + a] * p[j + a]; r0 += lies[j + a] ** 2; } e += soft1 * min(0, p[j] * dx + p[j + 1] * dy) ** 2 / 2 + held(r) - held(r0) - (gx * p[j] + gy * p[j + 1]) * feels[i]; });
        return e;
      },
      hit({ at: c, to = [0, 0, -1], size = one * .24, hard = 1, long = .035 }) { const much = hard * most * w0 * 2.2; blows.push({ where: spot(c, max(1, size)), to: to.map((k) => num(k) * much), long: max(dt1, long), t: -left }); rests = false; },
      press({ at: c, size = one * .28 }) {
        const hand = { where: spot(c, max(1, size)).filter((o) => o[1] > .35), k: 12 * w2 + C + B, now: [0, 0, 0], goal: [0, 0, 0], go: none }; hands.push(hand); rests = false;
        return { to(g) { const to = [0, 1, 2].map((a) => num(g[a])); if (to.some((k, a) => k !== hand.goal[a])) { hand.goal = to; rests = false; } }, free() { if (hands.includes(hand)) { hands = hands.filter((k) => k !== hand); rests = false; } } };
      },
      /* Steps of one length. Between two pictures what carries it, its weight and the hands go evenly, and what is left of a step is carried on: so it is
         the same at 30 and at 120 pictures a second. */
      step(dt, base = none, weight = drawn) {
        const b = [0, 1, 2].map((a) => (base[a] - base[a] === 0 ? base[a] : was ? was[a] : 0)), g = [num(weight[0]), num(weight[1])], plainly = () => abs(g[0] - drawn[0]) + abs(g[1] - drawn[1]) < 1e-3;
        if (was && !(dt > 0)) return at;
        if (!was || dt > .4) { const long = dt > .4; was = b; moves = none; felt = g; if (long) { rest(); blows = []; if (plainly() && !hands.length) { p.fill(0); at.fill(0); } else rests = false; } if (!(dt > 0) || long) return at; }
        const time = left + dt, go = b.map((k, a) => (k - was[a]) / time), jump = go.map((k, a) => k - moves[a]), slow = still * w0;
        if (rests && !blows.length && Math.hypot(jump[0], jump[1]) + abs(jump[2]) * reach < slow && go[2] * go[2] * reach < still * w2 && (abs(g[0] - hung[0]) + abs(g[1] - hung[1])) * sag * most < still) { was = b; felt = g; return at; }
        rests = false; const steps = floor(time / dt1 + 1e-6), part = dt1 / time;
        if (steps) {
          /* What carries it goes faster or slower: by its own weight it does not. Further from the turning point a turn carries it further. */
          const turn = was[2] + go[2] * dt1 / 2, c = cos(turn), s = sin(turn), jx = c * jump[0] + s * jump[1], jy = c * jump[1] - s * jump[0];
          if (jx || jy || jump[2]) { const o = (tick % old) * 3; heard[o] = jx; heard[o + 1] = jy; heard[o + 2] = jump[2]; quiet = 0; }
          const g1 = max(1e-6, Math.hypot(g[0], g[1])), g2 = min(1, g1 / (heavy || 1)) / g1; dx = g[0] * g2; dy = g[1] * g2;
          hands.forEach((o) => { o.go = o.goal.map((k, a) => (k - o.now[a]) / time); });
          let stirs = 0; const gx = (g[0] - felt[0]) * part, gy = (g[1] - felt[1]) * part;
          for (let k = 0; k < steps; k++) stirs = small((felt[0] + gx * (k + .5) - drawn[0]) * pull1, (felt[1] + gy * (k + .5) - drawn[1]) * pull1, go[2], k === steps - 1);
          left = max(0, time - steps * dt1); moves = go; was = was.map((k, a) => k + go[a] * steps * dt1); felt = [felt[0] + gx * steps, felt[1] + gy * steps]; if (left < 1e-6) { left = 0; was = b; felt = g; }
          if (stirs < still * still && quiet >= old && !blows.length && abs(felt[0] - g[0]) + abs(felt[1] - g[1]) < 1e-3 && hands.every((o) => o.goal.every((k, a) => abs(k - o.now[a]) < still))) { was = b; felt = hung = g; rest(); if (plainly() && !hands.length && go[2] * go[2] * reach < still * w2) p.fill(0); }
        } else left = time;
        for (let q = 0; q < own.length; q++) { const k = own[q]; at[k] = p[k] + v[k] * left; }
        return at;
      }
    };
  }

  /* ---- Springs: what sets them in motion ----
     Based on: the inputs with a share each of 2D character rigs.
     carried(on, at, f, size, pose, body, share) → [x, y, angle]: how far the point `at` of the picture is carried by the body now, and how the head tilts.
     pose and body are the numbers bend.js moves the picture with, so a thing hangs on exactly what is seen. on: 'head' or 'body'.
     share: how much of each cause a part feels, 1 when it is not said: turn nod tilt (the head), sway rise breath laugh (the body), push (what an app does
     to it: a poke, a jump, the tilt of a phone). */
  function carried(on, at, f, size, pose, body, share = {}, push = [0, 0]) {
    const h = f.head, of = (k) => num(share[k], 1), step1 = (from, long) => smooth(clamp((at[1] - from) / long)), low = step1(f.neck[1] - h.w * .1, h.w * .75);
    let x = (body[0] * (1 - at[1] / size[1]) + body[3] * low) * of('sway') + push[0] * of('push'), y = -body[1] * low * of('rise') - body[2] * low * of('breath') - pose[3] * step1(f.neck[1] - h.w * .125, h.w * .175) * of('laugh') + push[1] * of('push');
    if (on !== 'head') return [x, y, 0];
    const a = pose[2] * of('tilt'); x += pose[0] * .8 * of('turn') - a * (at[1] - f.neck[1]); y += pose[1] * .8 * of('nod') + a * (at[0] - f.neck[0]); return [x, y, a];
  }

  /* ---- Springs: events that move the whole figure ----
     A jump, a step, a landing: a path for the figure, in heights of its head, x to the right and y down. The figure is drawn there and its springs hang on
     the same numbers, so nothing swings without a cause that is seen. It knows neither pictures nor springs:

       const go = eventsOf(); go.start('jump', 1); const [x, y] = go.step(dt);

     Points: [ms, x, y]. Between two points it goes as a thrown thing does when `free` is there (even pull downwards), else it starts and stops softly. */
  const EVENTS = {
    jump: [[0, 0, 0], [170, 0, .035], [430, 0, -.13, 'up'], [660, 0, .03, 'down'], [860, 0, 0]],                  // down to gather, up, back, and the knees give
    hop: [[0, 0, 0], [110, 0, .015], [260, 0, -.05, 'up'], [400, 0, .012, 'down'], [540, 0, 0]],
    bob: [[0, 0, 0], [190, 0, .085], [400, 0, 0, 'up'], [610, 0, .05, 'down'], [860, 0, 0]],                      // a hop of somebody whose feet are out of the picture: only down and back, so nothing that was never drawn comes into view
    land: [[0, 0, -.13], [230, 0, .045, 'down'], [520, 0, 0]],
    startle: [[0, 0, 0], [90, .012, -.045], [420, .01, -.03], [900, 0, 0]],
    step: [[0, 0, 0], [180, .03, -.022], [380, .06, .012], [560, .06, 0], [1100, 0, 0]],
    sway: [[0, 0, 0], [450, -.06, .008], [1150, .06, .008], [1700, 0, 0]],
    lean: [[0, 0, 0], [420, 0, .04], [1300, 0, .04], [1800, 0, 0]],
    hit: [[0, 0, 0], [60, .07, .01], [420, 0, 0]]
  };
  /* What a hand does to a soft part (bodies.js), in milliseconds: `hits` are blows, `holds` a hand that comes, stays and lets go. size: a share of half the
     part's width. deep: how much of it goes into the picture, beside the direction the app gives. The figure itself stands: only where the app
     says `nudge` it gives too. */
  const TOUCHES = {
    slap: { hits: [[0, 1]], size: .5, deep: .9, hard: 1 },
    pat: { hits: [[0, 1], [240, .8]], size: .5, deep: .8, hard: .55 },
    poke: { holds: [[0, 0], [70, 1], [150, 1]], size: .24, deep: 1, far: .8, along: .3 },
    squeeze: { holds: [[0, 0], [220, 1], [640, 1]], size: .5, deep: .2, far: 1.2, along: 1, pinch: .9 }          // from two sides towards the middle, along the direction given
  };
  /* touchesOf({ hit, press, nudge }): plays them. start(name, { at, to, hard, size }) gives the parts it landed on. It goes by the steps it is given, never by a clock. */
  function touchesOf({ hit, press, nudge }) {
    let running = [];
    const level = (path, ms) => { let i = 1; while (i < path.length - 1 && path[i][0] < ms) i++; const a = path[i - 1], b = path[i]; return a[1] + (b[1] - a[1]) * smooth(clamp((ms - a[0]) / (b[0] - a[0]))); };
    return {
      get busy() { return running.length > 0; }, reset() { running.forEach((r) => r.hands.forEach((k) => k[0].free())); running = []; },
      start(name, o = {}) {
        const T = own(TOUCHES, name) && TOUCHES[name], at = Array.isArray(o.at) && o.at; if (!T || !at) return []; const way = Array.isArray(o.to) ? o.to.map((n) => num(n)) : [0, 0], long = Math.hypot(way[0], way[1]) || 1, x = way[0] / long, y = num(way[1]) / long, hard = num(o.hard, 1), size = num(o.size) || undefined;
        const r = { ms: 0, hands: [], left: [], end: 0 }; let on = [];
        if (T.hits) { const blow = (much) => hit({ at, to: [x, y, num(way[2], -T.deep)], size, share: T.size, hard: T.hard * hard * much }); on = blow(T.hits[0][1]); r.left = T.hits.slice(1).map(([ms, much]) => [ms, () => blow(much)]); r.end = T.hits[T.hits.length - 1][0]; }
        if (T.holds) { const [ax, ay] = x || y ? [x, y] : T.pinch ? [1, 0] : [0, 0]; (T.pinch ? [-1, 1] : [1]).forEach((side) => { const hand = press({ at, size, share: T.size, most: true, beside: T.pinch ? [ax * side * T.pinch, ay * side * T.pinch] : [0, 0] }), k = T.far * hard * (T.pinch ? -side : 1); on = hand.on; r.hands.push([hand, [ax * k * T.along, ay * k * T.along, num(way[2], -T.deep) * T.far * hard]]); }); r.path = T.holds; r.end = T.holds[T.holds.length - 1][0]; }
        if (!on.length) { r.hands.forEach((k) => k[0].free()); return on; } if (num(o.nudge) && nudge && (x || y)) nudge([x, y], o.nudge * hard); running.push(r); return on;
      },
      step(dt) { running = running.filter((r) => { r.ms += max(0, num(dt)) * 1000; r.left = r.left.filter(([ms, go]) => { if (ms > r.ms) return true; go(); return false; }); if (r.ms >= r.end && !r.left.length) { r.hands.forEach((k) => k[0].free()); return false; } r.hands.forEach(([hand, to]) => { const k = level(r.path, r.ms); hand.to(to.map((n) => n * k)); }); return true; }); }
    };
  }
  /* The way the whole figure gives when it is struck: the event `hit`, in the direction of the blow; up and down only a little. */
  const nudgeOf = ([x, y], much) => [[0, 0, 0], [130, .07 * x * much, .025 * y * much], [560, 0, 0]];
  function eventsOf(set = EVENTS) {
    let running = [];
    const along = (path, ms) => { let i = 1; while (i < path.length - 1 && path[i][0] < ms) i++; const a = path[i - 1], b = path[i], u = clamp((ms - a[0]) / (b[0] - a[0])), k = b[3] === 'up' ? 1 - (1 - u) * (1 - u) : b[3] === 'down' ? u * u : smooth(u); return [a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k]; };
    return {
      get busy() { return running.length > 0; }, reset() { running = []; },
      start(name, much = 1) { const path = typeof name === 'string' ? own(set, name) && set[name] : name; if (path) running.push({ path, much, ms: 0 }); return !!path; },
      step(dt) { let x = 0, y = 0; running.forEach((r) => { r.ms += max(0, num(dt)) * 1000; const [a, b] = along(r.path, r.ms); x += a * r.much; y += b * r.much; }); running = running.filter((r) => r.ms < r.path[r.path.length - 1][0]); return [x, y]; }
    };
  }

  /* ---- Springs: kinds, materials, and how a file names them ----
     gain: how much of the movement it feels, sideways and up and down. far: the most it moves, as a share of its own length. hang: 1 stays upright in the
     world when the head tilts. breath: how far a breath lifts it, as a share of its length. heavy: see spring.js. Every kind settles within about a second:
     longer looks like jelly. All these numbers are chosen by eye.
     core: how much of a region goes along wholly. feels: what it takes less or more of than others. A chest is slower here than a real one, which swings about four times a second: in a drawing that reads as a tremble. */
  const SPRINGS = {
    hair: { hz: 1.6, damp: .38, gain: [.9, .4], far: .1, hang: .5, breath: 0, heavy: 0, on: 'head' },              // a wave or a lock, held along its upper side
    pigtail: { hz: 1.2, damp: .42, gain: [1.1, .4], far: .2, hang: .7, breath: 0, heavy: 0, on: 'head' },          // long and heavy at the end: slow, the tip last
    ear: { hz: 4.2, damp: .22, gain: [1, 1.3], far: .2, hang: 0, breath: 0, heavy: 0, on: 'head' },                  // stands by itself: stiff, a short tremble
    lock: { hz: 1.5, damp: .38, gain: [1, .5], far: .17, hang: .6, breath: 0, heavy: 0, on: 'head' },                // long loose hair, cut out as a piece: the end last
    tail: { hz: 1.3, damp: .4, gain: [1, .5], far: .22, hang: .3, breath: 0, heavy: 0, on: 'body' },
    scarf: { hz: 1.4, damp: .55, gain: [.9, .4], far: .14, hang: .6, breath: .003, heavy: 0, on: 'body' },         // cloth: the air stops it soon
    tie: { hz: 1.5, damp: .45, gain: [1, .3], far: .14, hang: .9, breath: .003, heavy: 0, on: 'body' },
    hood: { hz: 1.8, damp: .6, gain: [.5, .5], far: .05, hang: 0, breath: .004, heavy: .1, on: 'body' },
    hem: { hz: 1.3, damp: .5, gain: [1, .5], far: .12, hang: .6, breath: 0, heavy: .1, on: 'body' },
    earring: { hz: 2.2, damp: .22, gain: [1.4, .6], far: .3, hang: 1, breath: 0, heavy: 0, on: 'head' },           // a small pendulum: the longest swing
    chest: { hz: 2, damp: .36, gain: [.2, .42], far: .035, hang: 0, breath: .006, heavy: .3, on: 'body', core: .5, feels: { laugh: .4 } },   // one broad mass: little travel, the settling shows the weight
    soft: { hz: 1.9, damp: .4, gain: [.7, .9], far: .06, hang: 0, breath: .004, heavy: .2, on: 'body' }            // a belly, a cheek, a cushion
  };
  /* What is worn over it: quicker or slower, how soon the cloth stops it, how much is left of the movement, and how far around it the cloth goes along. */
  const MATERIALS = { free: [1, 1, 1, 0], shirt: [1.05, 1.35, .7, .3], jacket: [1.2, 2, .22, .2], loose: [.85, 1.2, .8, .45] };
  /* From a file: a kind by its name, or { kind, material, lively, weight, bounce, inputs, on }. All but the kind may be missing; 1 is as it comes. */
  function cleanSpring(raw) {
    const s = typeof raw === 'string' ? { kind: raw } : raw; if (!plain(s) || !own(SPRINGS, s.kind)) return null; const inputs = Object.assign({}, SPRINGS[s.kind].feels); if (plain(s.inputs)) Object.keys(s.inputs).slice(0, 12).forEach((k) => { inputs[k] = clamp(num(s.inputs[k], 1), -5, 5); });
    return { kind: s.kind, material: own(MATERIALS, s.material) ? s.material : 'free', lively: clamp(num(s.lively, 1), 0, 4), weight: clamp(num(s.weight, 1), .1, 10), bounce: clamp(num(s.bounce, 1), .1, 4), inputs, on: s.on === 'head' || s.on === 'body' ? s.on : '' };
  }
  /* ---- Kinds that are a soft body of their own (bodies.js) ----
     hz, damp, ripple, firm, sag: see flesh.js. far: the most it moves, and thick: how thick it is, both as a share of half its width. gain: how much of the
     way it is carried it feels. depth: how much is seen of what comes forward or is pressed in. rise: how much harder it goes up than down. late: how many
     seconds after the end that hangs the far end follows. wide: how much broader it gets as it sinks. wave: how high the ring is that a blow sends through
     it. held: how far down from its upper side it is held, as a share of half its width. like: how big such a part usually is, in heights of the head: a bigger one is slower. hold: where it is attached, when the file does not say. */
  const SOFT_BODIES = {
    bust: { hz: 1.85, damp: .2, ripple: .4, firm: .8, far: .2, thick: .9, sag: .42, gain: 1.3, rise: 3, late: .095, wide: .5, wave: .16, held: .5, depth: 1, like: .5, on: 'body', hold: 'behind', feels: { laugh: .5 } },           // broad and heavy: slow, one clear swing back and a faint one
    buttocks: { hz: 2, damp: .18, ripple: .45, firm: 1, far: .19, thick: .8, sag: .35, gain: 1.3, rise: 2.5, late: .09, wide: .45, wave: .2, held: .45, depth: 1, like: .5, on: 'body', hold: 'behind', feels: { laugh: .3 } },           // fuller and firmer, waves run across it
    belly: { hz: 1.7, damp: .2, ripple: .45, firm: 1, far: .18, thick: .6, sag: .4, gain: 1.2, rise: 5, late: .1, wide: .55, wave: .2, held: .45, depth: 1, like: .6, on: 'body', hold: 'behind', feels: {} },                         // much of it hangs together: rolls
    thigh: { hz: 2.4, damp: .2, ripple: .5, firm: 1.2, far: .12, thick: .7, sag: .25, gain: 1, rise: 2, late: .07, wide: .4, wave: .16, held: 0, depth: .8, like: .5, on: 'body', hold: 'behind', feels: { laugh: .2 } },             // muscle below: short and quick
    cheek: { hz: 3.2, damp: .34, ripple: .5, firm: 1, far: .1, thick: .6, sag: .2, gain: 0.65, rise: 1, late: .03, wide: .3, wave: .1, held: 0, depth: .8, like: .2, on: 'head', hold: 'behind', feels: {} },                         // of a face
    flesh: { hz: 1.9, damp: .22, ripple: .45, firm: 1, far: .17, thick: .7, sag: .35, gain: 1.2, rise: 2.5, late: .085, wide: .45, wave: .18, held: .3, depth: 1, like: .5, on: 'body', hold: 'behind', feels: {} }                          // anything else that is round and full
  };
  /* What lies over it: quicker, sooner still, how much is left of the movement, how much of its own ripple shows, and how wide a ring around it is taken along. */
  const COVERS = { bare: [1, 1, 1, 1, .45], tight: [1.05, 1.1, .9, .9, .5], loose: [.88, 1.45, .85, .55, .75], stiff: [1.7, 2, .18, .3, .4] };
  const COVERED = { free: 'bare', shirt: 'tight', jacket: 'stiff' }, LEVELS = { subtle: .5, natural: 1, lively: 1.7 }, BODY_NUMBERS = { hz: [.2, 12], damp: [.01, 3], ripple: [0, .98], firm: [0, 8], far: [.001, 2], thick: [.02, 4], sag: [0, 3], gain: [0, 10], depth: [0, 10], along: [0, 2], rise: [0, 6], late: [0, .3], wide: [0, 2], wave: [0, 2], held: [0, 2] };
  /* From a file: { kind, material, lively: 'subtle' to 'lively' or a number, weight, bounce, inputs, on }, and every number of the kind by its own name,
     which then counts as it is. The bounds are where the sums stay sound. on: 'head', 'body', or a name the host carries by itself. */
  function cleanBody(s) {
    const K = SOFT_BODIES[s.kind], inputs = Object.assign({}, K.feels), set = {}; if (plain(s.inputs)) Object.keys(s.inputs).slice(0, 12).forEach((k) => { inputs[k] = clamp(num(s.inputs[k], 1), -5, 5); }); Object.keys(BODY_NUMBERS).forEach((k) => { if (num(s[k], NaN) === s[k]) set[k] = clamp(s[k], ...BODY_NUMBERS[k]); }); const cover = own(COVERED, s.material) ? COVERED[s.material] : s.material;
    return { kind: s.kind, body: true, material: own(COVERS, cover) ? cover : 'bare', lively: own(LEVELS, s.lively) ? LEVELS[s.lively] : clamp(num(s.lively, 1), 0, 4), weight: clamp(num(s.weight, 1), .1, 10), bounce: clamp(num(s.bounce, 1), .1, 4), inputs, on: typeof s.on === 'string' ? s.on.slice(0, 40) : '', set };
  }
  function tunedBody(s, big = 0) {
    const K = SOFT_BODIES[s.kind], [quick, stops, much, runs, along] = COVERS[s.material], beat = 1 - .07 * num(s.beat), live = max(.001, s.lively), tip = own(SIDES, s.hold) || Array.isArray(s.hold) ? 1.45 : 1;          // held at one side only its far end is free, and that goes further
    return Object.assign({}, K, { hz: clamp(K.hz * quick * beat * (big ? clamp((K.like / big) ** .55, .6, 1.5) : 1) / sqrt(s.weight), ...BODY_NUMBERS.hz), damp: clamp(K.damp * stops / s.bounce / Math.pow(live, .3), ...BODY_NUMBERS.damp), ripple: K.ripple * runs, far: K.far * much * live * tip, gain: K.gain * much * live * tip, along }, s.set);
  }
  /* The numbers a part swings with. long: its length in the units of the picture. */
  function tuned(s, long, beat = 0) { const K = SPRINGS[s.kind], [quick, stops, much, along] = MATERIALS[s.material], most = long * K.far * s.lively * much * (1 + .06 * beat); return { hz: K.hz * quick * (1 - .07 * beat) / sqrt(s.weight), damp: clamp(K.damp * stops / s.bounce, .05, 1.5), heavy: K.heavy, over: max(1, most), most, gain: K.gain.map((g) => g * much * (1 + .06 * beat)), hang: K.hang, breath: K.breath * long, along, on: s.on || K.on }; }

  /* ---- Springs: how much each place takes part ----
     Based on: bounded biharmonic weights, Jacobson, Baran, Popović, Sorkine, SIGGRAPH 2011; here on a grid of squares, by descent with momentum.
     1 on the handle, 0 where nothing may move, between them as smooth as it can be, and round every shape that is held.
     free: 1 where a cell may move; grip: 1 where it goes along wholly; start: a first guess. All are w x h numbers. */
  function weightsOf(w, h, free, grip, start, rounds = 240) {
    const n = w * h, at = Float32Array.from(start), was = at.slice(), go = at.slice(), a = new Float32Array(n), b = new Float32Array(n);
    const bend = (from, to) => { for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x, v = from[i]; to[i] = (x ? from[i - 1] : v) + (x < w - 1 ? from[i + 1] : v) + (y ? from[i - w] : v) + (y < h - 1 ? from[i + w] : v) - 4 * v; } };
    for (let r = 0; r < rounds; r++) {
      bend(go, a); bend(a, b); const k = r / (r + 3);
      for (let i = 0; i < n; i++) { const v = grip[i] ? 1 : free[i] ? clamp(go[i] - b[i] / 64) : 0; go[i] = v + k * (v - was[i]); was[i] = at[i] = v; }
    }
    return at;
  }

  /* ---- Springs: one soft part of a picture as a body of its own ----
     Based on: a height field over the picture for the shape (thickness as a dome over the distance to the edge), the elastic grid of flesh.js for the
     movement, and inverse warping by a field of shifts, the inverse found by fixed-point iteration (Chen and others, A simple fixed-point approach to
     invert a deformation field, 2008). What comes forward is magnified by the slope of its height, as a lens does (parallax to the first order). Own code.
     This file lays a small grid over the part, works out from its shape what flesh.js wants to know, and turns what comes back into shifts. It knows no
     up or down: which way weight pulls comes from outside, and the picture was drawn with that weight on it. So what is
     drawn is only how far it is from how it hangs there: a figure that stands still is its picture, dot for dot.

       const b = bodyOf(region, size, [0, 1]); b.load(mask);
       b.step(dt, [x, y, angle], [gx, gy]);      // how far what carries it has come since the picture, in dots, and the pull now, both in the world
       b.write(map);                             // adds its shifts and its light to the map of the whole picture
       b.hit({ at, to, size, hard });  b.press({ at, size }) → { to, free }

     The grid itself is laid along the pull the picture was drawn with, so a part swings the same whichever way up it was drawn.
     The part is what `size` or the mask says, and its drawn outline lies on that edge: so the outline is carried most of the way, and the movement fades out
     in a ring around it. Only where it is attached it is held: above it (seen from its weight), and on the side that `hold` names. There it fades out within. */
  const SIDES = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };
  function bodyOf(s, size, drawn = [0, 1], headH = 0) {
    let B = null, T, w, h, g, mid, part, window1, field, high, light, across, spread, floor1 = null, seam1 = null, halves = null, rides = [], waves = [], shown, cells = [], held = null, half = 1;
    let was = null, speed = [0, 0], place1 = [0, 0, 0], moved = false, turn = 0, middle = [0, 0, 0], seen = [0, 0, 0];
    const turnBy = (p, a) => [p[0] * cos(a) - p[1] * sin(a), p[0] * sin(a) + p[1] * cos(a)];
    let lies = 0, down = [0, 0]; const inGrid = (x, y) => { const q = turnBy([x - mid[0], y - mid[1]], -lies); return [q[0] / g + w / 2 - .5, q[1] / g + h / 2 - .5]; };          // lies: how the grid is turned on the picture; down: the pull it was drawn with, seen from the grid
    /* How far each place of a grid is from the nearest one that is not in it. */
    const depthOf = (inside) => { const out = [], edge = []; for (let i = 0; i < inside.length; i++) { const x = i % w; if (!inside[i] && ((x && inside[i - 1]) || (x < w - 1 && inside[i + 1]) || inside[i - w] || inside[i + w])) edge.push([x, floor(i / w)]); } for (let i = 0; i < inside.length; i++) { let d = inside[i] ? 1e9 : 0; if (d) edge.forEach(([x, y]) => { d = min(d, Math.hypot(x - i % w, y - floor(i / w))); }); out.push(d); } return out; };

    /* How far a place is from an oval, and from a shape of points: below 0 inside. Both without a crease, so nothing that hangs on them has one. */
    const fromOval = (p, q, a, b) => { const k = Math.hypot(p / a, q / b), l = Math.hypot(p / a / a, q / b / b); return l > 1e-9 ? k * (k - 1) / l : -min(a, b); };
    const fromShape = (x, y, list) => { let d = 1e9, inside = false; list.forEach((b, i) => { const a = list[(i || list.length) - 1], dx = b[0] - a[0], dy = b[1] - a[1], t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)); d = min(d, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t)); if ((a[1] > y) !== (b[1] > y) && x < a[0] + (y - a[1]) / dy * dx) inside = !inside; }); return inside ? -d : d; };
    const even1 = (f, rounds) => { for (let r = 0; r < rounds; r++) [1, w].forEach((k) => { const o = f.slice(); for (let i = 0; i < o.length; i++) { const at = k === 1 ? i % w : floor(i / w), end = (k === 1 ? w : h) - 1; f[i] = (o[at ? i - k : i] + 2 * o[i] + o[at < end ? i + k : i]) / 4; } }); return f; };

    const even2 = (f) => { const x = new Float32Array(w * h), y = new Float32Array(w * h), o = new Float32Array(f.length); for (let i = 0; i < x.length; i++) { x[i] = f[i * 2]; y[i] = f[i * 2 + 1]; } even1(x, 5); even1(y, 5); for (let i = 0; i < x.length; i++) { o[i * 2] = x[i]; o[i * 2 + 1] = y[i]; } return o; };

    /* mask: { width, height, data }, one number for each place of the picture, 1 where something may move; or nothing. masks: those of what lies on it. */
    function load(mask, masks = {}) {
      let at = s.at, long = s.size; const read = (m, x, y) => m.data[clamp(floor(y / size[1] * m.height), 0, m.height - 1) * m.width + clamp(floor(x / size[0] * m.width), 0, m.width - 1)], may = (x, y) => (mask ? read(mask, x, y) : 1);
      if (!at || !long) { const b = [1e9, 1e9, -1e9, -1e9]; mask.data.forEach((v, i) => { if (v > .5) { const x = i % mask.width, y = floor(i / mask.width); b[0] = min(b[0], x); b[1] = min(b[1], y); b[2] = max(b[2], x + 1); b[3] = max(b[3], y + 1); } }); if (b[2] < b[0]) return; const u = size[0] / mask.width, v = size[1] / mask.height; at = [(b[0] + b[2]) / 2 * u, (b[1] + b[3]) / 2 * v]; long = [(b[2] - b[0]) * .6 * u, (b[3] - b[1]) * .6 * v]; }          // an oval around all that is white
      const a = num(s.turn) * PI / 180, c = cos(a), n1 = sin(a); half = min(long[0], long[1]); T = tunedBody(s, headH ? sqrt(long[0] * long[1]) / headH : 0); const from = own(SIDES, s.hold) && turnBy(SIDES[s.hold], a).map((v) => -v), along1 = drawn[0] || drawn[1] ? drawn : from || [0, 1]; lies = Math.atan2(-along1[0], along1[1]); down = turnBy(drawn, -lies); const c2 = cos(a - lies), n2 = sin(a - lies), ring = half * T.along, ex = Math.hypot(long[0] * c2, long[1] * n2) + ring, ey = Math.hypot(long[0] * n2, long[1] * c2) + ring, most1 = max(ex, ey) * 2;
      g = max(most1 / 44, min(most1 / 26, half / 4.5)); w = Math.ceil(ex * 2 / g) + 4; h = Math.ceil(ey * 2 / g) + 4; mid = at; const n = w * h, spot = (i) => { const q = turnBy([(i % w + .5 - w / 2) * g, (floor(i / w) + .5 - h / 2) * g], lies); return [at[0] + q[0], at[1] + q[1]]; }, each = (make1) => Float32Array.from({ length: n }, (_, i) => make1(...spot(i), i));
      const side = own(SIDES, s.hold) && turnBy(SIDES[s.hold], a), reach = side ? Math.hypot((side[0] * c + side[1] * n1) * long[0], (side[1] * c - side[0] * n1) * long[1]) : 0, spotted = Array.isArray(s.hold); held = side ? [at[0] + side[0] * reach, at[1] + side[1] * reach] : spotted ? s.hold : at;
      const heavy = Math.hypot(drawn[0], drawn[1]), up = heavy ? [-drawn[0] / heavy, -drawn[1] / heavy] : [0, 0], tall = Math.hypot(long[0] * n2, long[1] * c2), wide1 = Math.hypot(long[0] * c2, long[1] * n2), toOval = (x, y) => { const dx = x - at[0], dy = y - at[1]; return [dx * c + dy * n1, dy * c - dx * n1]; };
      part = []; for (let i = 0; i < n; i++) { const [x, y] = spot(i), [p, q] = toOval(x, y); part.push(may(x, y) > .5 && Math.hypot(p / long[0], q / long[1]) < 1 ? 1 : 0); }
      let furthest = 1; if (spotted) for (let i = 0; i < n; i++) if (part[i]) { const [x, y] = spot(i); furthest = max(furthest, Math.hypot(x - held[0], y - held[1])); }
      /* How far each place is from where it hangs, 0 to 1: that end leads and the other comes last. */
      const loose = each((x, y) => (side ? ((held[0] - x) * side[0] + (held[1] - y) * side[1]) / (reach * 2) : spotted ? Math.hypot(x - held[0], y - held[1]) / furthest : heavy ? .5 - ((x - at[0]) * up[0] + (y - at[1]) * up[1]) / tall / 2 : 0));
      /* How much of the movement shows at each place. */
      const inner = mask ? even1(Float32Array.from(depthOf(each((x, y) => (may(x, y) > .5 ? 1 : 0))), (d) => (d > 1e8 ? 1e3 : max(0, d - 1.5))), 1) : null, L = s.floor; let fx = 0, fy = 0;
      if (L) { const dx = L[1][0] - L[0][0], dy = L[1][1] - L[0][1], l = Math.hypot(dx, dy) || 1, k = (at[0] - L[0][0]) * -dy + (at[1] - L[0][1]) * dx < 0 ? -1 : 1; fx = -dy / l * k; fy = dx / l * k; }
      const above = L ? each((x, y) => ((x - L[0][0]) * fx + (y - L[0][1]) * fy) / half) : null;          // how high over the ground
      window1 = each((x, y, i) => {
        const [p, q] = toOval(x, y); let wx = p / long[0] / long[0], wy = q / long[1] / long[1]; const l = Math.hypot(wx, wy) || 1; [wx, wy] = [(wx * c - wy * n1) / l, (wx * n1 + wy * c) / l]; const top = max(0, wx * up[0] + wy * up[1]), tip = side ? max(0, -wx * side[0] - wy * side[1]) : 0, off = Math.hypot(p / long[0], q / long[1]);
        const d = fromOval(p, q, ...long) + half * (T.held * (side ? 1.6 : 1) * top * top * (1 - tip) * smooth(clamp(off * 1.4)) - .12 * tip * tip); let k = smooth(clamp((ring - d) / (ring + .18 * half)));
        if (side || spotted) k *= smooth(clamp(loose[i] * 1.2)); if (inner) k *= smooth(clamp(inner[i] * g / (.35 * half))); if (above) k *= smooth(clamp(above[i] / .12 + .5)); return k;
      });
      const free = Array.from(window1, (k) => (k > 0 ? 1 : 0)), thick = new Float32Array(n), tie = new Float32Array(n), joined = new Float32Array(n).fill(1), seam = new Float32Array(n), F = s.fold, fl = F ? max(1e-6, (F[1][0] - F[0][0]) ** 2 + (F[1][1] - F[0][1]) ** 2) : 1;
      for (let i = 0; i < n; i++) {
        const [x, y] = spot(i), [p, q] = toOval(x, y); thick[i] = T.thick * half / g * sqrt(max(0, 1 - (p / long[0]) ** 2 - (q / long[1]) ** 2)) + .5; tie[i] = side || spotted ? 1.7 - 1.1 * smooth(clamp(loose[i])) : 1 - .3 * (clamp(loose[i]) * 2 - 1) * (heavy ? 1 : 0);
        /* A line where two halves meet hands on little: each half swings by itself and knocks on the other. */
        if (F) { const dx = F[1][0] - F[0][0], dy = F[1][1] - F[0][1], t = clamp(((x - F[0][0]) * dx + (y - F[0][1]) * dy) / fl), off = Math.hypot(x - F[0][0] - dx * t, y - F[0][1] - dy * t) / g; joined[i] = 1 - .85 * exp(-off * off / 1.2); seam[i] = exp(-off * off / 9); }
      }
      seam1 = F ? seam : null; halves = F ? each((x, y) => Math.tanh(((x - F[0][0]) * (F[1][1] - F[0][1]) - (y - F[0][1]) * (F[1][0] - F[0][0])) / sqrt(fl) / g / 1.5)) : null; B = fleshOf({ w, h, free: Float32Array.from(free), hold: tie, thick, joined, open: true, late: Float32Array.from(loose, (v) => T.late * clamp(v, 0, 1.2)), rise: heavy ? T.rise : 0, hz: T.hz, damp: T.damp, ripple: T.ripple, firm: T.firm, most: T.far * half / g, sag: T.sag, drawn: down, pivot: inGrid(...held) });
      /* What sinks gets broader, most at its lower end; on the ground broader still, for there it can go nowhere else. From where it hangs, or to both sides. */
      across = each((x, y, i) => { const v = i % w + .5 - w / 2, o = side || spotted ? inGrid(...held)[0] : w / 2 - .5; return clamp(side || spotted ? i % w - o : v, -1.3 * wide1 / g, 1.3 * wide1 / g) * T.wide * (above ? 1 + 1.6 * exp(-1.5 * max(0, above[i])) : .35 + .65 * smooth(clamp(loose[i]))); });
      floor1 = above ? { way: turnBy([fx, fy], -lies), much: above.map((v) => smooth(clamp(v / .9))) } : null;
      /* What lies on it, a hand or a pendant, goes along as one stiff piece: about its own middle, or about the place where it hangs on something that is fixed. */
      rides = (s.rides || []).map((o) => {
        const m = o.mask && masks[o.mask], soft = max(1.6 * g, .12 * half), much = o.outline ? each((x, y) => smooth(clamp(1 - fromShape(x, y, o.outline) / soft))) : m ? even1(each((x, y) => read(m, x, y)), 1) : null; if (!much) return null; let all = 0, cx = 0, cy = 0, turns = 0;
        for (let i = 0; i < n; i++) { const x = i % w, y = floor(i / w), e = min(x, y, w - 1 - x, h - 1 - y); much[i] *= smooth(clamp(e / 4)); all += much[i]; cx += much[i] * x; cy += much[i] * y; } if (!all) return null; const hung = o.hold && inGrid(...o.hold); if (hung) [cx, cy] = hung; else { cx /= all; cy /= all; }
        for (let i = 0; i < n; i++) turns += much[i] * ((i % w - cx) ** 2 + (floor(i / w) - cy) ** 2); return { much, all, cx, cy, turns: turns || 1, hung: !!hung };
      }).filter(Boolean);
      field = new Float32Array(n * 2); high = new Float32Array(n); light = new Float32Array(n); B.free = free; spread = down[0] || down[1] ? 1 : 0;
      const cw = size[0] / MAP, ch = size[1] / MAP; for (let i = 0; i < MAP * MAP; i++) { const [x, y] = inGrid((i % MAP + .5) * cw, (floor(i / MAP) + .5) * ch); if (x > 0 && y > 0 && x < w - 1 && y < h - 1) cells.push([i, x, y]); } shown = new Float32Array(cells.length * 3);
      restart();
    }
    /* As the picture has it. */
    function restart() { was = null; waves = []; speed = [0, 0]; place1 = [0, 0, 0]; middle = [0, 0, 0]; if (B) { B.reset(); field.fill(0); high.fill(0); light.fill(0); } moved = false; }
    /* A blow sends a ring through it, from where it landed to the far end and out: a crest with a hollow before and behind it. */
    const WAVE = .62, FADE = .17;
    function ringsAt(x, y, i) { let s1 = 0, u = 0, v = 0; const R = half / g; waves.forEach((o) => { const d = Math.hypot(x - o.at[0], y - o.at[1]), go = o.t / .2 * R, q = (d - go) / (.3 * R), k = o.much * (halves ? .65 + .35 * halves[i] * o.half : 1) * smooth(clamp(o.t / .05)) * exp(-o.t / FADE) * smooth(clamp((WAVE - o.t) / .2)) * (1 - 2 * q * q) * exp(-q * q); s1 += k; u += k * o.to[0]; v += k * o.to[1]; }); return [s1, u, v]; }
    /* What comes back from the grid, made ready to be looked up. */
    function ready() {
      let far = 0, all = 0; const sum = [0, 0, 0], at = B.at, R = half / g; for (let i = 0; i < w * h; i++) { const k = window1[i]; if (!k) continue; let x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2]; if (waves.length) { const [a, b, c] = ringsAt(i % w, floor(i / w), i); z += a; x += b; y += c; } field[i * 2] = x * k; field[i * 2 + 1] = y * k; high[i] = z * k; far = max(far, abs(x), abs(y), abs(z)); if (part[i]) { all++; sum[0] += field[i * 2]; sum[1] += field[i * 2 + 1]; sum[2] += high[i]; } }
      /* The two halves part in the body, but what is drawn over the fold, a neckline or a hem, has no kink there. */
      if (seam1 && far) { const o = even2(field); for (let i = 0; i < w * h; i++) if (seam1[i] > .02) for (let a = 0; a < 2; a++) field[i * 2 + a] += seam1[i] * (o[i * 2 + a] - field[i * 2 + a]); }
      if (!far) { if (moved) { field.fill(0); high.fill(0); light.fill(0); } moved = false; middle = [0, 0, 0]; return; } moved = true; middle = sum.map((v) => v / max(1, all) * g);
      const sinks = spread ? Math.tanh(middle[1] / half * 2) / 2 : 0; if (sinks) for (let i = 0; i < w * h; i++) field[i * 2] += sinks * across[i] * window1[i];
      if (floor1) for (let i = 0; i < w * h; i++) { const [a, b] = floor1.way, k = (field[i * 2] * a + field[i * 2 + 1] * b) * (floor1.much[i] - 1); field[i * 2] += k * a; field[i * 2 + 1] += k * b; }
      /* Light falls from where weight does: a side that leans up is lighter, one that leans down darker, and what is deep a very little darker. What is
         pressed in draws its surroundings in, what swells pushes them out: that is the dent, the light only helps it. A small dent gets a raised rim, broad movements stay as they are. */
      const lens = T.depth * .32 * R, near = even1(high.slice(), 1), wider = even1(near.slice(), 5); for (let i = 0; i < w * h; i++) near[i] = 1.9 * near[i] - .9 * wider[i]; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (!window1[i]) continue; const a = (near[i + 1] - near[i - 1]) / 2, b = (near[i + w] - near[i - w]) / 2; light[i] = .12 * near[i] / R + .4 * b; field[i * 2] -= lens * a; field[i * 2 + 1] -= lens * b; }
      rides.forEach((o) => {
        let u = 0, v = 0, t = 0; for (let i = 0; i < w * h; i++) if (o.much[i]) { u += o.much[i] * field[i * 2]; v += o.much[i] * field[i * 2 + 1]; } u = o.hung ? 0 : u / o.all; v = o.hung ? 0 : v / o.all;
        for (let i = 0; i < w * h; i++) if (o.much[i]) t += o.much[i] * ((i % w - o.cx) * (field[i * 2 + 1] - v) - (floor(i / w) - o.cy) * (field[i * 2] - u)); t /= o.turns;
        for (let i = 0; i < w * h; i++) { const k = o.much[i]; if (!k) continue; field[i * 2] += k * (u - t * (floor(i / w) - o.cy) - field[i * 2]); field[i * 2 + 1] += k * (v + t * (i % w - o.cx) - field[i * 2 + 1]); light[i] *= 1 - k; }
      });
      /* Where it falls too quickly from place to place the picture would fold over itself: near that it goes on ever more slowly. */
      let steep = 0; for (let i = 0; i < w * h - w; i++) { if (i % w === w - 1) continue; const u = field[i * 2], v = field[i * 2 + 1]; const a = field[i * 2 + 2] - u, b = field[i * 2 + 3] - v, c = field[(i + w) * 2] - u, d = field[(i + w) * 2 + 1] - v; steep = max(steep, a * a + b * b, c * c + d * d); } steep = sqrt(steep);
      if (steep > .5) { const k = (.5 + .2 * Math.tanh((steep - .5) / .2)) / steep; for (let i = 0; i < field.length; i++) field[i] *= k; }
    }
    /* A place of the picture as it is seen now, on the grid. */
    const spotOf = (p) => { const q = turnBy([p[0] - held[0] - seen[0], p[1] - held[1] - seen[1]], -seen[2]); return inGrid(q[0] + held[0], q[1] + held[1]); }, on = (p) => { const x = round(p[0]), y = round(p[1]); return x >= 0 && y >= 0 && x < w && y < h && window1[y * w + x] > .25; };

    return {
      load, restart, get there() { return !!B; }, get held() { return held || s.at; }, get moved() { return moved; }, get ripples() { return waves.length > 0; }, get half() { return half; }, get most() { return T ? T.far * half : 0; }, get flesh() { return B; }, get now() { const [x, y] = turnBy(middle, lies); return [[x, y], [middle[2], turn]]; },
      /* place: how far what carries it has come and turned; pull: which way weight pulls now. seenAt: the share of it that is drawn by the picture itself. */
      step(dt, place = [0, 0, 0], pull = drawn, seenAt = place) {
        if (!B) return; seen = seenAt; const to = [num(place[0]) / g, num(place[1]) / g, num(place[2])]; if (dt > .4) restart(); if (!was || !(dt > 0)) { was = was || to; if (!(dt > 0)) return; }
        /* The grid lies turned on the picture, so the way is turned into it. A jump from here to there between two pictures is no blow without end: its speed
           is taken up in a few steps. */
        const go = turnBy([(to[0] - was[0]) / dt, (to[1] - was[1]) / dt], -lies), cx = go[0] - speed[0], cy = go[1] - speed[1], top = T.far * half / g * T.hz * 10, much = Math.hypot(cx, cy), k1 = much > 1e-3 ? top * Math.tanh(much / top) / much : 1; speed = [speed[0] + cx * k1, speed[1] + cy * k1]; was = to;
        place1 = [place1[0] + speed[0] * T.gain * dt, place1[1] + speed[1] * T.gain * dt, to[2]]; const slept = B.rests; /* What is drawn is how much further it hangs than it was drawn; to be seen at all in a small tilt that counts for more. */
        const hangs = turnBy([num(pull[0]), num(pull[1])], -to[2] - lies); B.step(dt, place1, hangs.map((v, i) => down[i] + 1.7 * (v - down[i]))); if (slept && B.rests && !waves.length) return; waves = waves.filter((o) => { o.t += dt; return o.t < WAVE; }); turn++; ready();
      },
      /* Every place of the map asks where on the picture it comes from: looked up until it stays the same, so lines keep their distance. At the rim of the
         picture nothing is left to come in from beyond: there the way inwards runs out over a band that is several times as wide as the way itself, so what
         was drawn is drawn out a little, no row of it is seen twice, and nothing from beyond is ever shown. Along the rim and outwards it moves as it likes. */
      write(map) {
        const cw = size[0] / MAP, ch = size[1] / MAP, co = cos(lies), si = sin(lies), most = [0, 0, 0, 0], band = 3.2;
        for (let c = 0; c < cells.length; c++) {
          const [, x, y] = cells[c]; let u = 0, v = 0, z = 0;
          for (let k = 0; k < 6; k++) {
            const qx = clamp(x - u, 0, w - 1.001), qy = clamp(y - v, 0, h - 1.001), a = floor(qx), b = floor(qy), r = qx - a, s1 = qy - b, j = b * w + a, l = j + w, k0 = (1 - r) * (1 - s1), k1 = r * (1 - s1), k2 = (1 - r) * s1, k3 = r * s1;
            const u1 = field[j * 2] * k0 + field[j * 2 + 2] * k1 + field[l * 2] * k2 + field[l * 2 + 2] * k3, v1 = field[j * 2 + 1] * k0 + field[j * 2 + 3] * k1 + field[l * 2 + 1] * k2 + field[l * 2 + 3] * k3, off = abs(u1 - u) + abs(v1 - v); u = u1; v = v1; z = light[j] * k0 + light[j + 1] * k1 + light[l] * k2 + light[l + 1] * k3; if (off < .004) break;
          }
          const a = shown[c * 3] = (u * co - v * si) * g, b = shown[c * 3 + 1] = (u * si + v * co) * g; shown[c * 3 + 2] = z; most[0] = max(most[0], a); most[1] = max(most[1], -a); most[2] = max(most[2], b); most[3] = max(most[3], -b);
        }
        const short = (v, x, long, cell, a) => { const way = most[v > 0 ? a : a + 1], free1 = max(0, (v > 0 ? x : long - x) - cell * .75); return free1 < way * band ? v * smooth(free1 / way / band) : v; };
        for (let c = 0; c < cells.length; c++) { const i = cells[c][0], u = shown[c * 3], v = shown[c * 3 + 1], z = shown[c * 3 + 2]; if (!u && !v && !z) continue; map.data[i * 2] += short(u, (i % MAP + .5) * cw, size[0], cw, 0); map.data[i * 2 + 1] += short(v, (floor(i / MAP) + .5) * ch, size[1], ch, 2); map.deep.data[i] += z * T.depth; }
      },
      /* size in dots, or share: of half the width of the part. Gives whether it landed on it. */
      hit({ at, to = [0, 0, -1], size: wide, share = .45, hard = 1 }) { if (!B) return false; const p = spotOf(at); if (!on(p)) return false; const [x, y] = turnBy(to, -seen[2] - lies); B.hit({ at: p, to: [x, y, num(to[2])], size: (num(wide) || share * half) / g, hard: num(hard, 1) }); const l = max(1, Math.hypot(x, y, num(to[2]))); waves.push({ at: p, t: 0, half: halves ? halves[round(p[1]) * w + round(p[0])] : 0, to: [x / l * .5, y / l * .5], much: T.wave * T.far * half / g * num(hard, 1) }); if (waves.length > 8) waves.shift(); return true; },
      /* A hand. to: how far it has gone since it came, in dots, the third towards us; with `most` in shares of the most this part moves. */
      press({ at, size: wide, share = .45, beside = [0, 0], most = false }) {
        if (!B) return null; const from = spotOf(at); if (!on(from)) return null; const beside1 = turnBy(beside, -seen[2] - lies), p = [from[0] + beside1[0] * half / g, from[1] + beside1[1] * half / g], hand = B.press({ at: p, size: (num(wide) || share * half) / g }), k1 = most ? T.far * half / g : 1 / g; 
        return { to(v) { const [x, y] = turnBy([num(v[0]), num(v[1])], -seen[2] - lies); hand.to([x * k1, y * k1, num(v[2]) * k1]); }, free: hand.free };
      }
    };
  }

  /* ---- Springs: soft regions of a picture ----
     Based on: inverse image warping by local translations (A. Gustafsson, Interactive Image Warping, 1993); two handles for each region, blended by the
     weights of weights.js; swaying and jiggling as in Willett and others, Secondary Motion for Performed 2D Animation, UIST 2017.
     A region is held on one side and free on the other. Its springs say where the held half and the free half are now; this file turns that into one small
     map of shifts for the whole picture, which the program in paint.js reads once for each dot. So any number of regions costs the same to draw.
       near the edge      nothing moves, and nothing outside it: but cloth takes its surroundings along by a share (material)
       at the picture's rim   nothing moves either: what is beyond it was never drawn
       held side → free   the first spring moves all of it, the second adds to the free side: the top leads and the bottom follows
       longer → narrower  what gets longer gets narrower by as much, so it keeps its volume
     { kind …, at: [x, y] its middle, size: [rx, ry], turn, hold: [x, y] where it is held (its upper edge, when it does not say), beat: 1 for the second of a
     pair, mask: a picture that is white where something may move }.
     The kinds of SOFT_BODIES (presets.js) are not two handles but a soft body on a grid of its own (bodies.js). They write into the same map, and into a second
     one beside it (deep) how much lighter or darker each place is, now that it has come forward or leans another way. */
  const SOFTS = 16, MAP = 128;
  function softsOf(list, f, size) {
    const cell = [size[0] / MAP, size[1] / MAP], map = { width: MAP, height: MAP, two: true, data: new Float32Array(MAP * MAP * 2), deep: null, turn: 0 }, pull0 = f.gravity || [0, 1]; let ready = false, moved = false;
    const items = list.map((s) => { if (s.body) { const b = bodyOf(s, size, pull0, f.head.h); return { s, body: b, get now() { return b.now; }, get most() { return b.most; } }; } const hold = s.hold || [s.at[0], s.at[1] - s.size[1] * .9], long = 2 * Math.hypot(s.at[0] - hold[0], s.at[1] - hold[1]), T = tuned(s, long, s.beat); return { s, T, hold, chain: chainOf(T), now: [[0, 0], [0, 0]], most: T.most, cells: null }; });
    const bodies = items.filter((q) => q.body), hands = items.filter((q) => !q.body); if (bodies.length) map.deep = { width: MAP, height: MAP, data: new Float32Array(MAP * MAP) };
    /* A mask as one number for each place. What is sheet already (numbers) is taken as it is. */
    const sheetOf = (p) => { if (p.data) return p; const g = canvasOf(MAP, MAP).getContext('2d'); g.drawImage(p, 0, 0, MAP, MAP); const d = g.getImageData(0, 0, MAP, MAP).data; return { width: MAP, height: MAP, data: Float32Array.from({ length: MAP * MAP }, (_, i) => d[i * 4] / 255 * d[i * 4 + 3] / 255) }; };
    /* Where a body is in the world: carried by the figure as it is drawn, then by the part the picture hangs on, then by the host. What the stage does by
       itself is in heights of the head, which on a whole figure is small: a body feels it in its own size, so the same bob moves a belly by the same share of
       itself on a bust and on a whole figure. What the host carries counts as it is. */
    function carry(q, pose, body, push, world) {
      const { s } = q, on = s.on || SOFT_BODIES[s.kind].on, at = q.body.held, own1 = world.anchors && world.anchors[on], c = own1 ? [0, 1, 2].map((k) => num(own1[k])) : carried(on === 'head' ? on : 'body', at, f, size, pose, body, s.inputs, push), k = own1 ? 1 : q.body.half / (f.head.h * .42), M = world.placed || [1, 0, 0, 1, 0, 0], [ox, oy] = world.offset || [0, 0], F = world.figure || [0, 0, 0], a = num(F[2]);
      const x = at[0] + c[0] * k + ox, y = at[1] + c[1] * k + oy, mx = M[0] * x + M[2] * y + M[4], my = M[1] * x + M[3] * y + M[5], [cx, cy] = world.about || [size[0] / 2 + ox, size[1] / 2 + oy], dx = mx - cx, dy = my - cy;
      return [[cx + dx * cos(a) - dy * sin(a) + num(F[0]) - at[0] - ox, cy + dx * sin(a) + dy * cos(a) + num(F[1]) - at[1] - oy, c[2] + Math.atan2(M[1], M[0]) + a], own1 ? [0, 0, 0] : c];
    }
    /* For every cell a region reaches: how much of the first spring, of the second, and of the change in width it takes. */
    function reachOf(q, pictures) {
      const { s, T, hold } = q, c = cos(s.turn * PI / 180), w = sin(s.turn * PI / 180), hx = s.at[0] - hold[0], hy = s.at[1] - hold[1], l = hx * hx + hy * hy || 1, wide = 1 + .7 * T.along * 2, R = max(s.size[0], s.size[1]) * wide, cells = []; let mask = null, steep = 1e-6;
      if (s.mask && pictures[s.mask]) { const g = canvasOf(MAP, MAP).getContext('2d'); g.drawImage(pictures[s.mask], 0, 0, MAP, MAP); mask = g.getImageData(0, 0, MAP, MAP).data; }
      /* The core of the region, solved once: held outside its edge and wherever the mask says so. */
      const x0 = max(0, floor((s.at[0] - R) / cell[0])), y0 = max(0, floor((s.at[1] - R) / cell[1])), nx = min(MAP - 1, floor((s.at[0] + R) / cell[0])) - x0 + 1, ny = min(MAP - 1, floor((s.at[1] + R) / cell[1])) - y0 + 1, free = [], grip = [], start = [];
      for (let y = y0; y < y0 + ny; y++) for (let x = x0; x < x0 + nx; x++) { const dx = (x + .5) * cell[0] - s.at[0], dy = (y + .5) * cell[1] - s.at[1], r = Math.hypot((dx * c + dy * w) / s.size[0], (dy * c - dx * w) / s.size[1]), i = y * MAP + x, may = mask ? mask[i * 4] / 255 * mask[i * 4 + 3] / 255 : 1; free.push(r < 1 && may > .5 ? 1 : 0); grip.push(r < (SPRINGS[s.kind].core || .3) && may > .9 ? 1 : 0); start.push(r < 1 && may > .5 ? smooth(1 - r) : 0); }
      const solved = weightsOf(nx, ny, free, grip, start);
      const row = new Map(); for (let y = max(0, floor((s.at[1] - R) / cell[1])); y <= min(MAP - 1, (s.at[1] + R) / cell[1]); y++) for (let x = max(0, floor((s.at[0] - R) / cell[0])); x <= min(MAP - 1, (s.at[0] + R) / cell[0]); x++) {
        const px = (x + .5) * cell[0], py = (y + .5) * cell[1], dx = px - s.at[0], dy = py - s.at[1], r = Math.hypot((dx * c + dy * w) / s.size[0], (dy * c - dx * w) / s.size[1]), i = y * MAP + x, may = mask ? mask[i * 4] / 255 * mask[i * 4 + 3] / 255 : 1, core = solved[(y - y0) * nx + x - x0] || 0, rim = smooth(clamp(min(px, py, size[0] - px, size[1] - py) / (2.5 * T.most))), k = (core * (1 - T.along * .5) + T.along * .5 * (r < wide ? smooth(1 - r / wide) : 0) * may) * rim; if (k < .002) continue;
        const u = clamp(((px - hold[0]) * hx + (py - hold[1]) * hy) / l, 0, 2), one = k * smooth(clamp(u * 1.25)), two = k * smooth(clamp((u - .15) / 1.35)), out = (dx * hy - dy * hx) / l; row.set(i, one + two * .5); cells.push([i, one, two, -out * k * smooth(clamp(u)) * hy / sqrt(l), out * k * smooth(clamp(u)) * hx / sqrt(l)]);
      }
      row.forEach((v, i) => { steep = max(steep, i % MAP < MAP - 1 ? abs(v - (row.get(i + 1) || 0)) / cell[0] : 0, i < MAP * (MAP - 1) ? abs(v - (row.get(i + MAP) || 0)) / cell[1] : 0); });
      q.most = min(q.T.most, .6 / steep); q.long = sqrt(l); return cells;          // where that falls quickly the picture would fold over itself: such a region moves less
    }
    return {
      items, map, get ready() { return ready; }, get ripples() { return bodies.some((q) => q.body.ripples); }, reset() { hands.forEach((q) => { q.chain.reset(); q.now = [[0, 0], [0, 0]]; }); bodies.forEach((q) => q.body.restart()); },
      /* Once the pictures are there. */
      load(pictures) { if (!ready && items.every((q) => (!q.s.mask || pictures[q.s.mask]) && (q.s.rides || []).every((o) => !o.mask || pictures[o.mask]))) { hands.forEach((q) => { q.cells = reachOf(q, pictures); }); bodies.forEach((q) => q.body.load(q.s.mask ? sheetOf(pictures[q.s.mask]) : null, Object.fromEntries(q.s.rides.filter((o) => o.mask).map((o) => [o.mask, sheetOf(pictures[o.mask])])))); ready = true; } return ready; },
      /* world, all of it optional: gravity [x, y], which way weight pulls on the picture's surroundings now; figure [x, y, angle], how the host has moved and
         turned the whole picture (about `about`); anchors { name: [x, y, angle] }, the same for a part that the host carries; placed, offset: the puppet's. */
      step(dt, pose, body, breath, calm, push = [0, 0], world = {}) {
        bodies.forEach((q) => { if (calm) { q.body.restart(); return; } const [to, seen] = carry(q, pose, body, push, world); q.body.step(dt, to, world.gravity || pull0, seen); });
        hands.forEach((q) => {
          if (calm) { q.chain.reset(); q.now = [[0, 0], [0, 0]]; return; }
          const { s, T, hold } = q, [x, y, a] = carried(T.on, hold, f, size, pose, body, s.inputs, push), [one, two] = q.chain.step(dt, [x * T.gain[0], y * T.gain[1]], [a * (s.at[1] - hold[1]) * T.hang, -a * (s.at[0] - hold[0]) * T.hang - breath * T.breath * num(s.inputs.breath, 1)]);
          q.now = [one.map((n) => nearing(n, q.most * .7)), two.map((n) => nearing(n, q.most * .5))];
        });
        return items.map((q) => q.now);
      },
      /* A blow or a hand at a place of the picture: on every body that lies there. Gives their names. */
      hit(o) { return bodies.filter((q) => q.body.hit(o)).map((q) => q.s.name || q.s.kind); },
      press(o) { const got = bodies.map((q) => [q, q.body.press(o)]).filter((x) => x[1]); return { on: got.map(([q]) => q.s.name || q.s.kind), to(v) { got.forEach((x) => x[1].to(v)); }, free() { got.forEach((x) => x[1].free()); } }; },
      /* The map of this moment: for every place of the picture, how far what is seen there has come. */
      draw() {
        const d = map.data; if (moved) { d.fill(0); if (map.deep) map.deep.data.fill(0); } moved = false; if (!ready) return map;
        hands.forEach((q) => {
          const [[ax, ay], [bx, by]] = q.now; if (abs(ax) + abs(ay) + abs(bx) + abs(by) < .01) return; moved = true; const hx = q.s.at[0] - q.hold[0], hy = q.s.at[1] - q.hold[1], longer = clamp(((ax * .4 + bx) * hx + (ay * .4 + by) * hy) / (q.long * q.long), -.3, .3) * q.long, thin = longer / (1 + max(0, longer / q.long));
          q.cells.forEach(([i, one, two, sx, sy]) => { d[i * 2] += ax * one + bx * two + thin * sx; d[i * 2 + 1] += ay * one + by * two + thin * sy; });
        });
        /* What is seen at a place came from where the shift was a little different: looked up once more, lines keep their distance. */
        if (moved) { const from = d.slice(); hands.forEach((q) => q.cells.forEach(([i]) => { const x = clamp(i % MAP - from[i * 2] / cell[0], 0, MAP - 1.001), y = clamp(floor(i / MAP) - from[i * 2 + 1] / cell[1], 0, MAP - 1.001), x0 = floor(x), y0 = floor(y), u = x - x0, v = y - y0, j = (y0 * MAP + x0) * 2; for (let n = 0; n < 2; n++) d[i * 2 + n] = (from[j + n] * (1 - u) + from[j + 2 + n] * u) * (1 - v) + (from[j + MAP * 2 + n] * (1 - u) + from[j + MAP * 2 + 2 + n] * u) * v; })); }
        bodies.forEach((q) => { if (q.body.moved) { moved = true; q.body.write(map); } });
        map.turn++; return map;
      }
    };
  }

  /* The same for a piece that is cut out (bones.js): its turn about `at`, how much longer it gets, and how much further the tip has turned. */
  function swingOf(b, f, size) {
    const len = Math.hypot(b.tip[0] - b.at[0], b.tip[1] - b.at[1]), dir = [(b.tip[0] - b.at[0]) / len, (b.tip[1] - b.at[1]) / len], T = tuned(b.spring, len), chain = chainOf(T), long = len > f.head.h * .5, most = T.most / len;
    return {
      reset() { chain.reset(); },
      step(dt, pose, body, push) {
        const [x, y, a] = carried(T.on, b.at, f, size, pose, body, b.spring.inputs, push), [o, e] = chain.step(dt, [x * T.gain[0], y * T.gain[1]], [a * len * dir[1] * T.hang, -a * len * dir[0] * T.hang]), across = (p) => (p[1] * dir[0] - p[0] * dir[1]) / len;
        return [nearing(across(o), most), nearing((o[0] * dir[0] + o[1] * dir[1]) / len, most * (long ? .15 : .3)), long ? nearing(across(e), most * .7) : 0];
      }
    };
  }
  /* Regions from a file. A body may leave its place and size to its mask; hold is a side of it, 'behind' or a point; fold and floor two points. rides: what
     lies on it as a stiff piece, an outline of points or a mask, and where that hangs. */
  function cleanSofts(raw, point, images, note) {
    return (Array.isArray(raw) ? raw : []).filter(plain).map((s) => {
      if (own(SOFT_BODIES, s.kind)) {
        const at = point(s.at), size = Array.isArray(s.size) && num(s.size[0]) > 1 && num(s.size[1]) > 1 ? [s.size[0], s.size[1]] : null, mask = typeof s.mask === 'string' && own(images, s.mask) ? s.mask : '', line = (v) => (Array.isArray(v) && point(v[0]) && point(v[1]) ? [point(v[0]), point(v[1])] : null), fold = line(s.fold); if (!(at && size) && !mask) { note('a soft region left out: it needs at and size, or a mask'); return null; }
        return Object.assign(cleanBody(s), { name: typeof s.name === 'string' ? s.name.slice(0, 40) : '', at, size, turn: num(s.turn), hold: point(s.hold) || (own(SIDES, s.hold) || s.hold === 'behind' ? s.hold : SOFT_BODIES[s.kind].hold), fold, floor: line(s.floor), rides: (Array.isArray(s.rides) ? s.rides : []).filter(plain).slice(0, 6).map((o) => { const outline = Array.isArray(o.outline) ? o.outline.slice(0, 40).map(point).filter(Boolean) : []; return { outline: outline.length > 2 ? outline : null, mask: typeof o.mask === 'string' && own(images, o.mask) ? o.mask : '', hold: point(o.hold) }; }).filter((o) => o.outline || o.mask), beat: clamp(num(s.beat), 0, 3), mask });
      }
      const spring = cleanSpring(s), at = point(s.at), size = Array.isArray(s.size) && num(s.size[0]) > 1 && num(s.size[1]) > 1 ? [s.size[0], s.size[1]] : null; if (!spring || !at || !size) { note('a soft region left out: it needs a kind, at and size'); return null; } return Object.assign(spring, { at, size, turn: num(s.turn), hold: point(s.hold), beat: clamp(num(s.beat), 0, 3), mask: typeof s.mask === 'string' && own(images, s.mask) ? s.mask : '' }); }).filter(Boolean).slice(0, SOFTS);
  }

  /* ---- Mending a picture: a hole filled so that nobody sees it ---- */

  const lightOf = (d, i) => d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11, middle = (l) => l.sort((p, q) => p - q)[l.length >> 1] || 0;
  const around4 = (m, i, N) => m[i - 1] || m[i + 1] || m[i - N] || m[i + N];

  /* The hole (1) in f, three numbers a dot, is filled from its rim inwards, as a soap film would. */
  function film3(f, hole, N) {
    const sum = [0, 0, 0], todo = []; let n = 0; for (let i = 0; i < N * N; i++) if (!hole[i]) { n++; for (let c = 0; c < 3; c++) sum[c] += f[i * 3 + c]; }
    for (let i = 0; i < N * N; i++) if (hole[i]) for (let c = 0; c < 3; c++) f[i * 3 + c] = sum[c] / max(1, n);
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (hole[y * N + x]) todo.push((y * N + x) * 3);
    for (let go = 0; go < 90; go++) for (const i of todo) for (let c = i; c < i + 3; c++) f[c] += 1.9 * ((f[c - 3] + f[c + 3] + f[c - N * 3] + f[c + N * 3]) / 4 - f[c]);
  }

  /* Three numbers a dot, each the mean of the square around it: a row first, then a column. */
  function soft3(f, N, r) {
    let a = f; for (const step of [3, N * 3]) { const b = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { const at = step === 3 ? floor(i / 3) % N : floor(i / 3 / N); let sum = 0, n = 0; for (let v = max(-r, -at); v <= min(r, N - 1 - at); v++) { sum += a[i + v * step]; n++; } b[i] = sum / n; } a = b; } return a;
  }

  /* mend(big, B, bad, hole, N): the hole in the middle N by N dots of the larger square `big` is covered with a piece of the same picture from
     near by, so that hairs, pores and pen strokes go on: a soap film gives the colours, the piece only what is finer. Smooth skin needs only the film. bad marks what
     may be neither copied nor looked at: hair, eyes, brows, nothing. Gives the N by N dots, three numbers each. */
  function mend(big, B, bad, hole, N, grainy) {
    const off = (B - N) / 2, plain = grainy < 1.85, at = (i) => (floor(i / N) + off) * B + i % N + off, spots = []; for (let i = 0; i < N * N; i += 3) if (hole[i]) spots.push(at(i));
    /* A nose or a brow is no skin to copy: a place with lines stronger than the grain costs more. */
    const lines = new Float32Array(B * B), edges = new Float32Array(B * B); for (let i = B * 4; i < B * B - B * 4; i++) { edges[i] = abs(lightOf(big, i * 4 - 16) - lightOf(big, i * 4 + 16)) + abs(lightOf(big, (i - B * 4) * 4) - lightOf(big, (i + B * 4) * 4)) ; lines[i] = 3 * bad[i] + clamp((edges[i] - 8 - 5 * grainy) / 40); }
    let best = [0, 0], least = Infinity;
    for (let y = -off; y <= off; y += 6) for (let x = -off; x <= off; x += 6) { let n = .1 * spots.length * Math.hypot(x, y) / off; for (const s of spots) { n += lines[s + y * B + x]; if (n > least) break; } if (n < least) { least = n; best = [x, y]; } }
    const move = best[1] * B + best[0], copy = new Float32Array(N * N * 3), poor = new Uint8Array(N * N), out = new Float32Array(N * N * 3), skip = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) { const s = at(i), t = s + move; poor[i] = bad[t] || (grainy > 2.6 ? edges[t] > 18 + 6 * grainy : [0, -2, 2, -2 * B, 2 * B].some((v) => edges[t + v] > 16 + 5.5 * grainy)) ? 1 : 0; skip[i] = hole[i] || bad[s] ? 1 : 0; for (let c = 0; c < 3; c++) copy[i * 3 + c] = plain ? 0 : big[t * 4 + c]; }
    for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = big[at(i) * 4 + c]; film3(out, skip, N); if (plain) return out;
    film3(copy, poor, N); const broad = soft3(copy, N, 7); for (let i = 0; i < N * N * 3; i++) out[i] = clamp(out[i] + copy[i] - broad[i], 0, 255); return out;
  }

  /* ---- The shut eye of a picture that has none ----
     A square around each eye is read off the picture. The eye and its lashes become a hole, and the hole is mended (patch.js) with skin,
     fur or paper from near by. Across it goes the line of the lashes, in the colour the lashes have. What lies in front of the eye, such as
     a fringe, stays. With a take of shut eyes the square shows that instead. */

  const SHUT_REACH = 2, SHUT_SIDE = 128;                            // the square: this many half eyes to each side; its dots

  /* shutEyes(eyes, image, size, take, mouth): one sheet with up to four shut eyes, and for each where its line runs, how light its skin is and how large
     the eye is on the picture. mouth, when there is one, is not copied from. take, when there is one: { image, at, lines: [[hang, height, slope] | null] }. */
  function shutEyes(eyes, image, size, take, mouth) {
    const N = SHUT_SIDE, sheet = canvasOf(N * 2, N * 2), g = sheet.getContext('2d', { willReadFrequently: true }), k = N / (SHUT_REACH * 2);
    /* A picture drawn so that the middle of the eye e is at (x, y) and half the eye is k dots. */
    const look = (g, e, i, at, x, y) => { const [cx, cy, ax, ay] = e.at, w = ax * ax + ay * ay; g.imageSmoothingQuality = 'high'; g.setTransform(k * ax / w, -k * ay / w, k * ay / w, k * ax / w, x - k * (cx * ax + cy * ay) / w, y - k * (cy * ax - cx * ay) / w); g.drawImage(i, ...at); g.setTransform(1, 0, 0, 1, 0, 0); };
    const lines = eyes.map((e, n) => {
      const X = n % 2 * N, Y = floor(n / 2) * N, line = take && take.lines[n];
      if (!line) { const made = shutEye(eyes, e, (g, x, y) => look(g, e, image, [0, 0, ...size], x, y), N, k, mouth); g.putImageData(made.picture, X, Y); return made.line; }
      g.save(); g.beginPath(); g.rect(X, Y, N, N); g.clip(); look(g, e, image, [0, 0, ...size], X + N / 2, Y + N / 2); look(g, e, take.image, take.at, X + N / 2, Y + N / 2); g.restore();
      const got = g.getImageData(X, Y, N, N), t = got.data, q = (i) => (i + .5 - N / 2) / k; let light = 0, seen = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; if (abs(q(x)) < .6 && q(y) < line[0] - .3 && q(y) > line[0] - .7) { light += lightOf(t, i); seen++; } t[i + 3] = 255 * clamp(3.6 - 2 * Math.hypot(q(x), q(y) * 1.1)); }
      g.putImageData(got, X, Y); return line.concat(light / max(1, seen) / 255, 0, 1, e.up, e.down);
    });
    return { sheet, lines };
  }

  function shutEye(eyes, e, draw, N, k, mouth) {
    /* The picture around it, twice as far as the lid can reach. In here q() and p() are places in half eyes, i is a dot of the inner square, at(i) the same dot in the outer one. */
    const B = N * 2, off = N / 2, c2 = canvasOf(B, B), g = c2.getContext('2d', { willReadFrequently: true }); draw(g, N, N); const big = g.getImageData(0, 0, B, B).data;
    const q = (v) => (v + .5 - N / 2) / k, p = (v) => (v + .5 - N) / k, at = (i) => (floor(i / N) + off) * B + i % N + off, all = Array.from({ length: N * N }, (_, i) => i);
    const arch = (x) => (abs(x) < 1 ? (1 - x * x) ** .7 : 0), inEye = (x, y, up, down, more, wide = 1) => { const a = arch(x / (wide + more)); return a > 0 && y > -(up + more) * a && y < (down + more) * a; };
    const apart = (s, c) => abs(big[s * 4] - c[0]) + abs(big[s * 4 + 1] - c[1]) + abs(big[s * 4 + 2] - c[2]);

    /* The skin is what lies below the eye: hair, brows and shades come from above and from the sides. Anything of quite another colour, and
       what is much darker, is not skin. A flat drawing says its colour itself. */
    const under = []; for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) if (abs(p(x)) < .8 && p(y) > e.down + .2 && p(y) < e.down + .75 && big[(y * B + x) * 4 + 3] > 200) under.push((y * B + x) * 4);
    const paint = e.lid[3] > 0, usual = (l) => [0, 1, 2].map((c) => middle(l.map((s) => big[s + c]))), wider = []; for (let s = 0; s < B * B; s += 7) if (Math.hypot(p(s % B), p(floor(s / B))) > 1.4 && Math.hypot(p(s % B), p(floor(s / B))) < 2.6 && big[s * 4 + 3] > 200) wider.push(s * 4);
    let skin = paint ? e.lid.slice(0, 3).map((v) => v * 255) : usual(under); if (!paint && lightOf(skin, 0) < lightOf(usual(wider), 0) * .6) skin = usual(wider); const bright = max(1, lightOf(skin, 0));
    const hue = (s) => { const l = max(.05, lightOf(big, s * 4) / bright); return skin.reduce((n, v, c) => n + abs(big[s * 4 + c] / l - v), 0) / bright; }, strange = new Uint8Array(B * B); for (let s = 0; s < B * B; s++) { strange[s] = big[s * 4 + 3] < 128 || (lightOf(big, s * 4) < bright * .36 && (hue(s) > .4 || lightOf(big, s * 4) < bright * .15)) || hue(s) > .8 || (paint && apart(s, skin) > 60) ? 1 : 0; }
    const roughly = (l) => middle(l.map((s) => abs(lightOf(big, s) - lightOf(big, max(0, s - B * 4))))), grainy = max(roughly(under), roughly(wider));

    /* The eye: inside a generous ring, whatever is not skin; beside its corners only the white of it. Hair is told by its colour: what is no skin further out and comes in from there is in
       front of the eye. */
    const top = paint ? .7 : min(.45, max(.28, e.reach * .8)), ring = all.map((i) => { const x = q(i % N), y = q(floor(i / N)); return inEye(x, y > 0 ? y : y * (e.up + .5) / (e.up + top), e.up, e.down, .5) ? 1 : 0; }), core = all.map((i) => (inEye(q(i % N), q(floor(i / N)), e.up, e.down, .1) ? 1 : 0));
    const other = []; if (paint) for (let s = 0; s < B * B; s += 3) if (strange[s] && big[s * 4 + 3] > 200 && lightOf(big, s * 4) > bright * .5 && Math.hypot(p(s % B), p(floor(s / B))) > 1.5) other.push(s * 4);
    const hair = usual(other), front = new Uint8Array(N * N), list = [], hairs = (i) => big[at(i) * 4 + 3] > 127 && lightOf(big, at(i) * 4) > bright * .5 && (paint ? apart(at(i), hair) < 48 : hue(at(i)) > .8), hairy = (i) => hairs(i) && [i - 1, i + 1, i - N, i + N, i - 2, i + 2, i - N * 2, i + N * 2].filter((j) => j >= 0 && j < N * N && hairs(j)).length > 4;
    /* In flat colours the other colour there is most of tells it, elsewhere only another hue (a beak). The dark outline of a strand goes with it. */
    {
      const put = (i) => { if (ring[i] && !core[i] && !front[i] && hairy(i)) { front[i] = 1; list.push(i); } }; all.forEach((i) => { if (i > N && i < N * N - N && !ring[i] && hairy(i)) [i - 1, i + 1, i - N, i + N].forEach(put); }); while (list.length) { const i = list.pop(); [i - 1, i + 1, i - N, i + N].forEach(put); }
      for (let r = 0; r < (paint ? 2 : 0); r++) { const was = front.slice(); all.forEach((i) => { if (!was[i] && ring[i] && !core[i] && i > N && i < N * N - N && around4(was, i, N) && lightOf(big, at(i) * 4) < bright * .75) front[i] = 1; }); }
    }
    const out = new Uint8Array(N * N); { const l = []; for (let i = 0; i < N; i++) l.push(i, N * N - 1 - i, i * N, i * N + N - 1); while (l.length) { const i = l.pop(); if (i < 0 || i >= N * N || out[i] || big[at(i) * 4 + 3] > 127) continue; out[i] = 1; l.push(i - 1, i + 1, i - N, i + N); } }
    const eyeish = all.map((i) => (ring[i] && !front[i] && !out[i] && (strange[at(i)] || apart(at(i), skin) > 50 + 7 * grainy) && (abs(q(i % N)) < 1.12 || (!paint && lightOf(big, at(i) * 4) > bright * .75 && hue(at(i)) > .2)) ? 1 : 0));
    /* Its middle, half its width, how high and how low it really is. */
    const span = [[-1, 1, 1], [1, 1, 1], [-1, 0, e.up], [1, 0, e.down]].map(([way, flat, given]) => { let far = 0; eyeish.forEach((v, i) => { if (!v) return; const a = q(flat ? i % N : floor(i / N)) * way, b = q(flat ? floor(i / N) : i % N); if (abs(b) < .3) far = max(far, a); }); return clamp(far, given * .6, given + .3); }), half = (span[0] + span[1]) / 2, mid = (span[1] - span[0]) / 2;
    let hole = all.map((i) => (!out[i] && !front[i] && (eyeish[i] || inEye(q(i % N) - mid, q(floor(i / N)), span[2], span[3], .08, half)) ? 1 : 0));
    for (let r = 0; r < 4; r++) { const was = hole; hole = was.map((v, i) => (v || (i > N && i < N * N - N && !front[i] && !out[i] && around4(was, i, N) && !(paint && abs(q(i % N)) > 1.05 && lightOf(big, at(i) * 4) < bright * .8)) ? 1 : 0)); }

    /* Skin over it, and none of it from an eye. */
    const bad = strange.slice(); eyes.forEach((o) => { const dx = [o.at[0] - e.at[0], o.at[1] - e.at[1]], w = e.at[2] ** 2 + e.at[3] ** 2, x0 = (dx[0] * e.at[2] + dx[1] * e.at[3]) / w, y0 = (dx[1] * e.at[2] - dx[0] * e.at[3]) / w, s = Math.hypot(o.at[2], o.at[3]) / sqrt(w); for (let i = 0; i < B * B; i++) if (Math.hypot((p(i % B) - x0) / (1.35 * s), (p(floor(i / B)) - y0) / ((max(o.up, o.down) + .35) * s)) < 1) bad[i] = 1; });
    if (mouth) { const l = ['from', 'to', 'top', 'bottom'].map((n) => inFrame(mouth[n], e.at)), side = (c, f, more) => f(...l.map((v) => v[c])) + more, x0 = side(0, min, -.3), x1 = side(0, max, .3), y0 = side(1, min, -.3), y1 = side(1, max, .5); for (let i = 0; i < B * B; i++) { const x = p(i % B), y = p(floor(i / B)); if (x > x0 && x < x1 && y > y0 && y < y1) bad[i] = 1; } }
    for (let r = 0; r < 3; r++) { const was = bad.slice(); for (let i = B; i < B * B - B; i++) if (!was[i] && p(floor(i / B)) < -e.up - .2 && around4(was, i, B)) bad[i] = 1; }       // the soft edge of a brow is brow
    const lid = mend(big, B, bad, hole, N, grainy), picture = g.createImageData(N, N), d = picture.data; all.forEach((i) => { for (let c = 0; c < 3; c++) d[i * 4 + c] = !hole[i] ? big[at(i) * 4 + c] : paint ? skin[c] : lid[i * 3 + c]; });

    /* The lashes: the darkest of what lies along the upper edge of the eye. */
    const edge = all.filter((i) => { const x = q(i % N), y = q(floor(i / N)) + e.up * arch(x); return eyeish[i] && abs(x) < .85 && y > -.22 && y < .12; }).sort((i, j) => lightOf(big, at(i) * 4) - lightOf(big, at(j) * 4)).slice(0, 60), light = all.reduce((n, i) => (hole[i] ? [n[0] + lightOf(d, i * 4), n[1] + 1] : n), [0, 0]), tone = light[0] / max(1, light[1]);
    let lash = [0, 1, 2].map((c) => (edge.length > 20 ? edge.reduce((n, i) => n + big[at(i) * 4 + c], 0) / edge.length : 999)); if (paint) lash = e.lash.map((v) => v * 255); else if (lightOf(lash, 0) > tone * .5) lash = skin.map((v) => v * .36 * tone / bright);
    /* The line lies low in the eye and is flatter than its lower edge; a little shade below it, a little light on the lid above. */
    const tall = span[2] + span[3], hang = max(.12, -span[2] + tall * .74), thick = (paint ? .07 : .034) + tall * .012;
    all.forEach((i) => {
      const x = (q(i % N) - mid) / half; if (abs(x) > 1.1 || !hole[i]) return; const y = q(floor(i / N)) - hang * (1 - min(1, x * x)), end = clamp((1.02 - abs(x)) * 4), shade = paint ? 1 : 1 + .05 * exp(-(((y + tall * .4) / (tall * .22)) ** 2)) - .2 * end * exp(-(((y - .03) / .1) ** 2)), ink = end * clamp((thick * (.3 + .7 * end * (1 - x * x * .6)) - abs(y)) * k * .7 + .5);
      for (let c = 0; c < 3; c++) d[i * 4 + c] = d[i * 4 + c] * shade * (1 - ink) + lash[c] * ink;
    });
    let near = Float32Array.from(hole); for (let r = 0; r < (paint ? 3 : 6); r++) { const was = near.slice(); for (let i = N; i < N * N - N; i++) near[i] = (was[i] * 2 + was[i - 1] + was[i + 1] + was[i - N] + was[i + N]) / 6; }
    all.forEach((i) => { d[i * 4 + 3] = out[i] || front[i] ? 0 : 255 * clamp(near[i] * 1.4) * clamp((SHUT_REACH - max(abs(q(i % N)), abs(q(floor(i / N))))) * 6 - .5); });
    return { picture, line: [hang, 0, 0, tone / 255, mid, half, span[2], span[3]] };
  }

  /* ---- Where the lips really meet ----
     The three points of a mouth give a smooth bow. The dark line on the picture runs its own way: a smirk, a muzzle, a beak. seamOf looks
     for it: in a strip around the bow, the darkest path from corner to corner that does not jump. It gives how far the path is from the
     bow at SEAMS places from the left corner to the right one, all 0 when there is no line to be seen or the mouth is open, and at the end
     how far the line can be seen to the left and to the right: a mouth opens no further than its line. */

  const SEAMS = 16;
  function seamOf(image, size, at, rest) {
    const none = new Array(SEAMS).fill(0).concat(1, 1), C = 64, R = 48, high = .34, [cx, cy, ax, ay] = at, w = ax * ax + ay * ay, k = C / 2, l = R / 2 / high; if (rest[5] + rest[6] > .06) return none;
    /* The strip, straightened: each column is moved so that the bow lies in its middle. */
    const c = canvasOf(C, R * 3), g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.setTransform(k * ax / w, -l * ay / w, k * ay / w, l * ax / w, C / 2 - k * (cx * ax + cy * ay) / w, R * 1.5 - l * (cy * ax - cx * ay) / w); g.drawImage(image, 0, 0, ...size);
    const d = g.getImageData(0, 0, C, R * 3).data, bow = (x) => { const t = (x + .5 - k) / k; return rest[4] * (1 - t * t) - rest[1] * min(1, abs(t)); }, lit = (x, y) => { const i = (clamp(round(R + y + bow(x) * l), 0, R * 3 - 1) * C + x) * 4; return d[i + 3] < 128 ? 255 : lightOf(d, i); };
    const cost = [], from = []; let mean = 0;
    for (let x = 0; x < C; x++) { let own = 0; const col = []; for (let y = 0; y < R; y++) { const v = lit(x, y); col.push(v); own += v / R; } mean += own / C; cost.push(col.map((v, y) => (v - own) + 26 * ((y - R / 2) / (R / 2)) ** 2 * (1 + 3 * abs(x / k - 1) ** 4))); }
    for (let x = 1; x < C; x++) { from.push([]); for (let y = 0; y < R; y++) { let best = y, least = Infinity; for (let j = max(0, y - 2); j <= min(R - 1, y + 2); j++) { const v = cost[x - 1][j] + 5 * abs(j - y); if (v < least) { least = v; best = j; } } cost[x][y] += least; from[x - 1][y] = best; } }
    let y = cost[C - 1].indexOf(min(...cost[C - 1])), dark = 0; const path = []; for (let x = C - 1; x >= 0; x--) { path[x] = (y + .5 - R / 2) / l; dark += lit(x, y) / C; if (x) y = from[x - 1][y]; }
    if (dark > mean - 14) return none;
    /* How much darker the line is than its surroundings, and where that ends. */
    const clear = path.map((v, x) => { let own = 0; for (let j = 0; j < R; j++) own += lit(x, j) / R; return own - lit(x, v * l + R / 2 - .5); }), enough = clear.slice().sort((a, b) => a - b)[C >> 1] * .6; let a = 0, b = C - 1; while (a < C * .2 && clear[a] < enough) a++; while (b > C * .8 && clear[b] < enough) b--;
    return none.slice(0, SEAMS).map((_, i) => { const x = i / (SEAMS - 1) * (C - 1); let sum = 0, n = 0; for (let j = max(0, round(x) - 2); j <= min(C - 1, round(x) + 2); j++) { sum += path[j]; n++; } return sum / n; }).concat(1 - a / k, (b + 1) / k - 1);
  }

  /* ---- Takes: further pictures of the same head (RIGS.md, "Takes") ----
     Sums only: how a mouth is described so that two of them can be mixed, and which marks pull one face onto another. */

  /* The frame of a feature: its middle, and half its width as an arrow. Measured in it, 1 is half an eye or half a mouth. */
  const frameOf = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (b[0] - a[0]) / 2, (b[1] - a[1]) / 2];
  const inFrame = (p, r) => { const w = r[2] * r[2] + r[3] * r[3], x = p[0] - r[0], y = p[1] - r[1]; return [(x * r[2] + y * r[3]) / w, (y * r[2] - x * r[3]) / w]; };
  const mixed = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);

  /* A mouth in a frame: [x, corner, turn, width, line, up, down, chin]. The line is where the lips meet in the middle, the lips are `up` above
     and `down` below it. The corners are told apart from the middle (corner: how far up), as a smile lifts them and leaves the nose alone. */
  function mouthIn(m, at) {
    const a = inFrame(m.from, at), b = inFrame(m.to, at), mid = mixed(a, b, .5), turn = Math.atan2(b[1] - a[1], b[0] - a[0]), hang = (p) => { const q = inFrame(p, at), x = q[0] - mid[0], y = q[1] - mid[1]; return y * cos(turn) - x * sin(turn); };
    const top = hang(m.top), low = max(top, hang(m.bottom)), line = top + (low - top) * .4; return [mid[0], -mid[1], turn, Math.hypot(b[0] - a[0], b[1] - a[1]) / 2, line + mid[1], line - top, low - line, mid[1] + max(low + .35, m.chin ? hang(m.chin) : 0)];
  }

  /* The same places on two faces: [[x, y] on the one, [x, y] on the other]. */
  function marksOf(face, take, side) {
    const out = [], put = (a, b) => { if (a && b) out.push([a, b]); }, h = face.head, t = take.head;
    if (take.eyes.length === face.eyes.length) face.eyes.forEach((e, i) => { const o = take.eyes[i]; put(e.from, o.from); put(e.to, o.to); put(e.brow, o.brow); });
    if (face.mouth && take.mouth) ['from', 'to', 'chin'].forEach((k) => { if (face.mouth[k] && take.mouth[k]) out.push([face.mouth[k], take.mouth[k], .01, true]); });
    if (side && take.nose) put([take.nose[0] - side * take.amount * h.w, take.nose[1]], take.nose);
    if (side && t) [[-.5, 0], [.5, 0], [0, -.5]].forEach(([x, y]) => put([h.x + x * h.w, h.y + y * h.h], [t.x + x * t.w, t.y + y * t.h]));
    return out.slice(0, 15);
  }

  /* The outline of a head, hair and all, on either side: where, coming from there, the background ends (the mean of
     four heights beside the forehead). A resting and a
     turned head are brought together there too, or the hair would jump where the pictures change over. It pulls softly, the face goes before it. Nothing where the background is busy. */
  function outlinesOf(h, size, image, take, at) {
    const N = 160, k = N / max(...size), read = (more) => { const c = canvasOf(N, N), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(image, 0, 0, size[0] * k, size[1] * k); if (more) g.drawImage(take, ...at.map((v) => v * k)); return g.getImageData(0, 0, N, N).data; };
    const W = floor(size[0] * k), edge = (d, y, from, way) => { const p = (x) => { const i = (y * N + x) * 4; return d[i + 3] < 128 ? [-90, -90, -90] : [d[i], d[i + 1], d[i + 2]]; }; let back = p(from), run = 0; for (let n = 1; n < W * .6; n++) { const q = p(from + n * way), far = q.reduce((s, v, c) => s + abs(v - back[c]), 0); if (far > 54) { if (++run > 2) return n > 5 ? (from + (n - 2) * way + .5) / k : null; } else { run = 0; back = back.map((v, c) => v + (q[c] - v) * .2); } } return null; };
    const rest = read(false), now = read(true), out = [];
    [[0, 1], [W - 1, -1]].forEach(([from, way]) => { const got = [-.42, -.3, -.18, -.06].map((part) => { const y = clamp(round((h.y + part * h.h) * k), 0, floor(size[1] * k) - 1), a = edge(rest, y, from, way), b = edge(now, y, from, way); return a !== null && b !== null && abs(a - b) < h.w * .4 && abs(a - h.x) < h.w * 1.3 ? [a, b] : null; }).filter(Boolean); if (got.length < 3) return; const mean = (i) => got.reduce((n, q) => n + q[i], 0) / got.length, y = h.y - h.h * .24; out.push([[mean(0), y], [mean(1), y], .5]); }); return out;
  }

  /* Where each mark is now (k of the way), and how hard it pulls, so that together they bring every one exactly to its place on either picture. */
  function pulls(marks, k, reach, words = 0) {
    const n = marks.length, at = marks.map(([a, b, , mouth]) => mixed(a, b, mouth ? k * (1 - words) : k)), M = at.map((p, i) => at.map((q, j) => exp(-((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2) / (reach * reach)) + (i === j ? marks[i][2] || .01 : 0)).concat(marks[i][0][0] - p[0], marks[i][0][1] - p[1], marks[i][1][0] - p[0], marks[i][1][1] - p[1]));
    for (let c = 0; c < n; c++) { let best = c; for (let r = c + 1; r < n; r++) if (abs(M[r][c]) > abs(M[best][c])) best = r; [M[c], M[best]] = [M[best], M[c]]; for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let j = c; j < n + 4; j++) M[r][j] -= f * M[c][j]; } }
    return { at, go: M.map((row, i) => row.slice(n).map((v) => v / row[i])) };
  }

  /* How bright the light is on a face, from 0.7 to 1: its brightest twentieth. Teeth are no brighter than that. And how much colour there is
     in it, from 0 to 1: a pencil drawing has a grey mouth. */
  function lightOn(image, size, h) {
    const N = 40, c = canvasOf(N, N), g = c.getContext('2d', { willReadFrequently: true }), k = N / (h.w * .8), l = N / (h.h * .8); g.drawImage(image, -(h.x - h.w * .4) * k, -(h.y - h.h * .4) * l, size[0] * k, size[1] * l);
    const d = g.getImageData(0, 0, N, N).data, all = []; let hue = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { all.push(lightOf(d, i)); hue += max(d[i], d[i + 1], d[i + 2]) - min(d[i], d[i + 1], d[i + 2]); } all.sort((a, b) => a - b); return all.length ? [clamp(all[floor(all.length * .95)] / 255 * 1.1 + .05, .72, 1), clamp(hue / all.length / 14 - .4)] : [1, 1];
  }

  /* A cut-out has nothing behind the head: is a fair part of the picture clear? */
  function isCutOut(image) {
    const c = canvasOf(48, 48), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(image, 0, 0, 48, 48); const d = g.getImageData(0, 0, 48, 48).data; let clear = 0; for (let i = 3; i < d.length; i += 4) if (d[i] < 9) clear++; return clear > 40;
  }

  /* ---- The program on the graphics card that bends a picture ----
     For every dot of the screen it asks where on the picture that dot comes from, now that the head has turned, the lids are down and
     the jaw has dropped. It works backwards on purpose: there are no triangles and no seams, and any style of picture will do.

     main() goes through the layers, bottom first: the picture itself, a whole other face (a look, or the head turned), a picture of the mouth.
     All of them go the same way, each from its own geometry to the one of the moment, so their eyes and lips lie on each other while one
     fades into the next. A take was drawn to lie on the picture as it rests. So under a take the picture is laid once more and moves with it, as
     if they were one picture; layers that belong together so are a group, and one whole group fades into the next. Names: `own` is where something is on the layer's picture, `to` where it is now.

       spot → headBack() → glide() → boneBack() → eyeBack() → mouthBack() → a colour of the picture
              the pose     from face  ears, tails   brows,      lips, jaw;
                           to face                  lids, gaze  paints the inside of a mouth where the picture has none

     A feature is measured in its own frame: 0 is its middle, 1 is half an eye or half a mouth to the right, y goes down. */

  const EYES = 4, LAYERS = 8, MARKS = 24;                          // as many as the program has room for

  /* How much light and shade show on a soft part where it comes forward or is pressed in (bodies.js). 0: none. */
  const RELIEF = .55;

  const BEND_PLACE = `#version 300 es
in vec2 at; out vec2 spot; uniform mat3 view; uniform vec2 push;
void main() { spot = (view * vec3(at, 1.0)).xy - push; gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0); }`;

  const BEND_PAINT = `#version 300 es
precision highp float;
in vec2 spot; out vec4 ink;
uniform float dot1, alpha;                                          // one dot of the screen, in the units of the picture
uniform int layers; uniform sampler2D picture0, picture1, picture2, picture3, shut, figure; uniform float still;            // figure: white where the person is; still: 1 when there is such a sheet
uniform ivec4 kind[${LAYERS}]; uniform vec4 part;                   // kind: 0 the picture, 1 a face, 2 a mouth; which of the pictures; its group; 1 goes with the face, 2 lies under a mouth. part: how much of a group is seen
uniform sampler2D sheet0, sheet1, sheet2; uniform vec4 cells[6], mixes[3], eyes1, eyes2; uniform vec2 eyesMix, border; uniform float between;      // frames: the mouth (0), the lids (1), a mood (2), two cells of each sheet, how much of each; between: where one eye ends and the other begins
uniform vec4 box[${LAYERS}], how[${LAYERS}];      // where it lies; how: opacity, detail, soft edge, 1 for a head on a cut-out
uniform vec4 head; uniform vec2 level, neck; uniform vec4 pose; uniform vec4 body; uniform vec2 size;
uniform int marks; uniform float reach; uniform vec4 mark[${MARKS}], markGo[${MARKS}];
uniform sampler2D sides; uniform vec4 turnCell;      // the whole head from another side
uniform int bones, cut; uniform sampler2D pieces; uniform vec4 pieceAt[${BONES}], pieceFrom[${BONES}];      // from cut on a bone moves a piece that is cut out of the picture and lies on it: where on the picture, and where on the sheet
uniform vec4 bone[${BONES}], boneNow[${BONES}]; uniform vec4 boneMore[${BONES}];      // more: how much further the tip has turned; how wide it is to the other side; where the soft edge ends on either
uniform int softs; uniform highp sampler2D shifts, heights; uniform float relief;      // where soft regions are now (deform.js), and how much lighter each place of them is for that; relief: 0 when there is none
uniform int eyes; uniform vec4 eyeAt[${EYES * 2}], eyeLid[${EYES * 2}], eyeLook[${EYES * 2}], brow[${EYES * 2}], shutLine[${EYES}], shutSpan[${EYES}];
uniform int lips; uniform vec4 mouthAt[${LAYERS}], ownPlace[${LAYERS}], ownEdge[${LAYERS}], toPlace, toEdge, mouthMore, paint; uniform float seam[${SEAMS}]; uniform vec2 ends; uniform vec3 inside, tongue; uniform vec4 teeth;

vec2 into(vec2 p, vec4 f) { vec2 d = p - f.xy; float w = dot(f.zw, f.zw); return vec2(dot(d, f.zw), dot(d, vec2(-f.w, f.z))) / w; }
vec2 outOf(vec2 q, vec4 f) { return f.xy + q.x * f.zw + q.y * vec2(-f.w, f.z); }
vec2 turned(vec2 q, float a) { float c = cos(a), s = sin(a); return vec2(q.x * c - q.y * s, q.x * s + q.y * c); }
float fades(float from, float to, float v) { return 1.0 - smoothstep(from, to, v); }
/* A frame of a sheet. q: 0 to 1 over the frame. */
vec4 frameOf(int s, vec4 c, vec2 q, float d) { vec2 uv = c.xy + clamp(q, .002, .998) * c.zw; return s == 0 ? textureLod(sheet0, uv, d) : s == 1 ? textureLod(sheet1, uv, d) : textureLod(sheet2, uv, d); }
float grey(vec3 c) { return dot(c, vec3(.3, .59, .11)); }

vec4 seen(int l, vec2 p) {
  vec2 uv = (p - box[l].xy) / box[l].zw; float d = how[l].y;
  int n = kind[l].y;
  vec4 c = n == 0 ? textureLod(picture0, uv, d) : n == 1 ? textureLod(picture1, uv, d) : n == 2 ? textureLod(picture2, uv, d) : textureLod(picture3, uv, d);
  if (n == 0) return c;
  vec2 rim = smoothstep(vec2(0.0), vec2(how[l].z), min(uv, 1.0 - uv)); return c * rim.x * rim.y;
}

/* How much of a point belongs to a bone: nothing at its root, all of it further out, and a soft edge around it. */
float held(vec2 q, float wide, vec4 m) { return smoothstep(-.1, .4, q.x) * (q.y < 0.0 ? fades(wide, m.z, -q.y) : fades(m.y, m.w, q.y)) * fades(1.05, 1.5, q.x); }
vec2 boneBack(vec2 p, int i) {
  vec2 q = into(p, bone[i]); vec4 b = boneNow[i]; float w = held(q, b.w, boneMore[i]); q.x /= 1.0 + b.y * w; return outOf(turned(q, -(b.x + boneMore[i].x * q.x) * w), bone[i]);
}

float lift;                                                         // how much lighter the dot is because it has come forward or leans to the light
/* Between the places of the two small sheets it goes on without a kink (cubic B-spline from four looks; Sigg and Hadwiger, GPU Gems 2, 2005), else a line bends at every one of them. */
vec2 softBack(vec2 p) {
  lift = 0.0; if (softs == 0) return p; vec2 uv = clamp(p / size, 0.0, 1.0); if (relief == 0.0) return p - textureLod(shifts, uv, 0.0).rg;
  vec2 all = vec2(textureSize(shifts, 0)), q = uv * all - .5, f = fract(q), i = q - f, g = 1.0 - f, a = g * g * g / 6.0, b = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, d = f * f * f / 6.0, c = 1.0 - a - b - d, s = a + b, t = c + d;
  vec4 o = vec4(i - .5 + b / s, i + 1.5 + d / t) / all.xyxy; vec2 go = (textureLod(shifts, o.xy, 0.0).rg * s.x + textureLod(shifts, o.zy, 0.0).rg * t.x) * s.y + (textureLod(shifts, o.xw, 0.0).rg * s.x + textureLod(shifts, o.zw, 0.0).rg * t.x) * t.y;
  lift = clamp(((textureLod(heights, o.xy, 0.0).r * s.x + textureLod(heights, o.zy, 0.0).r * t.x) * s.y + (textureLod(heights, o.xw, 0.0).r * s.x + textureLod(heights, o.zw, 0.0).r * t.x) * t.y) * relief, -.5, .5); return p - go;
}

/* The head turns as something round does: what is near moves more than its outline, and the neck lets go of it slowly. */
vec2 headBack(vec2 p) {
  float low = smoothstep(0.0, head.w * 1.5, p.y - neck.y + head.w * .2);
  p.x -= body.x * (1.0 - p.y / size.y) + body.w * low; p.y += body.y * low + body.z * low + pose.w * smoothstep(0.0, head.w * .35, p.y - neck.y + head.w * .25);      // pose.w: all that is below the chin, in a laugh
  vec2 d = p - head.xy, e = vec2(d.x * level.x + d.y * level.y, -d.x * level.y + d.y * level.x) / head.zw;
  float far = length(e), holds = fades(.75, 2.3, far) * (1.0 - low), loose = 1.0;
  for (int i = 0; i < cut; i++) loose *= 1.0 - boneNow[i].z * held(into(p, bone[i]), boneNow[i].w, boneMore[i]);
  holds *= loose; p = neck + turned(p - neck, -pose.z * holds);
  float near = sqrt(max(0.0, 1.0 - min(1.0, far * far * .72)));
  return p - pose.xy * (holds * vec2(.55, .85) + near * near * loose * vec2(1.0, .4));      // a nod takes the hair along, a turn shows that the face is nearer
}

/* From one face to another: each mark (an eye corner, the nose, the chin) lies where it is now, and pulls its surroundings to where it
   is on the layer's picture. How hard each has to pull is worked out before (pulls, in takes.js). */
uniform float drawn;                                                // how much of a picture of the mouth is seen: under it no other inside is painted
uniform float words;                                                // 1 while the words have the mouth and the chin, and a mood only the rest
float lipsOnly, moves;                                                        // how much of a dot belongs to the person: the room behind stands still
vec2 glide(vec2 p, int l) { vec2 go = vec2(0.0); for (int i = 0; i < marks; i++) { vec2 d = (p - mark[i].xy) / reach; go += (l == 1 ? markGo[i].zw : markGo[i].xy) * exp(-dot(d, d)); } return p + go * moves; }

/* The lid is a picture of the shut eye (shut.js), uncovered from above as far as the lid is down, and from below a little. The lash line of
   that picture goes along with the edge. */
vec4 lidOf(int i, vec2 q) { vec2 uv = q / ${SHUT_REACH.toFixed(2)} * .5 + .5; return textureLod(shut, (vec2(i % 2, i / 2) + clamp(uv, .01, .99)) * .5, 0.0); }
vec4 over;                                                          // what is laid on the picture
vec2 eyeBack(vec2 p, int l, int i) {
  int k = l * ${EYES} + i; vec4 f = eyeAt[k], cut = eyeLid[k], b = brow[k]; if (f.z == 0.0 && f.w == 0.0) return p;
  vec2 q = into(p, f); if (abs(q.x) > 2.4 || q.y < -3.4 || q.y > 2.4) return p;
  vec2 o = q - b.xy; float on = fades(.7, 2.0, abs(o.x)) * fades(.15, max(.5, abs(b.y) * .8), abs(o.y));
  float c = cut.w, soft = dot1 / length(f.zw);
  if (c > .004) {
    vec4 span = shutSpan[i]; float t = clamp((q.x - span.x) / span.y, -1.0, 1.0), bow = 1.0 - t * t, arch = pow(bow, .6), line = shutLine[i].x * bow + shutLine[i].y + shutLine[i].z * t, up = -span.z * arch - .06, down = span.w * arch + .1;
    float edge = mix(up, line, c), low = mix(down + .1, line, c * c * c), s = edge - q.y, r = q.y - low, on = lidOf(i, q).a * smoothstep(0.0, .35, c) * max(fades(1.0, 1.15, abs(q.x - span.x) / span.y), smoothstep(.6, 1.0, c));      // beside the corners it comes last
    float above = smoothstep(-soft, soft, s), below = smoothstep(-soft, soft, r) * smoothstep(.5, .95, c), away = above > 0.0 ? s : r;
    /* Near the edge the lid moves as one piece; further off it stays where it is, so that it meets the skin around it. */
    float y = above > 0.0 ? mix(line - s, q.y, smoothstep(0.0, .3 + (edge - up), s)) : mix(line + .16 * fades(.85, 1.0, c) + r, q.y, smoothstep(0.0, .3, r));
    vec4 lid = lidOf(i, vec2(q.x, y)); float cover = max(above, below) * on;
    vec4 lash = lidOf(i, vec2(q.x, line - s)); float dark = (1.0 - clamp(grey(lash.rgb) / max(.04, shutLine[i].w), 0.0, 1.0)) * (1.0 - above) * fades(.0, .3, -s) * on;
    float all = max(cover, dark); over = vec4(mix(over.rgb, mix(lid.rgb, lash.rgb, dark * (1.0 - cover)), all / max(.001, max(all, over.a))), max(all, over.a));
  }
  q.y += (b.z + b.w * clamp(o.x, -1.3, 1.3)) * on;
  float t = clamp(q.x, -1.0, 1.0), arch = pow(1.0 - t * t, .7);
  if (abs(q.x) < 1.0 && q.y > -cut.x * arch && q.y < cut.y * arch) { vec4 look = eyeLook[k]; float edge = min(q.y + cut.x * arch, cut.y * arch - q.y) / (cut.x + cut.y), m = fades(.35, .9, length(q - look.xy)) * smoothstep(0.0, .26, edge) * fades(.4, .78, abs(q.x)); q -= look.zw * m; }
  return outOf(q, f);
}

float seamAt(float x) { float s = (x * .5 + .5) * ${SEAMS - 1}.0; int i = int(clamp(floor(s), 0.0, ${SEAMS - 2}.0)); return mix(seam[i], seam[i + 1], s - float(i)); }

/* The inside of a mouth the picture does not show. x from corner to corner, y from the upper lip down, in a hole as high as room here and
   and as high as deep in the middle. The upper teeth hang from the head, the lower ones and the tongue go with the jaw. */
vec3 mouthful(float x, float y, float room, float deep) {
  float bow = 1.0 - x * x, up = y / max(deep, .02), low = room - y;
  vec3 c = inside * (.35 + .65 * smoothstep(0.0, .5, abs(up - .35) + .25 * bow));
  float lie = paint.z * deep * bow, hump = smoothstep(0.0, .05 + deep * .08, lie - low); if (paint.z > .02) c = mix(c, tongue * (.55 + .45 * smoothstep(-.1, .9, low / max(.05, lie))) * (1.0 - .16 * exp(-x * x * 90.0)), hump);
  /* Teeth: a row that bends away at the sides and goes into the shade there; a hint of the gaps, narrower the further round they are. */
  float round1 = asin(clamp(x * .93, -1.0, 1.0)), gaps = abs(fract(round1 * 3.6 + .5) - .5) * 2.0, split = 1.0 - .08 * exp(-gaps * gaps * 60.0) * fades(.5, .95, abs(x)), side = 1.0 - .62 * x * x * x * x - .12 * x * x, soft = .012 + dot1 / length(mouthAt[0].zw);
  float biteU = paint.x * (.62 + .38 * bow) - .012 * exp(-gaps * gaps * 30.0), biteL = paint.y * (.55 + .45 * bow) - .01 * exp(-gaps * gaps * 30.0);
  if (paint.y > .01) c = mix(c, teeth.rgb * split * side * .82 * (.8 + .2 * smoothstep(0.0, .1, low)), teeth.a * fades(biteL - soft, biteL + soft, low) * fades(.72, .95, abs(x)));
  if (paint.x > .01) c = mix(c, teeth.rgb * vec3(1.0, .97, .91) * split * side * (.78 + .22 * smoothstep(0.0, .14, y)), teeth.a * fades(biteU - soft, biteU + soft, y) * fades(.82, .99, abs(x)));
  c = mix(c, max(c, tongue * .9), .5 * clamp(paint.w, 0.0, 1.0));                          // at the size of a thumbnail a dark mouth on dark fur would be lost
  return c * (.4 + .52 * smoothstep(0.0, .15, y)) * (.7 + .3 * smoothstep(0.0, .1, low));                       // the lips throw a shade
}

/* Place: the middle of the mouth, how far its corners are up, how it is turned, half its width. Edge: how far its line hangs in the middle,
   how far the upper lip is above and the lower below that line, and where the chin is.
   Everything is done as a difference between own and to: where they are the same, a dot stays where it is, so a take that is all there
   looks as it was drawn. */
vec2 mouthBack(vec2 p, int l, out float gap, out vec4 hole) {
  gap = 0.0; lipsOnly = 0.0; hole = vec4(inside, 0.0); vec2 q = into(p, mouthAt[l]); if (abs(q.x) > 3.4 || q.y < -2.6 || q.y > 5.5) return p;
  vec4 own = ownEdge[l], oP = ownPlace[l]; float nose = mouthMore.y, chin = max(.3, own.w - own.x - own.z), soft = dot1 / length(mouthAt[l].zw);
  float wide = max(mouthMore.w, max(oP.w, toPlace.w) + .3), low = fades(chin * .3, chin * .95, q.y) * fades(.15, max(.4, nose * .6), -q.y), near = fades(1.0, wide, abs(q.x)) * low;
  vec2 u = turned(q - vec2(toPlace.x, 0.0), -toPlace.z); float side = abs(u.x), x = u.x / toPlace.w;
  float tips = near * smoothstep(.25, 1.05, abs(x)) * fades(1.0, 2.0, abs(x)); u.y += toPlace.y * tips;
  /* The cheeks give the width: all of it at the corners, less and less towards the outline of the head, which stays. */
  u.x += sign(u.x) * (oP.w - toPlace.w) * min(side / toPlace.w, clamp((wide - side) / (wide - toPlace.w), 0.0, 1.0)) * low;
  float t = clamp(x, -1.0, 1.0), bow = 1.0 - t * t, v = clamp((2.0 * t + ends.x - ends.y) / (ends.x + ends.y), -1.0, 1.0), arch = pow(1.0 - v * v, .56);
  float s = seamAt(t) * fades(1.0, 1.5, abs(x)), mine = own.x * bow + ((kind[l].x == 0 && kind[l].w == 0) || (kind[l].x == 2 && how[l].w > 0.0) ? s : 0.0), now = toEdge.x * bow + s * mouthMore.x, up0 = mine - own.y * arch, down0 = mine + own.z * arch, up = now - toEdge.y * arch, down = now + toEdge.z * arch;
  /* The lips and a little around them, up to the smile lines: all that a picture of the mouth may show. */
  lipsOnly = fades(.3, .95, max(max(how[l].w > 0.0 ? (side - toPlace.w * .9) / .16 : (side - toPlace.w) / .4, (up - u.y) / .48), (u.y - down) / .55));
  if (u.y <= up) { float d = up - u.y; d -= d * .3 * mouthMore.z * fades(.05, .6, d) * arch; u.y = up - d + (up0 - up) * fades(0.0, nose * .8, d); }
  else if (u.y >= down || abs(x) >= 1.0) {
    float under = max(0.0, u.y - down), go = mix(down - down0, (toEdge.w - own.w) * exp(-x * x / (3.4 * clamp(mouthMore.w - 1.0, .4, 1.0))), smoothstep(min(.2, chin * .3), chin * .85, under)) * fades(chin * .75, chin * 2.1 + abs(toEdge.w - own.w), under);
    under -= under * .3 * mouthMore.z * fades(.05, .6, under) * arch; u.y = down + under - go;
  } else {
    float room = down - up, real = down0 - up0, y = u.y - up, deep = toEdge.y + toEdge.z;
    gap = smoothstep(0.0, soft * 1.5, min(y, room - y)) * smoothstep(0.0, soft * 2.0, 1.0 - abs(v));
    if (own.y + own.z > .06) {
      /* The picture shows this mouth open: its upper half goes with the upper lip, its lower half with the lower one. */
      if (room < .07 && real > .1) u.y = y < room * .5 ? up0 - soft : down0 + soft;
      else if (kind[l].x > 0 || kind[l].w > 0 || room <= real) { u.y = room > real ? up0 + y * real / room : mix(up0 + y, down0 - (room - y), smoothstep(.3, .8, y / max(room, .001))); gap = 0.0; }
      else { u.y = min(up0 + y, down0); gap *= smoothstep(real * .8, real, y); hole.rgb = mouthful(v, y, room, deep); }
    } else if (kind[l].x > 1 || kind[l].w > 1) { u.y = up0 + y * real / max(room, .001); gap = 0.0; }
    else { u.y = y < room * .5 ? up0 - soft : down0 + soft; hole = vec4(mouthful(v, y, room, deep), .75 * fades(0.0, .055, min(y, room - y))); }        // a: the lip rolls in here
  }
  u.y -= oP.y * tips; return outOf(turned(u, mix(toPlace.z, oP.z, near)) + vec2(mix(toPlace.x, oP.x, near), 0.0), mouthAt[l]);
}

void main() {
  moves = mix(1.0, textureLod(figure, spot / size, 0.0).r, still); vec2 posed = mix(spot, headBack(spot), moves); vec4 whole = vec4(0.0); ink = vec4(0.0); float share = 1.0;
  for (int l = 0; l < layers; l++) {
    ivec4 k = kind[l]; int g = k.w == 1 ? 1 : 0;
    if (l > 0 && k.z != kind[l - 1].z) { whole = mix(whole, ink, share); ink = vec4(0.0); share = part[k.z]; }
    vec2 p = glide(posed, g); float gap; vec4 hole; over = vec4(0.0);
    if (g == 1) { vec2 was = glide(posed, 0), b = was; for (int i = 0; i < cut; i++) b = boneBack(b, i); p += b - was; } else for (int i = 0; i < cut; i++) p = boneBack(p, i); p = softBack(p);
    if (k.x == 7) { ink = textureLod(sides, turnCell.xy + clamp((glide(headBack(spot), 0) - box[l].xy) / box[l].zw, .002, .998) * turnCell.zw, how[l].y); continue; }
    if (k.x == 6) {
      for (int i = cut; i < bones; i++) {
        vec2 q = into(glide(headBack(spot), 0), bone[i]); vec4 b = boneNow[i], m = boneMore[i]; float w = smoothstep(-.02, .4, q.x); q.x /= 1.0 + b.y * w; q = turned(q, -(b.x + m.x * min(q.x, 1.3)) * w); vec4 on = pieceAt[i]; vec2 s = (outOf(q, bone[i]) - on.xy) / on.zw;
        /* What the edge of the picture cuts off goes on as it is there. */
        if (on.y + on.w > size.y - 1.5 && s.y > .985 && s.y < 1.4) s.y = .985; if (min(s.x, s.y) < 0.0 || max(s.x, s.y) > 1.0) continue; vec4 f = textureLod(pieces, pieceFrom[i].xy + s * pieceFrom[i].zw, how[l].y); ink = ink * (1.0 - f.a) + f;
      }
      continue;
    }
    if (k.x > 2) {
      /* Pictures that are played: they go with the head and its brows, and are not bent beyond that. */
      int s = k.x - 3; if (s != 0) for (int i = 0; i < eyes; i++) p = eyeBack(p, 0, i);
      vec2 q = (p - box[l].xy) / box[l].zw; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue;
      vec4 a = frameOf(s, cells[s * 2], q, how[l].y) * mixes[s].x, b = frameOf(s, cells[s * 2 + 1], q, how[l].y) * mixes[s].y, f = s != 1 ? a + b : p.x < between ? a : b;
      vec2 m = into(posed, mouthAt[0]); if (s == 2) f = mix(f, frameOf(s, eyes1, q, how[l].y) * eyesMix.x + frameOf(s, eyes2, q, how[l].y) * eyesMix.y, smoothstep(border.x, border.y, -m.y));
      if (s == 2 && words > 0.0) { f *= 1.0 - words * smoothstep(-.85, -.4, m.y) * fades(1.25, 1.9, abs(m.x)); } ink = ink * (1.0 - f.a) + f; continue;
    }
    if (k.x < 2) for (int i = 0; i < eyes; i++) p = eyeBack(p, g, i);
    if (lips > 0) p = mouthBack(p, l, gap, hole); else gap = 0.0;
    vec4 got = seen(l, p); if (k.x < 2 && lift != 0.0) got.rgb = pow(clamp(got.rgb / max(got.a, .001), 0.0, 1.0), vec3(1.0 - lift)) * got.a;          // as a gamma, so shade on skin stays warm
    if (k.x == 2) got *= lipsOnly; float mood = 1.0;
    if (g == 1 && words > 0.0) { vec2 m = into(posed, mouthAt[0]); mood = 1.0 - words * smoothstep(-.85, -.4, m.y) * fades(1.25, 1.9, abs(m.x)); got *= mood; } got = vec4(over.rgb * over.a, over.a) + got * (1.0 - over.a);
    if (k.x == 0) gap *= 1.0 - drawn; got.rgb = mix(got.rgb, mix(hole.rgb * got.a, got.rgb * .5, hole.a), gap);
    float cover = k.x == 0 ? mood : got.a; if (k.x == 1 && how[l].w > 0.0) { vec2 uv = (p - box[l].xy) / box[l].zw, r = smoothstep(vec2(-.25), vec2(-.15), min(uv, 1.0 - uv)); cover = max(cover, r.x * r.y * fades(neck.y - head.w * .5, neck.y, p.y)); }
    ink = ink * (1.0 - cover * how[l].x) + got * how[l].x;
  }
  ink = mix(whole, ink, share) * alpha;
}`;

  /* ---- A picture that moves: the face on it is bent, and nothing is cut out or drawn over ----
     An `art` with a `face` says where the eyes, the mouth and the chin are on its picture. This file works out the numbers of a moment
     and hands them to the program in paint.js. */

  /* One hidden canvas draws every face on the page; a browser gives only a few of these. */
  let bench = null;
  function bender() {
    if (bench && !bench.gl.isContextLost()) return bench; if (bench && bench.waits) return null;
    const canvas = canvasOf(16, 16), gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false }); if (!gl) throw flaw('canvas', 'this browser cannot move a picture');
    const compile = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw flaw('canvas', 'the face program: ' + gl.getShaderInfoLog(s)); return s; };
    const program = gl.createProgram(); gl.attachShader(program, compile(gl.VERTEX_SHADER, BEND_PLACE)); gl.attachShader(program, compile(gl.FRAGMENT_SHADER, BEND_PAINT)); gl.linkProgram(program); if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) throw flaw('canvas', 'the face program: ' + gl.getProgramInfoLog(program)); gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); const at = gl.getAttribLocation(program, 'at'); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    const places = new Map(), place = (name) => { if (!places.has(name)) places.set(name, gl.getUniformLocation(program, name)); return places.get(name); };
    ['picture0', 'picture1', 'picture2', 'picture3', 'shut', 'figure', 'sheet0', 'sheet1', 'sheet2', 'pieces', 'sides', 'shifts', 'heights'].forEach((name, i) => gl.uniform1i(place(name), i));
    const mine = bench = { canvas, gl, place, skins: new WeakMap(), waits: false };
    /* The browser may take the graphics card away for a while: then faces stand still, and go on when it is back. */
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); mine.waits = true; }); canvas.addEventListener('webglcontextrestored', () => { if (bench === mine) bench = null; });
    return mine;
  }
  /* A picture on the card, in one of the program's places. A sheet of shut eyes hangs on its picture (whose), so both go together. */
  function skinOf({ gl, skins }, unit, image, whose) {
    gl.activeTexture(gl.TEXTURE0 + unit); let skin = skins.get(image); if (skin) { gl.bindTexture(gl.TEXTURE_2D, skin.on); return; }
    skin = { on: gl.createTexture(), with: [] }; skins.set(image, skin); if (whose && skins.has(whose)) skins.get(whose).with.push(image);
    gl.bindTexture(gl.TEXTURE_2D, skin.on); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !whose);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image); if (!whose) gl.generateMipmap(gl.TEXTURE_2D);
    [[gl.TEXTURE_MIN_FILTER, whose ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
  }

  /* A map of shifts (deform.js), new for every picture. */
  function mapOf({ gl, skins }, unit, map, whose, kind = ['RG16F', 'RG']) {
    gl.activeTexture(gl.TEXTURE0 + unit); let skin = skins.get(map); if (!skin) { skin = { on: gl.createTexture(), with: [] }; skins.set(map, skin); if (skins.has(whose)) skins.get(whose).with.push(map); gl.bindTexture(gl.TEXTURE_2D, skin.on); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); } else gl.bindTexture(gl.TEXTURE_2D, skin.on);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl[kind[0]], map.width, map.height, 0, gl[kind[1]], gl.FLOAT, map.data);
  }

  /* The card keeps a copy of each picture. It is given back when a character goes; if it is drawn again, it is copied again. */
  function forget(image) { const skin = bench && bench.skins.get(image); if (skin) { bench.gl.deleteTexture(skin.on); bench.skins.delete(image); skin.with.forEach(forget); } }

  /* What a bent face can do, by the names of the channels. */
  const bends = (f) => ['head.turn', 'head.tilt', 'head.nod', 'body.lean', 'body.rise', 'breath'].concat(f.bones.length ? ['wave', 'voice'] : [], f.eyes.length ? ['eyes.x', 'eyes.y', 'lids', 'wink', 'brows.lift', 'brows.tilt'] : [], f.mouth ? ['voice'] : [], f.strips && f.strips.turn ? ['head.around'].concat(plain(f.strips.turn.lids) ? ['lids.around'] : []) : []);
  const QUIET = ['closed', 'sil', 'smile', 'frown'];
  /* Which look a mood takes, where the character has no picture of the mood itself, and how much of it. */
  const LIKE = { relaxed: ['happy', .5], concerned: ['sad', .6] };

  /* bend(art, size): one face. pose(moment, dt) works out its numbers and gives a word for them, so that nothing is drawn twice;
     paint(ctx, pictures, W, base, alpha) draws it. pictures may still be growing: sheets of frames come last. */
  function bend(art, size, pictures) {
    const f = art.face, h = f.head, set = {}, shares = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255), T = f.takes;
    const long = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), headTurn = h.turn * PI / 180;
    const eyeIn = (e) => { const at = frameOf(e.from, e.to), up = max(.06, -inFrame(e.up, at)[1]), down = max(.06, inFrame(e.down, at)[1]), brow = e.brow ? inFrame(e.brow, at) : [0, -up - 1]; return { at, up, down, brow, iris: e.iris ? inFrame(e.iris, at) : [0, 0], reach: clamp(-brow[1] - up - .25, .08, 1.1), side: at[0] < h.x ? -1 : 1, lid: e.lid ? shares(e.lid).concat(1) : [0, 0, 0, 0], lash: shares(e.lash) }; };
    const eyes = f.eyes.map(eyeIn);

    /* The mouth of the picture, and how far it can go. A mouth from ear to ear has nowhere to go: it gets little wider or rounder. */
    const m = f.mouth, at = m && frameOf(m.from, m.to), rest = m && mouthIn(m, at), open = m && rest[5] + rest[6] > .06, chin = m && rest[7] - rest[4] - rest[6], most = m && max(min(.82, chin * .6), min(1.4, chin * .28)) * m.open;
    const edge = m ? clamp((h.w / 2 - abs(at[0] - h.x)) / long(m.from, m.to) * 1.5, 1.35, 2.4) : 2.3;          // its pull ends before the outline of the head
    const narrow = m ? clamp((.8 - long(m.from, m.to) / h.w) / .4, .12, 1) : 1, wider = (n) => max(1 / (1 + .45 * (edge - 1)), 1 + n * narrow);
    /* Pictures of the mouth, by the names of the mouths, each measured in the frame of the picture's own. */
    const shots = m ? Object.keys(T.mouth).map((name) => ({ name, take: T.mouth[name], own: mouthIn(T.mouth[name].mouth, at), on: 0 })) : [];
    /* Whole other faces: the looks, and the head turned. */
    const other = (take, side) => { const mm = take.mouth, own = m && (mm ? frameOf(mm.from, mm.to) : at); return { take, side, marks: marksOf(f, take, side), at: own, own: m && (mm ? mouthIn(Object.assign({ chin: null }, mm), own) : rest), shows: !!mm, eyes: (take.eyes.length === eyes.length ? take.eyes : f.eyes).map((e, i) => Object.assign(eyeIn(e), { side: eyes[i].side })) }; };
    const looks = Object.fromEntries(Object.keys(T.looks).map((k) => [k, other(T.looks[k], 0)])), turns = Object.fromEntries(Object.keys(T.turns).map((k) => [k, other(T.turns[k], k === 'left' ? -1 : 1)]));

    const lifts = .35 + .65 * narrow;
    const same = (q) => abs(q[0] - rest[0]) + abs(q[1] - rest[1]) + abs(q[3] - rest[3]) < .01;
    /* Which picture a sound uses: its own or the nearest there is, so that drawn mouths and painted ones do not take turns. */
    const homes = {}, home = (k) => { if (!own(homes, k)) { const shape = VISEMES[k], near = shape && [shape].concat(INSTEAD[shape] || [], 'open', 'wide').find((n) => !QUIET.includes(n) && shots.some((s) => s.name === n)); homes[k] = QUIET.includes(k) || k === 'PP' ? '' : near || shape; } return homes[k]; };
    /* What a mouth is spoken with: its strip ('strip'), else its pictures ('drawn'), else what the file says: 'still' keeps it shut, 'bent', which is
       also what a file means that says nothing, pulls the one picture open. */
    const plainly = shots.some((s) => !QUIET.includes(s.name)) ? 'drawn' : f.speaks === 'still' ? 'still' : 'bent';
    /* 'strip': the mouth plays pictures, as soon as its sheet is there and whole. */
    /* How far the eyes are above the mouth, in half mouths: between them a mood is parted into the eyes' picture and the mouth's. */
    const high = m && eyes.length ? max(.8, ...eyes.map((e) => -inFrame([e.at[0], e.at[1]], at)[1])) : 1.7;
    const strips = f.strips || {}, there = (name) => { const s = strips[name], i = s && pictures && pictures[s.sheet]; return !!i && floor(num(i.naturalWidth) / s.cell[0]) * floor(num(i.naturalHeight) / s.cell[1]) >= s.count; }, graph = m && strips.mouth && graphOf(strips.mouth), walker = graph && walkerOf(graph), lidWay = strips.lids && (() => { const g = graphOf(strips.lids); return g.way(g.key('up'), g.key('down')); })();
    /* Moods that are played, by their names. */
    const moods = Object.fromEntries(Object.keys(strips).filter((k) => TAKES.looks.includes(k)).map((k) => [k, moodOf(strips[k], k)])); let glad = null; const around = strips.turn && aroundOf(strips.turn);
    const speaks = () => (graph && there('mouth') ? 'strip' : plainly);
    const pieced = !!f.pieces && !!pictures && !!pictures[f.pieces], bones = f.bones.slice().sort((a, b) => (pieced ? !!a.piece - !!b.piece : 0)).map((b, n) => ({ piece: pieced && b.piece, from: b.from, at: [b.at[0], b.at[1], b.tip[0] - b.at[0], b.tip[1] - b.at[1]], wide: b.wide / long(b.at, b.tip), more: ((l, r, end) => [r, end(l), end(r)])(b.wide / long(b.at, b.tip), (b.wide2 || b.wide) / long(b.at, b.tip), (w) => (b.soft ? w + b.soft / long(b.at, b.tip) : w * 1.9 + .1)), reach: clamp(h.h / long(b.at, b.tip), .3, 1.5), way: WAYS[b.how], swing: b.spring && swingOf(b, f, size), pin: b.how === 'stays' ? 1 : 0, mind: { n }, now: [0, 0],
      up: abs(b.tip[0] - b.at[0]) > long(b.at, b.tip) * .25 ? (b.tip[0] > b.at[0] ? -1 : 1) : b.at[0] < h.x ? 1 : -1 }));
    const soft = f.soft && f.soft.length ? softsOf(f.soft, f, size) : null; 
    const stirs = stirsOf();
    let stays = 0, kept = null, whole = false, mouth = null, words = 0, veil = 0, fronts = 1, spoke = 0, time = 0, face = null, near = 0, on = 0, shut = null, known = false, clear = false, figure = null, bright = 1, hued = 1, seam = null, more = 1;
    /* From here to there in about `long` seconds; at once when no time goes by. */
    const toward = (from, to, dt, span) => (dt > 0 ? from + (to - from) * (1 - exp(-dt / span)) : to);

    /* Which other face is due, how far it is on the way there (near) and how much of its picture is seen (on). The way is as slow as the
       movement; the picture changes in a moment, in the middle of the way, and never stands half and half. One face goes before the next comes. */
    /* Which mood is played from a sheet now: its name and how much of it. */
    const played = (moment) => { const l = moment.look, name = !l ? '' : moods[l.name] ? l.name : LIKE[l.name] && moods[LIKE[l.name][0]] ? LIKE[l.name][0] : ''; return name && there(name) ? [name, (name === l.name ? 1 : LIKE[l.name][1]) * num(l.much, 1)] : null; };
    function playMood(moment, dt) {
      const now = played(moment); if (now) { stays = moment.talks ? 0 : PACE.looks.linger; if (!glad || (glad[0] !== now[0] && !(set.mood && set.mood[3] > .05))) glad = now; else if (glad[0] === now[0]) glad = now; } else stays = moment.talks ? 0 : max(0, stays - max(0, dt));
      if (!glad) { set.mood = null; veil = words; return; } const on1 = now && now[0] === glad[0] ? now[1] : !now && stays > 0 && dt > 0 ? glad[1] : 0; const before = set.mood ? set.mood[3] : 0; set.mood = moods[glad[0]].step(max(0, num(dt)), { much: on1, laugh: now ? moment.laugh : null, words: !!moment.talks, free: !(dt > 0) || !walker || walker.open < .3, lids: num(moment.ch && moment.ch.lids) }).concat(glad[0]); veil = moment.talks ? words : min(before, set.mood[3]) < .5 ? 0 : min(veil, words); if (!on1 && set.mood[3] < .01 && set.mood[7] < .01) glad = null;
    }
    function otherFace(moment, v, dt) {
      const go = clamp(abs(v('head.turn')) * 1.25 - .08), turn = go > .03 && !(moment.talks && speaks() === 'strip') ? turns[v('head.turn') < 0 ? 'left' : 'right'] : null, like = moment.look && !(played(moment)) && (looks[moment.look.name] ? [moment.look.name, 1] : LIKE[moment.look.name]), look = like && looks[like[0]];
      if (!glad) stays = moment.talks ? 0 : look ? PACE.looks.linger : max(0, stays - max(0, dt)); if (look) kept = [look, like[1] * moment.look.much]; const lasts = !look && !glad && stays > 0 && dt > 0 && !moment.talks && kept, want = turn || look || (lasts ? kept[0] : null), far = turn ? go : look ? like[1] * moment.look.much : lasts ? kept[1] : 0; if (!(dt > 0) || !face) { if (face !== want) near = on = 0; face = want; }
      const due = face === want ? far : 0; whole = !moment.talks && (due > .3 || on > .02); near = toward(near, due, dt, face && face.side ? .05 : PACE.looks.go);
      const seen = near > (on > .5 ? .42 : .56) ? 1 : 0; on = dt > 0 ? clamp(on + clamp(seen - on, -dt / (face && face.side ? .05 : PACE.looks.change), dt / (face && face.side ? .05 : PACE.looks.change))) : seen; if (face !== want && near < .03 && on === 0) { face = want; near = 0; }
    }

    /* Which picture of the mouth is seen. All of them are bent to the shape of the moment, so one fades into the next while the mouth
       moves, and each stays for a moment (timing.js). What lies on top fades in or out; what lies below it is there at once. */
    let leads = null, since = 9;
    function turnsOver(seen, total, dt, fits) {
      const best = seen.slice().sort((a, b) => b.n - a.n)[0], mine = seen.find((x) => x.s === leads);
      const Q = PACE.takes, was = leads; since += max(0, dt); if (total < (leads ? Q.until : Q.from)) { if (since > Q.stay || !(dt > 0)) leads = null; } else if (!mine || (best.n > mine.n + .12 && (since > Q.stay || fits(leads) < .9 || !(dt > 0)))) leads = best.s; if (leads !== was) { since = 0; if (leads && was && fits(was) < .9) leads.on = max(leads.on, was.on); }          // the one that no longer fits hands over at once, or there would be a gap
      const step = dt > 0 ? dt / Q.change : 1, first = shots.indexOf(leads), above = shots.some((s, i) => s.on >= 1 && i > first);
      if (leads) leads.on = above ? 1 : min(1, leads.on + step);
      shots.forEach((s) => { if (s !== leads && (!leads || leads.on >= 1)) s.on = max(0, s.on - (first > shots.indexOf(s) ? 1 : step)); });
      const lit = shots.filter((s) => s.on > 0 && s !== leads).sort((a, b) => b.on - a.on); lit.slice(leads ? 1 : 2).forEach((s) => { s.on = 0; });
    }

    /* The mouth of the moment: a mixture of sounds becomes one shape, and says how much of each picture of the mouth is seen. */
    function lipsNow(moment, v, dt) {
      const mute = speaks() === 'still', calm = QUIET.includes(moment.mouth) ? moment.mouth : moment.look && moment.look.name === 'happy' ? 'smile' : moment.mien || 'closed', to = mute ? { [moment.talks ? moment.mien || 'closed' : calm]: 1 } : moment.lips || { [own(LOOKS, moment.mouth) ? moment.mouth : 'closed']: 1 }, span = mute ? .12 : !moment.lips ? .038 : .004, all = {};
      new Set(Object.keys(to).concat(mouth ? Object.keys(mouth) : [])).forEach((k) => { const n = toward(mouth ? mouth[k] || 0 : 0, to[k] || 0, mouth ? dt : 0, span); if (n > .003 && own(LOOKS, k)) all[k] = n; }); mouth = all;
      const names = Object.keys(all), sum = names.reduce((n, k) => n + all[k], 0) || 1, look = LOOKS.closed.map((_, i) => names.reduce((n, k) => n + LOOKS[k][i] * all[k], 0) / sum), quiet = names.reduce((n, k) => n + (QUIET.includes(k) ? all[k] : 0), 0) / sum;
      const mien = !mute && moment.mien && moment.lips && LOOKS[moment.mien]; if (mien) look[2] += mien[2] * .55 * (1 - (all[moment.mien] || 0) / sum);
      const heavy = !mute && moment.jaw !== null && moment.jaw !== undefined && !!moment.lips, loud = .72 + .4 * v('voice'), jaw = (heavy ? moment.jaw : look[0] * (look[0] > .4 ? loud : 1)) * more, shut = heavy ? num(moment.shut) : 0;
      /* A mouth that is open on the picture stays so while it is quiet, and has to close now and then to speak. */
      spoke = quiet < .9 ? 1 : max(0, spoke - max(0, dt) * 2); const close = open && jaw < .3 ? (1 - jaw / .3) * .96 * spoke : 0;
      /* A mouth that is open already need not open that much more. A round one hangs less in the middle. */
      const dropOf = (n) => max(0, n * most - (rest[5] + rest[6]) * (.6 + .4 * clamp((rest[5] + rest[6] - .4) * 4)) * (1 - close)), flat = (n) => clamp(rest[4] * .9 * max(0, n), -.14, .14) * narrow, bent = (own1) => { const drop = dropOf(jaw); return [0, look[2] * lifts, 0, wider(look[1]), own1[4] - flat(look[7]), own1[5] * (1 - close) + drop * look[3], own1[6] * (1 - close) + drop * (1 - look[3]), own1[7] + drop * .9 - own1[6] * close * .7]; };
      let shape = bent(rest); const layers = [], share = (s) => names.reduce((n, k) => n + (k === s.name || (home(k) === s.name && !QUIET.includes(k)) ? all[k] : 0), 0) / sum;
      if (face && face.shows && !face.side && quiet > 0) { const late = near * smooth(clamp((near - .4) / .6)); shape = mixed(shape, face.own, near * quiet * (1 - words)).map((v, i) => (i === 5 || i === 6 ? shape[i] + (face.own[i] - shape[i]) * late * quiet * (1 - words) : v)); }          // the lips part only once the other picture shows them so
      const seen = shots.map((s) => ({ s, n: share(s) })).filter((x) => x.n > .02).sort((a, b) => b.n - a.n).slice(0, 2).sort((a, b) => shots.indexOf(a.s) - shots.indexOf(b.s)), total = seen.reduce((n, x) => n + x.n, 0);
      if (total) {
        /* A picture of a wide mouth is often a shout. A quick "ee" takes only as much of its opening as the sound needs; asked for by its
           own name (wide), or for an "ah", a mouth is as it was drawn. */
        const needs = (s) => { let n = 0, all1 = 0; names.forEach((k) => { if (k !== s.name && home(k) !== s.name) return; const tall = s.own[5] + s.own[6]; n += all[k] * (heavy ? clamp(jaw / max(.05, LOOKS[k][0]) * (k === 'aa' ? 1 : clamp(LOOKS[k][0] * most * 1.2 / max(.05, tall), .4, 1)), .05, 1) : k === s.name ? 1 : k === 'aa' ? min(1, loud / .96) : clamp(LOOKS[k][0] * most * 1.2 / max(.05, tall), .4, 1)); all1 += all[k]; }); return all1 ? n / all1 : 1; };
        const goal = LOOKS.closed.map(() => 0); seen.forEach((x) => { const f = needs(x.s); x.s.own.forEach((v, i) => { goal[i] += (i === 5 || i === 6 ? v * f : i === 3 && x.s.name === 'wide' ? v * f + max(v, 1.08) * (1 - f) : i === 7 ? rest[7] + (v - rest[7]) * f : v) * x.n / total; }); });
        /* What the sounds without a picture ask for, and what those with one show, by their shares. */
        const rests = names.filter((k) => !seen.some((x) => k === x.s.name || home(k) === x.s.name)), left = rests.reduce((n, k) => n + all[k], 0), without = left > .001 ? LOOKS.closed.map((_, i) => rests.reduce((n, k) => n + LOOKS[k][i] * all[k], 0) / left) : LOOKS.closed, drop = dropOf(without[0] * more);
        shape = mixed([0, without[2] * lifts, 0, wider(without[1]), rest[4], rest[5] * (1 - close) + drop * without[3], rest[6] * (1 - close) + drop * (1 - without[3]), rest[7] + drop * .9 - rest[6] * close * .7], goal, min(1, total));
        look[7] *= 1 - total;
      }
      /* A picture of the mouth shows only while the mouth is about as open as in it: teeth that are drawn shut are not pulled over a yawn. */
      const fits = (s) => 1 - smooth(clamp(((shape[5] + shape[6]) / max(.14, s.own[5] + s.own[6]) - PACE.takes.wide[0]) / (PACE.takes.wide[1] - PACE.takes.wide[0]))); seen.forEach((x) => { x.n *= fits(x.s); });
      turnsOver(seen, seen.reduce((n, x) => n + x.n, 0), dt, fits);
      shots.filter((s) => s.on > 0).forEach((s) => layers.push({ shot: s, on: smooth(s.on) * (1 - smooth(clamp((shut - .55) / .45))) * fits(s) }));          // shut lips are those of the picture itself
      /* p, b, m: the lips meet while the jaw stays where it is, and press. */
      if (shut) { shape = shape.map((n, i) => (i === 5 || i === 6 ? n * (1 - shut) : i === 7 ? n - (n - rest[7]) * .55 * shut : n + (rest[i] - n) * .75 * shut)); look[7] = look[7] * (1 - shut) - num(moment.press); }
      const deep = shape[5] + shape[6]; set.lips = shape; set.shots = layers;
      /* tight: a grin from ear to ear says "oo" with its middle alone. */
      set.drawn = max(0, ...layers.map((l) => l.on)); set.more = [max(shut, 1 - (layers.length && layers.every((l) => same(l.shot.own)) ? 0 : min(1, total))) * (face && face.shows ? 1 - near * (face.side ? 1 : quiet * (1 - words)) : 1), clamp(m.nose, .25, 1.4), look[7] * narrow, edge]; set.tight = 1 - .62 * max(0, look[7]) * (1 - narrow); set.paint = [min(.24, deep * .46) * look[4], min(.16, deep * .24) * look[5] * clamp(deep * 3), .2 + .5 * look[6] + .25 * (more - 1), more - 1];
    }

    return {
      /* A blow or a hand on its soft parts (deform.js), at a place of its picture. */
      touch: (what, o) => (soft ? soft[what](o) : null),
      get speaks() { return speaks(); },
      /* Something is still on its way, whatever the head does: a drawn turn, a spring, a soft part, a mouth or a mood that changes. */
      get moves() { return !!around && !around.rests || !!soft && soft.ripples || stirs.on; }, reset() { stirs.reset(); stays = 0; mouth = leads = null; if (walker) walker.reset(); Object.values(moods).forEach((x) => x.reset()); if (around) around.reset(); if (soft) soft.reset(); bones.forEach((q) => { if (q.swing) q.swing.reset(); }); glad = null; set.mood = null; shots.forEach((s) => { s.on = 0; }); spoke = 0; face = null; near = on = 0; },
      /* dots: how many of the screen's to one of the picture's units. A mouth of a few dots opens more, or nobody would see it. */
      pose(moment, dt, dots = 9, placed = null) {
        more = m ? 1 + 1.3 * clamp((26 - long(m.from, m.to) * dots) / 20) : 1;
        const c = moment.ch, v = (k) => num(c[k]); words = clamp(dt > 0 ? words + clamp((moment.talks ? 1 : 0) - words, -dt / PACE.talk.out, dt / PACE.talk.in) : moment.talks ? 1 : 0); playMood(moment, dt); otherFace(moment, v, dt); set.strip = null; /* Before the picture of a laugh the lips part, and after it they close: so it is no change from shut to open. */ if (m && speaks() === 'strip') { set.strip = walker.step(max(0, num(dt)), set.turned >= 0 ? { sound: 'closed', size: 0 } : moment.say || (whole && face && !face.side && face.shows && face.own[5] + face.own[6] > .12 ? { sound: 'wide', size: 1.2 } : null) || { sound: (moment.talks || !moment.still) && !(set.mood && !moment.talks) ? moment.mouth : 'closed', size: 1.2 }); set.lips = rest; set.shots = []; set.drawn = 0; set.more = [1, 1, 0, edge]; set.tight = 1; set.paint = [0, 0, 0, 0]; } else if (m) lipsNow(moment, v, dt);
        set.turned = around && there('turn') ? around.step(max(0, num(dt)), v('head.around'), moment.talks ? moment.mouth !== 'closed' || (moment.say && moment.say.score) ? 'now' : 'back' : '') : -1; if (set.turned >= 0) set.turned = around.lidded(set.turned, v('lids'));
        fronts = set.turned >= 0 ? 0 : toward(fronts, 1, dt, .15); const turn = fronts * v('head.turn') * (face && face.side ? 1 - near : 1), brows = set.mood ? 1 - .6 * min(1, set.mood[7] / 4) : face && !face.side ? 1 - .8 * near : 1;
        set.pose = [turn * h.w * .085, v('head.nod') * h.h * .06, v('head.tilt') * .1, moment.laugh ? num(moment.laugh.shake) * h.h * PACE.laugh.body : 0]; set.body = [v('body.lean') * h.w * .05, v('body.rise') * h.h * .025, v('breath') * h.h * .013, num(moment.shoulders) * h.w * .085 * PACE.body.side]; set.push = moment.push && !moment.still ? moment.push.map((n) => num(n) * h.h) : [0, 0];
        set.lids = v('lids'); set.wink = max(set.lids, v('wink')); set.look = [v('eyes.x'), v('eyes.y')]; set.brow = [v('brows.lift') * brows, v('brows.tilt') * brows];
        time += max(0, dt); bones.forEach((b) => {
          if (moment.still) { if (b.swing) { b.swing.reset(); b.now = [0, 0]; } if (b.way === WAYS.feels) b.now = b.way(v, time, b.up, b.mind, clamp(dt, 0, .05), b); return; }
          /* With a spring, what only swings is left to it; an ear still perks up, and trembles after that. */
          const own1 = b.swing && (b.way === WAYS.sways || b.way === WAYS.hangs) ? [0, 0] : b.way(v, time, b.up, b.mind, clamp(dt, 0, .05), b); if (!b.swing) { b.now = own1; return; } const s = b.swing.step(max(0, num(dt)), set.pose, set.body, set.push); b.now = [0, 1, 2].map((i) => num(own1[i]) + s[i]);
        }); if (soft) soft.load(pictures || {}); set.soft = soft ? soft.step(max(0, num(dt)), set.pose, set.body, v('breath'), !!moment.still || set.turned >= 0, set.push, Object.assign({}, moment.world, { placed, offset: art.at })) : [];
        /* What sways without a spring does so for ever, and may be a little quicker. */
        stirs.step(num(dt), bones.flatMap((b) => [0, 1, 2].map((i) => num(b.now[i]) * (b.swing ? 1 : .5))).concat(set.soft.flatMap((o) => o.flat().slice(0, 3).map((n) => n / h.h)), near, on, veil, shots.map((s) => s.on), m && !set.strip ? set.lips : [], walker ? walker.open * .03 : 0, set.mood ? [set.mood[3] * .03, set.mood[7] * .03] : [0, 0]));
        return JSON.stringify([bones.map((b) => b.now), set.soft.map((o) => o.flat().map((n) => n * dots / 40)), m ? [set.lips, set.more, set.tight, set.paint, set.shots.map((l) => [shots.indexOf(l.shot), l.on])] : [], set.pose, set.body, set.push, set.lids, set.wink, set.look, set.brow, near, on, words, veil, set.turned, set.strip || 0, set.mood ? [set.mood.slice(0, 8), strips[set.mood[8]].count] : 0, lidWay && there('lids') ? 1 : 0].flat(4).map((n) => round(n * 400))) + (face ? face.take.image : '');
      },
      paint(ctx, pictures, W, base, alpha) {
        const b = bender(), image = pictures[art.image]; if (!b) return;
        const { gl, canvas, place } = b, det = base[0] * base[3] - base[1] * base[2], i = [base[3] / det, -base[1] / det, -base[2] / det, base[0] / det], back = (x, y) => [i[0] * (x - base[4]) + i[2] * (y - base[5]), i[1] * (x - base[4]) + i[3] * (y - base[5])];
        const o = back(0, 0), x = back(W, 0), y = back(0, W), dot = long(o, x) / W, put = (kind, name, ...value) => gl['uniform' + kind](place(name), ...value), all = (name, list, room) => gl.uniform4fv(place(name), new Float32Array(room * 4).map((_, k) => { const v = list[floor(k / 4)]; return v ? v[k % 4] || 0 : 0; }));
        if (canvas.width < W) canvas.width = canvas.height = W;
        gl.viewport(0, canvas.height - W, W, W); gl.disable(gl.BLEND); skinOf(b, 0, image);
        if (!known) { known = true; clear = isCutOut(image); figure = clear ? null : figureOf(image, size, h); if (m) [bright, hued] = lightOn(image, size, h); if (m) seam = seamOf(image, size, at, rest); }
        const lidded = !!lidWay && there('lids'); if (eyes.length && !lidded && (set.lids > .004 || set.wink > .004)) {
          if (!shut) { const t = T.eyes.shut; shut = shutEyes(eyes, image, size, t && { image: pictures[t.image], at: t.at, lines: eyes.map((e, n) => { const s = t.eyes[n]; if (!s) return null; const q = [s.from, s.to, s.up, s.down].map((p) => inFrame(p, e.at)[1]); return [(q[2] + q[3] - q[0] - q[1]) / 2, (q[0] + q[1]) / 2, (q[1] - q[0]) / 2]; }) }, m); }
          skinOf(b, 4, shut.sheet, image);
        }
        /* The layers, bottom first, in groups (see paint.js): the picture with what lies on it. Without a take there is one layer in one group. */
        /* A picture of the mouth gives the lips and what is between them, no more: the jaw always comes from the picture below, so there is one jaw. */
        /* Where a take has just the corners of the picture (they were tapped, not found), the picture's own ends of the line stay: two that lie
           a little apart would fade through skin. */
        const fine = (img, wide) => max(0, Math.log2(dot * img.naturalWidth / wide)), layers = [], shown = m ? set.shots : [], groups = [null], full = [0, 0, ...size];
        groups.forEach((_, g) => {
          const add = (role, unit, take, on, at1, own1, goes) => { if (take) skinOf(b, unit, pictures[take.image]); layers.push({ kind: [role, unit, g, goes], box: take ? take.at : full, how: [on, take ? fine(pictures[take.image], take.at[2]) : fine(image, size[0]), role > 1 ? .04 : .02, role === 1 && face.side && clear ? 1 : role > 1 && same(own1) ? 1 : 0], at: at1, own: own1 }); };
          const seen = face ? smooth(on) : 0, lent = face && !face.side ? smooth(words) : 0; if (seen < 1 || lent > 0) add(0, 0, null, 1, at, rest, 0);
          if (seen > 0) { add(0, 0, null, seen, face.at, face.own, 1); add(1, 1, face.take, seen, face.at, face.own, 1); }
          shown.forEach((s, i) => add(2, 2 + i, s.shot.take, s.on, at, s.shot.own, 0));
        });
        if (pieced) { const s = pictures[f.pieces], W1 = s.naturalWidth, H1 = s.naturalHeight; skinOf(b, 9, s); all('pieceAt', bones.map((b) => b.piece), BONES); all('pieceFrom', bones.map((b) => b.piece && [b.from[0] / W1, b.from[1] / H1, b.from[2] / W1, b.from[3] / H1]), BONES); layers.push({ kind: [6, 0, 0, 0], box: full, how: [1, max(0, Math.log2(dot * max(0, ...bones.map((b) => (b.piece ? b.from[2] / b.piece[2] : 0))))), 0, 0], at, own: rest }); }
        put('1f', 'drawn', m ? set.drawn : 0); /* What is played from sheets lies on top: the mouth, two neighbours mixed; the lids, one frame for each eye. The mouth of a mood or of a
           turned head goes before it, unless it speaks. Frame 0 is the picture itself, so nothing is laid there. */
        const cells = [[], [], [], [], [], []], mixes = [[], [], []], cell = (s, n) => { const i = pictures[s.sheet], row = floor(i.naturalWidth / s.cell[0]); return [n % row * s.cell[0] / i.naturalWidth, floor(n / row) * s.cell[1] / i.naturalHeight, s.cell[0] / i.naturalWidth, s.cell[1] / i.naturalHeight]; }, play = (role, s, one, two, a1, b1) => { skinOf(b, 3 + role, pictures[s.sheet]); cells[(role - 3) * 2] = cell(s, one); cells[(role - 3) * 2 + 1] = cell(s, two); mixes[role - 3] = [a1, b1]; layers.push({ kind: [role, 0, 0, 0], box: s.at, how: [1, max(0, Math.log2(dot * s.cell[0] / s.at[2])), 0, 0], at, own: rest }); };
        const cuts = (n) => (n ? set.mood && moods[set.mood[8]].cuts : graph && graph.pace > 2), firm = (u, n) => (cuts(n) ? (u < .5 ? 0 : 1) : smooth(clamp((u - PACE.strip.mix[n]) / (1 - 2 * PACE.strip.mix[n])))), gone = set.mood ? clamp(set.mood[3]) : 0, other1 = max(gone * (1 - smooth(veil)), face ? smooth(on) * (face.side ? 1 : 1 - smooth(words)) : 0);
        if (set.mood && set.mood[3] + set.mood[7] > .002) { const [one, two, u, , e1, e2, eu] = set.mood, s = strips[set.mood[8]], none = s.keys.rest, of = (f, much) => (f === none ? 0 : much); play(5, s, one, two, of(one, 1 - firm(u, 1)), of(two, firm(u, 1))); put('4f', 'eyes1', ...cell(s, e1)); put('4f', 'eyes2', ...cell(s, e2)); put('2f', 'border', high * .45, high * .7); put('2f', 'eyesMix', of(e1, 1 - firm(eu, 1)), of(e2, firm(eu, 1))); }
        if (set.strip) { const [one, two, u0] = set.strip, u = firm(u0, 0), shut1 = graph.key('shut'), a1 = one === shut1 ? 0 : (1 - u) * (1 - other1), b1 = two === shut1 ? 0 : u * (1 - other1); if (a1 + b1 > .002) play(3, strips.mouth, one, two, a1, b1); }
        if (lidded) { const n = lidWay.length - 1, [w0, w1] = PACE.looks.wake, awake = set.mood ? 1 - clamp((moods[set.mood[8]].narrow - w0) / (w1 - w0)) : 1, of = (v) => (face && on > .5 ? (v > .6 ? n : 0) : round(clamp(v) * awake * n)), l1 = of(set.lids), r1 = of(eyes.length > 1 ? set.wink : set.lids); if (l1 || r1) play(4, strips.lids, lidWay[l1], lidWay[r1], l1 ? 1 : 0, r1 ? 1 : 0); const [p0, p1] = [eyes[0], eyes[eyes.length - 1]].map((e) => e.at[0]); put('1f', 'between', p0 === p1 ? 1e9 : (p0 + p1) / 2); }
        if (set.turned >= 0) { const s = strips.turn; skinOf(b, 10, pictures[s.sheet]); put('4f', 'turnCell', ...cell(s, set.turned)); layers.length = 0; layers.push({ kind: [7, 0, 0, 0], box: s.at, how: [1, max(0, Math.log2(dot * s.cell[0] / s.at[2])), 0, 0], at, own: rest }); }
        all('cells', cells, 6); all('mixes', mixes, 3);
        put('1f', 'words', face && !face.side ? smooth(words) : gone > 0 ? smooth(veil) : 0); if (figure) skinOf(b, 5, figure, image); put('1f', 'still', figure ? 1 : 0);
        put('1i', 'layers', layers.length); gl.uniform4iv(place('kind'), new Int32Array(layers.flatMap((l) => l.kind))); put('4f', 'part', 1, 0, 0, 0);
        ['box', 'how'].forEach((name) => all(name, layers.map((l) => l[name]), LAYERS));
        if (face && face.side && !face.lined) { face.lined = true; face.marks = face.marks.concat(outlinesOf(h, size, image, pictures[face.take.image], face.take.at)); }
        const pull = face && near > .001 ? pulls(face.marks, near, h.w * .36, smooth(words)) : null; put('1i', 'marks', pull ? face.marks.length : 0); if (pull) { put('1f', 'reach', h.w * .36); all('mark', pull.at, MARKS); all('markGo', pull.go, MARKS); }
        gl.uniformMatrix3fv(place('view'), false, [x[0] - o[0], x[1] - o[1], 0, y[0] - o[0], y[1] - o[1], 0, o[0], o[1], 1]);
        put('2f', 'size', size[0], size[1]); put('1f', 'dot1', dot); put('1f', 'alpha', alpha);
        put('4f', 'head', h.x, h.y, h.w / 2, h.h / 2); put('2f', 'level', cos(headTurn), sin(headTurn)); put('2f', 'neck', f.neck[0], f.neck[1]); put('4f', 'pose', ...set.pose); put('4f', 'body', ...set.body); put('2f', 'push', ...set.push);
        put('1i', 'bones', bones.length); put('1i', 'cut', pieced ? bones.filter((b) => !b.piece).length : bones.length); all('bone', bones.map((b) => b.at), BONES); all('boneNow', bones.map((b) => [b.now[0], b.now[1], b.pin, b.wide]), BONES); all('boneMore', bones.map((b) => [b.now[2] || 0].concat(b.more)), BONES);
        const both = [0, 1, 2, 3].map((n) => eyes[n]).concat(face ? face.eyes : []); put('1i', 'eyes', eyes.length); all('eyeAt', both.map((e) => e && e.at), EYES * 2); all('eyeLid', both.map((e) => e && [e.up, e.down, e.reach, lidded ? 0 : e.side > 0 && eyes.length > 1 ? set.wink : set.lids]), EYES * 2);
        all('eyeLook', both.map((e) => e && [e.iris[0], e.iris[1], set.look[0] * .24, set.look[1] * min(.16, (e.up + e.down) * .2)]), EYES * 2); all('brow', both.map((e) => e && [e.brow[0], e.brow[1], set.brow[0] * .17, set.brow[1] * .13 * e.side]), EYES * 2); if (shut) { all('shutLine', shut.lines, EYES); all('shutSpan', shut.lines.map((l) => l.slice(4)), EYES); }
        put('1i', 'softs', soft && soft.load(pictures) ? 1 : 0); if (soft && soft.ready) { const map = soft.draw(); mapOf(b, 11, map, image); if (map.deep) mapOf(b, 12, map.deep, image, ['R16F', 'RED']); } put('1f', 'relief', soft && soft.map.deep ? RELIEF : 0);
        put('1i', 'lips', m && !set.strip ? 1 : 0);
        if (m) {
          const owns = layers.map((l) => l.own); all('mouthAt', layers.map((l) => l.at), LAYERS); all('ownPlace', owns.map((q) => q.slice(0, 4)), LAYERS); all('ownEdge', owns.map((q) => q.slice(4)), LAYERS);
          put('4f', 'toPlace', ...set.lips.slice(0, 4)); put('4f', 'toEdge', ...set.lips.slice(4)); put('4f', 'mouthMore', ...set.more); put('4f', 'paint', ...set.paint); gl.uniform1fv(place('seam'), seam.slice(0, SEAMS)); put('2f', 'ends', seam[SEAMS] * set.tight, seam[SEAMS + 1] * set.tight);
          const tint = (c) => { const v = shares(c), l = lightOf(v, 0); return v.map((x) => l + (x - l) * hued); }; put('3f', 'inside', ...tint(m.inside)); put('3f', 'tongue', ...tint(m.tongue)); put('4f', 'teeth', ...tint(m.teeth || m.inside).map((v) => v * bright), m.teeth ? 1 : 0);
        }
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1; ctx.drawImage(canvas, 0, 0, W, W, 0, 0, W, W); ctx.restore();
      }
    };
  }

  /* ---- The puppet: a rig and a moment, drawn ---- */

  const ONE = [1, 0, 0, 1, 0, 0];
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const canvasOf = (w, h) => { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };

  function puppet(rig, pictures, whole) {
    const parts = rig.parts, by = new Map(parts.map((p) => [p.id, p])), used = new Set();
    parts.forEach((p) => { Object.keys(p.moves).forEach((c) => used.add(c)); if (plain(p.swap) && p.swap.by) used.add(p.swap.by); });
    const depth = (p) => { let n = 0; for (let q = p; q.parent !== undefined; q = by.get(q.parent)) n++; return n; };
    const order = parts.slice().sort((a, b) => depth(a) - depth(b)), world = new Map(), springs = new Map(), stirs = stirsOf(), paths = new Map(), sprites = new Map();
    /* Faces that are bent, by their drawing. */
    const faces = new Map(); parts.forEach((p) => Object.values(p.arts).forEach((a) => { if (a.face) { faces.set(a, bend(a, a.at.slice(2), pictures)); bends(a.face).forEach((c) => used.add(c)); } }));
    const lips = parts.find((p) => plain(p.swap) && p.swap.by === 'mouth' && Object.keys(p.arts).length > 1), speaks = () => !!lips || [...faces.keys()].some((a) => a.face.mouth && faces.get(a).speaks !== 'still');          // asked anew: a sheet of frames may come later
    const colour = (c) => (typeof c === 'string' ? (own(rig.palette, c) ? rig.palette[c] : c) : 'transparent');
    const path = (s) => { let p = paths.get(s.path); if (!p) { p = new global.Path2D(s.path); paths.set(s.path, p); } return p; };
    const size = rig.size, face = whole ? { x: rig.size[0] / 2, y: rig.size[1] / 2, w: max(rig.size[0], rig.size[1]) } : rig.focus; let cells = null;

    /* Which drawing of a part is due: a clip's word, the mouth, or a channel past its marks. */
    function drawing(p, m) {
      const forced = [p.id].concat(p.tags).map((k) => m.art[k]).find((v) => v !== undefined);
      if (forced !== undefined && own(p.arts, forced)) return forced;
      const s = p.swap; let name = 'rest';
      if (plain(s) && s.by === 'mouth') name = own(p.arts, m.mouth) ? m.mouth : (INSTEAD[m.mouth] || []).concat('rest').find((k) => own(p.arts, k));
      else if (plain(s) && Array.isArray(s.at)) { const v = m.ch[s.by] || 0; s.at.forEach((x) => { if (Array.isArray(x) && v >= num(x[0]) && own(p.arts, x[1])) name = x[1]; }); }
      return own(p.arts, name) ? name : Object.keys(p.arts)[0];
    }

    function place(m, dt) {
      const late = [];
      order.forEach((p) => {
        let x = 0, y = 0, rot = 0, sx = 1, sy = 1, skew = 0, op = p.opacity;
        Object.keys(p.moves).forEach((c) => { const v = m.ch[c] || 0; if (!v) return; const w = p.moves[c]; x += (w.x || 0) * v; y += (w.y || 0) * v; rot += (w.rotate || 0) * v; sx += (w.scaleX || 0) * v; sy += (w.scaleY || 0) * v; skew += (w.skewX || 0) * v; op += (w.opacity || 0) * v; });
        const up = p.parent !== undefined ? world.get(p.parent).m : ONE;
        if (p.lag) {                                                                           // hair, ears, a tail: they arrive later and settle last
          const px = up[0] * p.pivot[0] + up[2] * p.pivot[1] + up[4], py = up[1] * p.pivot[0] + up[3] * p.pivot[1] + up[5], pr = Math.atan2(up[1], up[0]) * 180 / PI;
          let s = springs.get(p.id); if (!s) { s = { x: px, y: py, r: pr, vx: 0, vy: 0, vr: 0 }; springs.set(p.id, s); }
          const k = p.lag.hz * 2 * PI, d = 2 * p.lag.damp * k;
          for (let left = min(dt, .1); left > 1e-5; left -= 1 / 120) { const h = min(left, 1 / 120); s.vx += (k * k * (px - s.x) - d * s.vx) * h; s.x += s.vx * h; s.vy += (k * k * (py - s.y) - d * s.vy) * h; s.y += s.vy * h; s.vr += (k * k * (pr - s.r) - d * s.vr) * h; s.r += s.vr * h; }
          if (!(s.x - s.x === 0 && s.r - s.r === 0 && s.y - s.y === 0)) springs.delete(p.id);
          else if (rig.pixel) { x += clamp(s.x - px, -1.4, 1.4) * p.lag.shift; y += clamp(s.y - py, -1.4, 1.4) * p.lag.shift; }
          else { const far = clamp((s.r - pr) * p.lag.turn + ((s.x - px) * -100 / size[0]) * p.lag.shift, -p.lag.most, p.lag.most); rot += far; late.push(far * PI / 180); }
        }
        let l;
        if (rig.pixel) l = [1, 0, 0, 1, round(x), round(y)];                                    // whole cells, never turned or stretched
        else {
          const a = rot * PI / 180, co = cos(a), si = sin(a), k = Math.tan(skew * PI / 180), [cx, cy] = p.pivot;
          const q = [co * sx, si * sx, (co * k - si) * sy, (si * k + co) * sy];
          l = [q[0], q[1], q[2], q[3], cx + x - q[0] * cx - q[2] * cy, cy + y - q[1] * cx - q[3] * cy];
        }
        world.set(p.id, { m: mul(up, l), op: clamp(op) });
      });
      stirs.step(num(dt), late);
    }

    function paint(ctx, p, name, m, W) {
      const a = p.arts[name]; if (!a) return;
      if (a.face) { faces.get(a).paint(ctx, pictures, W, mul(m, [1, 0, 0, 1, a.at[0], a.at[1]]), ctx.globalAlpha); return; }
      if (a.draw) a.draw.forEach((s) => {
        const q = path(s); if (s.opacity !== undefined) { ctx.save(); ctx.globalAlpha *= clamp(num(s.opacity, 1)); }
        if (s.fill) { ctx.fillStyle = colour(s.fill); ctx.fill(q, s.rule === 'evenodd' ? 'evenodd' : 'nonzero'); }
        if (s.stroke) { ctx.strokeStyle = colour(s.stroke); ctx.lineWidth = num(s.width, 1); ctx.lineCap = s.cap === 'butt' ? 'butt' : 'round'; ctx.lineJoin = 'round'; ctx.stroke(q); }
        if (s.opacity !== undefined) ctx.restore();
      });
      else if (a.rows) ctx.drawImage(sprite(a), a.at[0], a.at[1]);
      else if (a.image) { const i = pictures[a.image]; if (a.crop) ctx.drawImage(i, a.crop[0], a.crop[1], a.crop[2], a.crop[3], a.at[0], a.at[1], a.at[2], a.at[3]); else ctx.drawImage(i, a.at[0], a.at[1], a.at[2], a.at[3]); }
    }
    /* Pixel rows become one small picture, once. */
    function sprite(a) {
      let c = sprites.get(a); if (c) return c;
      c = canvasOf(max(1, ...a.rows.map((q) => q.length)), max(1, a.rows.length)); const g = c.getContext('2d');
      a.rows.forEach((q, y) => { for (let x = 0; x < q.length; x++) if (q[x] !== '.' && q[x] !== ' ' && own(rig.palette, q[x])) { g.fillStyle = rig.palette[q[x]]; g.fillRect(x, y, 1, 1); } });
      sprites.set(a, c); return c;
    }

    /* hit(o) and press(o): a blow or a hand at o.at, a place of the package, on the soft parts of the pictures that bend. */
    function touched(what, o) {
      const got = []; parts.forEach((p) => Object.values(p.arts).forEach((a) => { const f = a.face && faces.get(a); if (!f || !drawn.has(a)) return; const m = world.get(p.id).m, det = m[0] * m[3] - m[1] * m[2] || 1, back = (x, y) => [(m[3] * x - m[2] * y) / det, (m[0] * y - m[1] * x) / det], [x, y] = back(num(o.at[0]) - m[4], num(o.at[1]) - m[5]), t = Array.isArray(o.to) ? o.to : null, r = f.touch(what, Object.assign({}, o, { at: [x - a.at[0], y - a.at[1]] }, t ? { to: back(num(t[0]), num(t[1])).concat(num(t[2])) } : {})); if (r) got.push([r, back]); })); return got;
    }
    const hit = (o) => touched('hit', o).flatMap((x) => x[0]), press = (o) => { const got = touched('press', o); return { on: got.flatMap((x) => x[0].on), to(v) { got.forEach(([h, back]) => h.to(back(num(v[0]), num(v[1])).concat(num(v[2])))); }, free() { got.forEach(([h]) => h.free()); } }; };
    const drawn = new Set();

    let last = '';
    /* draw(ctx, W, moment, dt): true when the picture changed. */
    function draw(ctx, W, m, dt, force) {
      place(m, dt);
      const list = parts.map((p) => { const tag = [p.id].concat(p.tags), hid = tag.some((k) => m.hide[k] || (m.bare && (k === 'background' || k === 'ground'))); return { p, hid, name: drawing(p, m), z: tag.map((k) => m.order[k]).find((v) => v !== undefined), mask: tag.map((k) => m.mask[k]).find((v) => v !== undefined) }; }).filter((x) => !x.hid && world.get(x.p.id).op > .004 && x.name !== undefined);
      list.sort((a, b) => (a.z !== undefined ? a.z : a.p.z) - (b.z !== undefined ? b.z : b.p.z));
      drawn.clear(); list.forEach((x) => drawn.add(x.p.arts[x.name]));
      const sign = W + '|' + list.map((x) => { const w = world.get(x.p.id); const bent = faces.get(x.p.arts[x.name]); return x.name + (bent ? bent.pose(m, dt, W / face.w, w.m) : '') + w.op.toFixed(2) + w.m.map((n) => n.toFixed(rig.pixel ? 0 : 3)).join(); }).join('|');
      if (sign === last && !force) return false; last = sign;
      let g = ctx, base;
      if (rig.pixel) {
        const scale = max(1, floor(W / face.w)), n = Math.ceil(W / scale);
        if (!cells || cells.width !== n) cells = canvasOf(n, n);
        g = cells.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); base = [1, 0, 0, 1, -round(face.x - n / 2), -round(face.y - n / 2)];
      } else { const s = W / face.w; base = [s, 0, 0, s, W / 2 - face.x * s, W / 2 - face.y * s]; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, W); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
      if (rig.backdrop && !m.bare && (g.fillStyle = colour(rig.backdrop))) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillRect(0, 0, W, W); }
      list.forEach((x) => {
        const w = world.get(x.p.id), over = by.get(x.mask !== undefined ? (by.has(x.mask) ? x.mask : (parts.find((q) => q.tags.indexOf(x.mask) >= 0) || {}).id) : x.p.mask);
        g.save(); g.globalAlpha = w.op;
        try {
          if (over && over !== x.p) { const a = over.arts[drawing(over, m)]; if (a && a.draw && a.draw[0]) { g.setTransform(...mul(base, world.get(over.id).m)); g.clip(path(a.draw[0])); } }
          const to = mul(base, w.m); g.setTransform(...to); paint(g, x.p, x.name, to, W);
        } finally { g.restore(); }
      });
      if (rig.pixel) { const scale = max(1, floor(W / face.w)); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, W); ctx.imageSmoothingEnabled = false; ctx.drawImage(cells, 0, 0, cells.width * scale, cells.width * scale); }
      return true;
    }
    return { draw, hit, press, /* What is seen still moves, though nothing drives it any more. */ get moves() { return stirs.on || [...faces].some(([a, f]) => drawn.has(a) && f.moves); }, soft: faces.size > 0, get lips() { return speaks(); }, mouthWidth: lips ? num(lips.width, 0) : 0, has: (c) => used.has(c), channels: () => [...used], reset(all) { last = ''; springs.clear(); stirs.reset(); faces.forEach((f) => f.reset()); if (all) { sprites.clear(); cells = null; } } };
  }

  /* ---- The sound: whatever the app has, turned into a loudness ---- */

  /* One audio context for all, asleep while nobody listens. A phone stops it for a call or a locked screen: it is asked to go on
     about once a second, and at every press, because some browsers only allow it then. */
  let shared = null, users = 0, asked = -9;
  const rouse = () => { if (!shared || !users || shared.state === 'running' || shared.state === 'closed') return; const at = global.performance.now(); if (at - asked < 900) return; asked = at; try { Promise.resolve(shared.resume()).catch(() => {}); } catch (e) { /* later */ } };
  const press = () => { asked = -9e9; rouse(); };
  function audioContext() {
    if (!shared || shared.state === 'closed') {
      const A = global.AudioContext || global.webkitAudioContext; if (!A) throw new Error('no Web Audio here'); if (!shared) ['pointerdown', 'keydown', 'visibilitychange'].forEach((k) => doc.addEventListener(k, press, { capture: true, passive: true })); shared = new A();
    }
    return shared;
  }
  const rest = () => { if (shared && !users && shared.state === 'running') Promise.resolve(shared.suspend()).catch(() => {}); };
  const held = (ctx) => ctx.state !== 'running' && ctx.state !== 'closed';
  const resume = (ctx) => { if (held(ctx)) Promise.resolve(ctx.resume()).catch(() => {}); };
  function meter(ctx) {
    const a = ctx.createAnalyser(); a.fftSize = 1024; a.smoothingTimeConstant = 0; const data = new Float32Array(a.fftSize);
    return { in: a, read() { a.getFloatTimeDomainData(data); let s = 0; for (let i = 0; i < data.length; i++) s += data[i] * data[i]; return min(1, Math.sqrt(s / data.length) * 3.2); } };
  }
  /* listen(source): { read() → 0 to 1, or null when it cannot hear it; node() → the sound itself, where there is one; time() in ms; end() }.
     It only listens in: the app's own sound is never re-routed, so it cannot go quiet because of us. */
  /* stir: called when a source that was surely silent may sound again. Without silent() nobody can know, and it has to be asked. */
  function listen(src, stir = () => {}) {
    if (!src) return null;
    if (typeof src === 'function') return { read: () => clamp(num(+src())), end() {} };
    if (typeof src.connect === 'function' && src.context) { const m = meter(src.context), ctx = src.context; src.connect(m.in); if (ctx.addEventListener) ctx.addEventListener('statechange', stir); return { silent: () => ctx.state !== 'running', read: () => (src.context.state === 'running' ? m.read() : 0), node: () => m.in, blocked: () => held(src.context), wake: () => resume(src.context), end() { if (ctx.removeEventListener) ctx.removeEventListener('statechange', stir); try { src.disconnect(m.in); } catch (e) { /* gone already */ } } }; }
    const stream = typeof src.getAudioTracks === 'function';
    if (!stream && typeof src.play !== 'function') return null;
    let m = null, from = null, own = null, track = null, dead = false, tries = 0, begun = 0, known = false;
    const drop = () => { if (m) { users--; rest(); } try { if (from) from.disconnect(); } catch (e) { /* gone already */ } if (own) own.getTracks().forEach((q) => q.stop()); m = from = own = track = null; tries = 0; known = false; begun = 0; };
    /* A call that plays in an element is its stream. mozCaptureStream is left alone: it can take the sound off the speaker. */
    const live = () => (stream ? src : src.srcObject && typeof src.srcObject.getAudioTracks === 'function' ? src.srcObject : null);
    const hook = () => {
      if (m || dead || tries > 4) return; let s = live(), mine = null;
      if (!s && !src.captureStream) { tries = 9; return; }
      try {
        if (!s) { tries++; s = mine = src.captureStream(); }
        const one = s.getAudioTracks().find((q) => q.readyState !== 'ended'); if (!one) return;
        const ctx = audioContext(); from = ctx.createMediaStreamSource(s); const n = meter(ctx); from.connect(n.in); m = n; own = mine; track = one; users++; asked = -9e9; rouse();
      } catch (e) { tries++; m = null; }
    };
    const again = () => { if (!dead) drop(); }, idle = () => setTimeout(() => { if (!sounds()) again(); }, 1000);
    if (!stream && src.addEventListener) { src.addEventListener('emptied', again); src.addEventListener('pause', idle); ['playing', 'volumechange'].forEach((type) => src.addEventListener(type, stir)); }        // another sound in the same element; and silence lets go of the audio hardware, also in a hidden tab
    const sounds = () => !src.paused && !src.ended && !src.muted && src.readyState > 2;
    /* No way in (Safari, Firefox, or a sound from another site): while it plays, a made-up murmur moves the mouth. */
    const murmur = () => { const s = num(src.currentTime); return clamp(.5 + .42 * sin(s * 17.3) + .3 * sin(s * 7.1 + 1) - (sin(s * 1.9) > .82 ? 1 : 0)); };
    return {
      silent: () => !stream && !sounds(),
      read() {
        if (!stream && !sounds()) return 0;
        if (track && track.readyState === 'ended') drop();                                         // played to its end and started again
        hook(); if (m) rouse(); const on = m && shared.state === 'running';
        if (live()) return on ? m.read() : 0;
        if (!on) return murmur();
        const v = m.read(); if (v > .002) known = true; if (known) return v;
        if (!begun) begun = num(src.currentTime) + .001; return num(src.currentTime) - begun > 1.5 ? murmur() : v;                       // never a sound in it: the browser keeps it to itself
      },
      node: () => (m ? m.in : null),
      /* In a tap: a context made now may run at once. An element is heard by itself, so it never counts as blocked. */
      wake: () => { if (!dead && (live() || src.captureStream)) resume(audioContext()); },
      /* The element's own time is the clock of a plan. A stream, or an element still at the end of the last sound, counts from now. */
      time: stream ? null : () => { let from0 = src.ended || src.srcObject || src.duration === Infinity ? num(src.currentTime) : 0; return () => { const at = num(src.currentTime); if (at < from0) from0 = 0; return (at - from0) * 1000; }; },
      end() { if (dead) return; dead = true; if (!stream && src.removeEventListener) { src.removeEventListener('emptied', again); src.removeEventListener('pause', idle); ['playing', 'volumechange'].forEach((type) => src.removeEventListener(type, stir)); } drop(); }
    };
  }

  /* ---- The browser's own voice ---- */

  /* aloud(text, options): the device reads the text out. It tells nobody what it sounds like, only (with most voices) which word it
     has reached; so the mouth follows a plan of the words, and each word it reaches sets the plan right.
     { words, clock() in ms, started, done, stop() }. `started` says no when there is no voice to be had. */
  function aloud(text, o = {}) {
    const speech = global.speechSynthesis, pace = 2.75 * clamp(num(o.rate, 1), .3, 3), p = pacer({ pace, behind: Infinity }), words = p.add(text, 0).concat(p.end(0)); let from = 0; words.forEach((w) => { const i = text.indexOf(w.text, from); w.char = i < 0 ? from : i; from = w.char + w.text.length; });
    let at = 0, since = 0, speed = 1, begun = false, over = false, limit = Infinity, onBegin, onOver; const started = new Promise((ok) => { onBegin = ok; }), done = new Promise((ok) => { onOver = ok; }), now = () => global.performance.now();
    const end = (why) => { if (over) return; over = true; onBegin(begun); onOver(why); };
    /* Without a word from the voice for a while the plan goes on, but not far ahead of what is known. */
    const clock = () => (begun ? min(at + (now() - since) * speed, limit) : -1);
    if (!speech || !global.SpeechSynthesisUtterance) { end('none'); return { words, clock, started, done, stop() {} }; }
    const u = new global.SpeechSynthesisUtterance(text); ['voice', 'rate', 'pitch', 'volume', 'lang'].forEach((k) => { if (o[k] !== undefined && o[k] !== null) u[k] = o[k]; }); if (!u.lang && doc.documentElement.lang) u.lang = doc.documentElement.lang;
    u.onstart = () => { begun = true; since = now(); onBegin(true); };
    u.onboundary = (e) => {
      if (e.name && e.name !== 'word') return; const n = words.findIndex((w, i) => e.charIndex >= w.char && (i + 1 === words.length || e.charIndex < words[i + 1].char)); if (n < 0) return; if (!begun) u.onstart();
      const t = now(), was = at, to = words[n].start; if (to > was && t - since > 60) speed = clamp(speed * .6 + (to - was) / (t - since) * .4, .5, 2); at = to; since = t; limit = words[min(n + 2, words.length - 1)].end;
    };
    u.onend = () => end('end'); u.onerror = (e) => end(e.error === 'canceled' || e.error === 'interrupted' ? 'stopped' : e.error || 'failed');
    speech.cancel(); speech.speak(u);
    return { words, clock, started, done, stop() { if (over) return; end('stopped'); speech.cancel(); }, keep: u };            // some browsers drop an utterance nobody holds, and its events with it
  }

  /* ---- One clock for every character on the page ---- */

  const cast = new Set(); let frame = 0, before = 0, later = 0, beating = false;
  /* Each says in how many ms it wants to be asked again; Infinity is a character at rest, which wakes the page itself. When none is
     in a hurry a timer comes straight here: asking for a frame only to find out that it is not yet time costs as much as a drawing. */
  const wish = (n) => (n === Infinity ? n : num(n));
  function beatAll(at) {
    frame = 0; beating = true; const dt = before ? max(0, at - before) / 1000 : 0; before = max(before, at); let soon = Infinity;
    cast.forEach((s) => { try { soon = min(soon, wish(s(dt, at))); } catch (e) { soon = 0; if (!s.said) { s.said = true; global.console.error(e); } } });       // one of them must not stop the others
    beating = false;
    if (!cast.size || doc.hidden || soon === Infinity) before = 0;
    else if (soon > 34) later = global.setTimeout(() => { later = 0; beatAll(global.performance.now()); }, soon - 2);
    else frame = global.requestAnimationFrame(beatAll);
  }
  const wake = () => { if (beating) return; if (later) { global.clearTimeout(later); later = 0; if (cast.size) { frame = global.requestAnimationFrame(beatAll); return; } } if (!frame && cast.size && !doc.hidden) { before = 0; frame = global.requestAnimationFrame(beatAll); } };
  /* A hidden tab does nothing at all, and its time is not made up for. How long it was hidden is kept for those who step by hand. */
  let hiddenAt = doc.hidden ? global.performance.now() : 0, hiddenFor = 0; const hiddenMs = () => hiddenFor + (hiddenAt ? global.performance.now() - hiddenAt : 0);
  doc.addEventListener('visibilitychange', () => {
    if (!doc.hidden) { hiddenFor = hiddenMs(); hiddenAt = 0; wake(); return; }
    hiddenAt = hiddenAt || global.performance.now(); before = 0; if (later) { global.clearTimeout(later); later = 0; } if (frame) { global.cancelAnimationFrame(frame); frame = 0; }
  });
  /* stage.clock(): one time for several characters, which the app can stop and step. While it plays it is one member of the
     page's clock, so they are drawn in the same frame, and a hidden page rests it like any other. */
  const clocks = new WeakMap();
  function sharedClock() {
    const members = new Set(); let now = 0, playing = true, restAt = 0, restHid = 0;
    /* With every character at rest nothing beats, but the time of the clock goes on, as it does while they are drawn. */
    const rested = () => (restAt && playing ? max(0, global.performance.now() - restAt - (hiddenMs() - restHid)) : 0), settle = () => { now += rested(); restAt = 0; }, lie = () => { restAt = global.performance.now(); restHid = hiddenMs(); };
    const each = (fn) => { let soon = Infinity; members.forEach((m) => { try { soon = min(soon, wish(fn(m))); } catch (e) { if (!m.said) { m.said = true; global.console.error(e); } } }); return soon; };
    const beat = (dt, at) => { if (restAt) settle(); else now += clamp(num(dt), 0, .5) * 1000; const soon = each((m) => m.frame(dt, at)); if (soon === Infinity) lie(); return soon; };
    const sync = () => { if (playing && members.size) { cast.add(beat); wake(); } else cast.delete(beat); };
    const clock = {
      get now() { return now + rested(); }, get playing() { return playing; },
      play() { playing = true; sync(); return clock; }, pause() { settle(); playing = false; sync(); return clock; },
      step(ms) { const by = num(ms); if (by > 0) { const rests = restAt && playing; settle(); if (rests) lie(); now += by; each((m) => m.step(by)); } return clock; }
    };
    clocks.set(clock, (frame, step) => { const m = { frame, step }; members.add(m); sync(); return () => { members.delete(m); sync(); }; });
    return clock;
  }
  const lessMotion = () => doc.documentElement.dataset.motion === 'reduce' || (!!global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);

  /* ---- A canvas as a video file, recorded as it plays ---- */

  // H.264 by level: 4.0 holds pictures up to about 1440 by 1440, 5.1 the larger ones. The last names are the codecs for sound beside it.
  const FILMS = [['video/mp4;codecs=avc1.42E028', 'mp4', 1440, 'mp4a.40.2', 'opus'], ['video/mp4;codecs=avc1.42E033', 'mp4', 0, 'mp4a.40.2', 'opus'], ['video/webm;codecs=vp9', 'webm', 0, 'opus'], ['video/webm;codecs=vp8', 'webm', 0, 'opus']];
  const SMALL = 160;
  /* [type, ending] of what this browser records, or null. */
  function filmType(side = 0, sound = false) {
    const R = global.MediaRecorder; if (!R || !global.HTMLCanvasElement.prototype.captureStream) return null;
    // A graphics card's H.264 encoder takes no picture under about 145 dots and then records nothing at all
    // (seen at 128 and 144 on Windows), so a picture that small is WebM where the browser has it.
    const order = side && side < SMALL ? FILMS.filter((f) => f[1] === 'webm').concat(FILMS.filter((f) => f[1] !== 'webm')) : FILMS;
    for (const [type, ext, most, ...voices] of order) for (const t of sound ? voices.map((v) => type + ',' + v) : [type]) if (side <= (most || side) && R.isTypeSupported(t)) return [t, ext];
    return null;
  }
  const stopped = () => Object.assign(new Error('stopped'), { name: 'AbortError' });
  /* paint(ms) draws the moment on the canvas. A page that is put away draws nothing, so the recording waits for it. sound, where there is
     any: { stream, start(), hold(), go(), now() in ms, end() }; then the picture goes by its clock. */
  function tape(canvas, type, fps, length, paint, signal, sound) {
    return new Promise((ok, no) => {
      if (signal && signal.aborted) throw stopped();
      paint(0);
      const stream = canvas.captureStream(fps); if (sound) sound.stream.getAudioTracks().forEach((q) => stream.addTrack(q)); const rec = new global.MediaRecorder(stream, { mimeType: type }), got = []; let frame = 0, last = 0, at = 0, why = null;
      const finish = (e) => { why = why || e || null; global.cancelAnimationFrame(frame); if (rec.state !== 'inactive') rec.stop(); };
      const abort = () => finish(stopped()), away = () => { last = 0; if (doc.hidden) { if (rec.state === 'recording') { rec.pause(); if (sound) sound.hold(); } } else if (rec.state === 'paused') { rec.resume(); if (sound) sound.go(); } };
      const next = (now) => {
        at = sound ? sound.now() : at + (last ? min(now - last, 100) : 0); last = now; if (at >= length + 1000 / fps) { finish(); return; }
        try { paint(min(at, length)); } catch (e) { finish(e); return; } frame = global.requestAnimationFrame(next);
      };
      rec.ondataavailable = (e) => { if (e.data && e.data.size) got.push(e.data); };
      rec.onerror = (e) => finish(e.error || new Error('the video could not be recorded'));
      rec.onstop = () => {
        global.cancelAnimationFrame(frame); stream.getTracks().forEach((q) => q.stop()); if (sound) sound.end(); doc.removeEventListener('visibilitychange', away); if (signal) signal.removeEventListener('abort', abort);
        if (why || !got.length) no(why || new Error('the video could not be recorded')); else ok(new global.Blob(got, { type: type.split(';')[0] }));
      };
      doc.addEventListener('visibilitychange', away); if (signal) signal.addEventListener('abort', abort);
      try { rec.start(); if (sound) sound.start(); } catch (e) { why = e; rec.onstop(); return; }
      away(); frame = global.requestAnimationFrame(next);
    });
  }

  /* ---- The stage ---- */

  async function getRig(avatar, signal) {
    if (plain(avatar)) return check(avatar);
    const url = new URL(String(avatar), doc.baseURI), res = await global.fetch(url.href, { signal });
    if (!res.ok) throw flaw('load', 'the package could not be loaded (' + res.status + ')');
    const text = await res.text(); if (text.length > MAX.text) throw flaw('large', 'the package is too large');
    return check(JSON.parse(text), url.href);
  }
  const loadPicture = (src) => new Promise((ok, no) => { const i = new global.Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => no(flaw('load', 'a picture could not be loaded')); i.src = src; });
  /* had: the pictures of the character before. One that is the same is used again, so changing a face on it costs nothing. */
  async function loadPictures(images, had = {}, late = new Set(), tell = () => {}) {
    const names = Object.keys(images).filter((k) => !late.has(k)), old = Object.values(had), of = (k) => old.find((i) => i.src === images[k]), got = await Promise.all(names.map((k) => of(k) || loadPicture(images[k]))), dots = (i) => num(i.naturalWidth) * num(i.naturalHeight); let all = got.reduce((n, i) => n + dots(i), 0); if (all > MAX.dots) throw flaw('large', 'the pictures of the package are too large');
    const out = names.reduce((o, k, i) => Object.assign(o, { [k]: got[i] }), {}), take = (k, i) => { all += dots(i); if (all > MAX.dots) throw flaw('large', 'too large'); out[k] = i; tell(k); };
    /* The sheets of frames come when they come. One that does not is no fault: the mouth speaks with the takes, or stays shut. */
    const waits = [...late].filter((k) => own(images, k)).map((k) => (of(k) ? Promise.resolve(take(k, of(k))) : loadPicture(images[k]).then((i) => i.decode().catch(() => {}).then(() => take(k, i)))).then(() => true, (e) => { global.console.warn('stage: ' + k + ': ' + e.message); return false; }));
    Object.defineProperty(out, 'whole', { value: Promise.all(waits).then((l) => l.every(Boolean)) }); return out;
  }

  /* A scene is drawn by the same code as a character: parts that move with channels, and a loop for each channel. */
  const LOOPS = { drift: (v) => v, sway: (v) => sin(PI * 2 * v), pulse: (v) => .5 - cos(PI * 2 * v) / 2 };
  function checkScene(raw, base = '') {
    if (!plain(raw) || raw.format !== 'forge-scene') throw new Error('not a scene package');
    const scene = check(Object.assign({}, raw, { format: FORMAT }), base).rig, loops = {};
    if (plain(raw.loops)) Object.keys(raw.loops).slice(0, 40).forEach((k) => { const l = raw.loops[k]; if (plain(l) && own(LOOPS, l.kind || 'drift')) loops[k] = { wave: LOOPS[l.kind || 'drift'], seconds: clamp(num(l.seconds, 10), .2, 3600), from: num(l.from) }; });
    return Object.assign(scene, { loops, states: Array.isArray(raw.states) ? raw.states.map(String) : null });
  }

  /* A flat picture is a rig of one part that moves very little, because there is nothing behind it. */
  const flat = (w, h) => ({ format: FORMAT, version: 1, name: '', size: [w, h], focus: { x: w / 2, y: h / 2, w: min(w, h) }, images: {}, parts: [{ id: 'picture', tags: ['head', 'body'], pivot: [w / 2, h * .9], z: 0, moves: {
    'head.turn': { x: w * .012 }, 'head.tilt': { rotate: 1.6 }, 'head.nod': { y: h * .014 }, 'body.lean': { x: w * .006 }, 'body.rise': { scaleY: .006 }, breath: { scaleY: .006 } }, arts: { rest: { draw: [] } } }] });

  /* Without options it gives back the character that is there already, like the other parts. */
  const homes = new WeakMap();
  function stage(host, options) {
    if (!options && homes.has(host)) return homes.get(host);
    const o = Object.assign({ avatar: null, audio: null, name: '', ring: true, seed: floor(Math.random() * 1e9) + 1, clock: 'page', shape: 'circle' }, options); o.name = o.name === null || o.name === undefined ? '' : String(o.name);
    const listeners = new Map(), emit = (type, detail = {}) => (listeners.get(type) || []).slice().forEach((fn) => { try { fn(detail); } catch (e) { global.console.error(e); } });
    const canvas = node('canvas', { class: 'ui-stage__canvas', 'aria-hidden': 'true' }), pic = node('img', { class: 'ui-stage__still', alt: '', decoding: 'async' }), letter = node('span', { class: 'ui-stage__letter', 'aria-hidden': 'true' });
    const seat = (k) => ({ el: node('span', { class: 'ui-stage__scene', hidden: true, 'aria-hidden': 'true', 'data-ui-layer': k }), scene: null, load: null, due: 0 }), seats = { back: seat('back'), front: seat('front') };
    const el = node('div', { class: 'ui-stage', role: 'img', 'data-ui-state': 'idle' }, node('span', { class: 'ui-stage__ring', 'aria-hidden': 'true' }), node('span', { class: 'ui-stage__disc' }, seats.back.el, letter, pic, canvas, seats.front.el));
    const whole = o.shape === 'full'; if (whole) el.dataset.uiShape = 'full';          // the whole picture in a frame, not a face in a circle
    if (!o.ring) el.dataset.uiRing = 'off';
    host.append(el);

    let doll = null, art = null, brain = null, rig = null, over = false, failed = false, faults = 0, led = false, lastSound = -9, clock = 0, seen = true, W = 0, due = 0, load = null, ear = null, micEar = null, talk = false, quiet = 9, cut = false, shownLevel = -1, name = o.name, keep = {}, mouths = null, tapped = null, told = -9, reading = null;
    let problem = null;                  // why there is no character: { where, word, error }
    let owed = 0, turnAt = 0, lookAt = 0, covered = false, lived = global.performance.now();       // for the page's clock: time not yet given, when to draw next, when to look for a cover, when it last ran
    const join = o.clock && clocks.get(o.clock);
    let following = null, held = false, soft = false, flash = 0;                 // a wait followed: it set the state; words may override it; when an error pose ends
    let prompt = null, onTap = null, asked = false, turn = 0, heldFor = 0, sounding = false;     // sound held back: the button; what a tap runs; whether the app said so; the app expects to be heard
    let tier = 0, gap = 0, spent = 0, late = 0, frames = 0, tierAt = 0, risen = false, still = lessMotion();
    let ctx = null; try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }

    const label = () => { const s = el.dataset.uiState, w = WORDS[s]; el.setAttribute('aria-label', (name || '') + (w ? (name ? ', ' : '') + t(w, el) : '') || t('viewerPicture', el)); };
    const unmuteWords = () => (typeof o.unmute === 'string' && o.unmute) || t('stageUnmute', el);
    const make = (r, d, more) => mind(Object.assign({ seed: o.seed, has: d ? d.has : () => false, soft: !!d && !!d.soft, moves: () => !!d && d.moves, lips: () => !!d && d.lips && el.dataset.uiFar === undefined, clips: r && r.clips, extras: r ? r.extras : [], moods: r && r.moods, still, personality: Object.assign({}, r && r.personality, o.personality), tell }, more));
    function tell(type, detail) { if (type === 'state') { if (turnAt === Infinity) lived = global.performance.now(); turnAt = 0; wake(); el.dataset.uiState = detail.state; el.dataset.uiIdle = detail.idle || ''; label(); showScenes(); if (detail.state !== 'talking') uncaption(); } if (type === 'word') { caption(detail); if (detail.cue) act(detail.cue); } emit(type, detail); }
    function rebuild() { const now = brain ? brain.now : null, was = brain ? brain.talk : null; brain = make(rig, doll); if (now) { brain.state(now.state); brain.mood(keep.mood || now.mood, keep.much); brain.take(was); } if (keep.look) brain.look(...keep.look); if (doll) doll.reset(); }

    /* Every failure ends here: the still picture with the ring, and one word to the app. */
    function fail(error, where) {
      if (over) return; doll = null; art = null; rig = null; el.dataset.uiStill = ''; delete el.dataset.uiLive; rebuild();
      if (!failed) { failed = true; const word = wordOf(error, where); problem = { where, word, error }; emit('error', { error, where, word }); global.console.warn('stage: ' + where + ': ' + ((error && error.message) || error)); }
    }

    async function avatar(what) {
      if (load) load.abort(); const mine = load = new AbortController(); failed = false; problem = null; faults = 0;
      const isRig = plain(what) || (typeof what === 'string' && /\.json([?#]|$)/i.test(what));
      const showStill = (src) => { const url = src && UI.safeUrl(src) ? src : ''; pic.hidden = !url; if (url && pic.getAttribute('src') !== url) pic.src = url; };
      name = o.name || (plain(what) && typeof what.name === 'string' && what.name.slice(0, 80)) || ''; letter.textContent = [...name][0] || '';
      if (o.still || !isRig) showStill(o.still || what); else { pic.hidden = true; pic.removeAttribute('src'); }
      if (!what) { doll = null; art = null; rig = null; el.dataset.uiStill = ''; delete el.dataset.uiLive; rebuild(); label(); return false; }
      try {
        let got, pictures;
        if (isRig) { got = (await getRig(what, mine.signal)).rig; pictures = await loadPictures(got.images, art ? art[1] : {}, sheetsOf(got), () => { if (!over && art && art[1] === pictures) again(); }); }
        else {
          if (!UI.safeUrl(what)) throw flaw('address', 'not a picture address'); const i = await loadPicture(what), r = flat(i.naturalWidth || 256, i.naturalHeight || 256);
          got = check(r).rig; got.parts[0].arts.rest = { image: 'picture', at: [-r.size[0] * .03, -r.size[1] * .03, r.size[0] * 1.06, r.size[1] * 1.06] }; pictures = { picture: i };
        }
        if (mine.signal.aborted || over) return false;
        if (!ctx) throw flaw('canvas', 'nothing to draw on');
        const next = puppet(got, pictures, whole); if (whole) { const side = max(...got.size); el.style.aspectRatio = got.size.join(' / '); el.style.setProperty('--ui-stage-across', side / got.size[0] * 100 + '%'); el.style.setProperty('--ui-stage-down', side / got.size[1] * 100 + '%'); } size();
        next.draw(ctx, W, make(got, next).out, 0, true);                                       // it has to draw once before it takes the old one's place
        if (art) Object.values(art[1]).forEach((i) => { if (!Object.values(pictures).includes(i)) forget(i); }); doll = next; art = [got, pictures]; rig = got; name = o.name || got.name; if (!o.still && typeof got.still === 'string') { try { showStill(pictureUrl(got.still, '')); } catch (e) { /* it has a letter */ } }
        rebuild(); delete el.dataset.uiStill; el.dataset.uiLive = ''; el.dataset.uiPixel = got.pixel ? 'on' : ''; far(); label(); paint(0, true); emit('ready', { name: got.name });
        return true;
      } catch (e) { if (mine.signal.aborted) return false; fail(e, 'avatar'); label(); return false; }
    }

    function size() {
      const w = max(el.clientWidth, whole ? el.clientHeight : 0) || num(o.size, 160), n = clamp(round(w * min(global.devicePixelRatio || 1, tier > 1 ? 1 : 2)), 16, 1024);
      el.toggleAttribute('data-ui-small', w < 140);
      if (n !== W || canvas.width !== n) { W = n; canvas.width = canvas.height = n; if (doll) { doll.reset(); far(); } }
    }
    /* A mouth of a few dots flickers more than it talks: then the head and the ring do it. */
    function far() { const px = doll && rig ? (doll.mouthWidth / rig.focus.w) * (el.clientWidth || num(o.size, 160)) : 0; if (doll && doll.lips && doll.mouthWidth && px < FEEL.minMouth) el.dataset.uiFar = ''; else delete el.dataset.uiFar; }

    /* Behind the character and in front of it: a scene, a picture, or an element of the app such as a video. A scene that will not
       load or draw is left out; the character does not notice. */
    const showScenes = () => Object.keys(seats).forEach((k) => { const s = seats[k].scene, n = brain && brain.now; if (s && s.states) seats[k].el.toggleAttribute('data-ui-off', !n || !(s.states.includes(n.state) || s.states.includes(n.idle))); });
    async function scene(where, what) {
      if (!own(seats, where)) throw new Error('a scene goes to back or front');
      const s = seats[where]; if (s.load) s.load.abort(); const mine = s.load = new AbortController();
      const put = (child, got) => { s.scene = got || null; s.due = 0; s.el.removeAttribute('data-ui-off'); s.el.replaceChildren(...(child ? [child] : [])); s.el.hidden = !child; showScenes(); if (doll) doll.reset(); paint(0, true); return true; };
      if (!what) { put(null); return false; }
      try {
        if (what.nodeType === 1) return put(what);
        if (typeof what === 'string' && own(UI.stage.scenes, what)) what = UI.stage.scenes[what];
        let raw = what, base = '';
        if (typeof what === 'string') {
          if (!/\.json([?#]|$)/i.test(what)) { if (!UI.safeUrl(what)) throw flaw('address', 'not a picture address'); const i = await loadPicture(what); if (mine.signal.aborted || over) return false; i.alt = ''; return put(i); }
          base = new URL(what, doc.baseURI).href; const res = await global.fetch(base, { signal: mine.signal }); if (!res.ok) throw flaw('load', 'the scene could not be loaded (' + res.status + ')'); const text = await res.text(); if (text.length > MAX.text) throw flaw('large', 'the package is too large'); raw = JSON.parse(text);
        }
        const got = checkScene(raw, base), pictures = await loadPictures(got.images), drawn = puppet(got, pictures); if (mine.signal.aborted || over) return false;
        const c = node('canvas', { class: 'ui-stage__layer' }), g = c.getContext('2d'); if (!g) throw flaw('canvas', 'nothing to draw on');
        return put(c, { art: [got, pictures], puppet: drawn, canvas: c, ctx: g, loops: got.loops, states: got.states, time: 0, moment: { ch: {}, art: {}, hide: {}, order: {}, mask: {}, mouth: 'closed' } });
      } catch (e) { if (mine.signal.aborted || over) return false; put(null); emit('error', { error: e, where: 'scene', word: wordOf(e, 'scene') }); global.console.warn('stage: scene: ' + ((e && e.message) || e)); return false; }
    }
    /* Thirty times a second is plenty for a cloud. With less motion it stands still. */
    function paintScenes(dt, force) {
      Object.keys(seats).forEach((k) => {
        const seat = seats[k], s = seat.scene; if (!s) return; if (!still) s.time += dt; seat.due -= dt;
        if (!force && (seat.due > 0 || seat.el.hasAttribute('data-ui-off'))) return; seat.due = .03;
        try {
          const fresh = s.canvas.width !== W; if (fresh) { s.canvas.width = s.canvas.height = W; s.puppet.reset(); }
          Object.keys(s.loops).forEach((c) => { const l = s.loops[c], v = s.time / l.seconds + l.from; s.moment.ch[c] = l.wave(v - floor(v)); }); s.moment.ch.voice = brain.out.ch.voice || 0;
          s.puppet.draw(s.ctx, W, s.moment, dt, force || fresh);
        } catch (e) { scene(k, null); emit('error', { error: e, where: 'scene', word: wordOf(e, 'scene') }); global.console.warn('stage: scene: ' + e.message); }
      });
    }

    /* A scene is behind the character and to be seen: then its own backdrop stays out of the picture. */
    const bare = () => !!seats.back.el.firstChild && !seats.back.el.hasAttribute('data-ui-off');
    let posed = null;
    function again() { if (!posed) { paint(0, true); return; } if (W) paintScenes(0, true); me.pose(posed[0], posed[1]); }
    function paint(dt, force) {
      if (W) paintScenes(dt, force);
      if (!doll || !ctx) return;
      try { const m = brain.out; m.bare = bare(); if (el.dataset.uiFar === '') m.mouth = 'closed'; doll.draw(ctx, W, m, dt, force); faults = 0; }
      catch (e) { if (++faults >= 3) fail(e, 'drawing'); }
    }

    /* With less motion a state is one picture: everything that would still swing has arrived. */
    function settle() { for (let i = 0; i < 8; i++) brain.step(.05); if (doll) doll.reset(); paint(0, true); }

    let hold = 0;
    function step(dt) {
      if (over) return; dt = clamp(num(dt), 0, .5); clock += dt;
      let v = null;
      try { if (ear) v = ear.read(); } catch (e) { ear = null; global.console.warn('stage: the sound cannot be heard: ' + e.message); }
      try { if (micEar) brain.hear(micEar.read()); } catch (e) { micEar = null; global.console.warn('stage: the microphone cannot be heard: ' + e.message); }
      // Cut off while it sounded: what the player still lets out is not a new reply, until it has been quiet for a moment.
      if (v !== null) { quiet = v > .03 ? 0 : quiet + dt; if (quiet >= FEEL.afterStop) cut = false; if (cut) v = 0; heard(v); }
      if (mouths) readLips(dt, v);
      listenFor(dt, v);
      if (flash && clock >= flash) handBack();
      if (talk && !led && clock - lastSound > FEEL.leaveTalking) { talk = false; brain.state('idle'); }
      brain.step(dt);
      if (talk && brain.speaks) lastSound = clock;
      const l = round(clamp(brain.out.ch.voice || 0) * 20) / 20; if (l !== shownLevel) { shownLevel = l; el.style.setProperty('--ui-stage-level', String(l)); }
      hold += dt;
    }
    /* The button goes when the sound is heard after all. With the option it comes by itself for one case only, which cannot be
       an idle context: the app's own Web Audio is not running while the app has been saying something for a moment. */
    function listenFor(dt, v) {
      if (brain.now.state !== 'talking') sounding = false;
      const shut = !!(ear && ear.blocked && ear.blocked());
      if (prompt) { if (asked ? v !== null && v > .03 : !shut) unprompt(); return; }
      if (!o.unmute || !sounding || !shut) { heldFor = 0; return; }
      heldFor += dt; if (heldFor >= .6) showPrompt();
    }
    /* A real button on the character. Its presses stay with it: neither the tap of the stage nor a button around it hears them. */
    function showPrompt() {
      if (prompt || over) return;
      const keep = (e) => e.stopPropagation(), words = unmuteWords();
      prompt = node('button', { class: 'ui-btn ui-stage__unmute', type: 'button', 'aria-label': words, title: words, on: { click: unmuteTap, pointerdown: keep, pointerup: keep, keydown: keep, keyup: keep } }, UI.icon('play'), node('span', { text: words }));
      el.append(prompt); el.setAttribute('role', 'group');                  // what is inside a picture is not read out
      UI.announce(words, el); emit('blocked', { blocked: true });
    }
    function unprompt() {
      turn++; heldFor = 0; asked = false; onTap = null; if (!prompt) return;
      const focused = prompt.contains(doc.activeElement); prompt.remove(); prompt = null; el.setAttribute('role', 'img');
      if (focused) { let to = el.parentElement && el.parentElement.closest('button, a[href], [tabindex]'); if (!to) { to = el; el.tabIndex = -1; el.addEventListener('blur', () => el.removeAttribute('tabindex'), { once: true }); } to.focus({ preventScroll: true }); }
      emit('blocked', { blocked: false });
    }
    /* Everything here runs inside the tap, which is the only time a browser lets sound start. */
    function unmuteTap(e) {
      e.preventDefault(); e.stopPropagation();
      const retry = onTap; unprompt(); const mine = turn;
      try { if (ear && ear.wake) ear.wake(); if (shared && users) resume(shared); } catch (err) { global.console.warn('stage: the sound cannot be started: ' + err.message); }
      if (!retry) { rest(); return; }
      // A play() that a newer sound of the app cut short did not fail.
      const failed = (e) => { rest(); if (mine === turn && !(e && e.name === 'AbortError')) blocked(retry); };
      try { const got = retry(); if (got && got.then) got.then(rest, failed); else rest(); } catch (err) { global.console.warn('stage: ' + ((err && err.message) || err)); failed(err); }
    }
    function blocked(retry) {
      if (over) return me; if (retry === false) { unprompt(); return me; }
      turn++; asked = true; onTap = typeof retry === 'function' ? retry : null; showPrompt(); return me;
    }
    function heard(v) {
      if (v > .03) { lastSound = clock; if (!led && !talk) { talk = true; brain.state('talking'); } }
      brain.level(v);
    }
    /* Mouth shapes read from the sound itself, by a reader such as the part lips: { open(node), read(seconds) → a viseme or
       nothing, close() }. It is opened at the first word and only asked while a mouth can show it; a shape the app gives wins. Without an answer, or after a fault, loudness goes on. */
    function readLips(dt, v) {
      try {
        const n = ear && ear.node && doll && doll.lips && !still && el.dataset.uiFar === undefined ? ear.node() : null;
        if (tapped && n !== tapped) { tapped = null; mouths.close(); }
        if (!n || brain.now.state !== 'talking') return;
        if (!tapped) { tapped = n; mouths.open(n); }
        const got = mouths.read(dt); if (got === null || got === undefined || clock - told < FEEL.voiceLost) return;
        brain.viseme(v <= .03 ? 'sil' : got);
      } catch (e) { tapped = tapped || ear; lips(null); global.console.warn('stage: mouth shapes from the sound stopped, loudness goes on: ' + ((e && e.message) || e)); }
    }
    function lips(reader) { const old = tapped && mouths; tapped = null; mouths = reader && typeof reader.read === 'function' ? reader : null; if (old) { try { old.close(); } catch (e) { /* it is gone either way */ } } }
    /* Behind a dialog that takes the page, or under something in full screen. A character inside a dialog is asked by what lies on it. */
    const holds = (box) => { for (let n = el; n;) { if (box.contains(n)) return true; const root = n.getRootNode(); n = root && root.host; } return false; };        // also from inside a shadow root
    let covers = [];
    function isCovered() {
      covers = [];
      const full = doc.fullscreenElement; if (full && !holds(full)) return true; if (brain.now.state === 'talking') return false;           // a mouth that stops beside running sound looks broken
      const modal = (x) => { try { return x.matches(':modal'); } catch (e) { return false; } }, all = [...doc.querySelectorAll('dialog[open]')].filter(modal);
      covers = all.filter((x) => !holds(x)); if (!covers.length) return false;
      if (!all.some(holds)) return true;
      const b = el.getBoundingClientRect(), hit = doc.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2), on = hit && hit.closest('dialog'); return !!on && !holds(on);
    }
    /* At rest nothing runs, not even a timer. What ends the rest calls nudge(): it comes into view, what lay on it is closed or taken
       away, its sound starts, words come in, its state changes. */
    function nudge() { if (turnAt !== Infinity) return; moves.disconnect(); turnAt = lookAt = 0; lived = global.performance.now(); wake(); }        // the rest itself is not made up for
    const lids = global.ResizeObserver ? new global.ResizeObserver(() => { if (covers.some((x) => !x.isConnected || !x.open)) nudge(); }) : null;
    const moves = new global.MutationObserver(() => { if (covers.some(holds) || covers.some((x) => !x.isConnected)) nudge(); });       // put into the dialog itself
    function lieDown() {
      turnAt = Infinity; if (lids) lids.disconnect(); moves.disconnect();
      if (covers.length) { if (lids) covers.forEach((x) => lids.observe(x)); moves.observe(doc.documentElement, { childList: true, subtree: true }); } return Infinity;
    }
    doc.addEventListener('close', nudge, true); doc.addEventListener('fullscreenchange', nudge);
    const quietEar = () => !ear || (!!ear.silent && ear.silent());
    /* Nothing is drawn, but what is being said goes by. */
    function pass(seconds) { for (let left = seconds; left > 1e-3; left -= .5) step(min(left, .5)); hold = 0; }
    const goesOn = () => talk || !!flash || brain.reading;
    let passed = false;                  // words came in while no drawing did, and took their time with them
    /* A hidden tab gets no drawings at all: on the way back, and when words come in meanwhile, the time that is gone is gone, so that no old words are said. */
    function catchUp(rest) {
      const t = global.performance.now(), gone = t - lived;
      if (join || o.clock === 'manual' || !goesOn()) { lived = t; return false; }
      if (gone < 1500 && !rest) { if (rest !== undefined) lived = t; return false; }        // only a drawing gives this little time by itself; between two words it adds up
      lived = t; pass(min(gone / 1000, 60)); return true;
    }
    /* A clock that is stepped by hand cannot know that its tab was hidden, or its timer held back: what it was not given of that time goes by here. */
    let hidMark = hiddenMs(), hidSteps = 0;
    function catchHidden(ms) {
      if (join || o.clock !== 'manual') return;
      const all = hiddenMs(), owe = all - hidMark - hidSteps - ms; if (doc.hidden) hidSteps += ms;
      if (!goesOn() || !doc.hidden || owe > 1500) { hidMark = all; hidSteps = 0; }           // settled once, by the first step after it
      if (goesOn() && owe > 1500) pass(min(owe / 1000, 60));
    }
    /* fps: a number, or one for each state ({ idle: 8 }). */
    const rate = () => clamp(num(plain(o.fps) ? o.fps[brain.now.state] : o.fps), 0, 240);
    /* The page's clock. It draws less often while nothing much moves, and rests when nobody can see it. */
    function onFrame(dt, at) {
      if (turnAt === Infinity) return Infinity;
      const cap = rate() ? 1000 / rate() : 0; owed = min(owed + dt, max(.5, cap / 700));             // never more than a moment is made up for
      if (at < turnAt - 9) return turnAt - at;
      if (catchUp(passed)) owed = 0; passed = false;
      dt = owed; owed = 0; turnAt = (at - turnAt < cap ? turnAt : at) + cap;             // counted from when it was due: a drawing a little early does not make one more
      if (at >= lookAt) { lookAt = at + 250; covered = isCovered(); }
      if (!seen || covered) {
        if (goesOn()) { pass(dt); turnAt = at + 150; return 150; }
        if (quietEar()) { cut = false; quiet = 9; return lieDown(); }                  // silent for sure: what was cut off is over
        let v = 0; try { v = ear.read(); } catch (e) { ear = null; } if (v > .03 || cut) pass(dt); turnAt = at + 200; return 200;               // only listened to
      }
      draws(dt, at, cap); if (cap) return max(0, turnAt - at);
      // With nothing to listen to, it need not be asked again before it would draw.
      return quietEar() && !micEar ? (still ? 100 : max(0, due - at)) : 0;
    }
    function draws(dt, at, cap) {
      const began = global.performance.now();
      for (; dt > .5; dt -= .5) step(.5);
      step(dt); if (!hold) return;
      if (at < due) return;
      const d = hold; hold = 0; paint(d); if (!cap) watch(dt, global.performance.now() - began, at);
      /* Asked after it is drawn: only then the character knows what is still on its way. */
      gap = rig && rig.style === 'stepped' ? 1000 / rig.rate : tier > 1 ? 66 : brain.out.calm ? 45 : tier ? 33 : 0; due = at + gap - 4;
    }
    /* Too slow for two seconds, beside what was asked for: draw less. It tries the better way once more, later. */
    function watch(dt, cost, at) {
      if (dt <= 0 || dt > .25) return; spent += dt * 1000; late += max(0, dt * 1000 - gap); frames++;
      if (spent < 2000) return; const mean = late / frames; spent = late = frames = 0;
      if (mean > 24 && tier < 2 && !(rig && rig.style === 'stepped') && cost > 3) { tier++; tierAt = at; size(); }
      else if (tier && !risen && at - tierAt > 20000) { risen = true; tier--; size(); }
    }

    const see = global.IntersectionObserver ? new global.IntersectionObserver((l) => { seen = l[l.length - 1].isIntersecting; if (seen) { nudge(); turnAt = lookAt = 0; wake(); } }) : null; if (see) see.observe(el);
    const fit = global.ResizeObserver ? new global.ResizeObserver(() => { size(); again(); }) : null; if (fit) fit.observe(el);
    const calm = global.matchMedia ? global.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const change = () => { const s = lessMotion(); if (s !== still) { still = s; rebuild(); if (still) settle(); else paint(0, true); } };
    if (calm && calm.addEventListener) calm.addEventListener('change', change);
    const attr = new global.MutationObserver(change); attr.observe(doc.documentElement, { attributes: true, attributeFilter: ['data-motion'] });
    /* A lost canvas comes back by itself, unless somebody prevents it; what was painted before is gone with it. */
    const back = () => { if (doll) doll.reset(true); again(); };
    canvas.addEventListener('contextrestored', back);
    /* A press is told to the app and changes nothing about where it goes: the button around it still works. */
    const tap = (e) => { emit('tap', { event: e }); brain.poke(); brain.play('notice'); };
    el.addEventListener('click', tap);
    const words = () => { label(); if (prompt) { const s = unmuteWords(); prompt.title = s; prompt.setAttribute('aria-label', s); prompt.lastChild.textContent = s; } }; doc.addEventListener('ui-strings', words);

    /* The text being read aloud, silently, is over: cut off by a say, a stop or the next one. */
    function unread() { reading = null; if (brain.reading) { brain.stop(); if (quiet >= FEEL.afterStop) lastSound = -9; } }
    function read(options) {
      unread();
      sounding = false; const text = pacer(options), mine = { open: true }; if (!over) reading = mine;
      const speak = (words, ms) => {
        if (!words.length) return;
        cut = false; lastSound = clock; if (soft || flash) { led = held = soft = false; flash = 0; }          // words are a surer sign than a wait that still says thinking, or an error that is over
        if (!led && !talk) { talk = true; brain.state('talking'); }
        brain.feed(words.map((w) => ({ text: w.text, start: w.start - ms, end: w.end - ms }))); nudge();
      };
      const voice = {
        add(chunk) { if (reading === mine && mine.open && chunk !== null && chunk !== undefined) { passed = catchUp() || passed; catchHidden(0); const ms = clock * 1000; speak(text.add(String(chunk), ms, !brain.reading), ms); } return voice; },
        end() { if (reading === mine && mine.open) { passed = catchUp() || passed; catchHidden(0); mine.open = false; const ms = clock * 1000; speak(text.end(ms, !brain.reading), ms); } return voice; },
        stop() { if (reading !== mine) return; unread(); if (talk && quiet >= FEEL.afterStop) { talk = false; brain.state('idle'); } }        // a sound that goes on keeps it talking
      };
      return voice;
    }

    /* speak(text): in the voice of the device, with the mouth on the words. Where there is no voice it is read without sound, so
       the character talks either way; `done` says which: 'end', 'stopped', or why there was none. */
    let spoken = null;
    function speak(text, options) {
      if (spoken) spoken.stop(); text = String(text === null || text === undefined ? '' : text).trim(); const mine = spoken = aloud(text, options); let silent = null;
      const done = mine.started.then(async (heardIt) => {
        if (over || spoken !== mine) return 'stopped';
        if (heardIt) { unread(); posed = null; cut = false; if (!led) talk = true; brain.state('talking'); lastSound = clock; brain.say({ words: mine.words }, mine.clock); nudge(); const why = await mine.done; if (spoken === mine) { spoken = null; brain.stop(); lastSound = -9; } return why; }
        const why = await mine.done; spoken = null; if (why === 'stopped') return why; silent = read(options && num(options.rate) > 0 ? { pace: 2.5 * options.rate, behind: Infinity } : { behind: Infinity }); silent.add(text); silent.end(); return why;
      });
      return { done, stop() { if (silent) silent.stop(); if (spoken === mine) { spoken = null; mine.stop(); brain.stop(); lastSound = -9; } } };
    }
    /* A reaction is a movement and a mood that goes again, unless the app has set another one meanwhile. */
    let reacting = 0;
    function react(name) {
      const r = own(REACTIONS, name) ? REACTIONS[name] : null; if (!r) return false; brain.poke(); const mine = ++reacting, before = keep.mood || 'neutral', amount = keep.much; brain.mood(r[1]); el.dataset.uiMood = r[1]; brain.play(r[0]); if (still) settle();
      global.setTimeout(() => { if (over || mine !== reacting || (keep.mood || 'neutral') !== before) return; el.dataset.uiMood = brain.mood(before, amount); if (still) settle(); }, r[2]); return true;
    }
    /* Reactions that come from a text: not one on top of the other, as nobody nods at every sentence. */
    let acted = -9; const act = (name) => { if (name && clock - acted > FEEL.between && react(name)) acted = clock; };
    /* reply(options): a whole reply of a model, as it comes. It thinks while there is reasoning, works while there is a tool, talks with the
       answer and reacts to what it says. The verbs are those of UIComponents.markdown, so one loop feeds both. Marks of reasoning in the
       text are understood when the part thinking is loaded. */
    function reply(options = {}) {
      const judge = options.sense || sense, voice = read(options); let raw = '', taken = 0, half = '', sentence = '', code = false, doing = '', open = true;
      const be = (s) => { if (s === doing) return; doing = s; if (s) { lead(s); held = soft = true; } };
      const ended = () => { const got = sentence.trim() && judge(sentence.trim()); sentence = ''; if (got && !brain.cue(got)) act(got); };
      /* Word by word: code is not read out, signs of form are not said, and a sentence is judged when it ends. */
      const answer = (text, last) => {
        const all = half + text, words = all.match(/[^\s。！？]*[。！？]|\S+\s+|\s+/g) || []; half = all.slice(words.join('').length); if (last && half) { words.push(half); half = ''; }
        words.forEach((word) => {
          if (/```|~~~/.test(word)) { code = !code; return; } if (code) return; if (/\S/.test(word)) be('');
          voice.add(sayable(word)); sentence += word; if (/[.!?…。！？]["'”’)*_]*\s*$|\n/.test(word)) ended();
        });
      };
      const parts = (more) => {
        const all = UI.splitThinking ? UI.splitThinking(raw, { open: more }) : [{ kind: 'text', text: raw }], text = all.filter((x) => x.kind === 'text').map((x) => x.text).join('\n'), now = all[all.length - 1];
        if (now && !now.closed && now.kind !== 'text') be(now.kind === 'tool' ? 'working' : 'thinking'); const fresh = text.slice(taken); taken = max(taken, text.length); answer(fresh, !more);
      };
      const over = (fn) => { if (!open) return; open = false; fn(); };
      const me = {
        push(piece) { if (open) { raw += piece; parts(true); } return me; }, think() { if (open) be('thinking'); return me; }, tool({ state } = {}) { if (open) be(/^(done|failed|denied)$/.test(state) ? 'thinking' : 'working'); return me; },
        done() { over(() => { parts(false); if (sentence) ended(); voice.end(); if (doing) handBack(); }); return me; },
        stop() { over(() => { voice.stop(); if (doing) handBack(); }); },
        fail() { over(() => { voice.stop(); lead('error'); held = true; flash = clock + FEEL.failed; }); }
      };
      return me;
    }
    /* The words that are being said, in an element of the app: a line at a time, the word of the moment marked. */
    const line = { el: o.captions && o.captions.nodeType === 1 ? o.captions : null, long: 0, ended: false };
    function caption({ text }) {
      if (!line.el || !text) return; if (line.ended || line.long + text.length > 46) { line.el.replaceChildren(); line.long = 0; }
      const last = line.el.querySelector('[data-ui-now]'); if (last) delete last.dataset.uiNow; if (line.long) line.el.append(' '); line.el.append(node('span', { 'data-ui-now': '' }, text)); line.long += text.length + 1; line.ended = LONG.test(text);
    }
    const uncaption = () => { if (!line.el) return; const last = line.el.querySelector('[data-ui-now]'); if (last) delete last.dataset.uiNow; line.ended = true; };
    /* The eyes follow the pointer while it moves near by, and let go of it when it rests. */
    let gazeAt = 0; const gaze = (e) => { if (e.pointerType === 'touch' && e.type === 'pointermove' && !e.buttons) return; const b = el.getBoundingClientRect(), x = (e.clientX - b.left - b.width / 2) / (b.width * 1.6), y = (e.clientY - b.top - b.height / 2) / (b.height * 1.6); brain.look(clamp(x, -1, 1), clamp(y, -1, 1)); global.clearTimeout(gazeAt); gazeAt = global.setTimeout(() => brain.look(...(keep.look || [null])), 1400); };
    const eyesOn = (on) => { doc[on ? 'addEventListener' : 'removeEventListener']('pointermove', gaze, { passive: true }); if (!on) { global.clearTimeout(gazeAt); brain.look(...(keep.look || [null])); } };

    /* The state a followed wait asks for holds like one the app sets. */
    function lead(s) { sounding = false; posed = null; cut = false; led = true; talk = false; const got = brain.state(s); if (still) settle(); return got; }
    /* Back to its own guess, without cutting off what is still being said or heard. soon: the first words are on their way. */
    function handBack(soon) {
      led = held = soft = false; flash = 0; posed = null;
      talk = !!soon || brain.saying || clock - lastSound < FEEL.voiceLost; if (talk) lastSound = clock;
      brain.state(talk ? 'talking' : 'idle'); if (still) settle();
    }
    let unfollow = () => {};
    function follow(wait, map) {
      if (over) return () => {};
      const had = following; unfollow(); if (!wait) { if (had && held) handBack(); return () => {}; }
      const mine = following = {}; let last = null;
      const off = () => { if (following !== mine) return; unfollow(); if (held) handBack(); };
      const change = (e) => {
        const failed = e.phase === 'failed', key = failed ? 'failed' : e.state; if (following !== mine || key === last) return; last = key;       // that it takes long changes nothing
        let to = map && own(map, key) ? map[key] : own(FOLLOWS, key) ? FOLLOWS[key] : 'working'; if (typeof to === 'function') to = to(e);
        if (to === null || to === undefined) { if (flash) handBack(); return; }                    // the failure is over all the same
        flash = 0; soft = false;
        if (to === 'auto') { handBack(); return; }
        lead(to); held = true; soft = to === 'thinking' || to === 'working' || key === 'queued';
        if (failed) flash = clock + FEEL.failed;
      };
      const offs = []; unfollow = () => { offs.forEach((f) => f()); following = null; unfollow = () => {}; };
      offs.push(wait.on('state', change));
      // A failure keeps its short time. A wait that is over already says so at once, and then there is nothing to follow.
      offs.push(wait.on('end', () => { if (following !== mine) return; unfollow(); if (!flash && (last !== null || held)) handBack(reading && reading.open); }));
      if (following === mine) change({ state: wait.state, phase: wait.phase });
      return off;
    }

    const clipOf = (clip) => cleanClip(typeof clip === 'string' && rig ? rig.clips[clip] || CLIPS[clip] : clip);
    const momentOf = (c, ms, plain = bare()) => { const m = { ch: {}, art: {}, hide: {}, order: {}, mask: {}, bare: plain }; at(c, clamp(num(ms), 0, c.length), m); m.mouth = m.art.mouth || 'closed'; return m; };
    const films = new Set();
    /* A stand-in: the same character with the same scenes, on sheets of its own and moved by hand, so that a film can be made of it while
       the one on the page goes on. draw(g, side, seconds) goes on by that much and paints it. */
    function standIn() {
      if (!art) throw new Error('there is no character to film');
      const p = puppet(art[0], art[1]), plain = bare(), b = make(art[0], p, { tell() {}, still: false, lips: () => p.lips, personality: { sleep: false } }), sheet = doc.createElement('canvas'), to = sheet.getContext('2d'), events = eventsOf(), nudge = (way, much) => events.start(nudgeOf(way, much)), touches = touchesOf({ hit: p.hit, press: p.press, nudge }), world = { anchors: {} }; let time = 0, calm = 0;
      const scenery = (k) => { const s = seats[k].scene; if (!s || !s.art || seats[k].el.hasAttribute('data-ui-off')) return null; const doll = puppet(...s.art); return (side, dt) => { const m = { ch: { voice: b.out.ch.voice || 0 }, art: {}, hide: {}, order: {}, mask: {}, mouth: 'closed' }; Object.keys(s.loops).forEach((n) => { const l = s.loops[n], v = time / l.seconds + l.from; m.ch[n] = l.wave(v - floor(v)); }); doll.draw(to, side, m, dt, true); }; };
      const back = scenery('back'), front = scenery('front');
      return {
        move: events.start,
        /* What happens to its soft parts, at a place of the package (docs/parts/stage.soft.md). Each gives the names of the parts it landed on. */
        hit(o) { const on = p.hit(o), t = o.to || [0, 0], l = Math.hypot(num(t[0]), num(t[1])); if (on.length && num(o.nudge) && l) nudge([t[0] / l, t[1] / l], o.nudge * num(o.hard, 1)); return on; },
        press: p.press, touch: touches.start,
        /* Which way weight pulls, and how the host has moved and turned the picture, or a part of the figure that regions name in `on`. */
        gravity(way) { world.gravity = way || undefined; }, carry(place, part) { if (part) { if (place) world.anchors[part] = place; else delete world.anchors[part]; } else world.figure = place || undefined; },
        state: b.state, say: b.say, level: b.level, look: b.look, stop: b.stop, get speaking() { return b.now.mouth !== 'closed' && b.now.state === 'talking'; },
        react(name) { const r = own(REACTIONS, name) && REACTIONS[name]; if (r) { b.mood(r[1]); b.play(r[0]); calm = time + r[2] / 1000; } },
        draw(g, side, dt) {
          if (sheet.width !== side) sheet.width = sheet.height = side; time += dt; if (calm && time > calm) { calm = 0; b.mood('neutral'); } b.step(dt); b.out.bare = plain; touches.step(dt); b.out.push = events.step(dt); b.out.world = world;
          const put = (paint) => { if (paint) { paint(side, dt); g.drawImage(sheet, 0, 0, side, side); } }; put(back); put(() => p.draw(to, side, b.out, dt, true)); put(front);
        }
      };
    }
    /* A clip as a video file, from a canvas and puppets of its own: the one on the page is left alone, and what changes there
       while it records does not change the film. destroy() ends it. */
    async function film(clip, options = {}) {
      await me.ready; if (art && art[1].whole) await art[1].whole;
      const side = clamp(round(num(options.size, 512)), 64, 1920) & ~1, type = filmType(side), c = clipOf(clip), plain = bare();
      if (!type) throw new Error('this browser cannot record video');
      if (!c) throw new Error('no such movement');
      if (!art) throw new Error('there is no character to film');
      const fps = clamp(num(options.fps, 30), 1, 60);
      const sheet = () => { const s = doc.createElement('canvas'); s.width = s.height = side; return [s, s.getContext('2d')]; };
      const [out, g] = sheet(), disc = global.getComputedStyle(el.querySelector('.ui-stage__disc')).backgroundColor;
      const back = options.back === undefined ? disc || 'black' : options.back;
      /* One layer of the picture: a puppet of its own on a sheet of its own. */
      const layer = ([what, pictures], moment) => { const [s, to] = sheet(), p = puppet(what, pictures); let was = 0; return (ms) => { p.draw(to, side, moment(ms), (ms - was) / 1000, true); was = ms; g.drawImage(s, 0, 0); }; };
      const scenery = (k) => {
        const s = seats[k].scene; if (!s || !s.art || seats[k].el.hasAttribute('data-ui-off')) return null;
        return layer(s.art, (ms) => { const m = { ch: { voice: 0 }, art: {}, hide: {}, order: {}, mask: {}, mouth: 'closed' }; Object.keys(s.loops).forEach((n) => { const l = s.loops[n], v = ms / 1000 / l.seconds + l.from; m.ch[n] = l.wave(v - floor(v)); }); return m; });
      };
      const layers = [scenery('back'), layer(art, (ms) => momentOf(c, ms, plain)), scenery('front')].filter(Boolean);
      const paint = (ms) => { g.clearRect(0, 0, side, side); if (back && back !== 'none') { g.fillStyle = 'black'; g.fillRect(0, 0, side, side); g.fillStyle = back; g.fillRect(0, 0, side, side); } layers.forEach((draw) => draw(ms)); };
      const end = new global.AbortController(), from = options.signal, cut = () => end.abort();
      if (over || (from && from.aborted)) cut(); if (from) from.addEventListener('abort', cut); films.add(end);
      let blob; try { blob = await tape(out, type[0], fps, c.length, paint, end.signal); } finally { films.delete(end); if (from) from.removeEventListener('abort', cut); }
      return { blob, type: blob.type, ext: type[1], seconds: c.length / 1000 };
    }

    brain = make(null, null); tell('state', { state: 'idle', idle: 'attentive' });
    const me = {
      el,
      state(s) { sounding = false; posed = null; cut = false; held = soft = false; flash = 0; if (s === 'auto') { led = false; talk = false; return brain.state('idle'); } led = true; talk = false; const got = brain.state(s); sounding = got === 'talking'; if (still) settle(); return got; },
      mood(m, amount) { reacting++; keep.mood = m; keep.much = amount; const got = brain.mood(m, amount); el.dataset.uiMood = got; if (still) settle(); return got; },
      level(v) { cut = false; if (num(+v) > .03) sounding = true; heard(clamp(num(+v))); return me; }, hear(v) { brain.hear(v); return me; }, viseme(v) { if (shapeOf(v) !== 'closed') { cut = false; sounding = true; } lastSound = told = clock; if (!led && !talk && shapeOf(v) !== 'closed') { talk = true; brain.state('talking'); } brain.viseme(v); return me; },
      say(given, time) { unread(); sounding = true; cut = false; lastSound = clock; if (!led && !talk) { talk = true; brain.state('talking'); } return brain.say(given, time || (ear && ear.time && ear.time()) || undefined); },
      stop() { if (spoken) { spoken.stop(); spoken = null; } sounding = false; unprompt(); if (ear && (talk || quiet < FEEL.afterStop)) { cut = true; quiet = 0; } reading = null; lastSound = -9; brain.stop(); if (talk) { talk = false; brain.state('idle'); } return me; },
      look(x, y) { keep.look = x === null || x === undefined ? null : [x, y]; brain.look(x, y); return me; }, play: (c, more) => brain.play(c, more), poke() { brain.poke(); return me; }, idle(n) { brain.idle(n); return me; },
      avatar(what) { me.ready = avatar(what); return me.ready; },
      audio(src) { if (ear) ear.end(); cut = false; quiet = 9; try { ear = listen(src, nudge); nudge(); } catch (e) { ear = null; emit('error', { error: e, where: 'audio', word: 'audio' }); } return !!ear; },
      mic(src) { if (micEar) micEar.end(); try { micEar = listen(src); } catch (e) { micEar = null; } return !!micEar; },
      lips(reader) { lips(reader); return me; },
      read, reply, speak, react, watch(on = true) { eyesOn(!!on); return me; }, follow, blocked,
      scene,
      /* One moment of a clip and nothing else, for an editor or an export: the character at rest, with the clip added. */
      pose(clip, ms, seconds = 0) {
        const c = clipOf(clip); if (!c || !doll || !ctx) return false;
        const m = momentOf(c, ms); if (!seconds) doll.reset();
        try { doll.draw(ctx, W, m, num(seconds), true); } catch (e) { return false; } posed = [c, ms]; return true;
      },
      film, standIn,
      on(type, fn) { listeners.set(type, (listeners.get(type) || []).concat(fn)); return () => listeners.set(type, (listeners.get(type) || []).filter((f) => f !== fn)); },
      supports() { return { rig: !!doll, lips: !!doll && doll.lips && el.dataset.uiFar !== '', channels: doll ? doll.channels() : [], clips: Object.keys(CLIPS).concat(rig ? Object.keys(rig.clips) : []), reactions: Object.keys(REACTIONS), moods: rig && rig.moods ? ['neutral'].concat(rig.moods.filter((m) => m !== 'neutral')) : Object.keys(MOODS), states: STATES.slice(), canvas: !!ctx, film: !!ctx && !!filmType(), motion: !still }; },
      /* step(0) only asks: no time has passed, so nothing is drawn. (A drawing without time is one that arrives at once.) */
      step(ms) { const was = posed; posed = null; catchHidden(num(ms)); let left = num(ms) / 1000; while (left > 1e-6) { const d = min(left, 1 / 60); step(d); left -= d; } const d = hold; hold = 0; if (d || was) paint(d); return brain.out; },
      get problem() { return problem; },
      /* A promise: true once the sheets of frames, which come after the character, are there too; false when one is missing. */
      get whole() { return Promise.resolve(me.ready).then((ok) => (ok && art && art[1].whole !== undefined ? art[1].whole : !!ok)); },
      get now() { return Object.assign({ still: !doll }, brain.now); }, get canvas() { return canvas; }, ready: null,
      destroy() { if (over) return; if (art) Object.values(art[1]).forEach(forget); if (spoken) spoken.stop(); spoken = null; eyesOn(false); unprompt(); over = true; films.forEach((f) => f.abort()); reading = null; unfollow(); if (homes.get(host) === me) homes.delete(host); if (load) load.abort(); Object.keys(seats).forEach((k) => { if (seats[k].load) seats[k].load.abort(); seats[k].scene = null; seats[k].el.replaceChildren(); }); cast.delete(onFrame); leave(); if (lids) lids.disconnect(); moves.disconnect(); doc.removeEventListener('close', nudge, true); doc.removeEventListener('fullscreenchange', nudge); if (see) see.disconnect(); if (fit) fit.disconnect(); if (calm && calm.removeEventListener) calm.removeEventListener('change', change); attr.disconnect(); doc.removeEventListener('ui-strings', words); lips(null); if (ear) ear.end(); if (micEar) micEar.end(); el.remove(); }
    };
    homes.set(host, me);
    let leave = () => {};
    if (o.audio) me.audio(o.audio);
    if (o.lips) lips(o.lips);
    if (o.watch) eyesOn(true);
    if (join) leave = join(onFrame, (ms) => me.step(ms)); else if (o.clock !== 'manual') { cast.add(onFrame); wake(); }
    me.avatar(o.avatar);
    ['back', 'front'].forEach((k) => { if (o[k]) scene(k, o[k]); });
    return me;
  }
  /* ---- Keeping what was made ----
     The kit's standard save bar (.ui-savebar) for a tool that has no fields to watch: it lies first in the tool and stays at the top of what scrolls.
     keeper(home, buttons) → { el, set(state, words) }. state: '' hides it; 'ready', 'saving', 'saved', 'error', 'aside'. The primary button is the last one. */
  function keeper(home, buttons) {
    const text = node('span', { class: 'ui-savebar__text', role: 'status' }), el = node('div', { class: 'ui-savebar', hidden: true }, text, ...buttons), main = buttons[buttons.length - 1];
    /* A control that the keyboard moves to stops under the bar, not behind it. */
    const room = () => { home.toggleAttribute('data-ui-savebar', !el.hidden); if (el.hidden) home.style.removeProperty('--ui-savebar-room'); else { home.setAttribute('data-ui-savebar', 'top'); home.style.setProperty('--ui-savebar-room', Math.ceil(el.offsetHeight + 28) + 'px'); } };
    home.prepend(el);
    return {
      el, get held() { return el.contains(el.getRootNode().activeElement); },
      set(state, words = '') {
        if (el.hidden !== !state || text.textContent !== words || (el.dataset.state || '') !== state) { el.hidden = !state; text.textContent = words; if (state) el.dataset.state = state; else el.removeAttribute('data-state'); room(); }
        if (state === 'saving') main.setAttribute('aria-busy', 'true'); else main.removeAttribute('aria-busy'); if (state === 'saved') main.setAttribute('aria-disabled', 'true'); else main.removeAttribute('aria-disabled');
      }
    };
  }

  /* open(file): a package someone chose or dropped. Only pictures inside it count. */
  async function open(file) {
    if (file.size > MAX.text) throw flaw('large', 'the package is too large');
    return check(JSON.parse(await file.text()), { dataOnly: true }).rig;
  }

  UI.stage = Object.assign(stage, { create: stage, clock: sharedClock, contract: 1, check, open, rigs: {}, scenes: {}, checkScene, states: STATES, follows: FOLLOWS, reactions: Object.keys(REACTIONS), ways: Object.keys(WAYS), senses: SENSES, sense, moods: Object.keys(MOODS), visemes: Object.keys(VISEMES), feel: FEEL, pace: PACE });
  UI.stage.sums = { keeper, tape, filmType, audioContext, cleanClip, mind, puppet, plan, pacer, snap, keyed, shapeOf, score, aimAt, shutAt, mouthOf, graphOf, stepsOf, walkerOf, laughAt, moodOf, aroundOf, pulls, springOf, chainOf, fleshOf, swingOf, softsOf, carried, eventsOf, EVENTS, touchesOf, TOUCHES, bodyOf, cleanSofts, SOFT_BODIES, COVERS, LEVELS, weightsOf, cleanSpring, SPRINGS, MATERIALS, takes: TAKES, MIGRATE, SHAPES, listen };
  UI.part('stage', /*@version*/'3.0.0', true);
})(typeof window !== 'undefined' ? window : globalThis);
