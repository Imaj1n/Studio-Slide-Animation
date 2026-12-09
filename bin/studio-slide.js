#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const realScript = fs.realpathSync(__filename);
const repoRoot = path.resolve(path.dirname(realScript), '..');

function printUsage() {
  console.log(`Usage: studio-slide <input.json> [-o <output.html>] [--present]

Options:
  -o, --output <file>   Output HTML file path (default: <input-basename>.html in cwd)
  --present             Force presentation mode (present: true)
  -h, --help            Show this help message`);
}

function parseArgs(argv) {
  const args = argv.slice(2);
  let input = null;
  let output = null;
  let forcePresent = false;

  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '-h' || a === '--help') {
      printUsage();
      process.exit(0);
    } else if (a === '--present') {
      forcePresent = true;
    } else if (a === '-o' || a === '--output') {
      if (i + 1 >= args.length) {
        throw new Error(`Missing value for ${a}`);
      }
      output = args[++i];
    } else if (a.startsWith('-o=')) {
      output = a.slice(3);
    } else if (a.startsWith('--output=')) {
      output = a.slice(9);
    } else if (a.startsWith('-')) {
      throw new Error(`Unknown option: ${a}`);
    } else if (!input) {
      input = a;
    } else {
      throw new Error(`Unexpected argument: ${a}`);
    }
  }

  if (!input) {
    printUsage();
    process.exit(1);
  }

  const inputPath = path.resolve(process.cwd(), input);
  const defaultOutName = path.basename(inputPath, path.extname(inputPath)) + '.html';
  const outputPath = output
    ? path.resolve(process.cwd(), output)
    : path.resolve(process.cwd(), defaultOutName);

  return { inputPath, outputPath, forcePresent };
}

function createKatexCompiler() {
  const coreCode = fs.readFileSync(path.join(repoRoot, 'apps/katex/core.js'), 'utf8');
  const scriptCode = fs.readFileSync(path.join(repoRoot, 'apps/katex/script.js'), 'utf8');

  const rtStart = scriptCode.indexOf('function RT(D){');
  const rtEnd = scriptCode.indexOf('async function makeHTML(){', rtStart);
  if (rtStart === -1 || rtEnd === -1) {
    throw new Error('Failed to locate RT() in apps/katex/script.js');
  }
  const rtSrc = scriptCode.slice(rtStart, rtEnd).trim();

  const ctx = {
    console,
    Math,
    Float32Array,
    Float64Array,
    Int32Array,
    Uint8Array,
    Uint16Array,
    Uint32Array,
    Array,
    Object,
    String,
    Number,
    Boolean,
    JSON,
    Map,
    Set,
    RegExp,
    Error,
    isFinite,
    isNaN,
    parseFloat,
    parseInt,
    performance: { now: () => Date.now() },
  };
  ctx.self = ctx;
  ctx.window = ctx;
  vm.runInNewContext(coreCode, ctx);

  return function compileKatex(data) {
    const set = data.set || {};
    const K = +(set.K || 32);
    const lz = set.la !== false;
    const mode = set.md || '0';
    const motion = set.mv || '0';
    const AR = +(set.ar || 2);
    const cd = +(set.cd || 16) / 10;

    let scs = Array.isArray(data.scs) ? data.scs.slice() : [];
    if (!scs.length && data.cur && typeof data.cur.tx === 'string' && data.cur.tx.trim()) {
      const c = data.cur;
      scs.push({
        t: c.tx.trim(),
        s: c.sc || '#2563eb',
        f: c.fc || '#38bdf8',
        o: +(c.fo ?? 30) / 100,
        b: +(c.bl || 0),
        k: !!c.st,
      });
    }

    let reply = null;
    const eng = ctx.FourierCore.create((r) => {
      reply = r;
    });
    eng.handle({
      type: 'export',
      id: 1,
      scenes: scs.map((s) => ({ t: s.t, k: !!s.k })),
      K,
      lz,
      mode,
      motion,
      AR,
    });

    if (!reply || reply.type === 'error') {
      throw new Error(reply ? reply.message : 'KaTeX core failed to export');
    }

    const outData = reply.data.map((d) => {
      const s = scs[d.idx];
      return { c: d.c, s: s.s, f: s.f, o: s.o, b: s.b || 0 };
    });
    if (!outData.length) {
      throw new Error('KaTeX widget has no valid scenes');
    }

    const json = JSON.stringify({ K, cd, sc: outData, tr: reply.tr }).replace(/</g, '\\u003c');
    const stageHtml = `<div id="stage" style=";width:100%;height:100%;aspect-ratio:auto"><svg viewBox="-1.35 ${(-1.35 / AR).toFixed(4)} 2.7 ${(2.7 / AR).toFixed(4)}"><defs><filter id="bf" filterUnits="userSpaceOnUse" x="-1.5" y="-1.5" width="3" height="3"><feGaussianBlur id="gb" stdDeviation="0"/></filter></defs><path id="p" fill-rule="evenodd" stroke-linejoin="round" stroke-width="0.006" fill="none"/><path id="p2" fill-rule="nonzero" stroke-linejoin="round" stroke-width="0.006" fill="none"/></svg></div><div id="nav"><button id="pv" aria-label="Sebelumnya">‹</button><button id="nx" aria-label="Berikutnya">›</button></div>`;
    const js = `(${rtSrc})(${json})`;
    return {
      html: stageHtml,
      js,
      title: 'Morphing Glyph Deret Fourier',
      ar: 1 / AR,
    };
  };
}

