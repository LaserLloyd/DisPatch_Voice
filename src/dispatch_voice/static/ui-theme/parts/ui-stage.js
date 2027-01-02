/* GENERATED part ui-stage.js: CoreForge 3.0.0, drop-in bundle (ui-theme/).
   https://github.com/LaserLloyd/CoreForge . Do not edit this copy: update the whole
   folder (python ui-theme/update.py) and keep app styles in the app.
   body sha256: 97bb5d4b04cc6c44 */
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

  /* ---- Long work, in pieces ----
     What opening a character asks for (a body laid out, a shut eye painted) takes long on a slow computer, and the page stands still for as
     long as one piece of it lasts. So it is written as a generator that yields wherever it may be put down.
       atOnce(work)               all of it now, for who needs the answer
       await inPieces(work, on)   a few ms of it, then the page, and so on; null when on() says that nobody waits for it any more */
  const PIECE = 6;          // ms
  function atOnce(work) {
    let got = work.next();
    while (!got.done) got = work.next();
    return got.value;
  }
  async function inPieces(work, on = () => true) {
    for (;;) {
      const until = global.performance.now() + PIECE;
      do {
        const got = work.next();
        if (got.done) return got.value;
      } while (global.performance.now() < until);
      /* A page nobody sees may wait a second for its timers, and cannot be held up. */
      if (!doc.hidden) await new Promise((ok) => global.setTimeout(ok));
      if (!on()) {
        work.return();
        return null;
      }
    }
  }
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
      if (typeof a.image === 'string' && own(rig.images, a.image)) { a.at = Array.isArray(a.at) && a.at.length === 4 ? a.at.map((n) => num(n)) : [0, 0, size[0], size[1]]; if (a.crop) a.crop = Array.isArray(a.crop) && a.crop.length === 4 ? a.crop.map((n) => num(n)) : null; ['with', 'of'].forEach((k) => { if (typeof a[k] !== 'string' || a.face) delete a[k]; }); if (a.face) { a.face = cleanFace(a.face, a.at[2], a.at[3], rig.images, (what) => notes.push(where + ': ' + what)); delete a.crop; if (!a.face) { delete a.face; notes.push(where + ': its face cannot be read, so it does not move'); } } return a; }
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
    /* What is seen in a view of that name, when somebody set it: numbers only. */
    if (rig.views !== undefined) { const own1 = {}; VIEWS.forEach((k) => { const v = ownView(rig, k); if (v) own1[k] = { x: clamp(v.x, 0, size[0]), y: clamp(v.y, 0, size[1]), w: clamp(v.w, big / 64, big * 2) }; }); if (Object.keys(own1).length) rig.views = own1; else delete rig.views; }
    if (rig.shape !== 'full') delete rig.shape;          // for a stage that is not told a shape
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
    const edge = (v) => (Array.isArray(v) && v.length === 8 && v.every(point) ? v.map(point) : null);
    const H = raw.head, head = { x: num(H.x, w / 2), y: num(H.y, h / 2), w: clamp(num(H.w, w / 2), w / 50, w * 2), h: clamp(num(H.h, h / 2), h / 50, h * 2), turn: clamp(num(H.turn), -180, 180) }, apart = (a, b) => abs(a[0] - b[0]) + abs(a[1] - b[1]) > 1;
    const eyesOf = (list) => (Array.isArray(list) ? list : []).filter(plain).map((e) => ({ from: point(e.from), to: point(e.to), up: point(e.up), down: point(e.down), iris: point(e.iris), brow: point(e.brow), lid: colour(e.lid, ''), lash: colour(e.lash, '#2a1c22') })).filter((e) => e.from && e.to && e.up && e.down && apart(e.from, e.to)).slice(0, EYES);        /* theme-lint: allow */
    const eyes = eyesOf(raw.eyes), M = plain(raw.mouth) ? raw.mouth : {}, m = { from: point(M.from), to: point(M.to), top: point(M.top), bottom: point(M.bottom), chin: point(M.chin) };
    const mouth = m.from && m.to && m.top && m.bottom && m.chin && apart(m.from, m.to) ? Object.assign(m, { nose: num(M.nose, .7), open: clamp(num(M.open, 1), .1, 2), inside: colour(M.inside, '#3a1218'), tongue: colour(M.tongue, '#b4545c'), teeth: colour(M.teeth, '') }) : null;        /* theme-lint: allow */
    const rect = (v) => (Array.isArray(v) && v.length === 4 && v.every((n) => num(n, NaN) === n) && v[2] > 0 && v[3] > 0 ? v.slice() : null); if (mouth) { mouth.room = rect(M.room); mouth.above = edge(M.above); mouth.below = edge(M.below); }
    const bones = (Array.isArray(raw.bones) ? raw.bones : []).filter(plain).map((b) => ({ name: String(b.name || '').slice(0, 40), at: point(b.at), tip: point(b.tip), wide: num(Array.isArray(b.wide) ? b.wide[0] : b.wide), wide2: Array.isArray(b.wide) ? max(0, num(b.wide[1])) : max(0, num(b.wide2)), soft: max(0, num(b.soft)), piece: rect(b.piece), from: rect(b.from) || rect(b.piece), how: own(WAYS, b.how) ? b.how : 'sways', spring: cleanSpring(b.spring) })).filter((b) => b.at && b.tip && apart(b.at, b.tip)).slice(0, BONES);
    bones.forEach((b) => { const l = Math.hypot(b.tip[0] - b.at[0], b.tip[1] - b.at[1]); b.wide = clamp(b.wide || l * .4, l * .05, l * 3); });
    /* Takes: other pictures of this head. One that lacks its picture or the points it is for is left out, and the picture is bent as before. */
    const takes = { mouth: {}, eyes: {}, looks: {}, turns: {} }, given = plain(raw.takes) ? raw.takes : {}, fits = { mouth: (t) => mouth && t.mouth, eyes: (t) => eyes.length && t.eyes.length === eyes.length, looks: (t) => t.eyes.length || t.mouth, turns: (t) => t.nose || t.eyes.length };
    Object.keys(takes).forEach((kind) => { if (plain(given[kind])) Object.keys(given[kind]).forEach((name) => {
      const t = given[kind][name], at = plain(t) && Array.isArray(t.at) && t.at.length === 4 && t.at.every((n) => num(n, NaN) === n) && t.at[2] > 0 && t.at[3] > 0 ? t.at.slice() : null, q = plain(t) && plain(t.mouth) ? { from: point(t.mouth.from), to: point(t.mouth.to), top: point(t.mouth.top), bottom: point(t.mouth.bottom), chin: point(t.mouth.chin), above: edge(t.mouth.above), below: edge(t.mouth.below) } : {};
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
    const [front, back] = [raw.front, raw.back].map((v) => cleanShapes(v, point, images, note));
    return { ...down, ...(front.length ? { front } : {}), ...(back.length ? { back } : {}), bones, soft: softs, pieces: typeof raw.pieces === 'string' && own(images, raw.pieces) ? raw.pieces : '', takes, strips, speaks: /^(still|bent)$/.test(raw.speaks) ? raw.speaks : '', drawn: raw.drawn === true, keep: typeof raw.keep === 'string' ? raw.keep : '', keeps: (Array.isArray(raw.keeps) ? raw.keeps : []).filter((k) => Array.isArray(k) && k.length === 3 && k.every((x) => num(x, NaN) === x)), head, neck: point(raw.neck) || [head.x, head.y + head.h * .6], eyes, mouth };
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
    const who = Object.assign({ energy: .5, curiosity: .5, sleepiness: .5, sleep: true, life: 1 }, o.personality);
    const alive = clamp(num(who.life, 1));                    // how much of the breath and the small sway there is between blinks and glances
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
        const mute = lips() ? 1 : PACE.still.more, L = PACE.life, calm = L.size * alive * (L.least + (1 - L.least) * (.5 + .5 * wander(now, L.lull, seed + 9))) * (calmer += ((speaks ? .6 : 1) - calmer) * (1 - exp(-dt / .3))), life = (n) => (wander(now, L.slow, seed + n) * .75 + wander(now, L.quick, seed + n + 40) * .25) * calm, add = (k, v) => { ch[k] = (ch[k] || 0) + v; };
        add('head.turn', life(1)); add('head.tilt', life(2)); add('head.nod', life(3) * .8 + under[0] * mute); add('head.tilt', under[0] * .12);
        /* The shoulders come after the head, and a little. */
        const go = 1 - exp(-dt / PACE.body.late); late.turn += ((ch['head.turn'] || 0) - late.turn) * go; late.nod += ((ch['head.nod'] || 0) - late.nod) * go; add('body.lean', late.turn * PACE.body.share); add('body.rise', -late.nod * PACE.body.rise); out.shoulders = late.turn;
      }
      const you = soft && w && a.gaze === 'you' ? PACE.head.back : 0; ch['eyes.x'] = eyes.x - (head.val['head.turn'] || 0) * you; ch['eyes.y'] = eyes.y - (ch['head.nod'] || 0) * you * .6; ch.lids = max(lids, blink); if (has('head.around')) { /* The small turn of the front picture goes before the drawn ones come. */ ahead += ((sideEyes || side ? 0 : 1) - ahead) * (1 - exp(-dt / .045)); ch['head.turn'] = (ch['head.turn'] || 0) * ahead; ch['head.around'] = w ? side : 0; if (side) ch['body.lean'] = (ch['body.lean'] || 0) + side * .12; } ch['brows.lift'] = lift + (soft ? under[1] * (lips() ? 1 : PACE.still.more) : 0); ch['brows.tilt'] = tilt; ch.voice = voice * w; ch.breath = w ? alive * (.5 - .5 * cos(2 * PI * breathT)) : 0;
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
        const ha = soft && p.name === 'laugh' ? laughAt(p.t / 1000) : null; if (ha) laugh = Object.assign(ha, { t: p.t / 1000 }); if (soft && p.name === 'laugh') { if (ha) { const n = PACE.laugh; ch['head.nod'] = (ch['head.nod'] || 0) - n.nod * ha.size + n.nod * .5 * ha.shake; ch['body.rise'] = (ch['body.rise'] || 0) + n.shake * .5 * ha.shake; if (!speaks && !p.end) art.mouth = ha.open > .7 ? 'open' : ha.open > .3 ? 'wide' : 'smile'; } return; }
        at(c, p.t, out, p.w * (soft && own(PACE.clips, p.name) ? PACE.clips[p.name] : 1), p.side, !p.end); if (soft && ch.lids > 1) ch.lids = 1;
      });
      if (soft && read1) delete art.mouth;                                                       // a sentence keeps the mouth to its end, also where the lips close
      /* For a picture that is bent: how much of each sound is in the mouth, and the mood that stays in its corners while it talks. */
      const said1 = w && mouthNow && !(art.mouth && !speaks) ? mouthNow : null; out.lips = said1 && said1.lips; out.jaw = said1 ? said1.jaw : null; out.shut = shuts[0]; out.press = shuts[1];
      /* The same for a mouth that plays pictures (strip.js): the sentence and the moment in it, or the one sound that is heard now. */
      out.say = !w || (art.mouth && !speaks) ? null : read1 ? Object.assign(read1, { volume }) : shuts[0] ? { sound: 'PP', size: 0 } : saying; out.mien = shut; out.look = { name: mood, much }; out.laugh = laugh; out.talks = w && state === 'talking'; out.lives = soft ? w * alive : 0; out.seed = seed;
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
    const graph = graphOf(strip), front = graph.key('front'), places = [[0, -1]], before = new Map(); let x = 0, v = 0, goal = 0;
    ['left', 'right'].forEach((s, n) => {
      let from = 0, last = front; const sign = n ? 1 : -1; Object.keys(strip.keys).filter((k) => k.startsWith(s)).map((k) => [num(parseFloat(k.slice(s.length)), 30), strip.keys[k]]).sort((a, b) => a[0] - b[0])
        .forEach(([to, f]) => { const way = graph.way(last, f); way.forEach((g, i) => { if (!i) return; places.push([sign * (from + (to - from) * i / (way.length - 1)), g]); if (!before.has(g) && g !== front) before.set(g, way[i - 1]); }); from = to; last = f; });
    });
    const ends = [min(...places.map((p) => p[0])), max(...places.map((p) => p[0]))];
    return {
      before,          // of each frame, the one that comes before it from the front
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
  function* figureOf(image, size, h) {
    const N = 128, c = canvasOf(N, N), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(image, 0, 0, N, N); const m = g.getImageData(0, 0, N, N), d = m.data, back = new Uint8Array(N * N), list = [], apart = (i, j) => abs(d[i * 4] - d[j * 4]) + abs(d[i * 4 + 1] - d[j * 4 + 1]) + abs(d[i * 4 + 2] - d[j * 4 + 2]);
    yield; const from = (i, j) => { if (!back[i]) { back[i] = 1; list.push([i, j]); } }; for (let i = 0; i < N; i++) { from(i, i); if (i < h.y / size[1] * N) { from(i * N, i * N); from(i * N + N - 1, i * N + N - 1); } }
    while (list.length) { const [i, seed] = list.pop(), x = i % N; for (const j of [x ? i - 1 : -1, x < N - 1 ? i + 1 : -1, i - N, i + N]) if (j >= 0 && j < N * N && !back[j] && apart(i, j) < 20 && apart(j, seed) < 90) { back[j] = 1; list.push([j, seed]); } }
    yield; let inside = 0, wrong = 0, all = 0; for (let i = 0; i < N * N; i++) { all += back[i]; const x = ((i % N + .5) / N * size[0] - h.x) / (h.w * .42), y = ((floor(i / N) + .5) / N * size[1] - h.y) / (h.h * .42); if (x * x + y * y < 1) { inside++; wrong += back[i]; } } if (all < N * N * .08 || wrong > inside * .03) return null;
    let f = Float32Array.from(back, (v) => 1 - v); const wide = function* (r, how) { for (const step of [1, N]) { yield; f = f.map((_, i) => { const at = step === 1 ? i % N : floor(i / N); let v = how === 'most' ? 0 : 0, n = 0; for (let k = max(-r, -at); k <= min(r, N - 1 - at); k++) { v = how === 'most' ? max(v, f[i + k * step]) : v + f[i + k * step]; n++; } return how === 'most' ? v : v / n; }); } };
    yield; yield* wide(8, 'most'); yield* wide(3, 'mean'); yield* wide(3, 'mean'); f.forEach((v, i) => { d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v * 255; d[i * 4 + 3] = 255; }); g.putImageData(m, 0, 0); return c;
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
     Based on: linear elasticity (the Navier-Cauchy equation) on a grid, with waves that run out from a blow as in Dynamic Kelvinlets (de
     Goes and James, SIGGRAPH 2018), a tie to what carries it (a Winkler foundation), soft tissue that gets stiffer the more it is
     stretched and is already stretched by its own weight (Y. C. Fung, Biomechanics), inner friction that grows with the change of shape
     (Kelvin and Voigt), frames that turn and speed up (d'Alembert), and semi-implicit Euler in small fixed steps, with implicit sums for
     what could grow without end (Baraff and Witkin, SIGGRAPH 1998). Own code. One spring moves a part as one lump. Here every place of
     it has its own weight and hangs on its neighbours, so a blow starts where it lands and runs through the rest, what is pressed in
     comes out around it, and what is far from the bone comes last. It knows no pictures, no body and no up or down:

       const b = fleshOf({ w, h, free, hold, thick, hz: 2, damp: .2, ripple: .45, firm: 1, most: 6, drawn: [0, 1] });
       b.step(dt, [x, y, angle, z], [gx, gy]);      // where what carries it is now, and which way weight pulls it, seen from the part
       b.hit({ at, to: [1, 0, -.6], size, hard });      // a slap, a poke, a drop of water
       const p = b.press({ at, size }); p.to([x, y, z]); p.free();      // a hand that stays: pushes, pulls, lets go

     Lengths in cells of its grid. free: 0 where it is held fast, 1 where it may move. hold: how firmly each place is tied to what is
     behind it, 1 as usual: the same all over for what faces us, more towards one side for what hangs from there. thick: how thick it is
     there; thin places stay flat. weighs: how much of its own weight a place feels, 0 for a background that only goes along. joined: how
     well a place hands on to its neighbours, low in a fold between two halves, so that each half swings by itself and still knocks on
     the other; apart: how unlike the two halves are, 0 for twins in step.
     x, y of what carries it: where the pivot is, in the picture; angle in radians, from x towards y. The grid turns with it.
     hz: how often it would swing in a second, down and up again, if nothing slowed it; measured on this very shape and not guessed.
     What slows it (damp), and how softly it is caught at the start of its way down (sink), make what is seen up to a third slower, most of
     all when it swings only a little. ripple: how much of its stiffness lies between
     neighbours: 0 a lump of jelly on many springs, 1 a drum. firm: how hard it is to press together. most: beyond this it gets stiffer
     and stiffer. sag: the share of its most that a weight of 1 makes it hang. drawn: the weight it was drawn under. Under that same
     weight it stands as drawn, at nothing but noughts, and as it hangs already it turns slowly at the top and quickly at the bottom.
     Left out, it was drawn without weight, and any weight makes it sag.
     late: how many seconds after the rest each place feels what its carrier does: a jerk runs through it from where it hangs. sink: how
     much stiffer it is against going down than up, seen from its weight: 3 four times as much. Soft tissue is measured so (Cai and
     others, 2018): it flies up softly, turns there slowly, and is caught sharply below. meets: a way, and how much stiffer it is that
     way than the other: a half of a pair goes outwards easily and is stopped sooner towards the other one. open: its border is free and not held.
     solid: it is a part of a body in space and not of a picture (flesh-figure.js). Then `drawn` and the weight have a third number, and
     what carries it is told as it feels it itself, already seen from the part: [x, y, turn, z, fore, side], where the last two are its
     other two turns: fore takes y into z, side takes x into z.
     b.at: x, y, z of every place, z towards us. After hit or step the same calls give the same numbers, always. */
  const DEEP = .5;          // of a body in space: how far from where it is held the weight of a place lies, as a share of its thickness
  const STEPS_MOST = 8;          // inner steps in one step, at most
  const fleshOf = (options) => atOnce(fleshIn(options));
  /* The same in pieces (pieces.js): finding its scale is most of the work. */
  function* fleshIn({
    w, h, free, hold, thick, weighs, joined, late,
    hz = 2, damp = .2, ripple = .45, firm = 1, most = 6, sag = .5, sink = 0, apart = .16, meets = null,
    drawn = [0, 0], open = false, pivot = [w / 2, h / 2], solid = false
  }) {
    const count = w * h;
    const listOr = (list, value) => list || new Float32Array(count).fill(value);
    const mayMove = listOr(free, 1), thickness = listOr(thick, max(w, h) * .3);
    const feels = listOr(weighs, 1), joins = listOr(joined, 1);
    const tie = Float32Array.from(listOr(hold, 1));
    const live = Int32Array.from({ length: count }, (_, i) => i).filter((i) => mayMove[i] > .5), liveCount = live.length;
    /* Places in threes: x, y, z. at: as drawn; p, v, force: place, speed and push; lies: how it hangs as drawn; lieForce: what holds
       that up. */
    const at = new Float32Array(count * 3), p = new Float32Array(count * 3);
    const v = new Float32Array(count * 3), force = new Float32Array(count * 3);
    const lies = new Float32Array(count * 3), lieForce = new Float32Array(count * 3);

    /* The halves: what hangs together without a fold and has weight of its own. They are never twins: every other one, by size, is a
       little firmer. */
    const lobes = lobesOf();
    const halfOf = new Int8Array(count);
    lobes.sort((a, b) => b.length - a.length || a[0] - b[0]).forEach((lobe, n) => lobe.forEach((i) => { halfOf[i] = n % 2 ? -1 : 1; }));
    const firmer = (i) => (lobes.length > 1 ? 1 + halfOf[i] * apart / 2 : 1);
    live.forEach((i) => { tie[i] = max(.01, tie[i]) * firmer(i); });

    function lobesOf() {
      const seen = new Uint8Array(count), found = [];
      const whole = (i) => mayMove[i] > .5 && joins[i] >= .5 && feels[i] > .5;
      live.forEach((start) => {
        if (seen[start] || !whole(start)) return;
        const todo = [start], lobe = [];
        seen[start] = 1;
        found.push(lobe);
        while (todo.length) {
          const i = todo.pop(), x = i % w;
          lobe.push(i);
          [x && i - 1, x < w - 1 && i + 1, i >= w && i - w, i < count - w && i + w].forEach((j) => {
            if (j !== false && !seen[j] && whole(j)) {
              seen[j] = 1;
              todo.push(j);
            }
          });
        }
      });
      return found;
    }

    /* Neighbours: the two places and how well they are joined; those of a fold last, with the way they face. Then squares of four, for
       what is pressed together. */
    const near = [], fold = [], squares = [];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        [[x < w - 1, i + 1], [y < h - 1, i + w]].forEach(([inside, j], axis) => {
          if (!inside || !(open ? mayMove[i] > .5 && mayMove[j] > .5 : mayMove[i] > .5 || mayMove[j] > .5)) return;
          const joint = min(joins[i], joins[j]), parted = joint < .5;
          (parted ? fold : near).push([i * 3, j * 3, parted ? joint * joint : joint * firmer(mayMove[i] > .5 ? i : j), axis]);
        });
        if (x >= w - 1 || y >= h - 1) continue;
        const corners = [i, i + 1, i + w, i + w + 1];
        if (!(open ? corners.every((k) => mayMove[k] > .5) : corners.some((k) => mayMove[k] > .5))) continue;
        squares.push([i * 3, min(...corners.map((k) => joins[k])), .25 / max(1, corners.reduce((sum, k) => sum + thickness[k], 0) / 4)]);
      }
    }
    const links = near.concat(fold), plainLinks = near.length;
    const linkFrom = Int32Array.from(links, (l) => l[0]), linkTo = Int32Array.from(links, (l) => l[1]);
    const linkJoint = Float32Array.from(links, (l) => l[2]), linkAxis = Int8Array.from(links, (l) => l[3]);
    const squareAt = Int32Array.from(squares, (q) => q[0]), squareJoint = Float32Array.from(squares, (q) => q[1]);
    const squareLift = Float32Array.from(squares, (q) => q[2]);

    /* What is in a half stays in it: which way each place of its surface must go to make room, and how much room that is. */
    const rooms = lobes.map((lobe) => {
      const way = new Float32Array(lobe.length * 3);
      let all = 0;
      lobe.forEach((i, n) => {
        const x = i % w;
        way[n * 3] = x && x < w - 1 ? (thickness[i - 1] - thickness[i + 1]) / 2 : 0;
        way[n * 3 + 1] = i >= w && i < count - w ? (thickness[i - w] - thickness[i + w]) / 2 : 0;
        way[n * 3 + 2] = 1;
        for (let a = 0; a < 3; a++) all += way[n * 3 + a] ** 2;
      });
      return { at: Int32Array.from(lobe, (i) => i * 3), way, all };
    });

    /* Stiffness: of the tie, between neighbours, against being pressed together, and against losing what is in it. */
    let tieK = 1, linkK = 0, squareK = 0, roomK = 0;

    /* What pulls every place back, for places `p`, and the friction `rub` between neighbours at speeds `u`. What one place gives the
       next one gets, so nothing is won or lost but by friction. In a fold two halves part easily and meet hard; `shut` is false where
       only the parting counts. */
    function tugs(p, u, out, rub, shut) {
      out.fill(0);
      for (let n = 0; n < liveCount; n++) {
        const j = live[n] * 3, k = tieK * tie[live[n]];
        out[j] = -k * p[j];
        out[j + 1] = -k * p[j + 1];
        out[j + 2] = -k * 1.6 * p[j + 2];
      }
      for (let n = 0; n < linkFrom.length; n++) {
        const i = linkFrom[n], j = linkTo[n], k = linkK * linkJoint[n], r = rub * linkJoint[n];
        let x = (p[j] - p[i]) * k + (u[j] - u[i]) * r;
        let y = (p[j + 1] - p[i + 1]) * k + (u[j + 1] - u[i + 1]) * r;
        const z = (p[j + 2] - p[i + 2]) * k + (u[j + 2] - u[i + 2]) * r;
        if (n >= plainLinks && shut) {
          const axis = linkAxis[n], gap = p[j + axis] - p[i + axis];
          if (gap < 0) {
            const push = gap * linkK + min(0, u[j + axis] - u[i + axis]) * rub;
            if (axis) y = push; else x = push;
          }
        }
        out[i] += x;
        out[i + 1] += y;
        out[i + 2] += z;
        out[j] -= x;
        out[j + 1] -= y;
        out[j + 2] -= z;
      }
      if (squareK) tugSquares(p, out);
      if (roomK) tugRooms(p, out);
    }
    /* a b over d e: what makes the square larger, or thicker, is pressed out of the places around it. */
    function tugSquares(p, out) {
      const row = w * 3;
      for (let n = 0; n < squareAt.length; n++) {
        const a = squareAt[n], b = a + 3, d = a + row, e = d + 3, lift = squareLift[n];
        const swell = (p[b] + p[e] - p[a] - p[d] + p[d + 1] + p[e + 1] - p[a + 1] - p[b + 1]) / 2
          + (p[a + 2] + p[b + 2] + p[d + 2] + p[e + 2]) * lift;
        const push = squareK * squareJoint[n] * swell / 2, up = push * 2 * lift;
        out[a] += push;
        out[a + 1] += push;
        out[b] -= push;
        out[b + 1] += push;
        out[d] += push;
        out[d + 1] -= push;
        out[e] -= push;
        out[e + 1] -= push;
        out[a + 2] -= up;
        out[b + 2] -= up;
        out[d + 2] -= up;
        out[e + 2] -= up;
      }
    }
    function tugRooms(p, out) {
      for (let k = 0; k < rooms.length; k++) {
        const { at: places, way, all } = rooms[k];
        let gain = 0;
        for (let n = 0, r = 0; n < places.length; n++, r += 3) {
          const j = places[n];
          gain += p[j] * way[r] + p[j + 1] * way[r + 1] + p[j + 2] * way[r + 2];
        }
        gain *= roomK / all;
        for (let n = 0, r = 0; n < places.length; n++, r += 3) {
          const j = places[n];
          out[j] -= gain * way[r];
          out[j + 1] -= gain * way[r + 1];
          out[j + 2] -= gain * way[r + 2];
        }
      }
    }

    /* How it lies under a pull (conjugate gradients), with `more` stiffness of its own at each place; it starts from what x holds. */
    const numbers = new Int32Array(liveCount * 3);
    live.forEach((i, n) => { for (let a = 0; a < 3; a++) numbers[n * 3 + a] = i * 3 + a; });
    const dot = (a, b) => {
      let sum = 0;
      for (let n = 0; n < numbers.length; n++) sum += a[numbers[n]] * b[numbers[n]];
      return sum;
    };
    function settle(load, more, x) {
      const left = new Float32Array(count * 3), way = new Float32Array(count * 3);
      const tug = new Float32Array(count * 3), size = numbers.length;
      const pull = (a) => {
        tugs(a, a, tug, 0, false);
        for (let n = 0; n < size; n++) {
          const k = numbers[n];
          tug[k] -= more[k] * a[k];
        }
      };
      pull(x);
      numbers.forEach((k) => { way[k] = left[k] = load[k] + tug[k]; });
      let far = dot(left, left);
      const enough = dot(load, load) * 1e-6;
      for (let round1 = 0; round1 < 400 && far > enough; round1++) {
        pull(way);
        const stride = -far / dot(way, tug);
        for (let n = 0; n < size; n++) {
          const k = numbers[n];
          x[k] += stride * way[k];
          left[k] += stride * tug[k];
        }
        const now = dot(left, left), keep = now / far;
        far = now;
        for (let n = 0; n < size; n++) {
          const k = numbers[n];
          way[k] = left[k] + keep * way[k];
        }
      }
      return x;
    }

    /* Everything is scaled so that hz is true for small swings about the way it was drawn, and so that a weight of 1 makes it hang by
       its sag. */
    const weighty = sqrt(max(1, live.filter((i) => feels[i] > .5).length));
    const lobeWide = lobes.length ? sqrt(lobes[0].length) : weighty;
    const spread = clamp(ripple, 0, .98);
    linkK = spread / (1 - spread) * weighty * weighty / 40;
    squareK = linkK * 3 * max(0, firm);
    roomK = (1 + 18 * linkK / weighty / weighty) * 100 * max(0, firm);
    const w0 = PI * hz * (1 + 1 / sqrt(1 + sink)), w2 = w0 * w0;
    const deep = solid ? num(drawn[2]) : 0, heavy = solid ? Math.hypot(drawn[0], drawn[1], deep) : Math.hypot(drawn[0], drawn[1]);
    const way = heavy ? [drawn[0] / heavy, drawn[1] / heavy, deep / heavy] : [0, 1, 0];
    const hangFar = sag * most * (heavy || 1);
    /* Beyond its most: the stiffness that comes on top, by how far it is, squared. */
    const perMost2 = 1 / (most * most), endK = .6 * w2, stiffer = (far) => endK * far * (1 + far);
    const far2 = (list, j) => (list[j] ** 2 + list[j + 1] ** 2 + list[j + 2] ** 2) * perMost2;
    const [meetX, meetY, stops] = meets || [0, 0, 0], stopK = stops * w2;
    let scale = 1, hangScale = 0;
    yield* findScale();
    const { eased, firmed } = yield* easeLinks();
    tieK *= scale;
    linkK *= scale;
    squareK *= scale;
    roomK *= scale;
    const pullK = hangScale * scale / (heavy || 1), hangs = heavy && hangFar;
    if (!hangs) lies.fill(0);
    live.forEach((i) => {
      const j = i * 3, k = stiffer(far2(lies, j));
      for (let a = 0; a < 3; a++) lieForce[j + a] = k * lies[j + a];
    });

    /* The step has to be as short as the stiffest swing asks for. What holds a place to its neighbours can be made much stiffer than
       what holds the whole: the whole then swings no other way, but the step would get too short to reckon with. So that is as stiff as
       STEPS_MOST inner steps carry, and no stiffer: firm gives way first, ripple only when that is not enough, and hz stays what it is.
       Gives what is left of ripple (eased) and of firm (firmed), 1 when all is. */
    function stiffestOf(k) {
      const ties = live.reduce((most1, i) => max(most1, tie[i]), 0) * tieK * k * 1.6 + (sink + stops) * w2;
      return [ties, (max(8 * linkK, 4 * (linkK + squareK)) * (1 + apart / 2) + roomK) * k];
    }
    function* easeLinks() {
      const most1 = 1.3 * (STEPS_MOST / STEP) ** 2;
      let left1 = 1, firm1 = 1;
      for (let turn = 0; turn < 8; turn++) {
        const [ties, links] = stiffestOf(scale), rippling = 8 * linkK * (1 + apart / 2) * scale;
        if (ties + links <= most1) break;
        const share = (most1 * .98 - ties - rippling) / (links - rippling);
        const k = share > 0 && links > rippling ? clamp(share, .01, 1) : .01;
        const less = share > 0 ? 1 : clamp((most1 * .95 - ties) / rippling, .01, 1);
        firm1 *= k;
        left1 *= less;
        linkK *= less;
        squareK *= k;
        roomK *= k;
        yield* findScale();
      }
      return { eased: left1, firmed: firm1 };
    }
    function* findScale() {
      const load = new Float32Array(count * 3), more = new Float32Array(count * 3);
      const even = new Float32Array(count * 3), slowest = new Float32Array(count * 3);
      const some = live.some((i) => feels[i] > 0);
      live.forEach((i) => {
        const k = some ? feels[i] : 1;
        load[i * 3] = way[0] * k;
        load[i * 3 + 1] = way[1] * k;
        load[i * 3 + 2] = way[2] * k;
      });
      /* The slowest swing (inverse iteration, Rayleigh's quotient). */
      const fit = function* () {
        yield settle(load, more, even);
        const swing = settle(even, more, slowest);
        scale = w2 * dot(swing, swing) / dot(even, swing);
        yield;
      };
      if (!liveCount) return;
      for (let turn = 0; turn < (hangFar ? 4 : 1); turn++) {
        if (!turn) yield* fit();
        else if (heavy) {
          live.forEach((i) => {
            const j = i * 3, far = far2(lies, j);
            for (let a = 0; a < 3; a++) more[j + a] = (stiffer(far) + endK * (1 + 2 * far) * 2 * lies[j + a] ** 2 * perMost2) / scale;
          });
          yield* fit();
        }
        if (!hangFar) break;
        live.forEach((i) => {
          const j = i * 3;
          more[j] = more[j + 1] = more[j + 2] = stiffer(far2(lies, j)) / scale;
        });
        if (turn) live.forEach((i) => { for (let a = 0; a < 3; a++) lies[i * 3 + a] *= 1 / hangScale; });
        yield settle(load, more, lies);
        let top = 0;
        live.forEach((i) => { top = max(top, solid ? Math.hypot(...lies.subarray(i * 3, i * 3 + 3)) : Math.hypot(lies[i * 3], lies[i * 3 + 1])); });
        hangScale = hangFar / top;
        numbers.forEach((k) => { lies[k] *= hangScale; });
      }
    }

    /* The step follows from the stiffest swing this grid can make: beside each other 4 (link + square), crosswise 8 link. Friction is
       never more than an eighth a step, and what grows with the way (stiffer, hands) is summed with how it will grow in the step: so no
       option, blow or hand can shake it to pieces. */
    const [stiffestTie, stiffestLink] = stiffestOf(1), stiffest = stiffestTie + stiffestLink;
    const inner = max(1, Math.ceil(STEP * sqrt(stiffest / 1.3))), step1 = STEP / inner;
    const drag = 2 * damp * w0, thickAir = drag * .8 / w2 * linkK * step1, rub = thickAir / (1 + 8 * thickAir) / step1;
    /* What is softly tied is mostly fat, and loses more of its swing: that is why the far end comes last. But not so much that it
       creeps. */
    const meanTie = live.reduce((sum, i) => sum + tie[i], 0) / max(1, liveCount);
    const loss = Float32Array.from(live, (i) => min(max(drag, 1.4 * w0), drag * min(3, meanTie / tie[i]) ** .75));
    const still = .003 * most, reach = max(w, h) / 2;
    const armX = Float32Array.from(live, (i) => (i % w - pivot[0]) * feels[i]);
    const armY = Float32Array.from(live, (i) => (floor(i / w) - pivot[1]) * feels[i]);
    const grip = new Float32Array(count), none = [0, 0, 0, 0, 0, 0];
    const armZ = Float32Array.from(live, (i) => thickness[i] * DEEP * feels[i]);
    /* What the carrier did in the last steps, for the places that hear of it later. */
    const wait = Float32Array.from(live, (i) => (late ? max(0, late[i]) / step1 : 0)), waitSteps = Int32Array.from(wait, floor);
    const memory = Math.ceil(wait.reduce((a, b) => max(a, b), 0)) + 2, heard = new Float64Array(memory * 6);
    const sinkK = sink * w2, sinkEase = .04 * most, turnMost = 10 * hz * most / reach;
    let tick = 0, quiet = memory, downX = 0, downY = 0, downZ = 0;
    let was = null, moves = none, felt = null, left = 0, rests = true, hung = drawn, hands = [], blows = [], shoves = [];
    let hauls = null, hauled = false;          // what lies on it pulls at each place, two numbers each (haul)

    const rest = () => {
      v.fill(0);
      heard.fill(0);
      quiet = memory;
      left = 0;
      rests = true;
    };
    const reset = () => {
      at.fill(0);
      p.fill(0);
      rest();
      was = felt = null;
      moves = none;
      hung = drawn;
      blows = [];
      shoves = [];
      hauled = false;
    };
    /* A soft round spot: 1 in its middle. */
    const spot = (middle, size) => {
      const list = [];
      live.forEach((i) => {
        const x = i % w - middle[0], y = floor(i / w) - middle[1], much = exp(-(x * x + y * y) / (size * size));
        if (much > .01) list.push([i, much]);
      });
      return list;
    };

    function pushBlows() {
      blows.forEach((b) => {
        const k = sin(PI * clamp((b.t + step1 / 2) / b.long)) * PI / 2 / b.long;
        b.where.forEach(([i, much]) => { for (let a = 0; a < 3; a++) force[i * 3 + a] += b.to[a] * much * k; });
        b.t += step1;
      });
      if (blows.some((b) => b.t >= b.long)) blows = blows.filter((b) => b.t < b.long);
    }
    function pushHands() {
      grip.fill(0);
      hands.forEach((hand) => {
        for (let a = 0; a < 3; a++) hand.now[a] += hand.go[a] * step1;
        hand.where.forEach(([i, much]) => {
          const k = hand.k * (much - .35), c = 2 * sqrt(hand.k) * (much - .35);
          grip[i] += (k * step1 + c) * step1;
          for (let a = 0; a < 3; a++) force[i * 3 + a] += k * (hand.now[a] * much - p[i * 3 + a]);
        });
      });
    }
    /* One small step. pullX, pullY: how much more weight pulls than when it was drawn. Gives how much it still stirs, when it is the
       last of a picture. */
    function small(pullX, pullY, spin, last, pullZ = 0, fore = 0, side = 0) {
      tugs(p, v, force, rub, true);
      if (blows.length) pushBlows();
      for (let n = 0; n < shoves.length; n++) {
        force[shoves[n][0] * 3] += shoves[n][1];
        force[shoves[n][0] * 3 + 1] += shoves[n][2];
      }
      if (hauled) {
        for (let n = 0; n < liveCount; n++) {
          const i = live[n];
          force[i * 3] += hauls[i * 2];
          force[i * 3 + 1] += hauls[i * 2 + 1];
        }
      }
      const held = hands.length > 0;
      if (held) pushHands();
      let stirs = 0;
      const out = spin * spin, told = quiet < memory, head = tick % memory, dt2 = step1 * step1;
      for (let n = 0; n < liveCount; n++) {
        const i = live[n], j = i * 3;
        if (told) {
          const steps = waitSteps[n], part = wait[n] - steps, much = feels[i];
          const m = ((head - steps + memory) % memory) * 6, l = ((head - steps - 1 + memory * 2) % memory) * 6;
          const turned = heard[m + 2] * (1 - part) + heard[l + 2] * part;
          v[j] -= (heard[m] * (1 - part) + heard[l] * part) * much - turned * armY[n];
          v[j + 1] -= (heard[m + 1] * (1 - part) + heard[l + 1] * part) * much + turned * armX[n];
          v[j + 2] -= (heard[m + 3] * (1 - part) + heard[l + 3] * part) * much;
          if (solid) {
            const nods = heard[m + 4] * (1 - part) + heard[l + 4] * part, turns = heard[m + 5] * (1 - part) + heard[l + 5] * part;
            v[j] += turns * armZ[n];
            v[j + 1] += nods * armZ[n];
            v[j + 2] -= nods * armY[n] + turns * armX[n];
          }
        }
        const below = sinkK ? max(0, p[j] * downX + p[j + 1] * downY + p[j + 2] * downZ) : 0, up = below * below / (below + sinkEase) * sinkK;
        const aside = stopK ? max(0, p[j] * meetX + p[j + 1] * meetY) : 0, back = aside * aside / (aside + sinkEase) * stopK;
        const x = p[j] + lies[j], y = p[j + 1] + lies[j + 1], z = p[j + 2] + lies[j + 2];
        const far = (x * x + y * y + z * z) * perMost2, end = endK * far * (1 + far);
        const slower = 1 / (1 + loss[n] * step1 + ((below ? sinkK : 0) + (aside ? stopK : 0)) * step1 * step1 + endK * far * (3 + 5 * far) * step1 * step1
          + (held ? grip[i] : 0));
        const wasX = v[j], wasY = v[j + 1], wasZ = v[j + 2];
        /* What turns throws it outwards, away from the line it turns about. */
        const outZ = solid ? (fore * fore + side * side) * armZ[n] + spin * (side * armY[n] - fore * armX[n]) : 0;
        if (solid) {
          const across = side * armX[n] + fore * armY[n];
          force[j] += side * across - spin * fore * armZ[n];
          force[j + 1] += fore * across + spin * side * armZ[n];
        }
        const pushX = force[j] - end * x + lieForce[j] + pullX * feels[i] + out * armX[n] - up * downX - back * meetX;
        const pushY = force[j + 1] - end * y + lieForce[j + 1] + pullY * feels[i] + out * armY[n] - up * downY - back * meetY;
        const vx = v[j] = (wasX + pushX * step1) * slower;
        const vy = v[j + 1] = (wasY + pushY * step1) * slower;
        const vz = v[j + 2] = (wasZ + (force[j + 2] - end * z + lieForce[j + 2] + pullZ * feels[i] + outZ - up * downZ) * step1) * slower;
        p[j] += vx * step1;
        p[j + 1] += vy * step1;
        p[j + 2] += vz * step1;
        if (last) {
          const faster = (vx - wasX) ** 2 + (vy - wasY) ** 2 + (vz - wasZ) ** 2;
          stirs = max(stirs, (vx * vx + vy * vy + vz * vz) / w2 + faster / (dt2 * w2 * w2));
        }
      }
      tick++;
      quiet++;
      heard.fill(0, (tick % memory) * 6, (tick % memory) * 6 + 6);
      return stirs;
    }

    /* The energy in it, for checks: it only ever falls when nothing pushes. A speed belongs half a step before its place, so half a
       step is added. */
    function energy() {
      const tug = new Float32Array(count * 3), endEnergy = (r) => endK * r * r * perMost2 * (1 / 4 + r * perMost2 / 6);
      const pullX = felt ? (felt[0] - drawn[0]) * pullK : 0, pullY = felt ? (felt[1] - drawn[1]) * pullK : 0;
      const pullZ = felt && solid ? (num(felt[2]) - deep) * pullK : 0;
      let sum = 0;
      tugs(p, p, tug, 0, true);
      live.forEach((i) => {
        const j = i * 3;
        let r = 0, r0 = 0;
        for (let a = 0; a < 3; a++) r += (p[j + a] + lies[j + a]) ** 2;
        const end = stiffer(r * perMost2);
        for (let a = 0; a < 3; a++) {
          const pull = a > 1 ? pullZ : a ? pullY : pullX;
          sum += (v[j + a] + (tug[j + a] - end * (p[j + a] + lies[j + a]) + lieForce[j + a] + pull * feels[i]) * step1 / 2) ** 2 / 2
            - tug[j + a] * p[j + a] / 2 - lieForce[j + a] * p[j + a];
          r0 += lies[j + a] ** 2;
        }
        const below = sinkK ? max(0, p[j] * downX + p[j + 1] * downY + p[j + 2] * downZ) : 0;
        const aside = stopK ? max(0, p[j] * meetX + p[j + 1] * meetY) : 0;
        const kept = (far) => far * far / 2 - sinkEase * far + sinkEase * sinkEase * Math.log(1 + far / sinkEase);
        sum += sinkK * kept(below) + stopK * kept(aside)
          + endEnergy(r) - endEnergy(r0) - (pullX * p[j] + pullY * p[j + 1] + pullZ * p[j + 2]) * feels[i];
      });
      return sum;
    }

    /* Steps of one length. Between two pictures what carries it, its weight and the hands go evenly, and what is left of a step is
       carried on: so it is the same at 30 and at 120 pictures a second. */
    const swirl = (go) => go[2] * go[2] + go[4] * go[4] + go[5] * go[5];
    function step(dt, base = none, weight = drawn) {
      const place = [0, 1, 2, 3, 4, 5].map((a) => (base[a] - base[a] === 0 ? base[a] : was ? was[a] : 0));          // what is not said stays
      const pull = [num(weight[0]), num(weight[1]), solid ? num(weight[2]) : 0];
      const asDrawn = () => abs(pull[0] - drawn[0]) + abs(pull[1] - drawn[1]) + abs(pull[2] - deep) < 1e-3;
      if (was && !(dt > 0)) return at;
      if (!was || dt > .4) {
        const long = dt > .4;
        was = place;
        moves = none;
        felt = pull;
        if (long) {
          rest();
          blows = [];
          if (asDrawn() && !hands.length) {
            p.fill(0);
            at.fill(0);
          } else rests = false;
        }
        if (!(dt > 0) || long) return at;
      }
      const time = left + dt, go = place.map((k, a) => (k - was[a]) / time);
      const jump = go.map((k, a) => k - moves[a]), slow = still * w0;
      const nothingNew = Math.hypot(jump[0], jump[1], jump[3]) + (abs(jump[2]) + abs(jump[4]) + abs(jump[5])) * reach < slow && swirl(go) * reach < still * w2
        && (abs(pull[0] - hung[0]) + abs(pull[1] - hung[1]) + abs(pull[2] - num(hung[2]))) * sag * most < still;
      if (rests && !blows.length && nothingNew) {
        was = place;
        felt = pull;
        return at;
      }
      rests = false;
      const steps = floor(time / step1 + 1e-6);
      if (steps) run(steps, time, place, pull, go, jump, asDrawn);
      else left = time;
      for (let n = 0; n < numbers.length; n++) {
        const k = numbers[n];
        at[k] = p[k] + v[k] * left;
      }
      return at;
    }
    function run(steps, time, place, pull, go, jump, asDrawn) {
      /* What carries it goes faster or slower: by its own weight it does not. Further from the turning point a turn carries it further.
         A turn that jumps from one picture to the next is no blow without end: beyond `turnMost` it counts ever less. */
      const part = step1 / time, turn = solid ? 0 : was[2] + go[2] * step1 / 2, c = cos(turn), s = sin(turn);
      const jumpX = c * jump[0] + s * jump[1], jumpY = c * jump[1] - s * jump[0];
      if (jumpX || jumpY || jump.some((k, a) => a > 1 && k)) {
        const o = (tick % memory) * 6;
        jump[2] = turnMost * Math.tanh(jump[2] / turnMost);
        heard[o] = jumpX;
        heard[o + 1] = jumpY;
        heard[o + 2] = jump[2];
        heard[o + 3] = jump[3];
        for (let a = 4; a < 6; a++) heard[o + a] = turnMost * Math.tanh(jump[a] / turnMost);
        quiet = 0;
      }
      const pullLong = max(1e-6, Math.hypot(...pull)), share = min(1, pullLong / (heavy || 1)) / pullLong;
      downX = pull[0] * share;
      downY = pull[1] * share;
      downZ = pull[2] * share;
      hands.forEach((hand) => { hand.go = hand.goal.map((k, a) => (k - hand.now[a]) / time); });
      const spin = turnMost * Math.tanh(go[2] / turnMost), pullGoX = (pull[0] - felt[0]) * part;
      const pullGoY = (pull[1] - felt[1]) * part, pullGoZ = (pull[2] - num(felt[2])) * part;
      const [fore, side] = solid ? [go[4], go[5]].map((k) => turnMost * Math.tanh(k / turnMost)) : [0, 0];
      let stirs = 0;
      for (let k = 0; k < steps; k++) {
        const pullX = (felt[0] + pullGoX * (k + .5) - drawn[0]) * pullK, pullY = (felt[1] + pullGoY * (k + .5) - drawn[1]) * pullK;
        const pullZ = solid ? (num(felt[2]) + pullGoZ * (k + .5) - deep) * pullK : 0;
        stirs = small(pullX, pullY, spin, k === steps - 1, pullZ, fore, side);
      }
      left = max(0, time - steps * step1);
      moves = go;
      was = was.map((k, a) => k + go[a] * steps * step1);
      felt = [felt[0] + pullGoX * steps, felt[1] + pullGoY * steps, num(felt[2]) + pullGoZ * steps];
      if (left < 1e-6) {
        left = 0;
        was = place;
        felt = pull;
      }
      const handsThere = () => hands.every((hand) => hand.goal.every((k, a) => abs(k - hand.now[a]) < still));
      const pullThere = abs(felt[0] - pull[0]) + abs(felt[1] - pull[1]) + abs(num(felt[2]) - pull[2]) < 1e-3;
      if (stirs < still * still && quiet >= memory && !blows.length && pullThere && handsThere()) {
        was = place;
        felt = hung = pull;
        rest();
        const lightly = shoves.every(([, x, y]) => Math.hypot(x, y) < still * w2)
          && (!hauled || hauls.every((k) => abs(k) < still * w2));
        if (asDrawn() && !hands.length && lightly && swirl(go) * reach < still * w2) {
          p.fill(0);
          shoves = [];
          hauled = false;
        }
      }
    }

    function hit({ at: middle, to = [0, 0, -1], size = lobeWide * .24, hard = 1, long = .035 }) {
      const speed = hard * most * w0 * 2.2;
      blows.push({ where: spot(middle, max(1, size)), to: to.map((k) => num(k) * speed), long: max(step1, long), t: -left });
      rests = false;
    }
    function press({ at: middle, size = lobeWide * .28 }) {
      const where = spot(middle, max(1, size)).filter((o) => o[1] > .35);
      const hand = { where, k: 12 * w2 + linkK + squareK, now: [0, 0, 0], goal: [0, 0, 0], go: none };
      hands.push(hand);
      rests = false;
      return {
        to(goal) {
          const to = [0, 1, 2].map((a) => num(goal[a]));
          if (to.some((k, a) => k !== hand.goal[a])) {
            hand.goal = to;
            rests = false;
          }
        },
        free() {
          if (hands.includes(hand)) {
            hands = hands.filter((k) => k !== hand);
            rests = false;
          }
        }
      };
    }
    /* What is worn pulls at it until the next call, everywhere: list holds two numbers for each place, as a speed gained in a second. */
    function haul(list) {
      hauls = hauls || new Float32Array(w * h * 2);
      const light = (l) => l.every((k) => abs(k) < still * w2);
      /* When next to nothing is left of it, it is let go once more, so it ends as it was drawn. */
      if (rests && list.every((k, i) => abs(k - (hauled ? hauls[i] : 0)) < still * w2) && (!hauled || light(hauls) || !light(list))) return;
      hauls.set(list);
      hauled = true;
      rests = false;
    }
    /* Something else presses on it until the next call: [place, x, y] for each place, as a speed gained in a second (contact.js). What
       presses as it did before does not wake it. */
    function shove(list) {
      const change = new Map();
      const add = (from, way) => from.forEach(([i, x, y]) => {
        const [a, b] = change.get(i) || [0, 0];
        change.set(i, [a + x * way, b + y * way]);
      });
      const next = list.filter(([i]) => mayMove[i] > .5);
      add(next, 1);
      add(shoves, -1);
      if (rests && [...change.values()].every(([x, y]) => Math.hypot(x, y) < still * w2)) return;
      shoves = next;
      rests = false;
    }
    return {
      w, h, at, inner, eased, firmed, reset, step, hit, press, haul, shove,
      get rests() { return rests; },
      get stir() { return energy(); }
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
    pat: { hits: [[0, 1], [240, .8]], size: .5, deep: .8, hard: .8 },
    poke: { holds: [[0, 0], [70, 1], [150, 1]], size: .3, deep: 1, far: .9, along: .3 },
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
     gain: how much of the movement it feels, sideways and up and down. far: the most it moves, as a share of its own length. hang: 1
     stays upright in the world when the head tilts. breath: how far a breath lifts it, as a share of its length. heavy: see spring.js.
     As it comes every kind settles within about a second: longer looks like jelly. All these numbers are chosen by eye.
     core: how much of a region goes along wholly. feels: what it takes less or more of than others. A chest is slower here than a real
     one, which swings about four times a second: in a drawing that reads as a tremble. */
  const SPRINGS = {
    /* A wave or a lock, held along its upper side. */
    hair: { hz: 1.6, damp: .38, gain: [.9, .4], far: .1, hang: .5, breath: 0, heavy: 0, on: 'head' },
    /* Long and heavy at the end: slow, the tip last. */
    pigtail: { hz: 1.2, damp: .42, gain: [1.1, .4], far: .2, hang: .7, breath: 0, heavy: 0, on: 'head' },
    /* Stands by itself: stiff, a short tremble. */
    ear: { hz: 4.2, damp: .22, gain: [1, 1.3], far: .2, hang: 0, breath: 0, heavy: 0, on: 'head' },
    /* Long loose hair, cut out as a piece: the end last. */
    lock: { hz: 1.5, damp: .38, gain: [1, .5], far: .17, hang: .6, breath: 0, heavy: 0, on: 'head' },
    tail: { hz: 1.3, damp: .4, gain: [1, .5], far: .22, hang: .3, breath: 0, heavy: 0, on: 'body' },
    /* Cloth: the air stops it soon. */
    scarf: { hz: 1.4, damp: .55, gain: [.9, .4], far: .14, hang: .6, breath: .003, heavy: 0, on: 'body' },
    tie: { hz: 1.5, damp: .45, gain: [1, .3], far: .14, hang: .9, breath: .003, heavy: 0, on: 'body' },
    hood: { hz: 1.8, damp: .6, gain: [.5, .5], far: .05, hang: 0, breath: .004, heavy: .1, on: 'body' },
    hem: { hz: 1.3, damp: .5, gain: [1, .5], far: .12, hang: .6, breath: 0, heavy: .1, on: 'body' },
    /* A small pendulum: the longest swing. */
    earring: { hz: 2.2, damp: .22, gain: [1.4, .6], far: .3, hang: 1, breath: 0, heavy: 0, on: 'head' },
    /* One broad mass: little travel, the settling shows the weight. */
    chest: { hz: 2, damp: .36, gain: [.2, .42], far: .035, hang: 0, breath: .006, heavy: .3, on: 'body', core: .5, feels: { laugh: .4 } },
    /* A belly, a cheek, a cushion. */
    soft: { hz: 1.9, damp: .4, gain: [.7, .9], far: .06, hang: 0, breath: .004, heavy: .2, on: 'body' }
  };
  /* What is worn over it: quicker or slower, how soon the cloth stops it, how much is left of the movement, and how far around it the
     cloth goes along. */
  const MATERIALS = { free: [1, 1, 1, 0], shirt: [1.05, 1.35, .7, .3], jacket: [1.2, 2, .22, .2], loose: [.85, 1.2, .8, .45] };
  /* From a file: a kind by its name, or { kind, material, lively, weight, bounce, gain, inputs, on }. All but the kind may be missing; 1
     is as it comes. lively: how far it may go; gain: how much of the way it feels.
     limit: degrees it may turn, one number or [against the clock, with it]; stops: up to 6 of [x, y, r] or [x, y, x, y, r] it does not
     swing into (deform.js). */
  function cleanSpring(raw) {
    const s = typeof raw === 'string' ? { kind: raw } : raw;
    if (!plain(s) || !own(SPRINGS, s.kind)) return null;
    const inputs = Object.assign({}, SPRINGS[s.kind].feels), numbers = (list) => list.every((v) => num(v, NaN) === v);
    if (plain(s.inputs)) Object.keys(s.inputs).slice(0, 12).forEach((k) => { inputs[k] = clamp(num(s.inputs[k], 1), -5, 5); });
    const limit = num(s.limit, NaN) === s.limit ? [s.limit, s.limit] : Array.isArray(s.limit) && s.limit.length === 2 ? s.limit : null;
    const isStop = (q) => Array.isArray(q) && (q.length === 3 || q.length === 5) && numbers(q) && q[q.length - 1] >= 0;
    const stops = (Array.isArray(s.stops) ? s.stops : []).filter(isStop).slice(0, 6).map((q) => q.slice());
    const spring = {
      kind: s.kind, inputs,
      material: own(MATERIALS, s.material) ? s.material : 'free',
      lively: clamp(num(s.lively, 1), 0, 4),
      weight: clamp(num(s.weight, 1), .1, 10),
      bounce: clamp(num(s.bounce, 1), .1, 4),
      gain: clamp(num(s.gain, 1), 0, 10),
      on: s.on === 'head' || s.on === 'body' ? s.on : ''
    };
    if (limit) spring.limit = limit.map((v) => clamp(num(v, 180), 0, 180));
    if (stops.length) spring.stops = stops;
    return spring;
  }
  /* ---- Kinds that are a soft body of their own (bodies.js) ----
     hz, damp, ripple, firm, sag: see flesh.js.
     far: the most it moves, and thick: how thick it is, both as a share of half its width.
     gain: how much of the way it is carried it feels. depth: how much is seen of what comes forward or is pressed in.
     sink: how much stiffer it is below its rest than above.
     late: how many seconds after the end that hangs the far end follows.
     wide: how much broader it gets as it sinks for good. In a quick swing its width follows from its area (keepFull in bodies.js).
     dent: how deep a blow goes in, as a share of half its width; wave: how high the ring is that it sends out, as a share of that.
     held: how much less of the movement shows at its upper side, where it is held. straps, under: how much of it is held to both sides
     of its top, and of its lower end, 0 to 1.
     like: how big such a part usually is, in heights of the head: a bigger one is slower.
     hold: where it is attached, when the file does not say.
     Calm, natural or lively, they are still within a second of a dead stop; as they come each swing is at most .3 of the last one to
     that side (stoppedDead in tests/parts-bodies.js says how that is measured). Numbers far from these take longer: a weight of 10 about three
     seconds, a bounce of 4 one and a half. That is what was asked for then, and nothing holds it back. */
  const SOFT_BODIES = {
    /* Broad and heavy: slow, one clear swing back and a faint one. */
    bust: {
      hz: 2.3, damp: 0.27, ripple: .4, firm: .8, far: .6, thick: .9, sag: .16, gain: 1.7, sink: 11, late: .095,
      wide: .5, dent: .22, wave: .7, held: .5, straps: .5, under: 0, depth: 1, like: .5,
      on: 'body', hold: 'behind', feels: { laugh: .5 }
    },
    /* Fuller and firmer, waves run across it. */
    buttocks: {
      hz: 2.5, damp: 0.34, ripple: .2, firm: .4, far: .13, thick: .8, sag: .58, gain: 1.5, sink: 1.5, late: .12,
      wide: .45, dent: .2, wave: .75, held: .45, straps: 0, under: .45, depth: 1, like: .5,
      on: 'body', hold: 'behind', feels: { laugh: .3 }
    },
    /* Much of it hangs together: rolls. */
    belly: {
      hz: 1.75, damp: 0.35, ripple: .45, firm: 1, far: .12, thick: .6, sag: .6, gain: 1.2, sink: 1.2, late: .1,
      wide: .55, dent: .17, wave: .75, held: .45, straps: 0, under: 0, depth: 1, like: .6,
      on: 'body', hold: 'behind', feels: {}
    },
    /* Muscle below: short and quick. */
    thigh: {
      hz: 3, damp: 0.36, ripple: .5, firm: 1.2, far: .07, thick: .7, sag: .43, gain: .9, sink: 1, late: .07,
      wide: .4, dent: .18, wave: .7, held: 0, straps: 0, under: 0, depth: .8, like: .5,
      on: 'body', hold: 'behind', feels: { laugh: .2 }
    },
    /* Of a face. */
    cheek: {
      hz: 3.2, damp: .34, ripple: .5, firm: 1, far: .1, thick: .6, sag: .2, gain: .65, sink: 1, late: .03,
      wide: .3, dent: .12, wave: .5, held: 0, straps: 0, under: 0, depth: .8, like: .2,
      on: 'head', hold: 'behind', feels: {}
    },
    /* Anything else that is round and full. */
    flesh: {
      hz: 2.2, damp: 0.27, ripple: .45, firm: 1, far: .17, thick: .7, sag: .35, gain: 1.2, sink: 1.5, late: .085,
      wide: .45, dent: .18, wave: .7, held: .3, straps: 0, under: 0, depth: 1, like: .5,
      on: 'body', hold: 'behind', feels: {}
    }
  };
  /* What lies over it: how much quicker, how much sooner it stops, how much is left of the movement, how much of its own ripple shows,
     how wide a ring around it is taken along, and how much more of what goes sideways is left than of what goes up and down (support
     takes most from up and down: Milligan and others). A plate takes all of it. */
  const COVERS = {
    bare: [1, 1, 1, 1, .65, 1],
    tight: [1.05, 1.1, .9, .9, .6, 1.05],
    loose: [.88, 1.45, .85, .55, 1, 1],
    bra: [1.3, 1.4, .82, .7, .5, 1.75],
    sport: [1.8, 2, 1.03, .5, .5, 2.2],
    stiff: [1.7, 2, .18, .3, .4, 1],
    plate: [1, 1, 0, 0, .4, 1]
  };
  const COVERED = { free: 'bare', shirt: 'tight', jacket: 'stiff' }, LEVELS = { subtle: .5, calm: .5, natural: 1, lively: 1.7 };
  /* The names to offer, from little to much: what `lively` of a file takes. */
  const STRENGTHS = ['calm', 'natural', 'lively'];
  /* From where to where each number may be set: the bounds are where the sums stay sound. How long it then swings is another matter. */
  const BODY_NUMBERS = {
    hz: [.2, 12], damp: [.01, 3], ripple: [0, .98], firm: [0, 8], far: [.001, 2], thick: [.02, 4], sag: [0, 1], gain: [0, 10],
    depth: [0, 10], along: [0, 2], sink: [0, 12], late: [0, .3],
    wide: [0, 2], wave: [0, 2], dent: [0, 1], held: [0, 2], straps: [0, 1], under: [0, 1]
  };
  /* Its own numbers, clamped: as they were written by hand, or as a file has them that was read before (set). */
  function numbersOf(s, limits) {
    const from = Object.assign({}, plain(s.set) ? s.set : {}, s), out = {};
    Object.keys(limits).forEach((k) => { if (num(from[k], NaN) === from[k]) out[k] = clamp(from[k], ...limits[k]); });
    return out;
  }
  /* From a file: { kind, material, lively: 'calm' to 'lively' or a number, weight, bounce, inputs, on }, and every number of the kind
     by its own name, which then counts as it is. on: 'head', 'body', or a name the host carries by itself. */
  function cleanBody(s) {
    const inputs = Object.assign({}, SOFT_BODIES[s.kind].feels), set = numbersOf(s, BODY_NUMBERS);
    const cover = own(COVERED, s.material) ? COVERED[s.material] : s.material;
    if (plain(s.inputs)) Object.keys(s.inputs).slice(0, 12).forEach((k) => { inputs[k] = clamp(num(s.inputs[k], 1), -5, 5); });
    return {
      kind: s.kind, body: true, inputs, set,
      material: own(COVERS, cover) ? cover : 'bare',
      lively: own(LEVELS, s.lively) ? LEVELS[s.lively] : clamp(num(s.lively, 1), 0, 4),
      weight: clamp(num(s.weight, 1), .1, 10),
      bounce: clamp(num(s.bounce, 1), .1, 4),
      on: typeof s.on === 'string' ? s.on.slice(0, 40) : ''
    };
  }
  /* The numbers a body moves with. big: how big it is, in heights of the head, when that is known. */
  function tunedBody(s, big = 0) {
    const K = SOFT_BODIES[s.kind];
    const [quicker, stops, left, ripples, along, side] = COVERS[s.material];
    /* From life on, what is asked grows faster and faster: the further a part goes, the less any more of it shows. So the steps of
       lively look even. */
    const beyond = max(0, s.lively - 1), live = max(.001, min(1, s.lively) + .4 * beyond + .2 * beyond * beyond);
    const beat = 1 - .07 * num(s.beat);
    /* Held at one side only its far end is free, and that goes further. */
    const tip = own(SIDES, s.hold) || Array.isArray(s.hold) ? 1.45 : 1;
    const slower = big ? clamp((K.like / big) ** .55, .6, 1.5) : 1;
    const hz = clamp(K.hz * quicker * beat * slower / sqrt(s.weight), ...BODY_NUMBERS.hz);
    /* lively is how much it moves by itself, a touch is pushed from outside: that goes as far whatever lively is. Nothing touches what is
       still: lively 0, or what lies under a plate. */
    const reach = s.lively > 0 ? num(s.set.far, K.far * left * tip) : 0;
    return Object.assign({}, K, {
      hz, side, reach,
      along: along * max(1, live) ** .55,
      late: K.late * K.hz / hz,          // the same share of a swing for every size
      damp: clamp(K.damp * stops / s.bounce / Math.pow(live, .15), ...BODY_NUMBERS.damp),
      ripple: K.ripple * ripples,
      dent: K.dent * left,
      far: K.far * left * live * tip,
      gain: K.gain * left * live * tip
    }, s.set);
  }
  /* The numbers a part swings with. long: its length in the units of the picture. */
  function tuned(s, long, beat = 0) {
    const K = SPRINGS[s.kind], [quicker, stops, left, along] = MATERIALS[s.material];
    const most = long * K.far * s.lively * left * (1 + .06 * beat);
    return {
      hz: K.hz * quicker * (1 - .07 * beat) / sqrt(s.weight),
      damp: clamp(K.damp * stops / s.bounce, .05, 1.5),
      heavy: K.heavy, over: max(1, most), most,
      gain: K.gain.map((g) => g * left * num(s.gain, 1) * (1 + .06 * beat)),
      hang: K.hang, breath: K.breath * long, along, on: s.on || K.on
    };
  }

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

  /* ---- Springs: the shape of one soft part, laid out on a grid ----
     Based on: a height field over the picture for the shape (thickness as a dome over the distance to the edge). Own code.
     regionOf(s, …) takes a region as the file has it (deform.js cleans it) and works out once what bodies.js wants to know at every
     place of a small grid: how much of the movement shows there, how firmly it is tied, how thick it is, how late it is, and where its
     fold, its ground and the stiff things on it are. The grid is laid along the pull the picture was drawn with, so a part swings the
     same whichever way up it was drawn. */
  const HOLDS = .6;          // how much less shows where it is held
  const MEETS = 3;          // how much stiffer a half of a pair is towards the other one than away from it
  const FOLD = .75;          // how much less shows along the fold below, seen from the side
  /* The share of its length that a part, the skin around it, and what lies between two halves keeps when it is pressed together. */
  const FULL = .7, THIN = .25, BETWEEN = .55;
  const OWN_TIME = [.94, 1.1];          // one before the other: how quickly the front one swings and the one behind, so the two are not one thing
  const ASIDE = .6;          // how far a half of a pair gets broader away from the other one: 0 to both sides, 1 only outwards
  const SIDES = { top: [0, -1], bottom: [0, 1], left: [-1, 0], right: [1, 0] };
  const turnBy = (p, angle) => [p[0] * cos(angle) - p[1] * sin(angle), p[0] * sin(angle) + p[1] * cos(angle)];
  /* How far a place is from a shape of points, below 0 inside. */
  const fromShape = (x, y, points) => {
    let far = 1e9, inside = false;
    points.forEach((b, i) => {
      const a = points[(i || points.length) - 1], dx = b[0] - a[0], dy = b[1] - a[1];
      const t = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1));
      far = min(far, Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t));
      if ((a[1] > y) !== (b[1] > y) && x < a[0] + (y - a[1]) / dy * dx) inside = !inside;
    });
    return inside ? -far : far;
  };
  /* How far a place is from an oval, below 0 inside. Without a crease, so nothing that hangs on it has one. */
  const fromOval = (p, q, a, b) => {
    const k = Math.hypot(p / a, q / b), slope = Math.hypot(p / a / a, q / b / b);
    return slope > 1e-9 ? k * (k - 1) / slope : -min(a, b);
  };
  /* A grid of numbers made smoother, in place: each with its neighbours, along the rows and then along the columns. */
  const evened = (list, w, rounds) => {
    const h = list.length / w;
    for (let r = 0; r < rounds; r++) {
      [1, w].forEach((next) => {
        const was = list.slice(), end = (next === 1 ? w : h) - 1;
        for (let i = 0; i < was.length; i++) {
          const at = next === 1 ? i % w : floor(i / w);
          list[i] = (was[at ? i - next : i] + 2 * was[i] + was[at < end ? i + next : i]) / 4;
        }
      });
    }
    return list;
  };
  /* How far each place of a grid is from the nearest one that is not in it. */
  const depthsOf = (inside, w) => {
    const far = Float64Array.from(inside, (v) => (v ? 1e18 : 0));
    for (let x = 0; x < w; x++) spreadLine(far, x, w, far.length / w);
    for (let first = 0; first < far.length; first += w) spreadLine(far, first, 1, w);
    return Array.from(far, (v) => min(1e9, sqrt(v)));
  };
  /* An oval around all that is white in a mask. */
  function ovalOfMask(mask, size) {
    let left = 1e9, top = 1e9, right = -1e9, bottom = -1e9;
    mask.data.forEach((v, i) => {
      if (!(v > .5)) return;
      const x = i % mask.width, y = floor(i / mask.width);
      left = min(left, x);
      top = min(top, y);
      right = max(right, x + 1);
      bottom = max(bottom, y + 1);
    });
    if (right < left) return null;
    const cellX = size[0] / mask.width, cellY = size[1] / mask.height;
    return {
      at: [(left + right) / 2 * cellX, (top + bottom) / 2 * cellY],
      long: [(right - left) * .6 * cellX, (bottom - top) * .6 * cellY]
    };
  }

  /* s: the region; size: of the picture; drawn: the pull it was drawn with; headH: how high the head is, to know how big a part is;
     mask: { width, height, data }, one number for each place of the picture, 1 where something may move, or nothing; masks: those of
     what lies on it. Nothing comes back when nothing of it can move. */
  const regionOf = (...given) => atOnce(regionIn(...given));
  function* regionIn(s, size, weight, headH, mask, masks) {
    /* Hung from further round it is as if the whole of it was drawn turned by that: the grid, what holds it and the weight alike. */
    const turned = num(s.anchor) * PI / 180, drawn = turned ? turnBy(weight, turned) : weight;
    if (!COVERS[s.material][2]) return null;          // under a plate nothing gives
    const read = (m, x, y) => {
      const column = clamp(floor(x / size[0] * m.width), 0, m.width - 1);
      const row = clamp(floor(y / size[1] * m.height), 0, m.height - 1);
      return m.data[row * m.width + column];
    };
    const may = (x, y) => (mask ? read(mask, x, y) : 1);
    let at = s.at, long = s.size;
    if (!at || !long) {
      const found = ovalOfMask(mask, size);
      if (!found) return null;
      at = found.at;
      long = found.long;
    }
    const turn = num(s.turn) * PI / 180, c = cos(turn), sn = sin(turn), half = min(long[0], long[1]);
    const T = tunedBody(s, headH ? sqrt(long[0] * long[1]) / headH : 0); if (s.front) T.hz *= s.front === s.half ? OWN_TIME[0] : OWN_TIME[1];
    /* side: which way it is held, when it hangs from one side of itself; atPoint: when it hangs from a point. */
    const side = own(SIDES, s.hold) && turnBy(SIDES[s.hold], turn), atPoint = Array.isArray(s.hold), oneSided = side || atPoint;
    const along = drawn[0] || drawn[1] ? drawn : (side && side.map((v) => -v)) || [0, 1];
    /* lies: how the grid is turned on the picture; down: the pull it was drawn with, seen from the grid. */
    const lies = Math.atan2(-along[0], along[1]), down = turnBy(drawn, -lies), cosIn = cos(turn - lies), sinIn = sin(turn - lies);

    /* The grid: as fine as the part needs, with a ring around it that is taken along. */
    const wide = Math.hypot(long[0] * cosIn, long[1] * sinIn);
    const tall = Math.hypot(long[0] * sinIn, long[1] * cosIn), ring = half * T.along;
    const reachX = wide + ring, reachY = tall + ring + (own(SIDES, s.hold) ? .55 * half : 0), longest = max(reachX, reachY) * 2;
    const g = max(longest / 44, min(longest / 26, half / 4.5)), w = Math.ceil(reachX * 2 / g) + 4;
    const h = Math.ceil(reachY * 2 / g) + 4, count = w * h;
    const toPicture = (x, y) => {
      const q = turnBy([(x + .5 - w / 2) * g, (y + .5 - h / 2) * g], lies);
      return [at[0] + q[0], at[1] + q[1]];
    };
    const toGrid = (x, y) => {
      const q = turnBy([x - at[0], y - at[1]], -lies);
      return [q[0] / g + w / 2 - .5, q[1] / g + h / 2 - .5];
    };
    const toOval = (x, y) => {
      const dx = x - at[0], dy = y - at[1];
      return [dx * c + dy * sn, dy * c - dx * sn];
    };
    const each = (make) => Float32Array.from({ length: count }, (_, i) => make(...toPicture(i % w, floor(i / w)), i));

    /* Where it is held, and which way is up. */
    const reach = side ? Math.hypot((side[0] * c + side[1] * sn) * long[0], (side[1] * c - side[0] * sn) * long[1]) : 0;
    const held = side ? [at[0] + side[0] * reach, at[1] + side[1] * reach] : atPoint ? s.hold : at;
    const heavy = Math.hypot(drawn[0], drawn[1]), up = heavy ? [-drawn[0] / heavy, -drawn[1] / heavy] : [0, 0];
    const part = [];
    for (let i = 0; i < count; i++) {
      const [x, y] = toPicture(i % w, floor(i / w)), [p, q] = toOval(x, y);
      part.push(may(x, y) > .5 && Math.hypot(p / long[0], q / long[1]) < 1 ? 1 : 0);
    }
    let furthest = 1;
    if (atPoint) part.forEach((there, i) => {
      if (!there) return;
      const [x, y] = toPicture(i % w, floor(i / w));
      furthest = max(furthest, Math.hypot(x - held[0], y - held[1]));
    });
    /* How far each place is from where it hangs, 0 to 1: that end leads and the other comes last. */
    const loose = each((x, y) => {
      if (side) return ((held[0] - x) * side[0] + (held[1] - y) * side[1]) / (reach * 2);
      if (atPoint) return Math.hypot(x - held[0], y - held[1]) / furthest;
      return heavy ? .5 - ((x - at[0]) * up[0] + (y - at[1]) * up[1]) / tall / 2 : 0;
    });
    const ground = s.floor ? groundOf(s.floor) : null;
    /* How high over the ground. */
    function groundOf(line) {
      const dx = line[1][0] - line[0][0], dy = line[1][1] - line[0][1], l = Math.hypot(dx, dy) || 1;
      const facing = (at[0] - line[0][0]) * -dy + (at[1] - line[0][1]) * dx < 0 ? -1 : 1;
      const nx = -dy / l * facing, ny = dx / l * facing;
      const above = each((x, y) => ((x - line[0][0]) * nx + (y - line[0][1]) * ny) / half);
      return { above, way: turnBy([nx, ny], -lies), much: above.map((v) => smooth(clamp(v / .9))) };
    }

    /* On one picture two halves share what lies between them: each fades out towards the other, and what is between goes least of all. */
    const meets = s.other && !s.layered && !s.front ? meetingOf(s, s.other) : null;
    const mine = (x, y) => smooth(clamp(.4 + (meets.at - x * meets.way[0] - y * meets.way[1]) / (.5 * half)));
    yield;
    const shows = showsOf();
    yield;
    /* How much of the movement shows at each place. */
    function showsOf() {
      const level = side && heavy ? 1 - abs(side[0] * up[0] + side[1] * up[1]) : 0;
      const inMask = mask ? depthsOf(each((x, y) => (may(x, y) > .5 ? 1 : 0)), w).map((d) => (d > 1e8 ? 1e3 : max(0, d - 2))) : null;
      const inside = inMask ? evened(Float32Array.from(inMask), w, 1) : null;
      return each((x, y, i) => {
        const [p, q] = toOval(x, y), slopeX = p / long[0] / long[0], slopeY = q / long[1] / long[1];
        const slope = Math.hypot(slopeX, slopeY) || 1;
        const outX = (slopeX * c - slopeY * sn) / slope, outY = (slopeX * sn + slopeY * c) / slope;
        const off = Math.hypot(p / long[0], q / long[1]);
        const top = max(0, outX * up[0] + outY * up[1]);
        const tip = side ? max(0, -outX * side[0] - outY * side[1]) : 0;
        const wider = side ? top * top : 0;
        const holding = (side ? .35 : T.held) * top * top * (1 - tip) * smooth(clamp(off * 1.4)) - .12 * tip * tip;
        /* Held on one side it ends there. Else what holds it lets less of it show, but reaches no less far: what is thrown up against it
           finds room to pile up in, and takes its neckline along as one curve. */
        const far = fromOval(p, q, ...long) + (oneSided ? half * holding : 0), end = ring + wider * .55 * half;
        let much = smooth(clamp((end - far) / (end + (.18 + .55 * wider) * half)));
        if (!oneSided) much *= 1 - clamp(HOLDS * holding);
        if (oneSided) much *= smooth(clamp(loose[i] * 1.2));
        /* Seen from the side its lower edge is sewn on as well: the fold below stays where it is, and what is over it stretches and folds. */
        const under = smooth(clamp((-outX * up[0] - outY * up[1] - .2) / .6)) * smooth(clamp(off * 1.3 - .3));
        if (level) much *= 1 - level * FOLD * under;
        else {
          /* To both sides of the top it is held as well, so a neckline stays one curve up to its straps; and below, where a leg begins. */
          const over = ((x - at[0]) * up[0] + (y - at[1]) * up[1]) / tall;
          const aside = abs((x - at[0]) * up[1] - (y - at[1]) * up[0]) / wide;
          much *= 1 - T.straps * smooth(clamp(over * 1.6)) * smooth(clamp(aside * 2.6))
            - T.under * smooth(clamp(-over * 2.5)) * smooth(clamp(aside * 2 - .6));
        }
        if (meets) much *= mine(x, y);
        if (inside) much *= smooth(clamp(inside[i] * g / (.35 * half)));
        if (ground) much *= smooth(clamp(ground.above[i] / .12 + .5));
        return much;
      });
    }

    /* What gets broader does so about a line through its middle, along the pull, most on its outline and less and less in the ring. A half
       of a pair has the other one beside it, so it can only go the other way: there the line lies where they meet. */
    const about = toGrid(...at);
    if (s.other && !s.front) {
      const { way, at: line } = meetingOf(s, s.other), far = ASIDE * (line - at[0] * way[0] - at[1] * way[1]);
      about.splice(0, 2, ...toGrid(at[0] + way[0] * far, at[1] + way[1] * far));
    }
    const swells = each((x, y, i) => {
      const [p, q] = toOval(x, y), far = fromOval(p, q, ...long);
      return smooth(clamp((ring - far) / (ring + .3 * half))) * sqrt(max(0, shows[i] - .03));
    });
    yield;
    /* How tightly it may be pressed together: itself, being full, less than the thin skin around it. */
    const tightest = each((x, y) => {
      const [p, q] = toOval(x, y);
      const own1 = FULL + (THIN - FULL) * smooth(clamp(fromOval(p, q, ...long) / (.3 * half) + .5));
      /* What lies between two halves both press together, so each only by its half. */
      const off = meets ? abs(x * meets.way[0] + y * meets.way[1] - meets.at) / half : 1;
      return max(own1, BETWEEN * smooth(clamp(1.8 - off * 2)));
    });
    yield;
    const free = Array.from(shows, (k) => (k > 0 ? 1 : 0)), thick = new Float32Array(count), tie = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const [p, q] = toOval(...toPicture(i % w, floor(i / w)));
      thick[i] = T.thick * half / g * sqrt(max(0, 1 - (p / long[0]) ** 2 - (q / long[1]) ** 2)) + .5;
      tie[i] = oneSided ? 1.9 - 1.55 * smooth(clamp(loose[i])) : 1 - .3 * (clamp(loose[i]) * 2 - 1) * (heavy ? 1 : 0);
    }
    /* A line where two halves meet hands on little: each half swings by itself and knocks on the other. sideOf: which half a place is
       in, -1 to 1. */
    const joined = new Float32Array(count).fill(1);
    let seam = null, sideOf = null;
    if (s.fold) {
      const [from, to] = s.fold, dx = to[0] - from[0], dy = to[1] - from[1], long2 = max(1e-6, dx ** 2 + dy ** 2);
      seam = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const [x, y] = toPicture(i % w, floor(i / w)), t = clamp(((x - from[0]) * dx + (y - from[1]) * dy) / long2);
        const off = Math.hypot(x - from[0] - dx * t, y - from[1] - dy * t) / g;
        joined[i] = 1 - .85 * exp(-off * off / 1.2);
        seam[i] = exp(-off * off / 9);
      }
      sideOf = each((x, y) => Math.tanh(((x - from[0]) * dy - (y - from[1]) * dx) / sqrt(long2) / g / 1.5));
    }
    /* What sinks gets broader, most at its lower end; on the ground broader still, for there it can go nowhere else. From where it
       hangs, or to both sides. */
    const across = each((x, y, i) => {
      const aside = oneSided ? i % w - toGrid(...held)[0] : i % w + .5 - w / 2;
      const lower = ground ? 1 + 1.6 * exp(-1.5 * max(0, ground.above[i])) : .35 + .65 * smooth(clamp(loose[i]));
      return clamp(aside, -1.3 * wide / g, 1.3 * wide / g) * T.wide * lower;
    });

    /* What lies on it, a hand or a pendant, goes along as one stiff piece: about its own middle, or about the place where it hangs on
       something that is fixed. */
    const rideAt = (s.rides || []).map(rideOf), rides = rideAt.filter(Boolean);
    function rideOf(o) {
      const m = o.mask && masks[o.mask];
      const inside = o.outline ? (x, y) => fromShape(x, y, o.outline) < 0 : m ? (x, y) => read(m, x, y) > .5 : null;
      if (!inside) return null;
      const much = each((x, y, i) => (inside(x, y) && x > 0 && y > 0 && x < size[0] && y < size[1] ? shows[i] : 0));
      let all = 0, cx = 0, cy = 0, turns = 0;
      for (let i = 0; i < count; i++) {
        all += much[i];
        cx += much[i] * (i % w);
        cy += much[i] * floor(i / w);
      }
      if (!all) return null;
      if (o.hold) [cx, cy] = toGrid(...o.hold);
      else {
        cx /= all;
        cy /= all;
      }
      for (let i = 0; i < count; i++) turns += much[i] * ((i % w - cx) ** 2 + (floor(i / w) - cy) ** 2);
      const middle = toPicture(cx, cy), rims = [];
      for (let k = 0; k <= 40; k++) {
        const x = size[0] * k / 40, y = size[1] * k / 40;
        const sides = [[x, 1, 0, 1], [x, size[1] - 1, 0, -1], [1, y, 1, 0], [size[0] - 1, y, -1, 0]];
        rims.push(...sides.filter((r) => inside(r[0], r[1])));
      }
      return { much, all, cx, cy, turns: turns || 1, hung: !!o.hold, mid: middle, rims, now: [middle[0], middle[1], 0, 0, 0] };
    }

    yield;
    const flesh = yield* fleshIn({
      w, h, free: Float32Array.from(free), hold: tie, thick, joined, open: true,
      late: Float32Array.from(loose, (v) => T.late * clamp(v, 0, 1.2)),
      sink: heavy ? T.sink : 0, hz: T.hz, damp: T.damp, ripple: T.ripple, firm: T.firm, most: T.far * half / g, sag: T.sag, drawn: down,
      pivot: toGrid(...held),
      meets: s.other && !s.front ? turnBy(meetingOf(s, s.other).way, -lies).concat(MEETS) : null
    });
    return {
      T, w, h, g, half, lies, turned, down, held, part, shows, swells, about, tightest, seam, sideOf, across, ground, rides, rideAt, flesh,
      toGrid, toPicture, middle: at, oval: long,
      /* Places of the grid against the oval: how far out, 1 on its edge, and which way outwards is. */
      offOf(p) {
        const [a, b] = toOval(...toPicture(p[0], p[1]));
        return Math.hypot(a / long[0], b / long[1]);
      },
      outward(p) {
        const [a, b] = toOval(...toPicture(p[0], p[1])), x = a / long[0] / long[0], y = b / long[1] / long[1], l = Math.hypot(x, y);
        return l > 1e-9 ? turnBy([(x * c - y * sn) / l, (x * sn + y * c) / l], -lies) : [0, -1];
      }
    };
  }
  /* ---- Springs: what a touch does to the shape of a soft part ----
     `dent`: it goes in, comes back a third of the way beyond its rest, and settles; on an outline the picture itself goes in, with a
     bulge on either side, and away from one what is drawn there is drawn together, with one soft shade over it (marks, drawn by
     paint.js). What a hand squeezes from the side goes out above and below it, and what is pressed straight in comes out all around: as
     much as was pushed in. `ring`: what was pushed aside runs outward from there, as movement only. Own code.
     dentsOf(region): add one, let time pass, and ask what all of them do to a place. Everything in the grid. */
  const DENTS = 10;          // so many at once
  const DENT_BEAT = 14, DENT_STOPS = .386;          // how quickly a dent swings, and how soon it stops: it comes back by a third
  const HAND_STOPS = .6;          // where a hand lets go the body under it springs back too, so the dent itself does so less
  const DENT_LAST = 1.3, RING_RUN = .13;          // seconds: a dent is gone; the ring has gone half the width of the part
  const DENT_PEAK = 1 / (exp(-DENT_STOPS * Math.atan(1 / DENT_STOPS)) * sin(Math.atan(1 / DENT_STOPS)));
  function dentsOf(region) {
    const { T, w, h, g, half, sideOf, offOf, outward } = region, R = half / g;
    let dents = [];
    const swing = (o) => {
      const b = DENT_BEAT * o.t;
      if (o.stays) return 1;
      return o.let ? exp(-HAND_STOPS * b) * (cos(b) + HAND_STOPS * sin(b)) : exp(-DENT_STOPS * b) * sin(b) * DENT_PEAK;
    };
    /* An outline that is pushed in, by how far from the push, squared: as much comes out beside it. And one that is gripped: it comes
       out above and below. */
    const hollow = (r2) => (1 - .85 * r2) * exp(-r2);
    const gripped = (inwards, along) => exp(-inwards * inwards) * (exp(-along * along) - 2.2 * exp(-(((along - 1.2) / .5) ** 2)));

    /* A touch at a place of the grid. to: its way over the picture; deep: how far it goes in; into: how much of that is straight in.
       Where it lands on an outline, or comes in over a near one, that goes in too: along the way of the hand, or straight inwards. */
    function add(p, to, deep, size, more, into = 0) {
      const sideways = Math.hypot(to[0], to[1]), out = outward(p), slanted = sideways > .2;
      const way = slanted ? [to[0] / sideways, to[1] / sideways] : [-out[0], -out[1]], edges = [], off = offOf(p);
      let far = 0;
      while (far < 1.1 * R && offOf([p[0] - way[0] * far, p[1] - way[1] * far]) < 1) far += R / 24;
      /* Straight in, an outline goes in only where it is touched itself. */
      const facing = outward([p[0] - way[0] * far, p[1] - way[1] * far]), across = clamp(1.5 * abs(way[0] * facing[0] + way[1] * facing[1]));          // along an outline nothing goes in
      const much = smooth(clamp(1.15 - far / R / 1.05)) * (slanted ? across : smooth(clamp((off - .7) / .25)));
      if (much > .02 && off < 1.6) {
        edges.push({
          x: p[0] - way[0] * far, y: p[1] - way[1] * far, wayX: way[0], wayY: way[1], much: much * 1.05, wide: max(size, .42 * R)
        });
      }
      const dent = Object.assign({
        at: p, t: 0, now: 0, deep, size: max(1.6, size), mark: clamp(deep / (T.dent * R), 0, 1.25), edges, into: deep * into, ring: 0,
        side: sideOf ? sideOf[clamp(round(p[1]), 0, h - 1) * w + clamp(round(p[0]), 0, w - 1)] : 0
      }, more);
      dents.push(dent);
      /* Too many: the oldest that is not held by a hand makes room. What hands hold all stays. */
      const oldest = dents.length > DENTS ? dents.findIndex((q) => !q.stays && q !== dent) : -1;
      if (oldest >= 0) dents.splice(oldest, 1);
      return dent;
    }
    function step(dt) {
      dents = dents.filter((o) => {
        o.t += dt;
        if (o.stays) {
          o.now = o.much;
          return true;
        }
        o.now = swing(o) * o.much * smooth(clamp((DENT_LAST - o.t) / .3));
        return o.t < DENT_LAST;
      });
    }
    /* How far a place goes with all of them: [x, y, towards us]. */
    function shiftAt(x, y, i) {
      let u = 0, v = 0, z = 0;
      for (const o of dents) {
        const dx = x - o.at[0], dy = y - o.at[1], far = Math.hypot(dx, dy), q = far / o.size, e = exp(-q * q);
        const beside = sideOf ? .65 + .35 * sideOf[i] * o.side : 1;
        z -= o.now * o.deep * e * beside;
        /* Pressed in here it comes out all around: as much as from a sheet of its thickness (a source in a plane). */
        if (o.into && far > 1e-6) {
          const k = .7 * o.now * o.into * o.size * o.size * (1 - e) / 2 / far / (.67 * T.thick * R);
          u += k * dx / far;
          v += k * dy / far;
        }
        o.edges.forEach((edge) => {
          const p1 = (x - edge.x) / edge.wide, q1 = (y - edge.y) / edge.wide;
          const shape = o.grip ? gripped(p1 * edge.wayX + q1 * edge.wayY, abs(q1 * edge.wayX - p1 * edge.wayY)) : hollow(p1 * p1 + q1 * q1);
          const k = o.now * o.deep * edge.much * shape;
          u += k * edge.wayX;
          v += k * edge.wayY;
        });
        if (o.ring && !o.stays && far > 1e-6) {
          const wide = .3 * R, r = (far - o.size * .6 - o.t / RING_RUN * R) / wide, crest = exp(-r * r);
          if (!(crest > 1e-4)) continue;
          const height = o.ring * smooth(clamp(o.t / .06)) * smooth(clamp((DENT_LAST * .6 - o.t) / .25)) * exp(-far / (2.6 * R)) * beside;
          const k = height * (1 - 1.2 * r * r) * crest;
          u += k * dx / far;
          v += k * dy / far;
        }
      }
      return [u, v, z];
    }
    return { add, step, shiftAt, get all() { return dents; }, get any() { return dents.length > 0; }, clear(hands) { dents = hands ? dents.filter((o) => o.stays) : []; } };
  }
  /* ---- Springs: from how far each place goes to where each place of the picture comes from ----
     Based on: isotonic regression by pooling neighbours (Ayer and others, 1955) for the limit, here on the places of a line; and
     the grid drawn forwards as triangles by their edges (Pineda, 1988) for the way back. Own code.
     A soft part knows how far each place of its grid goes. A picture is drawn the other way round: each of its places asks where it
     comes from. That has one answer only where the picture does not fold over itself. Being drawn out never folds it; being pressed
     together by more than all of it does. So only that is limited, and only where it happens. */
  const LINES = [[1, 0], [0, 1], [1, 1], [1, -1]];          // the ways it is looked at: along the rows, the columns and both diagonals
  /* A cubic B-spline: how much each of four neighbours on a grid counts, a share f past the second. */
  const spline = (f) => {
    const g = 1 - f;
    return [g * g * g / 6, (4 - 6 * f * f + 3 * f * f * f) / 6, (4 - 6 * g * g + 3 * g * g * g) / 6, f * f * f / 6];
  };
  /* What one way gives the next may take back a little: so often at most, before and after it is evened out. */
  const ROUNDS = 3, LAST_ROUNDS = 12;
  const FLATTEST = .08, SMOOTHINGS = 24;          // a square keeps at least this share of its area; how often it is made even at most
  /* A place counts more the less of the movement it shows. What is held fast does not give. */
  const GIVES = .5, FAST = .03, HELD = 1e4;

  /* unfoldOf(w, h, shows, tightest) → (field, out): copies the field and moves apart what is pressed together too tightly. Along a line
     the places keep their order and at least a share of their distance (tightest), each as near as can be to where it was (least
     squares): so the room comes from right beside it, the rest stays, and what is held (shows 0) does not give. */
  function unfoldOf(w, h, shows, tightest) {
    const count = w * h, longest = max(w, h);
    const mean = new Float64Array(longest), weight = new Float64Array(longest), size = new Int32Array(longest);
    const rooms = new Float64Array(longest);
    const change = new Float32Array(count * 2), near = new Uint8Array(count);
    /* One line: `many` places from `first`, `next` apart, looked at along (ex, ey). */
    function loosen(list, first, next, many, ex, ey) {
      const unit = ex * ex + ey * ey;
      const at = (k) => list[(first + k * next) * 2] * ex + list[(first + k * next) * 2 + 1] * ey;
      let k0 = 1, p = first + next;
      for (let was = list[first * 2] * ex + list[first * 2 + 1] * ey; k0 < many; k0++, p += next) {
        const now = list[p * 2] * ex + list[p * 2 + 1] * ey;
        if (now - was < (tightest[p] - 1.02) * unit) break;
        was = now;
      }
      if (k0 === many) return false;
      let blocks = 0;
      for (let k = 0; k < many; k++) {
        rooms[k] = k ? rooms[k - 1] + (1 - tightest[first + k * next]) * unit : 0;
        mean[blocks] = at(k) + rooms[k];
        weight[blocks] = shows[first + k * next] > FAST ? 1 / (GIVES + shows[first + k * next]) : HELD;
        size[blocks] = 1;
        while (blocks && mean[blocks - 1] > mean[blocks]) {
          const both = weight[blocks - 1] + weight[blocks];
          mean[blocks - 1] = (mean[blocks - 1] * weight[blocks - 1] + mean[blocks] * weight[blocks]) / both;
          weight[blocks - 1] = both;
          size[blocks - 1] += size[blocks];
          blocks--;
        }
        blocks++;
      }
      for (let b = 0, k = 0; b < blocks; b++) {
        for (let n = 0; n < size[b]; n++, k++) {
          const i = (first + k * next) * 2, further = (mean[b] - rooms[k] - at(k)) / unit;
          list[i] += further * ex;
          list[i + 1] += further * ey;
        }
      }
      return true;
    }
    /* All lines one way. Each begins at the rim it comes in by. */
    function loosenAll(list, [ex, ey]) {
      const next = ey * w + ex;
      let any = false;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const before = x - ex >= 0 && y - ey >= 0 && y - ey < h;
          if (before) continue;
          const alongX = ex ? w - x : longest, alongY = ey > 0 ? h - y : ey < 0 ? y + 1 : longest, many = min(alongX, alongY);
          if (many > 1 && loosen(list, y * w + x, next, many, ex, ey)) any = true;
        }
      }
      return any;
    }
    const loosenLines = (list, rounds) => {
      let round1 = 0;
      for (let any = true; any && round1 < rounds; round1++) {
        any = false;
        LINES.forEach((line) => { if (loosenAll(list, line)) any = true; });
      }
      return round1 > 1;
    };
    /* roughly: only so well that what comes next knows how much room there is. */
    return (field, out, roughly = false) => {
      out.set(field);
      if (!loosenLines(out, roughly ? 1 : ROUNDS) || roughly) return out;
      /* What was moved apart is evened out, so no line has a kink where the limit begins; and what that made too tight again is
         loosened once more. */
      for (let i = 0; i < change.length; i++) change[i] = out[i] - field[i];
      evenedPairs(change, w, h);
      for (let i = 0; i < change.length; i++) out[i] = field[i] + (shows[i >> 1] > FAST ? change[i] : 0);
      loosenLines(out, LAST_ROUNDS);
      for (let turn = 0; turn < SMOOTHINGS && smoothFolds(out); turn++);
      return out;
    };
    /* What is left: a square that is pushed out of shape until it lies on its other side. There it is made even with what is around it. */
    function smoothFolds(list) {
      near.fill(0);
      let any = false;
      for (let i = 0; i < count - w; i++) {
        if (i % w === w - 1) continue;
        const a = i * 2, b = a + 2, c = a + w * 2, d = c + 2;
        /* Its four sides; between two of them at each corner lies its area there. */
        const topX = 1 + list[b] - list[a], topY = list[b + 1] - list[a + 1];
        const bottomX = 1 + list[d] - list[c], bottomY = list[d + 1] - list[c + 1];
        const leftX = list[c] - list[a], leftY = 1 + list[c + 1] - list[a + 1];
        const rightX = list[d] - list[b], rightY = 1 + list[d + 1] - list[b + 1];
        const upper = min(topX * leftY - topY * leftX, topX * rightY - topY * rightX);
        const lower = min(bottomX * leftY - bottomY * leftX, bottomX * rightY - bottomY * rightX);
        if (min(upper, lower) > FLATTEST) continue;
        any = true;
        near[i] = near[i + 1] = near[i + w] = near[i + w + 1] = 1;
      }
      if (!any) return false;
      const was = list.slice();
      for (let i = w; i < count - w; i++) {
        if (!near[i] || !shows[i]) continue;
        for (let n = i * 2; n < i * 2 + 2; n++) list[n] = (was[n - 2] + was[n + 2] + was[n - w * 2] + was[n + w * 2]) / 4;
      }
      return true;
    }
  }
  /* Pairs of numbers on a grid made smoother, in place: each with its neighbours. */
  function evenedPairs(list, w, h) {
    [[2, w], [w * 2, h]].forEach(([next, end]) => {
      const was = list.slice();
      for (let i = 0; i < was.length; i++) {
        const at = next === 2 ? (i >> 1) % w : floor((i >> 1) / w);
        list[i] = (was[at ? i - next : i] + 2 * was[i] + was[at < end - 1 ? i + next : i]) / 4;
      }
    });
  }

  /* showerOf(grid, size) → write(map, field, light, depth): adds what a grid shows to the map of the whole picture. grid:
     { w, h, g, lies, toGrid } as in region.js.
     The grid is drawn where it is now, as small triangles, into a sheet of the size of the map: so each place of the map learns where it
     came from without looking for it. */
  let drawnTo = null;          // one for all: how far what is seen there has come, x and y, and its light; empty between two uses
  function showerOf({ w, h, g, lies, toGrid }, size) {
    const cellX = size[0] / MAP, cellY = size[1] / MAP, EDGE = 1e-4, count = w * h, STILL = .004 * g;          // so little is no movement
    drawnTo = drawnTo || new Float32Array(MAP * MAP * 3);
    /* Where each place of the grid lies on the map, at rest and now; and what it brings there. */
    const co = cos(lies), si = sin(lies), [zeroX, zeroY] = toGrid(0, 0);
    const home = new Float64Array(count * 2), now = new Float64Array(count * 2), brings = new Float64Array(count * 2);
    for (let i = 0; i < count; i++) {
      const x = i % w - zeroX, y = floor(i / w) - zeroY;
      home[i * 2] = (x * co - y * si) * g / cellX - .5;
      home[i * 2 + 1] = (x * si + y * co) * g / cellY - .5;
    }
    let left = MAP, right = -1, top = MAP, bottom = -1;          // what was drawn to

    /* One triangle, on the places from x0 to x1 and y0 to y1. */
    function triangle(a, b, c, light, x0, x1, y0, y1) {
      const ax = now[a * 2], ay = now[a * 2 + 1], onX = now[b * 2] - ax, onY = now[b * 2 + 1] - ay;
      const upX = now[c * 2] - ax, upY = now[c * 2 + 1] - ay, area = onX * upY - onY * upX;
      if (area < 1e-9 && area > -1e-9) return;
      const part = 1 / area;
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const r = ((x - ax) * upY - (y - ay) * upX) * part, t = ((y - ay) * onX - (x - ax) * onY) * part, q = 1 - r - t;
          if (r < -EDGE || t < -EDGE || q < -EDGE) continue;
          const o = (y * MAP + x) * 3;
          drawnTo[o] = brings[a * 2] * q + brings[b * 2] * r + brings[c * 2] * t;
          drawnTo[o + 1] = brings[a * 2 + 1] * q + brings[b * 2 + 1] * r + brings[c * 2 + 1] * t;
          drawnTo[o + 2] = light[a] * q + light[b] * r + light[c] * t;
        }
      }
    }
    function drawGrid(field, light) {
      for (let i = 0; i < count; i++) {
        const u = field[i * 2], v = field[i * 2 + 1];
        const x = brings[i * 2] = (u * co - v * si) * g, y = brings[i * 2 + 1] = (u * si + v * co) * g;
        now[i * 2] = home[i * 2] + x / cellX;
        now[i * 2 + 1] = home[i * 2 + 1] + y / cellY;
      }
      for (let i = 0; i < count - w; i++) {
        const b = i + 1, c = i + w, d = c + 1;
        if (b % w === 0) continue;
        /* Which places of the map its square lies over now: often none, and then there is nothing to do. */
        const ax = now[i * 2], bx = now[b * 2], cx = now[c * 2], dx = now[d * 2];
        let low = ax < bx ? ax : bx, high = ax < bx ? bx : ax;
        if (cx < low) low = cx;
        else if (cx > high) high = cx;
        if (dx < low) low = dx;
        else if (dx > high) high = dx;
        const x0 = low > 0 ? Math.ceil(low - EDGE) : 0, x1 = high < MAP - 1 ? floor(high + EDGE) : MAP - 1;
        if (x0 > x1) continue;
        const ay = now[i * 2 + 1], by = now[b * 2 + 1], cy = now[c * 2 + 1], dy = now[d * 2 + 1];
        low = ay < by ? ay : by;
        high = ay < by ? by : ay;
        if (cy < low) low = cy;
        else if (cy > high) high = cy;
        if (dy < low) low = dy;
        else if (dy > high) high = dy;
        const y0 = low > 0 ? Math.ceil(low - EDGE) : 0, y1 = high < MAP - 1 ? floor(high + EDGE) : MAP - 1;
        if (y0 > y1) continue;
        /* Where nothing goes anywhere a place is seen where it is. */
        if (!field[i * 2] && !field[i * 2 + 1] && !field[b * 2] && !field[b * 2 + 1]
          && !field[c * 2] && !field[c * 2 + 1] && !field[d * 2] && !field[d * 2 + 1]) continue;
        triangle(i, b, c, light, x0, x1, y0, y1);
        triangle(d, c, b, light, x0, x1, y0, y1);
        if (x0 < left) left = x0;
        if (x1 > right) right = x1;
        if (y0 < top) top = y0;
        if (y1 > bottom) bottom = y1;
      }
    }
    /* At the rim of the picture nothing is left to come in from beyond: there the way inwards runs out over a band that is several times
       as wide as the way itself, so what was drawn is drawn out a little, no row of it is seen twice, and nothing from beyond is ever
       shown. Along the rim and outwards it moves as it likes. room: how far it is from there to the rim; much: how much of this is
       needed: nothing while all that comes in comes from well inside. */
    const short = (v, room, way, much) => (
      much && room < way * RIM_BAND ? v * (1 - much * (1 - smooth(max(0, room) / way / RIM_BAND))) : v
    );
    /* used: which share of its way from the rim a place uses at most. From 1 on something would come from beyond. */
    const neededFor = (used) => smooth(clamp((used - RIM_NEAR) / (1 - RIM_NEAR)));

    /* Where another part has moved something already a place asks from there, one after the other: two parts that lie over each other then
       fold nothing between them. */
    return function write(map, field, light, depth) {
      const { data } = map, deep = map.deep.data;
      left = top = MAP;
      right = bottom = -1;
      drawGrid(field, light);
      if (right < 0) return;
      /* The furthest anything goes to each of the four sides. */
      let east = 0, west = 0, south = 0, north = 0, usedE = 0, usedW = 0, usedS = 0, usedN = 0;
      for (let y = top; y <= bottom; y++) {
        for (let o = (y * MAP + left) * 3, end = (y * MAP + right) * 3; o <= end; o += 3) {
          const u = drawnTo[o], v = drawnTo[o + 1];
          const x = (o / 3 % MAP + .5) * cellX, down = (y + .5) * cellY;
          if (u > 0) {
            if (u > east) east = u;
            if (u > x * usedE) usedE = u / x;
          } else if (u < 0) {
            if (-u > west) west = -u;
            if (-u > (size[0] - x) * usedW) usedW = -u / (size[0] - x);
          }
          if (v > 0) {
            if (v > south) south = v;
            if (v > down * usedS) usedS = v / down;
          } else if (v < 0) {
            if (-v > north) north = -v;
            if (-v > (size[1] - down) * usedN) usedN = -v / (size[1] - down);
          }
        }
      }
      const muchE = neededFor(usedE), muchW = neededFor(usedW), muchS = neededFor(usedS), muchN = neededFor(usedN);
      /* What moved it before may bring it from so much further. */
      const x0 = max(0, floor(left - map.far / cellX)), x1 = min(MAP - 1, Math.ceil(right + map.far / cellX));
      const y0 = max(0, floor(top - map.far / cellY)), y1 = min(MAP - 1, Math.ceil(bottom + map.far / cellY));
      for (let row = y0; row <= y1; row++) {
        for (let column = x0; column <= x1; column++) {
          const i = row * MAP + column, goneX = data[i * 2], goneY = data[i * 2 + 1];
          let u, v, z;
          if (!goneX && !goneY) {
            u = drawnTo[i * 3];
            v = drawnTo[i * 3 + 1];
            z = drawnTo[i * 3 + 2];
          } else {
            const fromX = clamp(column - goneX / cellX, 0, MAP - 1.001), fromY = clamp(row - goneY / cellY, 0, MAP - 1.001);
            const x = floor(fromX), y = floor(fromY);
            if (x + 1 < left || y + 1 < top || x > right || y > bottom) continue;
            const r = fromX - x, t = fromY - y, a = (y * MAP + x) * 3, c = a + MAP * 3;
            const one = (1 - r) * (1 - t), two = r * (1 - t), three = (1 - r) * t, four = r * t;
            u = drawnTo[a] * one + drawnTo[a + 3] * two + drawnTo[c] * three + drawnTo[c + 3] * four;
            v = drawnTo[a + 1] * one + drawnTo[a + 4] * two + drawnTo[c + 1] * three + drawnTo[c + 4] * four;
            z = drawnTo[a + 2] * one + drawnTo[a + 5] * two + drawnTo[c + 2] * three + drawnTo[c + 5] * four;
          }
          if (abs(u) + abs(v) < STILL) u = v = 0;
          if (!u && !v && !z) continue;
          const x = (column + .5) * cellX - goneX, y = (row + .5) * cellY - goneY;
          if (u) data[i * 2] += u > 0 ? short(u, x - cellX * .75, east, muchE) : short(u, size[0] - x - cellX * .75, west, muchW);
          if (v) data[i * 2 + 1] += v > 0 ? short(v, y - cellY * .75, south, muchS) : short(v, size[1] - y - cellY * .75, north, muchN);
          deep[i] += z * depth;
        }
      }
      map.far += max(east, west, south, north);
      for (let y = top; y <= bottom; y++) drawnTo.fill(0, (y * MAP + left) * 3, (y * MAP + right + 1) * 3);
    };
  }
  /* ---- Springs: one soft part of a picture as a body of its own ----
     Based on: a height field over the picture for the shape (thickness as a dome over the distance to the edge), the elastic grid of
     flesh.js for the movement, and inverse warping by a field of shifts (warp.js). What comes forward is magnified by the slope of
     its height, as a lens does (parallax to the first order). Own code. This file lays a small grid over the part, works out from its
     shape what flesh.js wants to know, and turns what comes back into shifts. It knows no up or down: which way weight pulls comes
     from outside, and the picture was drawn with that weight on it. So what is drawn is only how far it is from how it hangs there: a
     figure that stands still is its picture, dot for dot.

       const b = bodyOf(region, size, [0, 1]); b.load(mask);
       b.step(dt, [x, y, angle], [gx, gy]);      // how far what carries it has come since the picture, in dots, and the pull now
       b.write(map);                             // adds its shifts and its light to the map of the whole picture
       b.hit({ at, to, size, hard });  b.press({ at, size }) → { to, free }

     The grid itself is laid along the pull the picture was drawn with, so a part swings the same whichever way up it was drawn.
     The part is what `size` or the mask says, and its drawn outline lies on that edge: so the outline is carried most of the way, and
     the movement fades out in a ring around it. Only where it is attached it is held: above it (seen from its weight), and on the side
     that `hold` names. There it fades out within. */
  /* How many dots of nothing a stiff piece may bring in from the rim of the picture, where its last row goes on. */
  const RIM = 16;
  const STAYS = [0, 0, 0, 0, 0];          // a stiff piece that does not move
  const WHOLE = 1.3;          // one that lies before or behind another is a thing of its own: a hand takes the whole of it along, as wide as this share of half its width, and the dent stays where the finger is
  const SWING_KEPT = .4;          // seconds: how long the way it swings is remembered
  const FORWARD = .5;          // how much further towards us it comes when it gets broader, as a share of that
  const FILLS = 2;          // how often room is made and filled in one step
  const SWELL = .35;          // seconds until what stays low counts as sunk for good
  const RIDE_TURN = .3;          // the most a stiff piece turns, in radians
  const RIM_NEAR = .6;          // from which share of the way to the rim on that is done, little by little
  const RIM_BAND = 3.2;          // over how many times the way inwards that runs out at the rim of the picture
  const PULL_SEEN = 5.5;          // how much more than it is a change of the pull counts, to be seen in a small tilt
  /* What is said of a part whose links are stiffer than its steps can follow: '' when all of them are kept. */
  function easedNote(s, { there, flesh }) {
    const { eased = 1, firmed = 1 } = (there && flesh) || {}, share = (v) => `${round(v * 100)}%`;
    return min(eased, firmed) < .9 ? `"${s.group || s.name || s.kind}" is stiffer than can be reckoned with: ${share(firmed)} of firm and ${share(eased)} of ripple is left` : '';
  }
  function bodyOf(s, size, drawn = [0, 1], headH = 0) {
    let region = null, dents = null;
    /* Of the grid: how far each place goes (x, y), how high it comes, the same with the dents, how light it is. */
    let field, high, pressed, light, room;
    /* The same field as a picture or a mesh can show it, without folding over itself; and what turns it round (warp.js). */
    let visible, unfold, show;
    let before = null, movedBefore = false, pushed = false;          // the same before something beside it pushed it away (aside)
    /* What carries it: before, how fast, where the body feels it, where it is seen. */
    let was = null, speed = [0, 0, 0], place1 = [0, 0, 0, 0], seen = [0, 0, 0];
    let ways = null, moved = false, turn = 0, middle = [0, 0, 0], lowFor = 0, passed = 0;          // lowFor: how low it has been for a while
    let jolt = [0, 0], leans = [0, 0];

    const load = (...given) => atOnce(loading(...given));
    function* loading(mask, masks = {}) {
      region = null;
      const found = yield* regionIn(s, size, drawn, headH, mask, masks);
      if (!found) return;
      region = found;
      const { w, h } = region;
      field = new Float32Array(w * h * 2);
      visible = new Float32Array(w * h * 2);
      before = new Float32Array(w * h * 2);
      unfold = unfoldOf(w, h, region.shows, region.tightest);
      high = new Float32Array(w * h);
      light = new Float32Array(w * h);
      pressed = new Float32Array(w * h);
      room = new Float32Array(w * h);
      show = showerOf(region, size);
      dents = dentsOf(region);
      restart();
    }
    const ridesAtRest = () => region.rides.forEach((o) => { o.now = [o.mid[0], o.mid[1], 0, 0, 0]; });
    /* As the picture has it. */
    function restart() {
      was = null;
      speed = [0, 0, 0];
      place1 = [0, 0, 0, 0];
      jolt = [0, 0];
      leans = [0, 0];
      middle = [0, 0, 0];
      lowFor = 0;
      pushed = false;
      ways = { angle: 0, far: 0, along: 0, aslant: 0 };
      moved = false;
      if (!region) return;
      dents.clear(true);          // a hand that lies on it stays
      ridesAtRest();
      region.flesh.reset();
      field.fill(0);
      visible.fill(0);
      high.fill(0);
      light.fill(0);
    }

    /* What comes back from the grid, made ready to be looked up. */
    function ready() {
      pushed = false;
      if (!gather()) {
        if (moved) {
          field.fill(0);
          visible.fill(0);
          high.fill(0);
          light.fill(0);
          ridesAtRest();
        }
        moved = false;
        middle = [0, 0, 0];
        lowFor = 0;
        return;
      }
      moved = true;
      lookWhere();
      magnify();
      for (let turn1 = 0; turn1 < FILLS; turn1++) keepFull();
      lean();
      sag();
      if (region.ground) keepToGround();
      if (dents.any) {
        addDents();
        magnify();
      } else pressed.fill(0);
      for (let i = 0; i < pressed.length; i++) pressed[i] += high[i];
      unfold(field, visible);
      region.rides.forEach(carryRide);
    }
    /* What is seen gives way to something beside it: lists of how much each place does, how much of each list, and the way, on the grid.
       Without a list it is again as it was; with one after another it gives way to all of them. */
    function aside(lists, much, x, y) {
      const kept = pushed;
      if (pushed && !lists) {
        visible.set(before);
        moved = movedBefore;
        pushed = false;
        if (moved) region.rides.forEach(carryRide);
        else ridesAtRest();
      }
      if (!lists) return;
      if (!kept) {
        before.set(visible);
        movedBefore = moved;
      }
      field.set(visible);
      lists.forEach((list, n) => {
        if (much[n]) for (let i = 0; i < list.length; i++) {
          field[i * 2] += list[i] * much[n] * x;
          field[i * 2 + 1] += list[i] * much[n] * y;
        }
      });
      pushed = moved = true;
      unfold(field, visible);
      region.rides.forEach(carryRide);
    }
    /* How far every place goes. False when nothing does. */
    function gather() {
      const { w, h, g, shows, part, seam, flesh } = region, at = flesh.at, sum = [0, 0, 0];
      let far = 0, all = 0;
      for (let i = 0; i < w * h; i++) {
        const k = shows[i];
        if (!k) continue;
        const x = at[i * 3], y = at[i * 3 + 1], z = at[i * 3 + 2];
        field[i * 2] = x * k;
        field[i * 2 + 1] = y * k;
        pressed[i] = high[i] = z * k;
        far = max(far, abs(x), abs(y), abs(z));
        if (!part[i]) continue;
        all++;
        sum[0] += field[i * 2];
        sum[1] += field[i * 2 + 1];
        sum[2] += high[i];
      }
      if (!far && !dents.any) return false;
      middle = sum.map((v) => v / max(1, all) * g);
      if (seam) smoothSeam(seam, w);
      return true;
    }
    function addDents() {
      const { w, h, shows } = region;
      for (let i = 0; i < w * h; i++) {
        if (!shows[i]) continue;
        const shift = dents.shiftAt(i % w, floor(i / w), i);
        field[i * 2] += shift[0] * shows[i];
        field[i * 2 + 1] += shift[1] * shows[i];
        pressed[i] = shift[2] * shows[i];
      }
    }
    /* The two halves part in the body, but what is drawn over the fold, a neckline or a hem, has no kink there. */
    function smoothSeam(seam, w) {
      const x = evened(field.filter((_, i) => i % 2 === 0), w, 5), y = evened(field.filter((_, i) => i % 2 === 1), w, 5);
      for (let i = 0; i < seam.length; i++) {
        if (!(seam[i] > .02)) continue;
        field[i * 2] += seam[i] * (x[i] - field[i * 2]);
        field[i * 2 + 1] += seam[i] * (y[i] - field[i * 2 + 1]);
      }
    }
    /* Which way it has been swinging lately, as an angle, and how far, squared. A way and its opposite are the same, so twice the angle
       is what is summed; without any it is the way of the pull. */
    function lookWhere() {
      const { half, down } = region, [x, y] = middle, keep = exp(-passed / SWING_KEPT);
      ways.far = max(ways.far * keep, x * x + y * y);
      ways.along = ways.along * keep + (x * x - y * y) * (1 - keep);
      ways.aslant = ways.aslant * keep + 2 * x * y * (1 - keep);
      const pull = .0005 * half * half, [a, b] = down[0] || down[1] ? down : [0, 1];
      ways.angle = Math.atan2(ways.aslant + pull * 2 * a * b, ways.along + pull * (a * a - b * b)) / 2;
    }
    /* There is always as much of it. Thrown against what holds it, it is first given room there (unfold), and what it still loses in
       length it gains in width: how much, follows from its area, which grows evenly with the width it is given. The other way round it
       gets slimmer. It gets broader across the way it has gone. */
    function keepFull() {
      const { w, h, g, half, part, swells, about: [midX, midY] } = region;
      unfold(field, visible, true);
      field.set(visible);
      const acrossX = -sin(ways.angle), acrossY = cos(ways.angle);
      const swelling = room.fill(0);
      for (let y = 0, i = 0; y < h; y++) {
        for (let x = 0; x < w; x++, i++) if (swells[i]) swelling[i] = ((x - midX) * acrossX + (y - midY) * acrossY) * swells[i];
      }
      let area = 0, gains = 0, all = 0;
      for (let i = 0; i < part.length - w; i++) {
        const b = i + 1, c = i + w, d = c + 1, inside = part[i] + part[b] + part[c] + part[d];
        if (!inside) continue;
        /* The area of a square of the grid where it is now, by its two diagonals; and what it gains for each bit of width. */
        const x1 = 1 + field[d * 2] - field[i * 2], y1 = 1 + field[d * 2 + 1] - field[i * 2 + 1];
        const x2 = field[c * 2] - field[b * 2] - 1, y2 = 1 + field[c * 2 + 1] - field[b * 2 + 1];
        const one = swelling[d] - swelling[i], two = swelling[c] - swelling[b];
        area += inside * (x1 * y2 - y1 * x2) / 2;
        gains += inside * (one * (acrossX * y2 - acrossY * x2) + two * (acrossY * x1 - acrossX * y1)) / 2;
        all += inside;
      }
      const much = clamp((all - area) / max(gains, all * .05), -.5, 2) * smooth(clamp(sqrt(ways.far) / half / .04));
      for (let i = 0; i < swells.length; i++) {
        if (!swells[i]) continue;
        const k = much * swelling[i];
        field[i * 2] += k * acrossX;
        field[i * 2 + 1] += k * acrossY;
        high[i] += FORWARD * much * half / g * swells[i] * swells[i];          // and it comes forward by a share of that
      }
    }
    /* What stays low for a while sinks into itself and gets broader for good; on the ground at once. */
    function sag() {
      const { half, across, shows, ground, down } = region, low = middle[1] / half * 2;
      lowFor += (low - lowFor) * (1 - exp(-passed / SWELL));
      if (!down[0] && !down[1]) return;
      const much = Math.tanh(ground ? low : lowFor) / 2;
      if (much) for (let i = 0; i < across.length; i++) field[i * 2] += much * across[i] * shows[i];
    }
    function keepToGround() {
      const { way: [a, b], much } = region.ground;
      for (let i = 0; i < much.length; i++) {
        const k = (field[i * 2] * a + field[i * 2 + 1] * b) * (much[i] - 1);
        field[i * 2] += k * a;
        field[i * 2 + 1] += k * b;
      }
    }
    /* Light falls from where weight does: a side that leans up is lighter, one that leans down darker, and what is deep a very little
       darker. */
    function lean() {
      const { w, h, g, half, shows } = region, R = half / g;
      for (let i = w; i < w * h - w; i++) if (shows[i]) light[i] = .12 * high[i] / R + .4 * (high[i + w] - high[i - w]) / 2;
    }
    /* What is pressed in draws its surroundings in, what swells pushes them out: that is the dent, the light only helps it. A small dent
       gets a raised rim, broad movements stay as they are. Of a great `depth` it is the light that grows. */
    function magnify() {
      const { T, w, h, g, half, shows } = region, deep = T.depth > 2 ? 2 + Math.log(T.depth / 2) : T.depth, lens = deep * .32 * half / g;
      const near = evened(pressed.slice(), w, 1), wider = evened(near.slice(), w, 5);
      for (let i = 0; i < w * h; i++) near[i] = 1.9 * near[i] - .9 * wider[i];
      for (let i = w; i < w * h - w; i++) {
        if (!shows[i]) continue;
        field[i * 2] -= lens * ((near[i + 1] - near[i - 1]) / 2);
        field[i * 2 + 1] -= lens * ((near[i + w] - near[i - w]) / 2);
      }
    }
    /* What lies on it goes along as one stiff piece: how far it has come and turned, from what goes on under it. */
    function carryRide(o) {
      const { w, g, lies } = region, { much } = o;
      let u = 0, v = 0, angle = 0;
      if (!o.hung) {
        for (let i = 0; i < much.length; i++) if (much[i]) {
          u += much[i] * visible[i * 2];
          v += much[i] * visible[i * 2 + 1];
        }
        u /= o.all;
        v /= o.all;
      }
      for (let i = 0; i < much.length; i++) {
        if (much[i]) angle += much[i] * ((i % w - o.cx) * (visible[i * 2 + 1] - v) - (floor(i / w) - o.cy) * (visible[i * 2] - u));
      }
      angle = RIDE_TURN * Math.tanh(angle / o.turns / RIDE_TURN);
      let [x, y] = turnBy([u * g, v * g], lies), inwards = 0;
      /* Where the rim of the picture cuts it off nothing more of it can come in from there. */
      o.rims.forEach(([px, py, nx, ny]) => {
        const ax = px - o.mid[0], ay = py - o.mid[1];
        inwards = max(inwards, (x - angle * ay) * nx + (y + angle * ax) * ny);
      });
      if (inwards > 0) {
        const k = RIM * Math.tanh(inwards / RIM) / inwards;
        x *= k;
        y *= k;
        angle *= k;
      }
      o.now = [o.mid[0], o.mid[1], angle, x, y];
    }
    /* A place of the picture as it is seen now, on the grid; and whether anything moves there. */
    const spotOf = (p) => {
      const { held, toGrid } = region, q = turnBy([p[0] - held[0] - seen[0], p[1] - held[1] - seen[1]], -seen[2]);
      return toGrid(q[0] + held[0], q[1] + held[1]);
    };
    const on = (p) => {
      const { w, h, shows } = region, x = round(p[0]), y = round(p[1]);
      return x >= 0 && y >= 0 && x < w && y < h && shows[y * w + x] > .25;
    };
    /* place: how far what carries it has come and turned, and how far towards us; pull: which way weight pulls now. seenAt: the share of it that is drawn by
       the picture itself. */
    function step(dt, place = [0, 0, 0], pull = drawn, seenAt = place) {
      if (!region) return;
      const { T, g, half, lies, turned, down, flesh } = region, to = [num(place[0]) / g, num(place[1]) / g, num(place[2]), num(place[3]) / g];
      seen = seenAt;
      if (dt > .4) restart();
      if (!was || !(dt > 0)) {
        was = was || to;
        if (!(dt > 0)) return;
      }
      /* The grid lies turned on the picture, so the way is turned into it. A jump from here to there between two pictures is no blow
         without end: its speed is taken up in a few steps. */
      const go = turnBy([(to[0] - was[0]) / dt, (to[1] - was[1]) / dt], turned - lies);
      const fasterX = go[0] - speed[0], fasterY = go[1] - speed[1], fasterZ = (to[3] - was[3]) / dt - speed[2];
      const top = T.far * half / g * T.hz * 10, faster = Math.hypot(fasterX, fasterY, fasterZ);
      const k = faster > 1e-3 ? top * Math.tanh(faster / top) / faster : 1;
      speed = [speed[0] + fasterX * k, speed[1] + fasterY * k, speed[2] + fasterZ * k];
      jolt = turnBy([fasterX * k * g * T.gain * T.side, fasterY * k * g * T.gain], lies - turned);
      leans = [num(pull[0]) - drawn[0], num(pull[1]) - drawn[1]];
      was = to;
      place1 = [place1[0] + speed[0] * T.gain * T.side * dt, place1[1] + speed[1] * T.gain * dt, to[2], place1[3] + speed[2] * T.gain * dt];
      /* What is drawn is how much further it hangs than it was drawn. */
      const slept = flesh.rests, hangs = turnBy([num(pull[0]), num(pull[1])], turned - to[2] - lies);
      flesh.step(dt, place1, hangs.map((v, i) => down[i] + PULL_SEEN * (v - down[i])));
      if (slept && flesh.rests && !dents.any) return;
      dents.step(dt);
      turn++;
      passed = dt;
      ready();
    }

    /* A blow. size in dots, or share: of half the width of the part. Gives whether it landed on it. */
    function hit({ at, to = [0, 0, -1], size: wide, share = .45, hard = 1 }) {
      if (!region) return false;
      const { T, g, half, lies, flesh } = region, p = spotOf(at);
      if (!T.reach || !on(p)) return false;
      const [x, y] = turnBy(to, -seen[2] - lies), z = num(to[2]), long = Math.hypot(x, y, z), l = max(1, long);
      const spot = (num(wide) || share * half) / g, force = num(hard, 1);
      const deep = T.dent * half / g * 1.25 * Math.tanh(force / 1.25) * min(1, long);
      /* The whole of it leans away broadly, on the grid; the dent and the ring are laid over that. */
      flesh.hit({ at: p, to: [x * .6, y * .6, z * .4], size: spot * 1.7, hard: force * .5 * T.reach / T.far });
      dents.add(p, [x / l, y / l], deep, spot, { much: 1, ring: deep * T.wave }, max(0, -z) / l);
      return true;
    }
    /* A hand. to: how far it has gone since it came, in dots, the third towards us; with `most` in shares of the most this part moves. takes: how much of
       the way the whole part goes along when it is moved aside. */
    function press({ at, size: wide, share = .45, beside = [0, 0], most = false, takes = .4 }) {
      if (!region) return null;
      const { T, g, half, lies, flesh } = region, from = spotOf(at);
      if (!T.reach || !on(from)) return null;
      const aside = turnBy(beside, -seen[2] - lies), p = [from[0] + aside[0] * half / g, from[1] + aside[1] * half / g];
      const spot = (num(wide) || share * half) / g, hand = flesh.press({ at: p, size: s.front ? max(spot, WHOLE * half / g) : spot });
      const k = most ? T.reach * half / g : 1 / g, R = T.dent * half / g;
      let dent = null;
      return {
        to(v) {
          const [x, y] = turnBy([num(v[0]), num(v[1])], -seen[2] - lies), z = num(v[2]) * k;
          const sideways = Math.hypot(x, y) * k, inwards = max(0, -z);
          const grip = sideways > inwards, deep = max(inwards, sideways * (grip ? .8 : .5)), broad = grip && !s.front ? takes : 1;
          hand.to([x * k * broad, y * k * broad, z]);          // what is gripped goes in where the hand is, not the whole of it
          if (deep < 1e-3 && !dent) return;
          if (!dent) {
            const way = sideways > deep * .3 ? [x * k / sideways, y * k / sideways] : [0, 0];
            dent = dents.add(p, way, R, spot, { stays: true, much: 0, grip });
          }
          dent.at = [p[0] + x * k * .7, p[1] + y * k * .7];
          dent.into = R * inwards / max(deep, 1e-9);
          dent.much = 1.6 * Math.tanh(deep / R / 1.6);
          dent.mark = inwards > sideways * .4 ? 1 : .35;
        },
        free() {
          hand.free();
          if (!dent || !dent.stays) return;
          dent.stays = false;
          dent.let = true;
          dent.t = 0;
          dent.ring = R * T.wave * .3 * dent.much;
        }
      };
    }
    /* The marks of the touches, for the light: [x, y, how wide, how deep now], and the oval they stay in: its middle, and its two ways. */
    function marksNow() {
      const { T, g, middle: [mx, my], oval: [lx, ly], toPicture } = region, a = num(s.turn) * PI / 180;
      return dents.all.filter((o) => o.now > 0).map((o) => {
        const [x, y] = toPicture(o.at[0], o.at[1]);
        const ways = [cos(a) / lx, sin(a) / lx, -sin(a) / ly, cos(a) / ly];
        return [[x, y, o.size * g, o.now * o.mark * min(1, T.depth)], [mx, my, 0, 0], ways];
      });
    }

    return {
      load, loading, restart, step, hit, press, aside,
      write(map) { show(map, visible, light, region.T.depth); },
      get there() { return !!region; },
      get held() { return region ? region.held : s.at; },
      get moved() { return moved; },
      /* A touch still runs through it, though its middle may be still. */
      get ripples() { return !!region && dents.all.some((o) => !o.stays); },
      get half() { return region ? region.half : 1; },
      get most() { return region ? region.T.far * region.half : 0; },
      /* How far a hand may take it. */
      get reach() { return region ? region.T.reach * region.half : 0; },
      /* One for each that was given, in that order: the picture knows them by their number. What lies where nothing moves stays. */
      get rides() { return (s.rides || []).map((_, i) => (region && region.rideAt[i] ? region.rideAt[i].now : STAYS)); },
      get marks() { return region ? marksNow() : []; },
      /* What carries it, for what is worn over it (cloth.js): how much faster it goes since the step before, in dots, and how much more
         weight pulls than as it was drawn. */
      get jolt() { return jolt; },
      get leans() { return leans; },
      /* What region.js worked out about it. */
      get shape() { return region; },
      get flesh() { return region && region.flesh; },
      get now() {
        const [x, y] = region ? turnBy(middle, region.lies) : [0, 0];
        return [[x, y], [middle[2], turn]];
      },
      /* How far it is from how it was drawn, where it has gone furthest: in dots of the picture. */
      get far() {
        if (!region) return [0, 0];
        let most = 0, at = 0;
        for (let i = 0; i < visible.length; i += 2) {
          const d = visible[i] * visible[i] + visible[i + 1] * visible[i + 1];
          if (d > most) [most, at] = [d, i];
        }
        return turnBy([visible[at] * region.g, visible[at + 1] * region.g], region.lies);
      },
      /* The grid as it is, for what reads it itself (flesh-mesh.js): what moves, how far, how high, how light. */
      get grid() {
        const { w, h, g, lies, T, shows, toGrid } = region;
        return { w, h, g, lies, depth: T.depth, field: visible, relief: pressed, light, shows, spot: toGrid };
      }
    };
  }
  /* ---- Springs: what a body does that one picture does not show ----
     Somebody who talks, breathes, looks round and stands on two legs moves the trunk all the time. A figure that is one picture is drawn nearly still, so what hangs on
     that trunk would hang on nothing. This file says how the trunk would go: small ways, as shares of half the width of a part, up is below 0. They are felt by a soft
     part (deform.js) and not drawn. How a part answers is flesh.js alone: nothing here changes how soft or how heavy it is, or how far it may go.

       const life = lifeOf(); const now = life.step(dt, moment); now.talk → [x, y, turn]; turn in radians, its front towards the right

     By eye, for a part that is worn tight: a phrase begins with a breath, words that count give a small bounce, now and then the weight goes to the other leg. */
  const LIFE = {
    beat: .36,                                       // seconds: one bounce, there and back; near the time a chest swings in, so little is enough
    talk: { first: .029, next: [.016, .026], every: [.75, 1.35], aside: .3, turn: .018, quiet: .28 },          // how high: the first word after a pause, and one that counts; how long between two; how much of it goes aside and turns; what is a pause
    turn: { aside: .05, turn: .1, soon: .07 },       // for a head that is turned wholly: the shoulders go along a little
    nod: { down: .07 },
    idle: { every: [3.2, 6.5], aside: .05, sinks: .026, turn: .04, goes: .5 },          // the weight on the other leg, and how the body sinks into it
    breath: .05,                                     // how much lighter a part hangs when the ribs are lifted wholly
    moods: { happy: [-.06, -.035], surprised: [-.065], angry: [.04, .025], sad: [.045], concerned: [.03], relaxed: [.035] },          // a mood that comes: bounces one after the other, or a sigh that sinks
    small: 34, most: 2.2                             // a part whose half width is fewer dots of the screen than `small` is moved by as much more, up to `most` times: so it is seen at the size of a chat
  };
  function lifeOf() {
    let t = 0, r = 0, beats = [], quiet = 9, due = 0, shift = 0, side = 0, from = 0, goneAt = -9, mood = '', head = [0, 0], sleeps = false, stirred = -9;
    const now = { talk: [0, 0, 0], turn: [0, 0, 0], nod: [0, 0, 0], mood: [0, 0, 0], idle: [0, 0, 0], breath: 0 };
    const rnd = () => { r ^= r << 13; r >>>= 0; r ^= r >>> 17; r ^= r << 5; r >>>= 0; return r / 4294967296; }, between = ([a, b]) => a + (b - a) * rnd();
    const beat = (is, way, wait = 0, long = LIFE.beat) => { beats.push({ is, way, at: t + wait, long }); stirred = max(stirred, t + wait + long); };
    function reset() { t = r = 0; beats = []; quiet = 9; due = shift = side = from = 0; goneAt = stirred = -9; mood = ''; head = [0, 0]; Object.keys(now).forEach((k) => { now[k] = k === 'breath' ? 0 : [0, 0, 0]; }); }
    function step(dt, m) {
      const much = num(m.lives), c = m.ch || {}; if (!much) { if (t) reset(); return now; } if (!(dt > 0)) return now;
      if (!r) { r = (num(m.seed, 1) * 2654435761) >>> 0 || 1; shift = between(LIFE.idle.every) * .6; mood = m.look ? m.look.name : ''; } t += dt;
      const T = LIFE.talk, I = LIFE.idle, voice = num(c.voice); sleeps = !m.talks && num(c.lids) > .95 && (sleeps || quiet > 2);
      if (m.talks && voice > .2) {
        if (quiet > T.quiet || t >= due) { const high = quiet > T.quiet ? T.first : between(T.next), way = rnd() < .5 ? -1 : 1; beat('talk', [way * high * T.aside, -high, way * T.turn * high / T.first]); due = t + between(T.every); }
        quiet = 0; shift = max(shift, t + 1.5);
      } else quiet += dt;
      /* Somebody who sleeps only breathes. */
      if (t >= shift) { shift = t + between(I.every) * (mood === 'happy' ? .6 : 1); if (!sleeps) { from = side; side = side ? 0 : rnd() < .5 ? -1 : 1; goneAt = t; beat('idle', [0, I.sinks, 0], I.goes * .55); stirred = max(stirred, t + I.goes); } }
      const name = m.look ? m.look.name : ''; if (name !== mood) { mood = name; (own(LIFE.moods, name) ? LIFE.moods[name] : []).forEach((y, n) => beat('mood', [0, y * num(m.look.much, 1), 0], n * LIFE.beat * 1.1, y > 0 && n + 1 === LIFE.moods[name].length ? LIFE.beat * 2 : LIFE.beat)); }
      const go = 1 - exp(-dt / LIFE.turn.soon), turn = num(c['head.turn']) + num(c['head.around']), nod = num(c['head.nod']); head = [head[0] + (turn - head[0]) * go, head[1] + (nod - head[1]) * go];
      ['talk', 'mood', 'idle'].forEach((k) => { now[k] = [0, 0, 0]; });
      beats = beats.filter((b) => { const u = (t - b.at) / b.long; if (u > 0 && u < 1) { const k = sin(PI * u) ** 2 * much; b.way.forEach((v, i) => { now[b.is][i] += v * k; }); } return u < 1; });
      const stands = (from + (side - from) * eased((t - goneAt) / I.goes)) * much; now.idle[0] += stands * I.aside; now.idle[2] += stands * I.turn;
      now.turn = [head[0] * LIFE.turn.aside * much, 0, head[0] * LIFE.turn.turn * much]; now.nod = [0, head[1] * LIFE.nod.down * much, 0]; now.breath = num(c.breath) * LIFE.breath;
      return now;
    }
    return { step, reset, /* Something of it is on its way, or swings out after it. */ get busy() { return t > 0 && t < stirred + .7; } };
  }
  /* All of it for one part, by the shares of its `inputs` (1 as it comes): [x, y, turn]. */
  const feltOf = (now, shares) => ['talk', 'turn', 'nod', 'mood', 'idle'].reduce((sum, k) => sum.map((v, i) => v + now[k][i] * num(shares[k], 1)), [0, 0, 0]);
  /* How much more a part is moved that is seen small: half its width, and the dots of the screen to one of the picture. */
  const shownMore = (half, dots) => (dots > 0 ? clamp(LIFE.small / (half * dots), 1, LIFE.most) : 1);
  /* ---- Springs: two soft parts that meet ----
     Based on: a penalty with a damper where two bodies would run into each other (Moore and Wilhelms, SIGGRAPH 1988). Own code.
     Left and right are two bodies, each with its own weight and its own tie. Nothing joins them. Along the line where they face each
     other a few rows look how far apart the two sides are now, as they are drawn. Where they would overlap both are pushed back, each by
     as much as the other; how they rub on each other takes a little of the speed they have against each other. What touched as it was
     drawn may touch, and what stood apart has that much way to go first.
     A push takes time, and by then they are in each other. So what is left of that is taken out of what is seen, half from each: as
     much along every row as it needs with all others counted, and never a pull (projected Gauss-Seidel, as in Erleben, 2007).

     The same holds for any two soft parts that lie beside each other, a chest over a belly or two thighs: but what is drawn within another
     part lies on it and is carried by it, so those do not meet.

       const [c] = contactsOf(bodies);          // all that meet, as one; none when nothing does
       c.step(dt);          // before the bodies take their step
       c.part();            // after it */
  /* What is worn over both is a tie as well: where one goes the other is drawn along, and the more the tighter it is. tied: the share of its way a half that is moved by itself
     brings the other one to, 0 to this. Where one half lies before the other (front: 1 or 2) they are two things: nothing pushes, and nothing is tied. */
  const TIED_MOST = .9, TIE_DAMPS = .5, EASY = .4;          // EASY: a body gives way in more than one manner, so less is needed than for a weight on a spring
  const ROWS = 7, PUSH = 4, SOFTEN = .5, RUB = .25;          // rows; how hard against the tie itself; how much is damped, across and along
  const PUSHED = .3;          // how far around a row the push reaches, as a share of half the width
  /* What is seen gives way from the rim as far as this into it, in halves of its width; so often the rows are balanced; and how much a
     place at the rim, which moves less than the rest, may be asked for at most. */
  const GIVES_WAY = 1.6, BALANCED = 12, LEAST_GIVEN = .15;
  /* How far an oval reaches along a way. */
  const reachAlong = ({ size: [a, b], turn }, [x, y]) => {
    const [p, q] = turnBy([x, y], -num(turn) * PI / 180);
    return Math.hypot(a * p, b * q);
  };
  /* The line between two ovals: the way from the first to the second, and the place where they meet, measured along it. */
  const meetingOf = (one, other) => {
    const dx = other.at[0] - one.at[0], dy = other.at[1] - one.at[1], l = Math.hypot(dx, dy) || 1, way = [dx / l, dy / l];
    const from = one.at[0] * way[0] + one.at[1] * way[1];
    return { way, from, apart: l, at: from + (l + reachAlong(one, way) - reachAlong(other, way)) / 2 };
  };
  /* How hard each row pushes now, across and along, from how far it is apart and how fast that changes: null when it does not. For two or three
     directions alike (flesh-figure.js). stiff: the stiffness of the two ties. */
  function pushesOf(rows, dt, stiff) {
    const k = min(...stiff) * PUSH, w = sqrt(min(...stiff));
    return rows.map((r) => {
      if (!r.now) return null;
      const [gap, slid] = r.now, [wasGap, wasSlid] = r.was || r.now;
      r.was = r.now;
      return gap >= 0 ? null : [max(0, -gap * k - (gap - wasGap) / dt * w * SOFTEN * 2), -(slid - wasSlid) / dt * w * RUB];
    });
  }
  /* How much each row has to give way so that none is in the other, when a bit of each comes to all: come[row][other]. */
  function balanced(need, come) {
    const much = need.map(() => 0);
    for (let k = 0; k < BALANCED; k++) {
      need.forEach((v, n) => { much[n] = max(0, much[n] + (v - come[n].reduce((sum, c, m) => sum + c * much[m], 0)) / max(LEAST_GIVEN, come[n][n])); });
    }
    return much;
  }
  /* What pushes on a body comes from all that it meets: kept for each of them, as the body takes one list. */
  const gathered = () => {
    const kept = new Map();
    return (by, body, list) => {
      const all = kept.get(body) || new Map();
      kept.set(body, all.set(by, list));
      body.flesh.shove([].concat(...all.values()));
    };
  };
  function contactOf(one, other, shoved, pair = true) {
    const { way: [ex, ey], apart } = meetingOf(one.s, other.s), rows = [], both = [one.body, other.body];
    const tall = min(...[one, other].map(({ s }) => reachAlong(s, [-ey, ex])));
    /* The side of an oval that faces the other one, so far beside its middle; just inside, where it is all its own. */
    const sideOf = ({ s, body }, off, facing) => {
      const { offOf, toGrid, half } = body.shape;
      const place = (t) => [s.at[0] + ex * t * facing - ey * off, s.at[1] + ey * t * facing + ex * off];
      let near = 0, far = reachAlong(s, [ex, ey]) * 1.5;
      for (let i = 0; i < 20; i++) {
        const t = (near + far) / 2;
        if (offOf(toGrid(...place(t))) < 1) near = t;
        else far = t;
      }
      return { edge: near, at: toGrid(...place(max(0, near - .15 * half))), rim: toGrid(...place(max(0, near - .03 * half))) };
    };
    if (!(pair && one.s.front) && both.every((b) => b.there)) {
      for (let k = 0; k < ROWS; k++) {
        const off = tall * .8 * (k / (ROWS - 1) * 2 - 1), a = sideOf(one, off, 1), b = sideOf(other, off, -1);
        rows.push({ gap: max(0, apart - a.edge - b.edge), at: [a.at, b.at], rim: [a.rim, b.rim], was: null, now: null });
      }
    }
    const spots = both.map((b, n) => rows.map((r) => {
      const { w, h, g, half } = b.shape, size = PUSHED * half / g, list = [];
      for (let i = 0; i < w * h; i++) {
        const much = exp(-((i % w - r.at[n][0]) ** 2 + (floor(i / w) - r.at[n][1]) ** 2) / size / size);
        if (much > .02) list.push([i, much / ROWS * 2.5]);
      }
      return list;
    }));
    /* How far a place of a body has come, in dots of the picture. */
    const goneOf = (b, [x, y]) => {
      const { w, g, lies, field } = b.grid, column = floor(x), row = floor(y), r = x - column, t = y - row, j = (row * w + column) * 2;
      const read = (n) => (field[j + n] * (1 - r) + field[j + n + 2] * r) * (1 - t)
        + (field[j + n + w * 2] * (1 - r) + field[j + n + w * 2 + 2] * r) * t;
      return turnBy([read(0) * g, read(1) * g], lies);
    };
    /* How far each row is still apart, below 0 where they overlap. */
    const gaps = (where = 'at') => rows.map((r) => {
      const a = goneOf(both[0], r[where][0]), b = goneOf(both[1], r[where][1]), x = b[0] - a[0], y = b[1] - a[1];
      return [r.gap + x * ex + y * ey, y * ex - x * ey];
    });
    /* How much every place of a body gives way for each row, and how much of that comes to the rim at every row. */
    const gives = both.map((b, n) => rows.map((r) => {
      const { w, h, g, half, lies, shows } = b.shape, list = new Float32Array(w * h), [ax, ay] = turnBy([ex, ey], -lies);
      const wide = tall * 1.6 / (ROWS - 1) / g, deep = GIVES_WAY * half / g;
      for (let i = 0; i < w * h; i++) {
        const x = i % w - r.rim[n][0], y = floor(i / w) - r.rim[n][1], inwards = (x * ax + y * ay) * (n ? 1 : -1), beside = y * ax - x * ay;
        list[i] = shows[i] * exp(-beside * beside / wide / wide / 2) * (1 - smooth(clamp(inwards / deep)));
      }
      return list;
    }));
    const come = rows.map((r) => rows.map((_, k) => both.reduce((sum, b, n) => {
      const { w } = b.shape, [x, y] = r.rim[n], column = floor(x), row = floor(y), u = x - column, t = y - row, j = row * w + column;
      const list = gives[n][k];
      return sum + (list[j] * (1 - u) + list[j + 1] * u) * (1 - t) + (list[j + w] * (1 - u) + list[j + w + 1] * u) * t;
    }, 0)));
    const look = () => gaps().forEach((v, n) => { rows[n].now = v; });
    function part() {
      const need = gaps('rim').map(([gap]) => max(0, -gap));
      if (!need.some((v) => v > .01)) return;
      const much = balanced(need, come);
      both.forEach((b, n) => {
        const { g, lies } = b.shape, [x, y] = turnBy([ex / g, ey / g], -lies), way = n ? 1 : -1;
        b.aside(gives[n], much, x * way, y * way);
      });
    }
    /* Where the middle of each half is, and the places that are drawn along: all that is seen of it, most in the middle. */
    const tied = pair && !one.s.front && both.every((b) => b.there) ? num(one.s.tied) : 0, mids = tied ? [one, other].map(({ s, body }) => body.shape.toGrid(...s.at)) : [], drawn = tied ? both.map((b) => Array.from(b.shape.shows, (v, i) => [i, v]).filter((v) => v[1] > .05)) : [];
    let before = null;
    /* A spring between the two, so stiff that the one that is not touched comes as far as `tied` says: k / (k + its own) of the way. */
    function pull(dt, pushes) {
      const at = both.map((b, n) => goneOf(b, mids[n])), off = [0, 1].map((c) => at[0][c] - at[1][c]), fast = [0, 1].map((c) => (before ? (off[c] - before[c]) / dt : 0)); before = off;
      if (Math.hypot(...off) < .01 && Math.hypot(...fast) < .1) return;
      both.forEach((b, n) => {
        const { lies, g, T } = b.shape, w = 2 * PI * T.hz, k = w * w * EASY * tied / (1 - tied), c = w * TIE_DAMPS * sqrt(tied / (1 - tied)), way = n ? 1 : -1;
        const [x, y] = turnBy([(off[0] * k + fast[0] * c) * way / g, (off[1] * k + fast[1] * c) * way / g], -lies);
        drawn[n].forEach(([i, much]) => pushes[n].push([i, x * much, y * much]));
      });
    }
    function step(dt) {
      if (!(rows.length || tied) || !(dt > 0) || both.every((b) => b.flesh.rests)) return;          // both asleep: they press on each other as before
      const pushes = [[], []]; if (tied) pull(dt, pushes);
      pushesOf(rows, dt, both.map((b) => (2 * PI * b.shape.T.hz) ** 2)).forEach((push, n) => {
        if (!push) return;
        const [across, along] = push;
        both.forEach((b, m) => {
          const facing = m ? 1 : -1, { lies, g } = b.shape;
          const [x, y] = turnBy([(across * ex - along * ey) * facing / g, (across * ey + along * ex) * facing / g], -lies);
          spots[m][n].forEach(([i, much]) => pushes[m].push([i, x * much, y * much]));
        });
      });
      both.forEach((b, m) => shoved(both, b, pushes[m]));
    }
    return {
      step, look, part, both, meets: rows.length > 0, gaps: () => gaps('rim').map((v) => v[0]),
      restart() {
        rows.forEach((r) => { r.was = r.now = null; });
        before = null;
        both.forEach((b) => { if (b.there) shoved(both, b, []); });
      }
    };
  }
  /* Two of different parts that lie beside each other: both on the body or both on the head, near enough to come together, neither with its middle in the other. How far each of them goes counts
     too: a lively one reaches a neighbour that a calm one never comes to. */
  const NEAR = .5;          // that far apart, in halves of the smaller one, and as far as both of them go
  const meetBeside = (p, q) => {
    if (!p.body.there || !q.body.there || p.body.shape.T.on !== q.body.shape.T.on) return false;
    const { way, apart } = meetingOf(p.s, q.s), one = reachAlong(p.s, way), two = reachAlong(q.s, way);
    return apart > max(one, two) && apart - one - two < NEAR * min(one, two) + [p, q].reduce((far, { body }) => far + max(body.most, body.reach), 0);
  };
  /* Every pair of a list of { s, body }, and what else lies beside each other. Two pairs may have one name, so the other half is known by its place as well. */
  function contactsOf(list) {
    const shoved = gathered(), pairs = [], all = [];
    list.filter((q) => q.s.half === 1).forEach((q) => {
      const { group, other: { at: [x, y] } } = q.s;
      const second = list.find(({ s }) => s.half === 2 && s.group === group && s.at[0] === x && s.at[1] === y);
      if (!second) return;
      pairs.push([q, second]);
      all.push(contactOf(q, second, shoved));
    });
    list.forEach((p, n) => list.slice(n + 1).forEach((q) => {
      if (!pairs.some((l) => l.includes(p) && l.includes(q)) && meetBeside(p, q)) all.push(contactOf(p, q, shoved, false));
    }));
    if (!all.length) return [];
    const meets = all.filter((c) => c.meets), bodies = [...new Set(meets.flatMap((c) => c.both))];
    const turns = () => bodies.map((b) => b.now[1][1] + ':' + b.moved).join();
    let parted = '';
    return [{
      step(dt) { all.forEach((c) => c.step(dt)); },
      /* One that gives way to its neighbour may come into the next one: so they are gone through twice when there are more. */
      part() {
        if (!meets.length || turns() === parted) return;
        bodies.forEach((b) => b.aside(null));
        meets.forEach((c) => c.look());
        for (let k = meets.length > 1 ? 2 : 1; k > 0; k--) meets.forEach((c) => c.part());
        parted = turns();
      },
      gaps: () => all.flatMap((c) => c.gaps()),
      restart() {
        parted = '';
        all.forEach((c) => c.restart());
      }
    }];
  }

  /* Which of them a hand or a blow can reach. Where one half lies before the other they are two things: a touch is on one of them, the front one as far as that goes, and beside it on the nearer one. */
  const reachedBy = (list, o) => list.filter(({ s: { at, size, turn, front, half, other } }) => {
    if (!front || !other || !Array.isArray(o.at)) return true;
    const offOf = (q) => { const [u, v] = turnBy([num(o.at[0]) - q.at[0], num(o.at[1]) - q.at[1]], -num(q.turn) * PI / 180); return Math.hypot(u / q.size[0], v / q.size[1]); };
    const mine = offOf({ at, size, turn }), its = offOf(other), first = front === half;
    return first ? mine <= 1 || mine <= its : its > 1 && its > mine;
  });
  /* ---- Springs: what is worn over soft parts ----
     Based on: a sheet with weight, held together by its own pull and carried by rubbing on what is under it, summed implicitly (Baraff and
     Witkin, SIGGRAPH 1998), by successive over-relaxation (Young, 1954). Own code.
     Cloth is a thing of its own. It has its own small grid over all the bodies it lies on. Where it rests on one it is dragged along, and
     slips when that goes too fast for it. Beside them it lies on what does not move. Between two of them it touches nothing: there only its
     own pull carries it, so it spans the gap and does not follow either into it. It has its own weight, so it comes a little later and
     goes a little on, and what carries it feels that: whatever drags the cloth along drags as much at the part, the other way. Loose cloth
     hangs free below the parts, as far as its outline or mask goes. It is never behind what is under it. A seam, a zip or a
     neckline (`lines`) stays one curve.

       const c = clothOf(region, size, [{ s, body }, …]); c.load(cover);
       c.step(dt);      // after the bodies under it have taken theirs
       c.write(map);    // instead of them: where it covers them it is the cloth that is seen, elsewhere they are

     hz: how firmly it is dragged along, as swings in a second. damp: how soon it stops. bridge: how far its own pull carries, and slide:
     how far it slips at most, both as a share of half the width of what is under it. weight: how heavy it is, as a share of what is
     under it. Chosen by eye. */
  const CLOTHS = {
    tight: { hz: 12, damp: .9, bridge: .35, slide: .15, weight: .03 },
    loose: { hz: 5, damp: .6, bridge: .35, slide: .4, weight: .12 },
    bra: { hz: 14, damp: .9, bridge: .5, slide: .08, weight: .03 },
    sport: { hz: 18, damp: 1, bridge: .7, slide: .06, weight: .04 },
    stiff: { hz: 7, damp: 1, bridge: .9, slide: .3, weight: .2 }
  };
  const CLOTH_NUMBERS = { hz: [.5, 40], damp: [.05, 3], bridge: [0, 3], slide: [.001, 2], weight: [0, 1] };
  const LINES_MOST = 12, SWEEPS = 4, HASTE = 1.5, CLOTH_STEP = 1 / 60;
  const LAID = .2, HOLD = .15;          // how much of its own pull, and of a hold, counts where it lies on something
  const WRAPS = 1.08;          // it rests on a part a little beyond its outline, so that does not come out beside it
  const PUSHES = .06;          // how far a part is beside it, as a share of half its width, before it takes it all the way along
  const HANGS = .02;          // what hangs free is held by this much, so it comes to rest where it was drawn
  const STRETCHES = .03, GATHERS = .15;          // how much longer cloth gets along the way it hangs, and how much shorter, as shares
  const FALLS = 45;          // how fast weight makes it go in a second, in heights of the head; without a head, in halves of the width
  const SPANS = 2.4;          // one sheet over two halves that it ties together: how much of the bridge between them goes the way of both, for how much they are tied
  const CLOTH_TIGHTEST = .4;          // the share of its length it keeps when it is pushed together: the rest lies in folds
  /* From a file: { kind: 'cloth', over: names, material, outline or mask, lines: [[[x, y], …], …], and its numbers by name }. */
  function cleanCloth(s, point, images, note) {
    const cover = cleanShapes([plain(s.cover) ? s.cover : s], point, images)[0], set = numbersOf(s, CLOTH_NUMBERS), given = Array.isArray(s.lines) ? s.lines : [];
    const as = own(COVERED, s.material) ? COVERED[s.material] : s.material;
    const pathOf = (l) => (Array.isArray(l) ? l.slice(0, CORNERS).map(point).filter(Boolean) : []);
    if (given.length > LINES_MOST) note(`more than ${LINES_MOST} lines on a cloth: the rest bends with it`);
    return {
      kind: 'cloth', cloth: true, set,
      name: typeof s.name === 'string' ? s.name.slice(0, 40) : '',
      material: own(CLOTHS, as) ? as : 'tight',
      over: (Array.isArray(s.over) ? s.over : [s.over]).filter((v) => typeof v === 'string').map((v) => v.slice(0, 40)),
      cover: cover || null,
      lines: given.slice(0, LINES_MOST).map(pathOf).filter((l) => l.length > 1)
    };
  }
  const liesUnder = ({ over }, s) => !over.length || [s.name, s.group, s.kind].some((v) => over.includes(v));

  /* layered: it is drawn by itself, so all of it is cloth, and what is not covered is drawn by something else. */
  function clothOf(s, size, all, layered = false, headH = 0) {
    const K = Object.assign({}, CLOTHS[s.material], s.set);
    let under = [], w = 0, h = 0, g = 1, half = 1, left = 0, top = 0;
    let moved = false, settled = false, lies0 = '', turn = 0, middle = [0, 0, 0];
    /* now, speed: how far each place has come and how fast, in threes, in dots; wants, wanted: what lies under it, now and before. */
    let now, speed, wants, wanted, bare, start, drags;          // drags: how hard it is dragged along, x and y
    /* coverAt, ends: where it is, though all of it may be drawn, and where its sheet ends. heft: how much of its own weight counts, none
       where it lies on what does not move. air: what slows it where nothing rubs on it. hangs: where it hangs free; above: which place
       holds the one below it. */
    let coverAt, ends, heft, air, hangs, above = 0;
    let rims;          // drawn by itself: which way is out where a part ends beside it, x and y, and how much that counts
    let spans = null;          // how much of each place is bridge, where it ties two halves
    let grip, hold, gap, aside, below, pulls, shows, cover, lines = [], field, visible, high, light, unfold, show;
    const toGrid = (x, y) => [(x - left) / g - .5, (y - top) / g - .5];

    function load(mask) {
      under = all.filter((q) => q.body.there).map(({ body, s: { tied, at } }) => ({ body, shape: body.shape, tied: num(tied), mid: at && tied ? body.shape.toGrid(...at) : null }));
      if (!under.length) return;
      half = under.reduce((a, q) => a + q.shape.half, 0) / under.length;
      const reach = under.map(({ shape: { middle: [x, y], oval, half: r, T } }) => {
        const far = max(...oval) + r * T.along;
        return [x - far, y - far, x + far, y + far];
      });
      const spread = s.material === 'loose' ? spreadOf(mask) : null;
      if (spread) reach.push(spread);
      const side = (n, pick) => pick(...reach.map((r) => r[n])), wide = side(2, max) - side(0, min), tall = side(3, max) - side(1, min);
      g = max(max(wide, tall) / 48, half / 6);
      w = Math.ceil(wide / g) + 4;
      h = Math.ceil(tall / g) + 4;
      left = side(0, min) - 2 * g;
      top = side(1, min) - 2 * g;
      const count = w * h, many = (n = 1) => new Float32Array(count * n);
      [now, speed, wants, wanted, bare, start] = [3, 3, 3, 3, 3, 3].map(many);
      [grip, hold, gap, aside, below, pulls, shows, cover, high, light, heft, air, hangs] = Array.from({ length: 13 }, () => many());
      field = many(2);
      drags = many(2);
      rims = many(3);
      coverAt = many();
      ends = many();
      visible = many(2);
      under.forEach((q) => tieTo(q, count));
      for (let i = 0; i < count; i++) placeOf(i, mask);
      const tied = under.filter((q) => q.mid);
      spans = tied.length > 1 ? Float32Array.from(gap, (v) => v * min(1, tied[0].tied * SPANS)) : null;
      if (spans) spans.forEach((v, i) => { grip[i] = max(grip[i], v); });
      air.set(gap);
      if (spread) hangFree(count);
      if (!layered) evened(cover, w, 1);
      /* How much of its own pull counts from each place to the one beside it and the one below: all of it where it spans a gap. */
      const free = Float32Array.from(gap, (v) => LAID + (1 - LAID) * v);
      for (let i = 0; i < count; i++) {
        if (i % w < w - 1) aside[i] = (free[i] + free[i + 1]) / 2;
        if (i < count - w) below[i] = (free[i] + free[i + w]) / 2;
        /* It ends at its hem. */
        if (spread && layered) {
          aside[i] *= 1 - abs(ends[i] - ends[min(count - 1, i + 1)]);
          below[i] *= 1 - abs(ends[i] - ends[min(count - 1, i + w)]);
        }
        pulls[i] = aside[i] + below[i] + (i % w ? aside[i - 1] : 0) + (i >= w ? below[i - w] : 0);
      }
      lines = s.lines.map(lineOf);
      unfold = unfoldOf(w, h, shows, new Float32Array(count).fill(CLOTH_TIGHTEST));
      show = showerOf({ w, h, g, lies: 0, toGrid }, size);
      restart();
    }
    /* How far it goes on the picture: left, top, right, bottom. */
    function spreadOf(mask) {
      const { outline } = s.cover || {};
      if (!mask && !outline) return null;
      const spots = outline ? outline.slice() : [];
      if (mask) for (let i = 0; i < 64 * 64; i++) {
        const p = [(i % 64 + .5) / 64 * size[0], (floor(i / 64) + .5) / 64 * size[1]];
        if (mask(...p) > .5) spots.push(p);
      }
      if (!spots.length) return null;
      return [min, min, max, max].map((pick, n) => pick(...spots.map((p) => p[n % 2])) + (n < 2 ? -1 : 1) * half * .5);
    }
    /* Below the middle of what carries it only its own pull and its weight are left. In one picture what is around it goes along a little
       way, so nothing tears at the hem. */
    function hangFree(count) {
      const { down, lies } = under[0].shape, [downX, downY] = turnBy(down, lies), inside = coverAt.slice();
      const along = (x, y) => x * downX + y * downY, from = min(...under.map(({ shape: { middle: [x, y] } }) => along(x, y)));
      if (!downX && !downY) return;
      above = abs(downY) >= abs(downX) ? (downY > 0 ? -w : w) : downX > 0 ? -1 : 1;
      /* Two places further than its rim, for what is read right at the hem. */
      if (layered) {
        for (let k = 0; k < 2; k++) {
          const was = inside.slice();
          for (let i = w; i < count - w; i++) inside[i] = max(was[i], was[i - 1], was[i + 1], was[i - w], was[i + w]);
        }
        for (let i = 0; i < count; i++) ends[i] = inside[i] = inside[i] > .3 ? 1 : 0;
      } else for (let k = 0; k < 2; k++) evened(inside, w, 2);
      for (let i = 0; i < count; i++) {
        const low = smooth(clamp((along(left + (i % w + .5) * g, top + (floor(i / w) + .5) * g) - from) / half));
        const rim = min(i % w, w - 1 - i % w, floor(i / w), h - 1 - floor(i / w));
        const free1 = low * smooth(clamp(inside[i] * 1.6)) * (rim ? 1 : 0);
        hold[i] += (HANGS - hold[i]) * free1 * (hold[i] > HANGS ? 1 : 0);
        shows[i] = max(shows[i], free1);
        heft[i] = max(heft[i], free1);
        air[i] = max(air[i], free1);
        hangs[i] = free1 * (1 - grip[i]);
      }
    }
    /* Where on the grid of a body each place lies, and how much it rests on it. */
    function tieTo(q, count) {
      const { shape } = q;
      q.base = new Int32Array(count).fill(-1);
      q.part = new Float32Array(count * 4);
      q.rests = new Float32Array(count);
      q.far = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const [x, y] = shape.toGrid(left + (i % w + .5) * g, top + (floor(i / w) + .5) * g);
        const column = floor(x), row = floor(y), r = x - column, t = y - row;
        const off = shape.offOf([x, y]);
        q.far[i] = (off - 1) * shape.half;
        q.rests[i] = smooth(clamp(1.6 * sqrt(max(0, 1 - (off / WRAPS) ** 2))));
        if (column < 0 || row < 0 || column > shape.w - 2 || row > shape.h - 2) continue;
        q.base[i] = row * shape.w + column;
        q.part.set([(1 - r) * (1 - t), r * (1 - t), (1 - r) * t, r * t], i * 4);
      }
      /* And the other way: where on the cloth each place of the body lies, for what it feels of it. */
      const many = shape.w * shape.h;
      q.feels = new Float32Array(many * 2);
      q.over = new Int32Array(many).fill(-1);
      q.share = new Float32Array(many * 4);
      for (let i = 0; i < many; i++) {
        const [x, y] = toGrid(...shape.toPicture(i % shape.w, floor(i / shape.w)));
        const column = floor(x), row = floor(y), r = x - column, t = y - row;
        if (column < 0 || row < 0 || column > w - 2 || row > h - 2) continue;
        q.over[i] = row * w + column;
        q.share.set([(1 - r) * (1 - t), r * (1 - t), (1 - r) * t, r * t], i * 4);
      }
    }
    /* Each part feels what it takes to drag along the cloth that lies on it. */
    function passBack() {
      if (!K.weight) return;
      under.forEach(({ body, shape, feels, over, share }) => {
        const co = cos(shape.lies) * K.weight / shape.g, si = sin(shape.lies) * K.weight / shape.g;
        for (let i = 0; i < over.length; i++) {
          const j = over[i] * 2, k = i * 4, l = j + w * 2;
          if (j < 0) continue;
          const x = drags[j] * share[k] + drags[j + 2] * share[k + 1] + drags[l] * share[k + 2] + drags[l + 2] * share[k + 3];
          const y = drags[j + 1] * share[k] + drags[j + 3] * share[k + 1] + drags[l + 1] * share[k + 2] + drags[l + 3] * share[k + 3];
          feels[i * 2] = -x * co - y * si;
          feels[i * 2 + 1] = x * si - y * co;
        }
        body.flesh.haul(feels);
      });
    }
    function placeOf(i, mask) {
      const x = left + (i % w + .5) * g, y = top + (floor(i / w) + .5) * g;
      let most = 0, rests = 0, between = 0;
      under.forEach((q, n) => {
        const j = q.base[i];
        if (j >= 0) most = max(most, q.shape.shows[j]);
        rests = max(rests, q.rests[i]);
        /* As far from the one as from the other, and near to both: that is the gap. */
        under.slice(n + 1).forEach((o) => {
          const a = q.far[i] / half, b = o.far[i] / half;
          between = max(between, exp(-(((a - b) / .3) ** 2)) * smooth(clamp(1.6 - max(a, b) * 2.5)));
        });
      });
      gap[i] = between;
      grip[i] = rests * (1 - between);
      hold[i] = HOLD * (1 - max(most, between)) ** 2;
      shows[i] = smooth(clamp(4 * max(most, between)));
      if (layered) rims.set(rimAt(i, between), i * 3);
      const { outline } = s.cover || {};
      coverAt[i] = mask ? mask(x, y) : outline ? clamp(.5 - fromShape(x, y, outline) / g) : 1;
      cover[i] = layered ? 1 : coverAt[i];
      heft[i] = clamp(grip[i] + between);
    }
    /* Where a part ends to the side, seen along the pull: out from there. */
    function rimAt(i, between) {
      const { shape, far } = under.reduce((a, q) => (q.far[i] < a.far[i] ? q : a)), [x, y] = turnBy(shape.down, shape.lies - shape.turned);
      const [a, b] = shape.outward(shape.toGrid(left + (i % w + .5) * g, top + (floor(i / w) + .5) * g)), l = Math.hypot(x, y);
      const across = l ? (a * y - b * x) / l : 0;
      if (!l) return [0, 0, 0];
      const way = Math.sign(across) / l, near = smooth(clamp(far[i] / shape.half * 2 + 1));
      return [y * way, -x * way, near * smooth(clamp(abs(across) * 2 - .4)) * (1 - between)];
    }
    /* A line as places a cell apart, and which cells go with which of them. */
    function lineOf(points) {
      const spots = [toGrid(...points[0])], near = [];
      for (let k = 1; k < points.length; k++) {
        const a = toGrid(...points[k - 1]), b = toGrid(...points[k]), steps = max(1, round(Math.hypot(b[0] - a[0], b[1] - a[1])));
        for (let n = 1; n <= steps; n++) spots.push([a[0] + (b[0] - a[0]) * n / steps, a[1] + (b[1] - a[1]) * n / steps]);
      }
      for (let i = 0; i < w * h; i++) {
        let far = 9, which = 0;
        spots.forEach(([x, y], n) => {
          const d = Math.hypot(x - i % w, y - floor(i / w));
          if (d < far) {
            far = d;
            which = n;
          }
        });
        if (far < 3.5) near.push([i, which, exp(-far * far / 2.9)]);
      }
      const inside = ([x, y]) => x >= 0 && y >= 0 && x < w - 1 && y < h - 1;
      return { spots: spots.map((p) => (inside(p) ? p : null)), near, rounds: min(60, Math.ceil(2 * (.5 * half / g) ** 2)) };
    }
    function restart() {
      moved = settled = false;
      lies0 = '';
      middle = [0, 0, 0];
      if (!under.length) return;
      [now, speed, wants, wanted, bare, field, visible, high, light, drags].forEach((l) => l.fill(0));
      passBack();
    }

    /* How far what lies under each place has come. */
    function feel() {
      wanted.set(wants);
      wants.fill(0);
      bare.fill(0);
      const rested = high.fill(0);
      under.forEach(({ body, shape, base, part, rests }) => {
        if (!body.moved) return;
        const { field: goes, relief, g: cell, w: wide, lies } = body.grid, co = cos(lies) * cell, si = sin(lies) * cell;
        for (let i = 0; i < base.length; i++) {
          const j = base[i], k = i * 4;
          if (j < 0) continue;
          const a = part[k], b = part[k + 1], c = part[k + 2], d = part[k + 3], l = j + wide;
          const u = goes[j * 2] * a + goes[j * 2 + 2] * b + goes[l * 2] * c + goes[l * 2 + 2] * d;
          const v = goes[j * 2 + 1] * a + goes[j * 2 + 3] * b + goes[l * 2 + 1] * c + goes[l * 2 + 3] * d;
          const x = u * co - v * si, y = u * si + v * co, z = (relief[j] * a + relief[j + 1] * b + relief[l] * c + relief[l + 1] * d) * cell;
          bare[i * 3] += x;
          bare[i * 3 + 1] += y;
          bare[i * 3 + 2] += z;
          const much = rests[i];
          wants[i * 3] += x * much;
          wants[i * 3 + 1] += y * much;
          wants[i * 3 + 2] += z * much;
        }
      });
      under.forEach(({ rests }) => { for (let i = 0; i < rests.length; i++) rested[i] += rests[i]; });
      for (let i = 0; i < rested.length; i++) if (rested[i]) for (let n = i * 3; n < i * 3 + 3; n++) wants[n] /= rested[i];
      if (spans) {
        const both = under.filter((q) => q.mid), way = [0, 0];
        both.forEach(({ body, mid: [x, y] }) => {
          const { field: goes, g: cell, w: wide, lies } = body.grid, j = (round(y) * wide + round(x)) * 2, [u, v] = turnBy([goes[j] * cell, goes[j + 1] * cell], lies);
          way[0] += u / both.length;
          way[1] += v / both.length;
        });
        for (let i = 0; i < spans.length; i++) {
          const v = spans[i];
          if (v < .01) continue;
          wants[i * 3] += (way[0] - wants[i * 3]) * v;
          wants[i * 3 + 1] += (way[1] - wants[i * 3 + 1]) * v;
        }
      }
    }
    /* One step of the sheet: from the speed it had to the one that fits what drags at it, what it lies on and its own pull, all as they
       will be at the end of the step. from, to: which share of the way of what is under it. */
    function small(dt, share, before, push) {
      const w0 = 2 * PI * K.hz, stiff = w0 * w0, rub = 2 * K.damp * w0, slide = K.slide * half;
      const own1 = stiff * (K.bridge * half / g) ** 2;
      const tug = own1 * dt * (dt + 2 * K.damp / w0), far = dt * stiff, count = w * h;
      start.set(speed);
      /* What does not depend on the speed that is looked for. */
      for (let i = 0; i < count; i++) {
        const k = i * 3, x = i % w, a = x ? k - 3 : k, b = x < w - 1 ? k + 3 : k, c = i >= w ? k - w * 3 : k;
        const d = i < count - w ? k + w * 3 : k;
        const toA = x ? aside[i - 1] : 0, toC = i >= w ? below[i - w] : 0;
        for (let n = 0; n < 3; n++) {
          const j = k + n, goal = wanted[j] + (wants[j] - wanted[j]) * share, goes = (wants[j] - wanted[j]) * (share - before) / dt;
          start[j] += far * (grip[i] * (goal - now[j]) - hold[i] * now[j]) + dt * rub * grip[i] * goes
            + dt * own1 * (now[a + n] * toA + now[b + n] * aside[i] + now[c + n] * toC + now[d + n] * below[i] - pulls[i] * now[j])
            + push[n] * heft[i];
        }
      }
      for (let turn1 = 0; turn1 < SWEEPS * 2; turn1++) {
        const back = turn1 % 2;
        for (let m = 0; m < count; m++) {
          const i = back ? count - 1 - m : m, k = i * 3, x = i % w;
          const a = x ? k - 3 : k, b = x < w - 1 ? k + 3 : k, c = i >= w ? k - w * 3 : k, d = i < count - w ? k + w * 3 : k;
          const less = 1 / (1 + (grip[i] + hold[i]) * dt * (rub + far) + pulls[i] * tug + .3 * w0 * dt * air[i]);
          const toA = tug * (x ? aside[i - 1] : 0), toB = tug * aside[i], toC = tug * (i >= w ? below[i - w] : 0), toD = tug * below[i];
          for (let n = 0; n < 3; n++) {
            const to = (start[k + n] + toA * speed[a + n] + toB * speed[b + n] + toC * speed[c + n] + toD * speed[d + n]) * less;
            speed[k + n] += HASTE * (to - speed[k + n]);
          }
        }
      }
      for (let i = 0; i < count; i++) {
        const k = i * 3;
        for (let n = 0; n < 3; n++) now[k + n] += speed[k + n] * dt;
        if (!grip[i]) continue;
        const goesX = (wants[k] - wanted[k]) * (share - before) / dt, goesY = (wants[k + 1] - wanted[k + 1]) * (share - before) / dt;
        /* It slips so far and no further: then it is taken along. */
        const x = wanted[k] + (wants[k] - wanted[k]) * share - now[k];
        const y = wanted[k + 1] + (wants[k + 1] - wanted[k + 1]) * share - now[k + 1];
        const off = sqrt(x * x + y * y), part = grip[i] * (share - before);
        drags[i * 2] += part * (stiff * x + rub * (goesX - speed[k]));
        drags[i * 2 + 1] += part * (stiff * y + rub * (goesY - speed[k + 1]));
        if (off > slide) {
          const much = grip[i] * (1 - slide / off);
          now[k] += x * much;
          now[k + 1] += y * much;
          /* What it goes further away with is lost to that. */
          const away = min(0, (speed[k] - goesX) * x / off + (speed[k + 1] - goesY) * y / off) * grip[i];
          speed[k] -= away * x / off;
          speed[k + 1] -= away * y / off;
          drags[i * 2] -= away * x / off / dt * (share - before);
          drags[i * 2 + 1] -= away * y / off / dt * (share - before);
        }
        /* It is never behind what it lies on. Between two bodies there is air under it. */
        const least = wanted[k + 2] + (wants[k + 2] - wanted[k + 2]) * share - gap[i] * half * .5;
        if (now[k + 2] < least) {
          now[k + 2] = least;
          speed[k + 2] = max(0, speed[k + 2]);
        }
      }
      if (above) keepLength();
    }
    /* Cloth that hangs gets hardly any longer: each place is taken along by the one that holds it, from the top down. */
    function keepLength() {
      const longest = g * STRETCHES, shortest = -g * GATHERS, n = abs(above) === w ? 1 : 0, way = above < 0 ? 1 : -1;
      for (let m = 0; m < now.length / 3; m++) {
        const i = way > 0 ? m : now.length / 3 - 1 - m;
        if (hangs[i] < .02) continue;
        const k = i * 3 + n, o = (i + above) * 3 + n, longer = (now[k] - now[o]) * way;
        const off = (longer > longest ? longest - longer : longer < shortest ? shortest - longer : 0) * way * hangs[i];
        if (!off) continue;
        now[k] += off;
        speed[k] += (speed[o] - speed[k]) * hangs[i];
      }
    }
    function step(dt) {
      if (!under.length || !(dt > 0)) return;
      if (dt > .4) restart();
      const stirs = under.some((q) => q.body.moved);
      if (!stirs && !moved) return;
      /* What it lies on is at rest, and so is it. */
      const lain = under.map((q) => q.body.now[1][1] + ':' + q.body.moved).join(), same = lain === lies0;
      if (same && settled) return;
      lies0 = lain;
      feel();
      const steps = Math.ceil(min(dt, .4) / CLOTH_STEP - 1e-6), { jolt, leans } = under[0].body;
      const falls = FALLS * (headH || half) * min(dt, .4) / steps;
      const push = [leans[0] * falls - jolt[0] / steps, leans[1] * falls - jolt[1] / steps, 0];
      drags.fill(0);
      for (let k = 0; k < steps; k++) small(min(dt, .4) / steps, (k + 1) / steps, k / steps, push);
      passBack();
      let far = 0;
      for (let i = 0; i < now.length; i++) far = max(far, abs(now[i]), abs(speed[i]) * .05);
      turn++;
      if (!stirs && far < .002 * half) {
        restart();
        return;
      }
      let quick = 0;
      for (let i = 0; i < speed.length; i++) quick = max(quick, abs(speed[i]));
      settled = same && quick < .002 * half;
      if (settled) speed.fill(0);
      /* It and the part under it may each hold the other back by a hair: with nothing else pulling at them it lets go. */
      if (settled && far < .01 * half && !leans[0] && !leans[1]) {
        restart();
        return;
      }
      moved = true;
      ready();
    }
    /* What is seen: the cloth, and beside it what it does not cover. */
    function ready() {
      let all1 = 0;
      middle = [0, 0, 0];
      for (let i = 0; i < w * h; i++) {
        const k = i * 3, c = cover[i], show = shows[i];
        let x = now[k] * show * c + bare[k] * (1 - c), y = now[k + 1] * show * c + bare[k + 1] * (1 - c);
        /* What is under it does not come out beside it: there it pushes the cloth along, and takes it with it while it does. */
        if (rims[k + 2]) {
          const beside = (bare[k] - x) * rims[k] + (bare[k + 1] - y) * rims[k + 1];
          if (beside > 0) {
            const much = rims[k + 2] * smooth(clamp(beside / half / PUSHES));
            x += (bare[k] - x) * much;
            y += (bare[k + 1] - y) * much;
          }
        }
        const z = now[k + 2] * show * c + bare[k + 2] * (1 - c);
        field[i * 2] = x / g;
        field[i * 2 + 1] = y / g;
        high[i] = z / g;
        all1 += grip[i];
        middle[0] += x * grip[i];
        middle[1] += y * grip[i];
        middle[2] += z * grip[i];
      }
      middle = middle.map((v) => v / max(1, all1));
      lines.forEach(keepLine);
      const R = half / g;
      for (let i = w; i < w * h - w; i++) light[i] = shows[i] ? .12 * high[i] / R + .4 * (high[i + w] - high[i - w]) / 2 : 0;
      unfold(field, visible);
    }
    /* A line of the cloth goes as one curve: how far its places go is made even along it, its two ends stay, and what lies beside it comes
       along. */
    function keepLine({ spots, near, rounds }) {
      const read = (p, n) => {
        if (!p) return 0;
        const column = floor(p[0]), row = floor(p[1]), r = p[0] - column, t = p[1] - row, j = (row * w + column) * 2 + n;
        return (field[j] * (1 - r) + field[j + 2] * r) * (1 - t) + (field[j + w * 2] * (1 - r) + field[j + w * 2 + 2] * r) * t;
      };
      const change = [0, 1].map((n) => {
        const was = spots.map((p) => read(p, n));
        let list = was;
        for (let k = 0; k < rounds; k++) list = list.map((v, i) => (i && i < list.length - 1 ? (list[i - 1] + 2 * v + list[i + 1]) / 4 : v));
        return list.map((v, i) => v - was[i]);
      });
      near.forEach(([i, which, much]) => {
        field[i * 2] += change[0][which] * much * shows[i];
        field[i * 2 + 1] += change[1][which] * much * shows[i];
      });
    }
    return {
      load, restart, step,
      write(map) { if (moved) show(map, visible, light, 1); },
      get there() { return under.length > 0; },
      get moved() { return moved; },
      get now() { return [[middle[0], middle[1]], [middle[2], turn]]; },
      get most() { return half; },
      get grid() { return { w, h, g, lies: 0, depth: 1, field: visible, relief: high, light, shows, spot: toGrid }; }
    };
  }

  /* ---- Springs: soft regions of a picture ----
     Based on: inverse image warping by local translations (A. Gustafsson, Interactive Image Warping, 1993); two handles for each region,
     blended by the weights of weights.js; swaying and jiggling as in Willett and others, Secondary Motion for Performed 2D Animation,
     UIST 2017. A region is held on one side and free on the other. Its springs say where the held half and the free half are now; this
     file turns that into one small map of shifts for the whole picture, which the program in paint.js reads once for each dot. So any
     number of regions costs the same to draw.
       near the edge      nothing moves, and nothing outside it: but cloth takes its surroundings along by a share (material)
       at the picture's rim   nothing moves either: what is beyond it was never drawn
       held side → free   the first spring moves all of it, the second adds to the free side: the top leads and the bottom follows
       longer → narrower  what gets longer gets narrower by as much, so it keeps its volume
     { kind …, at: [x, y] its middle, size: [rx, ry], turn, hold: [x, y] where it is held (its upper edge, when it does not say), beat: 1
     for the second of a
     pair, mask: a picture that is white where something may move }.
     The kinds of SOFT_BODIES (presets.js) are not two handles but a soft body on a grid of its own (bodies.js). They write into the same
     map, and into a second one beside it (deep) how much lighter or darker each place is, now that it has come forward or leans another
     way. */
  const SOFTS = 16, MAP = 128, SHEET = 512, RIDES = 6, MARKED = 8;
  const FAR = 1e9;
  /* The rows and columns of a sheet, each number the least of all others plus how far they are, squared (lower envelopes of parabolas). */
  function spreadLine(list, first, step, count) {
    const was = Float64Array.from({ length: count }, (_, q) => list[first + q * step]);
    const lowest = new Int32Array(count), from = new Float64Array(count + 1);
    let top = 0;
    from[0] = -FAR;
    from[1] = FAR;
    for (let q = 1; q < count; q++) {
      let meet;
      do {
        const r = lowest[top];
        meet = (was[q] - was[r] + q * q - r * r) / (q - r) / 2;
      } while (meet <= from[top] && --top > -1);
      top++;
      lowest[top] = q;
      from[top] = top ? meet : -FAR;
      from[top + 1] = FAR;
    }
    for (let q = 0, m = 0; q < count; q++) {
      while (from[m + 1] < q) m++;
      list[first + q * step] = (q - lowest[m]) ** 2 + was[lowest[m]];
    }
  }
  /* What does not bend with the soft parts: for every place of a sheet how far it is from the edge of each of three layers, in dots,
     below 0 inside (exact
     distances: Felzenszwalb and Huttenlocher, Distance Transforms of Sampled Functions, 2012), and which stiff piece is there.
     lists: what lies before them, what behind, and the stiff pieces; each { outline } or { mask }. So a soft part slides behind an arm,
     over a waistband, and under a hand, and none of them is drawn out. */
  function* layersOf(lists, size, pictures) {
    const k = SHEET / max(size[0], size[1]), w = max(1, round(size[0] * k)), h = max(1, round(size[1] * k)), count = w * h;
    const data = new Float32Array(count * 4), cellX = size[0] / w, cellY = size[1] / h;
    const each = (make) => Float32Array.from({ length: count }, (_, i) => make(i % w, floor(i / w), i));
    /* How much of each place a shape covers, 0 to 1. */
    const coverOf = (o) => {
      const picture = o.mask && pictures[o.mask];
      if (picture && picture.data) {
        const { data: numbers, width, height } = picture;
        return each((x, y) => numbers[floor(y / h * height) * width + floor(x / w * width)]);
      }
      if (picture) {
        const g = canvasOf(w, h).getContext('2d', { willReadFrequently: true });
        g.drawImage(picture, 0, 0, w, h);
        const dots = g.getImageData(0, 0, w, h).data;
        return each((x, y, i) => dots[i * 4] / 255 * dots[i * 4 + 3] / 255);
      }
      const xs = o.outline.map((q) => q[0]), ys = o.outline.map((q) => q[1]);
      const left = min(...xs) - cellX, right = max(...xs) + cellX, top = min(...ys) - cellY, bottom = max(...ys) + cellY;
      return each((column, row) => {
        const x = (column + .5) * cellX, y = (row + .5) * cellY;
        return x < left || x > right || y < top || y > bottom ? 0 : clamp(.5 - fromShape(x, y, o.outline) / cellX);
      });
    };
    const spread = function* (list) {
      for (let x = 0; x < w; x++) {
        spreadLine(list, x, w, h);
        if (x % 32 === 31) yield;
      }
      for (let y = 0; y < h; y++) {
        spreadLine(list, y * w, 1, w);
        if (y % 32 === 31) yield;
      }
      return list;
    };
    /* The number of a stiff piece, with two dots around it, where no other is yet. */
    const mark = (i, number) => {
      const x = i % w;
      for (let b = -2; b <= 2; b++) {
        for (let a = -2; a <= 2; a++) {
          const j = i + b * w + a;
          if (x + a >= 0 && x + a < w && j >= 0 && j < count && (!data[j * 4 + 3] || (!a && !b))) data[j * 4 + 3] = number;
        }
      }
    };
    for (const [layer, list] of lists.entries()) {
      if (!list.length) {
        for (let i = 0; i < count; i++) data[i * 4 + layer] = 64;
        continue;
      }
      const all = new Float32Array(count);
      for (const [m, o] of list.entries()) {
        yield;
        coverOf(o).forEach((v, i) => {
          if (!(v > all[i])) return;
          all[i] = v;
          if (layer === 2) mark(i, m + 1);
        });
      }
      yield;
      const out = yield* spread(Float64Array.from(all, (a) => (a >= 1 ? 0 : a <= 0 ? FAR : max(0, .5 - a) ** 2)));
      yield;
      const inside = yield* spread(Float64Array.from(all, (a) => (a <= 0 ? 0 : a >= 1 ? FAR : max(0, a - .5) ** 2)));
      for (let i = 0; i < count; i++) data[i * 4 + layer] = clamp((sqrt(out[i]) - sqrt(inside[i])) * cellX, -64, 64);
    }
    return { width: w, height: h, data };
  }

  const middleOf = (points) => [0, 1].map((n) => points.reduce((a, p) => a + p[n], 0) / points.length);
  const middleOfMask = ({ width, height, data }, size) => {
    let all = 0, x = 0, y = 0;
    data.forEach((v, i) => {
      all += v;
      x += v * (i % width + .5);
      y += v * (floor(i / width) + .5);
    });
    return all ? [x / all / width * size[0], y / all / height * size[1]] : [0, 0];
  };

  /* leans, tips: how far a trunk leans, in radians, for a shift of its top, and of the whole figure, by the height of the head. follows:
     how far it turns for a shift of the shoulders by the width of the head, and turns: of the whole figure by its height. shakes: for
     how far a laugh shakes it, by the same. soon: seconds until an even way counts as none. most: the furthest shift that
     counts. hangs: how much of what goes back goes down. By eye. */
  const TRUNK = { leans: 1.6, tips: 1.8, follows: 12, turns: 3.2, shakes: 1, soon: .17, most: .3, hangs: .6 };
  const turnedTo = ([x, y]) => {
    const l = Math.hypot(num(x), num(y));
    return l ? [num(x) / l, num(y) / l] : [0, 1];
  };
  /* The two of a pair hang beside each other on that trunk, so each feels it at its own place: the one goes up while the other goes down,
     and the one towards us while the other goes away. What is pressed back is pressed down as well, for it hangs from above. */
  function besides({ at, other }, [downX, downY], place, leans, turns) {
    const x = (at[0] - other.at[0]) / 2, y = (at[1] - other.at[1]) / 2;
    const c = cos(leans) - 1, sn = sin(leans), z = -sin(turns) * (x * downY - y * downX);
    return [
      place[0] + x * c - y * sn - downX * z * TRUNK.hangs, place[1] + x * sn + y * c - downY * z * TRUNK.hangs, place[2], z
    ];
  }
  /* apart: the names of those that are drawn by themselves, each on a picture of its own. Each has a map of its own then (mapFor), and the
     picture below them stands still there. */
  function softsOf(list, f, size, apart = new Set(), note = () => {}) {
    const cell = [size[0] / MAP, size[1] / MAP], drawnPull = f.gravity || [0, 1];
    const newMap = () => ({ width: MAP, height: MAP, two: true, data: new Float32Array(MAP * MAP * 2), deep: null, turn: 0, far: 0 });
    const newDeep = () => ({ width: MAP, height: MAP, data: new Float32Array(MAP * MAP) }), own1 = new Map(), map = newMap();
    const isApart = (s) => !!s.name && apart.has(s.name);
    let ready = false, moved = false, layers = null, shown = '';
    const trunk = { slow: null, leans: 0, turns: 0 }, trunkDown = turnedTo(drawnPull);
    const items = list.map((s) => {
      if (s.cloth) return { s, get now() { return this.cloth.now; }, get most() { return this.cloth.most; } };
      if (s.body) {
        if (isApart(s)) s.layered = true;
        const body = bodyOf(s, size, drawnPull, f.head.h);
        return { s, body, get now() { return body.now; }, get most() { return body.most; } };
      }
      const hold = s.hold || [s.at[0], s.at[1] - s.size[1] * .9];
      const T = tuned(s, 2 * Math.hypot(s.at[0] - hold[0], s.at[1] - hold[1]), s.beat);
      return { s, T, hold, chain: chainOf(T), now: [[0, 0], [0, 0]], most: T.most, cells: null };
    });
    const bodies = items.filter((q) => q.body), hands = items.filter((q) => q.chain), cloths = items.filter((q) => q.s.cloth);
    /* What lies under a cloth is drawn by the cloth. */
    cloths.forEach((q) => {
      q.under = bodies.filter((b) => !b.worn && liesUnder(q.s, b.s));
      q.under.forEach((b) => { b.worn = q; });
      q.cloth = clothOf(q.s, size, q.under, isApart(q.s), f.head.h);
    });
    bodies.concat(cloths).filter((q) => isApart(q.s)).forEach((q) => own1.set(q.s.name, Object.assign(newMap(), { deep: newDeep() })));
    let contacts = [];
    const pressing = new Set();          // hands that lie on a part now
    if (bodies.length) map.deep = newDeep();
    const front = f.front || [], back = f.back || [];
    const pinned = front.length || back.length || bodies.some((q) => q.s.rides.concat(q.s.ofBoth).length);
    const lists = [front, back, bodies.flatMap((q) => q.s.rides.concat(q.s.ofBoth)).slice(0, RIDES)];

    /* The dots of a picture at the size of the map. */
    const dotsOf = (picture) => {
      const g = canvasOf(MAP, MAP).getContext('2d', { willReadFrequently: true });
      g.drawImage(picture, 0, 0, MAP, MAP);
      return g.getImageData(0, 0, MAP, MAP).data;
    };
    const whiteAt = (dots, i) => dots[i * 4] / 255 * dots[i * 4 + 3] / 255;
    /* A mask as one number for each place. What is sheet already (numbers) is taken as it is. */
    const sheetOf = (picture) => {
      if (picture.data) return picture;
      const dots = dotsOf(picture);
      return { width: MAP, height: MAP, data: Float32Array.from({ length: MAP * MAP }, (_, i) => whiteAt(dots, i)) };
    };
    /* Where a body is in the world: carried by the figure as it is drawn, then by the part the picture hangs on, then by the host. What
       the stage does by itself is in heights of the head, which on a whole figure is small: a body feels it in its own size, so the
       same bob moves a belly by the same share of itself on a bust and on a whole figure. What the host carries counts as it is. */
    /* How the trunk leans and turns, as angles: what is drawn of it only shifts, but whoever does this has shoulders, and one of them comes
       forward while the other one goes back. It leans with `body.lean`, turns with the shoulders, and does both a little when the whole
       figure goes to one side; not by going on evenly, however far. */
    function trunkNow(dt, pose, body, push, world) {
      const { w, h } = f.head, [x, , , twist] = world.figure || [0, 0, 0, 0], to = num(x) + push[0];
      trunk.slow = trunk.slow === null || dt > .4 ? to : trunk.slow + (to - trunk.slow) * (1 - exp(-max(0, dt) / TRUNK.soon));
      if (abs(to - trunk.slow) < 1e-4 * h) trunk.slow = to;          // or it would never be quite still
      const aside = Math.tanh((to - trunk.slow) / h / TRUNK.most) * TRUNK.most;
      trunk.leans = body[0] / h * TRUNK.leans + aside * TRUNK.tips;
      trunk.turns = num(twist) + body[3] / w * TRUNK.follows + aside * TRUNK.turns + pose[3] / h * TRUNK.shakes;
    }
    function carry(q, pose, body, push, world) {
      const { s } = q, on = s.on || SOFT_BODIES[s.kind].on, at = q.body.held, anchor = world.anchors && world.anchors[on];
      const way = anchor
        ? [0, 1, 2].map((k) => num(anchor[k]))
        : carried(on === 'head' ? on : 'body', at, f, size, pose, body, s.inputs, push);
      const own1 = s.inputs, still1 = anchor || on === 'head' || !world.life, more = anchor ? 1 : shownMore(q.body.half, world.dots), felt = still1 ? [0, 0, 0] : feltOf(world.life, own1).map((v, i) => v * (i < 2 ? q.body.half * more : 1));
      const k = anchor ? 1 : q.body.half / (f.head.h * .42) * more, M = world.placed || [1, 0, 0, 1, 0, 0];
      const [ox, oy] = world.offset || [0, 0];
      const figure = world.figure || [0, 0, 0], a = num(figure[2]), x = at[0] + way[0] * k + felt[0] + ox, y = at[1] + way[1] * k + felt[1] + oy;
      const placedX = M[0] * x + M[2] * y + M[4], placedY = M[1] * x + M[3] * y + M[5];
      const [cx, cy] = world.about || [size[0] / 2 + ox, size[1] / 2 + oy], dx = placedX - cx, dy = placedY - cy;
      const place = [
        cx + dx * cos(a) - dy * sin(a) + num(figure[0]) - at[0] - ox,
        cy + dx * sin(a) + dy * cos(a) + num(figure[1]) - at[1] - oy,
        way[2] + Math.atan2(M[1], M[0]) + a
      ];
      if (!s.other) return [place, anchor ? [0, 0, 0] : way];
      const [leans, turns] = anchor ? [way[2], num(anchor[3])] : on === 'head' ? [0, 0] : [trunk.leans, trunk.turns + felt[2]];
      const to = besides(s, trunkDown, place, leans * num(own1.lean, 1), turns * num(own1.twist, 1));
      if (!anchor) to[2] += leans * num(own1.lean, 1);
      return [to, anchor ? [0, 0, 0] : way];
    }
    /* Where one half lies before the other each has its own time: what the figure does comes to the one behind a little later, so they never go up and down as one. */
    const LATER = .09;
    function laterFor(q, dt, now) {
      if (!q.s.front || q.s.front === q.s.half) return now;
      const list = q.came || (q.came = []); list.push({ t: 0, now }); list.forEach((o, n) => { if (n < list.length - 1) o.t += dt; });
      while (list.length > 2 && list[1].t >= LATER) list.shift();
      const [a, b] = list; if (!b) return now; const k = clamp((a.t - LATER) / (a.t - b.t || 1)), part = a.t < LATER ? 0 : k, mix = (l, m) => l.map((v, n) => num(v) + (num(m[n]) - num(v)) * part);
      return [mix(a.now[0], b.now[0]), mix(a.now[1], b.now[1])];
    }
    /* For every cell a region with two handles reaches: how much of the first spring, of the second, and of the change in width it
       takes. */
    function reachOf(q, pictures) {
      const { s, T, hold } = q, c = cos(s.turn * PI / 180), sn = sin(s.turn * PI / 180);
      const hx = s.at[0] - hold[0], hy = s.at[1] - hold[1], long2 = hx * hx + hy * hy || 1;
      const wide = 1 + .7 * T.along * 2, R = max(s.size[0], s.size[1]) * wide;
      const dots = s.mask && pictures[s.mask] ? dotsOf(pictures[s.mask]) : null, core = SPRINGS[s.kind].core || .3;
      const x0 = max(0, floor((s.at[0] - R) / cell[0])), x1 = min(MAP - 1, floor((s.at[0] + R) / cell[0])), nx = x1 - x0 + 1;
      const y0 = max(0, floor((s.at[1] - R) / cell[1])), y1 = min(MAP - 1, floor((s.at[1] + R) / cell[1])), ny = y1 - y0 + 1;
      const placeOf = (x, y) => {
        const px = (x + .5) * cell[0], py = (y + .5) * cell[1], dx = px - s.at[0], dy = py - s.at[1], i = y * MAP + x;
        const r = Math.hypot((dx * c + dy * sn) / s.size[0], (dy * c - dx * sn) / s.size[1]);
        return { px, py, dx, dy, i, r, may: dots ? whiteAt(dots, i) : 1 };
      };
      /* The core of the region, solved once: held outside its edge and wherever the mask says so. */
      const free = [], grip = [], start = [];
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const { r, may } = placeOf(x, y), there = r < 1 && may > .5;
          free.push(there ? 1 : 0);
          grip.push(r < core && may > .9 ? 1 : 0);
          start.push(there ? smooth(1 - r) : 0);
        }
      }
      const solved = weightsOf(nx, ny, free, grip, start), cells = [], shares = new Map(), long = sqrt(long2);
      for (let y = y0; y <= y1; y++) {
        for (let x = x0; x <= x1; x++) {
          const { px, py, dx, dy, i, r, may } = placeOf(x, y);
          const rim = smooth(clamp(min(px, py, size[0] - px, size[1] - py) / (2.5 * T.most)));
          const cloth = T.along * .5 * (r < wide ? smooth(1 - r / wide) : 0) * may;
          const k = ((solved[(y - y0) * nx + x - x0] || 0) * (1 - T.along * .5) + cloth) * rim;
          if (k < .002) continue;
          const u = clamp(((px - hold[0]) * hx + (py - hold[1]) * hy) / long2, 0, 2), out = (dx * hy - dy * hx) / long2;
          const one = k * smooth(clamp(u * 1.25)), two = k * smooth(clamp((u - .15) / 1.35));
          shares.set(i, one + two * .5);
          cells.push([i, one, two, -out * k * smooth(clamp(u)) * hy / long, out * k * smooth(clamp(u)) * hx / long]);
        }
      }
      let steep = 1e-6;
      shares.forEach((v, i) => {
        const right = i % MAP < MAP - 1 ? abs(v - (shares.get(i + 1) || 0)) / cell[0] : 0;
        const below = i < MAP * (MAP - 1) ? abs(v - (shares.get(i + MAP) || 0)) / cell[1] : 0;
        steep = max(steep, right, below);
      });
      q.most = min(q.T.most, .6 / steep);          // where that falls quickly the picture would fold over itself: such a region moves less
      q.long = long;
      return cells;
    }

    /* What lies on a pair goes with the half that is nearer to its middle. */
    function shareOut(q, pictures) {
      if (q.s.half !== 1 || !q.s.ofBoth.length) return;
      const [x, y] = q.s.other.at;
      const second = bodies.find(({ s }) => s.half === 2 && s.group === q.s.group && s.at[0] === x && s.at[1] === y);
      q.s.ofBoth.forEach((o) => {
        const at = o.outline ? middleOf(o.outline) : middleOfMask(sheetOf(pictures[o.mask]), size);
        const far = [q, second].map(({ s }) => Math.hypot(at[0] - s.at[0], at[1] - s.at[1]));
        (far[1] < far[0] ? second : q).s.rides.push(o);
      });
      q.s.ofBoth = [];
    }
    /* Once the pictures are there. */
    const load = (pictures) => ready || atOnce(loading(pictures));
    /* In pieces (pieces.js). Who needs it before they are all done does it at once, and the rest of the pieces have nothing to do. */
    function* loading(pictures) {
      const there = (o) => !o.mask || pictures[o.mask];
      const has = ({ s }) => there(s) && there(s.cover || {}) && (s.rides || []).every(there);
      if (ready || !items.every(has) || !lists.flat().every(there)) return ready;
      hands.forEach((q) => { q.cells = reachOf(q, pictures); });
      bodies.forEach((q) => shareOut(q, pictures));
      lists[2] = bodies.flatMap((q) => q.s.rides).slice(0, RIDES);          // in the order of their numbers
      for (const q of bodies) {
        const masks = Object.fromEntries(q.s.rides.filter((o) => o.mask).map((o) => [o.mask, sheetOf(pictures[o.mask])]));
        yield;
        if (ready) return true;
        const work = q.body.loading(q.s.mask ? sheetOf(pictures[q.s.mask]) : null, masks);
        while (!work.next().done) {
          yield;
          if (ready) return true;
        }
      }
      yield;
      if (ready) return true;
      contacts = contactsOf(bodies);
      yield;
      if (ready) return true;
      cloths.forEach((q) => {
        const { mask } = q.s.cover || {}, m = mask && pictures[mask] ? sheetOf(pictures[mask]) : null;
        const at = (v, long, many) => clamp(floor(v / long * many), 0, many - 1);
        q.cloth.load(m && ((x, y) => m.data[at(y, size[1], m.height) * m.width + at(x, size[0], m.width)]));
      });
      const sheet = pinned ? yield* layersOf(lists, size, pictures) : null;
      if (ready) return true;
      layers = sheet || layers;
      ready = true;
      bodies.map((q) => easedNote(q.s, q.body)).filter(Boolean).forEach(note);
      return ready;
    }
    const stopHand = (q) => {
      q.chain.reset();
      q.now = [[0, 0], [0, 0]];
    };
    /* world, all of it optional: gravity [x, y], which way weight pulls on the picture's surroundings now; figure [x, y, angle], how
       the host has moved and turned the whole picture (about `about`), and, fourth, how far the figure has turned about itself, its
       front towards the right; anchors { name: [x, y, angle, turned] }, the same for a part that the
       host carries; placed, offset: the puppet's; life: what the body does that is not drawn (life.js), dots: how large it is
       seen. */
    function step(dt, pose, body, breath, calm, push = [0, 0], world = {}) {
      if (calm) trunk.slow = null;
      else trunkNow(dt, pose, body, push, world);
      if (calm) contacts.forEach((c) => c.restart());
      else contacts.forEach((c) => c.step(dt));
      bodies.forEach((q) => {
        if (calm) {
          q.body.restart();
          q.came = null;
          return;
        }
        const [to, seen] = laterFor(q, dt, carry(q, pose, body, push, world)), passed = passOn(q, dt);
        to[0] += passed[0];
        to[1] += passed[1];
        const lifted = world.life ? 1 - world.life.breath * num(q.s.inputs.breath, 1) : 1;
        q.body.step(dt, to, (world.gravity || drawnPull).map((v) => v * lifted), seen);
      });
      if (!calm) contacts.forEach((c) => c.part());
      cloths.forEach(({ cloth }) => (calm ? cloth.restart() : cloth.step(dt)));
      hands.forEach((q) => {
        if (calm) {
          stopHand(q);
          return;
        }
        const { s, T, hold } = q;
        const [x, y, a] = carried(T.on, hold, f, size, pose, body, s.inputs, push);
        const dx = s.at[0] - hold[0], dy = s.at[1] - hold[1];
        const hangs = [a * dy * T.hang, -a * dx * T.hang - breath * T.breath * num(s.inputs.breath, 1)];
        const [one, two] = q.chain.step(dt, [x * T.gain[0], y * T.gain[1]], hangs);
        q.now = [one.map((n) => nearing(n, q.most * .7)), two.map((n) => nearing(n, q.most * .5))];
      });
      return items.map((q) => q.now);
    }
    /* The two springs of a region, written into the map: what gets longer gets narrower by as much. */
    function drawHand(q, d) {
      const [[ax, ay], [bx, by]] = q.now;
      if (abs(ax) + abs(ay) + abs(bx) + abs(by) < .01) return;
      moved = true;
      const hx = q.s.at[0] - q.hold[0], hy = q.s.at[1] - q.hold[1];
      const longer = clamp(((ax * .4 + bx) * hx + (ay * .4 + by) * hy) / (q.long * q.long), -.3, .3) * q.long;
      const thin = longer / (1 + max(0, longer / q.long));
      q.cells.forEach(([i, one, two, sx, sy]) => {
        d[i * 2] += ax * one + bx * two + thin * sx;
        d[i * 2 + 1] += ay * one + by * two + thin * sy;
      });
    }
    /* What is seen at a place came from where the shift was a little different: looked up once more, lines keep their distance. */
    function lookAgain(q, d, from) {
      q.cells.forEach(([i]) => {
        const x = clamp(i % MAP - from[i * 2] / cell[0], 0, MAP - 1.001);
        const y = clamp(floor(i / MAP) - from[i * 2 + 1] / cell[1], 0, MAP - 1.001);
        const x1 = floor(x), y1 = floor(y), u = x - x1, v = y - y1, j = (y1 * MAP + x1) * 2, below = j + MAP * 2;
        for (let n = 0; n < 2; n++) {
          const upper = from[j + n] * (1 - u) + from[j + 2 + n] * u, lower = from[below + n] * (1 - u) + from[below + 2 + n] * u;
          d[i * 2 + n] = upper * (1 - v) + lower * v;
        }
      });
    }
    /* The map of this moment: for every place of the picture, how far what is seen there has come. */
    function draw() {
      const d = map.data;
      /* While everything is at rest, wherever that is, the map stays as it is. */
      const state = hands.length ? '' : items.map((q) => q.body || q.cloth).map((o) => o.moved + ':' + o.now[1][1]).join();
      if (ready && state && state === shown) return map;
      shown = ready ? state : '';
      if (moved) {
        d.fill(0);
        map.far = 0;
        if (map.deep) map.deep.data.fill(0);
        own1.forEach((m) => {
          m.data.fill(0);
          m.deep.data.fill(0);
          m.far = 0;
        });
      }
      moved = false;
      if (!ready) return map;
      hands.forEach((q) => drawHand(q, d));
      if (moved) {
        const from = d.slice();
        hands.forEach((q) => lookAgain(q, d, from));
      }
      bodies.filter((q) => !q.worn || own1.has(q.s.name)).concat(cloths).forEach((q) => {
        const o = q.body || q.cloth;
        if (!o.moved) return;
        moved = true;
        o.write(own1.get(q.s.name) || map);
      });
      map.turn++;
      if (map.deep) map.deep.turn = map.turn;
      own1.forEach((m) => { m.turn = m.deep.turn = map.turn; });
      return map;
    }
    /* What a hand does to one half of a pair goes through the ribs to the other, a little: as a jolt of what carries it. */
    const PASSES = .16, PASSED = .035;          // how much of the way, and in how many seconds
    function passOn(q, dt) {
      const to = [0, 0], was = q.passed || to;
      pressing.forEach((h) => {
        if (!q.s.half || q.s.front || h.on.has(q) || ![...h.on].some((o) => o.s.group === q.s.group)) return;
        const long = Math.hypot(...h.way) || 1, much = min(long, .45 * q.body.reach) / long * PASSES;          // a hand that goes further takes nothing more along
        to[0] -= h.way[0] * much;
        to[1] -= h.way[1] * much;
      });
      const k = 1 - exp(-dt / PASSED);
      q.passed = was.map((v, n) => (abs(to[n] - v) < .01 ? to[n] : v + (to[n] - v) * k));
      return q.passed;
    }
    const nameOf = ({ s }) => s.group || s.name || s.kind, once = (names) => names.filter((v, i) => names.indexOf(v) === i);
    /* A hand at a place of the picture: on every body that lies there. */
    function press(o) {
      const got = reachedBy(bodies, o).map((q) => ({ q, hand: q.body.press(o) })).filter((x) => x.hand), first = got[0] && got[0].q, one = { on: new Set(got.map(({ q }) => q)), way: [0, 0] };
      return {
        /* Where on the part it is, from its middle, as shares of its half size. */
        from: first && first.s.at && first.s.size ? [0, 1].map((n) => (o.at[n] - first.s.at[n]) / first.s.size[n]) : [0, 0],
        on: once(got.map(({ q }) => nameOf(q))), most: max(0, ...got.map(({ q }) => q.body.reach)),
        to(v) {
          got.forEach(({ hand, q }) => {
            hand.to(v);
            if (o.most) one.way = [num(v[0]) * q.body.reach, num(v[1]) * q.body.reach];
            else one.way = [num(v[0]), num(v[1])];
          });
          if (got.length) pressing.add(one);
        },
        free() {
          got.forEach(({ hand }) => hand.free());
          pressing.delete(one);
        }
      };
    }
    return {
      items, map, load, loading, step, draw, press, mapFor: (name) => own1.get(name) || null,
      get ready() { return ready; },
      /* How far the halves of every pair are apart now, in dots, below 0 where one is in the other. */
      get gaps() { return contacts.flatMap((c) => c.gaps()); },
      /* How far each body is from how it was drawn, in dots of the picture. */
      get swings() { return bodies.map((q) => ({ on: nameOf(q), name: q.s.name || '', way: q.body.far })); },
      get ripples() { return bodies.some((q) => q.body.ripples); },
      reset() {
        trunk.slow = null;
        hands.forEach(stopHand);
        contacts.forEach((c) => c.restart());
        bodies.forEach((q) => { q.body.restart(); q.came = null; });
        cloths.forEach((q) => q.cloth.restart());
      },
      /* What lies before and behind the soft parts, as one sheet (layersOf), and where the stiff pieces are now: middle, turn, way. */
      get layers() { return layers; },
      get rides() { return bodies.flatMap((q) => q.body.rides).slice(0, RIDES); },
      get marks() { return bodies.flatMap((q) => q.body.marks).slice(-MARKED); },
      /* A blow at a place of the picture: on every body that lies there. Gives their names. */
      hit(o) { return once(reachedBy(bodies, o).filter((q) => q.body.hit(o)).map(nameOf)); }
    };
  }

  /* How far it may turn, against the clock and with it: what the file says, and where it would touch a stop, a circle [x, y, r] or a
     thick line [x, y, x, y, r]. In a flat picture a thing that turns about a point meets a stop at one angle, so that is looked for
     once. What lies on a stop as it is drawn may go no deeper. */
  function limitsOf(b, len, dir, most) {
    const { limit, stops = [] } = b.spring, wide = num(b.wide) / 2, wideTip = num(b.wide2) / 2 || wide;
    /* Along it, from where it hangs; and how finely the angle is looked for. */
    const places = [.25, .4, .55, .7, .85, 1], nearer = .004;
    /* How far a place along it is from a stop when it has turned by an angle, below 0 inside. */
    const roomAt = (stop, along, angle) => {
      const c = cos(angle), s = sin(angle), x = b.at[0] + (dir[0] * c - dir[1] * s) * len * along;
      const y = b.at[1] + (dir[0] * s + dir[1] * c) * len * along;
      const [x0, y0] = stop, line = stop.length > 3, dx = line ? stop[2] - x0 : 0, dy = line ? stop[3] - y0 : 0;
      const t = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1));
      return Math.hypot(x - x0 - dx * t, y - y0 - dy * t) - stop[stop.length - 1] - wide - (wideTip - wide) * along;
    };
    return [-1, 1].map((way, n) => {
      let far = min(most, limit ? limit[n] * PI / 180 : most);
      stops.forEach((stop) => places.forEach((along) => {
        const atRest = min(0, roomAt(stop, along, 0)) - 1e-6;
        for (let angle = 0; angle < far; angle += nearer) {
          if (roomAt(stop, along, way * (angle + nearer)) < atRest) {
            far = angle;
            break;
          }
        }
      }));
      return far;
    });
  }
  /* The same for a piece that is cut out (bones.js): its turn about `at`, how much longer it gets, and how much further the tip has
     turned. */
  function swingOf(b, f, size) {
    const len = Math.hypot(b.tip[0] - b.at[0], b.tip[1] - b.at[1]), dir = [(b.tip[0] - b.at[0]) / len, (b.tip[1] - b.at[1]) / len];
    const T = tuned(b.spring, len), chain = chainOf(T), long = len > f.head.h * .5;
    const most = T.most / len, mostLonger = most * (long ? .15 : .3);
    const ends = b.spring.limit || b.spring.stops ? limitsOf(b, len, dir, most) : null, endOf = (a) => ends[a < 0 ? 0 : 1];
    const across = (p) => (p[1] * dir[0] - p[0] * dir[1]) / len;
    return {
      reset() { chain.reset(); },
      step(dt, pose, body, push) {
        const [x, y, a] = carried(T.on, b.at, f, size, pose, body, b.spring.inputs, push);
        const hangs = [a * len * dir[1] * T.hang, -a * len * dir[0] * T.hang];
        const [one, tip] = chain.step(dt, [x * T.gain[0], y * T.gain[1]], hangs);
        const turn = nearing(across(one), most), longer = nearing((one[0] * dir[0] + one[1] * dir[1]) / len, mostLonger);
        const further = nearing(across(tip), most * .7);
        if (!ends) return [turn, longer, long ? further : 0];
        /* The tip, too, keeps to its end. */
        const held = nearing(across(one), endOf(across(one))), all = turn + further;
        return [held, longer, long ? (endOf(all) < most ? nearing(all, endOf(all)) - held : further) : 0];
      }
    };
  }

  const plainsOf = (v) => (Array.isArray(v) ? v : []).filter(plain);
  /* Shapes from a file: outlines of points, or masks. What is more than there is room for is left out, and said. */
  const CORNERS = 60;
  function cleanShapes(raw, point, images, note = () => {}) {
    const given = plainsOf(raw);
    if (given.length > RIDES) note(`more than ${RIDES} pieces lie on or beside a soft region: the rest is left out`);
    return given.slice(0, RIDES).map((o) => {
      if (Array.isArray(o.outline) && o.outline.length > CORNERS) note(`an outline has more than ${CORNERS} points: the rest is left out`);
      const outline = Array.isArray(o.outline) ? o.outline.slice(0, CORNERS).map(point).filter(Boolean) : [];
      return {
        outline: outline.length > 2 ? outline : null,
        mask: typeof o.mask === 'string' && own(images, o.mask) ? o.mask : '',
        hold: point(o.hold)
      };
    }).filter((o) => o.outline || o.mask);
  }
  /* Regions from a file. A body may leave its place and size to its mask; hold is a side of it, 'behind' or a point; fold and floor two
     points. rides: what lies on it as a stiff piece, an outline of points or a mask, and where that hangs. */
  function cleanSofts(raw, point, images, note) {
    /* A pair is two regions: what is said of both, then what is said of each. Never twins: the second is a little slower. */
    const sized = (o) => plain(o) && point(o.at) && Array.isArray(o.size) && num(o.size[0]) > 1 && num(o.size[1]) > 1;
    /* A character that was read before and written down again has its halves apart already: they stay the pair they are. */
    const isHalf = (s) => own(SOFT_BODIES, s.kind) && (s.half === 1 || s.half === 2) && typeof s.group === 'string' && s.group && sized(s) && sized(s.other);
    const inPair = (s) => isHalf(s) && plainsOf(raw).some((q) => isHalf(q) && q.group === s.group && q.half === 3 - s.half);
    const halvesOf = (s) => {
      if (inPair(s)) {
        const { at, size, turn } = s.other;
        return [Object.assign({}, s, { group: s.group.slice(0, 40), other: { at: point(at), size: [size[0], size[1]], turn: num(turn) } })];
      }
      if (!Array.isArray(s.pair) || !own(SOFT_BODIES, s.kind)) return [Object.assign({}, s, { half: 0 })];
      const two = plainsOf(s.pair).slice(0, 2).filter(sized);
      if (two.length < 2) {
        note('a pair left out: each of the two needs at and size');
        return [];
      }
      const group = typeof s.name === 'string' && s.name ? s.name.slice(0, 40) : s.kind;
      const places = two.map((o) => ({ at: point(o.at), size: [o.size[0], o.size[1]], turn: num(o.turn, num(s.turn)) }));
      /* Where it hangs from is said of each half, or once for both. */
      return two.map((o, n) => Object.assign({}, s, { beat: num(s.beat) + n * 1.2, name: `${group}-${n + 1}` }, o, places[n], {
        group, half: n + 1, other: places[1 - n], fold: null, rides: o.rides, ofBoth: n ? null : s.rides
      }));
    };
    const lineOf = (v) => (Array.isArray(v) && point(v[0]) && point(v[1]) ? [point(v[0]), point(v[1])] : null);
    const holdOf = (s) => point(s.hold) || (own(SIDES, s.hold) || s.hold === 'behind' ? s.hold : SOFT_BODIES[s.kind].hold);
    const softs = plainsOf(raw).flatMap(halvesOf).map((s) => {
      if (s.kind === 'cloth') return cleanCloth(s, point, images, note);
      const size = Array.isArray(s.size) && num(s.size[0]) > 1 && num(s.size[1]) > 1 ? [s.size[0], s.size[1]] : null;
      const place = {
        at: point(s.at), size, turn: num(s.turn), beat: clamp(num(s.beat), 0, 3),
        mask: typeof s.mask === 'string' && own(images, s.mask) ? s.mask : ''
      };
      const placed = place.at && size;
      if (own(SOFT_BODIES, s.kind)) {
        if (!placed && !place.mask) {
          note('a soft region left out: it needs at and size, or a mask');
          return null;
        }
        return Object.assign(cleanBody(s), place, {
          name: typeof s.name === 'string' ? s.name.slice(0, 40) : '', group: s.half ? s.group : '', half: s.half || 0,
          other: s.half ? s.other : null, dressed: typeof s.dressed === 'boolean' ? s.dressed : s.material !== undefined,
          hold: holdOf(s), fold: lineOf(s.fold), floor: lineOf(s.floor), rides: cleanShapes(s.rides, point, images, note),
          ofBoth: s.half ? cleanShapes(s.ofBoth, point, images, note) : []
        }, s.half && (s.front === 1 || s.front === 2) ? { front: s.front } : {}, num(s.anchor) ? { anchor: clamp(num(s.anchor), -180, 180) } : {}, s.half && num(s.tied) > 0 ? { tied: min(num(s.tied), TIED_MOST) } : {});
      }
      const spring = cleanSpring(s);
      if (!spring || !placed) {
        note('a soft region left out: it needs a kind, at and size');
        return null;
      }
      return Object.assign(spring, place, { hold: point(s.hold) });
    }).filter(Boolean);
    /* What is worn over a part holds it too, when the part itself says nothing of that. */
    softs.filter((s) => s.cloth).forEach((c) => softs.forEach((s) => {
      if (!s.body || s.dressed || !liesUnder(c, s)) return;
      s.material = c.material;
      s.dressed = true;          // of two cloths the first
    }));
    /* A pair is one region, and is left out whole. Cloths are counted by themselves. */
    let regions = 0, cloths = 0;
    const kept = softs.filter((s) => {
      if (s.cloth) return ++cloths <= SOFTS;
      if (s.half !== 2) regions++;
      return regions <= SOFTS;
    });
    if (regions > SOFTS) note(`more than ${SOFTS} soft regions: the rest is left out`);
    if (cloths > SOFTS) note(`more than ${SOFTS} cloths: the rest is left out`);
    if (kept.flatMap((s) => (s.rides || []).concat(s.ofBoth || [])).length > RIDES) {
      note(`more than ${RIDES} stiff pieces on all soft regions: the rest bends with them`);
    }
    const isThere = (over) => kept.some((s) => s.body && liesUnder({ over }, s));
    kept.filter((s) => s.cloth).forEach((c) => {
      c.over.filter((name) => !isThere([name])).forEach((name) => note(`a cloth lies over "${name}", but no soft part is called that`));
      if (!c.over.length && !isThere([])) note('a cloth lies over nothing: there is no soft part');
    });
    return kept;
  }
  /* ---- Soft parts in a head that is drawn from another side ----
     Based on: the registration of two pictures by least squares (Lucas and Kanade, 1981), coarse to fine, with less weight on what does
     not fit (Huber, 1964). Own code.
     A frame of a turn is a picture of all of the character. It is shown whole, so hair, neck and shoulders are those of one drawing; and
     what is soft on the body moves in it as it does in the picture. But the drawn body is not quite where it is there: it sways a little,
     and turns along. So for each frame it is looked up once where the soft parts lie in it.

       const t = turnedOf(soft, size);          // null when nothing on the body is soft
       t.map();                                 // the shifts of this moment, for all that a frame shows as one picture
       t.seek(n, …)                             // the same in pieces (pieces.js), before it is needed
       t.lies(n, image, laid, frame, before);   // [a, b, c, d, x, y]: the place (px, py) of frame n is (a px + c py + x, b px + d py + y) of the picture

     What goes with the head is left out, as a frame has its hair and cheeks elsewhere: there the frame is what is seen. */
  const LOOKS_AT = [24, 48, 96], ROUNDS_EACH = 8, SAME = [1, 0, 0, 1, 0, 0];
  const FAR_OFF = .8, SCALED = [.7, 1.4], SLANTED = .25;          // beyond that it is no other view of the same body: a share of the part's half width, how much wider or narrower, and how aslant
  /* A sheet of turns is large, and reading a small piece of it unpacks all of it, with the page waiting. So a small copy is made beside the page when it comes (warm). */
  const COPIES = new WeakMap(), COPIED_AS = .25;
  function turnedOf(soft, size) {
    const onBody = soft.items.filter((q) => (q.body ? (q.s.on || SOFT_BODIES[q.s.kind].on) !== 'head' : q.cloth));
    const items = onBody.filter((q) => !q.worn);          // what is worn over a part shows how that goes
    if (!items.length) return null;
    const newMap = () => ({
      width: MAP, height: MAP, two: true, data: new Float32Array(MAP * MAP * 2), far: 0, turn: 0,
      deep: { width: MAP, height: MAP, data: new Float32Array(MAP * MAP), turn: 0 }
    });
    const out = newMap(), one = items.length > 1 ? newMap() : null, found = new Map();
    const layered = items.some((q) => soft.mapFor(q.s.name));
    let shown = '', still = null;
    const clear = (m) => {
      m.data.fill(0);
      m.deep.data.fill(0);
      m.far = 0;
    };

    /* Parts with pictures of their own each show all of themselves, so where two lie over each other both know the whole way. In one
       picture that place goes one way: the way of the one that goes further there counts more. */
    function blend() {
      for (let i = 0; i < MAP * MAP; i++) {
        const x = one.data[i * 2], y = one.data[i * 2 + 1], u = out.data[i * 2], v = out.data[i * 2 + 1];
        const a = abs(x) + abs(y), b = abs(u) + abs(v), all = a + b;
        if (!a) continue;
        out.data[i * 2] = (x * a + u * b) / all;
        out.data[i * 2 + 1] = (y * a + v * b) / all;
        out.deep.data[i] = (one.deep.data[i] * a + out.deep.data[i] * b) / all;
      }
      out.far = max(out.far, one.far);
    }
    function map() {
      const list = items.map((q) => q.body || q.cloth), state = list.map((o) => o.moved + ':' + o.now[1][1]).join();
      if (state === shown) return out;
      shown = state;
      clear(out);
      list.filter((o) => o.moved).forEach((o, n) => {
        if (!layered || !n) {
          o.write(out);
          return;
        }
        clear(one);
        o.write(one);
        blend();
      });
      out.turn = ++out.deep.turn;
      return out;
    }

    /* The piece of the picture that is looked at: the soft parts and a little around them; and how much each place of it counts. */
    let view = null;
    function look() {
      const ovals = onBody.filter((q) => q.body && q.body.there).map((q) => q.body.shape);
      if (!ovals.length) return false;
      const reach = (n, pick, way) => pick(...ovals.map((o) => o.middle[n] + way * max(...o.oval) * 1.35));
      const x0 = max(0, reach(0, min, -1)), y0 = max(0, reach(1, min, -1)), x1 = min(size[0], reach(0, max, 1)), y1 = min(size[1], reach(1, max, 1));
      const wide = x1 - x0, tall = y1 - y0, most = max(wide, tall);
      if (!(wide > 8 && tall > 8)) return false;
      const half = ovals.reduce((n, o) => n + o.half, 0) / ovals.length;
      const levels = LOOKS_AT.map((n) => {
        const w = max(6, round(wide / most * n)), h = max(6, round(tall / most * n)), counts = new Float32Array(w * h);
        for (let i = 0; i < w * h; i++) {
          const x = x0 + (i % w + .5) / w * wide, y = y0 + (floor(i / w) + .5) / h * tall;
          const off = min(...ovals.map((o) => Math.hypot(x - o.middle[0], y - o.middle[1]) / max(...o.oval)));
          counts[i] = 1 - smooth(clamp((off - .8) / .55));
        }
        const canvas = canvasOf(w, h), g = canvas.getContext('2d', { willReadFrequently: true });
        g.imageSmoothingQuality = 'high';
        return { w, h, g, counts };
      });
      view = { x0, y0, wide, tall, half, levels, still: null };
      return true;
    }
    /* How light each place of it is, of what put() draws in the dots of the picture. What is empty counts as a grey of its own. */
    function lightsOf({ w, h, g }, put) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, w, h);
      g.setTransform(w / view.wide, 0, 0, h / view.tall, -view.x0 * w / view.wide, -view.y0 * h / view.tall);
      put(g);
      const { data } = g.getImageData(0, 0, w, h), light = new Float32Array(w * h);
      for (let i = 0; i < w * h; i++) {
        const a = data[i * 4 + 3] / 255;
        light[i] = (data[i * 4] * .3 + data[i * 4 + 1] * .59 + data[i * 4 + 2] * .11) * a + 110 * (1 - a);
      }
      return light;
    }
    /* One round: how the way there has to change so that both are alike, for all places at once. Gives how unlike they were. */
    function round1({ w, h, counts }, from, to, at, change) {
      const A = new Float64Array(64), sums = new Float64Array(8), step = new Float64Array(8);
      let off = 0, all = 0;
      for (let i = 0; i < w * h; i++) {
        if (!counts[i]) continue;
        const u = (i % w + .5) / w * 2 - 1, v = (floor(i / w) + .5) / h * 2 - 1;
        const x = ((at[0] * u + at[2] * v + at[4]) + 1) / 2 * w - .5, y = ((at[1] * u + at[3] * v + at[5]) + 1) / 2 * h - .5;
        if (x < 1 || y < 1 || x > w - 2.01 || y > h - 2.01) continue;
        const cx = floor(x), cy = floor(y), r = x - cx, t = y - cy, j = cy * w + cx;
        const read = (k) => (to[k] * (1 - r) + to[k + 1] * r) * (1 - t) + (to[k + w] * (1 - r) + to[k + w + 1] * r) * t;
        const gx = (read(j + 1) - read(j - 1)) / 4 * w, gy = (read(j + w) - read(j - w)) / 4 * h, there = read(j);
        const miss = from[i] - at[6] * there - at[7], much = counts[i] * (abs(miss) > 12 ? 12 / abs(miss) : 1);
        step.set([gx * u, gy * u, gx * v, gy * v, gx, gy, there / 100, 1]);
        for (let a = 0; a < 8; a++) {
          sums[a] += step[a] * miss * much;
          for (let b = a; b < 8; b++) A[a * 8 + b] += step[a] * step[b] * much;
        }
        off += min(abs(miss), 40) * counts[i];
        all += counts[i];
      }
      for (let a = 0; a < 8; a++) {
        for (let b = 0; b < a; b++) A[a * 8 + b] = A[b * 8 + a];
        /* Plain skin says little: what it does not say stays as it was, first of all how much wider or slanted it is. */
        A[a * 9] += (a < 4 ? 260 : a < 6 ? 40 : .01) * all / 10 + 1e-6;
      }
      if (solved(A, sums, 8)) for (let a = 0; a < 8; a++) change[a] = a === 6 ? sums[a] / 100 : sums[a];
      return all ? off / all : 1e9;
    }
    function solved(A, b, n) {
      for (let k = 0; k < n; k++) {
        if (!(A[k * n + k] > 1e-12)) return false;
        for (let r = k + 1; r < n; r++) {
          const f = A[r * n + k] / A[k * n + k];
          for (let c = k; c < n; c++) A[r * n + c] -= f * A[k * n + c];
          b[r] -= f * b[k];
        }
      }
      for (let k = n - 1; k >= 0; k--) {
        for (let c = k + 1; c < n; c++) b[k] -= A[k * n + c] * b[c];
        b[k] /= A[k * n + k];
      }
      return true;
    }
    /* near: a frame beside it that is known already, to begin from. In pieces (pieces.js). */
    function* find(laid, [large, sx, sy, sw, sh, at1], near) {
      if (!view && !look()) return SAME;
      const { x0, y0, wide, tall, levels, half } = view, sheet = COPIES.get(large) || large, k = sheet.width / (large.naturalWidth || large.width);
      const still1 = (g) => laid.forEach((o) => g.drawImage(COPIES.get(o.image) || o.image, ...o.at));
      const turned1 = (g) => g.drawImage(sheet, sx * k, sy * k, sw * k, sh * k, ...at1);
      yield;
      view.still = view.still || levels.map((l) => lightsOf(l, still1));
      yield;
      const now = levels.map((l) => lightsOf(l, turned1));
      yield;
      const unlike = (at) => round1(levels[2], now[2], view.still[2], at, new Float64Array(8)), change = new Float64Array(8);
      let at = near ? inView(near) : [...SAME, 1, 0];
      const start = [...SAME, 1, 0];
      for (const [n, l] of levels.entries()) {
        for (let k = 0; k < ROUNDS_EACH; k++) {
          change.fill(0);
          round1(l, now[n], view.still[n], at, change);
          at = at.map((v, i) => v + change[i]);
          yield;
        }
      }
      const lies = outOfView(at), x = x0 + wide / 2, y = y0 + tall / 2;
      const moved = Math.hypot(lies[0] * x + lies[2] * y + lies[4] - x, lies[1] * x + lies[3] * y + lies[5] - y);
      const good = lies.every(Number.isFinite) && moved < half * FAR_OFF && [0, 3].every((k) => lies[k] > SCALED[0] && lies[k] < SCALED[1])
        && max(abs(lies[1]), abs(lies[2])) < SLANTED && unlike(at) <= unlike(start);
      return good ? lies : near || SAME;
    }
    /* The same way in shares of the piece, -1 to 1, and in dots of the picture. */
    function outOfView(at) {
      const { x0, y0, wide, tall } = view, p = wide / 2, q = tall / 2, mx = x0 + p, my = y0 + q;
      const [a, b, c, d] = [at[0], at[1] * q / p, at[2] * p / q, at[3]];
      return [a, b, c, d, mx + at[4] * p - a * mx - c * my, my + at[5] * q - b * mx - d * my];
    }
    function inView([a, b, c, d, x, y]) {
      const { x0, y0, wide, tall } = view, p = wide / 2, q = tall / 2, mx = x0 + p, my = y0 + q;
      return [a, b * p / q, c * q / p, d, (a * mx + c * my + x - mx) / p, (b * mx + d * my + y - my) / q, 1, 0];
    }
    /* frame(n): the sheet, where on it frame n is, and its place on the picture. before: a Map, of each frame the one nearer to the front. It is
       looked for from there, so it is the same whichever way the head came. */
    function* seek(n, image, laid, frame, before) {
      if (still !== image) {
        still = image;
        view = null;
        found.clear();
      }
      const line = [];
      for (let k = n; k !== undefined && !found.has(k) && !line.includes(k); k = before.get(k)) line.unshift(k);
      for (const k of line) {
        let way = SAME;
        /* A picture from another place of the web may be shown but not read: then the parts are where the picture has them. */
        try { way = yield* find(laid, frame(k), found.get(before.get(k))); } catch (e) { /* SAME */ }
        if (!found.has(k)) found.set(k, way);
      }
      return found.get(n);
    }
    return { map, has: (n) => found.has(n), lies: (...given) => atOnce(seek(...given)), seek };
  }

  /* ---- Springs: a soft body that moves the points of a mesh ----
     Based on: the body of bodies.js, whose grid is read here for each point by cubic B-splines (Sigg and Hadwiger, 2005), so a mesh
     finer than the grid has no
     creases. Forwards: a point asks how far it goes, so nothing has to be turned round as for a picture that is bent. Own code.
     For a character of separate parts. It moves the points it is given and nothing else: an arm, a strap or a waistband that is another
     part stands still because it is not in the list. It draws nothing and keeps nothing of the mesh but where its points lie.

       // regions: as `soft` in a file (docs/parts/stage.soft.md)
       const soft = softMesh({ regions, size: [1024, 1536], gravity: [0, 1], head: 210, masks: {} });
       // points: [[x, y, depth], …] or one row of numbers in threes; .9: how much of it that part takes
       const chest = soft.on(points), shirt = soft.on(others, .9);
       // A character of layers (`layered`): each part names what carries it. The chest, which nothing carries, is not given.
       const one = soft.on(points1, 1, 'chest-1'), top = soft.on(points2, 1, 'shirt');
       soft.step(dt, place, pull);                                       // once a picture, then read:
       chest.shift                                                       // dx, dy, dz for each point, in dots of the picture; dz towards
       us
       chest.light                                                       // one number for each point: above 0 lighter, below 0 darker

     The points lie as in the picture, at rest, and so do the shifts: add them before the bone moves the point, or turn them with the
     bone and add them after. The depth of a point is not needed here: dz comes on top of it.
     place: where what carries it is now. [x, y, angle, turned]: how far the place where it hangs has come, in dots, and its turn; and,
     when it is said, how far the trunk has turned about itself, its front towards the right, so of a pair one comes towards us and
     the other goes away. A pair hangs on the place between the two, and each feels the turn where it is itself. Or six
     numbers, the bone's way from its rest to now as a canvas has it ([a, b, c, d, e, f]). Or { name: place } when regions hang on
     different bones, by the name of the region, else by `on`.
     pull: which way weight pulls now, as `gravity`. A bone that stands still moves nothing: only its speeding up and slowing down does,
     and its tilt. soft.touch(name, { at, to, hard, size }), soft.hit(…), soft.press(…): as in the page above; `at` is where the finger
     is now, on the moved figure.
     soft.marks: the touches of this moment for the light, as paint.js takes them (`shade`), at places of the picture at rest: a part
     that draws itself hands them to the same few lines. soft.rests: nothing moves, so nothing has to be drawn again. soft.restart():
     after a cut. The same steps give the same numbers. */
  function softMesh({
    regions, size, gravity = [0, 1], head = 0, masks = {}, layered = false, note = () => {}
  }) {
    const point = (v) => (Array.isArray(v) && num(v[0], NaN) === v[0] && num(v[1], NaN) === v[1] ? [v[0], v[1]] : null);
    const softs = cleanSofts(regions, point, masks, note);
    const bodies = softs.filter((s) => s.body).map((s) => ({ s, body: bodyOf(Object.assign(s, { layered }), size, gravity, head) }));
    const parts = [], nameOf = (s) => s.group || s.name || s.kind;
    bodies.forEach(({ s, body }) => body.load(s.mask ? masks[s.mask] : null, {}));
    bodies.forEach(({ s, body }) => {
      const text = easedNote(s, body);
      if (text) note(text);
    });
    const contacts = contactsOf(bodies), once = (names) => names.filter((v, i) => names.indexOf(v) === i);
    const cloths = softs.filter((s) => s.cloth).map((s) => {
      const under = bodies.filter((q) => liesUnder(s, q.s)), cloth = clothOf(s, size, under, layered, head);
      const m = s.cover && masks[s.cover.mask];
      const at = (v, long, many) => clamp(floor(v / long * many), 0, many - 1);
      cloth.load(m ? (x, y) => m.data[at(y, size[1], m.height) * m.width + at(x, size[0], m.width)] : null);
      under.forEach((q) => { q.worn = true; });
      return { s, body: cloth };
    });
    /* All that can carry a point. What a point takes when nothing is said: what is seen from outside. */
    const all = bodies.concat(cloths);
    /* Under two cloths a point that names none of them goes with the first. */
    const carries = (q, of) => (of === undefined ? !q.worn : [].concat(of).some((n) => n === q.s.name || n === q.s.group || n === q.s.kind));
    /* A place, or a bone's way as six numbers, as the way of the place where the body is held. */
    const placeOf = (p, body, s) => {
      if (!Array.isArray(p)) return [0, 0, 0];
      if (p.length < 6) return s.other ? besides(s, turnedTo(gravity), [num(p[0]), num(p[1]), num(p[2])], num(p[2]), num(p[3])) : p;
      const [x, y] = body.held;
      return [p[0] * x + p[2] * y + p[4] - x, p[1] * x + p[3] * y + p[5] - y, Math.atan2(p[1], p[0])];
    };
    const hit = (o) => once(reachedBy(bodies, o).filter((q) => q.body.hit(o)).map(({ s }) => nameOf(s)));
    const press = (o) => {
      const got = reachedBy(bodies, o).map(({ s, body }) => ({ s, hand: body.press(o) })).filter((q) => q.hand);
      return {
        on: once(got.map(({ s }) => nameOf(s))),
        to(v) { got.forEach((q) => q.hand.to(v)); },
        free() { got.forEach((q) => q.hand.free()); }
      };
    };
    const hands = touchesOf({ hit, press });

    /* Which sixteen places of a grid a point hangs on, and how much on each. Points that no region reaches are left out. */
    function tied(xyz, body, taken) {
      const { w, h, spot, shows } = body.grid, who = [], base = [], much = [];
      for (let i = 0; i < xyz.length / 3; i++) {
        const [x, y] = spot(xyz[i * 3], xyz[i * 3 + 1]), left = floor(x), top = floor(y);
        if (left < 1 || top < 1 || left > w - 3 || top > h - 3) continue;
        const first = (top - 1) * w + left - 1;
        let any = 0;
        for (let k = 0; k < 16; k++) any += shows[first + (k >> 2) * w + (k & 3)];
        if (!any || (taken && taken[i])) continue;
        if (taken) taken[i] = 1;
        const acrossX = spline(x - left), acrossY = spline(y - top);
        who.push(i);
        base.push(first);
        for (let k = 0; k < 16; k++) much.push(acrossX[k & 3] * acrossY[k >> 2]);
      }
      const step = Int32Array.from({ length: 16 }, (_, k) => (k >> 2) * w + (k & 3));
      return { who: Int32Array.from(who), base: Int32Array.from(base), much: Float32Array.from(much), step };
    }
    /* Where several bodies reach a point it is carried by a blend of them, never by their sum: how much of each shows there, together never
       more than all of it. */
    function blended(xyz, ties) {
      const sum = new Float32Array(floor(xyz.length / 3));
      ties.forEach((tie, n) => {
        if (!tie) return;
        const { shows } = all[n].body.grid, { who, base, much, step } = tie;
        for (let i = 0; i < who.length; i++) for (let k = 0, m = i * 16; k < 16; k++, m++) sum[who[i]] += shows[base[i] + step[k]] * much[m];
      });
      return sum.map((v) => 1 / max(1, v));
    }
    function read(o) {
      o.shift.fill(0);
      o.light.fill(0);
      all.forEach(({ body }, n) => {
        if (!o.ties[n] || !body.moved || !o.share) return;
        const { field, relief, light, g, lies, depth } = body.grid, { who, base, much, step } = o.ties[n];
        const c = cos(lies) * g * o.share, s = sin(lies) * g * o.share, up = g * depth * o.share, lit = depth * o.share;
        for (let i = 0; i < who.length; i++) {
          let u = 0, v = 0, z = 0, bright = 0;
          for (let k = 0, m = i * 16; k < 16; k++, m++) {
            const j = base[i] + step[k], a = much[m];
            u += field[j * 2] * a;
            v += field[j * 2 + 1] * a;
            z += relief[j] * a;
            bright += light[j] * a;
          }
          const e = who[i] * 3, part = o.blend[who[i]];
          o.shift[e] += (u * c - v * s) * part;
          o.shift[e + 1] += (u * s + v * c) * part;
          o.shift[e + 2] += z * up * part;
          o.light[who[i]] += bright * lit * part;
        }
      });
    }

    function on(points, share = 1, of = undefined) {
      const xyz = typeof points[0] === 'number' ? points : points.flatMap((p) => [p[0], p[1], num(p[2])]);
      const many = floor(xyz.length / 3);
      const taken = of === undefined ? new Uint8Array(many) : null;
      const ties = all.map((q) => (q.body.there && carries(q, of) ? tied(xyz, q.body, q.s.cloth ? taken : null) : null));
      const o = { share: num(share, 1), shift: new Float32Array(many * 3), light: new Float32Array(many), ties, blend: blended(xyz, ties) };
      let there = true;
      read(o);
      parts.push(o);
      return {
        get shift() { return o.shift; },
        get light() { return o.light; },
        off() {
          if (there) parts.splice(parts.indexOf(o), 1);
          there = false;
        }
      };
    }
    function step(dt, place, pull = gravity) {
      hands.step(dt);
      contacts.forEach((c) => c.step(dt));
      bodies.forEach(({ s, body }) => {
        const names = [s.name, s.group, s.on || SOFT_BODIES[s.kind].on];
        const p = placeOf(plain(place) ? place[names.find((n) => n && place[n])] : place, body, s);
        body.step(dt, p, pull, p);
      });
      contacts.forEach((c) => c.part());
      cloths.forEach(({ body }) => body.step(dt));
      parts.forEach(read);
    }
    function restart() {
      hands.reset();
      contacts.forEach((c) => c.restart());
      all.forEach(({ body }) => body.restart());
      parts.forEach(read);
    }
    return {
      on, step, hit, press, restart,
      touch: (name, o) => hands.start(name, o),
      get marks() { return bodies.flatMap(({ body }) => (body.there ? body.marks : [])); },
      get rests() { return !hands.busy && all.every(({ body }) => !body.moved); }
    };
  }
  /* ---- Springs: the soft parts of a figure in space ----
     Based on: the soft body of flesh.js, here with three directions that are real; what a bone does is felt in the bone's own frame
     (d'Alembert); contact as in contact.js; cloth as threads of a set length over it (position based dynamics, Müller and others, 2007).
     Own code. The same body, the same kinds and the same numbers as for a picture: only what goes in and what comes out is another
     thing. It knows no engine: every list is a plain one, and a typed one will do.

       const soft = softFigure(masses, places, { height: 1.7 });
       soft.step(1 / 60, bones, { left: true });          // once a picture
       soft.shift          // x, y, z for each place, in metres of the figure at rest: added before the bones move it

     Everything is said for the figure at rest: metres, y up. masses: { name, bone, centre, radius, axis, set, kind, material, lively,
     weight, bounce }: axis is the way it stands out of the body; `left…` and `right…` of one name are a pair. set: numbers of the
     kind by name (docs/parts/stage.figure.md).
     places: { pos, nor, W, inv, E, D }: x, y, z and the way out for each; W: how much each has of each mass, row by row; and for what
     is worn inv: how free it is, 0 for skin and for a border that is sewn on, E: pairs of places that a thread joins, D: how long it is.
     bones: { name: { R: nine numbers in rows, p: where it is now, r: where it is at rest } }.
     Each mass has a grid on the plane it is fixed to, y down along it and z out of the body, and its places hang on that grid by cubic
     B-splines. The same steps give the same numbers. */
  const FIGURE_KINDS = [
    [/breast|bust|chest/i, 'bust'], [/buttock|glute/i, 'buttocks'], [/belly|stomach/i, 'belly'], [/thigh/i, 'thigh'], [/cheek/i, 'cheek']
  ];
  const HEELS = { bust: .03, buttocks: .2, belly: .08, thigh: .22 };          // metres a second that a heel gives it as it lands
  const HEAD_OF = 1 / 7.5, CELLS = 4.5, REACH = 1.8;          // a head of a grown figure; cells in a radius; radii a grid reaches at most
  const LEAPS = 12;          // metres a second: faster than that it was set down somewhere else
  const EARTH = 9.81, THREADS = 3, CLOTH_FINE = 1 / 120;
  /* size and deep in metres on a figure of 1.7. */
  const FIGURE_TOUCHES = {
    slap: { size: .05, deep: .034 }, poke: { size: .024, deep: .03 }, pat: { size: .04, deep: .012 },
    press: { size: .036, deep: .042, held: true }
  };
  const REACHES = 1.7;          // flesh gives way to a hand only in part: so much further it has to go to be as deep as said. Measured
  const inner3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross3 = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const unit3 = (a) => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  };
  const turned3 = (R, a) => [0, 3, 6].map((k) => R[k] * a[0] + R[k + 1] * a[1] + R[k + 2] * a[2]);
  const back3 = (R, a) => [0, 1, 2].map((k) => R[k] * a[0] + R[k + 3] * a[1] + R[k + 6] * a[2]);
  /* How it has turned from one frame to the next, as an axis times an angle, seen from itself. */
  function turnBetween(A, B) {
    const at = (i, k) => A[i] * B[k] + A[i + 3] * B[k + 3] + A[i + 6] * B[k + 6];
    const v = [at(2, 1) - at(1, 2), at(0, 2) - at(2, 0), at(1, 0) - at(0, 1)].map((k) => k / 2);
    const s = Math.hypot(...v), c = (at(0, 0) + at(1, 1) + at(2, 2) - 1) / 2;
    return s < 1e-9 ? [0, 0, 0] : v.map((k) => k * Math.atan2(s, c) / s);
  }

  function softFigure(list, places, { height = 1.7, way = {} } = {}) {
    const { pos, nor, W } = places, count = floor(pos.length / 3), many = list.length, size1 = height / 1.7;
    const inv = places.inv || new Float32Array(count), E = places.E || [], D = places.D || [];
    const set = Object.assign({ amount: 1, heavy: 1, bounce: 1, cloth: null }, way), down0 = [0, -1, 0];
    const shift = new Float32Array(count * 3), under = new Float32Array(count * 3), before = new Float32Array(count * 3);
    const spot = (i) => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
    const worn = Int32Array.from({ length: count }, (_, i) => i).filter((i) => inv[i] > 0);
    /* A place never takes more than all of what carries it. */
    const less = Float32Array.from({ length: count }, (_, i) => {
      let sum = 0;
      for (let b = 0; b < many; b++) sum += W[i * many + b];
      return 1 / max(1, sum);
    });
    const kindOf = (o) => (own(SOFT_BODIES, o.kind) ? o.kind : (FIGURE_KINDS.find(([name]) => name.test(o.name)) || [0, 'flesh'])[1]);
    const sideOf = (o) => (/^left/i.test(o.name) ? 1 : /^right/i.test(o.name) ? -1 : 0);
    const restOf = (o) => o.name.slice(sideOf(o) > 0 ? 4 : 5);
    const palOf = (o) => sideOf(o) && list.find((q) => sideOf(q) === -sideOf(o) && restOf(q) === restOf(o));
    /* `cloth`: a material by its name, or a number, 0 loose to 1 tight. */
    const clothNow = () => {
      if (own(CLOTHS, set.cloth)) return CLOTHS[set.cloth];
      const much = clamp(num(set.cloth, .8)), { loose, tight } = CLOTHS, mixed = {};
      Object.keys(tight).forEach((k) => { mixed[k] = loose[k] + (tight[k] - loose[k]) * much; });
      return mixed;
    };
    const coverNow = () => (own(COVERS, set.cloth) ? set.cloth : num(set.cloth, .8) < .4 ? 'loose' : 'tight');

    const masses = list.map((o, n) => ({ o, n, pal: palOf(o), x: [0, 0, 0] }));
    let pairs = [], built = '', rests = true, still = true, clothRests = true, holds = [];
    masses.forEach(placeMass);
    /* The plane it is fixed to, what lies over it, and which places hang on it. */
    function placeMass(m) {
      const { o, n } = m, out = unit3(o.axis || [0, 0, 1]), falls = inner3(down0, out);
      const low = abs(falls) < .95 ? down0.map((v, k) => v - out[k] * falls) : [0, 0, 1].map((v, k) => v - out[k] * out[2]);
      const y = unit3(low), x = cross3(y, out);
      m.axes = [x, y, out];
      m.local = (a) => m.axes.map((axis) => inner3(axis, a));
      m.rest = (a) => [0, 1, 2].map((k) => x[k] * a[0] + y[k] * a[1] + out[k] * a[2]);
      m.kind = kindOf(o);
      m.has = [];
      let all = 0, covered = 0, wide = o.radius * .8;
      for (let i = 0; i < count; i++) {
        const much = W[i * many + n];
        if (!(much > .003)) continue;
        const at = m.local(spot(i).map((v, k) => v - o.centre[k]));
        m.has.push([i, much, at]);
        all += much;
        if (inv[i] > 0) covered += much;
        if (much > .03) wide = max(wide, abs(at[0]), abs(at[1]));
      }
      m.covered = covered > all * .3;
      m.wide = min(wide, o.radius * REACH);
    }
    function build() {
      const now = JSON.stringify([set.heavy, set.bounce, set.cloth]);
      if (now === built) return;
      built = now;
      masses.forEach(buildMass);
      const shoved = gathered();
      pairs = masses.flatMap((m, n) => masses.slice(n + 1).filter((q) => q.o === m.pal || beside3(m, q)).map((q) => (q.o === m.pal && sideOf(m.o) < 0 ? meet(q, m, shoved) : meet(m, q, shoved))));
      restart();
      holds.forEach((held) => held.again());          // the new ones know nothing of a hand that lies there
    }
    function buildMass(m) {
      const { o, has, wide } = m, R = o.radius, g = R / CELLS;
      const side = Math.ceil(wide * 2 / g) + 5, cells = side * side, middle = (side - 1) / 2;
      const T = m.T = tunedBody({
        kind: m.kind, hold: '', beat: sideOf(o) < 0 ? 1.2 : 0,
        lively: num(o.lively, 1), weight: num(o.weight, 1) * set.heavy, bounce: num(o.bounce, 1) * set.bounce,
        material: own(COVERS, o.material) ? o.material : m.covered ? coverNow() : 'bare',
        set: Object.assign({}, o.set)
      }, R / (height * HEAD_OF));
      const share = new Float32Array(cells), high = new Float32Array(cells), near = new Float32Array(cells);
      let base = 0, rim = 0, lowest = 1e9;
      has.forEach(([, much, at]) => {
        const x = at[0] / g + middle, y = at[1] / g + middle;
        lowest = min(lowest, at[2]);
        if (much > .03 && much < .3) {
          base += at[2];
          rim++;
        }
        for (let row = max(0, Math.ceil(y - 2)); row <= min(side - 1, y + 2); row++) {
          for (let column = max(0, Math.ceil(x - 2)); column <= min(side - 1, x + 2); column++) {
            const k = exp(-((column - x) ** 2 + (row - y) ** 2) / .8), i = row * side + column;
            near[i] += k;
            share[i] += k * much;
            high[i] += k * at[2];
          }
        }
      });
      base = rim ? base / rim : lowest;
      const tall = max(1, wide / g), loose = (i) => clamp(.5 + (floor(i / side) - middle) / tall / 2);
      for (let i = 0; i < cells; i++) {
        share[i] = near[i] > .02 ? share[i] / near[i] : 0;
        high[i] = near[i] > .02 ? clamp((high[i] / near[i] - base) / g, 0, 2 * R / g) + .5 : .5;
      }
      const d = m.local(down0), pal = m.pal && m.local(unit3(m.pal.centre.map((v, k) => v - o.centre[k])));
      Object.assign(m, { g, side, middle, share, drawn: d });
      m.flesh = fleshOf({
        w: side, h: side, thick: high, open: true, solid: true,
        free: share.map((v) => (v > .02 ? 1 : 0)), hold: share.map((_, i) => 1 - .3 * (loose(i) * 2 - 1)),
        late: share.map((_, i) => T.late * loose(i)), sink: T.sink, hz: T.hz, damp: T.damp, ripple: T.ripple, firm: T.firm,
        most: T.far * R / g, sag: T.sag, drawn: d, pivot: [middle, middle], meets: pal ? [pal[0], pal[1], MEETS] : null
      });
      /* What each place reads: the first of sixteen of the grid, how much of each, all of it times its share of the mass. */
      m.who = Int32Array.from(has, (q) => q[0]);
      m.first = new Int32Array(has.length);
      m.much = new Float32Array(has.length * 16);
      has.forEach(([i, much, at], e) => {
        const [x, y] = [0, 1].map((k) => clamp(at[k] / g + middle, 1, side - 2.001)), left = floor(x), top = floor(y);
        const a = spline(x - left), b = spline(y - top);
        m.first[e] = (top - 1) * side + left - 1;
        /* Beside what is free the grid stands still: it does not count, or a rim would lag behind its own share. */
        let live = 0;
        for (let k = 0; k < 16; k++) if (share[m.first[e] + (k >> 2) * side + (k & 3)] > .02) live += a[k & 3] * b[k >> 2];
        for (let k = 0; k < 16; k++) m.much[e * 16 + k] = a[k & 3] * b[k >> 2] * much * less[i] / max(.3, live);
      });
      m.top = has.reduce((best, q, e) => (q[1] > has[best][1] ? e : best), 0);
      m.at = m.R = m.v = null;
    }
    const forget = (m) => {
      m.at = m.R = m.v = null;
      m.go = [0, 0, 0];
      m.gone = [0, 0, 0, 0, 0, 0];
      m.jolt = [0, 0, 0];
      m.leans = [0, 0, 0];
      m.x = [0, 0, 0];
      m.flesh.reset();
    };

    /* What the bone did in this step, as the mass feels it: it speeds up or slows down, it turns, and weight pulls another way. */
    function carry(m, dt, bones, strikes, gravity) {
      const { o, T, g } = m, b = bones[o.bone] || bones.chest;
      if (!b) return;
      const p = turned3(b.R, o.centre.map((v, k) => v - b.r[k])).map((v, k) => v + b.p[k]);
      const v = m.at ? p.map((k, a) => (k - m.at[a]) / dt) : null;
      if (dt > .4 || (v && Math.hypot(...v) > LEAPS * size1)) forget(m);
      else if (v) {
        const amount = set.amount, spin = m.local(turnBetween(m.R, b.R)).map((k) => k * amount);
        let faster = m.v ? m.local(back3(b.R, v.map((k, a) => k - m.v[a]))) : [0, 0, 0];
        const foot = sideOf(o) > 0 ? strikes.left : sideOf(o) < 0 ? strikes.right : strikes.left || strikes.right;
        if (foot) faster = faster.map((k, a) => k - m.drawn[a] * num(HEELS[m.kind], .05) * size1);
        const top = T.far * o.radius * T.hz * 10, all = Math.hypot(...faster), k = all > 1e-6 ? top * Math.tanh(all / top) / all : 1;
        const felt = [faster[0] * k * T.gain * T.side * amount, faster[1] * k * T.gain * amount, faster[2] * k * T.gain * amount];
        m.jolt = m.rest(felt);
        m.go = m.go.map((s, a) => s + felt[a]);
        const [gx, gy, gz] = m.go.map((s) => s * dt / g);
        [gx, gy, spin[2], gz, spin[0], -spin[1]].forEach((s, a) => { m.gone[a] += s; });
        m.v = v;
      }
      m.at = p;
      m.R = Array.from(b.R);
      const pull = back3(b.R, gravity);
      m.leans = pull.map((k, a) => k - down0[a]);
      m.pull = m.local(pull).map((k, a) => m.drawn[a] + PULL_SEEN * (k - m.drawn[a]));
      m.flesh.step(dt, m.gone, m.pull);
    }
    function step(dt, bones, strikes = {}, gravity = down0) {
      if (!many || !(dt > 0)) return shift;
      build();
      pairs.forEach((c) => c.push(dt));
      masses.forEach((m) => carry(m, dt, bones, strikes, gravity));
      rests = masses.every((m) => m.flesh.rests && !m.flesh.at.some((v) => v)) && !holds.length;
      if (rests && still) return shift;
      before.set(under);
      read();
      pairs.forEach((c) => c.part());
      masses.forEach((m) => {
        const e = m.who[m.top] * 3;
        m.x = [under[e], under[e + 1], under[e + 2]];
      });
      if (worn.length) drape(dt);
      else shift.set(under);
      still = rests && clothRests;
      return shift;
    }
    /* How far every place goes with what lies under it. */
    function read() {
      under.fill(0);
      masses.forEach(({ flesh: { at }, who, first, much, side, g, axes: [x, y, z] }) => {
        for (let e = 0; e < who.length; e++) {
          let a = 0, b = 0, c = 0;
          for (let k = 0, n = e * 16; k < 16; k++, n++) {
            const j = (first[e] + (k >> 2) * side + (k & 3)) * 3;
            a += at[j] * much[n];
            b += at[j + 1] * much[n];
            c += at[j + 2] * much[n];
          }
          const i = who[e] * 3;
          for (let k = 0; k < 3; k++) under[i + k] += (a * x[k] + b * y[k] + c * z[k]) * g;
        }
      });
    }

    /* Two of different parts that can run into each other: near, and with no skin in common. What shares its skin is drawn together by it. */
    function beside3(m, q) {
      const far = Math.hypot(...m.o.centre.map((v, k) => v - q.o.centre[k])), [a, b] = [m.o.radius, q.o.radius];
      if (far < max(a, b) || far > a + b + NEAR * min(a, b)) return false;
      const own1 = new Set(m.has.filter(([, much]) => much > .05).map(([i]) => i));
      return !q.has.some(([i, much]) => much > .05 && own1.has(i));
    }
    /* Two that meet, as in contact.js: rows down the line between them, each with the place of either half that stands out furthest towards
       the other. push: before a step, on the bodies; part: after it, on what is seen. */
    function meet(one, other, shoved) {
      const both = [one, other], e = unit3(other.o.centre.map((v, k) => v - one.o.centre[k]));
      const t = unit3(down0.map((v, k) => v - e[k] * inner3(down0, e)));
      const mid = one.o.centre.map((v, k) => (v + other.o.centre[k]) / 2), R = (one.o.radius + other.o.radius) / 2, rows = [];
      const gone = (i, a) => under[i * 3] * a[0] + under[i * 3 + 1] * a[1] + under[i * 3 + 2] * a[2];
      const seen = both.map((m, n) => m.has.filter(([i, much]) => much > .3 && much > W[i * many + both[1 - n].n]).map(([i, , at]) => {
        const from = spot(i).map((v, k) => v - mid[k]);
        return { i, at, e: inner3(from, e), t: inner3(from, t) };
      }));
      for (let k = 0; k < ROWS; k++) {
        const off = R * .8 * (k / (ROWS - 1) * 2 - 1);
        const out = (n) => (best, q) => (!best || (n ? q.e < best.e : q.e > best.e) ? q : best);
        const rim = seen.map((l, n) => l.filter((q) => abs(q.t - off) < R * .2).reduce(out(n), null));
        if (rim[0] && rim[1]) rows.push({ rim, gap: max(0, rim[1].e - rim[0].e), was: null, now: null });
      }
      const spots = both.map((m, n) => rows.map((r) => {
        const x = r.rim[n].at[0] / m.g + m.middle, y = r.rim[n].at[1] / m.g + m.middle, wide = PUSHED * m.o.radius / m.g, out = [];
        for (let i = 0; i < m.share.length; i++) {
          const much = exp(-((i % m.side - x) ** 2 + (floor(i / m.side) - y) ** 2) / wide / wide);
          if (much > .02) out.push([i, much / ROWS * 2.5]);
        }
        return out;
      }));
      const wide = R * 1.6 / (ROWS - 1), deep = GIVES_WAY * R;
      const gives = both.map((m, n) => rows.map((r) => m.has.map(([i, much]) => {
        const from = spot(i).map((v, k) => v - mid[k]);
        const inwards = (r.rim[n].e - inner3(from, e)) * (n ? -1 : 1), beside = inner3(from, t) - r.rim[n].t;
        return much * exp(-beside * beside / wide / wide / 2) * (1 - smooth(clamp(inwards / deep)));
      })));
      const placeIn = both.map((m) => new Map(m.has.map(([i], k) => [i, k])));
      const come = rows.map((r) => rows.map((_, k) => gives[0][k][placeIn[0].get(r.rim[0].i)] + gives[1][k][placeIn[1].get(r.rim[1].i)]));
      const gapNow = (r) => r.gap + gone(r.rim[1].i, e) - gone(r.rim[0].i, e);
      return {
        gaps: () => rows.map(gapNow),
        push(dt) {
          if (!rows.length || both.every((m) => m.flesh.rests)) return;
          const pushes = [[], []];
          pushesOf(rows, dt, both.map((m) => (2 * PI * m.T.hz) ** 2)).forEach((push, n) => {
            if (!push) return;
            const [across, along] = push;
            both.forEach((m, a) => {
              const [x, y] = m.local(e.map((v, i) => (across * v + along * t[i]) * (a ? 1 : -1) / m.g));
              spots[a][n].forEach(([i, much]) => pushes[a].push([i, x * much, y * much]));
            });
          });
          both.forEach((m, a) => shoved(both, m, pushes[a]));
        },
        part() {
          rows.forEach((r) => { r.now = [gapNow(r), gone(r.rim[1].i, t) - gone(r.rim[0].i, t)]; });
          const need = rows.map((r) => max(0, -r.now[0]));
          if (!need.some((v) => v > 1e-5)) return;
          const much = balanced(need, come);
          both.forEach((m, a) => m.has.forEach(([i], k) => {
            const far = much.reduce((sum, v, n) => sum + v * gives[a][n][k], 0) * (a ? 1 : -1);
            for (let c = 0; c < 3; c++) under[i * 3 + c] += e[c] * far;
          }));
        },
        restart() {
          rows.forEach((r) => { r.was = r.now = null; });
          both.forEach((m) => shoved(both, m, []));
        }
      };
    }

    /* What is worn: dragged along by what is under it, with a weight of its own that this feels; its threads get hardly longer. It slips
       so far and no further, and is never in the flesh. */
    const speed = new Float32Array(count * 3), start = new Float32Array(count * 3);
    const joltAt = masses.map(({ has }) => has.filter(([i]) => inv[i] > 0).map(([i, much]) => [i * 3, much * less[i]]));
    const radius = masses.reduce((sum, m) => sum + m.o.radius, 0) / max(1, many);
    function drape(dt) {
      const K = clothNow(), w0 = 2 * PI * K.hz, stiff = w0 * w0, rub = 2 * K.damp * w0, slide = K.slide * radius;
      const steps = max(1, Math.ceil(min(dt, .4) / CLOTH_FINE - 1e-6)), h = min(dt, .4) / steps, slower = 1 / (1 + h * rub + h * h * stiff);
      const drags = K.weight && !rests ? new Float32Array(count * 3) : null;
      let quick = 0, far = 0;
      for (let i = 0; i < count; i++) if (!(inv[i] > 0)) for (let k = i * 3; k < i * 3 + 3; k++) shift[k] = under[k];
      for (let s = 0; s < steps; s++) {
        const part = (s + 1) / steps;
        start.set(shift);
        masses.forEach((m, n) => joltAt[n].forEach(([i, much]) => {
          for (let k = 0; k < 3; k++) speed[i + k] += much * (m.leans[k] * EARTH * h - m.jolt[k] / steps);
        }));
        worn.forEach((i) => {
          const free = inv[i];
          for (let k = i * 3; k < i * 3 + 3; k++) {
            const goal = before[k] + (under[k] - before[k]) * part, goes = (under[k] - before[k]) / steps / h;
            speed[k] = (speed[k] + h * (stiff * (goal - shift[k]) + rub * goes)) * slower;
            shift[k] += speed[k] * h;
            shift[k] += (goal - shift[k]) * (1 - free);
          }
        });
        for (let turn = 0; turn < THREADS; turn++) pullThreads(turn % 2);
        worn.forEach((i) => {
          const j = i * 3, n = [nor[j], nor[j + 1], nor[j + 2]];
          const off = [0, 1, 2].map((k) => shift[j + k] - before[j + k] - (under[j + k] - before[j + k]) * part);
          const up = inner3(off, n), along = off.map((v, k) => v - up * n[k]), l = Math.hypot(...along), keep = l > slide ? slide / l : 1;
          for (let k = 0; k < 3; k++) {
            if (up < 0 || keep < 1) shift[j + k] += along[k] * (keep - 1) - (up < 0 ? up * n[k] : 0);
            const v = (shift[j + k] - start[j + k]) / h;
            if (drags) drags[j + k] += (stiff * off[k] + rub * (v - (under[j + k] - before[j + k]) / steps / h)) * K.weight / steps;
            speed[j + k] = v;
            quick = max(quick, abs(v));
            far = max(far, abs(off[k]));
          }
        });
      }
      if (drags) masses.forEach((m) => haulOf(m, drags));
      clothRests = rests && quick < .002 * radius && far < .01 * radius;
      if (clothRests) {
        shift.fill(0);
        speed.fill(0);
        masses.forEach((m) => m.flesh.haul(new Float32Array(m.share.length * 2)));
      }
    }
    function pullThreads(back) {
      for (let q = 0; q < D.length; q++) {
        const n = back ? D.length - 1 - q : q, i = E[n * 2], j = E[n * 2 + 1], all = inv[i] + inv[j];
        if (!all) continue;
        const a = i * 3, b = j * 3, x = pos[a] + shift[a] - pos[b] - shift[b], y = pos[a + 1] + shift[a + 1] - pos[b + 1] - shift[b + 1];
        const z = pos[a + 2] + shift[a + 2] - pos[b + 2] - shift[b + 2], l = sqrt(x * x + y * y + z * z) || 1e-9;
        const longer = l - D[n] * (1 + STRETCHES), shorter = l - D[n] * (1 - GATHERS);
        const off = longer > 0 ? longer : shorter < 0 ? shorter * .5 : 0;
        if (!off) continue;
        const k = off / l / all, one = k * inv[i], two = k * inv[j];
        shift[a] -= x * one;
        shift[a + 1] -= y * one;
        shift[a + 2] -= z * one;
        shift[b] += x * two;
        shift[b + 1] += y * two;
        shift[b + 2] += z * two;
      }
    }
    /* The other way: what drags the cloth along feels as much, spread over its grid. */
    function haulOf(m, drags) {
      const { side, share, first, who, axes: [x, y], g } = m;
      const pulls = new Float32Array(side * side * 2), near = new Float32Array(side * side);
      for (let e = 0; e < who.length; e++) {
        if (!(inv[who[e]] > 0)) continue;
        const i = who[e] * 3, d = [drags[i], drags[i + 1], drags[i + 2]], a = inner3(d, x) / g, b = inner3(d, y) / g;
        for (let k = 0; k < 16; k++) {
          const j = first[e] + (k >> 2) * side + (k & 3), much = m.much[e * 16 + k];
          near[j] += much;
          pulls[j * 2] += a * much;
          pulls[j * 2 + 1] += b * much;
        }
      }
      for (let j = 0; j < near.length; j++) {
        const k = near[j] > .05 && share[j] > .02 ? 1 / near[j] : 0;
        pulls[j * 2] *= k;
        pulls[j * 2 + 1] *= k;
      }
      m.flesh.haul(pulls);
    }

    /* A hand: at, a place of the surface at rest, and to, the way it goes. Gives { on, deep(far), move(at), free() }. */
    function touch(kind, at, to, { hard = 1, size } = {}) {
      build();
      const K = own(FIGURE_TOUCHES, kind) ? FIGURE_TOUCHES[kind] : FIGURE_TOUCHES.poke, way1 = unit3(to || [0, 0, -1]), on = [];
      let deep = K.deep * hard * size1, hands = [];
      const wide = (num(size) || K.size * size1), landed = (p) => {
        const hits = [];
        masses.forEach((m) => {
          if (!m.T.reach) return;
          const q = m.local(p.map((v, k) => v - m.o.centre[k])), x = q[0] / m.g + m.middle, y = q[1] / m.g + m.middle;
          const i = round(y) * m.side + round(x), end = m.side - .5;
          if (x >= 0 && y >= 0 && x < end && y < end && abs(q[2]) < m.o.radius * 1.5 && m.share[i] > .15) hits.push([m, [x, y]]);
        });
        return hits;
      };
      const lay = (p) => { hands = landed(p).map(([m, q]) => ({ m, hand: m.flesh.press({ at: q, size: wide / m.g }) })); };
      const pressTo = () => hands.forEach(({ m, hand }) => hand.to(m.local(way1).map((v) => v * deep * REACHES / m.g)));
      landed(at).forEach(([m, q]) => {
        on.push(m.o.name);
        /* As deep as said on a part of middling firmness: how hard follows from how fast it swings back. */
        if (!K.held) m.flesh.hit({ at: q, to: m.local(way1), size: wide / m.g, hard: deep / (m.T.far * m.o.radius) * REACHES });
      });
      let place = at;
      const held = { deep: () => deep, again() { lay(place); pressTo(); } };
      if (K.held && on.length) {
        lay(at);
        pressTo();
        holds.push(held);
      }
      rests = still = false;
      return {
        on,
        deep(far) {
          deep = num(far);
          pressTo();
        },
        move(p) {
          if (!holds.includes(held)) return;
          hands.forEach(({ hand }) => hand.free());
          place = p;
          lay(p);
          pressTo();
        },
        free() {
          hands.forEach(({ hand }) => hand.free());
          hands = [];
          holds = holds.filter((v) => v !== held);
        }
      };
    }
    function restart() {
      masses.forEach(forget);
      pairs.forEach((c) => c.restart());
      [shift, under, before, speed].forEach((l) => l.fill(0));
      rests = still = clothRests = true;
    }
    build();
    return {
      step, touch, set, masses, shift, restart,
      get rests() { return rests && still; },
      get gaps() { return pairs.map((c) => c.gaps()); }
    };
  }

  /* ---- Mending a picture: a hole filled so that nobody sees it ---- */

  const lightOf = (d, i) => d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11, middle = (l) => l.sort((p, q) => p - q)[l.length >> 1] || 0;
  const around4 = (m, i, N) => m[i - 1] || m[i + 1] || m[i - N] || m[i + N];

  /* The hole (1) in f, three numbers a dot, is filled from its rim inwards, as a soap film would. */
  function* film3(f, hole, N) {
    const sum = [0, 0, 0], todo = []; let n = 0; for (let i = 0; i < N * N; i++) if (!hole[i]) { n++; for (let c = 0; c < 3; c++) sum[c] += f[i * 3 + c]; }
    for (let i = 0; i < N * N; i++) if (hole[i]) for (let c = 0; c < 3; c++) f[i * 3 + c] = sum[c] / max(1, n);
    for (let y = 1; y < N - 1; y++) for (let x = 1; x < N - 1; x++) if (hole[y * N + x]) todo.push((y * N + x) * 3);
    for (let go = 0; go < 90; yield go++) for (const i of todo) for (let c = i; c < i + 3; c++) f[c] += 1.9 * ((f[c - 3] + f[c + 3] + f[c - N * 3] + f[c + N * 3]) / 4 - f[c]);
  }

  /* Three numbers a dot, each the mean of the square around it: a row first, then a column. */
  function soft3(f, N, r) {
    let a = f; for (const step of [3, N * 3]) { const b = new Float32Array(a.length); for (let i = 0; i < a.length; i++) { const at = step === 3 ? floor(i / 3) % N : floor(i / 3 / N); let sum = 0, n = 0; for (let v = max(-r, -at); v <= min(r, N - 1 - at); v++) { sum += a[i + v * step]; n++; } b[i] = sum / n; } a = b; } return a;
  }

  /* mend(big, B, bad, hole, N): the hole in the middle N by N dots of the larger square `big` is covered with a piece of the same picture from
     near by, so that hairs, pores and pen strokes go on: a soap film gives the colours, the piece only what is finer. Smooth skin needs only the film. bad marks what
     may be neither copied nor looked at: hair, eyes, brows, nothing. Gives the N by N dots, three numbers each. */
  function* mend(big, B, bad, hole, N, grainy) {
    const off = (B - N) / 2, plain = grainy < 1.85, at = (i) => (floor(i / N) + off) * B + i % N + off, spots = []; for (let i = 0; i < N * N; i += 3) if (hole[i]) spots.push(at(i));
    /* A nose or a brow is no skin to copy: a place with lines stronger than the grain costs more. */
    const lines = new Float32Array(B * B), edges = new Float32Array(B * B); for (let i = B * 4; i < B * B - B * 4; i++) { edges[i] = abs(lightOf(big, i * 4 - 16) - lightOf(big, i * 4 + 16)) + abs(lightOf(big, (i - B * 4) * 4) - lightOf(big, (i + B * 4) * 4)) ; lines[i] = 3 * bad[i] + clamp((edges[i] - 8 - 5 * grainy) / 40); }
    let best = [0, 0], least = Infinity; yield;
    for (let y = -off; y <= off; y += 6, yield) for (let x = -off; x <= off; x += 6) { let n = .1 * spots.length * Math.hypot(x, y) / off; for (const s of spots) { n += lines[s + y * B + x]; if (n > least) break; } if (n < least) { least = n; best = [x, y]; } }
    yield; const move = best[1] * B + best[0], copy = new Float32Array(N * N * 3), poor = new Uint8Array(N * N), out = new Float32Array(N * N * 3), skip = new Uint8Array(N * N);
    for (let i = 0; i < N * N; i++) { const s = at(i), t = s + move; poor[i] = bad[t] || (grainy > 2.6 ? edges[t] > 18 + 6 * grainy : [0, -2, 2, -2 * B, 2 * B].some((v) => edges[t + v] > 16 + 5.5 * grainy)) ? 1 : 0; skip[i] = hole[i] || bad[s] ? 1 : 0; for (let c = 0; c < 3; c++) copy[i * 3 + c] = plain ? 0 : big[t * 4 + c]; }
    for (let i = 0; i < N * N; i++) for (let c = 0; c < 3; c++) out[i * 3 + c] = big[at(i) * 4 + c]; yield; yield* film3(out, skip, N); if (plain) return out;
    yield* film3(copy, poor, N); yield; const broad = soft3(copy, N, 7); yield; for (let i = 0; i < N * N * 3; i++) out[i] = clamp(out[i] + copy[i] - broad[i], 0, 255); return out;
  }

  /* ---- The shut eye of a picture that has none ----
     A square around each eye is read off the picture. The eye and its lashes become a hole, and the hole is mended (patch.js) with skin,
     fur or paper from near by. Across it goes the line of the lashes, in the colour the lashes have. What lies in front of the eye, such as
     a fringe, stays. With a take of shut eyes the square shows that instead. It is the longest work of opening a character, so it is done in
     pieces (pieces.js). */

  const SHUT_REACH = 2.5, SHUT_SIDE = 160;                          // the square: this many half eyes to each side; its dots

  /* shutEyes(eyes, image, size, take, mouth): one sheet with up to four shut eyes, and for each where its line runs, how light its skin is and how large
     the eye is on the picture. mouth, when there is one, is not copied from. take, when there is one: { image, at, lines: [[hang, height, slope] | null] }. */
  function* shutEyes(eyes, image, size, take, mouth) {
    const N = SHUT_SIDE, sheet = canvasOf(N * 2, N * 2), g = sheet.getContext('2d', { willReadFrequently: true }), k = N / (SHUT_REACH * 2);
    /* A picture drawn so that the middle of the eye e is at (x, y) and half the eye is k dots. */
    const look = (g, e, i, at, x, y) => { const [cx, cy, ax, ay] = e.at, w = ax * ax + ay * ay; g.imageSmoothingQuality = 'high'; g.setTransform(k * ax / w, -k * ay / w, k * ay / w, k * ax / w, x - k * (cx * ax + cy * ay) / w, y - k * (cy * ax - cx * ay) / w); g.drawImage(i, ...at); g.setTransform(1, 0, 0, 1, 0, 0); };
    const lines = []; for (const [n, e] of eyes.entries()) {
      yield; const X = n % 2 * N, Y = floor(n / 2) * N, line = take && take.lines[n];
      if (!line) { const made = yield* shutEye(eyes, e, (g, x, y) => look(g, e, image, [0, 0, ...size], x, y), N, k, mouth); g.putImageData(made.picture, X, Y); lines.push(made.line); continue; }
      g.save(); g.beginPath(); g.rect(X, Y, N, N); g.clip(); look(g, e, image, [0, 0, ...size], X + N / 2, Y + N / 2); const was = g.getImageData(X, Y, N, N).data; look(g, e, take.image, take.at, X + N / 2, Y + N / 2); g.restore();
      const got = g.getImageData(X, Y, N, N), t = got.data, q = (i) => (i + .5 - N / 2) / k, other = new Float32Array(N * N); let light = 0, seen = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const i = (y * N + x) * 4; if (abs(q(x)) < .6 && q(y) < line[0] - .3 && q(y) > line[0] - .7) { light += lightOf(t, i); seen++; } other[y * N + x] = abs(t[i] - was[i]) + abs(t[i + 1] - was[i + 1]) + abs(t[i + 2] - was[i + 2]) > 60 ? 1 : 0; }
      /* Round the eye, and further to both sides, to the ends of long lashes, where the take shows something else than the picture. */
      const spread = (o, by) => o.map((v, i) => (v + (o[i - 1] || 0) + (o[i + 1] || 0) + (o[i - N] || 0) + (o[i + N] || 0)) / by), firm = (o, least) => o.map((v) => (v > least ? 1 : 0)); let near = firm(spread(spread(other, 5), 5), .5); for (let r = 0; r < 4; r++) near = firm(spread(near, 1), .5); for (let r = 0; r < 4; r++) near = spread(near, 5);          // single dots are no lash
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) t[(y * N + x) * 4 + 3] = 255 * max(clamp(3.6 - 2 * Math.hypot(q(x), q(y) * 1.1)), clamp(near[y * N + x] * 1.4) * clamp((SHUT_REACH - abs(q(x))) * 6 - .5) * clamp((1.4 - abs(q(y))) * 5));
      g.putImageData(got, X, Y); lines.push(line.concat(light / max(1, seen) / 255, 0, 1, e.up, e.down));
    }
    return { sheet, lines };
  }

  function* shutEye(eyes, e, draw, N, k, mouth) {
    /* The picture around it, twice as far as the lid can reach. In here q() and p() are places in half eyes, i is a dot of the inner square, at(i) the same dot in the outer one. */
    const B = N * 2, off = N / 2, c2 = canvasOf(B, B), g = c2.getContext('2d', { willReadFrequently: true }); draw(g, N, N); const big = g.getImageData(0, 0, B, B).data; yield;
    const q = (v) => (v + .5 - N / 2) / k, p = (v) => (v + .5 - N) / k, at = (i) => (floor(i / N) + off) * B + i % N + off, all = Array.from({ length: N * N }, (_, i) => i);
    const arch = (x) => (abs(x) < 1 ? (1 - x * x) ** .7 : 0), inEye = (x, y, up, down, more, wide = 1) => { const a = arch(x / (wide + more)); return a > 0 && y > -(up + more) * a && y < (down + more) * a; };
    const apart = (s, c) => abs(big[s * 4] - c[0]) + abs(big[s * 4 + 1] - c[1]) + abs(big[s * 4 + 2] - c[2]);

    /* The skin is what lies below the eye: hair, brows and shades come from above and from the sides. Anything of quite another colour, and
       what is much darker, is not skin. A flat drawing says its colour itself. */
    const under = []; for (let y = 0; y < B; y++) for (let x = 0; x < B; x++) if (abs(p(x)) < .8 && p(y) > e.down + .2 && p(y) < e.down + .75 && big[(y * B + x) * 4 + 3] > 200) under.push((y * B + x) * 4);
    const paint = e.lid[3] > 0, usual = (l) => [0, 1, 2].map((c) => middle(l.map((s) => big[s + c]))), wider = []; for (let s = 0; s < B * B; s += 7) if (Math.hypot(p(s % B), p(floor(s / B))) > 1.4 && Math.hypot(p(s % B), p(floor(s / B))) < 2.6 && big[s * 4 + 3] > 200) wider.push(s * 4);
    let skin = paint ? e.lid.slice(0, 3).map((v) => v * 255) : usual(under); if (!paint && lightOf(skin, 0) < lightOf(usual(wider), 0) * .6) skin = usual(wider); const bright = max(1, lightOf(skin, 0));
    yield; const hue = (s) => { const l = max(.05, lightOf(big, s * 4) / bright); return skin.reduce((n, v, c) => n + abs(big[s * 4 + c] / l - v), 0) / bright; }, strange = new Uint8Array(B * B); for (let s = 0; s < B * B; s++) { strange[s] = big[s * 4 + 3] < 128 || (lightOf(big, s * 4) < bright * .36 && (hue(s) > .4 || lightOf(big, s * 4) < bright * .15)) || hue(s) > .8 || (paint && apart(s, skin) > 60) ? 1 : 0; }
    yield; const roughly = (l) => middle(l.map((s) => abs(lightOf(big, s) - lightOf(big, max(0, s - B * 4))))), grainy = max(roughly(under), roughly(wider));

    /* The eye: inside a generous ring, whatever is not skin; beside its corners only the white of it. Hair is told by its colour: what is no skin further out and comes in from there is in
       front of the eye. */
    yield; const top = paint ? .7 : min(.45, max(.28, e.reach * .8)), ring = all.map((i) => { const x = q(i % N), y = q(floor(i / N)); return inEye(x, y > 0 ? y : y * (e.up + .5) / (e.up + top), e.up, e.down, .5) ? 1 : 0; }), core = all.map((i) => (inEye(q(i % N), q(floor(i / N)), e.up, e.down, .1) ? 1 : 0));
    const other = []; if (paint) for (let s = 0; s < B * B; s += 3) if (strange[s] && big[s * 4 + 3] > 200 && lightOf(big, s * 4) > bright * .5 && Math.hypot(p(s % B), p(floor(s / B))) > 1.5) other.push(s * 4);
    yield; const hair = usual(other), front = new Uint8Array(N * N), list = [], hairs = (i) => big[at(i) * 4 + 3] > 127 && lightOf(big, at(i) * 4) > bright * .5 && (paint ? apart(at(i), hair) < 48 : hue(at(i)) > .8), hairy = (i) => hairs(i) && [i - 1, i + 1, i - N, i + N, i - 2, i + 2, i - N * 2, i + N * 2].filter((j) => j >= 0 && j < N * N && hairs(j)).length > 4;
    /* In flat colours the other colour there is most of tells it, elsewhere only another hue (a beak). The dark outline of a strand goes with it. */
    {
      const put = (i) => { if (ring[i] && !core[i] && !front[i] && hairy(i)) { front[i] = 1; list.push(i); } }; all.forEach((i) => { if (i > N && i < N * N - N && !ring[i] && hairy(i)) [i - 1, i + 1, i - N, i + N].forEach(put); }); while (list.length) { const i = list.pop(); [i - 1, i + 1, i - N, i + N].forEach(put); }
      for (let r = 0; r < (paint ? 2 : 0); r++) { const was = front.slice(); all.forEach((i) => { if (!was[i] && ring[i] && !core[i] && i > N && i < N * N - N && around4(was, i, N) && lightOf(big, at(i) * 4) < bright * .75) front[i] = 1; }); }
    }
    yield; const out = new Uint8Array(N * N); { const l = []; for (let i = 0; i < N; i++) l.push(i, N * N - 1 - i, i * N, i * N + N - 1); while (l.length) { const i = l.pop(); if (i < 0 || i >= N * N || out[i] || big[at(i) * 4 + 3] > 127) continue; out[i] = 1; l.push(i - 1, i + 1, i - N, i + N); } }
    yield; const eyeish = all.map((i) => (ring[i] && !front[i] && !out[i] && (strange[at(i)] || apart(at(i), skin) > 50 + 7 * grainy) && (abs(q(i % N)) < 1.12 || (!paint && lightOf(big, at(i) * 4) > bright * .75 && hue(at(i)) > .2)) ? 1 : 0));
    /* Its middle, half its width, how high and how low it really is. */
    yield; const span = [[-1, 1, 1], [1, 1, 1], [-1, 0, e.up], [1, 0, e.down]].map(([way, flat, given]) => { let far = 0; eyeish.forEach((v, i) => { if (!v) return; const a = q(flat ? i % N : floor(i / N)) * way, b = q(flat ? floor(i / N) : i % N); if (abs(b) < .3) far = max(far, a); }); return clamp(far, given * .6, given + .3); }), half = (span[0] + span[1]) / 2, mid = (span[1] - span[0]) / 2;
    yield; let hole = all.map((i) => (!out[i] && !front[i] && (eyeish[i] || inEye(q(i % N) - mid, q(floor(i / N)), span[2], span[3], .08, half)) ? 1 : 0));
    for (let r = 0; r < 4; r++) { yield; const was = hole; hole = was.map((v, i) => (v || (i > N && i < N * N - N && !front[i] && !out[i] && around4(was, i, N) && !(paint && abs(q(i % N)) > 1.05 && lightOf(big, at(i) * 4) < bright * .8)) ? 1 : 0)); }

    /* Skin over it, and none of it from an eye. */
    yield; const bad = strange.slice(); eyes.forEach((o) => { const dx = [o.at[0] - e.at[0], o.at[1] - e.at[1]], w = e.at[2] ** 2 + e.at[3] ** 2, x0 = (dx[0] * e.at[2] + dx[1] * e.at[3]) / w, y0 = (dx[1] * e.at[2] - dx[0] * e.at[3]) / w, s = Math.hypot(o.at[2], o.at[3]) / sqrt(w); for (let i = 0; i < B * B; i++) if (Math.hypot((p(i % B) - x0) / (1.35 * s), (p(floor(i / B)) - y0) / ((max(o.up, o.down) + .35) * s)) < 1) bad[i] = 1; });
    if (mouth) { const l = ['from', 'to', 'top', 'bottom'].map((n) => inFrame(mouth[n], e.at)), side = (c, f, more) => f(...l.map((v) => v[c])) + more, x0 = side(0, min, -.3), x1 = side(0, max, .3), y0 = side(1, min, -.3), y1 = side(1, max, .5); for (let i = 0; i < B * B; i++) { const x = p(i % B), y = p(floor(i / B)); if (x > x0 && x < x1 && y > y0 && y < y1) bad[i] = 1; } }
    for (let r = 0; r < 3; r++) { yield; const was = bad.slice(); for (let i = B; i < B * B - B; i++) if (!was[i] && p(floor(i / B)) < -e.up - .2 && around4(was, i, B)) bad[i] = 1; }       // the soft edge of a brow is brow
    yield; const lid = yield* mend(big, B, bad, hole, N, grainy), picture = g.createImageData(N, N), d = picture.data; all.forEach((i) => { for (let c = 0; c < 3; c++) d[i * 4 + c] = !hole[i] ? big[at(i) * 4 + c] : paint ? skin[c] : lid[i * 3 + c]; });

    /* The lashes: the darkest of what lies along the upper edge of the eye. */
    yield; const edge = all.filter((i) => { const x = q(i % N), y = q(floor(i / N)) + e.up * arch(x); return eyeish[i] && abs(x) < .85 && y > -.22 && y < .12; }).sort((i, j) => lightOf(big, at(i) * 4) - lightOf(big, at(j) * 4)).slice(0, 60), light = all.reduce((n, i) => (hole[i] ? [n[0] + lightOf(d, i * 4), n[1] + 1] : n), [0, 0]), tone = light[0] / max(1, light[1]);
    let lash = [0, 1, 2].map((c) => (edge.length > 20 ? edge.reduce((n, i) => n + big[at(i) * 4 + c], 0) / edge.length : 999)); if (paint) lash = e.lash.map((v) => v * 255); else if (lightOf(lash, 0) > tone * .5) lash = skin.map((v) => v * .36 * tone / bright);
    /* The line lies low in the eye and is flatter than its lower edge; a little shade below it, a little light on the lid above. */
    const tall = span[2] + span[3], hang = max(.12, -span[2] + tall * .74), thick = (paint ? .07 : .034) + tall * .012;
    yield; all.forEach((i) => {
      const x = (q(i % N) - mid) / half; if (abs(x) > 1.1 || !hole[i]) return; const y = q(floor(i / N)) - hang * (1 - min(1, x * x)), end = clamp((1.02 - abs(x)) * 4), shade = paint ? 1 : 1 + .05 * exp(-(((y + tall * .4) / (tall * .22)) ** 2)) - .2 * end * exp(-(((y - .03) / .1) ** 2)), ink = end * clamp((thick * (.3 + .7 * end * (1 - x * x * .6)) - abs(y)) * k * .7 + .5);
      for (let c = 0; c < 3; c++) d[i * 4 + c] = d[i * 4 + c] * shade * (1 - ink) + lash[c] * ink;
    });
    yield; let near = Float32Array.from(hole); for (let r = 0; r < (paint ? 3 : 6); r++) { const was = near.slice(); for (let i = N; i < N * N - N; i++) near[i] = (was[i] * 2 + was[i - 1] + was[i + 1] + was[i - N] + was[i + N]) / 6; }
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

  /* How much skin there is between a drawn mouth and the chin. */
  const underOf = (m, at) => (m && m.chin ? max(0, inFrame(m.chin, at)[1] - inFrame(m.bottom, at)[1]) : 1);

  /* Where all that is drawn of a mouth begins and ends, teeth and lips and all, at eight places from corner to corner: [eight above, eight below], in fours; zeros where nobody said. */
  function drawnIn(m, at) {
    if (!m || !m.above || !m.below) return [[0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 0]]; const a = inFrame(m.from, at), b = inFrame(m.to, at), mid = mixed(a, b, .5), turn = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const all = m.above.concat(m.below).map((p) => { const q = inFrame(p, at), x = q[0] - mid[0], y = q[1] - mid[1]; return y * cos(turn) - x * sin(turn) + mid[1]; }); return [0, 4, 8, 12].map((i) => all.slice(i, i + 4));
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

     Most pictures need little of this, and what a program could do costs time even where it does nothing. So the text is translated in kinds (MODES), and each
     drawing takes the smallest that will do: one picture that is bent; a played frame, a turned head or a flat picture that lies over what is there already,
     each only within its own box; and all of it in one, for takes and for pieces.

     A feature is measured in its own frame: 0 is its middle, 1 is half an eye or half a mouth to the right, y goes down. */

  const EYES = 4, LAYERS = 8, MARKS = 24;                          // as many as the program has room for

  /* How much light and shade show on a soft part where it comes forward or is pressed in (bodies.js). 0: none. */
  const RELIEF = .3;

  const BEND_PLACE = `#version 300 es
in vec2 at; out vec2 spot; uniform mat3 view; uniform vec2 push;
void main() { spot = (view * vec3(at, 1.0)).xy - push; gl_Position = vec4(at.x * 2.0 - 1.0, 1.0 - at.y * 2.0, 0.0, 1.0); }`;

  const MODES = { all: 0, one: 1, frame: 2, side: 3, flat: 4 };
  const BEND_PAINT = `precision highp float;
in vec2 spot; out vec4 ink; uniform vec2 push;
uniform float dot1, alpha;                                          // one dot of the screen, in the units of the picture
uniform int layers; uniform sampler2D picture0, picture1, picture2, picture3, shut, figure; uniform float still;            // figure: white where the person is; still: 1 when there is such a sheet
uniform ivec4 kind[${LAYERS}]; uniform vec4 part;                   // kind: 0 the picture, 1 a face, 2 a mouth; which of the pictures; its group; 1 goes with the face, 2 lies under a mouth. part: how much of a group is seen
uniform sampler2D sheet0, sheet1, sheet2; uniform vec4 cells[6], mixes[3], eyes1, eyes2; uniform vec2 eyesMix, border; uniform float between;      // frames: the mouth (0), the lids (1), a mood (2), two cells of each sheet, how much of each; between: where one eye ends and the other begins
uniform vec4 box[${LAYERS}], how[${LAYERS}];      // where it lies; how: opacity, detail, soft edge, 1 for a head on a cut-out
uniform vec4 head; uniform vec2 level, neck; uniform vec4 pose; uniform vec4 body; uniform vec2 size;
uniform int marks; uniform float reach; uniform vec4 mark[${MARKS}], markGo[${MARKS}];
uniform sampler2D sides; uniform vec4 turnCell, lies; uniform vec2 liesAt;      // the whole figure from another side; and where its soft parts are on the picture (turned.js)
uniform int bones, cut; uniform sampler2D pieces; uniform vec4 pieceAt[${BONES}], pieceFrom[${BONES}];      // from cut on a bone moves a piece that is cut out of the picture and lies on it: where on the picture, and where on the sheet
uniform vec4 bone[${BONES}], boneNow[${BONES}]; uniform vec4 boneMore[${BONES}];      // more: how much further the tip has turned; how wide it is to the other side; where the soft edge ends on either
uniform int softs; uniform highp sampler2D shifts, heights; uniform float relief; uniform highp sampler2D layered; uniform float parted; uniform int dents; uniform vec4 dentAt[${MARKED}], dentIn[${MARKED}], dentWay[${MARKED}]; uniform int rides; uniform vec4 rideNow[${RIDES}], rideGo[${RIDES}];      // where soft regions are now (deform.js), and how much lighter each place of them is for that; relief: 0 when there is none
uniform int eyes; uniform vec4 eyeAt[${EYES * 2}], eyeLid[${EYES * 2}], eyeLook[${EYES * 2}], brow[${EYES * 2}], shutLine[${EYES}], shutSpan[${EYES}];
uniform int lips; uniform vec4 mouthAt[${LAYERS}], ownPlace[${LAYERS}], ownEdge[${LAYERS}], toPlace, toEdge, mouthMore, paint; uniform float seam[${SEAMS}]; uniform vec2 ends; uniform vec4 ownAll[${LAYERS * 4}]; uniform vec3 inside, tongue; uniform vec4 teeth;

vec2 into(vec2 p, vec4 f) { vec2 d = p - f.xy; float w = dot(f.zw, f.zw); return vec2(dot(d, f.zw), dot(d, vec2(-f.w, f.z))) / w; }
vec2 outOf(vec2 q, vec4 f) { return f.xy + q.x * f.zw + q.y * vec2(-f.w, f.z); }
vec2 turned(vec2 q, float a) { float c = cos(a), s = sin(a); return vec2(q.x * c - q.y * s, q.x * s + q.y * c); }
float fades(float from, float to, float v) { return 1.0 - smoothstep(from, to, v); }
/* A frame of a sheet. q: 0 to 1 over the frame. */
vec4 frameOf(int s, vec4 c, vec2 q, float d) { vec2 uv = c.xy + clamp(q, .002, .998) * c.zw; return s == 0 ? textureLod(sheet0, uv, d) : s == 1 ? textureLod(sheet1, uv, d) : textureLod(sheet2, uv, d); }
float grey(vec3 c) { return dot(c, vec3(.3, .59, .11)); }

vec4 seen(int l, vec2 p) {
  vec2 uv = (p - box[l].xy) / box[l].zw; float d = how[l].y;
#if MODE == 1
  const int n = 0;
#else
  int n = kind[l].y;
#endif
  vec4 c = n == 0 ? textureLod(picture0, uv, d) : n == 1 ? textureLod(picture1, uv, d) : n == 2 ? textureLod(picture2, uv, d) : textureLod(picture3, uv, d);
  /* A picture that lies on another one ends where its box does, except where that is the rim of the whole: small it is seen so coarsely that its last row is not clear, and would be drawn on and on.
     That goes only as far as the picture itself: a view that reaches past it shows nothing there. */
  if (n == 0) { vec2 lo = box[l].xy, hi = lo + box[l].zw, at = spot + push; return any(lessThan(p, lo - 1e6 * step(lo, vec2(.5)) * step(0.0, at))) || any(greaterThan(p, hi + 1e6 * step(size - .5, hi) * step(at, size))) ? vec4(0.0) : c; }
  vec2 rim = smoothstep(vec2(0.0), vec2(how[l].z), min(uv, 1.0 - uv)); return c * rim.x * rim.y;
}

/* How much of a point belongs to a bone: nothing at its root, all of it further out, and a soft edge around it. */
float held(vec2 q, float wide, vec4 m) { return smoothstep(-.1, .4, q.x) * (q.y < 0.0 ? fades(wide, m.z, -q.y) : fades(m.y, m.w, q.y)) * fades(1.05, 1.5, q.x); }
vec2 boneBack(vec2 p, int i) {
  vec2 q = into(p, bone[i]); vec4 b = boneNow[i]; float w = held(q, b.w, boneMore[i]); q.x /= 1.0 + b.y * w; return outOf(turned(q, -(b.x + boneMore[i].x * q.x) * w), bone[i]);
}

float lift = 0.0;                                                   // how much lighter the dot is because it has come forward or leans to the light
/* Between the places of the two small sheets it goes on without a kink (cubic B-spline from four looks; Sigg and Hadwiger, GPU Gems 2, 2005), else a line bends at every one of them. */
vec4 layer(vec2 p) { return textureLod(layered, p / size, 0.0); }
vec2 rise(vec2 p, int n) { vec2 e = vec2(3.0, 0.0); return normalize(vec2(layer(p + e.xy)[n] - layer(p - e.xy)[n], layer(p + e.yx)[n] - layer(p - e.yx)[n]) + 1e-5); }
/* What does not bend: stiff pieces lie on top, then what is before the soft parts, then these, then what is behind them. go: where the soft part would be looked
   up. A place whose source lies under something else takes the nearest that does not, so an arm or a waistband is never drawn out; but the outline of the soft part (the 7 dots along what is
   behind it) stays its own where a hand touches it. */
vec2 parts(vec2 p, vec2 go) {
  for (int i = 0; i < rides; i++) { vec4 r = rideNow[i]; vec2 q = r.xy + turned(p - r.xy - rideGo[i].xy, -r.z); if (layer(q).z < 0.0 && int(texelFetch(layered, ivec2(clamp(q / size, 0.0, .9999) * vec2(textureSize(layered, 0))), 0).w + .5) == i + 1) { lift = 0.0; return q; } }
  vec4 here = layer(p); if (here.x < 0.0) { lift = 0.0; return here.z < 3.0 ? p + rise(p, 2) * (3.0 - here.z) : p; }
  vec4 there = layer(go); if (there.y < 0.0) { lift = 0.0; return here.y < 0.0 ? p : p - rise(p, 1) * (here.y + 3.0); }
  for (int i = 0; i < 2; i++) { if (there.x < 0.0 && there.y > 7.0) { go += rise(go, 0) * (3.0 - there.x); there = layer(go); } if (there.z < 0.0) { go += rise(go, 2) * (3.0 - there.z); there = layer(go); } }
  return go;
}
/* The shade of a touch: one soft shade where the surface is pressed in, a little to the side the light comes from (above), as deep as the dent is now and gone with
   it. The dent itself is in the shifts. It stays in the part, and on what it was laid on: from cloth to skin it does not go. */
float shade(int l, vec2 p, vec4 got) {
  float all = 0.0; vec3 c = got.rgb / max(dot(got.rgb, vec3(1.0)), .02);
  for (int i = 0; i < dents; i++) {
    vec2 d = p - dentAt[i].xy + vec2(.1, .28) * dentAt[i].z, o = p - dentIn[i].xy; float r = dentAt[i].z, a = min(dentAt[i].w, 1.0) * (1.0 - smoothstep(.2, 1.7, length(d) / r)) * (1.0 - smoothstep(.8, 1.0, length(vec2(dot(o, dentWay[i].xy), dot(o, dentWay[i].zw))))); if (a < .01) continue;
    vec3 m = seen(l, dentAt[i].xy).rgb; float lit = dot(m, vec3(1.0)); all += a * mix(1.0, 1.0 - smoothstep(.05, .12, distance(c, m / max(lit, .02))), smoothstep(.25, .6, lit));
  }
  return min(all, 1.0);
}
vec2 softBack(vec2 p) {
  lift = 0.0; if (softs == 0) return p; vec2 uv = clamp(p / size, 0.0, 1.0); if (relief == 0.0) return p - textureLod(shifts, uv, 0.0).rg;
  vec2 all = vec2(textureSize(shifts, 0)), q = uv * all - .5, f = fract(q), i = q - f, g = 1.0 - f, a = g * g * g / 6.0, b = (4.0 - 6.0 * f * f + 3.0 * f * f * f) / 6.0, d = f * f * f / 6.0, c = 1.0 - a - b - d, s = a + b, t = c + d;
  vec4 o = vec4(i - .5 + b / s, i + 1.5 + d / t) / all.xyxy; vec2 go = (textureLod(shifts, o.xy, 0.0).rg * s.x + textureLod(shifts, o.zy, 0.0).rg * t.x) * s.y + (textureLod(shifts, o.xw, 0.0).rg * s.x + textureLod(shifts, o.zw, 0.0).rg * t.x) * t.y;
  lift = clamp(((textureLod(heights, o.xy, 0.0).r * s.x + textureLod(heights, o.zy, 0.0).r * t.x) * s.y + (textureLod(heights, o.xw, 0.0).r * s.x + textureLod(heights, o.zw, 0.0).r * t.x) * t.y) * relief, -.5, .5); return parted > .5 ? parts(p, p - go) : p - go;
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
uniform vec4 grin;                                                  // the box of all that is drawn of the resting mouth, when that is more than its lips
uniform float words;                                                // 1 while the words have the mouth and the chin, and a mood only the rest
float bare, lipsOnly, moves;                                                        // how much of a dot belongs to the person: the room behind stands still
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

/* The upper and the lower edge of all that is drawn of a layer's mouth, at x from corner to corner. */
vec2 edgeAt(int l, float x) { float s = acos(clamp(-x, -1.0, 1.0)) / 3.14159265 * 7.0; int i = int(clamp(floor(s), 0.0, 6.0)), a = l * 4; float x0 = -cos(float(i) * .44879895), x1 = -cos(float(i + 1) * .44879895); return mix(vec2(ownAll[a + i / 4][i % 4], ownAll[a + 2 + i / 4][i % 4]), vec2(ownAll[a + (i + 1) / 4][(i + 1) % 4], ownAll[a + 2 + (i + 1) / 4][(i + 1) % 4]), clamp((x - x0) / (x1 - x0), 0.0, 1.0)); }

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
vec2 drawnOn;                                                        // not zero where one row of skin is shown over a whole strip: the step to the next row that would do as well
vec2 mouthBack(vec2 p, int l, out float gap, out vec4 hole) {
  drawnOn = vec2(0.0); gap = 0.0; lipsOnly = 0.0; hole = vec4(inside, 0.0); float rows = 0.0; vec2 q = into(p, mouthAt[l]); if (abs(q.x) > 3.4 || q.y < -2.6 || q.y > 5.5) return p;
  vec4 own = ownEdge[l], oP = ownPlace[l]; float nose = mouthMore.y, chin = max(.3, own.w - own.x - own.z), soft = dot1 / length(mouthAt[l].zw);
  float wide = max(mouthMore.w, max(oP.w, toPlace.w) + .3), low = fades(chin * .3, chin * .95, q.y) * fades(.15, max(.4, nose * .6), -q.y), near = fades(1.0, wide, abs(q.x)) * low;
  vec2 u = turned(q - vec2(toPlace.x, 0.0), -toPlace.z); float side = abs(u.x), x = u.x / toPlace.w;
  float tips = near * smoothstep(.25, 1.05, abs(x)) * fades(1.0, 2.0, abs(x)); u.y += toPlace.y * tips;
  /* The cheeks give the width: all of it at the corners, less and less towards the outline of the head, which stays; it comes nearer below the mouth. */
  float jaw = mix(1.0, fades(0.0, chin * .55, q.y), smoothstep(toPlace.w, toPlace.w + .6, side));
  u.x += sign(u.x) * (oP.w - toPlace.w) * min(side / toPlace.w, clamp((wide - side) / (wide - toPlace.w), 0.0, 1.0)) * low * jaw;
  float t = clamp(x, -1.0, 1.0), bow = 1.0 - t * t, v = clamp((2.0 * t + ends.x - ends.y) / (ends.x + ends.y), -1.0, 1.0), arch = pow(1.0 - v * v, .56);
  float s = seamAt(t) * fades(1.0, 1.5, abs(x)), mine = own.x * bow + ((kind[l].x == 0 && kind[l].w == 0) || (kind[l].x == 2 && how[l].w > 0.0) ? s : 0.0), now = toEdge.x * bow + s * mouthMore.x, up0 = mine - own.y * arch, down0 = mine + own.z * arch, up = now - toEdge.y * arch, down = now + toEdge.z * arch, tipAt = 1.0;
  /* All that is drawn of a mouth, known from top to bottom, closes as one piece along its own outline: under a plain curve its deep corners would stay, as a second mouth. */
  float part = (toEdge.y + toEdge.z) / max(.02, own.y + own.z); bool whole1 = ownAll[l * 4 + 2].x != 0.0 && own.y + own.z > .06 && (kind[l].x > 1 || part < 1.0);
  if (whole1) { x = u.x / oP.w; vec2 e = edgeAt(l, x) + oP.y * tips; float tall = e.y - e.x; part = max(part, .1 / max(.1, tall)); tipAt = 1.05; arch = fades(1.0, tipAt, abs(x)); up0 = mine + (e.x - mine) * arch; down0 = mine + (e.y - mine) * arch; up = now + (e.x - mine) * part * arch; down = now + (e.y - mine) * part * arch; }
  /* The lips and a little around them, up to the smile lines: all that a picture of the mouth may show. */
  lipsOnly = how[l].w < 0.0 ? 1.0 : fades(.3, .95, max(max(how[l].w > 0.0 ? (side - toPlace.w * .9) / .16 : (side - toPlace.w) / .4, (up - u.y) / .48), (u.y - down) / .55));
  /* Around such a mouth the face stays: what it uncovers is the skin right beside it. Between the lip and the chin all of the skin gives alike, so that a mole there keeps its shape. */
  if (whole1 && u.y <= up) { float to = up0 - (up - u.y) * .03; if (u.y > to) { u.y = to; rows = -.02; } }
  else if (whole1 && (u.y >= down || abs(x) >= tipAt)) { float under = max(0.0, u.y - down); float to = down0 + under * .03; u.y = u.y - (toEdge.w - own.w) * exp(-x * x / (3.4 * clamp(mouthMore.w - 1.0, .4, 1.0))) * clamp(under / chin, 0.0, 1.0) * fades(chin * .75, chin * 2.1 + abs(toEdge.w - own.w), under); if (u.y < to) { u.y = to; rows = .05 * (how[l].w < 0.0 ? -how[l].w : 1.0); } }
  else if (u.y <= up) { float d = up - u.y; d -= d * .3 * mouthMore.z * fades(.05, .6, d) * arch; u.y = min(up - d + (up0 - up) * fades(0.0, nose * .8, d), up0 - d * .03); }          // never back into the mouth: a wide one that closes far would show its lips a second time
  else if (u.y >= down || abs(x) >= tipAt) {
    float under = max(0.0, u.y - down), go = mix(down - down0, (toEdge.w - own.w) * exp(-x * x / (3.4 * clamp(mouthMore.w - 1.0, .4, 1.0))), clamp((under - min(.1, chin * .15)) / (chin * .8), 0.0, 1.0)) * fades(chin * .75, chin * 2.1 + abs(toEdge.w - own.w), under);
    under -= under * .3 * mouthMore.z * fades(.05, .6, under) * arch; u.y = max(down + under - go, down0 + under * .03);
  } else {
    float room = down - up, real = down0 - up0, y = u.y - up, deep = toEdge.y + toEdge.z;
    gap = smoothstep(0.0, soft * 1.5, min(y, room - y)) * smoothstep(0.0, soft * 2.0, 1.0 - abs(v));
    if (whole1) { u.y = up0 + y * real / max(room, .001); gap = 0.0; }
    else if (own.y + own.z > .06) {
      /* The picture shows this mouth open: its upper half goes with the upper lip, its lower half with the lower one. */
      if (room < .07 && real > .1) u.y = y < room * .5 ? up0 - soft : down0 + soft;
      else if (kind[l].x > 0 || kind[l].w > 0 || room <= real) { u.y = room > real ? up0 + y * real / room : mix(up0 + y, down0 - (room - y), smoothstep(.3, .8, y / max(room, .001))); gap = 0.0; }
      else { u.y = min(up0 + y, down0); gap *= smoothstep(real * .8, real, y); hole.rgb = mouthful(v, y, room, deep); }
    } else if (kind[l].x > 1 || kind[l].w > 1) { u.y = up0 + y * real / max(room, .001); gap = 0.0; }
    else { u.y = y < room * .5 ? up0 - soft : down0 + soft; hole = vec4(mouthful(v, y, room, deep), .75 * fades(0.0, .055, min(y, room - y))); }        // a: the lip rolls in here
  }
  u.y -= oP.y * tips; float turn1 = mix(toPlace.z, oP.z, near); vec2 mid1 = vec2(mix(toPlace.x, oP.x, near), 0.0), at1 = outOf(turned(u, turn1) + mid1, mouthAt[l]); if (rows != 0.0) drawnOn = outOf(turned(u + vec2(0.0, rows), turn1) + mid1, mouthAt[l]) - at1; return at1;
}

#if MODE == 0 || MODE == 3
/* The figure as it is drawn from another side, whole. What is soft on it is looked up where it lies on the picture, and goes as far as it goes there. */
vec4 sided(vec2 p, int l) {
#if SOFT
  if (softs == 1) { mat2 to = mat2(lies.xy, lies.zw); vec2 q = to * p + liesAt; p += inverse(to) * (softBack(q) - q); }
#endif
  vec2 uv = (p - box[l].xy) / box[l].zw, at = (spot + push) / size; if (any(lessThan(max(uv, at), vec2(0.0))) || any(greaterThan(min(uv, at), vec2(1.0)))) return vec4(0.0);
  vec4 got = textureLod(sides, turnCell.xy + clamp(uv, .002, .998) * turnCell.zw, how[l].y);
#if SOFT
  if (lift != 0.0) got.rgb = pow(clamp(got.rgb / max(got.a, .001), 0.0, 1.0), vec3(1.0 - lift)) * got.a;
#endif
  return got;
}
#endif
#if MODE == 4
void main() {
  vec2 q = (spot - box[0].xy) / box[0].zw, d = min(q, 1.0 - q) * box[0].zw / dot1;
  ink = textureLod(picture0, turnCell.xy + clamp(q, how[0].zw, 1.0 - how[0].zw) * turnCell.zw, how[0].y) * clamp(min(d.x, d.y) + .5, 0.0, 1.0) * alpha;
}
#elif MODE == 3
void main() { ink = sided(headBack(spot), 0) * alpha; }
#else
void main() {
  moves = mix(1.0, textureLod(figure, spot / size, 0.0).r, still); vec2 posed = mix(spot, headBack(spot), moves); vec4 whole = vec4(0.0); ink = vec4(0.0); float share = 1.0;
#if MODE == 0
  for (int l = 0; l < layers; l++) {
    ivec4 k = kind[l]; int g = k.w == 1 ? 1 : 0;
#elif MODE == 1
  for (int l = 0; l < 1; l++) {
    const ivec4 k = ivec4(0); const int g = 0;
#else
  for (int l = 0; l < 1; l++) {
    ivec4 k = kind[0]; const int g = 0;
#endif
#if MODE == 0
    if (l > 0 && k.z != kind[l - 1].z) { whole = mix(whole, ink, share); ink = vec4(0.0); share = part[k.z]; }
    vec2 p = glide(posed, g);
#else
    vec2 p = posed;
#endif
    float gap; vec4 hole; over = vec4(0.0); if (l == 0) bare = 0.0;
    if (g == 1) { vec2 was = glide(posed, 0), b = was; for (int i = 0; i < cut; i++) b = boneBack(b, i); p += b - was; } else for (int i = 0; i < cut; i++) p = boneBack(p, i);
#if SOFT
    p = softBack(p);
#endif
#if MODE == 0
    if (k.x == 7) { ink = sided(glide(headBack(spot), 0), l); continue; }
    if (k.x == 6) {
      for (int i = cut; i < bones; i++) {
        vec2 q = into(glide(headBack(spot), 0), bone[i]); vec4 b = boneNow[i], m = boneMore[i]; float w = smoothstep(-.02, .4, q.x); q.x /= 1.0 + b.y * w; q = turned(q, -(b.x + m.x * min(q.x, 1.3)) * w); vec4 on = pieceAt[i]; vec2 s = (outOf(q, bone[i]) - on.xy) / on.zw;
        /* What the edge of the picture cuts off goes on as it is there, down to that edge. */
        if (on.y + on.w > size.y - 1.5 && spot.y + push.y <= size.y && s.y > .985 && s.y < 1.4) s.y = .985; if (min(s.x, s.y) < 0.0 || max(s.x, s.y) > 1.0) continue; vec4 f = textureLod(pieces, pieceFrom[i].xy + s * pieceFrom[i].zw, how[l].y); ink = ink * (1.0 - f.a) + f;
      }
      continue;
    }
#endif
#if MODE != 1
    if (k.x > 2) {
      /* Pictures that are played: they go with the head and its brows, and are not bent beyond that. */
      int s = k.x - 3; if (s != 0) for (int i = 0; i < eyes; i++) p = eyeBack(p, 0, i);
      vec2 q = (p - box[l].xy) / box[l].zw; if (q.x < 0.0 || q.y < 0.0 || q.x > 1.0 || q.y > 1.0) continue;
      vec4 a = frameOf(s, cells[s * 2], q, how[l].y) * mixes[s].x, b = frameOf(s, cells[s * 2 + 1], q, how[l].y) * mixes[s].y, f = s != 1 ? a + b : p.x < between ? a : b;
      vec2 m = into(posed, mouthAt[0]); if (s == 2) f = mix(f, frameOf(s, eyes1, q, how[l].y) * eyesMix.x + frameOf(s, eyes2, q, how[l].y) * eyesMix.y, smoothstep(border.x, border.y, -m.y));
      if (s == 2 && words > 0.0) { f *= 1.0 - words * smoothstep(-.85, -.4, m.y) * fades(1.25, 1.9, abs(m.x)); } ink = ink * (1.0 - f.a) + f; continue;
    }
#endif
#if MODE != 2
    if (k.x < 2) for (int i = 0; i < eyes; i++) p = eyeBack(p, g, i);
    if (lips > 0) p = mouthBack(p, l, gap, hole); else gap = 0.0;
#if MODE == 0
    /* Where the picture below shows a part of a wide drawn grin, a picture of another mouth shows its skin there, or the ends of the grin would stand beside it. */
    if (k.x == 0 && grin.z > 0.0) { vec2 out1 = max(grin.xy - p, p - grin.xy - grin.zw) / grin.z; bare = fades(.02, .08, max(out1.x, out1.y)); }
#endif
    vec4 got = seen(l, p);
    /* A mole or a short line that lies in that row would run down as a drip: of four rows close by, the second lightest. */
    if (lips > 0 && drawnOn != vec2(0.0)) { vec4 a = got, b = seen(l, p + drawnOn), c = seen(l, p + drawnOn * 2.0), d = seen(l, p + drawnOn * 3.0), t; if (grey(a.rgb) < grey(b.rgb)) { t = a; a = b; b = t; } if (grey(c.rgb) < grey(d.rgb)) { t = c; c = d; d = t; } if (grey(a.rgb) < grey(c.rgb)) { t = a; a = c; c = t; t = b; b = d; d = t; } got = grey(b.rgb) > grey(c.rgb) ? b : c; }
    if (k.x < 2 && lift != 0.0) got.rgb = pow(clamp(got.rgb / max(got.a, .001), 0.0, 1.0), vec3(1.0 - lift)) * got.a;          // as a gamma, so shade on skin stays warm
#if SOFT
    if (k.x < 2 && dents > 0) got.rgb *= mix(vec3(1.0), .72 + .17 * got.rgb, shade(l, p, got));          // the shade a colour has in drawings: what it has least of goes first
#endif
    if (k.x == 2) got *= max(lipsOnly, bare); float mood = 1.0;
    if (g == 1 && words > 0.0) { vec2 m = into(posed, mouthAt[0]); mood = 1.0 - words * smoothstep(-.85, -.4, m.y) * fades(1.25, 1.9, abs(m.x)); got *= mood; } got = vec4(over.rgb * over.a, over.a) + got * (1.0 - over.a);
    if (k.x == 0) gap *= 1.0 - drawn; got.rgb = mix(got.rgb, mix(hole.rgb * got.a, got.rgb * .5, hole.a), gap);
    float cover = k.x == 0 ? mood : got.a; if (k.x == 1 && how[l].w > 0.0) { vec2 uv = (p - box[l].xy) / box[l].zw, r = smoothstep(vec2(-.25), vec2(-.15), min(uv, 1.0 - uv)); cover = max(cover, r.x * r.y * fades(neck.y - head.w * .5, neck.y, p.y)); }
    ink = ink * (1.0 - cover * how[l].x) + got * how[l].x;
#endif
  }
  ink = mix(whole, ink, share) * alpha;
}
#endif`;

  /* ---- A picture that moves: the face on it is bent, and nothing is cut out or drawn over ----
     An `art` with a `face` says where the eyes, the mouth and the chin are on its picture. This file works out the numbers of a moment
     and hands them to the program in paint.js. */

  /* One hidden canvas draws every face on the page; a browser gives only a few of these. */
  let bench = null;
  /* side: as large as the first who asks needs it. Making it larger later waits for the card, with the whole page. */
  function bender(side = 16) {
    if (bench && !bench.gl.isContextLost()) return bench; if (bench && bench.waits) return null;
    const canvas = canvasOf(side, side), gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false }); if (!gl) throw flaw('canvas', 'this browser cannot move a picture');
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const mine = bench = { canvas, gl, programs: new Map(), used: null, skins: new WeakMap(), waits: false };
    /* The browser may take the graphics card away for a while: then faces stand still, and go on when it is back. */
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); mine.waits = true; }); canvas.addEventListener('webglcontextrestored', () => { if (bench === mine) bench = null; });
    return mine;
  }
  const UNITS = ['picture0', 'picture1', 'picture2', 'picture3', 'shut', 'figure', 'sheet0', 'sheet1', 'sheet2', 'pieces', 'sides', 'shifts', 'heights', 'layered'];
  /* One kind of the program (MODES in paint.js), with soft parts or without. Asking for it starts its translation; it is waited for when it is first used. */
  function programOf(b, mode, soft) {
    const key = mode + (soft ? 's' : ''); let p = b.programs.get(key); if (p) return p; const { gl } = b, head = '#version 300 es\n#define MODE ' + MODES[mode] + '\n#define SOFT ' + (soft ? 1 : 0) + '\n';
    const compile = (type, text) => { const s = gl.createShader(type); gl.shaderSource(s, text); gl.compileShader(s); gl.attachShader(p.program, s); return s; };
    p = { program: gl.createProgram(), fields: null, tried: false }; p.both = [compile(gl.VERTEX_SHADER, BEND_PLACE), compile(gl.FRAGMENT_SHADER, head + BEND_PAINT)]; gl.bindAttribLocation(p.program, 0, 'at'); gl.linkProgram(p.program); b.programs.set(key, p); return p;
  }
  /* Its settings, each with what it was given last: only what is new goes to the card. */
  function takeUp(b, p) {
    const { gl } = b; if (!p.fields) {
      if (!gl.getProgramParameter(p.program, gl.LINK_STATUS) && !gl.isContextLost()) throw flaw('canvas', 'the face program: ' + (p.both.map((s) => gl.getShaderInfoLog(s)).find(Boolean) || gl.getProgramInfoLog(p.program))); gl.useProgram(p.program); b.used = p; p.fields = [];
      const kinds = { [gl.FLOAT]: [1, '1fv'], [gl.FLOAT_VEC2]: [2, '2fv'], [gl.FLOAT_VEC3]: [3, '3fv'], [gl.FLOAT_VEC4]: [4, '4fv'], [gl.INT]: [1, '1iv'], [gl.INT_VEC4]: [4, '4iv'], [gl.FLOAT_MAT3]: [9, 'Matrix3fv'] };
      for (let i = 0, n = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS) || 0; i < n; i++) {
        const info = gl.getActiveUniform(p.program, i), name = info.name.replace('[0]', ''), at = gl.getUniformLocation(p.program, info.name), kind = kinds[info.type]; if (!kind) { gl.uniform1i(at, UNITS.indexOf(name)); continue; }
        const room = () => new (kind[1].endsWith('iv') ? Int32Array : Float32Array)(kind[0] * info.size); p.fields.push({ name, at, wide: kind[0], rows: info.name !== name ? info.size : 0, how: 'uniform' + kind[1], now: room(), next: room(), given: false });
      }
    }
    if (b.used !== p) { gl.useProgram(p.program); b.used = p; } return p;
  }
  function tell(b, p, values) {
    const { gl } = b; takeUp(b, p).fields.forEach((f) => {
      const v = values[f.name], to = f.next; if (v === undefined) return; if (f.rows && f.wide > 1) for (let r = 0, k = 0; r < f.rows; r++) for (let c = 0, row = v[r]; c < f.wide; c++) to[k++] = (row && row[c]) || 0; else for (let k = 0; k < to.length; k++) to[k] = v[k] || 0;
      let same = f.given; for (let k = 0; same && k < to.length; k++) same = to[k] === f.now[k]; if (same) return; f.given = true; f.next = f.now; f.now = to; if (f.wide === 9) gl[f.how](f.at, false, to); else gl[f.how](f.at, to);
    });
  }
  /* The kinds a package will need: the small ones for what it has, and all in one for takes and pieces. */
  const kindsFor = (rig) => rig.parts.flatMap((p) => Object.values(p.arts)).flatMap((a) => { const f = a.face, s = f && !!(f.soft && f.soft.length), T = f && f.takes; return f ? [['one', s]].concat(f.strips && Object.keys(f.strips).some((k) => k !== 'turn') ? [['frame', s]] : [], f.strips && f.strips.turn ? [['side', s]] : [], f.pieces || [T.mouth, T.looks, T.turns].some((x) => Object.keys(x).length) ? [['all', s]] : []) : a.image ? [['flat', false]] : []; });
  /* Until the card has done what it was given: asked now and then, never waited for with the page. */
  async function taken(b, until = global.performance.now() + 15000) {
    const { gl } = b, done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush();
    while (done && b === bench && !gl.isContextLost() && global.performance.now() < until && gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED) await new Promise((ok) => global.setTimeout(ok, 4)); gl.deleteSync(done);
  }
  /* The first ordinary canvas of a page has the browser ask the card for a place of its own, and behind a program that is being translated that takes as long as the
     program does. So one is drawn on and read before any program is handed over. */
  let firstCanvas = null;
  async function canvasFirst() {
    try { const from = canvasOf(8, 8); from.getContext('2d').fillRect(0, 0, 8, 8); const g = canvasOf(8, 8).getContext('2d', { willReadFrequently: true }), bit = await global.createImageBitmap(from); g.drawImage(bit, 0, 0); g.getImageData(0, 0, 1, 1); bit.close(); } catch (e) { /* then it is asked for later */ }
  }
  /* The program is long, and a graphics card may take seconds to translate it, once. Whoever asks for it before it is done waits with the whole page; so
     it is asked for when it is done, and drawn with once where nobody sees it, which is when some cards do the rest. */
  async function benched(kinds = [], side = 16) {
    await (firstCanvas = firstCanvas || canvasFirst());
    const b = bender(side); if (!b) return; const { gl } = b, wait = () => new Promise((ok) => global.setTimeout(ok, 8)), until = global.performance.now() + 15000, on = () => b === bench && !gl.isContextLost() && global.performance.now() < until, far = gl.getExtension('KHR_parallel_shader_compile');
    kinds.forEach(([mode, soft]) => programOf(b, mode, soft)); const due = [...b.programs.values()].filter((p) => !p.tried); if (!due.length) return;
    for (const p of due) { while (far && on() && !gl.getProgramParameter(p.program, far.COMPLETION_STATUS_KHR)) await wait(); if (b !== bench || gl.isContextLost()) return; if (p.tried) continue; p.tried = true; takeUp(b, p); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 1, 1); gl.viewport(0, 0, 1, 1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
await taken(b, until);
  }

  /* An empty sheet on the card, W dots wide, on which pictures are laid, bottom first; show() brings it to the page in one go, and only as much of it as was
     drawn on. null while the card is away. */
  function easel(W) {
    const b = bender(); if (!b) return null; const { gl, canvas } = b, seen = [W, W, 0, 0]; if (canvas.width < W) canvas.width = canvas.height = W;
    gl.viewport(0, canvas.height - W, W, W); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, canvas.height - W, W, W); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.enable(gl.BLEND);
    const sheet = {
      b, W, empty: true,
      /* One layer within box: a rectangle in the units of its picture, which base puts on the sheet, with this much room around it. */
      lay(p, values, base, box, room) {
        const xs = [], ys = []; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([i, j]) => { const x = box[0] - room + i * (box[2] + 2 * room), y = box[1] - room + j * (box[3] + 2 * room); xs.push(base[0] * x + base[2] * y + base[4]); ys.push(base[1] * x + base[3] * y + base[5]); });
        const x0 = max(0, floor(min(...xs)) - 1), y0 = max(0, floor(min(...ys)) - 1), x1 = min(W, Math.ceil(max(...xs)) + 1), y1 = min(W, Math.ceil(max(...ys)) + 1); if (!(x1 > x0 && y1 > y0)) return;
        sheet.empty = false; [seen[0], seen[1], seen[2], seen[3]] = [min(seen[0], x0), min(seen[1], y0), max(seen[2], x1), max(seen[3], y1)]; tell(b, p, values); gl.scissor(x0, canvas.height - y1, x1 - x0, y1 - y0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      },
      /* A picture as it is, or a piece of it (crop), at a place of the package. */
      flat(image, at, crop, base, alpha) {
        const w = image.naturalWidth || image.width, high = image.naturalHeight || image.height, c = crop || [0, 0, w, high], dot = 1 / sqrt(abs(base[0] * base[3] - base[1] * base[2]) || 1), deep = max(0, Math.log2(dot * c[2] / at[2])), half = .5 * 2 ** deep; skinOf(b, 0, image);
        sheet.lay(programOf(b, 'flat', false), { view: viewOf(base, W), push: [0, 0], box: [at], dot1: [dot], alpha: [alpha], turnCell: [c[0] / w, c[1] / high, c[2] / w, c[3] / high], how: [[1, deep, min(.5, half / c[2]), min(.5, half / c[3])]] }, base, at, 0);
      },
      show(ctx, alpha) { if (sheet.empty) return; const [x, y, x1, y1] = seen; ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = alpha; ctx.drawImage(canvas, x, y, x1 - x, y1 - y, x, y, x1 - x, y1 - y); ctx.restore(); }
    };
    return sheet;
  }
  /* Where on a picture the corners of the sheet are, when base puts the picture on it. */
  function viewOf(base, W) { const det = base[0] * base[3] - base[1] * base[2], i = [base[3] / det, -base[1] / det, -base[2] / det, base[0] / det], back = (x, y) => [i[0] * (x - base[4]) + i[2] * (y - base[5]), i[1] * (x - base[4]) + i[3] * (y - base[5])], o = back(0, 0), x = back(W, 0), y = back(0, W); return [x[0] - o[0], x[1] - o[1], 0, y[0] - o[0], y[1] - o[1], 0, o[0], o[1], 1]; }
  /* About how far a map of shifts goes at most: it is smooth, so every eighth place of every eighth row says it. */
  const farthest = ({ width, height, data }) => { let most = 0; for (let y = 4; y < height; y += 8) for (let x = 4, i = (y * width + x) * 2; x < width; x += 8, i += 16) most = max(most, abs(data[i]), abs(data[i + 1])); return most; };
  /* The part of a cut-out where there is anything, as shares of it. */
  function filled(image) {
    const n = 64, g = canvasOf(n, n).getContext('2d', { willReadFrequently: true }); g.drawImage(image, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data; let x0 = n, y0 = n, x1 = 0, y1 = 0; for (let i = 0; i < n * n; i++) if (d[i * 4 + 3]) { const x = i % n, y = floor(i / n); x0 = min(x0, x); y0 = min(y0, y); x1 = max(x1, x + 1); y1 = max(y1, y + 1); }
    return x1 ? [max(0, x0 - 1) / n, max(0, y0 - 1) / n, min(n, x1 + 1) / n, min(n, y1 + 1) / n] : [0, 0, 1, 1];
  }
  /* A picture is unpacked by the first who reads its dots, with the whole page waiting: up to a second for a large one. So it is unpacked beside the page while a
     character opens, and read from there until its first blink is ready. What does not work here is read from the picture itself. */
  const UNPACKED = new WeakMap(), openedAs = (image) => UNPACKED.get(image) || image;
  async function unpackFirst(image) {
    if (UNPACKED.has(image) || !global.createImageBitmap) return;
    try { const url = new URL(image.src); if (url.protocol !== 'data:' && url.origin !== global.location.origin) return; const map = await global.createImageBitmap(await blobOf(image.src), { premultiplyAlpha: 'premultiply' }); if (map.width === image.naturalWidth && map.height === image.naturalHeight) UNPACKED.set(image, map); else map.close(); } catch (e) { /* the old way */ }
  }
  /* A picture on the card, in one of the program's places. A sheet of shut eyes hangs on its picture (whose), so both go together. */
  function skinOf({ gl, skins }, unit, image, whose) {
    gl.activeTexture(gl.TEXTURE0 + unit); let skin = skins.get(image); if (skin) { gl.bindTexture(gl.TEXTURE_2D, skin.on); return; }
    skin = { on: gl.createTexture(), with: [] }; skins.set(image, skin); if (whose && skins.has(whose)) skins.get(whose).with.push(image);
    gl.bindTexture(gl.TEXTURE_2D, skin.on); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !whose);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, whose ? image : openedAs(image)); if (!whose) gl.generateMipmap(gl.TEXTURE_2D);
    smoothly(gl, whose ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
  }

  /* For an app, before the first character is opened. The browser wakes the graphics card for a page once, and everything stands still for as long as that takes. side: of the canvas, in dots. */
  const prepare = async (side = 640) => { try { await benched([], clamp(round(num(side, 640)), 16, 1024)); return !!bench; } catch (e) { return false; } };
  /* The pictures a character is drawn with first, one after the other, with time for the page between them: all at once they are the longest part of opening one. */
  async function uploaded(rig, pictures, on) {
    const b = bender(), rest = () => new Promise((ok) => global.setTimeout(ok)); await rest();
    for (const name of new Set(rig.parts.flatMap((p) => Object.values(p.arts)).filter((a) => a.face || a.with).map((a) => a.image))) { if (!on() || !b || b !== bench || b.gl.isContextLost()) return; const i = pictures[name]; if (i) { await unpackFirst(i); if (!on() || b !== bench || b.gl.isContextLost()) return; } if (i && !b.skins.has(i)) { skinOf(b, 0, i); await rest(); } }
  }

  /* A sheet of frames is large: unpacked and copied at the moment it is first needed it holds the page up for a quarter of a second, in the middle of a
     turn. So it is unpacked beside the page and copied in slices, before the character knows of it. What does not work here is done the old way later. */
  /* What an address holds. One that carries it as text (data:) is read here and never fetched: a page with a strict Content Security Policy forbids that, and says so each time. */
  async function blobOf(url, signal) {
    if (!/^data:/i.test(url)) { const res = await global.fetch(url, { signal }); if (!res.ok) throw flaw('load', 'the file could not be loaded (' + res.status + ')'); return res.blob(); }
    const at = url.indexOf(','), head = url.slice(5, at), type = head.replace(/;base64$/i, ''), body = url.slice(at + 1); if (head === type) return new Blob([decodeURIComponent(body)], { type });
    const parts = [], text = /%/.test(body) ? decodeURIComponent(body) : body, size = 1 << 18; for (let i = 0; i < text.length; i += size) { if (i) await new Promise((ok) => global.setTimeout(ok)); const raw = global.atob(text.slice(i, i + size)), bytes = new Uint8Array(raw.length); for (let k = 0; k < raw.length; k++) bytes[k] = raw.charCodeAt(k); parts.push(bytes); }
    return new Blob(parts, { type });
  }
  /* A sheet at COPIED_AS of its size. The browser makes one smaller on the page's own time, a tenth of a second for a whole sheet: so a strip at a time. */
  async function smaller(map, gone) {
    const part = round(1 / COPIED_AS), strip = part * 64, c = canvasOf(max(1, round(map.width / part)), max(1, round(map.height / part))), g = c.getContext('2d', { willReadFrequently: true });
    for (let y = 0; y < map.height && !gone(); y += strip) { const long = min(strip, map.height - y), less = max(1, round(long / part)), piece = await global.createImageBitmap(map, 0, y, map.width, long, { resizeWidth: c.width, resizeHeight: less, resizeQuality: 'medium' }); g.drawImage(piece, 0, y / part); piece.close(); await new Promise((ok) => global.setTimeout(ok)); }
    return c;
  }
  async function warm(image, read = false, gone = () => false) {
    let map = null; try {
      await benched(); const b = bender(); if (!b || gone() || (b.skins.has(image) && !read) || !global.createImageBitmap) return;
      const how = { premultiplyAlpha: 'premultiply' }; try { const url = new URL(image.src), ours = url.protocol === 'data:' || url.origin === global.location.origin; map = await global.createImageBitmap(ours ? await blobOf(image.src) : image, how); } catch (e) { map = await global.createImageBitmap(image, how); }
      const { gl, skins } = b, w = image.naturalWidth, high = image.naturalHeight; if (map.width !== w || map.height !== high) return; if (read) COPIES.set(image, await smaller(map, gone)); if (b.skins.has(image)) return; const on = gl.createTexture(), rows = max(16, floor(5e5 / w));
      for (let y = 0; y < high; y += rows) {
        if (b !== bench || gl.isContextLost() || skins.has(image) || gone()) { gl.deleteTexture(on); return; }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, on); if (!y) gl.texStorage2D(gl.TEXTURE_2D, floor(Math.log2(max(w, high))) + 1, gl.RGBA8, w, high);
        gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, y); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, w, min(rows, high - y), gl.RGBA, gl.UNSIGNED_BYTE, map); gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
        await taken(b);          // one after the other: when they pile up before the card, the page waits for it after all
      }
      if (b !== bench || skins.has(image) || gone()) { gl.deleteTexture(on); return; }
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, on); gl.generateMipmap(gl.TEXTURE_2D); smoothly(gl, gl.LINEAR_MIPMAP_LINEAR); skins.set(image, { on, with: [] }); await taken(b);
    } catch (e) { /* the old way */ } finally { if (map) map.close(); }
  }
  /* The same of a picture. It is unpacked beside the page too, and what does not work here is read from the picture itself. */
  async function copied(image) {
    if (!image || COPIES.has(image) || !global.createImageBitmap) return;
    try { const w = image.naturalWidth, high = image.naturalHeight, k = min(1, 512 / max(w, high)); COPIES.set(image, await global.createImageBitmap(await blobOf(image.src), { resizeWidth: max(1, round(w * k)), resizeHeight: max(1, round(high * k)), resizeQuality: 'medium' })); } catch (e) { /* the old way */ }
  }
  const smoothly = (gl, small) => [[gl.TEXTURE_MIN_FILTER, small], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));

  /* A map of shifts (deform.js): sent again when it has changed. */
  function mapOf({ gl, skins }, unit, map, whose, kind = ['RG16F', 'RG']) {
    gl.activeTexture(gl.TEXTURE0 + unit); let skin = skins.get(map); if (!skin) { skin = { on: gl.createTexture(), with: [] }; skins.set(map, skin); if (skins.has(whose)) skins.get(whose).with.push(map); gl.bindTexture(gl.TEXTURE_2D, skin.on); [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v)); } else gl.bindTexture(gl.TEXTURE_2D, skin.on);
    if (map.turn && skin.turn === map.turn) return; skin.turn = map.turn;          // the same as before: the card still has it
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl[kind[0]], map.width, map.height, 0, gl[kind[1]], gl.FLOAT, map.data);
  }

  /* A sheet of numbers that stays as it is (layersOf in deform.js). */
  function sheetAt(b, unit, sheet, whose) { if (b.skins.has(sheet)) { b.gl.activeTexture(b.gl.TEXTURE0 + unit); b.gl.bindTexture(b.gl.TEXTURE_2D, b.skins.get(sheet).on); } else mapOf(b, unit, sheet, whose, ['RGBA16F', 'RGBA']); }

  /* The card keeps a copy of each picture. It is given back when a character goes; if it is drawn again, it is copied again. */
  function forget(image) { const skin = bench && bench.skins.get(image); if (skin) { bench.gl.deleteTexture(skin.on); bench.skins.delete(image); skin.with.forEach(forget); } }

  /* The maps that lie on the card for these pictures now; they go when the one that drew with them goes, also where its pictures stay. */
  const mapsOn = (images) => images.map((i) => [i, bench && bench.skins.get(i)]).filter((x) => x[1]).map(([, skin]) => [skin, skin.with.slice()]);
  const forgetMaps = (list) => list.forEach(([skin, maps]) => { skin.with = skin.with.filter((m) => !maps.includes(m)); maps.forEach(forget); });

  /* What a bent face can do, by the names of the channels. */
  const bends = (f) => ['head.turn', 'head.tilt', 'head.nod', 'body.lean', 'body.rise', 'breath'].concat(f.bones.length ? ['wave', 'voice'] : [], f.eyes.length ? ['eyes.x', 'eyes.y', 'lids', 'wink', 'brows.lift', 'brows.tilt'] : [], f.mouth ? ['voice'] : [], f.strips && f.strips.turn ? ['head.around'].concat(plain(f.strips.turn.lids) ? ['lids.around'] : []) : []);
  const QUIET = ['closed', 'sil', 'smile', 'frown'];
  /* Which look a mood takes, where the character has no picture of the mood itself, and how much of it. */
  const LIKE = { relaxed: ['happy', .5], concerned: ['sad', .6] };

  const SLIPS = .25;          // a picture of the mouth is often drawn a little to one side: so much of that is left
  /* bend(art, size): one face. pose(moment, dt) works out its numbers and gives a word for them, so that nothing is drawn twice;
     paint(ctx, pictures, W, base, alpha) draws it. pictures may still be growing: sheets of frames come last. */
  function bend(art, size, pictures, apart = []) {
    const f = art.face, h = f.head, set = {}, shares = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255), T = f.takes;
    const long = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), headTurn = h.turn * PI / 180;
    const eyeIn = (e) => { const at = frameOf(e.from, e.to), up = max(.06, -inFrame(e.up, at)[1]), down = max(.06, inFrame(e.down, at)[1]), brow = e.brow ? inFrame(e.brow, at) : [0, -up - 1]; return { at, up, down, brow, iris: e.iris ? inFrame(e.iris, at) : [0, 0], reach: clamp(-brow[1] - up - .25, .08, 1.1), side: at[0] < h.x ? -1 : 1, lid: e.lid ? shares(e.lid).concat(1) : [0, 0, 0, 0], lash: shares(e.lash) }; };
    const eyes = f.eyes.map(eyeIn);

    /* The mouth of the picture, and how far it can go. A mouth from ear to ear has nowhere to go: it gets little wider or rounder. */
    const m = f.mouth, at = m && frameOf(m.from, m.to), rest = m && mouthIn(m, at), open = m && rest[5] + rest[6] > .06, chin = m && rest[7] - rest[4] - rest[6], most = m && max(min(.82, chin * .6), min(1.4, chin * .28)) * m.open;
    const edge = m ? clamp((h.w / 2 - abs(at[0] - h.x)) / long(m.from, m.to) * 1.5, 1.35, 2.4) : 2.3;          // its pull ends before the outline of the head
    const narrow = m ? clamp((.8 - long(m.from, m.to) / h.w) / .4, .12, 1) : 1, wider = (n) => max(1 / (1 + .45 * (edge - 1)), 1 + n * narrow);
    /* Pictures of the mouth, by the names of the mouths, each measured in the frame of the picture's own. */
    const shots = m ? Object.keys(T.mouth).map((name) => ({ name, take: T.mouth[name], own: mouthIn(T.mouth[name].mouth, at), all: drawnIn(T.mouth[name].mouth, at), under: underOf(T.mouth[name].mouth, at), on: 0 })) : [];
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
    const soft = f.soft && f.soft.length ? softsOf(f.soft, f, size, new Set(apart.map((a) => a.of).filter(Boolean)), (text) => global.console.warn('stage: ' + text)) : null;
    /* Where the soft parts are in a frame of a turn, looked up from the frame before it. That takes some ms for each, so it is done while the page has time, in pieces and one
       after the other from the front, as soon as the sheet has come. On a stage (patient) the head turns when all are known; who draws by hand has a frame looked up when it is shown. */
    const lieOf = (n, pictures, how = 'lies') => { const s = strips.turn, i = pictures[s.sheet], [w1, h1] = s.cell, row = floor(i.naturalWidth / w1), of = (k) => [i, k % row * w1, floor(k / row) * h1, w1, h1, s.at]; return aside[how](n, pictures[art.image], [{ image: pictures[art.image], at: [0, 0, ...size] }, ...apart.map((a) => ({ image: pictures[a.image], at: a.at })).filter((a) => a.image)], of, around.before); };
    let soon = null, patient = false, met = false;
    function ahead(pictures) {
      if (!aside || soon || !soft.ready || !there('turn')) return; soon = [...around.before.keys()]; const wait = global.requestIdleCallback ? (f) => global.requestIdleCallback(f, { timeout: 200 }) : (f) => global.setTimeout(f, 60); let work = null;
      const next = () => { const until = global.performance.now() + PIECE; do { if (!work) { const n = soon.find((k) => !aside.has(k)); if (pictures.signal && pictures.signal.aborted) return; if (n === undefined) { met = true; if (patient && pictures.tell) pictures.tell(); return; } work = lieOf(n, pictures, 'seek'); } if (work.next().done) work = null; } while (global.performance.now() < until); wait(next); }; wait(next);
    }
    /* The soft parts go one step. A laugh shakes five times a second: at 30 pictures a second the top of a shake would fall between two of them, so a long step
       is taken in two, with the body in between where the laugh has it then. */
    let carrier = null;
    function swung(dt, { laugh, still }, breath, world) {
      const { pose, body, push } = set, was = carrier, go = (long, a, b) => soft.step(long, a, b, breath, !!still, push, world); carrier = [pose, body];
      if (laugh && was && dt > 1 / 50 && dt < .2 && !world.figure) { const then = laughAt(laugh.t - dt / 2), less = then ? then.shake - (laugh.shake + num(was[2])) / 2 : 0, mid = (a, b) => a.map((v, i) => (v + b[i]) / 2), a = mid(pose, was[0]), b = mid(body, was[1]); a[3] += less * h.h * PACE.laugh.body; b[1] += less * PACE.laugh.shake * .5 * h.h * .025; go(dt / 2, a, b); carrier.push(laugh.shake); return go(dt / 2, pose, body); }
      carrier.push(laugh ? laugh.shake : 0); return go(dt, pose, body);
    }
    const life = lifeOf(), stirs = stirsOf(), aside = soft && around ? turnedOf(soft, size) : null;
    let held1 = null, stays = 0, kept = null, whole = false, mouth = null, words = 0, veil = 0, fronts = 1, spoke = 0, time = 0, face = null, near = 0, heads = 0, on = 0, shut = null, lidsDue = false, known = false, clear = false, figure = null, bright = 1, hued = 1, seam = null, more = 1;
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
      if (!glad) stays = moment.talks ? 0 : look ? PACE.looks.linger : max(0, stays - max(0, dt)); if (look) kept = [look, like[1] * moment.look.much]; const lasts = !look && !glad && stays > 0 && dt > 0 && !moment.talks && kept, want = turn || look || (lasts ? kept[0] : null), far = turn ? go : look ? like[1] * moment.look.much : lasts ? kept[1] : 0; if (!(dt > 0) || !face) { if (face !== want) near = heads = on = 0; face = want; }
      const due = face === want ? far : 0; whole = !moment.talks && (due > .3 || on > .02); heads = face && face.side ? toward(heads, due, dt, .09) : due; near = toward(near, heads, dt, face && face.side ? .07 : PACE.looks.go);          // a head gathers way and comes to rest: it is seen going through the middle
      const seen = near > (on > .5 ? .42 : .56) ? 1 : 0; on = dt > 0 ? clamp(on + clamp(seen - on, -dt / (face && face.side ? .05 : PACE.looks.change), dt / (face && face.side ? .05 : PACE.looks.change))) : seen; if (face !== want && near < .03 && on === 0) { face = want; near = heads = 0; }
    }

    /* Which picture of the mouth is seen. All of them are bent to the shape of the moment, so one fades into the next while the mouth
       moves, and each stays for a moment (timing.js). What lies on top fades in or out; what lies below it is there at once. */
    let leads = null, since = 9;
    /* A grin drawn from cheek to cheek makes no small mouth of its own: while it speaks, one of the other pictures is always seen, shut lips too, and one is cut to the
       next instead of faded, as two outlines so unlike would both be seen. */
    const grins = !!m && !!m.room && open && shots.length > 0, tall = (s) => s.own[5] + s.own[6], least = grins && shots.slice().sort((a, b) => tall(a) - tall(b) || (b.name === 'smile') - (a.name === 'smile'))[0];
    const LOW = .6, lower = (deep) => grins && leads && leads !== least && deep < tall(leads) * LOW && tall(least) < tall(leads) * .7;          // a tall mouth pressed nearly shut drags the skin and every line beside it along: the lowest picture is right then
    function turnsOver(seen, total, dt, fits, deep) {
      const best = seen.slice().sort((a, b) => b.n - a.n)[0], mine = seen.find((x) => x.s === leads);
      const Q = PACE.takes, was = leads; since += max(0, dt); if (grins && words > .5 && total < (leads ? Q.until : Q.from)) leads = leads || least; else if (total < (leads ? Q.until : Q.from)) { if (since > Q.stay || !(dt > 0)) leads = null; } else if (!mine || (best.n > mine.n + .12 && (since > Q.stay || fits(leads) < .9 || !(dt > 0)))) leads = best.s; if (words > .5 && lower(deep) && (was === leads || was === least)) leads = least; if (leads !== was) { since = 0; if (leads && was && fits(was) < .9) leads.on = max(leads.on, was.on); }          // the one that no longer fits hands over at once, or there would be a gap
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
      if (face && face.shows && face.side && quiet > 0) shape = mixed(shape, face.own, on * quiet * (1 - words));          // a turned head at rest has the mouth it was drawn with, be the other open or shut
      const seen = shots.map((s) => ({ s, n: share(s) })).filter((x) => x.n > .02).sort((a, b) => b.n - a.n).slice(0, 2).sort((a, b) => shots.indexOf(a.s) - shots.indexOf(b.s)), total = seen.reduce((n, x) => n + x.n, 0);
      if (total) {
        /* A picture of a wide mouth is often a shout. A quick "ee" takes only as much of its opening as the sound needs; asked for by its
           own name (wide), or for an "ah", a mouth is as it was drawn. */
        const needs = (s) => { let n = 0, all1 = 0; names.forEach((k) => { if (k !== s.name && home(k) !== s.name) return; const tall = s.own[5] + s.own[6]; n += all[k] * (heavy ? clamp(jaw / max(.05, LOOKS[k][0]) * (k === 'aa' ? 1 : clamp(LOOKS[k][0] * most * 1.2 / max(.05, tall), .4, 1)), .05, 1) : k === s.name ? 1 : k === 'aa' ? min(1, loud / .96) : clamp(LOOKS[k][0] * most * 1.2 / max(.05, tall), .4, 1)); all1 += all[k]; }); return all1 ? n / all1 : 1; };
        const goal = LOOKS.closed.map(() => 0); seen.forEach((x) => { const f = needs(x.s); x.s.own.forEach((v, i) => { goal[i] += (i === 0 ? v * SLIPS : i === 5 || i === 6 ? v * f : i === 3 && x.s.name === 'wide' ? v * f + max(v, 1.08) * (1 - f) : i === 7 ? rest[7] + (v - rest[7]) * f : v) * x.n / total; }); });
        /* What the sounds without a picture ask for, and what those with one show, by their shares. */
        const rests = names.filter((k) => !seen.some((x) => k === x.s.name || home(k) === x.s.name)), left = rests.reduce((n, k) => n + all[k], 0), without = left > .001 ? LOOKS.closed.map((_, i) => rests.reduce((n, k) => n + LOOKS[k][i] * all[k], 0) / left) : LOOKS.closed, drop = dropOf(without[0] * more);
        shape = mixed([0, without[2] * lifts, 0, wider(without[1]), rest[4], rest[5] * (1 - close) + drop * without[3], rest[6] * (1 - close) + drop * (1 - without[3]), rest[7] + drop * .9 - rest[6] * close * .7], goal, min(1, total));
        look[7] *= 1 - total;
      }
      /* A picture of the mouth shows only while the mouth is about as open as in it: teeth that are drawn shut are not pulled over a yawn. */
      const fits = (s) => 1 - smooth(clamp(((shape[5] + shape[6]) / max(.14, s.own[5] + s.own[6]) - PACE.takes.wide[0]) / (PACE.takes.wide[1] - PACE.takes.wide[0]))); seen.forEach((x) => { x.n *= fits(x.s); });
      turnsOver(seen, seen.reduce((n, x) => n + x.n, 0), dt, fits, shape[5] + shape[6]);
      if (grins && leads) { const k = (leads.own[5] + leads.own[6]) * 1.2 / max(.01, shape[5] + shape[6]); if (k < 1) { shape[7] -= shape[6] * (1 - k); shape[5] *= k; shape[6] *= k; } }          // no wider than the picture of it bears
      const only = grins && (leads && leads.on >= .5 ? leads : shots.filter((s) => s.on >= .5).pop());
      /* Each of these pictures stays close to how it was drawn, as the corners of a grin sit high in the cheeks and those of a small mouth do not: half way from the one to the other
         the teeth would be bars, and the eyes and the jaw would be pulled along. What speaks is the opening, and the change from one picture to the next. */
      const drawn1 = grins && !(face && near > .02 && words < .5) ? (only ? only.own : rest) : null;
      if (drawn1) { const near1 = (i, by) => drawn1[i] + clamp(shape[i] - drawn1[i], -by, by), all1 = max(.01, drawn1[5] + drawn1[6]), above = only && only.all[2].some(Boolean) ? drawn1[4] - (only.all[0][3] + only.all[1][0]) / 2 : drawn1[5],
        /* A mouth that is open down to the chin has little skin under it: drawn up further than that bears, it would be bars and take the line of the chin along. */
        most1 = only ? max(LOW, 1 - only.under * .4 / max(.01, above + drawn1[6])) : .85, much = clamp((shape[5] + shape[6]) / all1, min(1, most1), only ? 1.2 : 1.05); shape = [near1(0, .03), near1(1, .04), near1(2, .02), drawn1[3] * clamp(shape[3] / drawn1[3], .94, 1.06), drawn1[4] - above * (1 - much), drawn1[5] * much, drawn1[6] * much, drawn1[7]]; if (only && only.under < .12) shape = drawn1.slice(); }          // the upper lip stays where it is, as it does in speech: what it uncovered would be the nose, pulled long; and the jaw is the picture's
      shots.filter((s) => (grins ? s === only : s.on > 0)).forEach((s) => layers.push({ shot: s, on: grins ? 1 : smooth(s.on) * (1 - smooth(clamp((shut - .55) / .45))) * fits(s) }));          // shut lips are those of the picture itself
      /* p, b, m: the lips meet while the jaw stays where it is, and press. */
      if (shut && drawn1) { if (!(only && only.under < .12)) { shape[5] *= 1 - .2 * shut; shape[6] *= 1 - .2 * shut; } look[7] = look[7] * (1 - shut) - num(moment.press); }
      else if (shut) { shape = shape.map((n, i) => (i === 5 || i === 6 ? n * (1 - shut) : i === 7 ? n - (n - rest[7]) * .55 * shut : n + (rest[i] - n) * .75 * shut)); look[7] = look[7] * (1 - shut) - num(moment.press); }
      const deep = shape[5] + shape[6]; set.lips = shape; set.shots = layers;
      /* tight: a grin from ear to ear says "oo" with its middle alone. */
      set.drawn = max(0, ...layers.map((l) => l.on)); set.more = [drawn1 && only ? 0 : max(shut, 1 - (layers.length && layers.every((l) => same(l.shot.own)) ? 0 : min(1, total))) * (face && face.shows ? 1 - near * (face.side ? 1 : quiet * (1 - words)) : 1), clamp(m.nose, .25, 1.4), look[7] * narrow, edge]; set.tight = 1 - .62 * max(0, look[7]) * (1 - narrow); set.paint = [min(.24, deep * .46) * look[4], min(.16, deep * .24) * look[5] * clamp(deep * 3), .2 + .5 * look[6] + .25 * (more - 1), more - 1];
    }

    /* A picture of its own that lies on this one and goes along with it: `of` names the soft part that carries it, else it goes as the figure does. The numbers are those the
       picture below was drawn with. While a turn is played the turned picture shows all of it. */
    let last1 = null;
    /* The picture with all that lies on it, at rest: what is a person is seen from that. */
    /* What is to be known of the picture before it is drawn. */
    function* learned(picture) {
      const image = openedAs(picture);
      const cut = isCutOut(image); let whole1 = null, back = null, light = null, lie = null; yield; if (cut) { const [x0, y0, x1, y1] = filled(image); whole1 = [x0 * size[0], y0 * size[1], (x1 - x0) * size[0], (y1 - y0) * size[1]]; } else { const all = laid(image); yield; back = yield* figureOf(all, size, h); } yield; if (m) { light = lightOn(image, size, h); yield; lie = seamOf(image, size, at, rest); }
      known = true; clear = cut; if (whole1) held1 = whole1; figure = back; if (m) { [bright, hued] = light; seam = lie; }
    }
    const shutWork = (pictures) => { const t = T.eyes.shut, image = openedAs(pictures[art.image]); return shutEyes(eyes, image, size, t && { image: openedAs(pictures[t.image]), at: t.at, lines: eyes.map((e, n) => { const s = t.eyes[n]; if (!s) return null; const q = [s.from, s.to, s.up, s.down].map((p) => inFrame(p, e.at)[1]); return [(q[2] + q[3] - q[0] - q[1]) / 2, (q[0] + q[1]) / 2, (q[1] - q[0]) / 2]; }) }, m); };
    function laid(image) { if (!apart.length) return image; const c = canvasOf(image.naturalWidth || image.width, image.naturalHeight || image.height), g = c.getContext('2d'), k = c.width / size[0]; g.drawImage(image, 0, 0); apart.forEach((a) => { const i = pictures[a.image]; if (i) g.drawImage(openedAs(i), ...a.at.map((n) => n * k)); }); return c; }
    function overlay(sheet, pictures, { image: name, at: box1, of }) {
      const image = pictures[name]; if (!last1 || !image || set.turned >= 0) return; const { b } = sheet, { U, moved1, room, dot } = last1, map = soft && soft.ready && of ? soft.mapFor(of) : null, dot1 = dot * image.naturalWidth / box1[2];
      skinOf(b, 0, image); if (map) { mapOf(b, 11, map, image); mapOf(b, 12, map.deep, image, ['R16F', 'RED']); }
      const V = Object.assign({}, U, { kind: [[0, 0, 0, 0]], box: [box1], how: [[1, max(0, Math.log2(dot1)), 0, 0]], softs: [map ? 1 : 0], relief: [map ? RELIEF : 0], parted: [0], rides: [0], eyes: [0], lips: [0], layers: [1] });
      sheet.lay(programOf(b, 'one', !!soft), V, moved1, box1, room + (map ? farthest(map) * 1.5 : 0));
    }

    return {
      /* A blow or a hand on its soft parts (deform.js), at a place of its picture. */
      touch: (what, o) => (soft ? soft[what](o) : null), get swings() { return soft ? soft.swings : []; },
      get speaks() { return speaks(); },
      /* Something is still on its way, whatever the head does: a drawn turn, a spring, a soft part, a mouth or a mood that changes. */
      get moves() { return !!around && !around.rests || !!soft && (soft.ripples || life.busy) || stirs.on; }, reset() { stirs.reset(); life.reset(); stays = 0; mouth = leads = null; if (walker) walker.reset(); Object.values(moods).forEach((x) => x.reset()); if (around) around.reset(); if (soft) soft.reset(); bones.forEach((q) => { if (q.swing) q.swing.reset(); }); glad = null; set.mood = null; shots.forEach((s) => { s.on = 0; }); spoke = 0; face = null; near = heads = on = 0; },
      /* dots: how many of the screen's to one of the picture's units. A mouth of a few dots opens more, or nobody would see it. */
      /* Its soft parts, worked out before the first drawing asks for them. */
      load: () => !!soft && soft.load(pictures || {}),
      /* All that the first drawing asks for, in pieces (pieces.js). */
      *readied() { patient = true; if (soft) yield* soft.loading(pictures || {}); if (pictures && pictures[art.image] && !known) yield* learned(pictures[art.image]); },
      /* And what the first blink asks for, which can wait until the character is there; its eyes stay open that long. */
      *shuts() { if (!eyes.length || shut || lidWay || !pictures || !pictures[art.image]) return; lidsDue = true; try { const got = yield* shutWork(pictures); shut = shut || got; } finally { lidsDue = false; } },
      pose(moment, dt, dots = 9, placed = null) {
        more = m ? 1 + 1.3 * clamp((26 - long(m.from, m.to) * dots) / 20) : 1;
        const c = moment.ch, v = (k) => num(c[k]); words = clamp(dt > 0 ? words + clamp((moment.talks ? 1 : 0) - words, -dt / PACE.talk.out, dt / PACE.talk.in) : moment.talks ? 1 : 0); playMood(moment, dt); otherFace(moment, v, dt); set.strip = null; /* Before the picture of a laugh the lips part, and after it they close: so it is no change from shut to open. */ if (m && speaks() === 'strip') { set.strip = walker.step(max(0, num(dt)), set.turned >= 0 ? { sound: 'closed', size: 0 } : moment.say || (whole && face && !face.side && face.shows && face.own[5] + face.own[6] > .12 ? { sound: 'wide', size: 1.2 } : null) || { sound: (moment.talks || !moment.still) && !(set.mood && !moment.talks) ? moment.mouth : 'closed', size: 1.2 }); set.lips = rest; set.shots = []; set.drawn = 0; set.more = [1, 1, 0, edge]; set.tight = 1; set.paint = [0, 0, 0, 0]; } else if (m) lipsNow(moment, v, dt);
        set.turned = around && there('turn') && (met || !patient || !aside) ? around.step(max(0, num(dt)), v('head.around'), moment.talks ? moment.mouth !== 'closed' || (moment.say && moment.say.score) ? 'now' : 'back' : '') : -1; if (set.turned >= 0) set.turned = around.lidded(set.turned, v('lids')); else set.beside = -1;
        fronts = set.turned >= 0 ? 0 : toward(fronts, 1, dt, .15); const turn = fronts * v('head.turn') * (face && face.side ? 1 - near : 1), brows = set.mood ? 1 - .6 * min(1, set.mood[7] / 4) : face && !face.side ? 1 - .8 * near : 1;
        set.pose = [turn * h.w * .085, v('head.nod') * h.h * .06, v('head.tilt') * .1, moment.laugh ? num(moment.laugh.shake) * h.h * PACE.laugh.body : 0]; set.body = [v('body.lean') * h.w * .05, v('body.rise') * h.h * .025, v('breath') * h.h * .013, num(moment.shoulders) * h.w * .085 * PACE.body.side]; set.push = moment.push && !moment.still ? moment.push.map((n) => num(n) * h.h) : [0, 0];
        set.lids = v('lids'); if (moment.laugh && !set.mood && T.eyes.shut) set.lids = max(set.lids, smooth(clamp((moment.laugh.size - .2) * 5))); /* with no picture of a laugh, it laughs with its eyes shut, as they were drawn */ set.wink = max(set.lids, v('wink')); set.look = [v('eyes.x'), v('eyes.y')]; set.brow = [v('brows.lift') * brows, v('brows.tilt') * brows];
        time += max(0, dt); bones.forEach((b) => {
          if (moment.still) { if (b.swing) { b.swing.reset(); b.now = [0, 0]; } if (b.way === WAYS.feels) b.now = b.way(v, time, b.up, b.mind, clamp(dt, 0, .05), b); return; }
          /* With a spring, what only swings is left to it; an ear still perks up, and trembles after that. */
          const own1 = b.swing && (b.way === WAYS.sways || b.way === WAYS.hangs) ? [0, 0] : b.way(v, time, b.up, b.mind, clamp(dt, 0, .05), b); if (!b.swing) { b.now = own1; return; } const s = b.swing.step(max(0, num(dt)), set.pose, set.body, set.push); b.now = [0, 1, 2].map((i) => num(own1[i]) + s[i]);
        }); if (soft) soft.load(pictures || {}); set.soft = soft ? swung(max(0, num(dt)), moment, v('breath'), Object.assign({}, moment.world, { placed, offset: art.at, life: life.step(max(0, num(dt)), moment), dots: dots / num(moment.dense, 1) })) : [];
        /* What sways without a spring does so for ever, and may be a little quicker. */
        stirs.step(num(dt), bones.flatMap((b) => [0, 1, 2].map((i) => num(b.now[i]) * (b.swing ? 1 : .5))).concat(set.soft.flatMap((o) => o.flat().slice(0, 3).map((n) => n / h.h)), near, on, veil, shots.map((s) => s.on), m && !set.strip ? set.lips : [], walker ? walker.open * .03 : 0, set.mood ? [set.mood[3] * .03, set.mood[7] * .03] : [0, 0]));
        /* What the picture depends on, each in dots of the screen or in shares that are seen as much, so that 1 is about one dot; and what is there or not, as a word. */
        const D = dots, eye = eyes[0] ? long([0, 0], [eyes[0].at[2], eyes[0].at[3]]) * D : 0, lip = m ? long(m.from, m.to) / 2 * D : 0, arm = h.w * D, tilts = h.h * D;
        return { word: [lidsDue ? 1 : 0, set.turned, set.strip ? set.strip.slice(0, 2) : '', set.mood ? [set.mood[0], set.mood[1], set.mood[4], set.mood[5], set.mood[8], strips[set.mood[8]].count] : '', lidWay && there('lids') ? 1 : 0, face ? face.take.image : '', m ? set.shots.map((l) => shots.indexOf(l.shot)) : ''].join(), nums: [
          set.pose[0] * D, set.pose[1] * D, set.pose[2] * tilts, set.pose[3] * D, ...set.body.map((n) => n * D), ...set.push.map((n) => n * D), ...bones.flatMap((b) => [0, 1, 2].map((i) => num(b.now[i]) * long([0, 0], [b.at[2], b.at[3]]) * D)), ...set.soft.flatMap((o) => o.flat().map((n) => n * D)),
          ...(m ? set.lips.map((n) => n * lip).concat(set.more.map((n) => n * lip), set.tight * lip, set.paint.map((n) => n * lip), set.shots.map((l) => l.on * 50)) : []), set.lids * eye, set.wink * eye, set.look[0] * .24 * eye, set.look[1] * .24 * eye, set.brow[0] * .17 * eye, set.brow[1] * .13 * eye, near * arm * .1, on * 50, words * 50, veil * 50, set.strip ? set.strip[2] * 50 : 0, set.mood ? set.mood[2] * 50 : 0, set.mood ? set.mood[3] * 50 : 0, set.mood ? set.mood[6] * 50 : 0, set.mood ? set.mood[7] * 50 : 0] };
      },
      paint(ctx, pictures, W, base, alpha) { const sheet = easel(W); if (sheet) { this.put(sheet, pictures, base); sheet.show(ctx, alpha); } },
      /* The same onto a sheet that is being laid. */
      put(sheet, pictures, base, layer) {
        if (layer) { overlay(sheet, pictures, layer); return; }
        const lies1 = (n) => { if (!aside || !soft.ready) return; const l = lieOf(n, pictures); put('lies', ...l.slice(0, 4)); put('liesAt', l[4], l[5]); }; ahead(pictures);
        const { b, W } = sheet, image = pictures[art.image], view = viewOf(base, W), dot = Math.hypot(view[0], view[1]) / W, U = {}, put = (name, ...value) => { U[name] = value; }, all = (name, list) => { U[name] = list; };
        skinOf(b, 0, image);
        if (!known) atOnce(learned(image));
        const lidded = !!lidWay && there('lids'), soon = lidsDue || !!lidWay && !lidded && !!pictures.coming && pictures.coming.has(strips.lids.sheet);          // the lids are on their way: a blink waits for them, and no shut eye is painted for a moment
        if (eyes.length && !lidded && !soon && (set.lids > .004 || set.wink > .004)) {
          if (!shut) shut = atOnce(shutWork(pictures));
          skinOf(b, 4, shut.sheet, image);
        }
        /* The layers, bottom first, in groups (see paint.js): the picture with what lies on it. Without a take there is one layer in one group. */
        /* A picture of the mouth gives the lips and what is between them, no more: the jaw always comes from the picture below, so there is one jaw. */
        /* Where a take has just the corners of the picture (they were tapped, not found), the picture's own ends of the line stay: two that lie
           a little apart would fade through skin. */
        const fine = (img, wide) => max(0, Math.log2(dot * img.naturalWidth / wide)), layers = [], shown = m ? set.shots : [], groups = [null], full = [0, 0, ...size];
        /* A grin gives way to a picture as a whole: that one has the place of all of the old mouth, and was drawn on a face that is not bent. So the face under it stays as it is. */
        const bare1 = grins && shown.length && shown[0].shot.take.at[0] <= m.room[0] + 1 && shown[0].shot.take.at[0] + shown[0].shot.take.at[2] >= m.room[0] + m.room[2] - 1 ? shown[0].shot.own : null;
        groups.forEach((_, g) => {
          const add = (role, unit, take, on, at1, own1, goes) => { if (take) skinOf(b, unit, pictures[take.image]); layers.push({ kind: [role, unit, g, goes], box: take ? take.at : full, how: [on, take ? fine(pictures[take.image], take.at[2]) : fine(image, size[0]), role > 1 ? .04 : .02, role === 1 && face.side && clear ? 1 : role > 1 && bare1 ? -clamp(shown.find((s) => s.shot.take === take).shot.under / .35, .02, 1) : role > 1 && same(own1) ? 1 : 0], at: at1, own: own1, all: bare1 && !role ? drawnIn(null) : role > 1 ? shown.find((s) => s.shot.take === take).shot.all : role || at1 !== at ? drawnIn(null) : drawnIn(m, at) }); };
          const seen = face ? smooth(on) : 0, lent = face && !face.side ? smooth(words) : 0; if (seen < 1 || lent > 0) add(0, 0, null, 1, at, bare1 || rest, 0);
          if (seen > 0) { add(0, 0, null, seen, face.at, face.own, 1); add(1, 1, face.take, seen, face.at, face.own, 1); }
          shown.forEach((s, i) => add(2, 2 + i, s.shot.take, s.on, at, s.shot.own, 0));
        });
        if (pieced) { const s = pictures[f.pieces], W1 = s.naturalWidth, H1 = s.naturalHeight; skinOf(b, 9, s); all('pieceAt', bones.map((b) => b.piece)); all('pieceFrom', bones.map((b) => b.piece && [b.from[0] / W1, b.from[1] / H1, b.from[2] / W1, b.from[3] / H1])); layers.push({ kind: [6, 0, 0, 0], box: full, how: [1, max(0, Math.log2(dot * max(0, ...bones.map((b) => (b.piece ? b.from[2] / b.piece[2] : 0))))), 0, 0], at, own: rest }); }
        put('drawn', m ? set.drawn : 0); /* What is played from sheets lies on top: the mouth, two neighbours mixed; the lids, one frame for each eye. The mouth of a mood or of a
           turned head goes before it, unless it speaks. Frame 0 is the picture itself, so nothing is laid there. */
        const cells = [[], [], [], [], [], []], mixes = [[], [], []], cell = (s, n) => { const i = pictures[s.sheet], row = floor(i.naturalWidth / s.cell[0]); return [n % row * s.cell[0] / i.naturalWidth, floor(n / row) * s.cell[1] / i.naturalHeight, s.cell[0] / i.naturalWidth, s.cell[1] / i.naturalHeight]; }, play = (role, s, one, two, a1, b1) => { skinOf(b, 3 + role, pictures[s.sheet]); cells[(role - 3) * 2] = cell(s, one); cells[(role - 3) * 2 + 1] = cell(s, two); mixes[role - 3] = [a1, b1]; layers.push({ kind: [role, 0, 0, 0], box: s.at, how: [1, max(0, Math.log2(dot * s.cell[0] / s.at[2])), 0, 0], at, own: rest }); };
        const cuts = (n) => (n ? set.mood && moods[set.mood[8]].cuts : graph && graph.pace > 2), firm = (u, n) => (cuts(n) ? (u < .5 ? 0 : 1) : smooth(clamp((u - PACE.strip.mix[n]) / (1 - 2 * PACE.strip.mix[n])))), gone = set.mood ? clamp(set.mood[3]) : 0, other1 = max(gone * (1 - smooth(veil)), face ? smooth(on) * (face.side ? 1 : 1 - smooth(words)) : 0);
        if (set.mood && set.mood[3] + set.mood[7] > .002) { const [one, two, u, , e1, e2, eu] = set.mood, s = strips[set.mood[8]], none = s.keys.rest, of = (f, much) => (f === none ? 0 : much); play(5, s, one, two, of(one, 1 - firm(u, 1)), of(two, firm(u, 1))); put('eyes1', ...cell(s, e1)); put('eyes2', ...cell(s, e2)); put('border', high * .45, high * .7); put('eyesMix', of(e1, 1 - firm(eu, 1)), of(e2, firm(eu, 1))); }
        if (set.strip) { const [one, two, u0] = set.strip, u = firm(u0, 0), shut1 = graph.key('shut'), a1 = one === shut1 ? 0 : (1 - u) * (1 - other1), b1 = two === shut1 ? 0 : u * (1 - other1); if (a1 + b1 > .002) play(3, strips.mouth, one, two, a1, b1); }
        if (lidded) { const n = lidWay.length - 1, [w0, w1] = PACE.looks.wake, awake = set.mood ? 1 - clamp((moods[set.mood[8]].narrow - w0) / (w1 - w0)) : 1, of = (v) => (face && on > .5 ? (v > .6 ? n : 0) : round(clamp(v) * awake * n)), l1 = of(set.lids), r1 = of(eyes.length > 1 ? set.wink : set.lids); if (l1 || r1) play(4, strips.lids, lidWay[l1], lidWay[r1], l1 ? 1 : 0, r1 ? 1 : 0); const [p0, p1] = [eyes[0], eyes[eyes.length - 1]].map((e) => e.at[0]); put('between', p0 === p1 ? 1e9 : (p0 + p1) / 2); }
        if (set.turned >= 0) { const s = strips.turn; skinOf(b, 10, pictures[s.sheet]); put('turnCell', ...cell(s, set.turned)); lies1(set.turned); layers.length = 0; layers.push({ kind: [7, 0, 0, 0], box: s.at, how: [1, max(0, Math.log2(dot * s.cell[0] / s.at[2])), 0, 0], at, own: rest }); }
        all('cells', cells); all('mixes', mixes);
        put('words', face && !face.side ? smooth(words) : gone > 0 ? smooth(veil) : 0); if (figure) skinOf(b, 5, figure, image); put('still', figure ? 1 : 0);
        put('layers', layers.length); all('kind', layers.map((l) => l.kind)); put('part', 1, 0, 0, 0);
        ['box', 'how'].forEach((name) => all(name, layers.map((l) => l[name])));
        if (face && face.side && !face.lined) { face.lined = true; face.marks = face.marks.concat(outlinesOf(h, size, image, pictures[face.take.image], face.take.at)); }
        const pull = face && near > .001 ? pulls(face.marks, near, h.w * .36, smooth(words)) : null; put('marks', pull ? face.marks.length : 0); if (pull) { put('reach', h.w * .36); all('mark', pull.at); all('markGo', pull.go); }
        U.view = view;
        put('size', size[0], size[1]); put('dot1', dot); put('alpha', 1);
        put('head', h.x, h.y, h.w / 2, h.h / 2); put('level', cos(headTurn), sin(headTurn)); put('neck', f.neck[0], f.neck[1]); put('pose', ...set.pose); put('body', ...set.body); put('push', ...set.push);
        put('bones', bones.length); put('cut', pieced ? bones.filter((b) => !b.piece).length : bones.length); all('bone', bones.map((b) => b.at)); all('boneNow', bones.map((b) => [b.now[0], b.now[1], b.pin, b.wide])); all('boneMore', bones.map((b) => [b.now[2] || 0].concat(b.more)));
        const both = [0, 1, 2, 3].map((n) => eyes[n]).concat(face ? face.eyes : []); put('eyes', eyes.length); all('eyeAt', both.map((e) => e && e.at)); all('eyeLid', both.map((e) => e && [e.up, e.down, e.reach, lidded || soon ? 0 : e.side > 0 && eyes.length > 1 ? set.wink : set.lids]));
        all('eyeLook', both.map((e) => e && [e.iris[0], e.iris[1], set.look[0] * .24, set.look[1] * min(.16, (e.up + e.down) * .2)])); all('brow', both.map((e) => e && [e.brow[0], e.brow[1], set.brow[0] * .17, set.brow[1] * .13 * e.side])); if (shut) { all('shutLine', shut.lines); all('shutSpan', shut.lines.map((l) => l.slice(4))); }
        put('softs', soft && soft.load(pictures) ? 1 : 0); put('dents', 0); put('rides', 0); put('parted', 0); put('relief', soft && (set.turned >= 0 && aside || soft.map.deep) ? RELIEF : 0);
        if (set.turned >= 0 && !aside) put('softs', 0);
        else if (soft && soft.ready) {
          const map = set.turned >= 0 ? aside.map() : soft.draw(); mapOf(b, 11, map, image);
          if (map.deep) { mapOf(b, 12, map.deep, image, ['R16F', 'RED']); const marks = soft.marks; put('dents', marks.length); if (marks.length) ['dentAt', 'dentIn', 'dentWay'].forEach((name, n) => all(name, marks.map((m) => m[n]))); }
          if (soft.layers) { sheetAt(b, 13, soft.layers, image); all('rideNow', soft.rides.map((r) => r.slice(0, 3))); all('rideGo', soft.rides.map((r) => r.slice(3))); put('rides', soft.rides.length); put('parted', 1); }
        }
        put('lips', m && !set.strip ? 1 : 0); put('grin', ...(m && m.room || [0, 0, 0, 0]));
        if (m) {
          const owns = layers.map((l) => l.own); all('mouthAt', layers.map((l) => l.at)); all('ownPlace', owns.map((q) => q.slice(0, 4))); all('ownEdge', owns.map((q) => q.slice(4))); all('ownAll', layers.flatMap((l) => l.all || drawnIn(null)));
          put('toPlace', ...set.lips.slice(0, 4)); put('toEdge', ...set.lips.slice(4)); put('mouthMore', ...set.more); put('paint', ...set.paint); U.seam = seam; put('ends', seam[SEAMS] * set.tight, seam[SEAMS + 1] * set.tight);
          const tint = (c) => { const v = shares(c), l = lightOf(v, 0); return v.map((x) => l + (x - l) * hued); }; put('inside', ...tint(m.inside)); put('tongue', ...tint(m.tongue)); put('teeth', ...tint(m.teeth || m.inside).map((v) => v * bright), m.teeth ? 1 : 0);
        }
        /* As far as anything can have gone from where it is on the picture. */
        const [px, py, turn, sink] = set.pose, B = set.body, room = abs(px) * 1.6 + abs(py) * 1.3 + abs(sink) + abs(B[0]) + abs(B[1]) + abs(B[2]) + abs(B[3]) + abs(turn) * long([0, 0], size) + (h.w + h.h) * .08 + bones.reduce((n, q) => n + long([0, 0], [q.at[2], q.at[3]]) * 1.6 * (abs(num(q.now[0])) + abs(num(q.now[1])) + 1.5 * abs(num(q.now[2]))), 0) + (soft && soft.ready ? farthest(set.turned >= 0 && aside ? aside.map() : soft.map) * 1.5 : 0);
        const moved1 = [base[0], base[1], base[2], base[3], base[4] + base[0] * set.push[0] + base[2] * set.push[1], base[5] + base[1] * set.push[0] + base[3] * set.push[1]], softly = !!soft, whole1 = clear ? held1 : full;
        last1 = { U, moved1, room, dot };
        if (face || pieced && set.turned < 0 || shown.length) { sheet.lay(programOf(b, 'all', softly), U, moved1, clear && !face && !pieced ? whole1 : full, face || pieced ? size[0] : room); return; }
        layers.forEach((l) => { const role = l.kind[0]; Object.assign(U, { kind: [l.kind], box: [l.box], how: [l.how], ownPlace: [l.own ? l.own.slice(0, 4) : null], ownEdge: [l.own ? l.own.slice(4) : null], ownAll: l.all || drawnIn(null) }); sheet.lay(programOf(b, role === 7 ? 'side' : role ? 'frame' : 'one', softly), U, moved1, role ? l.box : whole1, room); });
      }
    };
  }

  /* ---- The puppet: a rig and a moment, drawn ---- */

  const ONE = [1, 0, 0, 1, 0, 0];
  const mul = (a, b) => [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5]];
  const canvasOf = (w, h) => { const c = doc.createElement('canvas'); c.width = w; c.height = h; return c; };

  /* How far something has to move before it is drawn again, in dots of the screen. */
  const SEEN = .2;
  function puppet(rig, pictures, whole) {
    const parts = rig.parts, by = new Map(parts.map((p) => [p.id, p])), used = new Set();
    parts.forEach((p) => { Object.keys(p.moves).forEach((c) => used.add(c)); if (plain(p.swap) && p.swap.by) used.add(p.swap.by); });
    const depth = (p) => { let n = 0; for (let q = p; q.parent !== undefined; q = by.get(q.parent)) n++; return n; };
    const order = parts.slice().sort((a, b) => depth(a) - depth(b)), world = new Map(), springs = new Map(), stirs = stirsOf(), paths = new Map(), sprites = new Map();
    /* Faces that are bent, by their drawing. */
    /* What lies on a bent face as a picture of its own (`with`), and which soft part carries each (`of`). */
    const apart = (id) => parts.flatMap((q) => Object.values(q.arts)).filter((a) => a.with === id), below = (a) => { const p = by.get(a.with), name = p && Object.keys(p.arts).find((k) => p.arts[k].face); return name ? [p, p.arts[name]] : null; };
    const faces = new Map(); parts.forEach((p) => Object.values(p.arts).forEach((a) => { if (a.face) { faces.set(a, bend(a, a.at.slice(2), pictures, apart(p.id))); bends(a.face).forEach((c) => used.add(c)); } }));
    const lips = parts.find((p) => plain(p.swap) && p.swap.by === 'mouth' && Object.keys(p.arts).length > 1), speaks = () => !!lips || [...faces.keys()].some((a) => a.face.mouth && faces.get(a).speaks !== 'still');          // asked anew: a sheet of frames may come later
    const colour = (c) => (typeof c === 'string' ? (own(rig.palette, c) ? rig.palette[c] : c) : 'transparent');
    const path = (s) => { let p = paths.get(s.path); if (!p) { p = new global.Path2D(s.path); paths.set(s.path, p); } return p; };
    const size = rig.size, face = whole ? ownView(rig, 'whole') || { x: rig.size[0] / 2, y: rig.size[1] / 2, w: max(rig.size[0], rig.size[1]) } : rig.focus; let cells = null;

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
    /* How far its soft parts are from where they hang at rest, in units of the package. */
    const swings = () => parts.flatMap((p) => Object.values(p.arts).flatMap((a) => { const f = a.face && faces.get(a); if (!f || !drawn.has(a)) return []; const m = world.get(p.id).m; return f.swings.map(({ on, name, way: [x, y] }) => ({ on, name, x: m[0] * x + m[2] * y, y: m[1] * x + m[3] * y })); }));
    const hit = (o) => touched('hit', o).flatMap((x) => x[0]), press = (o) => { const got = touched('press', o); return { on: got.flatMap((x) => x[0].on), most: max(0, ...got.map((x) => num(x[0].most))), from: got.length ? got[0][0].from : [0, 0], to(v) { got.forEach(([h, back]) => h.to(back(num(v[0]), num(v[1])).concat(num(v[2])))); }, free() { got.forEach(([h]) => h.free()); } }; };
    const drawn = new Set();

    let last = '', lastNums = [];
    /* draw(ctx, W, moment, dt): true when the picture changed. */
    function draw(ctx, W, m, dt, force) {
      place(m, dt);
      const list = parts.map((p) => { const tag = [p.id].concat(p.tags), hid = tag.some((k) => m.hide[k] || (m.bare && (k === 'background' || k === 'ground'))); return { p, hid, name: drawing(p, m), z: tag.map((k) => m.order[k]).find((v) => v !== undefined), mask: tag.map((k) => m.mask[k]).find((v) => v !== undefined) }; }).filter((x) => !x.hid && world.get(x.p.id).op > .004 && x.name !== undefined);
      list.sort((a, b) => (a.z !== undefined ? a.z : a.p.z) - (b.z !== undefined ? b.z : b.p.z));
      drawn.clear(); list.forEach((x) => drawn.add(x.p.arts[x.name]));
      /* Drawn again only when something has moved by a part of a dot since it was drawn last: so a rest costs what is seen of it, and where nothing moves nothing. */
      const nums = [], dot = W / face.w, sign = W + '|' + list.map((x) => { const w = world.get(x.p.id), f = faces.get(x.p.arts[x.name]), pose = f && f.pose(m, dt, dot, w.m); if (rig.pixel) return x.name + w.op.toFixed(2) + w.m.map((n) => n.toFixed(0)).join(); const [ax, ay, aw, ah] = x.p.arts[x.name].at || [0, 0, ...size]; [[ax, ay], [ax + (aw || size[0]), ay], [ax, ay + (ah || size[1])]].forEach(([u, v]) => nums.push((w.m[0] * u + w.m[2] * v + w.m[4]) * dot, (w.m[1] * u + w.m[3] * v + w.m[5]) * dot)); nums.push(w.op * 50); if (pose) nums.push(...pose.nums); return x.name + (pose ? pose.word : ''); }).join('|');
      if (sign === last && !force && nums.length === lastNums.length && nums.every((n, i) => abs(n - lastNums[i]) < SEEN)) return false; last = sign; lastNums = nums;
      let g = ctx, base;
      if (rig.pixel) {
        const scale = max(1, floor(W / face.w)), n = Math.ceil(W / scale);
        if (!cells || cells.width !== n) cells = canvasOf(n, n);
        g = cells.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, n, n); base = [1, 0, 0, 1, -round(face.x - n / 2), -round(face.y - n / 2)];
      } else { const s = W / face.w; base = [s, 0, 0, s, W / 2 - face.x * s, W / 2 - face.y * s]; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, W); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high'; }
      if (rig.backdrop && !m.bare && (g.fillStyle = colour(rig.backdrop))) { g.setTransform(1, 0, 0, 1, 0, 0); g.fillRect(0, 0, W, W); }
      /* Pictures that bend and those that lie flat with them are put together on the graphics card, and come to the page as one. */
      let sheet = null; const lays = (x) => { const a = x.p.arts[x.name]; return faces.size > 0 && !rig.pixel && (a.face || (a.image && !a.draw && !a.rows)) && x.mask === undefined && !x.p.mask; }, show = () => { if (sheet) sheet.show(ctx, 1); sheet = null; };
      list.forEach((x) => {
        if (lays(x)) {
          const w = world.get(x.p.id), a = x.p.arts[x.name], to = mul(base, w.m), thin = a.face && w.op < 1; if (thin) show(); const on = sheet || (sheet = easel(W));
          if (on) { const low = a.with && below(a); if (low) { if (drawn.has(low[1])) faces.get(low[1]).put(on, pictures, null, a); } else if (!a.face) on.flat(pictures[a.image], a.at, a.crop, to, w.op); else { faces.get(a).put(on, pictures, mul(to, [1, 0, 0, 1, a.at[0], a.at[1]])); if (thin) { on.show(ctx, w.op); sheet = null; } } return; }
        } show();
        const w = world.get(x.p.id), over = by.get(x.mask !== undefined ? (by.has(x.mask) ? x.mask : (parts.find((q) => q.tags.indexOf(x.mask) >= 0) || {}).id) : x.p.mask);
        g.save(); g.globalAlpha = w.op;
        try {
          if (over && over !== x.p) { const a = over.arts[drawing(over, m)]; if (a && a.draw && a.draw[0]) { g.setTransform(...mul(base, world.get(over.id).m)); g.clip(path(a.draw[0])); } }
          const to = mul(base, w.m); g.setTransform(...to); paint(g, x.p, x.name, to, W);
        } finally { g.restore(); }
      });
      show();
      if (rig.pixel) { const scale = max(1, floor(W / face.w)); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, W); ctx.imageSmoothingEnabled = false; ctx.drawImage(cells, 0, 0, cells.width * scale, cells.width * scale); }
      return true;
    }
    return { draw, load: () => [...faces.values()].filter((f) => f.load()).length > 0, /* The same in pieces (pieces.js), and then what the first blink asks for. */ *readied() { for (const f of faces.values()) yield* f.readied(); }, *shuts() { for (const f of faces.values()) yield* f.shuts(); }, hit, press, get swings() { return swings(); }, wide: face.w, spot: (u, v) => [face.x + (u - .5) * face.w, face.y + (v - .5) * face.w], /* What is seen still moves, though nothing drives it any more. */ get moves() { return stirs.on || [...faces].some(([a, f]) => drawn.has(a) && f.moves); }, soft: faces.size > 0, get lips() { return speaks(); }, mouthWidth: lips ? num(lips.width, 0) : 0, has: (c) => used.has(c), channels: () => [...used], reset(all) { last = ''; springs.clear(); stirs.reset(); faces.forEach((f) => f.reset()); if (all) { sprites.clear(); cells = null; } } };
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
  const rest = () => { if (shared && !users && shared.state !== 'closed') Promise.resolve(shared.suspend()).catch(() => {}); };
  /* For what plays through it itself: it stays awake until the function that this gives is called. */
  const borrowed = () => { let on = true; audioContext(); users++; asked = -9e9; rouse(); return () => { if (on) { on = false; users--; rest(); } }; };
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

  /* So long, in ms, a voice may take to begin. One on the device begins within half a second, one that is fetched within about one; on a device without a place for
     sound it may never begin and never say so, and a face that is still for longer than this looks broken. */
  const BEGIN = 2000;

  /* aloud(text, options): the device reads the text out. It tells nobody what it sounds like, only (with most voices) which word it
     has reached; so the mouth follows a plan of the words, and each word it reaches sets the plan right.
     { words, clock() in ms, started, done, stop() }. `started` says no when there is no voice to be had. */
  function aloud(text, o = {}) {
    const speech = global.speechSynthesis, pace = 2.75 * clamp(num(o.rate, 1), .3, 3), p = pacer({ pace, behind: Infinity }), words = p.add(text, 0).concat(p.end(0)); let from = 0; words.forEach((w) => { const i = text.indexOf(w.text, from); w.char = i < 0 ? from : i; from = w.char + w.text.length; });
    let late = 0, at = 0, since = 0, speed = 1, begun = false, over = false, limit = Infinity, onBegin, onOver; const started = new Promise((ok) => { onBegin = ok; }), done = new Promise((ok) => { onOver = ok; }), now = () => global.performance.now();
    const end = (why) => { if (over) return; over = true; global.clearTimeout(late); onBegin(begun); onOver(why); };
    /* Without a word from the voice for a while the plan goes on, but not far ahead of what is known. */
    const clock = () => (begun ? min(at + (now() - since) * speed, limit) : -1);
    if (!speech || !global.SpeechSynthesisUtterance) { end('none'); return { words, clock, started, done, stop() {} }; }
    const u = new global.SpeechSynthesisUtterance(text); ['voice', 'rate', 'pitch', 'volume', 'lang'].forEach((k) => { if (o[k] !== undefined && o[k] !== null) u[k] = o[k]; }); if (!u.lang && doc.documentElement.lang) u.lang = doc.documentElement.lang;
    u.onstart = () => { if (over) return; global.clearTimeout(late); begun = true; since = now(); onBegin(true); };
    u.onboundary = (e) => {
      if (e.name && e.name !== 'word') return; const n = words.findIndex((w, i) => e.charIndex >= w.char && (i + 1 === words.length || e.charIndex < words[i + 1].char)); if (n < 0) return; if (!begun) u.onstart();
      const t = now(), was = at, to = words[n].start; if (to > was && t - since > 60) speed = clamp(speed * .6 + (to - was) / (t - since) * .4, .5, 2); at = to; since = t; limit = words[min(n + 2, words.length - 1)].end;
    };
    u.onend = () => end('end'); u.onerror = (e) => end(e.error === 'canceled' || e.error === 'interrupted' ? 'stopped' : e.error || 'failed');
    speech.cancel(); speech.speak(u); late = global.setTimeout(() => { end('late'); speech.cancel(); }, BEGIN);          // cancelled, or it would begin over the silent reading
    return { words, clock, started, done, stop() { if (over) return; end('stopped'); speech.cancel(); }, keep: u };            // some browsers drop an utterance nobody holds, and its events with it
  }

  /* ---- The sound of a line, from an app's own voice (talk and the maker) ---- */

  const RATE = 60;                                                                            // loudness is worked out so many times a second
  /* loudness(buffer): how loud it is, 0 to 1, RATE times a second, on the scale of the stage's own ear. */
  function loudness(buffer) {
    const all = Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)), n = floor(buffer.duration * RATE), step = buffer.sampleRate / RATE, out = new Float32Array(max(1, n));
    for (let i = 0; i < n; i++) { let s = 0, k = 0; for (let j = floor(i * step); j < (i + 1) * step && j < buffer.length; j += 2) { for (const d of all) s += d[j] * d[j]; k += all.length; } out[i] = min(1, sqrt(s / max(1, k)) * 3.2); }
    return out;
  }
  /* fitted(words, loud): the plan's words laid on the parts of a recording where somebody speaks. Without the real times of the words this
     is close enough for captions; the mouth goes by the sound itself. */
  function fitted(words, loud) {
    const most = max(...loud), on = Array.from(loud, (v) => v > max(.02, most * .12)), gap = RATE * .18; let last = -1e9;
    on.forEach((v, i) => { if (v) { if (i - last > 1 && i - last < gap) for (let j = last + 1; j < i; j++) on[j] = true; last = i; } });
    const spoken = []; on.forEach((v, i) => { if (v) spoken.push(i); }); const all = words.reduce((s, w) => s + w.end - w.start, 0); if (!spoken.length || !all) return words;
    let gone = 0; const at = (k) => spoken[min(spoken.length - 1, floor(k / all * spoken.length))] / RATE * 1000; return words.map((w) => { const start = at(gone); gone += w.end - w.start; return { text: w.text, start, end: max(start + 60, at(gone)) }; });
  }
  /* What an app's voice gives for a line: a Blob, an address, an AudioBuffer, or { audio, words } with the times of the words. */
  async function lineSound(got, signal) {
    const { audio, words = null } = got && got.audio ? got : { audio: got }; if (!audio) return null; if (typeof audio.getChannelData === 'function') return { buffer: audio, words };
    const data = typeof audio === 'string' ? await (await blobOf(audio, signal)).arrayBuffer() : await audio.arrayBuffer(); return { buffer: await audioContext().decodeAudioData(data), words };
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

  /* ---- How much of a character is seen ----
     viewsOf(rig) → { face, shoulders, waist, whole }, each { x, y, w } in the units of the picture, `whole` with shape 'full'. Only those that show clearly
     more than the one before: a picture that ends at the shoulders has no waist. For a character without a face of its own on a picture: only `whole`. What the file says itself about one of them
     (`views`, { x, y, w } for each name) comes first. */
  const VIEWS = ['face', 'shoulders', 'waist', 'whole'], VIEW_STEP = 1.12;
  /* The nearest view: the head with room around it, with the tips of what else moves. At most as wide as the picture's shorter side. */
  function nearestView({ head: h, bones }, [w, t], least1 = .4) {
    const near = max(h.w, h.h) * 1.75, needs = max(near, ...(bones || []).map(({ tip }) => 2.1 * max(abs(tip[0] - h.x), abs(tip[1] - h.y)))), least = min(w, t); return clamp(min(needs, h.w * 2.4), least * least1, least);
  }
  const viewAt = (v, w, size) => clamp(v, min(w / 2, size / 2), max(size - w / 2, size / 2));
  const ownView = (rig, k) => (plain(rig.views) && plain(rig.views[k]) && num(rig.views[k].w) > 0 ? { x: num(rig.views[k].x), y: num(rig.views[k].y), w: num(rig.views[k].w), face: 0 } : null);
  function viewsOf(rig) {
    const out = foundIn(rig); VIEWS.forEach((k) => { const v = ownView(rig, k); if (v) out[k] = k === 'whole' ? Object.assign(v, { shape: 'full' }) : v; }); return out;
  }
  function foundIn(rig) {
    const [W, H] = rig.size, out = {}, least = min(W, H), all = { x: round(W / 2), y: round(H / 2), w: max(W, H), face: 0, shape: 'full' }, art = (rig.parts || []).flatMap((p) => [p.art].concat(p.arts ? Object.values(p.arts) : [])).find((a) => a && a.face && a.face.head); if (!art) return { whole: all };
    const { head: h } = art.face, [ax, ay] = art.at || [0, 0], size = max(h.w, h.h); let w0 = nearestView(art.face, [W, H], .2); const put = (k, w, y) => { out[k] = { x: round(viewAt(ax + h.x, w, W)), y: round(viewAt(ay + y, w, H)), w: round(w), face: 0 }; w0 = w; }; put('face', w0, h.y);
    /* From a little above the hair down to the shoulders, or to the waist: so many heights of the face. */
    [['shoulders', 3.1, .5], ['waist', 5.2, 1.5]].forEach(([k, wide, low]) => { const w = min(least, size * wide); if (w > w0 * VIEW_STEP) put(k, w, h.y + size * low); });
    out.whole = all; return out;
  }
  /* The character as it is seen in a view: a name, or { x, y, w, shape } of one's own. What is not known, or is not there, leaves it as its file says.
     One of its own with shape 'full' stands where a frame that was set by hand for `whole` does: a file with that shape and no such frame shows all of its picture. */
  function seenIn(rig, view) {
    const v = typeof view === 'string' ? VIEWS.includes(view) && nearView(viewsOf(rig), view) : plain(view) && num(view.w) > 0 ? { x: num(view.x, rig.size[0] / 2), y: num(view.y, rig.size[1] / 2), w: num(view.w), face: 0, shape: view.shape } : null; if (!v) return rig;
    const { shape, ...focus } = v, got = Object.assign({}, rig, { focus }); delete got.shape; if (shape === 'full') { got.shape = shape; if (typeof view !== 'string') got.views = Object.assign({}, plain(rig.views) ? rig.views : null, { whole: { x: v.x, y: v.y, w: v.w } }); } return got;
  }
  /* A view the picture does not reach is the widest one before it. */
  const nearView = (all, name) => VIEWS.slice(0, VIEWS.indexOf(name) + 1).reverse().map((k) => all[k]).find(Boolean) || null;

  /* ---- A hand on the character that is on the page ----
     handsOn(o): what an app or a pointer does to its soft parts, while it goes on with what it was doing. o: { doll() the puppet of now, or null; still();
     fine() how many units of its picture one pixel of the screen is; felt(seconds) keep drawing for so long; tell(detail) }. A hand that stays is laid again
     when the character is replaced or shown differently, so it is never lost on the way. */
  /* A finger. deep, push: how deep it goes and how far it pushes the part away, as shares of the most that moves; seen: the least it pushes, in pixels of the
     screen; in: seconds until it is there; least: the shortest press; after: how long a part swings out; size: how wide, as a share of half the part; takes:
     how much of its way the part goes along. */
  const HAND = { deep: .8, push: .42, seen: 8, in: .09, least: .13, after: 1.6, size: .42, takes: .85 };
  function handsOn({ doll, still, fine, felt, tell }) {
    let held = [], fingers = []; const touches = touchesOf({ hit: (q) => doll().hit(q), press: (q) => press(q) });
    const none = () => ({ on: [], to() {}, free() {} });
    function press(q) {
      if (!doll() || still()) return none(); const one = { doll: doll(), hand: doll().press(q), way: [0, 0, 0] }, { on } = one.hand; if (!on.length) return none(); held.push(one); felt(HAND.after);
      one.again = () => { one.doll = doll(); one.hand = doll().press(q); one.hand.to(one.way); };
      return { on, most: one.hand.most, from: one.hand.from, to(v) { one.way = [num(v[0]), num(v[1]), num(v[2])]; if (one.doll === doll()) one.hand.to(one.way); felt(HAND.after); }, free() { if (!held.includes(one)) return; held = held.filter((x) => x !== one); one.hand.free(); felt(HAND.after); } };
    }
    /* A finger or the pointer: it goes in softly, takes the part along, and lets go. A short tap is as long as a poke. */
    function finger(at, hard = 1) {
      const hand = press({ at, share: HAND.size, takes: HAND.takes }); if (!hand.on.length) return null;
      /* Away from where the finger is: pressed above its middle a part goes down, from the left to the right; in the middle it gives downwards. */
      const [x, y] = hand.from, away = [-x, .35 - y], long = Math.hypot(...away) || 1, far = min(max(HAND.push * hand.most, HAND.seen * fine()), .8 * hand.most) * hard, one = { hand, deep: HAND.deep * hard, t: 0, by: [0, 0], push: away.map((v) => v / long * far), ends: false }; fingers.push(one);
      tell({ on: hand.on, at, phase: 'press' });
      return { on: hand.on, to(p) { one.by = [p[0] - at[0], p[1] - at[1]]; felt(HAND.after); }, free() { one.ends = true; felt(HAND.after); } };
    }
    return {
      press, finger, hit(q) { if (!doll() || still()) return []; const on = doll().hit(q); if (on.length) felt(HAND.after); return on; },
      /* Poked from nowhere in particular it is what a finger does. */
      touch(name, q) { if (!doll() || still()) return []; if (name === 'poke' && q && Array.isArray(q.at) && !q.to) { const f = finger(q.at, clamp(num(q.hard, 1), 0, 2)); if (!f) return []; f.free(); return f.on; } const on = touches.start(name, q); if (on.length) felt(HAND.after); return on; },
      step(dt) {
        if (!doll()) return; held.forEach((x) => { if (x.doll !== doll()) x.again(); }); touches.step(dt); if (held.length) felt(HAND.after);
        fingers = fingers.filter((f) => {
          f.t += dt; const k = smooth(clamp(f.t / HAND.in)); f.hand.to([0, 1].map((n) => f.by[n] + f.push[n] * k).concat(-f.deep * num(f.hand.most) * k));
          if (!f.ends || f.t < HAND.least) return true; f.hand.free(); tell({ on: f.hand.on, phase: 'release' }); return false;
        });
      },
      reset() { touches.reset(); held.slice().forEach((x) => x.hand.free()); held = []; fingers = []; }
    };
  }
  /* The pointer on the stage itself. It takes nothing away: the page, a button around it and an app that moves the figure hear it all. Only a finger that lies on a soft part does not
     scroll the page meanwhile. at(e): the place of the character under the pointer, wherever the figure is by then. */
  function fingerOn(el, at, hands) {
    let id = null, hand = null; const end = () => { if (hand) hand.free(); id = hand = null; }, mine = (e) => hand && e.pointerId === id;
    const down = (e) => { if (hand || e.button || e.target.closest('button') && el.contains(e.target.closest('button'))) return; const p = at(e); hand = p && hands.finger(p); id = e.pointerId; };
    const move = (e) => { if (!mine(e)) return; if (e.pointerType === 'mouse' && !e.buttons) { end(); return; } const p = at(e); if (p) hand.to(p); }, up = (e) => { if (mine(e)) end(); }, keep = (e) => { if (hand && e.cancelable) e.preventDefault(); };
    const on = (way) => { el[way]('pointerdown', down); el[way]('touchmove', keep, { passive: false }); doc[way]('pointermove', move, true); doc[way]('pointerup', up, true); doc[way]('pointercancel', up, true); }; on('addEventListener');
    return () => { end(); on('removeEventListener'); };
  }
  /* ---- The stage ---- */

  async function getRig(avatar, signal) {
    if (plain(avatar)) return check(avatar);
    const url = new URL(String(avatar), doc.baseURI), res = await global.fetch(url.href, { signal });
    if (!res.ok) throw flaw('load', 'the package could not be loaded (' + res.status + ')');
    const text = await res.text(); if (text.length > MAX.text) throw flaw('large', 'the package is too large');
    return check(JSON.parse(text), url.href);
  }
  const loadPicture = (src, signal) => new Promise((ok, no) => { const i = new global.Image(); i.decoding = 'async'; i.onload = () => ok(i); i.onerror = () => no(flaw('load', 'a picture could not be loaded')); i.src = src; if (signal) signal.addEventListener('abort', () => { if (i.complete) return; i.onload = i.onerror = null; i.removeAttribute('src'); no(signal.reason); }, { once: true }); });
  /* What is looked at to find the soft parts of a body in the frames of a turn (turned.js): for each such sheet, the pictures the figure is made of. */
  const readFor = (rig) => new Map(rig.parts.flatMap((p) => Object.values(p.arts).filter((a) => a.face && a.face.soft && a.face.soft.length && a.face.strips && a.face.strips.turn).map((a) => [a.face.strips.turn.sheet, [a.image, ...rig.parts.flatMap((q) => Object.values(q.arts)).filter((l) => l.with === p.id && l.image).map((l) => l.image)]])));
  /* signal: a sheet that comes when its character has gone is not unpacked, and leaves nothing on the card.
     had: the pictures of the character before. One that is the same is used again, so changing a face on it costs nothing. */
  async function loadPictures(images, had = {}, late = new Set(), tell = () => {}, read = new Map(), signal = null) {
    const names = Object.keys(images).filter((k) => !late.has(k)), old = Object.values(had), of = (k) => old.find((i) => i.src === images[k]), got = await Promise.all(names.map((k) => of(k) || loadPicture(images[k]))), dots = (i) => num(i.naturalWidth) * num(i.naturalHeight); let all = got.reduce((n, i) => n + dots(i), 0); if (all > MAX.dots) throw flaw('large', 'the pictures of the package are too large');
    const out = names.reduce((o, k, i) => Object.assign(o, { [k]: got[i] }), {}), take = (k, i) => { all += dots(i); if (all > MAX.dots) throw flaw('large', 'too large'); out[k] = i; tell(k); };
    /* The sheets of frames come when they come. One that does not is no fault: the mouth speaks with the takes, or stays shut. */
    const gone = () => !!signal && signal.aborted; Object.defineProperty(out, 'signal', { value: signal }); Object.defineProperty(out, 'tell', { value: tell }); const coming = new Set([...late].filter((k) => own(images, k))); Object.defineProperty(out, 'coming', { value: coming });
    const waits = [...late].filter((k) => own(images, k)).map((k) => (of(k) ? Promise.resolve(take(k, of(k))) : loadPicture(images[k], signal).then((i) => warm(i, read.has(k), gone).then(() => Promise.all((gone() ? [] : read.get(k) || []).map((n) => copied(out[n])))).then(() => { if (gone()) { forget(i); throw signal.reason; } take(k, i); }))).then(() => true, (e) => { if (!gone()) global.console.warn('stage: ' + k + ': ' + e.message); return false; }).finally(() => coming.delete(k)));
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
    const o = Object.assign({ avatar: null, audio: null, name: '', ring: true, seed: floor(Math.random() * 1e9) + 1, clock: 'page', shape: '', touch: true, view: '' }, options); o.name = o.name === null || o.name === undefined ? '' : String(o.name);
    const listeners = new Map(), emit = (type, detail = {}) => (listeners.get(type) || []).slice().forEach((fn) => { try { fn(detail); } catch (e) { global.console.error(e); } });
    const canvas = node('canvas', { class: 'ui-stage__canvas', 'aria-hidden': 'true' }), pic = node('img', { class: 'ui-stage__still', alt: '', decoding: 'async' }), letter = node('span', { class: 'ui-stage__letter', 'aria-hidden': 'true' });
    const seat = (k) => ({ el: node('span', { class: 'ui-stage__scene', hidden: true, 'aria-hidden': 'true', 'data-ui-layer': k }), scene: null, load: null, due: 0 }), seats = { back: seat('back'), front: seat('front') };
    const el = node('div', { class: 'ui-stage', role: 'img', 'data-ui-state': 'idle' }, node('span', { class: 'ui-stage__ring', 'aria-hidden': 'true' }), node('span', { class: 'ui-stage__disc' }, seats.back.el, letter, pic, canvas, seats.front.el));
    /* The whole picture in a frame, not a face in a circle: as the app says, else as the character itself does. */
    let whole = false; const wholeOf = (r) => ((!o.view && o.shape) || (plain(r) && r.shape)) === 'full';
    function framed(size) {
      if (whole) el.dataset.uiShape = 'full'; else delete el.dataset.uiShape; const side = size && max(...size);
      el.style.aspectRatio = whole && size ? size.join(' / ') : ''; ['across', 'down'].forEach((k, i) => { if (whole && size) el.style.setProperty('--ui-stage-' + k, side / size[i] * 100 + '%'); else el.style.removeProperty('--ui-stage-' + k); });
    }
    whole = wholeOf(o.avatar); framed();
    if (!o.ring) el.dataset.uiRing = 'off';
    host.append(el);

    let unload1 = () => {};          // the sheets of this character that have not come yet are not waited for any more
    let doll = null, art = null, brain = null, rig = null, over = false, failed = false, faults = 0, led = false, lastSound = -9, clock = 0, seen = true, W = 0, due = 0, load = null, ear = null, micEar = null, talk = false, quiet = 9, cut = false, shownLevel = -1, name = o.name, keep = {}, mouths = null, tapped = null, told = -9, reading = null;
    let problem = null;                  // why there is no character: { where, word, error }
    let owed = 0, turnAt = 0, lookAt = 0, covered = false, lived = global.performance.now();       // for the page's clock: time not yet given, when to draw next, when to look for a cover, when it last ran
    const join = o.clock && clocks.get(o.clock);
    let following = null, held = false, soft = false, flash = 0;                 // a wait followed: it set the state; words may override it; when an error pose ends
    let prompt = null, onTap = null, asked = false, turn = 0, heldFor = 0, sounding = false;     // sound held back: the button; what a tap runs; whether the app said so; the app expects to be heard
    let tier = 0, gap = 0, spent = 0, late = 0, frames = 0, tierAt = 0, risen = false, still = lessMotion();
    let feels = -9;          // until when something a hand did is still to be seen
    const hands = handsOn({ doll: () => doll, still: () => still, fine: () => doll.wide / (canvas.getBoundingClientRect().width || W || 1), felt: (s) => { feels = max(feels, clock + s); due = 0; if (turnAt !== Infinity) turnAt = 0; nudge(); wake(); }, tell: (e) => emit('touch', e) });
    let ctx = null; try { ctx = canvas.getContext('2d'); } catch (e) { ctx = null; }

    const label = () => { const s = el.dataset.uiState, w = WORDS[s]; el.setAttribute('aria-label', (name || '') + (w ? (name ? ', ' : '') + t(w, el) : '') || t('viewerPicture', el)); };
    const unmuteWords = () => (typeof o.unmute === 'string' && o.unmute) || t('stageUnmute', el);
    const make = (r, d, more) => mind(Object.assign({ seed: o.seed, has: d ? d.has : () => false, soft: !!d && !!d.soft, moves: () => !!d && (d.moves || clock < feels), lips: () => !!d && d.lips && el.dataset.uiFar === undefined, clips: r && r.clips, extras: r ? r.extras : [], moods: r && r.moods, still, personality: Object.assign({}, r && r.personality, o.personality), tell }, more));
    function tell(type, detail) { if (type === 'state') { if (turnAt === Infinity) lived = global.performance.now(); turnAt = 0; wake(); el.dataset.uiState = detail.state; el.dataset.uiIdle = detail.idle || ''; label(); showScenes(); if (detail.state !== 'talking') uncaption(); } if (type === 'word') { caption(detail); if (detail.cue) act(detail.cue); } emit(type, detail); }
    function rebuild() { const now = brain ? brain.now : null, was = brain ? brain.talk : null; brain = make(rig, doll); if (now) { brain.state(now.state); brain.mood(keep.mood || now.mood, keep.much); brain.take(was); } if (keep.look) brain.look(...keep.look); if (doll) doll.reset(); }

    /* Every failure ends here: the still picture with the ring, and one word to the app. */
    function fail(error, where) {
      if (over) return; doll = null; art = null; rig = null; el.dataset.uiStill = ''; delete el.dataset.uiLive; rebuild();
      if (!failed) { failed = true; const word = wordOf(error, where); problem = { where, word, error }; emit('error', { error, where, word }); global.console.warn('stage: ' + where + ': ' + ((error && error.message) || error)); }
    }

    let shown = null;          // what was given last, so that another view of it can be taken
    async function avatar(what) {
      shown = what;
      if (load) load.abort(); const mine = load = new AbortController(), late = new AbortController(); failed = false; problem = null; faults = 0;
      const isRig = plain(what) || (typeof what === 'string' && /\.json([?#]|$)/i.test(what));
      const showStill = (src) => { const url = src && UI.safeUrl(src) ? src : ''; pic.hidden = !url; if (url && pic.getAttribute('src') !== url) pic.src = url; };
      name = o.name || (plain(what) && typeof what.name === 'string' && what.name.slice(0, 80)) || ''; letter.textContent = [...name][0] || '';
      if (o.still || !isRig) showStill(o.still || what); else { pic.hidden = true; pic.removeAttribute('src'); }
      if (!what) { if (art) { Object.values(art[1]).forEach(forget); unload1(); } doll = null; art = null; rig = null; el.dataset.uiStill = ''; delete el.dataset.uiLive; rebuild(); label(); return false; }
      try {
        let got, pictures;
        if (isRig) { got = seenIn((await getRig(what, mine.signal)).rig, o.view); pictures = await loadPictures(got.images, art ? art[1] : {}, sheetsOf(got), () => { if (!over && art && art[1] === pictures) again(); }, readFor(got), late.signal); }
        else {
          if (!UI.safeUrl(what)) throw flaw('address', 'not a picture address'); const i = await loadPicture(what), r = flat(i.naturalWidth || 256, i.naturalHeight || 256);
          got = check(r).rig; got.parts[0].arts.rest = { image: 'picture', at: [-r.size[0] * .03, -r.size[1] * .03, r.size[0] * 1.06, r.size[1] * 1.06] }; pictures = { picture: i };
        }
        if (mine.signal.aborted || over) return false;
        if (!ctx) throw flaw('canvas', 'nothing to draw on');
        if (got.parts.some((x) => Object.values(x.arts).some((a) => a.face))) { await benched(kindsFor(got), sideOf()); await uploaded(got, pictures, () => !mine.signal.aborted && !over); if (mine.signal.aborted || over) return false; }
        whole = wholeOf(got); const next = puppet(got, pictures, whole); await inPieces(next.readied(), () => !mine.signal.aborted && !over); if (mine.signal.aborted || over) return false; if (next.soft) { await new Promise((ok) => global.setTimeout(ok)); if (mine.signal.aborted || over) return false; } framed(whole && ownView(got, 'whole') ? [1, 1] : got.size); size();
        const before = art ? mapsOn(Object.values(art[1])) : [];
        next.draw(ctx, W, make(got, next).out, 0, true);                                       // it has to draw once before it takes the old one's place
        if (art) Object.values(art[1]).forEach((i) => { if (!Object.values(pictures).includes(i)) forget(i); }); forgetMaps(before); unload1(); unload1 = () => late.abort(); doll = next; art = [got, pictures]; rig = got; name = o.name || got.name; if (!o.still && typeof got.still === 'string') { try { showStill(pictureUrl(got.still, '')); } catch (e) { /* it has a letter */ } }
        rebuild(); delete el.dataset.uiStill; el.dataset.uiLive = ''; el.dataset.uiPixel = got.pixel ? 'on' : ''; far(); label(); const lids = inPieces(next.shuts(), () => doll === next && !over); const done = () => Object.values(pictures).forEach((i) => UNPACKED.delete(i)); lids.then(done, done); lids.then(() => { if (doll === next && !over) again(); }, () => { /* the first blink does it */ }); paint(0, true); emit('ready', { name: got.name });
        return true;
      } catch (e) { if (mine.signal.aborted) return false; fail(e, 'avatar'); label(); return false; } finally { if (!art || art[1].signal !== late.signal) late.abort(); }
    }

    const wideOf = () => max(el.clientWidth, whole ? el.clientHeight : 0) || num(o.size, 160), sideOf = () => clamp(round(wideOf() * min(global.devicePixelRatio || 1, tier > 1 ? 1 : 2)), 16, 1024);
    function size() {
      const w = wideOf(), n = sideOf();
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
      try { const m = brain.out; m.bare = bare(); m.dense = W / (max(el.clientWidth, whole ? el.clientHeight : 0) || W); if (el.dataset.uiFar === '') m.mouth = 'closed'; doll.draw(ctx, W, m, dt, force); faults = 0; }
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
      brain.step(dt); hands.step(dt);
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
      gap = rig && rig.style === 'stepped' ? 1000 / rig.rate : tier > 1 ? 66 : brain.out.calm ? 80 : tier ? 33 : 0; due = at + gap - 4;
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
    /* Where on the character a pointer is, in the units of its package; null when there is none. */
    const placeAt = (x, y) => { const b = canvas.getBoundingClientRect(); return doll && b.width ? doll.spot((x - b.left) / b.width, (y - b.top) / b.height) : null; };
    const unfinger = o.touch ? fingerOn(el, (e) => placeAt(e.clientX, e.clientY), hands) : () => {};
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
      /* How much of it is seen: a name of `views`, { x, y, w, shape }, or '' for what its file says. It goes on with what it was doing. */
      view(v) { o.view = v || ''; me.ready = avatar(shown); return me.ready; }, get views() { return rig ? Object.keys(viewsOf(rig)) : []; },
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
      /* Its soft parts, touched while it goes on (docs/parts/stage.touch.md). */
      place: placeAt, hit: hands.hit, press: hands.press, touch: hands.touch,
      /* How far each of them is from how it was drawn, where it has gone furthest, in pixels of the screen. */
      get swings() { const k = doll && doll.wide ? (canvas.getBoundingClientRect().width || W || 1) / doll.wide : 1; return doll ? doll.swings.map((s) => Object.assign(s, { x: s.x * k, y: s.y * k })) : []; },
      on(type, fn) { listeners.set(type, (listeners.get(type) || []).concat(fn)); return () => listeners.set(type, (listeners.get(type) || []).filter((f) => f !== fn)); },
      supports() { return { rig: !!doll, lips: !!doll && doll.lips && el.dataset.uiFar !== '', channels: doll ? doll.channels() : [], clips: Object.keys(CLIPS).concat(rig ? Object.keys(rig.clips) : []), reactions: Object.keys(REACTIONS), moods: rig && rig.moods ? ['neutral'].concat(rig.moods.filter((m) => m !== 'neutral')) : Object.keys(MOODS), states: STATES.slice(), canvas: !!ctx, film: !!ctx && !!filmType(), motion: !still }; },
      /* step(0) only asks: no time has passed, so nothing is drawn. (A drawing without time is one that arrives at once.) */
      step(ms) { const was = posed; posed = null; catchHidden(num(ms)); let left = num(ms) / 1000; while (left > 1e-6) { const d = min(left, 1 / 60); step(d); left -= d; } const d = hold; hold = 0; if (d || was) paint(d); return brain.out; },
      get problem() { return problem; },
      /* A promise: true once the sheets of frames, which come after the character, are there too; false when one is missing. */
      get whole() { return Promise.resolve(me.ready).then((ok) => (ok && art && art[1].whole !== undefined ? art[1].whole : !!ok)); },
      get now() { return Object.assign({ still: !doll }, brain.now); }, get canvas() { return canvas; }, ready: null,
      destroy() { if (over) return; if (art) Object.values(art[1]).forEach(forget); unload1(); if (spoken) spoken.stop(); spoken = null; eyesOn(false); unprompt(); over = true; unfinger(); hands.reset(); films.forEach((f) => f.abort()); reading = null; unfollow(); if (homes.get(host) === me) homes.delete(host); if (load) load.abort(); Object.keys(seats).forEach((k) => { if (seats[k].load) seats[k].load.abort(); seats[k].scene = null; seats[k].el.replaceChildren(); }); cast.delete(onFrame); leave(); if (lids) lids.disconnect(); moves.disconnect(); doc.removeEventListener('close', nudge, true); doc.removeEventListener('fullscreenchange', nudge); if (see) see.disconnect(); if (fit) fit.disconnect(); if (calm && calm.removeEventListener) calm.removeEventListener('change', change); attr.disconnect(); doc.removeEventListener('ui-strings', words); lips(null); if (ear) ear.end(); if (micEar) micEar.end(); el.remove(); }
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
      el, room, get held() { return el.contains(el.getRootNode().activeElement); },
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

  UI.stage = Object.assign(stage, { create: stage, views: (rig) => Object.keys(viewsOf(rig)), clock: sharedClock, prepare, contract: 1, check, open, rigs: {}, scenes: {}, checkScene, states: STATES, follows: FOLLOWS, reactions: Object.keys(REACTIONS), ways: Object.keys(WAYS), senses: SENSES, sense, moods: Object.keys(MOODS), strengths: STRENGTHS, visemes: Object.keys(VISEMES), feel: FEEL, pace: PACE });
  UI.stage.sums = { viewsOf, seenIn, nearestView, viewAt, lineSound, loudness, fitted, blobOf, keeper, tape, filmType, audioContext, borrowed, cleanClip, mind, puppet, plan, pacer, snap, keyed, shapeOf, score, aimAt, shutAt, mouthOf, graphOf, stepsOf, walkerOf, laughAt, moodOf, aroundOf, pulls, springOf, chainOf, fleshOf, swingOf, softsOf, turnedOf, softMesh, softFigure, carried, eventsOf, EVENTS, touchesOf, TOUCHES, bodyOf, cleanSofts, SOFT_BODIES, COVERS, CLOTHS, LEVELS, LIFE, lifeOf, weightsOf, cleanSpring, SPRINGS, MATERIALS, takes: TAKES, MIGRATE, SHAPES, listen };
  UI.part('stage', /*@version*/'3.0.0', true);
})(typeof window !== 'undefined' ? window : globalThis);
