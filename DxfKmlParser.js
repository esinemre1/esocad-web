/**
 * DxfKmlParser.js
 * AutoCAD DXF (R12–R2018 ASCII) & Google Earth KML Parser for EsoCAD
 * Zero external dependencies — supports Layers, ACI/TrueColor, Bulges, Blocks (INSERT),
 * LWPOLYLINE, POLYLINE/VERTEX, LINE, ARC, CIRCLE, ELLIPSE, SPLINE, TEXT, MTEXT, SOLID,
 * and KML Folders, Styles (aabbggrr), MultiGeometry, Points, LineStrings, Polygons.
 */

// Standart AutoCAD Renk İndeksi (ACI 1..255) ana paleti + dinamik HSV fallback
const ACI_BASE = {
  1: [255, 0, 0],     // Kırmızı
  2: [255, 255, 0],   // Sarı
  3: [0, 255, 0],     // Yeşil
  4: [0, 255, 255],   // Camgöbeği
  5: [0, 0, 255],     // Mavi
  6: [255, 0, 255],   // Magenta
  7: [0, 0, 0],       // Siyah/Beyaz (Açık CAD zeminde siyah)
  8: [128, 128, 128], // Koyu Gri
  9: [192, 192, 192], // Açık Gri
  10: [255, 0, 0], 11: [255, 127, 127], 12: [204, 0, 0], 14: [153, 0, 0],
  20: [255, 63, 0], 30: [255, 127, 0], 32: [204, 102, 0], 40: [255, 191, 0],
  50: [255, 255, 0], 60: [191, 255, 0], 70: [127, 255, 0], 80: [63, 255, 0],
  90: [0, 255, 0], 92: [0, 204, 0], 94: [0, 153, 0], 100: [0, 255, 63],
  110: [0, 255, 127], 120: [0, 255, 191], 130: [0, 255, 255], 140: [0, 191, 255],
  150: [0, 127, 255], 160: [0, 63, 255], 170: [0, 0, 255], 180: [63, 0, 255],
  190: [127, 0, 255], 200: [191, 0, 255], 210: [255, 0, 255], 220: [255, 0, 191],
  230: [255, 0, 127], 240: [255, 0, 63],
  250: [51, 51, 51], 251: [80, 80, 80], 252: [105, 105, 105],
  253: [130, 130, 130], 254: [190, 190, 190], 255: [230, 230, 230]
};

export function aciToRgb(aci) {
  const idx = Math.abs(parseInt(aci, 10) || 7);
  if (ACI_BASE[idx]) {
    const [r, g, b] = ACI_BASE[idx];
    return `rgb(${r},${g},${b})`;
  }
  if (idx >= 10 && idx <= 249) {
    // AutoCAD 10..249 renk çarkı yaklaşımı (24 ton x 10 parlaklık/doygunluk)
    const hueBand = Math.floor((idx - 10) / 10); // 0..23
    const sub = (idx - 10) % 10;
    const h = (hueBand / 24) * 360;
    const s = (sub % 2 === 1) ? 0.50 : 1.0;
    const vLevels = [1.0, 1.0, 0.80, 0.80, 0.60, 0.60, 0.45, 0.45, 0.30, 0.30];
    const v = vLevels[sub] || 0.8;
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0, g = 0, b = 0;
    if (h < 60) { r = c; g = x; }
    else if (h < 120) { r = x; g = c; }
    else if (h < 180) { g = c; b = x; }
    else if (h < 240) { g = x; b = c; }
    else if (h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    return `rgb(${Math.round((r + m) * 255)},${Math.round((g + m) * 255)},${Math.round((b + m) * 255)})`;
  }
  return "rgb(30,41,59)";
}

function trueColorToRgb(val) {
  const n = parseInt(val, 10);
  if (!Number.isFinite(n) || n < 0) return null;
  const r = (n >> 16) & 0xff;
  const g = (n >> 8) & 0xff;
  const b = n & 0xff;
  return `rgb(${r},${g},${b})`;
}

function isValidCoord(x, y) {
  return Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 1e8 && Math.abs(y) <= 1e8;
}

// DXF MTEXT / TEXT biçimlendirme kodlarını temizle
function cleanDxfText(raw) {
  if (!raw) return "";
  let s = String(raw);
  s = s.replace(/\\P/g, "\n")
       .replace(/\\~/g, " ")
       .replace(/%%[dD]/g, "°")
       .replace(/%%[cC]/g, "Ø")
       .replace(/%%[pP]/g, "±")
       .replace(/%%[uUoO]/g, "")
       .replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
       .replace(/\\[fFHWCQATp][^;]*;/g, "")
       .replace(/\\[LlOoKk]/g, "")
       .replace(/[{}]/g, "");
  return s.trim();
}

// Bulge (yay çıkıntısı) olan iki nokta arasına yay ara noktaları üret
function appendBulgeArcPoints(outPts, p1, p2, bulge) {
  if (!Number.isFinite(bulge) || Math.abs(bulge) < 1e-5) {
    outPts.push({ x: p2.x, y: p2.y, z: p2.z || 0 });
    return;
  }
  const dx = p2.x - p1.x;
  const dy = p2.y - p1.y;
  const chord = Math.hypot(dx, dy);
  if (chord < 1e-7) return;

  const theta = 4 * Math.atan(bulge); // toplam yay açısı (+ CCW, - CW)
  const sinHalf = Math.sin(Math.abs(theta) / 2);
  if (sinHalf < 1e-7) {
    outPts.push({ x: p2.x, y: p2.y, z: p2.z || 0 });
    return;
  }
  const radius = chord / (2 * sinHalf);
  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;
  const h = (chord / 2) / Math.tan(Math.abs(theta) / 2);
  const sign = bulge > 0 ? 1 : -1;
  // Sol normal: (-dy/chord, dx/chord)
  const nx = -dy / chord;
  const ny = dx / chord;
  const centerSign = (Math.abs(theta) > Math.PI) ? -sign : sign;
  const cx = mx + nx * h * centerSign;
  const cy = my + ny * h * centerSign;

  const a1 = Math.atan2(p1.y - cy, p1.x - cx);
  const steps = Math.max(4, Math.min(32, Math.ceil(Math.abs(theta) / (Math.PI / 18))));
  const z1 = p1.z || 0;
  const z2 = p2.z || 0;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const ang = a1 + theta * t;
    outPts.push({
      x: cx + radius * Math.cos(ang),
      y: cy + radius * Math.sin(ang),
      z: z1 + (z2 - z1) * t
    });
  }
}

