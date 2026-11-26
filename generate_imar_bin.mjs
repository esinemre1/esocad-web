// IMARCIHANBEYLI.NCZ -> 60 FPS İkili Vektör Formatı (.esobin / Float32Array) Üretici
// Kullanım: node generate_imar_bin.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseNCZ } from './NczScanner.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const INPUT_NCZ = path.join(__dirname, 'IMARCIHANBEYLI.NCZ');
const OUTPUT_BIN = path.join(__dirname, 'imar_cihanbeyli.esobin');

const LAYER_STYLES = {
  ADAKENARI:           { color: '#1e293b', satColor: '#fde047', width: 1.45, dash: [] },
  ADAAYRIMI:           { color: '#2563eb', satColor: '#38bdf8', width: 1.15, dash: [5, 3] },
  SM_DAIRE:            { color: '#d97706', satColor: '#fb923c', width: 1.15, dash: [] },
  SM_YAPILASMA:        { color: '#7c3aed', satColor: '#e879f9', width: 1.10, dash: [] },
  SM_TAKS:             { color: '#0f766e', satColor: '#2dd4bf', width: 1.10, dash: [] },
  SM_EMSAL:            { color: '#0369a1', satColor: '#60a5fa', width: 1.10, dash: [] },
  SM_YGEN:             { color: '#dc2626', satColor: '#f87171', width: 1.15, dash: [] },
  FONKSIYON_ADI:       { color: '#0f172a', satColor: '#ffffff', width: 1.05, dash: [] },
  SM_YAPI:             { color: '#9333ea', satColor: '#c084fc', width: 1.15, dash: [] },
  ADAPARK:             { color: '#16a34a', satColor: '#4ade80', width: 1.35, dash: [] },
  SM_REKREASYON:       { color: '#15803d', satColor: '#86efac', width: 1.25, dash: [] },
  SM_RESMI_KURUM:      { color: '#1d4ed8', satColor: '#93c5fd', width: 1.25, dash: [] },
  SM_BELEDIYE_HIZMET:  { color: '#1d4ed8', satColor: '#93c5fd', width: 1.25, dash: [] },
  SM_ONLEMLI_ALAN:     { color: '#ea580c', satColor: '#fb923c', width: 1.30, dash: [6, 3] },
  EVLER:               { color: '#a21caf', satColor: '#f0abfc', width: 1.15, dash: [] },
  ROL_CEPHE:           { color: '#dc2626', satColor: '#fb7185', width: 1.20, dash: [] },
  PLANSINIRI:          { color: '#1d4ed8', satColor: '#60a5fa', width: 1.80, dash: [8, 4] },
  'PLANSıNRı':         { color: '#1d4ed8', satColor: '#60a5fa', width: 1.80, dash: [8, 4] },
  KADASTRO_NOKTA:      { color: '#dc2626', satColor: '#fca5a5', width: 1.00, dash: [] },
  NOKTA:               { color: '#e11d48', satColor: '#fda4af', width: 1.00, dash: [] },
  'BİNA':              { color: '#b91c1c', satColor: '#f87171', width: 1.25, dash: [] },
  YOL:                 { color: '#475569', satColor: '#cbd5e1', width: 1.15, dash: [] },
  KALDIRIM:            { color: '#64748b', satColor: '#94a3b8', width: 0.95, dash: [] },
  DUVAR:               { color: '#78716c', satColor: '#d6d3d1', width: 1.00, dash: [] },
  SUNDURMA:            { color: '#1d4ed8', satColor: '#60a5fa', width: 1.00, dash: [4, 2] },
  PARSEL_NO:           { color: '#1d4ed8', satColor: '#93c5fd', width: 1.05, dash: [] },
  'BİNAKAT':           { color: '#0369a1', satColor: '#7dd3fc', width: 1.00, dash: [] }
};

