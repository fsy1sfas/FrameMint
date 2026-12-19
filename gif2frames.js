/* GIF Frame Extractor — companion to FrameMint. Runs fully in the browser with WebCodecs ImageDecoder. */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const els = {
    gifInput: $('gifInput'),
    demoBtn: $('demoBtn'),
    exportBtn: $('exportBtn'),
    prevBtn: $('prevBtn'),
    nextBtn: $('nextBtn'),
    preview: $('preview'),
    frameLabel: $('frameLabel'),
    loadStatus: $('loadStatus'),
    exportStatus: $('exportStatus'),
  };

  let gif = null; // { name, frames: [{blob, w, h, duration}] }
  let idx = 0;

  function setStatus(el, text, cls) {
    el.textContent = text || '';
    el.className = 'status' + (cls ? ' ' + cls : '');
  }

  function dataUrlToBuffer(dataUrl) {
    const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function canvasToBlob(c, type) {
    return new Promise((resolve, reject) => {
      c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG encode failed'))), type);
    });
  }

  async function decodeFrames(buffer, type) {
    if (typeof ImageDecoder === 'undefined') {
      throw new Error('This browser has no ImageDecoder. Use Chrome or Edge.');
    }
    const decoder = new ImageDecoder({ data: buffer, type: type || 'image/gif' });
    await decoder.completed;
    // For animated images the track list resolves asynchronously; selectedTrack is null before ready.
    if (decoder.tracks && decoder.tracks.ready) await decoder.tracks.ready;
    const track = decoder.tracks.selectedTrack;
    const count = track ? track.frameCount : 1;
    const frames = [];
    for (let i = 0; i < count; i++) {
      const { image } = await decoder.decode({ frameIndex: i });
      const w = image.displayWidth;
      const h = image.displayHeight;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, 0);
      const duration = image.duration ? image.duration / 1e6 : 0; // microseconds -> seconds
      image.close();
      const blob = await canvasToBlob(c, 'image/png');
      frames.push({ blob, w, h, duration });
    }
    if (typeof decoder.close === 'function') decoder.close();
    return frames;
  }

  async function renderFrame() {
    if (!gif || !gif.frames[idx]) return;
    const f = gif.frames[idx];
    const c = els.preview;
    c.width = f.w; c.height = f.h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, f.w, f.h);
    const bmp = await createImageBitmap(f.blob);
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    els.frameLabel.textContent = `Frame ${idx + 1} / ${gif.frames.length}`;
  }

  async function setGif(frames, name, statusEl) {
    gif = { name, frames };
    idx = 0;
    els.exportBtn.disabled = frames.length === 0;
    await renderFrame();
    const f = frames[0];
    const fps = f.duration ? Math.round(1 / f.duration) : 0;
    setStatus(statusEl || els.loadStatus,
      `Loaded ${name}: ${frames.length} frame(s), ${f.w}×${f.h}${fps ? ` @ ~${fps} fps` : ''}.`, 'good');
  }

  els.gifInput.addEventListener('change', async (e) => {
    const file = [...e.target.files].find((f) => f.type.startsWith('image/'));
    if (!file) { setStatus(els.loadStatus, 'Choose a GIF file.', 'bad'); return; }
    setStatus(els.loadStatus, 'Decoding GIF…');
    try {
      const buffer = await file.arrayBuffer();
      const frames = await decodeFrames(buffer, file.type || 'image/gif');
      await setGif(frames, file.name, els.loadStatus);
    } catch (err) {
      setStatus(els.loadStatus, 'Decode failed: ' + err.message, 'bad');
    }
  });

  async function loadDemo() {
    const src = window.FRAMEMINT_GIF_DEMO;
    if (!src) { setStatus(els.loadStatus, 'Demo GIF not available.', 'bad'); return; }
    setStatus(els.loadStatus, 'Decoding demo GIF…');
    try {
      const frames = await decodeFrames(dataUrlToBuffer(src), 'image/gif');
      await setGif(frames, 'demo.gif', els.loadStatus);
    } catch (err) {
      setStatus(els.loadStatus, 'Demo failed: ' + err.message, 'bad');
    }
  }

  els.demoBtn.addEventListener('click', loadDemo);

  els.prevBtn.addEventListener('click', () => {
    if (!gif || !gif.frames.length) return;
    idx = (idx - 1 + gif.frames.length) % gif.frames.length;
    renderFrame();
  });
  els.nextBtn.addEventListener('click', () => {
    if (!gif || !gif.frames.length) return;
    idx = (idx + 1) % gif.frames.length;
    renderFrame();
  });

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

  async function exportAll() {
    if (!gif) return;
    els.exportBtn.disabled = true;
    setStatus(els.exportStatus, 'Building ZIP…');
    try {
      const files = [];
      for (let i = 0; i < gif.frames.length; i++) {
        const f = gif.frames[i];
        files.push({ name: 'frame_' + String(i + 1).padStart(2, '0') + '.png', data: new Uint8Array(await f.blob.arrayBuffer()) });
      }
      const blob = zip(files);
      download(blob, 'gif-frames.zip');
      setStatus(els.exportStatus, `Saved ${files.length} PNG frames (${(blob.size / 1024).toFixed(1)} KB).`, 'good');
    } catch (err) {
      setStatus(els.exportStatus, 'Export failed: ' + err.message, 'bad');
    } finally {
      els.exportBtn.disabled = false;
    }
  }
  els.exportBtn.addEventListener('click', exportAll);

  // Auto-load the built-in demo for a first impression.
  if (window.FRAMEMINT_GIF_DEMO) loadDemo();
})();