function expandBulgePolyline(verts, closed) {
  if (!verts || verts.length < 2) return verts || [];
  const hasBulge = verts.some(v => v.bulge && Math.abs(v.bulge) > 1e-5);
  if (!hasBulge) {
    return verts.map(v => ({ x: v.x, y: v.y, z: v.z || 0 }));
  }
  const out = [{ x: verts[0].x, y: verts[0].y, z: verts[0].z || 0 }];
  const segCount = closed ? verts.length : verts.length - 1;
  for (let i = 0; i < segCount; i++) {
    const a = verts[i];
    const b = verts[(i + 1) % verts.length];
    appendBulgeArcPoints(out, a, b, a.bulge || 0);
  }
  if (closed && out.length > 2) {
    const first = out[0], last = out[out.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-5) out.pop();
  }
  return out;
}

// ArrayBuffer'dan akıllı Türkçe / UTF-8 metin çözme
export function decodeTextBuffer(arrayBuffer) {
  const bytes = new Uint8Array(arrayBuffer);
  // UTF-8 BOM kontrolü
  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return new TextDecoder("utf-8").decode(bytes.subarray(3));
  }
  const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  // Eğer UTF-8 geçersiz karakter (\uFFFD) içeriyorsa Türkçe Windows-1254 dene
  if (utf8.includes("\uFFFD")) {
    try {
      return new TextDecoder("windows-1254").decode(bytes);
    } catch {
      return utf8;
    }
  }
  return utf8;
}

/**
 * AutoCAD ASCII DXF Parser
 * @param {string} dxfText
 * @returns {{ entities, layers, layerColors, layerVisibility, layerWidths, lineTypes, format, stats }}
 */
