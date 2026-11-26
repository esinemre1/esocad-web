// IMARCIHANBEYLI.NCZ -> Koordinatlı Vektörel SVG Üretici (ITRF96 / TM33)
// Kullanım: node generate_imar_svg.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseNCZ } from './NczScanner.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const INPUT_NCZ = path.join(__dirname, 'IMARCIHANBEYLI.NCZ');
const OUTPUT_SVG = path.join(__dirname, 'imar_cihanbeyli.svg');

// Profesyonel İmar Planı Tabaka Renk & Stil Haritası
const LAYER_STYLES = {
  ADAKENARI:           { color: '#1e293b', satColor: '#fde047', width: 1.45, dash: '' },
  ADAAYRIMI:           { color: '#2563eb', satColor: '#38bdf8', width: 1.15, dash: '5 3' },
  SM_DAIRE:            { color: '#d97706', satColor: '#fb923c', width: 1.15, dash: '' },
  SM_YAPILASMA:        { color: '#7c3aed', satColor: '#e879f9', width: 1.10, dash: '' },
  SM_TAKS:             { color: '#0f766e', satColor: '#2dd4bf', width: 1.10, dash: '' },
  SM_EMSAL:            { color: '#0369a1', satColor: '#60a5fa', width: 1.10, dash: '' },
  SM_YGEN:             { color: '#dc2626', satColor: '#f87171', width: 1.15, dash: '' },
  FONKSIYON_ADI:       { color: '#0f172a', satColor: '#ffffff', width: 1.05, dash: '' },
  SM_YAPI:             { color: '#9333ea', satColor: '#c084fc', width: 1.15, dash: '' },
  ADAPARK:             { color: '#16a34a', satColor: '#4ade80', width: 1.35, dash: '' },
  SM_REKREASYON:       { color: '#15803d', satColor: '#86efac', width: 1.25, dash: '' },
  SM_RESMI_KURUM:      { color: '#1d4ed8', satColor: '#93c5fd', width: 1.25, dash: '' },
  SM_BELEDIYE_HIZMET:  { color: '#1d4ed8', satColor: '#93c5fd', width: 1.25, dash: '' },
  SM_ONLEMLI_ALAN:     { color: '#ea580c', satColor: '#fb923c', width: 1.30, dash: '6 3' },
  EVLER:               { color: '#a21caf', satColor: '#f0abfc', width: 1.15, dash: '' },
  ROL_CEPHE:           { color: '#dc2626', satColor: '#fb7185', width: 1.20, dash: '' },
  PLANSINIRI:          { color: '#1d4ed8', satColor: '#60a5fa', width: 1.80, dash: '8 4' },
  'PLANSıNRı':         { color: '#1d4ed8', satColor: '#60a5fa', width: 1.80, dash: '8 4' },
  KADASTRO_NOKTA:      { color: '#dc2626', satColor: '#fca5a5', width: 1.00, dash: '' },
  NOKTA:               { color: '#e11d48', satColor: '#fda4af', width: 1.00, dash: '' }
};

function escXml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmt(n) {
  return Number.isFinite(n) ? (Math.round(n * 100) / 100).toString() : '0';
}

function sanitizeId(name) {
  return String(name || 'LAYER').replace(/[^A-Za-z0-9_-]/g, '_');
}

function isValidCoord(x, y) {
  return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) > 1 && Math.abs(y) > 1 && Math.abs(x) < 1e7 && Math.abs(y) < 1e7;
}

