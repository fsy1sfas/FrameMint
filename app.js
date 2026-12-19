/* FrameMint — align sliced sprite frames by content anchor. No dependencies, no network. */
(() => {
  'use strict';

  const state = {
    frames: [],            // { name, w, h, data(ImageData), bbox, anchor, offset:{x,y}, delta:{x,y} }
    anchorMode: 'bottom',  // bottom | center | top | manual
    manual: { rx: 0.5, ry: 1.0 }, // manual anchor position relative to content bbox
    threshold: 8,
    padding: 4,
    selected: 0,
    playing: false,
    fps: 10,
    showOriginal: false,
    timer: null,
    canvas: { w: 0, h: 0, target: { x: 0, y: 0 } },
  };

  const els = {
    fileInput: document.getElementById('fileInput'),
    demoBtn: document.getElementById('demoBtn'),
    loadStatus: document.getElementById('loadStatus'),
    anchorTabs: document.getElementById('anchorTabs'),
    threshold: document.getElementById('threshold'),
    thresholdOut: document.getElementById('thresholdOut'),
    padding: document.getElementById('padding'),
    padOut: document.getElementById('padOut'),
    manualBox: document.getElementById('manualBox'),
    manX: document.getElementById('manX'), manY: document.getElementById('manY'),
    manXOut: document.getElementById('manXOut'), manYOut: document.getElementById('manYOut'),
    realign: document.getElementById('realign'),
    exportPngs: document.getElementById('exportPngs'),
    exportPreview: document.getElementById('exportPreview'),
    exportStatus: document.getElementById('exportStatus'),
    preview: document.getElementById('preview'),
    compare: document.getElementById('compare'),
    frameLabel: document.getElementById('frameLabel'),
    frameMeta: document.getElementById('frameMeta'),
    playBtn: document.getElementById('playBtn'),
    prevBtn: document.getElementById('prevBtn'),
    nextBtn: document.getElementById('nextBtn'),
    fps: document.getElementById('fps'),
    showOriginal: document.getElementById('showOriginal'),
    compareLabel: document.getElementById('compareLabel'),
    offX: document.getElementById('offX'),
    offY: document.getElementById('offY'),
    offXOut: document.getElementById('offXOut'),
    offYOut: document.getElementById('offYOut'),
    stats: document.getElementById('stats'),
  };

  // ---------- Image loading ----------
  function loadImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        const data = ctx.getImageData(0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        resolve({ data, w: c.width, h: c.height });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not decode ' + file.name)); };
      img.src = url;
    });
  }

  function loadDataUrl(name, dataUrl) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth; c.height = img.naturalHeight;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(img, 0, 0);
        resolve({ name, data: ctx.getImageData(0, 0, c.width, c.height), w: c.width, h: c.height });
      };
      img.onerror = () => reject(new Error('Could not decode ' + name));
      img.src = dataUrl;
    });
  }

  // ---------- Content measurement ----------
  function measureBBox(imageData, w, h, threshold) {
    const px = imageData.data;
    let hasAlpha = false;
    for (let i = 3; i < px.length; i += 4) { if (px[i] < 250) { hasAlpha = true; break; } }
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        let solid;
        if (hasAlpha) {
          solid = px[i + 3] > threshold;
        } else {
          const lum = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          solid = lum < 235;
        }
        if (solid) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return { minX: 0, minY: 0, maxX: w - 1, maxY: h - 1, w, h, empty: true };
    return { minX, minY, maxX, maxY, w: maxX - minX + 1, h: maxY - minY + 1, empty: false };
  }

  function pickAnchor(bbox, mode) {
    switch (mode) {
      case 'top': return { x: bbox.minX + bbox.w / 2, y: bbox.minY };
      case 'manual': return { x: bbox.minX + bbox.w * state.manual.rx, y: bbox.minY + bbox.h * state.manual.ry };
      case 'center': return { x: bbox.minX + bbox.w / 2, y: bbox.minY + bbox.h / 2 };
      case 'bottom':
      default: return { x: bbox.minX + bbox.w / 2, y: bbox.maxY + 1 };
    }
  }

  function median(arr) {
    const s = [...arr].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  // ---------- Alignment ----------
  function alignAll() {
    if (!state.frames.length) return;
    const p = state.padding;
    for (const f of state.frames) {
      f.bbox = measureBBox(f.data, f.w, f.h, state.threshold);
      f.anchor = pickAnchor(f.bbox, state.anchorMode);
    }
    const maxW = Math.max(...state.frames.map(f => f.w));
    const maxH = Math.max(...state.frames.map(f => f.h));
    const cw = maxW + p * 2, ch = maxH + p * 2;
    let tx, ty;
    switch (state.anchorMode) {
      case 'top': tx = cw / 2; ty = p; break;
      case 'bottom': tx = cw / 2; ty = ch - p; break;
      case 'manual':
        tx = p + (maxW) * state.manual.rx;
        ty = p + (maxH) * state.manual.ry;
        break;
      case 'center':
      default: tx = cw / 2; ty = ch / 2; break;
    }
    state.canvas = { w: cw, h: ch, target: { x: tx, y: ty } };
    for (const f of state.frames) {
      f.delta = { x: tx - f.anchor.x, y: ty - f.anchor.y };
    }
    render();
  }

  function anchorSpread(frames) {
    if (!frames.length) return { x: 0, y: 0 };
    const xs = frames.map(f => f.anchor.x), ys = frames.map(f => f.anchor.y);
    return { x: Math.max(...xs) - Math.min(...xs), y: Math.max(...ys) - Math.min(...ys) };
  }

  // ---------- Rendering ----------
  // Draw frame image (with offsets and alignment delta) into a target rect using nearest-neighbor.
  function drawAligned(ctx, f, targetW, targetH, showGuides) {
    const cw = state.canvas.w, ch = state.canvas.h;
    const s = Math.min(targetW / cw, targetH / ch);
    const dw = cw * s, dh = ch * s;
    const ox = (targetW - dw) / 2, oy = (targetH - dh) / 2;
    const src = document.createElement('canvas');
    src.width = f.w; src.height = f.h;
    src.getContext('2d').putImageData(f.data, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(s, 0, 0, s, ox, oy);
    ctx.drawImage(src, Math.round(f.delta.x + f.offset.x), Math.round(f.delta.y + f.offset.y));
    ctx.restore();

    if (showGuides) {
      ctx.save();
      ctx.strokeStyle = 'rgba(88,196,221,.65)';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1;
      const gy = oy + state.canvas.target.y * s;
      const gx = ox + state.canvas.target.x * s;
      ctx.beginPath(); ctx.moveTo(ox, gy); ctx.lineTo(ox + dw, gy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(gx, oy); ctx.lineTo(gx, oy + dh); ctx.stroke();
      ctx.restore();
    }
  }

  function drawOriginal(ctx, f, targetW, targetH) {
    const s = Math.min(targetW / f.w, targetH / f.h);
    const dw = f.w * s, dh = f.h * s;
    const ox = (targetW - dw) / 2, oy = (targetH - dh) / 2;
    const src = document.createElement('canvas');
    src.width = f.w; src.height = f.h;
    src.getContext('2d').putImageData(f.data, 0, 0);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.setTransform(s, 0, 0, s, ox, oy);
    ctx.drawImage(src, f.offset.x, f.offset.y);
    ctx.restore();
    ctx.save();
    ctx.strokeStyle = 'rgba(240,180,41,.7)';
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(ox + 0.5, oy + 0.5, dw - 1, dh - 1);
    ctx.restore();
  }

  function drawCanvas(canvas, f, mode) {
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!f) return;
    if (mode === 'aligned') drawAligned(ctx, f, canvas.width, canvas.height, true);
    else drawOriginal(ctx, f, canvas.width, canvas.height);
  }

  function render() {
    if (!state.frames.length) { els.frameLabel.textContent = 'No frames loaded'; els.frameMeta.textContent = ''; return; }
    const f = state.frames[state.selected];
    els.frameLabel.textContent = `${f.name} (${state.selected + 1}/${state.frames.length})`;
    els.frameMeta.textContent = `content ${f.bbox.w}×${f.bbox.h} at (${f.bbox.minX},${f.bbox.minY}) · anchor (${Math.round(f.anchor.x)},${Math.round(f.anchor.y)})`;
    drawCanvas(els.preview, f, 'aligned');
    drawCanvas(els.compare, f, state.showOriginal ? 'original' : 'aligned');
    els.compareLabel.textContent = state.showOriginal ? 'Original slice (unaligned)' : `Aligned to ${state.anchorMode} anchor`;
    updateStats();
  }

  function updateStats() {
    const spread = anchorSpread(state.frames);
    const deltas = state.frames.map(f => f.delta);
    const dxr = Math.max(...deltas.map(d => d.x)) - Math.min(...deltas.map(d => d.x));
    const dyr = Math.max(...deltas.map(d => d.y)) - Math.min(...deltas.map(d => d.y));
    els.stats.innerHTML = `
      <div><span>Frames</span><span>${state.frames.length}</span></div>
      <div><span>Anchor mode</span><span>${state.anchorMode}</span></div>
      <div><span>Anchor spread (before)</span><span>${spread.x.toFixed(0)} × ${spread.y.toFixed(0)} px</span></div>
      <div><span>Corrections applied</span><span>${dxr.toFixed(0)} × ${dyr.toFixed(0)} px</span></div>
      <div><span>Output canvas</span><span>${state.canvas.w} × ${state.canvas.h}</span></div>`;
  }

  // ---------- UI events ----------
  els.fileInput.addEventListener('change', async (e) => {
    const files = [...e.target.files].filter(f => f.type.startsWith('image/'));
    if (!files.length) { els.loadStatus.textContent = 'Choose PNG files.'; els.loadStatus.className = 'status bad'; return; }
    els.loadStatus.textContent = `Loading ${files.length} frame(s)…`;
    try {
      const frames = [];
      for (const file of files) {
        const { data, w, h } = await loadImage(file);
        frames.push({ name: file.name, w, h, data, bbox: null, anchor: null, offset: { x: 0, y: 0 }, delta: { x: 0, y: 0 } });
      }
      frames.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      state.frames = frames;
      state.selected = 0;
      syncOffsetSliders();
      alignAll();
      els.loadStatus.textContent = `${frames.length} frames loaded · ${frames[0].w}×${frames[0].h}`;
      els.loadStatus.className = 'status good';
    } catch (err) {
      els.loadStatus.textContent = 'Load failed: ' + err.message;
      els.loadStatus.className = 'status bad';
    }
  });

  els.demoBtn.addEventListener('click', async () => {
    const demo = Array.isArray(window.FRAMEMINT_DEMO) ? window.FRAMEMINT_DEMO : [];
    if (!demo.length) { els.loadStatus.textContent = 'Demo data not loaded.'; els.loadStatus.className = 'status bad'; return; }
    els.loadStatus.textContent = `Loading built-in demo (${demo.length} frames)…`;
    try {
      const frames = [];
      for (const d of demo) {
        const { data, w, h } = await loadDataUrl(d.name, d.data);
        frames.push({ name: d.name, w, h, data, bbox: null, anchor: null, offset: { x: 0, y: 0 }, delta: { x: 0, y: 0 } });
      }
      frames.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      state.frames = frames;
      state.selected = 0;
      syncOffsetSliders();
      alignAll();
      els.loadStatus.textContent = `示例已载入：${frames.length} 帧 · 点「Play」查看对齐后效果 · ${frames[0].w}×${frames[0].h}`;
      els.loadStatus.className = 'status good';
    } catch (err) {
      els.loadStatus.textContent = 'Demo failed: ' + err.message;
      els.loadStatus.className = 'status bad';
    }
  });

  els.anchorTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-anchor]');
    if (!btn) return;
    state.anchorMode = btn.dataset.anchor;
    els.anchorTabs.querySelectorAll('button').forEach(b => b.classList.toggle('active', b === btn));
    els.manualBox.style.display = state.anchorMode === 'manual' ? 'block' : 'none';
    alignAll();
  });

  els.threshold.addEventListener('input', () => {
    state.threshold = +els.threshold.value;
    els.thresholdOut.textContent = state.threshold;
    alignAll();
  });

  els.padding.addEventListener('input', () => {
    state.padding = +els.padding.value;
    els.padOut.textContent = state.padding + ' px';
    alignAll();
  });

  els.manX.addEventListener('input', () => {
    state.manual.rx = +els.manX.value / 100;
    els.manXOut.textContent = els.manX.value + '%';
    alignAll();
  });
  els.manY.addEventListener('input', () => {
    state.manual.ry = +els.manY.value / 100;
    els.manYOut.textContent = els.manY.value + '%';
    alignAll();
  });

  els.realign.addEventListener('click', alignAll);
  els.showOriginal.addEventListener('change', () => { state.showOriginal = els.showOriginal.checked; render(); });

  els.prevBtn.addEventListener('click', () => step(-1));
  els.nextBtn.addEventListener('click', () => step(1));

  function step(d) {
    if (!state.frames.length) return;
    state.selected = (state.selected + d + state.frames.length) % state.frames.length;
    syncOffsetSliders();
    render();
  }

  els.fps.addEventListener('change', () => {
    state.fps = Math.max(1, Math.min(30, +els.fps.value || 10));
    if (state.playing) { clearInterval(state.timer); state.timer = setInterval(() => step(1), 1000 / state.fps); }
  });

  els.playBtn.addEventListener('click', () => {
    if (!state.frames.length) return;
    state.playing = !state.playing;
    els.playBtn.textContent = state.playing ? '⏸ Pause' : '▶ Play';
    if (state.playing) {
      state.timer = setInterval(() => step(1), 1000 / state.fps);
    } else {
      clearInterval(state.timer);
    }
  });

  els.offX.addEventListener('input', () => {
    state.frames[state.selected].offset.x = +els.offX.value;
    els.offXOut.textContent = els.offX.value;
    render();
  });
  els.offY.addEventListener('input', () => {
    state.frames[state.selected].offset.y = +els.offY.value;
    els.offYOut.textContent = els.offY.value;
    render();
  });

  function syncOffsetSliders() {
    const f = state.frames[state.selected];
    if (!f) return;
    els.offX.value = f.offset.x; els.offY.value = f.offset.y;
    els.offXOut.textContent = f.offset.x; els.offYOut.textContent = f.offset.y;
  }

  window.addEventListener('keydown', (e) => {
    if (e.target.matches('input, select, textarea')) return;
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); step(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  });

  // ---------- Export ----------
  function alignedCanvas(f) {
    const c = document.createElement('canvas');
    c.width = state.canvas.w; c.height = state.canvas.h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    const src = document.createElement('canvas');
    src.width = f.w; src.height = f.h;
    src.getContext('2d').putImageData(f.data, 0, 0);
    const dx = Math.round(f.delta.x + f.offset.x);
    const dy = Math.round(f.delta.y + f.offset.y);
    ctx.drawImage(src, dx, dy);
    return c;
  }

  function canvasToBlob(canvas, type) {
    return new Promise((resolve) => canvas.toBlob(resolve, type));
  }

  // Minimal ZIP writer (store method, no compression) — avoids external libraries.
  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      let c = (crc ^ bytes[i]) & 0xFF;
      for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xEDB88320 & -(c & 1));
      crc = (crc >>> 8) ^ c;
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }
  function zip(files) {
    const chunks = [], central = [];
    let offset = 0;
    const enc = new TextEncoder();
    for (const file of files) {
      const name = enc.encode(file.name);
      const data = file.data;
      const crc = crc32(data);
      const local = new Uint8Array(30 + name.length);
      const dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(8, 0, true);
      dv.setUint32(14, crc, true);
      dv.setUint32(18, data.length, true);
      dv.setUint32(22, data.length, true);
      dv.setUint16(26, name.length, true);
      local.set(name, 30);
      chunks.push(local, data);
      const cd = new Uint8Array(46 + name.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint32(42, offset, true);
      cd.set(name, 46);
      central.push(cd);
      offset += local.length + data.length;
    }
    const centralSize = central.reduce((a, b) => a + b.length, 0);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);
    return new Blob([...chunks, ...central, end], { type: 'application/zip' });
  }

  async function exportPngs() {
    if (!state.frames.length) return;
    els.exportStatus.textContent = 'Building PNGs…';
    const files = [];
    for (let i = 0; i < state.frames.length; i++) {
      const c = alignedCanvas(state.frames[i]);
      const blob = await canvasToBlob(c, 'image/png');
      const buf = new Uint8Array(await blob.arrayBuffer());
      const base = state.frames[i].name.replace(/\.[^.]+$/, '').replace(/[^\w.\-]+/g, '_');
      files.push({ name: base + '_aligned.png', data: buf });
    }
    const blob = zip(files);
    download(blob, 'framemint-aligned.zip');
    els.exportStatus.textContent = `Saved ${files.length} aligned PNGs (${(blob.size / 1024).toFixed(1)} KB).`;
    els.exportStatus.className = 'status good';
  }

  // Self-contained HTML preview (no GIF encoder needed): loops the aligned PNGs.
  async function exportPreview() {
    if (!state.frames.length) return;
    els.exportStatus.textContent = 'Building HTML preview…';
    const dataUrls = [];
    for (const f of state.frames) {
      const c = alignedCanvas(f);
      dataUrls.push(c.toDataURL('image/png'));
    }
    const fps = state.fps;
    const first = alignedCanvas(state.frames[0]);
    const html = `<!doctype html><meta charset="utf-8"><title>FrameMint preview</title>
<body style="margin:0;background:#0e1116;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:100vh;color:#8b98a9;font:13px system-ui">
<canvas id="c" width="${first.width}" height="${first.height}" style="image-rendering:pixelated;background:#0a0d11;border-radius:8px"></canvas>
<div style="margin-top:10px">FrameMint aligned preview · ${state.frames.length} frames · ${fps} fps</div>
<script>
const frames=${JSON.stringify(dataUrls)},fps=${fps};let i=0;
const imgs=frames.map(s=>{const im=new Image();im.src=s;return im;});
const ctx=document.getElementById('c').getContext('2d');ctx.imageSmoothingEnabled=false;
imgs[0].onload=()=>{setInterval(()=>{const im=imgs[i=(i+1)%imgs.length];ctx.clearRect(0,0,${first.width},${first.height});ctx.drawImage(im,0,0);},1000/fps);};
<\\/script></body>`;
    const blob = new Blob([html], { type: 'text/html' });
    download(blob, 'framemint-preview.html');
    els.exportStatus.textContent = `Saved HTML preview (${(blob.size / 1024).toFixed(1)} KB).`;
    els.exportStatus.className = 'status good';
  }

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  els.exportPngs.addEventListener('click', exportPngs);
  els.exportPreview.addEventListener('click', exportPreview);

  syncOffsetSliders();
})();