function brightenForSatellite(rgbStr) {
  const m = String(rgbStr || '').match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
  if (!m) return '#fde047';
  const r = Math.min(255, Math.round(parseInt(m[1], 10) * 0.55 + 115));
  const g = Math.min(255, Math.round(parseInt(m[2], 10) * 0.55 + 115));
  const b = Math.min(255, Math.round(parseInt(m[3], 10) * 0.55 + 115));
  return `rgb(${r},${g},${b})`;
}

function resolveLayerStyle(name, nczColor) {
  const direct = LAYER_STYLES[name] || LAYER_STYLES[String(name || '').toUpperCase()];
  if (direct) return direct;
  const col = (nczColor && nczColor !== 'rgb(0,0,0)' && nczColor !== '#000000') ? nczColor : '#334155';
  return { color: col, satColor: brightenForSatellite(col), width: 1.10, dash: [] };
}

function sanitizeId(name) {
  return String(name || 'LAYER').replace(/[^A-Za-z0-9_-]/g, '_');
}

function isValidCoord(x, y) {
  return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) > 1 && Math.abs(y) > 1 && Math.abs(x) < 1e7 && Math.abs(y) < 1e7;
}

function pad4(n) {
  return (n + 3) & ~3;
}

export function generateImarBin(inputPath = INPUT_NCZ, outputPath = OUTPUT_BIN, options = {}) {
  const buf = fs.readFileSync(inputPath);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const parsed = parseNCZ(ab);
  const sourceName = options.sourceName || path.basename(inputPath);
  const crsLabel = options.crsLabel || 'ITRF96 / TM33 (Konya - Cihanbeyli)';
  const planKey = options.planKey || sanitizeId(path.basename(inputPath, path.extname(inputPath))).toLowerCase();

  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

  for (const e of parsed.entities) {
    if (!e.points || e.points.length === 0) continue;
    if (e.kind === 'Circle' || e.kind === 'Arc') {
      const c = e.points[0];
      const r = Number.isFinite(e.radius) && e.radius > 0 && e.radius < 10000 ? e.radius : 0;
      if (isValidCoord(c.x, c.y)) {
        if (c.x - r < minX) minX = c.x - r;
        if (c.x + r > maxX) maxX = c.x + r;
        if (c.y - r < minY) minY = c.y - r;
        if (c.y + r > maxY) maxY = c.y + r;
      }
      continue;
    }
    for (const p of e.points) {
      if (!isValidCoord(p.x, p.y)) continue;
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
  }

  const pad = 20;
  minX = Math.floor(minX - pad);
  maxX = Math.ceil(maxX + pad);
  minY = Math.floor(minY - pad);
  maxY = Math.ceil(maxY + pad);

  // Yerel Float32 merkezi (0.5 mm altı hassasiyet, standart Y-yukarı metre)
  const originX = minX;
  const originY = minY;

  const buckets = new Map();
  const getBucket = (layerIdx) => {
    if (!buckets.has(layerIdx)) {
      const rawName = (parsed.layers[layerIdx] || `TABAKA_${layerIdx}`).trim();
      buckets.set(layerIdx, {
        idx: layerIdx,
        name: rawName,
        safeId: sanitizeId(rawName),
        lines: [],     // x0, y0, x1, y1
        circles: [],   // cx, cy, r
        arcs: [],      // cx, cy, r, sa, ea
        polyMeta: [],  // offset, signedLen (neg=closed)
        polyVerts: [], // x, y
        textNums: [],  // x, y, h, rotDeg
        textStrs: [],  // string
        count: 0
      });
    }
    return buckets.get(layerIdx);
  };

  // Yoğun tarama/nokta bulutu olan tabakalardaki saf Point kalabalığını tespit et (60 FPS optimizasyonu)
  const layerPointCounts = new Map();
  for (const e of parsed.entities) {
    if (e.kind === 'Point') {
      layerPointCounts.set(e.layer, (layerPointCounts.get(e.layer) || 0) + 1);
    }
  }
  const skipPointsInLayer = new Set();
  for (const [lIdx, cnt] of layerPointCounts.entries()) {
    const ln = String(parsed.layers[lIdx] || '').toUpperCase();
    // 1000+ noktalı tarama/detay nokta bulutlarını (TR_PARK, TAKNOK, DETNOK, NOK vb.) atla
    if (cnt > 1000 || ln.startsWith('TR_') || ln === 'TAKNOK' || ln === 'DETNOK') {
      skipPointsInLayer.add(lIdx);
    }
  }

  for (const e of parsed.entities) {
    if (!e.points || e.points.length === 0) continue;
    const b = getBucket(e.layer);

    if (e.kind === 'Line' && e.points.length >= 2) {
      const p0 = e.points[0], p1 = e.points[1];
      if (!isValidCoord(p0.x, p0.y) || !isValidCoord(p1.x, p1.y)) continue;
      b.lines.push(p0.x - originX, p0.y - originY, p1.x - originX, p1.y - originY);
      b.count++;
    } else if ((e.kind === 'Polyline' || e.kind === 'Polygon') && e.points.length >= 2) {
      const pts = [];
      for (const p of e.points) {
        if (isValidCoord(p.x, p.y)) pts.push(p.x - originX, p.y - originY);
      }
      const vCount = pts.length / 2;
      if (vCount >= 2) {
        const offset = b.polyVerts.length / 2;
        b.polyMeta.push(offset, e.kind === 'Polygon' ? -vCount : vCount);
        for (let i = 0; i < pts.length; i++) b.polyVerts.push(pts[i]);
        b.count++;
      }
    } else if (e.kind === 'Circle') {
      const c = e.points[0];
      const r = e.radius;
      if (!isValidCoord(c.x, c.y) || !Number.isFinite(r) || r <= 0 || r > 5000) continue;
      b.circles.push(c.x - originX, c.y - originY, r);
      b.count++;
    } else if (e.kind === 'Arc') {
      const c = e.points[0];
      const r = e.radius;
      if (!isValidCoord(c.x, c.y) || !Number.isFinite(r) || r <= 0 || r > 5000) continue;
      const sa = Number.isFinite(e.startAngle) ? e.startAngle : 0;
      const ea = Number.isFinite(e.endAngle) ? e.endAngle : Math.PI;
      b.arcs.push(c.x - originX, c.y - originY, r, sa, ea);
      b.count++;
    } else if (e.kind === 'Text' && e.text && e.text.trim()) {
      const p = e.points[0];
      if (!isValidCoord(p.x, p.y)) continue;
      const h = Math.max(1.2, Math.min(24, Number.isFinite(e.textHeight) && e.textHeight > 0 ? e.textHeight : 2.5));
      const rot = Number.isFinite(e.rotation) ? e.rotation : 0;
      b.textNums.push(p.x - originX, p.y - originY, h, rot);
      b.textStrs.push(e.text.trim().replace(/\0/g, ''));
      b.count++;
    } else if ((e.kind === 'Point' && !skipPointsInLayer.has(e.layer)) || e.kind === 'Symbol') {
      const p = e.points[0];
      if (!isValidCoord(p.x, p.y)) continue;
      const lx = p.x - originX, ly = p.y - originY, d = 0.45;
      b.lines.push(lx - d, ly, lx + d, ly, lx, ly - d, lx, ly + d);
      b.count++;
    }
  }

  const ordered = Array.from(buckets.values())
    .filter(b => b.count > 0)
    .sort((a, b) => b.count - a.count);

  let exportedEntities = 0;
  // Her tabakanın ikili bloklarını hazırla
  const layerPayloads = ordered.map(b => {
    exportedEntities += b.count;
    const st = resolveLayerStyle(b.name, parsed.layerColors[b.idx]);
    const linesF32 = new Float32Array(b.lines);
    const circlesF32 = new Float32Array(b.circles);
    const arcsF32 = new Float32Array(b.arcs);
    const polyMetaI32 = new Int32Array(b.polyMeta);
    const polyVertsF32 = new Float32Array(b.polyVerts);
    const textNumsF32 = new Float32Array(b.textNums);
    const textBlobBuf = Buffer.from(b.textStrs.join('\0'), 'utf8');

    const meta = {
      id: `imar-layer-${b.safeId}`,
      name: b.name,
      color: st.color,
      satColor: st.satColor,
      width: st.width,
      dash: st.dash,
      count: b.count,
      lineCount: b.lines.length / 4,
      circleCount: b.circles.length / 3,
      arcCount: b.arcs.length / 5,
      polyCount: b.polyMeta.length / 2,
      polyVertCount: b.polyVerts.length / 2,
      textCount: b.textStrs.length,
      textBlobBytes: textBlobBuf.length
    };

    return { meta, linesF32, circlesF32, arcsF32, polyMetaI32, polyVertsF32, textNumsF32, textBlobBuf };
  });

  const headerMeta = {
    format: 'ESOBIN-v1',
    planKey,
    source: sourceName,
    projection: 'ITRF33',
    epsg: 'EPSG:5255',
    crsLabel,
    minX, maxX, minY, maxY,
    originX, originY,
    width: maxX - minX,
    height: maxY - minY,
    totalEntities: exportedEntities,
    layers: layerPayloads.map(p => p.meta)
  };

  const metaBuf = Buffer.from(JSON.stringify(headerMeta), 'utf8');
  const metaPaddedLen = pad4(metaBuf.length);

  // Toplam ikili boyutu hesapla
  let totalBytes = 12 + metaPaddedLen;
  for (const p of layerPayloads) {
    totalBytes += p.linesF32.byteLength;
    totalBytes += p.circlesF32.byteLength;
    totalBytes += p.arcsF32.byteLength;
    totalBytes += p.polyMetaI32.byteLength;
    totalBytes += p.polyVertsF32.byteLength;
    totalBytes += p.textNumsF32.byteLength;
    totalBytes += pad4(p.textBlobBuf.length);
  }

  const out = Buffer.alloc(totalBytes);
  let off = 0;
  out.write('ESOB', off, 4, 'ascii'); off += 4;
  out.writeUInt32LE(1, off); off += 4;
  out.writeUInt32LE(metaBuf.length, off); off += 4;
  metaBuf.copy(out, off); off += metaPaddedLen;

  const writeTyped = (ta) => {
    if (ta.byteLength === 0) return;
    Buffer.from(ta.buffer, ta.byteOffset, ta.byteLength).copy(out, off);
    off += ta.byteLength;
  };

  for (const p of layerPayloads) {
    writeTyped(p.linesF32);
    writeTyped(p.circlesF32);
    writeTyped(p.arcsF32);
    writeTyped(p.polyMetaI32);
    writeTyped(p.polyVertsF32);
    writeTyped(p.textNumsF32);
    if (p.textBlobBuf.length > 0) {
      p.textBlobBuf.copy(out, off);
      off += pad4(p.textBlobBuf.length);
    }
  }

  fs.writeFileSync(outputPath, out);
  return {
    outputPath,
    sizeBytes: out.length,
    layerCount: layerPayloads.length,
    totalEntities: exportedEntities,
    minX, maxX, minY, maxY
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const argIn = process.argv[2] ? path.resolve(process.argv[2]) : INPUT_NCZ;
  const argOut = process.argv[3] ? path.resolve(process.argv[3]) : OUTPUT_BIN;
  const argLabel = process.argv[4] || undefined;
  const t0 = Date.now();
  const info = generateImarBin(argIn, argOut, { crsLabel: argLabel });
  console.log(`Generated ${info.outputPath} in ${Date.now() - t0} ms`);
  console.log(`Size: ${(info.sizeBytes / 1024).toFixed(1)} KB (${(info.sizeBytes / 1024 / 1024).toFixed(2)} MB) | Layers: ${info.layerCount} | Entities: ${info.totalEntities}`);
}