export function parseDXF(dxfText) {
  if (!dxfText || typeof dxfText !== "string") {
    throw new Error("DXF içeriği boş veya okunamadı.");
  }

  // Binary DXF uyarısı
  if (dxfText.startsWith("AutoCAD Binary DXF")) {
    throw new Error("Bu dosya ikili (Binary) DXF formatında. Lütfen AutoCAD/Netcad içinden 'ASCII DXF (R2000/R2010)' olarak kaydedip tekrar deneyin.");
  }

  const rawLines = dxfText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const pairs = [];
  for (let i = 0; i + 1 < rawLines.length; i += 2) {
    const code = parseInt(rawLines[i].trim(), 10);
    if (!Number.isInteger(code)) continue;
    pairs.push([code, rawLines[i + 1].trim()]);
  }

  const layers = [];
  const layerColors = [];
  const layerVisibility = [];
  const layerWidths = [];
  const layerMap = new Map();

  function ensureLayer(name, aci = 7, visible = true, widthMm = 0, trueColor = null) {
    const clean = (name && name.trim()) ? name.trim() : "0";
    if (layerMap.has(clean)) return layerMap.get(clean);
    const idx = layers.length;
    layerMap.set(clean, idx);
    layers.push(clean);
    layerColors.push(trueColor || aciToRgb(aci));
    layerVisibility.push(visible);
    layerWidths.push(widthMm > 0 ? widthMm : 0);
    return idx;
  }

  // Varsayılan 0 tabakası
  ensureLayer("0", 7, true, 0);

  const blocks = new Map(); // blockName -> { basePoint: {x,y,z}, entities: [] }
  const entities = [];

  // Tekil DXF entity token grubundan EsoCAD entity listesi üret
  function buildEntityFromPairs(type, grp, targetList, blockNameCtx = null) {
    let layerName = "0";
    for (let i = 0; i < grp.length; i++) {
      if (grp[i][0] === 8) { layerName = grp[i][1] || "0"; break; }
    }
    const layer = ensureLayer(layerName);

    const getFirst = (code, def = null) => {
      for (let i = 0; i < grp.length; i++) {
        if (grp[i][0] === code) return grp[i][1];
      }
      return def;
    };
    const getNum = (code, def = 0) => {
      const v = getFirst(code, null);
      if (v === null) return def;
      const n = parseFloat(v);
      return Number.isFinite(n) ? n : def;
    };

    switch (type) {
      case "LINE": {
        const x1 = getNum(10, NaN), y1 = getNum(20, NaN), z1 = getNum(30, 0);
        const x2 = getNum(11, NaN), y2 = getNum(21, NaN), z2 = getNum(31, 0);
        if (isValidCoord(x1, y1) && isValidCoord(x2, y2)) {
          targetList.push({
            kind: "Line",
            layer,
            points: [{ x: x1, y: y1, z: z1 }, { x: x2, y: y2, z: z2 }],
            text: ""
          });
        }
        break;
      }

      case "POINT": {
        const x = getNum(10, NaN), y = getNum(20, NaN), z = getNum(30, 0);
        if (isValidCoord(x, y)) {
          targetList.push({
            kind: "Point",
            layer,
            points: [{ x, y, z }],
            text: ""
          });
        }
        break;
      }

      case "CIRCLE": {
        const cx = getNum(10, NaN), cy = getNum(20, NaN), cz = getNum(30, 0);
        const r = getNum(40, 0);
        if (isValidCoord(cx, cy) && r > 0 && r < 1e7) {
          targetList.push({
            kind: "Circle",
            layer,
            points: [{ x: cx, y: cy, z: cz }],
            radius: r,
            text: ""
          });
        }
        break;
      }

      case "ARC": {
        const cx = getNum(10, NaN), cy = getNum(20, NaN), cz = getNum(30, 0);
        const r = getNum(40, 0);
        const saDeg = getNum(50, 0);
        const eaDeg = getNum(51, 360);
        if (isValidCoord(cx, cy) && r > 0 && r < 1e7) {
          targetList.push({
            kind: "Arc",
            layer,
            points: [{ x: cx, y: cy, z: cz }],
            radius: r,
            startAngle: (saDeg * Math.PI) / 180,
            endAngle: (eaDeg * Math.PI) / 180,
            text: ""
          });
        }
        break;
      }

      case "LWPOLYLINE": {
        const flags = parseInt(getFirst(70, "0"), 10) || 0;
        const elev = getNum(38, 0);
        const rawVerts = [];
        let cur = null;
        for (let i = 0; i < grp.length; i++) {
          const [c, v] = grp[i];
          if (c === 10) {
            if (cur && isValidCoord(cur.x, cur.y)) rawVerts.push(cur);
            cur = { x: parseFloat(v), y: NaN, z: elev, bulge: 0 };
          } else if (c === 20 && cur) {
            cur.y = parseFloat(v);
          } else if (c === 42 && cur) {
            cur.bulge = parseFloat(v) || 0;
          }
        }
        if (cur && isValidCoord(cur.x, cur.y)) rawVerts.push(cur);
        if (rawVerts.length < 2) break;

        let closed = (flags & 1) === 1;
        if (!closed && rawVerts.length >= 3) {
          const f = rawVerts[0], l = rawVerts[rawVerts.length - 1];
          if (Math.hypot(f.x - l.x, f.y - l.y) < 1e-4) closed = true;
        }
        const pts = expandBulgePolyline(rawVerts, closed);
        if (pts.length >= 2) {
          targetList.push({
            kind: (closed && pts.length >= 3) ? "Polygon" : (pts.length === 2 ? "Line" : "Polyline"),
            layer,
            points: pts,
            text: ""
          });
        }
        break;
      }

      case "SPLINE": {
        // Fit noktaları (11,21) varsa onları, yoksa kontrol noktalarını (10,20) oku
        const fitPts = [];
        const ctrlPts = [];
        let fCur = null, cCur = null;
        for (let i = 0; i < grp.length; i++) {
          const [c, v] = grp[i];
          if (c === 11) {
            if (fCur && isValidCoord(fCur.x, fCur.y)) fitPts.push(fCur);
            fCur = { x: parseFloat(v), y: NaN, z: 0 };
          } else if (c === 21 && fCur) { fCur.y = parseFloat(v); }
          else if (c === 31 && fCur) { fCur.z = parseFloat(v) || 0; }
          else if (c === 10) {
            if (cCur && isValidCoord(cCur.x, cCur.y)) ctrlPts.push(cCur);
            cCur = { x: parseFloat(v), y: NaN, z: 0 };
          } else if (c === 20 && cCur) { cCur.y = parseFloat(v); }
          else if (c === 30 && cCur) { cCur.z = parseFloat(v) || 0; }
        }
        if (fCur && isValidCoord(fCur.x, fCur.y)) fitPts.push(fCur);
        if (cCur && isValidCoord(cCur.x, cCur.y)) ctrlPts.push(cCur);
        const pts = fitPts.length >= 2 ? fitPts : ctrlPts;
        if (pts.length >= 2) {
          const closed = pts.length >= 3 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 1e-3;
          targetList.push({
            kind: closed ? "Polygon" : "Polyline",
            layer,
            points: pts,
            text: ""
          });
        }
        break;
      }

      case "ELLIPSE": {
        const cx = getNum(10, NaN), cy = getNum(20, NaN), cz = getNum(30, 0);
        const mx = getNum(11, 0), my = getNum(21, 0);
        const ratio = getNum(40, 1);
        const sp = getNum(41, 0);
        const ep = getNum(42, Math.PI * 2);
        const a = Math.hypot(mx, my);
        if (!isValidCoord(cx, cy) || a <= 0 || a > 1e7) break;
        const b = a * Math.abs(ratio);
        const rot = Math.atan2(my, mx);
        const cosR = Math.cos(rot), sinR = Math.sin(rot);
        let sweep = ep - sp;
        if (sweep <= 0) sweep += Math.PI * 2;
        const isClosed = Math.abs(sweep - Math.PI * 2) < 1e-3;
        const steps = 36;
        const pts = [];
        for (let i = 0; i <= (isClosed ? steps - 1 : steps); i++) {
          const t = sp + (sweep * i) / steps;
          const lx = a * Math.cos(t);
          const ly = b * Math.sin(t);
          pts.push({
            x: cx + lx * cosR - ly * sinR,
            y: cy + lx * sinR + ly * cosR,
            z: cz
          });
        }
        targetList.push({
          kind: isClosed ? "Polygon" : "Polyline",
          layer,
          points: pts,
          text: ""
        });
        break;
      }

      case "SOLID":
      case "3DFACE": {
        const p1 = { x: getNum(10, NaN), y: getNum(20, NaN), z: getNum(30, 0) };
        const p2 = { x: getNum(11, NaN), y: getNum(21, NaN), z: getNum(31, 0) };
        const p3 = { x: getNum(12, NaN), y: getNum(22, NaN), z: getNum(32, 0) };
        const p4 = { x: getNum(13, NaN), y: getNum(23, NaN), z: getNum(33, 0) };
        const pts = [p1, p2, p3];
        if (isValidCoord(p4.x, p4.y) && Math.hypot(p4.x - p3.x, p4.y - p3.y) > 1e-5) {
          // DXF SOLID bowtie vertex ordering: 1-2-4-3
          if (type === "SOLID") pts.splice(2, 1, p4, p3);
          else pts.push(p4);
        }
        if (pts.every(p => isValidCoord(p.x, p.y))) {
          targetList.push({ kind: "Polygon", layer, points: pts, text: "" });
        }
        break;
      }

      case "TEXT":
      case "MTEXT":
      case "ATTRIB": {
        let x = getNum(10, NaN), y = getNum(20, NaN), z = getNum(30, 0);
        const hAlign = parseInt(getFirst(72, "0"), 10) || 0;
        const vAlign = parseInt(getFirst(73, "0"), 10) || 0;
        if (type === "TEXT" && (hAlign !== 0 || vAlign !== 0)) {
          const ax = getNum(11, NaN), ay = getNum(21, NaN);
          if (isValidCoord(ax, ay)) { x = ax; y = ay; }
        }
        if (!isValidCoord(x, y)) break;
        let fullText = "";
        for (let i = 0; i < grp.length; i++) {
          if (grp[i][0] === 3 || grp[i][0] === 1) fullText += grp[i][1];
        }
        const cleaned = cleanDxfText(fullText);
        if (!cleaned) break;
        const textHeight = Math.max(0.5, Math.min(500, getNum(40, 2.0)));
        let rot = getNum(50, 0);
        // MTEXT yön vektörü (11, 21) varsa açıyı ondan al
        if (type === "MTEXT" && getFirst(50, null) === null && getFirst(11, null) !== null) {
          const vx = getNum(11, 1), vy = getNum(21, 0);
          if (Math.hypot(vx, vy) > 1e-6) rot = (Math.atan2(vy, vx) * 180) / Math.PI;
        }
        targetList.push({
          kind: "Text",
          layer,
          points: [{ x, y, z }],
          text: cleaned,
          textHeight,
          rotation: rot
        });
        break;
      }

      case "INSERT": {
        if (blockNameCtx) break; // sonsuz özyinelemeyi önle (blok içi blok)
        const blkName = getFirst(2, "");
        const ix = getNum(10, NaN), iy = getNum(20, NaN), iz = getNum(30, 0);
        if (!blkName || !isValidCoord(ix, iy)) break;
        const sx = getNum(41, 1), sy = getNum(42, 1);
        const rotRad = (getNum(50, 0) * Math.PI) / 180;
        targetList.push({
          _isInsert: true,
          blkName,
          layer,
          ix, iy, iz, sx, sy, rotRad
        });
        break;
      }
    }
  }

  // DXF Bölümlerini Tara: TABLES (LAYER), BLOCKS, ENTITIES
  let i = 0;
  while (i < pairs.length) {
    if (pairs[i][0] === 0 && pairs[i][1] === "SECTION") {
      i++;
      if (i >= pairs.length) break;
      const secName = (pairs[i][0] === 2) ? pairs[i][1].toUpperCase() : "";
      i++;

      if (secName === "TABLES") {
        let inLayerTable = false;
        while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === "ENDSEC")) {
          const [c, v] = pairs[i];
          if (c === 0 && v === "TABLE") {
            i++;
            if (i < pairs.length && pairs[i][0] === 2 && pairs[i][1].toUpperCase() === "LAYER") {
              inLayerTable = true;
            }
          } else if (c === 0 && v === "ENDTAB") {
            inLayerTable = false;
          } else if (inLayerTable && c === 0 && v === "LAYER") {
            i++;
            let lName = "", aci = 7, flags = 0, lw = 0, tc = null;
            while (i < pairs.length && pairs[i][0] !== 0) {
              const [lc, lv] = pairs[i];
              if (lc === 2) lName = lv;
              else if (lc === 62) aci = parseInt(lv, 10);
              else if (lc === 70) flags = parseInt(lv, 10) || 0;
              else if (lc === 370) {
                const rawLw = parseInt(lv, 10);
                if (rawLw > 0) lw = rawLw / 100.0; // 1/100 mm -> mm
              } else if (lc === 420) {
                tc = trueColorToRgb(lv);
              }
              i++;
            }
            if (lName) {
              const isVisible = (aci >= 0) && ((flags & 1) === 0);
              const idx = ensureLayer(lName, aci, isVisible, lw, tc);
              // Mevcut "0" tabakası geldiyse renk/görünürlüğü güncelle
              layerColors[idx] = tc || aciToRgb(aci);
              layerVisibility[idx] = isVisible;
              if (lw > 0) layerWidths[idx] = lw;
            }
            continue;
          }
          i++;
        }
      } else if (secName === "BLOCKS" || secName === "ENTITIES") {
        let curBlock = null;
        while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === "ENDSEC")) {
          const [c, v] = pairs[i];
          if (c !== 0) { i++; continue; }

          if (secName === "BLOCKS" && v === "BLOCK") {
            i++;
            let bName = "", bx = 0, by = 0, bz = 0;
            while (i < pairs.length && pairs[i][0] !== 0) {
              const [bc, bv] = pairs[i];
              if (bc === 2) bName = bv;
              else if (bc === 10) bx = parseFloat(bv) || 0;
              else if (bc === 20) by = parseFloat(bv) || 0;
              else if (bc === 30) bz = parseFloat(bv) || 0;
              i++;
            }
            curBlock = { name: bName, bx, by, bz, entities: [] };
            if (bName) blocks.set(bName, curBlock);
            continue;
          }
          if (secName === "BLOCKS" && v === "ENDBLK") {
            curBlock = null;
            i++;
            continue;
          }

          const target = (secName === "BLOCKS") ? (curBlock ? curBlock.entities : null) : entities;
          const entType = v.toUpperCase();
          i++;

          // Eski stil POLYLINE + VERTEX + SEQEND
          if (entType === "POLYLINE") {
            let pLayer = "0", pFlags = 0;
            while (i < pairs.length && pairs[i][0] !== 0) {
              if (pairs[i][0] === 8) pLayer = pairs[i][1] || "0";
              else if (pairs[i][0] === 70) pFlags = parseInt(pairs[i][1], 10) || 0;
              i++;
            }
            const verts = [];
            while (i < pairs.length) {
              if (pairs[i][0] === 0 && pairs[i][1].toUpperCase() === "VERTEX") {
                i++;
                let vx = NaN, vy = NaN, vz = 0, vBulge = 0;
                while (i < pairs.length && pairs[i][0] !== 0) {
                  const [vc, vv] = pairs[i];
                  if (vc === 10) vx = parseFloat(vv);
                  else if (vc === 20) vy = parseFloat(vv);
                  else if (vc === 30) vz = parseFloat(vv) || 0;
                  else if (vc === 42) vBulge = parseFloat(vv) || 0;
                  i++;
                }
                if (isValidCoord(vx, vy)) verts.push({ x: vx, y: vy, z: vz, bulge: vBulge });
              } else if (pairs[i][0] === 0 && pairs[i][1].toUpperCase() === "SEQEND") {
                i++;
                while (i < pairs.length && pairs[i][0] !== 0) i++;
                break;
              } else {
                break;
              }
            }
            if (target && verts.length >= 2) {
              let closed = (pFlags & 1) === 1;
              if (!closed && verts.length >= 3 && Math.hypot(verts[0].x - verts[verts.length - 1].x, verts[0].y - verts[verts.length - 1].y) < 1e-4) {
                closed = true;
              }
              const pts = expandBulgePolyline(verts, closed);
              const lyr = ensureLayer(pLayer);
              target.push({
                kind: (closed && pts.length >= 3) ? "Polygon" : (pts.length === 2 ? "Line" : "Polyline"),
                layer: lyr,
                points: pts,
                text: ""
              });
            }
            continue;
          }

          const grp = [];
          while (i < pairs.length && pairs[i][0] !== 0) {
            grp.push(pairs[i]);
            i++;
          }
          if (target) {
            buildEntityFromPairs(entType, grp, target, secName === "BLOCKS" ? (curBlock?.name || "BLK") : null);
          }
        }
      } else {
        while (i < pairs.length && !(pairs[i][0] === 0 && pairs[i][1] === "ENDSEC")) i++;
      }
    }
    i++;
  }

  // INSERT (Blok) referanslarını gerçek geometrilere genişlet
  const finalEntities = [];
  for (let idx = 0; idx < entities.length; idx++) {
    const e = entities[idx];
    if (!e._isInsert) {
      finalEntities.push(e);
      continue;
    }
    const blk = blocks.get(e.blkName);
    if (!blk || !blk.entities || blk.entities.length === 0) {
      finalEntities.push({
        kind: "Point",
        layer: e.layer,
        points: [{ x: e.ix, y: e.iy, z: e.iz }],
        text: e.blkName
      });
      continue;
    }
    const cosR = Math.cos(e.rotRad), sinR = Math.sin(e.rotRad);
    const xform = (pt) => {
      const lx = (pt.x - blk.bx) * e.sx;
      const ly = (pt.y - blk.by) * e.sy;
      return {
        x: e.ix + lx * cosR - ly * sinR,
        y: e.iy + lx * sinR + ly * cosR,
        z: e.iz + ((pt.z || 0) - blk.bz)
      };
    };
    const avgScale = (Math.abs(e.sx) + Math.abs(e.sy)) / 2;
    for (const be of blk.entities) {
      const pts = (be.points || []).map(xform);
      if (!pts.every(p => isValidCoord(p.x, p.y))) continue;
      const copy = {
        ...be,
        layer: be.layer === 0 ? e.layer : be.layer,
        points: pts
      };
      if (copy.radius > 0) copy.radius = copy.radius * avgScale;
      if (copy.kind === "Arc") {
        copy.startAngle = (copy.startAngle || 0) + e.rotRad;
        copy.endAngle = (copy.endAngle || 0) + e.rotRad;
      }
      finalEntities.push(copy);
    }
  }

  // Tüm tabakalar kapalıysa (bazı eski DXF'lerde) hepsini aç
  if (layerVisibility.length > 0 && !layerVisibility.some(Boolean)) {
    for (let k = 0; k < layerVisibility.length; k++) layerVisibility[k] = true;
  }

  return {
    format: "DXF",
    entities: finalEntities,
    layers,
    layerColors,
    layerVisibility,
    layerWidths,
    lineTypes: []
  };
}