function createGeoCompiler() {
  const scriptCode = fs.readFileSync(path.join(repoRoot, 'apps/geometri/script.js'), 'utf8');
  const libCode = fs.readFileSync(path.join(repoRoot, 'apps/geometri/library.js'), 'utf8');

  const dummyParent = { hidden: false, style: {}, classList: { add() {}, remove() {} } };
  function mkEl(id) {
    const el = {
      id,
      value: '1',
      checked: false,
      hidden: false,
      textContent: '',
      innerHTML: '',
      style: {},
      dataset: {},
      children: [],
      parentNode: dummyParent,
      parentElement: dummyParent,
      classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
      addEventListener() {},
      removeEventListener() {},
      setAttribute() {},
      getAttribute() { return ''; },
      append() {},
      appendChild() {},
      prepend() {},
      remove() {},
      focus() {},
      click() {},
      select() {},
      querySelector() { return mkEl(''); },
      querySelectorAll() { return []; },
      getBoundingClientRect() { return { left: 0, top: 0, width: 960, height: 540 }; },
      getContext() {
        return new Proxy({}, { get: (_, p) => (p === 'canvas' ? el : () => {}) });
      },
    };
    return el;
  }

  const els = {};
  const doc = {
    documentElement: { outerHTML: '<html></html>', classList: { add() {} }, dataset: {}, style: {} },
    body: mkEl('body'),
    head: mkEl('head'),
    activeElement: null,
    getElementById: (id) => els[id] || (els[id] = mkEl(id)),
    createElement: (tag) => mkEl(tag),
    addEventListener() {},
    querySelector() { return mkEl(''); },
    querySelectorAll() { return []; },
  };
  els.K = Object.assign(mkEl('K'), { value: '50' });
  els.cd = Object.assign(mkEl('cd'), { value: '16' });
  els.sc = Object.assign(mkEl('sc'), { value: '#1a1a18' });
  els.fc = Object.assign(mkEl('fc'), { value: '#2563eb' });
  els.fo = Object.assign(mkEl('fo'), { value: '30' });
  els.dh = Object.assign(mkEl('dh'), { value: '0' });

  const messageListeners = [];
  const ctx = {
    console,
    Math,
    Float32Array,
    Float64Array,
    Int32Array,
    Uint8Array,
    Array,
    Object,
    String,
    Number,
    Boolean,
    JSON,
    Map,
    Set,
    RegExp,
    Error,
    isFinite,
    isNaN,
    parseFloat,
    parseInt,
    Function,
    document: doc,
    devicePixelRatio: 1,
    ResizeObserver: class { observe() {} },
    getComputedStyle: () => ({ getPropertyValue: () => '#1a1a18' }),
    addEventListener: (t, f) => {
      if (t === 'message') messageListeners.push(f);
    },
    requestAnimationFrame: () => 0,
    setTimeout: () => 0,
    clearTimeout: () => {},
    StudioDB: { tx: () => Promise.resolve([]) },
    Bridge: { toast() {}, send() {} },
  };
  ctx.window = ctx;
  ctx.self = ctx;

  vm.runInNewContext(scriptCode, ctx);
  vm.runInNewContext(libCode, ctx);

  // Helper inside vm to ensure equation curves ('q') have their polyline populated before buildDoc()
  vm.runInNewContext(
    `function __prepareGeoData(d) {
      const out = JSON.parse(JSON.stringify(d));
      const sp = out.SP || [];
      if (Array.isArray(out.SC)) {
        out.SC = out.SC.map((scStr, i) => {
          const arr = JSON.parse(scStr);
          let changed = false;
          const p = sp[i] || {};
          Object.assign(PV, out.PV || {}, p);
          for (const q of arr) {
            if (q && q.t === 'q' && !q.pl && q.q) {
              q.pl = eqPts(q.q) || [];
              changed = true;
            }
          }
          return changed ? JSON.stringify(arr) : scStr;
        });
      }
      return out;
    }`,
    ctx
  );

  return function compileGeo(data) {
    const prepared = ctx.__prepareGeoData(data);
    let reply = null;
    for (const fn of messageListeners) {
      fn({
        data: { type: 'deck:compile', id: 1, data: prepared },
        source: { postMessage: (m) => { reply = m; } },
      });
    }
    if (!reply || reply.error) {
      throw new Error(reply ? reply.error : 'Geometri failed to compile');
    }

    const docHtml = reply.html;
    const stageStart = docHtml.indexOf('<div id="stage">');
    const navStart = docHtml.indexOf('<div id="nav">', stageStart);
    const navEnd = docHtml.indexOf('</div>', navStart) + 6;
    const scriptStart = docHtml.indexOf('<script>', navEnd) + 8;
    const scriptEnd = docHtml.lastIndexOf('</script>');

    if (stageStart === -1 || navStart === -1 || scriptStart === 7 || scriptEnd === -1) {
      throw new Error('Unexpected Geometri compiled HTML structure');
    }

    const stagePart = docHtml
      .slice(stageStart, navStart)
      .trim()
      .replace('<div id="stage">', '<div id="stage" style=";width:100%;height:100%;aspect-ratio:auto">');
    const navPart = docHtml.slice(navStart, navEnd).trim();
    const js = docHtml.slice(scriptStart, scriptEnd);

    return {
      html: stagePart + navPart,
      js,
      title: 'Animasi Geometri Responsif',
      ar: 9 / 16,
    };
  };
}

