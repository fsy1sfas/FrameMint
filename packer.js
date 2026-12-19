/* Sprite Sheet Packer — companion to FrameMint. Packs PNG frames into one sheet, 100% local. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const els = {
    frameInput: $('frameInput'),
    demoBtn: $('demoBtn'),
    cols: $('cols'),
    padding: $('padding'),
    redrawBtn: $('redrawBtn'),
    exportBtn: $('exportBtn'),
    exportStatus: $('exportStatus'),
    loadStatus: $('loadStatus'),
    meta: $('meta'),
    preview: $('preview'),
  };

  let frames = []; // [{name, img}]

  function setStatus(el, text, cls) {
    el.textContent = text || '';
    el.className = 'status' + (cls ? ' ' + cls : '');
  }

  function readInt(el, fallback, min) {
    const n = parseInt(el.value, 10);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, n);
  }

  function loadImage(src, name) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ name, img });
      img.onerror = () => reject(new Error('Could not decode ' + name));
      img.src = src;
    });
  }

  function sortFrames(list) {
    return list.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  }

  function layout() {
    if (!frames.length) return null;
    const cols = readInt(els.cols, 4, 1);
    const padding = readInt(els.padding, 0, 0);
    const rows = Math.ceil(frames.length / cols);
    const cellW = Math.max(...frames.map((f) => f.img.naturalWidth));
    const cellH = Math.max(...frames.map((f) => f.img.naturalHeight));
    return {
      cols, rows, padding, cellW, cellH,
      sheetW: cols * cellW + (cols - 1) * padding,
      sheetH: rows * cellH + (rows - 1) * padding,
    };
  }

  function paint(ctx, L) {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, L.sheetW, L.sheetH);
    frames.forEach((f, i) => {
      const col = i % L.cols;
      const row = Math.floor(i / L.cols);
      const x = col * (L.cellW + L.padding) + Math.floor((L.cellW - f.img.naturalWidth) / 2);
      const y = row * (L.cellH + L.padding) + Math.floor((L.cellH - f.img.naturalHeight) / 2);
      ctx.drawImage(f.img, x, y);
    });
  }

  function drawPreview() {
    const L = layout();
    if (!L) return;
    const c = els.preview;
    c.width = L.sheetW; c.height = L.sheetH;
    const ctx = c.getContext('2d');
    paint(ctx, L);
    els.meta.textContent = `${frames.length} frames · ${L.cols} cols × ${L.rows} rows · cell ${L.cellW}×${L.cellH} · sheet ${L.sheetW}×${L.sheetH}`;
    els.exportBtn.disabled = false;
  }

  async function setFrames(list, label) {
    frames = sortFrames(list);
    drawPreview();
    setStatus(els.loadStatus, `Loaded ${frames.length} frame(s)${label ? ' from ' + label : ''}.`, 'good');
  }

  els.frameInput.addEventListener('change', async (e) => {
    const files = [...e.target.files].filter((f) => f.type.startsWith('image/'));
    if (!files.length) { setStatus(els.loadStatus, 'Choose PNG frames.', 'bad'); return; }
    setStatus(els.loadStatus, `Loading ${files.length} frame(s)…`);
    try {
      const list = [];
      for (const file of files) {
        const url = URL.createObjectURL(file);
        const item = await loadImage(url, file.name);
        list.push(item);
        setTimeout(() => URL.revokeObjectURL(url), 5000);
      }
      await setFrames(list, 'files');
    } catch (err) {
      setStatus(els.loadStatus, 'Load failed: ' + err.message, 'bad');
    }
  });

  els.demoBtn.addEventListener('click', async () => {
    const demo = Array.isArray(window.FRAMEMINT_DEMO) ? window.FRAMEMINT_DEMO : [];
    if (!demo.length) { setStatus(els.loadStatus, 'Demo frames not available.', 'bad'); return; }
    try {
      const list = [];
      for (const d of demo) list.push(await loadImage(d.data, d.name));
      await setFrames(list, 'built-in demo');
    } catch (err) {
      setStatus(els.loadStatus, 'Demo failed: ' + err.message, 'bad');
    }
  });

  els.redrawBtn.addEventListener('click', drawPreview);
  els.cols.addEventListener('change', drawPreview);
  els.padding.addEventListener('change', drawPreview);

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function exportSheet() {
    const L = layout();
    if (!L) return;
    const c = document.createElement('canvas');
    c.width = L.sheetW; c.height = L.sheetH;
    paint(c.getContext('2d'), L);
    setStatus(els.exportStatus, 'Encoding PNG…');
    c.toBlob((blob) => {
      if (!blob) { setStatus(els.exportStatus, 'PNG encode failed.', 'bad'); return; }
      download(blob, 'sprite-sheet.png');
      setStatus(els.exportStatus, `Saved sprite-sheet.png (${L.sheetW}×${L.sheetH}, ${(blob.size / 1024).toFixed(1)} KB).`, 'good');
    }, 'image/png');
  }
  els.exportBtn.addEventListener('click', exportSheet);

  // Auto-load the 8 built-in demo frames for a first impression.
  if (Array.isArray(window.FRAMEMINT_DEMO) && window.FRAMEMINT_DEMO.length) {
    (async () => {
      try {
        const list = [];
        for (const d of window.FRAMEMINT_DEMO) list.push(await loadImage(d.data, d.name));
        await setFrames(list, 'built-in demo');
      } catch (err) {
        setStatus(els.loadStatus, 'Demo failed: ' + err.message, 'bad');
      }
    })();
  }
})();