// KML aabbggrr rengini CSS rgb(r,g,b) formatına çevir
function kmlColorToRgb(hex) {
  if (!hex) return null;
  const clean = String(hex).trim().replace(/^#/, "");
  if (clean.length === 8) {
    const b = parseInt(clean.slice(2, 4), 16);
    const g = parseInt(clean.slice(4, 6), 16);
    const r = parseInt(clean.slice(6, 8), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return `rgb(${r},${g},${b})`;
    }
  } else if (clean.length === 6) {
    const b = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const r = parseInt(clean.slice(4, 6), 16);
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      return `rgb(${r},${g},${b})`;
    }
  }
  return null;
}

function parseKmlCoordString(text) {
  if (!text) return [];
  const tokens = String(text).trim().split(/\s+/);
  const pts = [];
  for (let i = 0; i < tokens.length; i++) {
    const parts = tokens[i].split(",");
    if (parts.length < 2) continue;
    const lon = parseFloat(parts[0]);
    const lat = parseFloat(parts[1]);
    const alt = parts.length >= 3 ? (parseFloat(parts[2]) || 0) : 0;
    if (Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lon) <= 180 && Math.abs(lat) <= 90) {
      pts.push({ lon, lat, z: alt });
    }
  }
  return pts;
}

const DEFAULT_KML_PALETTE = [
  "rgb(234,88,12)", "rgb(2,132,199)", "rgb(22,163,74)", "rgb(220,38,38)",
  "rgb(147,51,234)", "rgb(202,138,4)", "rgb(13,148,136)", "rgb(219,39,119)"
];

