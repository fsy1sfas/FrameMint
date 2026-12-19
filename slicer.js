/* Sprite Sheet Slicer — companion to FrameMint. 100% local, no dependencies. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const els = {
    sheetInput: $('sheetInput'),
    demoBtn: $('demoBtn'),
    cols: $('cols'),
    rows: $('rows'),
    margin: $('margin'),
    spacing: $('spacing'),
    redrawBtn: $('redrawBtn'),
    sliceBtn: $('sliceBtn'),
    sliceStatus: $('sliceStatus'),
    preview: $('preview'),
    meta: $('meta'),
  };

  let sheet = null; // { img, name }

  function setStatus(text, cls) {
    els.sliceStatus.textContent = text || '';
    els.sliceStatus.className = 'status' + (cls ? ' ' + cls : '');
  }

  function readInt(el, fallback) {
    const n = parseInt(el.value, 10);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  }

  function gridInfo() {
    if (!sheet) return null;
    const cols = Math.max(1, readInt(els.cols, 1));
    const rows = Math.max(1, readInt(els.rows, 1));
    const margin = readInt(els.margin, 0);
    const spacing = readInt(els.spacing, 0);
    const W = sheet.img.naturalWidth, H = sheet.img.naturalHeight;
    const cellW = Math.floor((W - 2 * margin - (cols - 1) * spacing) / cols);
    const cellH = Math.floor((H - 2 * margin - (rows - 1) * spacing) / rows);
    if (cellW < 1 || cellH < 1) return null;
    return { cols, rows, margin, spacing, cellW, cellH };
  }

  function drawPreview() {
    const c = els.preview;
    if (!sheet) return;
    const img = sheet.img;
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0);
    const g = gridInfo();
    if (!g) {
      els.meta.textContent = `${img.naturalWidth}×${img.naturalHeight} · grid too large for this sheet`;
      return;
    }
    ctx.strokeStyle = 'rgba(88, 196, 221, 0.95)';
    ctx.lineWidth = 1;
    for (let r = 0; r < g.rows; r++) {
      for (let col = 0; col < g.cols; col++) {
        const x = g.margin + col * (g.cellW + g.spacing);
        const y = g.margin + r * (g.cellH + g.spacing);
        ctx.strokeRect(x + 0.5, y + 0.5, Math.max(1, g.cellW - 1), Math.max(1, g.cellH - 1));
      }
    }
    els.meta.textContent = `${img.naturalWidth}×${img.naturalHeight} · ${g.cols}×${g.rows} cells · ${g.cellW}×${g.cellH} px each`;
  }

  function loadImage(src, name) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve({ img, name });
      img.onerror = () => reject(new Error('Could not decode ' + name));
      img.src = src;
    });
  }

  async function setSheet(img, name) {
    sheet = { img, name };
    els.sliceBtn.disabled = false;
    drawPreview();
    setStatus(`Loaded ${name}: ${img.naturalWidth}×${img.naturalHeight}`, 'good');
  }

  els.sheetInput.addEventListener('change', async (e) => {
    const file = [...e.target.files].find((f) => f.type.startsWith('image/'));
    if (!file) { setStatus('Choose a PNG image.', 'bad'); return; }
    try {
      const url = URL.createObjectURL(file);
      const { img } = await loadImage(url, file.name);
      await setSheet(img, file.name);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    } catch (err) {
      setStatus('Load failed: ' + err.message, 'bad');
    }
  });

  els.demoBtn.addEventListener('click', async () => {
    const src = window.FRAMEMINT_SLICER_DEMO;
    if (!src) { setStatus('Demo sheet not available.', 'bad'); return; }
    try {
      const { img } = await loadImage(src, 'demo-sheet.png');
      await setSheet(img, 'demo-sheet.png');
    } catch (err) {
      setStatus('Demo failed: ' + err.message, 'bad');
    }
  });

  els.redrawBtn.addEventListener('click', () => {
    if (!sheet) { setStatus('Load a sheet first.', 'bad'); return; }
    drawPreview();
  });
  els.cols.addEventListener('change', drawPreview);
  els.rows.addEventListener('change', drawPreview);
  els.margin.addEventListener('change', drawPreview);
  els.spacing.addEventListener('change', drawPreview);

  // ---------- Minimal ZIP writer (store method, no compression) ----------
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

  function download(blob, name) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function canvasToBlob(c, type) {
    return new Promise((resolve, reject) => {
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob failed'))), type);
    });
  }

  async function slice() {
    if (!sheet) return;
    const g = gridInfo();
    if (!g) { setStatus('Grid does not fit: reduce columns/rows or margins.', 'bad'); return; }
    els.sliceBtn.disabled = true;
    setStatus('Slicing…');
    try {
      const files = [];
      let n = 0;
      for (let r = 0; r < g.rows; r++) {
        for (let c = 0; c < g.cols; c++) {
          const sx = g.margin + c * (g.cellW + g.spacing);
          const sy = g.margin + r * (g.cellH + g.spacing);
          const cell = document.createElement('canvas');
          cell.width = g.cellW; cell.height = g.cellH;
          const ctx = cell.getContext('2d');
          ctx.imageSmoothingEnabled = false;
          ctx.clearRect(0, 0, g.cellW, g.cellH);
          ctx.drawImage(sheet.img, sx, sy, g.cellW, g.cellH, 0, 0, g.cellW, g.cellH);
          const blob = await canvasToBlob(cell, 'image/png');
          const buf = new Uint8Array(await blob.arrayBuffer());
          n++;
          files.push({ name: 'frame_' + String(n).padStart(2, '0') + '.png', data: buf });
        }
      }
      const blob = zip(files);
      download(blob, 'sprite-frames.zip');
      setStatus(`Saved ${files.length} frames (${g.cellW}×${g.cellH} px each, ${(blob.size / 1024).toFixed(1)} KB).`, 'good');
    } catch (err) {
      setStatus('Slice failed: ' + err.message, 'bad');
    } finally {
      els.sliceBtn.disabled = false;
    }
  }

  els.sliceBtn.addEventListener('click', slice);

  if (window.FRAMEMINT_SLICER_DEMO) {
    loadImage(window.FRAMEMINT_SLICER_DEMO, 'demo-sheet.png')
      .then(({ img }) => { sheet = { img, name: 'demo-sheet.png' }; els.sliceBtn.disabled = false; drawPreview(); })
      .catch(() => {});
  }
})();