export function generateImarSvg(inputPath = INPUT_NCZ, outputPath = OUTPUT_SVG) {
  const buf = fs.readFileSync(inputPath);
  const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
  const parsed = parseNCZ(ab);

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

  // Küçük güvenlik payı (20 m)
  const pad = 20;
  minX = Math.floor(minX - pad);
  maxX = Math.ceil(maxX + pad);
  minY = Math.floor(minY - pad);
  maxY = Math.ceil(maxY + pad);

  const width = maxX - minX;
  const height = maxY - minY;
  const originX = minX;
  const originY = maxY; // SVG Y aşağı doğru olduğu için y_svg = originY - y_world

  // Tabaka bazlı geometri & yazı grupları
  const layerBuckets = new Map();
  const getBucket = (layerIdx) => {
    if (!layerBuckets.has(layerIdx)) {
      const rawName = (parsed.layers[layerIdx] || `TABAKA_${layerIdx}`).trim();
      layerBuckets.set(layerIdx, {
        idx: layerIdx,
        name: rawName,
        safeId: sanitizeId(rawName),
        paths: [],
        texts: [],
        count: 0
      });
    }
    return layerBuckets.get(layerIdx);
  };

  for (const e of parsed.entities) {
    if (!e.points || e.points.length === 0) continue;
    const b = getBucket(e.layer);

    if (e.kind === 'Line' && e.points.length >= 2) {
      const p0 = e.points[0], p1 = e.points[1];
      if (!isValidCoord(p0.x, p0.y) || !isValidCoord(p1.x, p1.y)) continue;
      b.paths.push(`M${fmt(p0.x - originX)} ${fmt(originY - p0.y)}L${fmt(p1.x - originX)} ${fmt(originY - p1.y)}`);
      b.count++;
    } else if ((e.kind === 'Polyline' || e.kind === 'Polygon') && e.points.length >= 2) {
      let seg = '';
      let validPts = 0;
      for (let i = 0; i < e.points.length; i++) {
        const p = e.points[i];
        if (!isValidCoord(p.x, p.y)) continue;
        seg += (validPts === 0 ? 'M' : 'L') + `${fmt(p.x - originX)} ${fmt(originY - p.y)}`;
        validPts++;
      }
      if (validPts >= 2) {
        if (e.kind === 'Polygon') seg += 'Z';
        b.paths.push(seg);
        b.count++;
      }
    } else if (e.kind === 'Circle') {
      const c = e.points[0];
      const r = e.radius;
      if (!isValidCoord(c.x, c.y) || !Number.isFinite(r) || r <= 0 || r > 5000) continue;
      const cx = c.x - originX;
      const cy = originY - c.y;
      // İki yarım yay ile tek path içinde hafif daire
      b.paths.push(`M${fmt(cx - r)} ${fmt(cy)}A${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx + r)} ${fmt(cy)}A${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx - r)} ${fmt(cy)}`);
      b.count++;
    } else if (e.kind === 'Arc') {
      const c = e.points[0];
      const r = e.radius;
      if (!isValidCoord(c.x, c.y) || !Number.isFinite(r) || r <= 0 || r > 5000) continue;
      const sa = Number.isFinite(e.startAngle) ? e.startAngle : 0;
      const ea = Number.isFinite(e.endAngle) ? e.endAngle : Math.PI;
      const cx = c.x - originX;
      const cy = originY - c.y;
      const x1 = cx + r * Math.cos(sa);
      const y1 = cy - r * Math.sin(sa);
      const x2 = cx + r * Math.cos(ea);
      const y2 = cy - r * Math.sin(ea);
      const delta = ((ea - sa) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2);
      if (delta < 1e-4) continue;
      if (delta >= Math.PI * 2 - 1e-4) {
        b.paths.push(`M${fmt(cx - r)} ${fmt(cy)}A${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx + r)} ${fmt(cy)}A${fmt(r)} ${fmt(r)} 0 1 0 ${fmt(cx - r)} ${fmt(cy)}`);
      } else {
        const largeArc = delta > Math.PI ? 1 : 0;
        b.paths.push(`M${fmt(x1)} ${fmt(y1)}A${fmt(r)} ${fmt(r)} 0 ${largeArc} 0 ${fmt(x2)} ${fmt(y2)}`);
      }
      b.count++;
    } else if (e.kind === 'Text' && e.text && e.text.trim()) {
      const p = e.points[0];
      if (!isValidCoord(p.x, p.y)) continue;
      const sx = fmt(p.x - originX);
      const sy = fmt(originY - p.y);
      const h = Math.max(1.2, Math.min(24, Number.isFinite(e.textHeight) && e.textHeight > 0 ? e.textHeight : 2.5));
      const rot = Number.isFinite(e.rotation) ? e.rotation : 0;
      const tf = Math.abs(rot) > 0.05 ? ` transform="rotate(${fmt(-rot)} ${sx} ${sy})"` : '';
      b.texts.push(`<text x="${sx}" y="${sy}" font-size="${fmt(h)}"${tf}>${escXml(e.text.trim())}</text>`);
      b.count++;
    }
  }

  // Sıralı tabaka listesi (çizim sırasına göre: arka plandan öne)
  const orderedLayers = Array.from(layerBuckets.values())
    .filter(b => b.count > 0)
    .sort((a, b) => a.idx - b.idx);

  const layersMeta = orderedLayers.map(b => {
    const st = LAYER_STYLES[b.name.toUpperCase()] || { color: '#334155', satColor: '#f8fafc', width: 1.15, dash: '' };
    return {
      id: `imar-layer-${b.safeId}`,
      name: b.name,
      color: st.color,
      satColor: st.satColor,
      count: b.count,
      geomCount: b.paths.length,
      textCount: b.texts.length
    };
  });

  // Gömülü CSS (tek başına tarayıcıda açılsa da mükemmel görünür + EsoCAD renk modlarını destekler)
  let cssRules = `
    svg { background: transparent; shape-rendering: geometricPrecision; }
    .imar-geom { fill: none; stroke-linecap: round; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
    .imar-texts { font-family: 'Segoe UI', Arial, sans-serif; font-weight: 600; paint-order: stroke; stroke: rgba(255,255,255,0.82); stroke-width: 0.35; stroke-linejoin: round; }
    svg.imar-mode-satellite .imar-texts { stroke: rgba(15,23,42,0.88); stroke-width: 0.48; }
    svg.imar-mode-mono .imar-geom { stroke: #111827 !important; }
    svg.imar-mode-mono .imar-texts { fill: #111827 !important; stroke: rgba(255,255,255,0.85); }
    svg.imar-hide-texts .imar-texts { display: none !important; }
  `;

  for (const b of orderedLayers) {
    const st = LAYER_STYLES[b.name.toUpperCase()] || { color: '#334155', satColor: '#f8fafc', width: 1.15, dash: '' };
    cssRules += `
    #imar-layer-${b.safeId} .imar-geom { stroke: ${st.color}; stroke-width: ${st.width}px;${st.dash ? ` stroke-dasharray: ${st.dash};` : ''} }
    #imar-layer-${b.safeId} .imar-texts { fill: ${st.color}; }
    svg.imar-mode-satellite #imar-layer-${b.safeId} .imar-geom { stroke: ${st.satColor}; stroke-width: ${(st.width + 0.2).toFixed(2)}px; }
    svg.imar-mode-satellite #imar-layer-${b.safeId} .imar-texts { fill: ${st.satColor}; }`;
  }

  const parts = [];
  parts.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" id="esocadImarSvgRoot" class="imar-mode-color" ` +
    `viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" preserveAspectRatio="none" ` +
    `data-source="${escXml(path.basename(inputPath))}" data-proj="ITRF33" ` +
    `data-min-x="${minX}" data-max-x="${maxX}" data-min-y="${minY}" data-max-y="${maxY}" ` +
    `data-origin-x="${originX}" data-origin-y="${originY}" ` +
    `data-entity-count="${parsed.entities.length}">`
  );
  parts.push(`  <metadata id="imarGeoMeta">${escXml(JSON.stringify({
    source: path.basename(inputPath),
    projection: 'ITRF33',
    epsg: 'EPSG:5255',
    crsLabel: 'ITRF96 / TM33',
    minX, maxX, minY, maxY, originX, originY, width, height,
    totalEntities: parsed.entities.length,
    layers: layersMeta
  }))}</metadata>`);
  parts.push(`  <style><![CDATA[${cssRules}\n  ]]></style>`);

  for (const b of orderedLayers) {
    parts.push(`  <g id="imar-layer-${b.safeId}" data-layer="${escXml(b.name)}" data-count="${b.count}">`);
    if (b.paths.length > 0) {
      // Büyük path'leri 3000 parçalık bloklara böl (tarayıcı GPU path optimizasyonu)
      const CHUNK = 3000;
      for (let i = 0; i < b.paths.length; i += CHUNK) {
        const d = b.paths.slice(i, i + CHUNK).join('');
        parts.push(`    <path class="imar-geom" d="${d}"/>`);
      }
    }
    if (b.texts.length > 0) {
      parts.push(`    <g class="imar-texts">${b.texts.join('')}</g>`);
    }
    parts.push(`  </g>`);
  }

  parts.push(`</svg>`);

  const svgStr = parts.join('\n');
  fs.writeFileSync(outputPath, svgStr, 'utf8');

  return {
    outputPath,
    sizeBytes: Buffer.byteLength(svgStr, 'utf8'),
    minX, maxX, minY, maxY, width, height,
    layerCount: orderedLayers.length,
    totalEntities: parsed.entities.length
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const argIn = process.argv[2] ? path.resolve(process.argv[2]) : INPUT_NCZ;
  const argOut = process.argv[3] ? path.resolve(process.argv[3]) : OUTPUT_SVG;
  const t0 = Date.now();
  const info = generateImarSvg(argIn, argOut);
  console.log(`Generated ${info.outputPath} in ${Date.now() - t0} ms`);
  console.log(`Size: ${(info.sizeBytes / 1024 / 1024).toFixed(2)} MB | Layers: ${info.layerCount} | Entities: ${info.totalEntities}`);
  console.log(`World Bounds (ITRF33): Y=${info.minX}..${info.maxX} (${info.width}m) | X=${info.minY}..${info.maxY} (${info.height}m)`);
}