function getProj4String(code) {
  const defs = {
    ITRF27: "+proj=tmerc +lat_0=0 +lon_0=27 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs",
    ITRF30: "+proj=tmerc +lat_0=0 +lon_0=30 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs",
    ITRF33: "+proj=tmerc +lat_0=0 +lon_0=33 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs",
    ITRF36: "+proj=tmerc +lat_0=0 +lon_0=36 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs",
    ITRF39: "+proj=tmerc +lat_0=0 +lon_0=39 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs",
    ITRF42: "+proj=tmerc +lat_0=0 +lon_0=42 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs",
    ITRF45: "+proj=tmerc +lat_0=0 +lon_0=45 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs",
    ED50_TM27: "+proj=tmerc +lat_0=0 +lon_0=27 +k=1 +x_0=500000 +y_0=0 +ellps=intl +towgs84=-87,-98,-121,0,0,0,0 +units=m +no_defs",
    ED50_TM30: "+proj=tmerc +lat_0=0 +lon_0=30 +k=1 +x_0=500000 +y_0=0 +ellps=intl +towgs84=-87,-98,-121,0,0,0,0 +units=m +no_defs",
    ED50_TM33: "+proj=tmerc +lat_0=0 +lon_0=33 +k=1 +x_0=500000 +y_0=0 +ellps=intl +towgs84=-87,-98,-121,0,0,0,0 +units=m +no_defs",
    ED50_TM36: "+proj=tmerc +lat_0=0 +lon_0=36 +k=1 +x_0=500000 +y_0=0 +ellps=intl +towgs84=-87,-98,-121,0,0,0,0 +units=m +no_defs",
    UTM35: "+proj=utm +zone=35 +datum=WGS84 +units=m +no_defs",
    UTM36: "+proj=utm +zone=36 +datum=WGS84 +units=m +no_defs",
    UTM37: "+proj=utm +zone=37 +datum=WGS84 +units=m +no_defs"
  };
  return defs[code] || defs.ITRF33;
}