function buildStandaloneHtml(deck, forcePresent) {
  const compileKatex = createKatexCompiler();
  const compileGeo = createGeoCompiler();

  const out = JSON.parse(JSON.stringify(deck));
  if (!out || !Array.isArray(out.slides)) {
    throw new Error('Invalid deck JSON: "slides" must be an array');
  }

  for (const sl of out.slides) {
    const items = sl.items || (Array.isArray(sl) ? sl : []);
    for (const it of items) {
      if (it.t === 'w' && !it.ex && it.kind && it.data) {
        let ex;
        if (it.kind === 'geo') {
          ex = compileGeo(it.data);
        } else if (it.kind === 'katex') {
          ex = compileKatex(it.data);
        } else {
          throw new Error(`Unknown widget kind: ${it.kind}`);
        }
        if (it.title) ex.title = it.title;
        it.ex = ex;
        if (it.h == null && it.w) it.h = Math.round(it.w * ex.ar);
        delete it.data;
      }
    }
  }

  const projPayload = {
    tr: out.tr || 'slide',
    present: forcePresent ? true : !!out.present,
    slides: out.slides,
  };
  const projJson = JSON.stringify(projPayload).replace(/</g, '\\u003c');

  const slideHtml = fs.readFileSync(path.join(repoRoot, 'apps/slide/index.html'), 'utf8');
  const slideCss = fs.readFileSync(path.join(repoRoot, 'apps/slide/style.css'), 'utf8');
  const slideJs = fs.readFileSync(path.join(repoRoot, 'apps/slide/script.js'), 'utf8');

  const pjTag = '<script id="proj" type="application/json">' + projJson + '<\/script>';

  let html = slideHtml.replace(
    /<link[^>]*id="appcss"[^>]*>/,
    () => '<link rel="icon" href="data:,"><style>' + slideCss + '</style>'
  );
  html = html.replace(
    /<script[^>]*id="app"[^>]*><\/script>/,
    () => pjTag + '<script id="app">' + slideJs + '<\/script>'
  );

  return html;
}

function main() {
  const { inputPath, outputPath, forcePresent } = parseArgs(process.argv);
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input file not found: ${inputPath}`);
  }
  const deck = JSON.parse(fs.readFileSync(inputPath, 'utf8'));
  const html = buildStandaloneHtml(deck, forcePresent);

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, html, 'utf8');
  console.log(`Generated ${outputPath} (${deck.slides.length} slides)`);
}

try {
  main();
} catch (err) {
  console.error('Error:', err.message);
  process.exit(1);
}