/**
 * Google Earth KML Parser (WGS84 -> ITRF96 / Aktif Projeksiyon)
 * @param {string} kmlText
 * @param {{ projection?: string, proj4Fn?: Function }} options
 */
export function parseKML(kmlText, options = {}) {
  if (!kmlText || typeof kmlText !== "string") {
    throw new Error("KML içeriği boş veya okunamadı.");
  }
  const proj4Fn = options.proj4Fn || (typeof globalThis !== "undefined" ? globalThis.proj4 : null);
  if (typeof proj4Fn !== "function") {
    throw new Error("Projeksiyon motoru (proj4) bulunamadı.");
  }

  const rawFeatures = []; // { folder, name, styleId, kind, coords: [{lon,lat,z}] }
  const styleColors = new Map(); // styleId -> rgb
  const styleWidths = new Map(); // styleId -> width px
  const styleMaps = new Map();   // mapId -> normalStyleId

  // DOMParser mevcutsa (tarayıcı) tam XML ağacı ile ayrıştır, yoksa hafif XML yedek ayrıştırıcı kullan
  if (typeof DOMParser !== "undefined") {
    const parser = new DOMParser();
    const doc = parser.parseFromString(kmlText, "application/xml");
    const parseErr = doc.getElementsByTagName("parsererror");
    if (parseErr && parseErr.length > 0) {
      // KML bazen geçersiz & veya namespace eksikliği içerebilir; text/html yerine regex fallback'e düş
      extractKmlViaRegex(kmlText, rawFeatures, styleColors, styleWidths, styleMaps);
    } else {
      const childText = (node, tag) => {
        for (let c = node.firstElementChild; c; c = c.nextElementSibling) {
          if ((c.localName || c.tagName).toLowerCase() === tag) return (c.textContent || "").trim();
        }
        return "";
      };

      // Stilleri oku
      const styleNodes = doc.getElementsByTagName("Style");
      for (let i = 0; i < styleNodes.length; i++) {
        const sn = styleNodes[i];
        const id = sn.getAttribute("id");
        if (!id) continue;
        const ls = sn.getElementsByTagName("LineStyle")[0];
        const ps = sn.getElementsByTagName("PolyStyle")[0];
        const is = sn.getElementsByTagName("IconStyle")[0];
        const colHex = (ls && childText(ls, "color")) || (ps && childText(ps, "color")) || (is && childText(is, "color"));
        const rgb = kmlColorToRgb(colHex);
        if (rgb) styleColors.set(id, rgb);
        if (ls) {
          const w = parseFloat(childText(ls, "width"));
          if (Number.isFinite(w) && w > 0) styleWidths.set(id, w);
        }
      }
      const smNodes = doc.getElementsByTagName("StyleMap");
      for (let i = 0; i < smNodes.length; i++) {
        const sm = smNodes[i];
        const id = sm.getAttribute("id");
        if (!id) continue;
        const pairs = sm.getElementsByTagName("Pair");
        for (let p = 0; p < pairs.length; p++) {
          if (childText(pairs[p], "key") === "normal") {
            const su = childText(pairs[p], "styleurl").replace(/^#/, "");
            if (su) styleMaps.set(id, su);
          }
        }
      }

      // Ağaç üzerinden Folder / Document / Placemark dolaş
      const walkGeom = (node, folderName, pmName, styleId) => {
        const tag = (node.localName || node.tagName || "").toLowerCase();
        if (tag === "point") {
          const coordEl = node.getElementsByTagName("coordinates")[0];
          const pts = parseKmlCoordString(coordEl ? coordEl.textContent : "");
          if (pts.length >= 1) rawFeatures.push({ folder: folderName, name: pmName, styleId, kind: "Point", coords: [pts[0]] });
        } else if (tag === "linestring") {
          const coordEl = node.getElementsByTagName("coordinates")[0];
          const pts = parseKmlCoordString(coordEl ? coordEl.textContent : "");
          if (pts.length >= 2) rawFeatures.push({ folder: folderName, name: pmName, styleId, kind: "Polyline", coords: pts });
        } else if (tag === "polygon") {
          const outer = node.getElementsByTagName("outerBoundaryIs")[0];
          const coordEl = outer ? outer.getElementsByTagName("coordinates")[0] : node.getElementsByTagName("coordinates")[0];
          const pts = parseKmlCoordString(coordEl ? coordEl.textContent : "");
          if (pts.length >= 3) rawFeatures.push({ folder: folderName, name: pmName, styleId, kind: "Polygon", coords: pts });
          const inners = node.getElementsByTagName("innerBoundaryIs");
          for (let k = 0; k < inners.length; k++) {
            const ic = inners[k].getElementsByTagName("coordinates")[0];
            const ipts = parseKmlCoordString(ic ? ic.textContent : "");
            if (ipts.length >= 3) rawFeatures.push({ folder: folderName, name: "", styleId, kind: "Polygon", coords: ipts });
          }
        } else if (tag === "multigeometry") {
          for (let c = node.firstElementChild; c; c = c.nextElementSibling) {
            walkGeom(c, folderName, pmName, styleId);
          }
        }
      };

      const walkContainer = (node, curFolder) => {
        const tag = (node.localName || node.tagName || "").toLowerCase();
        if (tag === "folder" || tag === "document") {
          const nm = childText(node, "name") || curFolder;
          for (let c = node.firstElementChild; c; c = c.nextElementSibling) {
            walkContainer(c, nm);
          }
          return;
        }
        if (tag === "placemark") {
          const pmName = childText(node, "name");
          let styleId = childText(node, "styleurl").replace(/^#/, "");
          // Inline <Style> varsa oku
          const inlineStyle = node.getElementsByTagName("Style")[0];
          if (inlineStyle && !styleId) {
            const ls = inlineStyle.getElementsByTagName("LineStyle")[0];
            const ps = inlineStyle.getElementsByTagName("PolyStyle")[0];
            const colHex = (ls && childText(ls, "color")) || (ps && childText(ps, "color"));
            const rgb = kmlColorToRgb(colHex);
            if (rgb) {
              styleId = `__inline_${rawFeatures.length}`;
              styleColors.set(styleId, rgb);
            }
          }
          for (let c = node.firstElementChild; c; c = c.nextElementSibling) {
            walkGeom(c, curFolder || "KML_KATMAN", pmName, styleId);
          }
          return;
        }
        for (let c = node.firstElementChild; c; c = c.nextElementSibling) {
          walkContainer(c, curFolder);
        }
      };

      walkContainer(doc.documentElement, "KML_KATMAN");
    }
  } else {
    extractKmlViaRegex(kmlText, rawFeatures, styleColors, styleWidths, styleMaps);
  }

  if (rawFeatures.length === 0) {
    throw new Error("KML dosyasında geçerli Nokta, Çizgi veya Poligon geometrisi bulunamadı.");
  }

  // Ortalama boylamı hesaplayıp uygun Türkiye 3° ITRF96 dilimini tespit et
  let lonSum = 0, coordCount = 0;
  for (const f of rawFeatures) {
    for (const c of f.coords) {
      lonSum += c.lon;
      coordCount++;
    }
  }
  const avgLon = coordCount > 0 ? (lonSum / coordCount) : 33;
  const zones = [27, 30, 33, 36, 39, 42, 45];
  const autoCm = zones.reduce((prev, curr) => Math.abs(curr - avgLon) < Math.abs(prev - avgLon) ? curr : prev);
  const autoProjCode = `ITRF${autoCm}`;

  const targetProjCode = (options.projection && options.projection !== "NONE") ? options.projection : autoProjCode;
  const targetProjStr = getProj4String(targetProjCode);

  const layers = [];
  const layerColors = [];
  const layerVisibility = [];
  const layerWidths = [];
  const layerMap = new Map();

  function resolveStyleColor(styleId) {
    if (!styleId) return null;
    if (styleColors.has(styleId)) return styleColors.get(styleId);
    const mapped = styleMaps.get(styleId);
    if (mapped && styleColors.has(mapped)) return styleColors.get(mapped);
    return null;
  }

  function ensureKmlLayer(folderName, styleId) {
    const clean = (folderName && folderName.trim()) ? folderName.trim() : "KML_KATMAN";
    if (layerMap.has(clean)) return layerMap.get(clean);
    const idx = layers.length;
    layerMap.set(clean, idx);
    layers.push(clean);
    layerColors.push(resolveStyleColor(styleId) || DEFAULT_KML_PALETTE[idx % DEFAULT_KML_PALETTE.length]);
    layerVisibility.push(true);
    layerWidths.push(0.35);
    return idx;
  }

  const entities = [];
  for (const f of rawFeatures) {
    const layer = ensureKmlLayer(f.folder, f.styleId);
    const pts = [];
    for (const c of f.coords) {
      try {
        const pr = proj4Fn("EPSG:4326", targetProjStr, [c.lon, c.lat]);
        if (pr && isValidCoord(pr[0], pr[1])) {
          pts.push({ x: pr[0], y: pr[1], z: c.z || 0 });
        }
      } catch {}
    }
    if (f.kind === "Point" && pts.length >= 1) {
      entities.push({
        kind: "Point",
        layer,
        points: [pts[0]],
        text: f.name || ""
      });
    } else if (f.kind === "Polyline" && pts.length >= 2) {
      entities.push({
        kind: pts.length === 2 ? "Line" : "Polyline",
        layer,
        points: pts,
        text: f.name || ""
      });
    } else if (f.kind === "Polygon" && pts.length >= 3) {
      // Kapanış noktası tekrarını temizle
      if (Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 1e-3) {
        pts.pop();
      }
      if (pts.length >= 3) {
        entities.push({
          kind: "Polygon",
          layer,
          points: pts,
          text: f.name || ""
        });
      }
    }
  }

  return {
    format: "KML",
    entities,
    layers,
    layerColors,
    layerVisibility,
    layerWidths,
    lineTypes: [],
    projection: {
      code: targetProjCode,
      label: targetProjCode.startsWith("ITRF") ? `ITRF96 / TM${targetProjCode.slice(4)}` : targetProjCode,
      source: "KML-WGS84"
    }
  };
}

// Node veya bozuk XML için yedek KML ayrıştırıcı
function extractKmlViaRegex(xml, rawFeatures, styleColors, styleWidths, styleMaps) {
  const styleRe = /<Style\s+id=["']([^"']+)["'][^>]*>([\s\S]*?)<\/Style>/gi;
  let m;
  while ((m = styleRe.exec(xml)) !== null) {
    const colM = m[2].match(/<color>\s*([0-9a-fA-F]{6,8})\s*<\/color>/i);
    if (colM) {
      const rgb = kmlColorToRgb(colM[1]);
      if (rgb) styleColors.set(m[1], rgb);
    }
  }
  const pmRe = /<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi;
  while ((m = pmRe.exec(xml)) !== null) {
    const body = m[1];
    const nameM = body.match(/<name>\s*(?:<!\[CDATA\[([\s\S]*?)\]\]>|([^<]*))\s*<\/name>/i);
    const pmName = nameM ? (nameM[1] || nameM[2] || "").trim() : "";
    const suM = body.match(/<styleUrl>\s*#?([^<\s]+)\s*<\/styleUrl>/i);
    const styleId = suM ? suM[1].trim() : "";

    const polyRe = /<Polygon\b[^>]*>([\s\S]*?)<\/Polygon>/gi;
    let gm;
    while ((gm = polyRe.exec(body)) !== null) {
      const cm = gm[1].match(/<coordinates[^>]*>([\s\S]*?)<\/coordinates>/i);
      const pts = parseKmlCoordString(cm ? cm[1] : "");
      if (pts.length >= 3) rawFeatures.push({ folder: "KML_KATMAN", name: pmName, styleId, kind: "Polygon", coords: pts });
    }
    const lineRe = /<LineString\b[^>]*>([\s\S]*?)<\/LineString>/gi;
    while ((gm = lineRe.exec(body)) !== null) {
      const cm = gm[1].match(/<coordinates[^>]*>([\s\S]*?)<\/coordinates>/i);
      const pts = parseKmlCoordString(cm ? cm[1] : "");
      if (pts.length >= 2) rawFeatures.push({ folder: "KML_KATMAN", name: pmName, styleId, kind: "Polyline", coords: pts });
    }
    const ptRe = /<Point\b[^>]*>([\s\S]*?)<\/Point>/gi;
    while ((gm = ptRe.exec(body)) !== null) {
      const cm = gm[1].match(/<coordinates[^>]*>([\s\S]*?)<\/coordinates>/i);
      const pts = parseKmlCoordString(cm ? cm[1] : "");
      if (pts.length >= 1) rawFeatures.push({ folder: "KML_KATMAN", name: pmName, styleId, kind: "Point", coords: [pts[0]] });
    }
  }
}
