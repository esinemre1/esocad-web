import { parseNCZ } from './NczScanner.js';
import { CadView } from './CadView.js';
import { exportEntitiesToDxf, exportEntitiesToCsv } from './DxfExporter.js';
import { parseDXF, parseKML, decodeTextBuffer } from './DxfKmlParser.js';

let currentLoadedFileName = "";

// Profesyonel Vektörel CAD SVG İkon Kütüphanesi
const CAD_ICONS = {
  lock: `<svg class="cad-ico sm" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>`,
  unlock: `<svg class="cad-ico sm" viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 9.9-1"></path></svg>`,
  eye: `<svg class="cad-ico sm" viewBox="0 0 24 24"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>`,
  zoom: `<svg class="cad-ico sm" viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>`,
  target: `<svg class="cad-ico sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"></circle><circle cx="12" cy="12" r="2.5"></circle><line x1="12" y1="2" x2="12" y2="5"></line><line x1="12" y1="19" x2="12" y2="22"></line></svg>`,
  select: `<svg class="cad-ico sm" viewBox="0 0 24 24"><polyline points="9 11 12 14 22 4"></polyline><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path></svg>`,
  tag: `<svg class="cad-ico sm" viewBox="0 0 24 24"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>`,
  balastro: `<svg class="cad-ico sm" viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"></circle><line x1="12" y1="3" x2="12" y2="7"></line><line x1="12" y1="17" x2="12" y2="21"></line><line x1="3" y1="12" x2="7" y2="12"></line><line x1="17" y1="12" x2="21" y2="12"></line></svg>`,
  textOn: `<svg class="cad-ico sm" viewBox="0 0 24 24"><polyline points="4 7 4 4 20 4 20 7"></polyline><line x1="9" y1="20" x2="15" y2="20"></line><line x1="12" y1="4" x2="12" y2="20"></line></svg>`,
  textOff: `<svg class="cad-ico sm" viewBox="0 0 24 24"><line x1="2" y1="2" x2="22" y2="22"></line><polyline points="4 7 4 4 20 4 20 7"></polyline><line x1="12" y1="12" x2="12" y2="20"></line><line x1="9" y1="20" x2="15" y2="20"></line></svg>`,
  edit: `<svg class="cad-ico sm" viewBox="0 0 24 24"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>`,
  trash: `<svg class="cad-ico sm" viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>`,
  plus: `<svg class="cad-ico sm" viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`,
  pin: `<svg class="cad-ico" viewBox="0 0 24 24"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`,
  layers: `<svg class="cad-ico" viewBox="0 0 24 24"><polygon points="12 2 2 7 12 12 22 7 12 2"></polygon><polyline points="2 17 12 22 22 17"></polyline><polyline points="2 12 12 17 22 12"></polyline></svg>`
};

// Modern Canlı Toast Bildirim Motoru (alert() yerine akıcı, engellemeyen bildirimler)
function showToast(message, type = 'info', duration = 3000) {
  if (!message) return;
  let box = document.getElementById('esocadToastContainer');
  if (!box) {
    box = document.createElement('div');
    box.id = 'esocadToastContainer';
    box.className = 'esocad-toast-container';
    document.body.appendChild(box);
  }
  while (box.children.length >= 3) {
    box.removeChild(box.firstChild);
  }
  const icons = { success: '✔', warning: '⚠', error: '✕', info: 'ℹ' };
  const toast = document.createElement('div');
  toast.className = `esocad-toast ${type}`;
  toast.innerHTML = `<span style="font-size:13px; line-height:1;">${icons[type] || icons.info}</span><span>${escapeHtml(message)}</span>`;
  box.appendChild(toast);
  setTimeout(() => {
    toast.classList.add('leaving');
    setTimeout(() => { if (toast.parentNode) toast.parentNode.removeChild(toast); }, 220);
  }, Math.max(1200, duration));
}

// DOM Elements
const canvas = document.getElementById('cadCanvas');
const fileInput = document.getElementById('fileInput');
const fileInfo = document.getElementById('fileInfo');
const hudNav = document.getElementById('hudNav');
const hudSelection = document.getElementById('hudSelection');
const layerPanel = document.getElementById('layerPanel');
const layerListContainer = document.getElementById('layerListContainer');
const layerSearchInput = document.getElementById('layerSearchInput');
const layerCountHeader = document.getElementById('layerCountHeader');
const dropZone = document.getElementById('dropZone');
const workspace = document.getElementById('workspace');

// Status & Toggle indicators
const snapStatusText = document.getElementById('snapStatusText');
const fillModeLabel = document.getElementById('fillModeLabel');
const textToggleLabel = document.getElementById('textToggleLabel');
const pointNamesLabel = document.getElementById('pointNamesLabel');
const pointStatusLabel = document.getElementById('pointStatusLabel');
const edgeLenStatusLabel = document.getElementById('edgeLenStatusLabel');
const projLabel = document.getElementById('projLabel');
const satStatusLabel = document.getElementById('satStatusLabel');
const btnSatellite = document.getElementById('btnSatellite');
const btnCadToggleSnap = document.getElementById('btnCadToggleSnap');
const btnToggleAreas = document.getElementById('btnToggleAreas');
const btnTogglePointNames = document.getElementById('btnTogglePointNames');

// Modal Elements
const modal = document.getElementById('genericModal');
const modalTitle = document.getElementById('modalTitle');
const modalBody = document.getElementById('modalBody');
const modalFooter = document.getElementById('modalFooter');
const btnModalClose = document.getElementById('btnModalClose');
const btnModalOk = document.getElementById('btnModalOk');

// Initialize CAD Engine
const cad = new CadView(canvas);

// Initialize Overview Minimap (Kuşbakışı Navigasyon)
const minimapCanvas = document.getElementById('minimapCanvas');
if (minimapCanvas) {
  cad.setupMinimap(minimapCanvas);
}

// Setup Callbacks
cad.onNavigationInfo = (msg) => {
  hudNav.textContent = msg;
};

cad.onMeasureInfo = (msg) => {
  hudSelection.textContent = msg;
};

// Sağ Panel Tıklanan Obje / Tabaka Canlı Bilgi Penceresi Elemanları (Kuşbakışı Üstü)
const entityInfoBox = document.getElementById('entityInfoBox');
const entInfoColor = document.getElementById('entInfoColor');
const entInfoLayer = document.getElementById('entInfoLayer');
const entInfoLayerSelect = document.getElementById('entInfoLayerSelect');
const entInfoKind = document.getElementById('entInfoKind');
const entRowLineWidth = document.getElementById('entRowLineWidth');
const entInfoLineWidthSelect = document.getElementById('entInfoLineWidthSelect');
const entRowArea = document.getElementById('entRowArea');
const entInfoArea = document.getElementById('entInfoArea');
const entRowLength = document.getElementById('entRowLength');
const entInfoLength = document.getElementById('entInfoLength');
const entRowPerimeter = document.getElementById('entRowPerimeter');
const entInfoPerimeter = document.getElementById('entInfoPerimeter');
const entRowText = document.getElementById('entRowText');
const entInfoText = document.getElementById('entInfoText');
const entRowAzimuth = document.getElementById('entRowAzimuth');
const entInfoAzimuth = document.getElementById('entInfoAzimuth');
const entRowStartCoord = document.getElementById('entRowStartCoord');
const entInfoStartCoord = document.getElementById('entInfoStartCoord');
const entRowEndCoord = document.getElementById('entRowEndCoord');
const entInfoEndCoord = document.getElementById('entInfoEndCoord');
const entRowCoord = document.getElementById('entRowCoord');
const entInfoCoord = document.getElementById('entInfoCoord');
const btnEntityInfoClose = document.getElementById('btnEntityInfoClose');
const btnEntGenPoints = document.getElementById('btnEntGenPoints');
const btnEntChangeLayer = document.getElementById('btnEntChangeLayer');
const btnEntZoom = document.getElementById('btnEntZoom');
const btnEntCopy = document.getElementById('btnEntCopy');
const btnEntLayerSolo = document.getElementById('btnEntLayerSolo');
const btnAutoGeneratePoints = document.getElementById('btnAutoGeneratePoints');
const mBtnChangeEntityLayer = document.getElementById('mBtnChangeEntityLayer');
const mBtnUndoLayerChange = document.getElementById('mBtnUndoLayerChange');
const bMenuChangeLayer = document.getElementById('bMenuChangeLayer');

let currentSelectedInfo = null;

if (btnEntityInfoClose) {
  btnEntityInfoClose.onclick = () => {
    if (entityInfoBox) entityInfoBox.classList.add('hidden');
  };
}

if (btnEntGenPoints) {
  btnEntGenPoints.onclick = () => {
    openAutoGeneratePointsModal();
  };
}

if (btnAutoGeneratePoints) {
  btnAutoGeneratePoints.onclick = () => {
    openAutoGeneratePointsModal();
  };
}

if (btnEntChangeLayer) {
  btnEntChangeLayer.onclick = () => {
    openChangeEntityLayerModal();
  };
}

if (mBtnChangeEntityLayer) {
  mBtnChangeEntityLayer.onclick = () => {
    openChangeEntityLayerModal();
  };
}

if (bMenuChangeLayer) {
  bMenuChangeLayer.onclick = () => {
    openChangeEntityLayerModal();
    if (typeof menuBottomSelect !== 'undefined' && menuBottomSelect) menuBottomSelect.classList.remove('show');
    if (typeof bBtnMenuSelect !== 'undefined' && bBtnMenuSelect) bBtnMenuSelect.classList.remove('open');
  };
}

if (mBtnUndoLayerChange) {
  mBtnUndoLayerChange.onclick = () => {
    const res = cad.undoLastLayerChange();
    if (res.success) {
      renderLayersList();
      hudSelection.textContent = `↩ Son tabaka değişikliği geri alındı (${res.restoredCount} obje eski tabakasına döndü)`;
    } else {
      hudSelection.textContent = "Geri alınacak tabaka değişikliği yok";
    }
  };
}

// Bilgi kartı içindeki seçili obje çizgi kalınlığı seçicisi
if (entInfoLineWidthSelect) {
  entInfoLineWidthSelect.onchange = () => {
    if (!cad.selected) return;
    const val = parseFloat(entInfoLineWidthSelect.value);
    const boxList = (cad.boxSelectedEntities && cad.boxSelectedEntities.length > 1) ? cad.boxSelectedEntities : [cad.selected];
    const cnt = cad.setEntityLineWidth(val, boxList);
    hudSelection.textContent = (val > 0)
      ? `✏️ ${cnt > 1 ? cnt + ' objenin' : 'Seçili objenin'} çizgi kalınlığı ${val.toFixed(1)} px yapıldı`
      : `✏️ ${cnt > 1 ? cnt + ' objenin' : 'Seçili objenin'} kalınlığı tabaka varsayılanına döndürüldü`;
  };
}

// Bilgi kartı içindeki hızlı tabaka değiştirme açılır kutusu (proje içi anında değişim)
if (entInfoLayerSelect) {
  entInfoLayerSelect.onchange = () => {
    if (!cad.selected) return;
    const val = entInfoLayerSelect.value;
    if (val === '__NEW__') {
      // Eski seçimi geri tut ve yeni tabaka ile taşıma penceresini aç
      entInfoLayerSelect.value = String(cad.selected.layer);
      openChangeEntityLayerModal(true);
      return;
    }
    const targetIdx = parseInt(val, 10);
    if (!Number.isInteger(targetIdx)) return;
    const res = cad.changeEntityLayer(targetIdx);
    if (res.success) {
      renderLayersList();
      if (typeof refreshPointListIfOpen === 'function') refreshPointListIfOpen();
      hudSelection.textContent = res.changedCount > 0
        ? `🔄 Tabaka değiştirildi: "${res.oldLayerName}" → "${res.newLayerName}" [No: ${res.newLayer}]`
        : `Obje zaten "${res.newLayerName}" tabakasında`;
    }
  };
}

// Proje İçinde Seçili Objenin (veya Kutu Seçiminin) Tabakasını Değiştirme Penceresi
function openChangeEntityLayerModal(focusNewLayer = false) {
  if (!cad.selected) {
    showModal(
      "Obje Tabakası Değiştir",
      `<div style="font-size:13px; color:#334155; line-height:1.5;">
        Önce haritadan tabakasını değiştirmek istediğiniz bir <b>obje</b> (çizgi, alan, nokta veya yazı) seçin.<br><br>
        <span style="color:#64748b; font-size:12px;">Seçim yaptıktan sonra sağ alttaki bilgi kartındaki <b>Tabaka</b> kutusundan anında değiştirebilir veya <b>🔄 Tabaka</b> butonu ile proje içine yeni tabaka açıp taşıyabilirsiniz.</span>
      </div>`
    );
    return;
  }

  const ent = cad.selected;
  const boxList = (cad.boxSelectedEntities && cad.boxSelectedEntities.length > 1) ? cad.boxSelectedEntities : [];
  const counts = cad.layerCounts();

  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex; flex-direction:column; gap:10px; font-size:12.5px; color:#0f172a;';

  const curColor = cad.color(ent.layer);
  const curName = cad.layerName(ent.layer);
  const kindMap = { Polygon: "Kapalı Alan", Line: "Çizgi", Polyline: "Kırık Hat", Arc: "Yay", Circle: "Çember", Point: "Nokta", Text: "Yazı" };

  let optionsHtml = '';
  for (let i = 0; i < cad.layers.length; i++) {
    const lName = cad.layerName(i);
    const cnt = counts.get(i) || 0;
    const sel = (i === ent.layer) ? 'selected' : '';
    optionsHtml += `<option value="${i}" ${sel}>[${i}] ${escapeHtml(lName)} (${cnt} obje)</option>`;
  }

  wrap.innerHTML = `
    <div style="background:#fff7ed; border:1px solid #fed7aa; border-left:4px solid #ea580c; padding:8px 10px; border-radius:4px; line-height:1.45;">
      <div>Seçili Obje: <b>${escapeHtml(kindMap[ent.kind] || ent.kind)}</b></div>
      <div style="display:flex; align-items:center; gap:6px; margin-top:2px;">
        Mevcut Tabaka:
        <span style="display:inline-block; width:10px; height:10px; border-radius:2px; background:${escapeHtml(curColor)}; border:1px solid #94a3b8;"></span>
        <b>${escapeHtml(curName)} [No: ${ent.layer}]</b>
      </div>
    </div>

    ${boxList.length > 1 ? `
    <div style="background:#f0f9ff; border:1px solid #bae6fd; padding:7px 10px; border-radius:4px; display:flex; flex-direction:column; gap:4px;">
      <label style="font-size:11px; font-weight:700; color:#0369a1; text-transform:uppercase;">Taşınacak Kapsam (Kutu Seçimi Aktif)</label>
      <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:12px;">
        <input type="radio" name="chgLayerScope" value="single" checked /> Sadece aktif seçili obje (1 adet)
      </label>
      <label style="display:flex; align-items:center; gap:6px; cursor:pointer; font-size:12px;">
        <input type="radio" name="chgLayerScope" value="box" /> Kutu içindeki tüm objeler (<b>${boxList.length} adet</b>)
      </label>
    </div>` : ''}

    <div style="display:flex; flex-direction:column; gap:5px;">
      <label style="font-weight:700; font-size:11px; color:#475569; text-transform:uppercase;">Proje İçi Hedef Tabaka Seç</label>
      <input type="text" id="chgLayerSearch" class="tkgm-input" placeholder="🔍 Proje tabakalarında filtrele..." autocomplete="off" />
      <select id="chgLayerTargetSel" class="tkgm-select" size="6" style="width:100%; font-size:12px; padding:4px;">
        ${optionsHtml}
      </select>
    </div>

    <div style="padding:8px 10px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; display:flex; flex-direction:column; gap:6px;">
      <label style="display:flex; align-items:center; gap:7px; cursor:pointer; font-weight:700; font-size:12px; color:#0369a1;">
        <input type="checkbox" id="chgLayerCreateNewChk" ${focusNewLayer ? 'checked' : ''} />
        <span>➕ Proje içinde yeni tabaka oluşturup oraya taşı</span>
      </label>
      <div id="chgLayerNewFields" style="display:${focusNewLayer ? 'flex' : 'none'}; gap:6px; align-items:center;">
        <input type="text" id="chgLayerNewName" class="tkgm-input" placeholder="Yeni tabaka adı (örn: YENI_SINIR)" style="flex:1;" autocomplete="off" />
        <input type="color" id="chgLayerNewColor" value="#ea580c" style="width:38px; height:34px; border:1px solid #cbd5e1; padding:2px; cursor:pointer;" title="Tabaka Rengi" />
      </div>
    </div>
  `;

  const searchInp = wrap.querySelector('#chgLayerSearch');
  const selEl = wrap.querySelector('#chgLayerTargetSel');
  const createChk = wrap.querySelector('#chgLayerCreateNewChk');
  const newFields = wrap.querySelector('#chgLayerNewFields');
  const newNameInp = wrap.querySelector('#chgLayerNewName');
  const newColorInp = wrap.querySelector('#chgLayerNewColor');

  const allLayerOpts = [];
  for (let i = 0; i < cad.layers.length; i++) {
    allLayerOpts.push({ idx: i, name: cad.layerName(i), cnt: counts.get(i) || 0 });
  }

  searchInp.oninput = () => {
    const q = searchInp.value.trim().toLowerCase();
    const prevVal = selEl.value;
    selEl.innerHTML = '';
    allLayerOpts
      .filter(it => !q || it.name.toLowerCase().includes(q) || String(it.idx).includes(q))
      .forEach(it => {
        const opt = document.createElement('option');
        opt.value = String(it.idx);
        opt.textContent = `[${it.idx}] ${it.name} (${it.cnt} obje)`;
        if (String(it.idx) === prevVal) opt.selected = true;
        selEl.appendChild(opt);
      });
    if (selEl.selectedIndex === -1 && selEl.options.length > 0) {
      selEl.selectedIndex = 0;
    }
  };

  createChk.onchange = () => {
    newFields.style.display = createChk.checked ? 'flex' : 'none';
    selEl.disabled = createChk.checked;
    searchInp.disabled = createChk.checked;
    if (createChk.checked) newNameInp.focus();
  };
  if (focusNewLayer) {
    selEl.disabled = true;
    searchInp.disabled = true;
  }

  const btnCancel = document.createElement('button');
  btnCancel.className = 'modal-btn';
  btnCancel.textContent = 'VAZGEÇ';
  btnCancel.onclick = closeModal;

  const btnApply = document.createElement('button');
  btnApply.className = 'modal-btn primary';
  btnApply.textContent = '🔄 TABAKAYI DEĞİŞTİR';
  btnApply.onclick = () => {
    let targetIdx = parseInt(selEl.value, 10);
    if (createChk.checked) {
      const nm = newNameInp.value.trim();
      if (!nm) {
        newNameInp.focus();
        return;
      }
      targetIdx = cad.addNewLayer(nm, newColorInp.value || '#ea580c');
    }
    if (!Number.isInteger(targetIdx)) return;

    const scopeRadio = wrap.querySelector('input[name="chgLayerScope"]:checked');
    const targets = (scopeRadio && scopeRadio.value === 'box' && boxList.length > 1) ? boxList : [ent];
    const res = cad.changeEntityLayer(targetIdx, targets);
    if (!res.success) {
      showModal("Uyarı", escapeHtml(res.error || "Tabaka değiştirilemedi."));
      return;
    }

    closeModal();
    renderLayersList();
    if (typeof refreshPointListIfOpen === 'function') refreshPointListIfOpen();
    hudSelection.textContent = res.changedCount > 0
      ? `✔ ${res.changedCount} objenin tabakası değiştirildi → "${res.newLayerName}" [No: ${res.newLayer}]`
      : `Seçili obje zaten "${res.newLayerName}" tabakasında`;
  };

  showModal("Proje İçi Tabaka Değiştir", wrap, null, [btnCancel, btnApply]);
  if (focusNewLayer) {
    setTimeout(() => newNameInp.focus(), 40);
  }
}

if (btnEntZoom) {
  btnEntZoom.onclick = () => {
    cad.zoomToSelected();
  };
}

if (btnEntCopy) {
  btnEntCopy.onclick = () => {
    copySelectedEntityInfo();
  };
}

if (btnEntLayerSolo) {
  btnEntLayerSolo.onclick = () => {
    if (currentSelectedInfo && currentSelectedInfo.layer !== undefined) {
      const isSolo = cad.isolateLayer(currentSelectedInfo.layer);
      renderLayersList();
      hudSelection.textContent = isSolo 
        ? `"${currentSelectedInfo.layerName}" tabakası izole edildi (Diğerleri gizlendi)` 
        : "Tabaka izolasyonu kaldırıldı";
    }
  };
}

// Seçili Çizgi / Kırık Hat / Yay veya Kapalı Alandan Otomatik Nokta Üretme Penceresi
function openAutoGeneratePointsModal() {
  const ent = cad.selected;
  if (!ent || !["Polygon", "Line", "Polyline", "Arc"].includes(ent.kind)) {
    showModal(
      "Otomatik Nokta Üret",
      `<div style="font-size:13px; color:#334155; line-height:1.5;">
        Lütfen önce haritadan bir <b>Çizgi / Kırık Hat / Yay</b> veya <b>Kapalı Alan (Parsel)</b> seçin.<br><br>
        <span style="color:#64748b; font-size:12px;">Seçim yaptıktan sonra sağ alttaki bilgi kartındaki <b>📍 Nokta Üret</b> butonunu veya <b>Nokta & Snap</b> menüsünü kullanabilirsiniz.</span>
      </div>`
    );
    return;
  }

  const isPolygon = (ent.kind === "Polygon");
  const kindLabel = isPolygon ? "Kapalı Alan (Poligon / Parsel)" : (ent.kind === "Arc" ? "Yay (Arc)" : (ent.kind === "Polyline" ? "Kırık Hat (Polyline)" : "Çizgi (Line)"));
  const ep = cad.getEntityEndpoints(ent);
  const totalLen = isPolygon ? cad.calcPerimeter(ent.points) : (ep ? ep.length : cad.calcLength(ent.points, false));
  const areaVal = isPolygon ? cad.calcArea(ent.points) : 0;
  const defaultNextNo = cad.getNextGeneratedPointNumber("N");

  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex; flex-direction:column; gap:10px; font-size:12.5px; color:#0f172a;';

  const summaryHtml = isPolygon
    ? `<b>${escapeHtml(kindLabel)}</b> • Tabaka: <b>${escapeHtml(cad.layerName(ent.layer))}</b><br>Alan: <b>${areaVal.toFixed(2)} m²</b> • Çevre: <b>${totalLen.toFixed(2)} m</b>`
    : `<b>${escapeHtml(kindLabel)}</b> • Tabaka: <b>${escapeHtml(cad.layerName(ent.layer))}</b> • Uzunluk: <b>${totalLen.toFixed(2)} m</b>` +
      (ep && ep.start && ep.end
        ? `<div style="margin-top:4px; font-family:monospace; font-size:11px; color:#334155;">
             <span style="color:#15803d; font-weight:700;">● BAŞ:</span> Y: ${ep.start.x.toFixed(3)} &nbsp; X: ${ep.start.y.toFixed(3)}<br>
             <span style="color:#b91c1c; font-weight:700;">● BİT:</span> Y: ${ep.end.x.toFixed(3)} &nbsp; X: ${ep.end.y.toFixed(3)}
           </div>`
        : '');

  wrap.innerHTML = `
    <div style="background:#f0f9ff; border:1px solid #bae6fd; border-left:4px solid #0284c7; padding:8px 10px; border-radius:4px; line-height:1.45;">
      ${summaryHtml}
    </div>

    <div style="display:flex; flex-direction:column; gap:5px;">
      <label style="font-weight:700; font-size:11px; color:#475569; text-transform:uppercase;">Üretim Yöntemi</label>
      <select id="genPtMode" class="tkgm-select" style="width:100%;">
        <option value="vertices">${isPolygon ? 'Tüm Köşe Noktalarını Üret (Parsel Köşeleri)' : 'Başlangıç, Bitiş ve Kırık Noktaları Üret'}</option>
        <option value="interval">${isPolygon ? 'Köşeler + Çevre Boyunca Belirli Aralıkla (m)' : 'Başlangıç/Bitiş + Belirli Mesafe Aralığıyla (m)'}</option>
        <option value="count">${isPolygon ? 'Çevreyi Eşit N Parçaya Böl' : 'Çizgiyi Eşit N Parçaya Böl'}</option>
      </select>
    </div>

    <div id="genPtIntervalRow" style="display:none; gap:8px; align-items:center;">
      <div class="tkgm-col">
        <label>Aralık Mesafesi (metre)</label>
        <input id="genPtInterval" type="number" step="0.5" min="0.1" value="10" class="tkgm-input" />
      </div>
    </div>

    <div id="genPtCountRow" style="display:none; gap:8px; align-items:center;">
      <div class="tkgm-col">
        <label>Eşit Parça Sayısı (N)</label>
        <input id="genPtCount" type="number" step="1" min="1" max="500" value="4" class="tkgm-input" />
      </div>
    </div>

    <div class="tkgm-row">
      <div class="tkgm-col">
        <label>Nokta Ön Eki</label>
        <input id="genPtPrefix" type="text" value="N" maxlength="8" class="tkgm-input" />
      </div>
      <div class="tkgm-col">
        <label>Başlangıç No</label>
        <input id="genPtStartNo" type="number" min="1" step="1" value="${defaultNextNo}" class="tkgm-input" />
      </div>
      <div class="tkgm-col" style="flex:1.6;">
        <label>Hedef Tabaka</label>
        <input id="genPtLayer" type="text" value="URETILEN_NOKTALAR" class="tkgm-input" />
      </div>
    </div>

    <div style="display:flex; flex-direction:column; gap:5px; padding:6px 8px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px;">
      <label style="display:flex; align-items:center; gap:7px; cursor:pointer; font-size:12px;">
        <input id="genPtAddDrawing" type="checkbox" checked />
        <span>Çizime <b>Nokta (Point)</b> objesi olarak ekle (DXF'e aktarılır)</span>
      </label>
      <label style="display:flex; align-items:center; gap:7px; cursor:pointer; font-size:12px;">
        <input id="genPtAddSaved" type="checkbox" checked />
        <span><b>Nokta Listesine</b> kaydet (Koordinat listesinde görünür)</span>
      </label>
    </div>

    <div id="genPtPreviewInfo" style="font-size:12px; font-weight:700; color:#0369a1; background:#e0f2fe; padding:6px 10px; border-radius:4px; text-align:center;">
      Hesaplanıyor...
    </div>
  `;

  const modeEl = wrap.querySelector('#genPtMode');
  const intervalRow = wrap.querySelector('#genPtIntervalRow');
  const intervalEl = wrap.querySelector('#genPtInterval');
  const countRow = wrap.querySelector('#genPtCountRow');
  const countEl = wrap.querySelector('#genPtCount');
  const prefixEl = wrap.querySelector('#genPtPrefix');
  const startNoEl = wrap.querySelector('#genPtStartNo');
  const layerEl = wrap.querySelector('#genPtLayer');
  const addDrawEl = wrap.querySelector('#genPtAddDrawing');
  const addSavedEl = wrap.querySelector('#genPtAddSaved');
  const previewEl = wrap.querySelector('#genPtPreviewInfo');

  const updatePreview = () => {
    const mode = modeEl.value;
    intervalRow.style.display = (mode === 'interval') ? 'flex' : 'none';
    countRow.style.display = (mode === 'count') ? 'flex' : 'none';
    const pts = cad.computeGeneratedPointsForEntity(ent, {
      mode,
      interval: parseFloat(intervalEl.value) || 10,
      count: parseInt(countEl.value, 10) || 4
    });
    const pref = (prefixEl.value || 'N').trim() || 'N';
    const sno = Math.max(1, parseInt(startNoEl.value, 10) || 1);
    const endNo = sno + Math.max(0, pts.length - 1);
    previewEl.textContent = pts.length > 0
      ? `✨ Toplam ${pts.length} nokta üretilecek (${pref}${sno} … ${pref}${endNo})`
      : 'Üretilecek nokta bulunamadı';
  };

  modeEl.onchange = updatePreview;
  intervalEl.oninput = updatePreview;
  countEl.oninput = updatePreview;
  prefixEl.oninput = () => {
    const pref = (prefixEl.value || 'N').trim() || 'N';
    startNoEl.value = cad.getNextGeneratedPointNumber(pref);
    updatePreview();
  };
  startNoEl.oninput = updatePreview;
  updatePreview();

  const btnCancel = document.createElement('button');
  btnCancel.className = 'modal-btn';
  btnCancel.textContent = 'VAZGEÇ';
  btnCancel.onclick = closeModal;

  const btnRun = document.createElement('button');
  btnRun.className = 'modal-btn primary';
  btnRun.textContent = '📍 NOKTA ÜRET';
  btnRun.onclick = () => {
    const res = cad.generatePointsFromSelected({
      entity: ent,
      mode: modeEl.value,
      interval: parseFloat(intervalEl.value) || 10,
      count: parseInt(countEl.value, 10) || 4,
      prefix: (prefixEl.value || 'N').trim() || 'N',
      startNo: parseInt(startNoEl.value, 10) || 1,
      layerName: (layerEl.value || 'URETILEN_NOKTALAR').trim() || 'URETILEN_NOKTALAR',
      addToDrawing: addDrawEl.checked,
      addToSavedList: addSavedEl.checked
    });

    if (!res.success) {
      showModal("Uyarı", escapeHtml(res.error || "Nokta üretilemedi."));
      return;
    }

    if (addDrawEl.checked) {
      setPointNamesVisible(true, true);
      if (!cad.showBalastro) {
        setBalastroVisible(true, true);
      }
      renderLayersList();
    }

    hudSelection.textContent = `✔ ${res.count} nokta üretildi (${res.layerName} tabakasına: ${res.addedDrawing}, listeye: ${res.addedSaved})`;

    // Üretilen noktaların özet koordinat tablosunu göster
    const tsvLines = ["NOKTA\tY (Sağa)\tX (Yukarı)\tZ (Kot)"];
    let rowsHtml = '';
    res.points.forEach((pt) => {
      tsvLines.push(`${pt.name}\t${pt.x.toFixed(3)}\t${pt.y.toFixed(3)}\t${(pt.z || 0).toFixed(3)}`);
      rowsHtml += `<tr>
        <td style="padding:4px 8px; border-bottom:1px solid #e2e8f0; font-weight:700; color:#0369a1;">${escapeHtml(pt.name)}</td>
        <td style="padding:4px 8px; border-bottom:1px solid #e2e8f0; font-family:monospace;">${pt.x.toFixed(3)}</td>
        <td style="padding:4px 8px; border-bottom:1px solid #e2e8f0; font-family:monospace;">${pt.y.toFixed(3)}</td>
        <td style="padding:4px 8px; border-bottom:1px solid #e2e8f0; font-family:monospace;">${(pt.z || 0).toFixed(3)}</td>
      </tr>`;
    });
    const tsvText = tsvLines.join('\n');

    const resultHtml = `
      <div style="font-size:12.5px; color:#0f172a;">
        <div style="background:#f0fdf4; border:1px solid #86efac; padding:8px 10px; border-radius:4px; margin-bottom:8px;">
          <b>✔ ${res.count} nokta başarıyla üretildi!</b><br>
          <span style="font-size:11.5px; color:#334155;">Çizime eklenen (${escapeHtml(res.layerName)}): <b>${res.addedDrawing}</b> • Nokta listesine eklenen: <b>${res.addedSaved}</b></span>
        </div>
        <div style="max-height:260px; overflow-y:auto; border:1px solid #cbd5e1; border-radius:4px;">
          <table style="width:100%; border-collapse:collapse; font-size:11.5px;">
            <thead style="position:sticky; top:0; background:#f8fafc;">
              <tr>
                <th style="padding:5px 8px; text-align:left; border-bottom:1px solid #cbd5e1;">NOKTA</th>
                <th style="padding:5px 8px; text-align:left; border-bottom:1px solid #cbd5e1;">Y (Sağa)</th>
                <th style="padding:5px 8px; text-align:left; border-bottom:1px solid #cbd5e1;">X (Yukarı)</th>
                <th style="padding:5px 8px; text-align:left; border-bottom:1px solid #cbd5e1;">Z (Kot)</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </div>
      </div>
    `;

    const btnCopyPts = document.createElement('button');
    btnCopyPts.className = 'modal-btn';
    btnCopyPts.textContent = '📋 KOORDİNATLARI KOPYALA';
    btnCopyPts.onclick = () => {
      navigator.clipboard.writeText(tsvText).then(() => {
        btnCopyPts.textContent = '✔ KOPYALANDI!';
        setTimeout(() => { btnCopyPts.textContent = '📋 KOORDİNATLARI KOPYALA'; }, 1500);
      }).catch(() => {});
    };

    const btnOk = document.createElement('button');
    btnOk.className = 'modal-btn primary';
    btnOk.textContent = 'TAMAM';
    btnOk.onclick = closeModal;

    showModal(`Üretilen Noktalar (${res.count})`, resultHtml, null, [btnCopyPts, btnOk]);
  };

  showModal("Otomatik Nokta Üret", wrap, null, [btnCancel, btnRun]);
}

function updateEntityInfoBox(s) {
  if (!entityInfoBox) return;
  if (!s) {
    entityInfoBox.classList.add('hidden');
    currentSelectedInfo = null;
    const btnEntSetback = document.getElementById('btnEntSetback');
    if (btnEntSetback) btnEntSetback.style.display = 'none';
    if (btnEntGenPoints) btnEntGenPoints.style.display = 'none';
    return;
  }

  currentSelectedInfo = s;
  entityInfoBox.classList.remove('hidden');

  const isPoly = (s.kind === "Polygon");
  const ep = (s.startPoint && s.endPoint) ? { isOpenLine: true, start: s.startPoint, end: s.endPoint, azimuthGon: s.azimuthGon } : cad.getEntityEndpoints(s.entity);
  const isOpenLine = !!(ep && ep.isOpenLine && !isPoly);
  const canGenPoints = isPoly || s.kind === "Line" || s.kind === "Polyline" || s.kind === "Arc";

  const btnEntSetback = document.getElementById('btnEntSetback');
  if (btnEntSetback) {
    btnEntSetback.style.display = isPoly ? 'inline-block' : 'none';
  }
  if (btnEntGenPoints) {
    btnEntGenPoints.style.display = canGenPoints ? 'inline-block' : 'none';
    btnEntGenPoints.title = isPoly
      ? "Seçili kapalı alan (parsel) için otomatik nokta üret"
      : "Seçili çizgi için başlangıç, bitiş ve ara noktalar üret";
  }

  if (entInfoColor) entInfoColor.style.backgroundColor = s.layerColor || cad.color(s.layer);
  if (entInfoLayer) entInfoLayer.textContent = `${s.layerName} [No: ${s.layer}]`;
  if (entInfoLayerSelect) {
    entInfoLayerSelect.innerHTML = '';
    const totalLayers = Math.max(cad.layers ? cad.layers.length : 0, (s.layer || 0) + 1);
    for (let i = 0; i < totalLayers; i++) {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = `[${i}] ${cad.layerName(i)}`;
      if (i === s.layer) opt.selected = true;
      entInfoLayerSelect.appendChild(opt);
    }
    const optNew = document.createElement('option');
    optNew.value = '__NEW__';
    optNew.textContent = '➕ Yeni Tabaka Oluştur...';
    entInfoLayerSelect.appendChild(optNew);
  }

  const kindMap = {
    Polygon: "Parsel / Alan",
    Line: "Çizgi (Açık Hat)",
    Polyline: "Kırık Hat (Açık)",
    Arc: "Yay (Açık)",
    Circle: "Çember",
    Point: "Nokta",
    Text: "Yazı / Etiket"
  };
  const typeName = kindMap[s.kind] || s.kind;
  if (entInfoKind) {
    entInfoKind.textContent = (s.kind === "Arc" || s.kind === "Circle")
      ? `${typeName} (R: ${(s.entity && s.entity.radius ? s.entity.radius.toFixed(2) : '0')} m)`
      : `${typeName} (${s.pointsCount || 1} nokta)`;
  }

  // Seçili obje kalınlığı seçicisi (Çizgi / Kırık Hat / Alan / Yay / Çember)
  if (entRowLineWidth && entInfoLineWidthSelect) {
    const hasStroke = (s.kind === "Polygon" || s.kind === "Line" || s.kind === "Polyline" || s.kind === "Arc" || s.kind === "Circle");
    entRowLineWidth.style.display = hasStroke ? 'flex' : 'none';
    if (hasStroke) {
      const curW = (s.entity && Number.isFinite(s.entity.lineWidth) && s.entity.lineWidth > 0) ? s.entity.lineWidth : 0;
      const optVals = Array.from(entInfoLineWidthSelect.options).map(o => parseFloat(o.value));
      let bestVal = "0";
      if (curW > 0) {
        let minDiff = Infinity;
        for (const ov of optVals) {
          if (ov <= 0) continue;
          const d = Math.abs(ov - curW);
          if (d < minDiff) { minDiff = d; bestVal = String(ov); }
        }
      }
      entInfoLineWidthSelect.value = bestVal;
    }
  }

  // Alan gösterimi
  if (s.area && s.area > 0.01) {
    if (entRowArea) entRowArea.style.display = 'flex';
    if (entInfoArea) entInfoArea.textContent = `${s.area.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
  } else {
    if (entRowArea) entRowArea.style.display = 'none';
  }

  // Uzunluk gösterimi
  if (s.length && s.length > 0.001 && !isPoly) {
    if (entRowLength) entRowLength.style.display = 'flex';
    if (entInfoLength) entInfoLength.textContent = `${s.length.toFixed(2)} m`;
  } else {
    if (entRowLength) entRowLength.style.display = 'none';
  }

  // Çevre gösterimi
  if (s.perimeter && s.perimeter > 0.01) {
    if (entRowPerimeter) entRowPerimeter.style.display = 'flex';
    if (entInfoPerimeter) entInfoPerimeter.textContent = `${s.perimeter.toFixed(2)} m`;
  } else {
    if (entRowPerimeter) entRowPerimeter.style.display = 'none';
  }

  // Yazı / Metin / Etiket
  if (s.text && s.text.trim()) {
    if (entRowText) entRowText.style.display = 'flex';
    if (entInfoText) entInfoText.textContent = s.text.trim();
  } else {
    if (entRowText) entRowText.style.display = 'none';
  }

  // Kapalı alan olmayan çizgi/hat/yay için Başlangıç & Bitiş koordinatları + Semt açısı
  if (isOpenLine && ep.start && ep.end) {
    if (entRowStartCoord) entRowStartCoord.style.display = 'flex';
    if (entInfoStartCoord) entInfoStartCoord.textContent = `Y: ${ep.start.x.toFixed(3)}   X: ${ep.start.y.toFixed(3)}`;
    if (entRowEndCoord) entRowEndCoord.style.display = 'flex';
    if (entInfoEndCoord) entInfoEndCoord.textContent = `Y: ${ep.end.x.toFixed(3)}   X: ${ep.end.y.toFixed(3)}`;
    if (entRowAzimuth) {
      if (Number.isFinite(ep.azimuthGon)) {
        entRowAzimuth.style.display = 'flex';
        if (entInfoAzimuth) entInfoAzimuth.textContent = `${ep.azimuthGon.toFixed(2)} gon`;
      } else {
        entRowAzimuth.style.display = 'none';
      }
    }
    if (entRowCoord) entRowCoord.style.display = 'none';
  } else {
    if (entRowStartCoord) entRowStartCoord.style.display = 'none';
    if (entRowEndCoord) entRowEndCoord.style.display = 'none';
    if (entRowAzimuth) entRowAzimuth.style.display = 'none';
    if (entRowCoord) entRowCoord.style.display = 'flex';
    // Koordinat Y (Sağa) - X (Yukarı)
    if (entInfoCoord) {
      if (Number.isFinite(s.x) && Number.isFinite(s.y)) {
        entInfoCoord.textContent = `Y: ${s.x.toFixed(3)}  X: ${s.y.toFixed(3)}`;
      } else {
        entInfoCoord.textContent = '---';
      }
    }
  }
}

cad.onSelectionChanged = (s) => {
  updateEntityInfoBox(s);

  if (!s) {
    hudSelection.textContent = "Hazır • Obje veya parsele tıklayarak seçin";
    return;
  }
  const typeText = (s.kind === "Polygon") ? "Alan" : ((s.kind === "Point") ? "Nokta" : ((s.kind === "Line") ? "Çizgi" : ((s.kind === "Polyline") ? "Kırık Hat" : ((s.kind === "Arc") ? "Yay" : s.kind))));
  if (s.isOpenLine && s.startPoint && s.endPoint) {
    hudSelection.textContent = `📁 ${s.layerName} • ${typeText} (${(s.length || 0).toFixed(2)} m) • BAŞ Y:${s.startPoint.x.toFixed(3)} X:${s.startPoint.y.toFixed(3)} → BİT Y:${s.endPoint.x.toFixed(3)} X:${s.endPoint.y.toFixed(3)}`;
  } else if (s.queryMode === "AREA" && s.area > 0) {
    hudSelection.textContent = `📁 Tabaka: ${s.layerName} [No: ${s.layer}] • ${typeText} • Alan: ${s.area.toFixed(2)} m² • Çevre: ${s.perimeter.toFixed(2)} m`;
  } else if (s.queryMode === "LENGTH") {
    hudSelection.textContent = `📁 Tabaka: ${s.layerName} [No: ${s.layer}] • ${typeText} • Uzunluk: ${s.length.toFixed(2)} m`;
  } else if (s.area > 0) {
    hudSelection.textContent = `📁 Tabaka: ${s.layerName} [No: ${s.layer}] • ${typeText} • Alan: ${s.area.toFixed(2)} m² • Çevre: ${s.perimeter.toFixed(2)} m`;
  } else {
    hudSelection.textContent = `📁 Tabaka: ${s.layerName} [No: ${s.layer}] • ${typeText} • Y (Sağa): ${s.x.toFixed(3)}  X (Yukarı): ${s.y.toFixed(3)}`;
  }
};

// Güvenlik: HTML Kaçış Yardımcısı (XSS Önleme)
function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Modal Helper
function showModal(title, content, onOk = null, customButtons = null) {
  modalTitle.textContent = title;
  if (typeof content === 'string') {
    modalBody.innerHTML = content;
  } else {
    modalBody.innerHTML = '';
    modalBody.appendChild(content);
  }

  modalFooter.innerHTML = '';
  if (customButtons) {
    customButtons.forEach(btn => modalFooter.appendChild(btn));
  } else {
    const ok = document.createElement('button');
    ok.className = 'modal-btn primary';
    ok.textContent = 'TAMAM';
    ok.onclick = () => {
      closeModal();
      if (onOk) onOk();
    };
    modalFooter.appendChild(ok);
  }

  modal.classList.add('show');
}

function closeModal() {
  modal.classList.remove('show');
}

btnModalClose.onclick = closeModal;
btnModalOk.onclick = closeModal;
modal.onclick = (e) => {
  if (e.target === modal) closeModal();
};

// EsoCAD Klasik Masaüstü Menü Çubuğu Sistemi + Priority+ Dinamik Taşma (⋯)
const appMenubar = document.getElementById('appMenubar');
const menubarNav = document.getElementById('menubarNav');
const menubarMoreItem = document.getElementById('menubarMoreItem');
const btnMenubarMore = document.getElementById('btnMenubarMore');
const menuMenubarMore = document.getElementById('menu-menubar-more');
let activeMenuId = null;

function closeAllMenus() {
  document.querySelectorAll('.menubar-dropdown').forEach(d => d.classList.remove('show'));
  document.querySelectorAll('.menubar-btn').forEach(b => b.classList.remove('open'));
  activeMenuId = null;
}

function openMenu(menuId, btn) {
  closeAllMenus();
  const dropdown = document.getElementById(menuId);
  if (!dropdown) return;

  const parentItem = dropdown.closest('.menubar-item');
  const isOverflowed = !!(parentItem && parentItem.classList.contains('menubar-overflowed'));
  const anchorBtn = isOverflowed ? (btnMenubarMore || btn) : btn;

  dropdown.style.left = '';
  dropdown.style.right = '';
  dropdown.style.top = '';

  if (isOverflowed) {
    // Taşmış menüler position:fixed (top:36px, left:0) kapsayıcısı içinden ⋯ butonunun altına hizalanır
    const anchorRect = anchorBtn ? anchorBtn.getBoundingClientRect() : null;
    dropdown.style.top = '0px';
    dropdown.style.left = (anchorRect ? Math.round(anchorRect.left) : 6) + 'px';
    dropdown.style.right = 'auto';
  }

  dropdown.classList.add('show');
  if (anchorBtn) anchorBtn.classList.add('open');
  activeMenuId = menuId;

  // Hem sağ hem sol ekran kenarından taşmayı önle (her ekran oranı ve zoom seviyesinde tam görünürlük)
  const rect = dropdown.getBoundingClientRect();
  const vw = window.innerWidth;
  const margin = 6;

  if (isOverflowed) {
    let targetLeft = rect.left;
    if (rect.right > vw - margin) {
      targetLeft = Math.max(margin, vw - margin - rect.width);
    }
    if (targetLeft < margin) {
      targetLeft = margin;
    }
    dropdown.style.left = Math.round(targetLeft) + 'px';
    dropdown.style.right = 'auto';
  } else {
    const parentRect = parentItem ? parentItem.getBoundingClientRect() : { left: 0 };
    if (rect.right > vw - margin) {
      const desiredLeft = Math.max(margin, vw - margin - rect.width);
      dropdown.style.left = Math.round(desiredLeft - parentRect.left) + 'px';
      dropdown.style.right = 'auto';
    } else if (rect.left < margin) {
      dropdown.style.left = Math.round(margin - parentRect.left) + 'px';
      dropdown.style.right = 'auto';
    }
  }
}

// Menü Butonları Tıklama ve Hover Gezinme (Desktop Hover UX)
document.querySelectorAll('.menubar-btn').forEach(btn => {
  btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const menuId = btn.dataset.menu;
    if (activeMenuId === menuId) {
      closeAllMenus();
    } else {
      openMenu(menuId, btn);
    }
  });

  btn.addEventListener('mouseenter', () => {
    // Eğer herhangi bir menü açıksa, fare diğer menünün üzerine geldiğinde otomatik geçiş yap
    if (activeMenuId && activeMenuId !== btn.dataset.menu) {
      openMenu(btn.dataset.menu, btn);
    }
  });
});

// Menü içi bir aksiyona veya boşluğa tıklandığında menüyü kapat
document.querySelectorAll('.menu-action').forEach(item => {
  item.addEventListener('click', () => {
    closeAllMenus();
  });
});

window.addEventListener('click', (e) => {
  if (!e.target.closest('.menubar-item')) {
    closeAllMenus();
  }
});

// Priority+ Dinamik Taşma Motoru: Küçük ekranlarda veya Windows %125-%150 ölçeklendirmede
// menülerin sağ butonlarla çakışmasını fiziksel olarak imkânsız kılar; sığmayanları ⋯ altına toplar.
(function initMenubarResponsiveOverflow() {
  if (!appMenubar || !menubarNav || !menubarMoreItem || !menuMenubarMore) return;

  const brandEl = appMenubar.querySelector('.menubar-brand');
  const rightEl = appMenubar.querySelector('.menubar-right');
  const regularItems = Array.from(menubarNav.children).filter(
    el => el.classList.contains('menubar-item') && el.id !== 'menubarMoreItem'
  );
  if (!regularItems.length) return;

  let lastOverflowKey = '';
  let rafPending = false;

  function layoutMenubarOverflow() {
    rafPending = false;

    // 1) Ölçüm için geçici olarak tüm menüleri görünür yap, ⋯ butonunu gizle
    regularItems.forEach(item => item.classList.remove('menubar-overflowed'));
    menubarMoreItem.style.display = 'none';

    const headerW = appMenubar.clientWidth;
    if (headerW <= 0) return;

    const brandW = brandEl ? Math.ceil(brandEl.getBoundingClientRect().width) : 0;
    const rightW = rightEl ? Math.ceil(rightEl.getBoundingClientRect().width) : 0;
    // Header sol/sağ padding + flex gap + güvenli boşluk tamponu
    const availW = Math.max(46, headerW - brandW - rightW - 28);

    const widths = regularItems.map(item => Math.ceil(item.getBoundingClientRect().width) + 2);
    const totalW = widths.reduce((sum, w) => sum + w, 0);

    const overflowedItems = [];
    if (totalW > availW) {
      const moreBtnReserve = 46; // ⋯▾ buton genişliği + tampon
      const budget = Math.max(0, availW - moreBtnReserve);
      let used = 0;
      let spilling = false;
      for (let i = 0; i < regularItems.length; i++) {
        if (!spilling && used + widths[i] <= budget) {
          used += widths[i];
        } else {
          spilling = true;
          regularItems[i].classList.add('menubar-overflowed');
          overflowedItems.push(regularItems[i]);
        }
      }
      menubarMoreItem.style.display = '';
    }

    const overflowKey = overflowedItems
      .map(it => it.querySelector('.menubar-btn')?.dataset.menu || '')
      .join('|');

    if (overflowKey !== lastOverflowKey) {
      lastOverflowKey = overflowKey;
      menuMenubarMore.innerHTML = '';

      if (overflowedItems.length > 0) {
        const hiddenNames = [];
        overflowedItems.forEach(item => {
          const origBtn = item.querySelector('.menubar-btn');
          if (!origBtn) return;
          const menuId = origBtn.dataset.menu;
          const labelSpan = origBtn.querySelector('span:not(.menu-caret)');
          const labelText = labelSpan ? labelSpan.textContent.trim() : origBtn.textContent.replace('▾', '').trim();
          const useEl = origBtn.querySelector('svg use');
          const iconHref = useEl ? (useEl.getAttribute('href') || useEl.getAttribute('xlink:href')) : '';
          hiddenNames.push(labelText);

          const row = document.createElement('div');
          row.className = 'menubar-more-row';
          row.dataset.targetMenu = menuId;
          row.innerHTML = `
            <span class="menu-label">
              ${iconHref ? `<svg class="cad-ico menu-ico"><use href="${iconHref}"/></svg>` : ''}
              <span>${labelText}</span>
            </span>
            <span class="menubar-more-chevron">›</span>
          `;
          row.addEventListener('click', (e) => {
            e.stopPropagation();
            openMenu(menuId, btnMenubarMore);
          });
          menuMenubarMore.appendChild(row);
        });
        if (btnMenubarMore) {
          btnMenubarMore.title = `Diğer Menüler: ${hiddenNames.join(', ')}`;
        }
      } else {
        if (activeMenuId === 'menu-menubar-more') closeAllMenus();
      }
    }
  }

  function scheduleMenubarLayout() {
    if (rafPending) return;
    rafPending = true;
    requestAnimationFrame(layoutMenubarOverflow);
  }

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(scheduleMenubarLayout);
    ro.observe(appMenubar);
    if (rightEl) ro.observe(rightEl);
  }
  window.addEventListener('resize', scheduleMenubarLayout);
  if (document.fonts && document.fonts.ready) {
    document.fonts.ready.then(scheduleMenubarLayout).catch(() => {});
  }
  layoutMenubarOverflow();
})();

// Sağ Menubar Hızlı Erişim Butonları
const qBtnTkgm = document.getElementById('qBtnTkgm');
if (qBtnTkgm) {
  qBtnTkgm.onclick = () => toggleParcelPanel(true, 'live');
}

const qBtnLayers = document.getElementById('qBtnLayers');
if (qBtnLayers) {
  qBtnLayers.onclick = () => toggleLayerPanel();
}

const qBtnFitScreen = document.getElementById('qBtnFitScreen');
if (qBtnFitScreen) {
  qBtnFitScreen.onclick = () => cad.fitToScreen(true);
}

// Standart Kısayollar (Ctrl+O, Ctrl+L, Home, W, Esc)
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && (e.key === 'o' || e.key === 'O')) {
    e.preventDefault();
    fileInput.click();
  } else if ((e.ctrlKey || e.metaKey) && (e.key === 'l' || e.key === 'L')) {
    e.preventDefault();
    layerPanel.classList.toggle('hidden');
    if (!layerPanel.classList.contains('hidden')) renderLayersList();
  } else if ((e.ctrlKey || e.metaKey) && (e.key === 'c' || e.key === 'C')) {
    if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) return;
    if (cad.selected) {
      e.preventDefault();
      copySelectedEntityInfo();
    }
  } else if (e.key === 'Escape') {
    closeAllMenus();
    closeModal();
    if (entityInfoBox && !entityInfoBox.classList.contains('hidden')) {
      entityInfoBox.classList.add('hidden');
    }
    if (parcelPanel && !parcelPanel.classList.contains('hidden')) {
      toggleParcelPanel(false);
    }
    if (layerPanel && !layerPanel.classList.contains('hidden')) {
      toggleLayerPanel(false);
    }
    if (typeof togglePointListPanel === 'function') {
      const pPanel = document.getElementById('pointListPanel');
      if (pPanel && !pPanel.classList.contains('hidden')) {
        togglePointListPanel(false);
      }
    }
    cad.cancelBoxSelect();
    cad.clearSelection();
    cad.clearMeasure();
    cad.setQueryMode(cad.QueryMode.SELECT);
    setActiveModeBtn(document.getElementById('btnQuerySelect'));
    hudSelection.textContent = "SEÇİM MODU (El İmleci Aktif) • Obje veya parsele tıklayarak seçin";
  } else if (!e.ctrlKey && !e.metaKey && (e.key === 's' || e.key === 'S')) {
    if (document.activeElement && (document.activeElement.tagName === 'INPUT' || document.activeElement.tagName === 'TEXTAREA')) return;
    e.preventDefault();
    cad.cancelBoxSelect();
    cad.setQueryMode(cad.QueryMode.SELECT);
    setActiveModeBtn(document.getElementById('btnQuerySelect'));
    hudSelection.textContent = "SEÇİM MODU (El İmleci Aktif) • Obje veya parsele tıklayarak seçin";
  } else if (!e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === 'm' || e.key === 'M')) {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    e.preventDefault();
    cad.setQueryMode(cad.QueryMode.DISTANCE);
    setActiveModeBtn(document.getElementById('btnMeasureDist'));
    hudSelection.textContent = "2 NOKTA MESAFE • Başlangıç ve bitiş noktalarını seçin";
  } else if (!e.ctrlKey && !e.metaKey && !e.shiftKey && (e.key === 'k' || e.key === 'K')) {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    e.preventDefault();
    cad.setQueryMode(cad.QueryMode.POLYLINE);
    setActiveModeBtn(document.getElementById('btnMeasurePoly'));
    hudSelection.textContent = "KIRIK HAT TOPLAM MESAFE • Noktaları sırayla seçin, çift tıkla tamamlayın";
  } else if (e.shiftKey && (e.key === 'A' || e.key === 'a')) {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    e.preventDefault();
    cad.setQueryMode(cad.QueryMode.FREE_AREA);
    setActiveModeBtn(document.getElementById('btnMeasureFreeArea'));
    hudSelection.textContent = "SERBEST ÇOKGEN ALANI • Harita üzerinde köşelere tıklayın, çift tıkla tamamlayın";
  } else if (!e.ctrlKey && !e.altKey && !e.metaKey && (e.key === 'n' || e.key === 'N')) {
    if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
    e.preventDefault();
    setPointNamesVisible(!cad.showPointNames);
  }
});

// Full Screen Toggle (F11 / Tam Ekran)
const btnFullScreen = document.getElementById('btnFullScreen');
if (btnFullScreen) {
  btnFullScreen.onclick = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };
}

// Projection Selector Items
document.querySelectorAll('#drop-proj .dropdown-item').forEach(item => {
  item.addEventListener('click', () => {
    const proj = item.dataset.proj;
    cad.setProjection(proj);

    const labels = {
      'NONE': 'Projeksiyon: Yok',
      'ITRF33': 'ITRF96 / TM33',
      'ITRF30': 'ITRF96 / TM30',
      'ITRF36': 'ITRF96 / TM36',
      'ITRF27': 'ITRF96 / TM27',
      'ED50_TM33': 'ED50 / TM33',
      'ED50_TM30': 'ED50 / TM30',
      'ED50_TM36': 'ED50 / TM36',
      'ED50_TM27': 'ED50 / TM27',
      'UTM35': 'WGS84 / UTM 35',
      'UTM36': 'WGS84 / UTM 36',
      'UTM37': 'WGS84 / UTM 37'
    };

    projLabel.textContent = labels[proj] || proj;
    closeAllMenus();

    if (proj !== 'NONE') {
      hudSelection.textContent = `${labels[proj]} koordinat sistemi aktif edildi`;
      if (!cad.satelliteEnabled) {
        cad.satelliteEnabled = true;
        btnSatellite.classList.add('active');
        satStatusLabel.textContent = "Google Uydu: Açık";
      }
      cad.requestRender();
    } else {
      hudSelection.textContent = "Projeksiyon kapatıldı (CAD Modu)";
      cad.satelliteEnabled = false;
      btnSatellite.classList.remove('active');
      satStatusLabel.textContent = "Google Uydu: Kapalı";
      cad.requestRender();
    }
  });
});

// Satellite Provider & Opacity Selector Items
document.querySelectorAll('#drop-sat-settings .dropdown-item').forEach(item => {
  item.addEventListener('click', () => {
    if (item.dataset.satProvider) {
      cad.setSatelliteProvider(item.dataset.satProvider);
      if (!cad.satelliteEnabled) {
        cad.satelliteEnabled = true;
        btnSatellite.classList.add('active');
        satStatusLabel.textContent = "Uydu: Açık";
      }
      hudSelection.textContent = `GIS Altlığı Aktif: ${item.textContent}`;
    } else if (item.dataset.satOpacity) {
      cad.setSatelliteOpacity(parseFloat(item.dataset.satOpacity));
      hudSelection.textContent = `Uydu ${item.textContent}`;
    }
    closeAllMenus();
  });
});

// Satellite Toggle Button
btnSatellite.onclick = () => {
  if (cad.projection === "NONE") {
    // If no projection is chosen, default to ITRF 33 (Dilim 33) as requested!
    cad.setProjection('ITRF33');
    projLabel.textContent = "ITRF96 / TM33";
  }

  const on = cad.toggleSatellite();
  if (on) {
    btnSatellite.classList.add('active');
    satStatusLabel.textContent = "Uydu: Açık";
    hudSelection.textContent = "GIS & Uydu altlığı devrede (ITRF96 / TM33)";
  } else {
    btnSatellite.classList.remove('active');
    satStatusLabel.textContent = "Uydu: Kapalı";
    hudSelection.textContent = "GIS & Uydu altlığı kapatıldı";
  }
};

// Mode Buttons Group helper
const modeButtons = [
  document.getElementById('btnQuerySelect'),
  document.getElementById('btnQueryArea'),
  document.getElementById('btnMeasureFreeArea'),
  document.getElementById('btnMeasureDist'),
  document.getElementById('btnMeasurePoly'),
  document.getElementById('btnMeasureAngle'),
  document.getElementById('btnMeasurePerpendicular'),
  document.getElementById('btnPointCapture')
];

function setActiveModeBtn(activeBtn) {
  modeButtons.forEach(btn => {
    if (btn) {
      btn.classList.remove('active');
      btn.classList.remove('active-mode');
    }
  });
  if (activeBtn) {
    activeBtn.classList.add('active');
    activeBtn.classList.add('active-mode');
  }
  const bottomSelectBtn = document.getElementById('bBtnSelectMode');
  const bottomBoxBtn = document.getElementById('bBtnBoxSelect');
  if (bottomSelectBtn) {
    const isSelect = (activeBtn && activeBtn.id === 'btnQuerySelect');
    bottomSelectBtn.classList.toggle('active', isSelect);
  }
  if (bottomBoxBtn && activeBtn && activeBtn.id !== 'btnQuerySelect') {
    bottomBoxBtn.classList.remove('active');
  }
}

// Load NCZ File Function
async function loadNCZFile(file) {
  currentLoadedFileName = file.name;
  fileInfo.textContent = `${file.name} taranıyor...`;
  hudSelection.textContent = "NCZ binary geometriler çözümleniyor...";

  try {
    const arrayBuffer = await file.arrayBuffer();
    const t0 = performance.now();
    const report = parseNCZ(arrayBuffer);
    const t1 = performance.now();

    cad.setEntities(report.entities, report.layers, report.layerColors, report.layerVisibility, {
      layerWidths: report.layerWidths,
      lineTypes: report.lineTypes
    });

    // Yüklenen NCZ çiziminin kendi sınırlarını sakla ve projeksiyonunu tespit et
    const nczBounds = { minX: cad.minX, maxX: cad.maxX, minY: cad.minY, maxY: cad.maxY };
    const mproj = report.projection || null;
    const detectedProj = mproj ? mproj.code : cad.detectProjection();
    const projNames = {
      'ITRF27': 'ITRF96 / TM27',
      'ITRF30': 'ITRF96 / TM30',
      'ITRF33': 'ITRF96 / TM33',
      'ITRF36': 'ITRF96 / TM36',
      'ITRF39': 'ITRF96 / TM39',
      'ITRF42': 'ITRF96 / TM42',
      'ITRF45': 'ITRF96 / TM45',
      'ED50_TM27': 'ED50 / TM27',
      'ED50_TM30': 'ED50 / TM30',
      'ED50_TM33': 'ED50 / TM33',
      'ED50_TM36': 'ED50 / TM36',
      'UTM35': 'WGS84 / UTM 35',
      'UTM36': 'WGS84 / UTM 36',
      'UTM37': 'WGS84 / UTM 37'
    };

    let projMsg = "";
    let restoredCount = 0;
    if (detectedProj) {
      if (mproj) {
        // Dosya başlığındaki gerçek Netcad MPROJ projeksiyonunu birebir uygula
        cad.setProjection(mproj.code);
        cad.satelliteEnabled = true;
        if (btnSatellite) btnSatellite.classList.add('active');
        if (satStatusLabel) satStatusLabel.textContent = "Google Uydu: Açık";
        if (projLabel) projLabel.textContent = mproj.label || projNames[mproj.code] || mproj.code;
        projMsg = ` • Netcad MPROJ: ${mproj.label || mproj.code} otomatik uygulandı`;
      } else if (cad.projection === "NONE") {
        cad.setProjection(detectedProj);
        cad.satelliteEnabled = true;
        if (btnSatellite) btnSatellite.classList.add('active');
        if (satStatusLabel) satStatusLabel.textContent = "Google Uydu: Açık";
        if (projLabel) projLabel.textContent = projNames[detectedProj] || detectedProj;
        projMsg = ` • ${projNames[detectedProj] || detectedProj} algılandı ve Google Uydu açıldı`;
      } else {
        const activeProjName = projNames[cad.projection] || cad.projection;
        if (projLabel) projLabel.textContent = activeProjName;
        projMsg = ` • Ulusal koordinat algılandı (${activeProjName})`;
      }

      // Ulusal koordinatlı çizimde kayıtlı TKGM parselleri varsa haritanın üzerine ekle
      restoredCount = restoreAllStoredParcelsToMap(false);
      if (restoredCount > 0 && report.entities.length > 0) {
        cad.zoomToBounds(nczBounds.minX, nczBounds.maxX, nczBounds.minY, nczBounds.maxY, false);
      }
    } else if (report.entities.length > 0) {
      // Yerel / projeksiyonsuz CAD koordinatı: uyduyu kapat ki çizim net görünsün
      cad.satelliteEnabled = false;
      if (btnSatellite) btnSatellite.classList.remove('active');
      if (satStatusLabel) satStatusLabel.textContent = "Google Uydu: Kapalı";
      projMsg = " • Yerel CAD koordinatı algılandı (Uydu kapatıldı)";
      cad.requestRender();
    }

    renderLayersList();
    updateSavedParcelsBadge();
    if (typeof updatePointCountsUI === 'function') updatePointCountsUI();
    if (typeof refreshPointListIfOpen === 'function') refreshPointListIfOpen();

    const hiddenCount = cad.hidden.size;
    const openCount = Math.max(0, report.layers.length - hiddenCount);
    const hiddenMsg = (hiddenCount > 0) ? ` • ${openCount} açık / ${hiddenCount} kapalı tabaka` : '';
    const restoredMsg = (restoredCount > 0) ? ` • ${restoredCount} kayıtlı parsel eklendi` : '';

    const kb = (report.size / 1024).toFixed(0);
    const parseSec = ((t1 - t0) / 1000).toFixed(2);
    fileInfo.textContent = `${file.name} (${kb} KB) • NCZ Sürüm: ${report.version} • ${report.entities.length.toLocaleString()} geometri (${parseSec}s)`;
    hudSelection.textContent = `Hazır • ${report.entities.length.toLocaleString()} geometri başarıyla yüklendi${projMsg}${hiddenMsg}${restoredMsg}`;

    const counts = {};
    for (let i = 0; i < report.entities.length; i++) {
      const k = report.entities[i].kind;
      counts[k] = (counts[k] || 0) + 1;
    }
    const sortedKinds = Object.entries(counts).sort((a, b) => b[1] - a[1]);
    const projSummary = mproj
      ? `${mproj.label} (MPROJ başlığından okundu)`
      : (detectedProj ? `${projNames[cad.projection] || cad.projection} (Koordinattan algılandı)` : 'Yerel CAD Koordinatı');
    const lineTypesCount = report.lineTypes ? report.lineTypes.length : 0;

    const summaryHtml = `
      <div style="line-height: 1.8;">
        <div><strong>Dosya Adı:</strong> ${escapeHtml(file.name)}</div>
        <div><strong>Dosya Boyutu:</strong> ${report.size.toLocaleString()} bayt (${kb} KB)</div>
        <div><strong>Çözümleme Süresi:</strong> ${parseSec} saniye</div>
        <div><strong>NCZ Sürümü:</strong> ${escapeHtml(report.version)}</div>
        <div><strong>Projeksiyon:</strong> ${escapeHtml(projSummary)}</div>
        <div><strong>Tabakalar:</strong> ${report.layers.length} toplam (${openCount} açık, ${hiddenCount} kapalı)</div>
        <div><strong>Çizgi Tipleri:</strong> ${lineTypesCount} stil yüklendi</div>
        <div><strong>Toplam Geometri:</strong> ${report.entities.length.toLocaleString()}</div>
        <div style="margin-top: 10px;"><strong>Geometri Tipleri Dağılımı:</strong></div>
        <div class="mono-table" style="margin-top: 6px;">${sortedKinds.map(([k, v]) => `${escapeHtml(k.padEnd(12))}: ${v.toLocaleString()}`).join('\n')}</div>
      </div>
    `;
    showModal("NCZ Başarıyla Açıldı", summaryHtml);
  } catch (err) {
    console.error("Hata:", err);
    fileInfo.textContent = "Dosya okuma hatası";
    hudSelection.textContent = "Hata: Dosya çözümlenemedi!";
    showModal("Hata", `<div style="color: #f85149;">Dosya açılırken hata oluştu: ${escapeHtml(err.message)}</div>`);
  }
}

// DXF / KML Açma & Mevcut Çizime Ekleme Yardımcısı
function applyImportedCadData(file, parsed, isKml = false) {
  const finishReplace = () => {
    currentLoadedFileName = file.name;
    fileInfo.textContent = `${file.name} (${parsed.entities.length.toLocaleString('tr-TR')} obje)`;

    if (isKml && parsed.projection && parsed.projection.code) {
      cad.projection = parsed.projection.code;
      cad.satelliteEnabled = true;
      const satStatusLabel = document.getElementById('satStatusLabel');
      const satInd = document.getElementById('satIndicator');
      if (satStatusLabel) satStatusLabel.textContent = 'Google Uydu: Açık';
      if (satInd) satInd.classList.add('active');
      const pLbl = document.getElementById('projLabel');
      if (pLbl) pLbl.textContent = `Projeksiyon: ${parsed.projection.label}`;
    } else if (!isKml) {
      // DXF koordinatları harita koordinatı değilse (yerel CAD 0..10000) uyduyu kapatıp temiz CAD moduna geç
      let sampleX = 0, sampleY = 0;
      for (let i = 0; i < parsed.entities.length; i++) {
        const pt = parsed.entities[i].points && parsed.entities[i].points[0];
        if (pt && (Math.abs(pt.x) > 0 || Math.abs(pt.y) > 0)) {
          sampleX = Math.abs(pt.x);
          sampleY = Math.abs(pt.y);
          break;
        }
      }
      const looksLikeGeoMap = (sampleX > 100000 && sampleX < 1200000 && sampleY > 3500000 && sampleY < 5200000);
      if (!looksLikeGeoMap) {
        cad.projection = "NONE";
        cad.satelliteEnabled = false;
        const satStatusLabel = document.getElementById('satStatusLabel');
        const satInd = document.getElementById('satIndicator');
        if (satStatusLabel) satStatusLabel.textContent = 'Google Uydu: Kapalı';
        if (satInd) satInd.classList.remove('active');
        const pLbl = document.getElementById('projLabel');
        if (pLbl) pLbl.textContent = 'Projeksiyon: Yok (CAD)';
      }
    }

    cad.setEntities(parsed.entities, parsed.layers, parsed.layerColors, parsed.layerVisibility, {
      layerWidths: parsed.layerWidths || [],
      lineTypes: parsed.lineTypes || []
    });

    renderLayersList();
    if (typeof updatePointCountsUI === 'function') updatePointCountsUI();
    if (typeof refreshPointListIfOpen === 'function') refreshPointListIfOpen();

    const projTxt = (parsed.projection && parsed.projection.label) ? ` • ${parsed.projection.label}` : '';
    hudSelection.textContent = `✔ ${parsed.format} açıldı: ${file.name} (${parsed.entities.length.toLocaleString('tr-TR')} obje, ${parsed.layers.length} tabaka${projTxt})`;
  };

  const finishOverlay = () => {
    const prefix = file.name.replace(/\.(dxf|kml)$/i, '').replace(/[^\wÇĞİÖŞÜçğıöşü-]+/g, '_').slice(0, 18);
    const res = cad.mergeImportedEntities(parsed, prefix);
    renderLayersList();
    if (typeof refreshPointListIfOpen === 'function') refreshPointListIfOpen();
    hudSelection.textContent = `✔ ${parsed.format} mevcut çizime eklendi: +${res.addedEntities.toLocaleString('tr-TR')} obje, +${res.addedLayers} tabaka (${file.name})`;
  };

  // Ekranda zaten açık bir çizim varsa Yeni Aç / Üzerine Ekle seçeneği sun
  if (cad.entities && cad.entities.length > 0) {
    const bodyHtml = `
      <div style="font-size:13px; color:#0f172a; line-height:1.5;">
        <b>${escapeHtml(file.name)}</b> dosyası okundu:<br>
        <span style="color:#0369a1; font-weight:700;">${parsed.entities.length.toLocaleString('tr-TR')} obje</span> • <b>${parsed.layers.length} tabaka</b> (${escapeHtml(parsed.format)})<br><br>
        Ekranda şu an açık bir çizim var. Bu dosyayı nasıl yüklemek istersiniz?
      </div>
    `;
    const btnOverlay = document.createElement('button');
    btnOverlay.className = 'modal-btn';
    btnOverlay.textContent = '➕ MEVCUT ÇİZİMİN ÜZERİNE EKLE';
    btnOverlay.onclick = () => {
      closeModal();
      finishOverlay();
    };

    const btnReplace = document.createElement('button');
    btnReplace.className = 'modal-btn primary';
    btnReplace.textContent = '📂 YENİ PROJE OLARAK AÇ';
    btnReplace.onclick = () => {
      closeModal();
      finishReplace();
    };

    showModal(`${parsed.format} Dosyası Yükle`, bodyHtml, null, [btnOverlay, btnReplace]);
  } else {
    finishReplace();
  }
}

async function loadDXFFile(file) {
  if (!file) return;
  try {
    fileInfo.textContent = `DXF okunuyor: ${file.name}...`;
    hudSelection.textContent = `AutoCAD DXF ayrıştırılıyor: ${file.name}...`;
    const buf = await file.arrayBuffer();
    const text = decodeTextBuffer(buf);
    const parsed = parseDXF(text);
    if (!parsed.entities || parsed.entities.length === 0) {
      showModal("DXF Bilgisi", `"${escapeHtml(file.name)}" içinde çizilebilir geometri bulunamadı.`);
      fileInfo.textContent = "DXF boş";
      return;
    }
    applyImportedCadData(file, parsed, false);
  } catch (err) {
    console.error("DXF okuma hatası:", err);
    fileInfo.textContent = "DXF okuma hatası";
    hudSelection.textContent = `Hata: ${err.message || 'DXF çözümlenemedi'}`;
    showModal("DXF Açma Hatası", `<div style="color:#dc2626;">${escapeHtml(err.message || String(err))}</div>`);
  }
}

async function loadKMLFile(file) {
  if (!file) return;
  try {
    fileInfo.textContent = `KML okunuyor: ${file.name}...`;
    hudSelection.textContent = `Google Earth KML projeksiyon dönüşümü yapılıyor: ${file.name}...`;
    const buf = await file.arrayBuffer();
    const text = decodeTextBuffer(buf);
    // Mevcut çizim varsa onun projeksiyonuna dönüştür ki birebir otursun; yoksa otomatik ITRF96 dilimi seç
    const targetProj = (cad.entities.length > 0 && cad.projection && cad.projection !== "NONE") ? cad.projection : "NONE";
    const parsed = parseKML(text, { projection: targetProj, proj4Fn: window.proj4 });
    if (!parsed.entities || parsed.entities.length === 0) {
      showModal("KML Bilgisi", `"${escapeHtml(file.name)}" içinde Nokta, Çizgi veya Alan bulunamadı.`);
      fileInfo.textContent = "KML boş";
      return;
    }
    applyImportedCadData(file, parsed, true);
  } catch (err) {
    console.error("KML okuma hatası:", err);
    fileInfo.textContent = "KML okuma hatası";
    hudSelection.textContent = `Hata: ${err.message || 'KML çözümlenemedi'}`;
    showModal("KML Açma Hatası", `<div style="color:#dc2626;">${escapeHtml(err.message || String(err))}</div>`);
  }
}

// File Inputs & Drag-and-Drop
const dxfFileInput = document.getElementById('dxfFileInput');
const kmlFileInput = document.getElementById('kmlFileInput');
const btnOpenDxf = document.getElementById('btnOpenDxf');
const btnOpenKml = document.getElementById('btnOpenKml');

function dispatchDroppedOrPickedFile(f) {
  if (!f) return;
  const low = (f.name || '').toLowerCase();
  if (low.endsWith('.dxf')) {
    loadDXFFile(f);
  } else if (low.endsWith('.kml')) {
    loadKMLFile(f);
  } else if (low.endsWith('.json')) {
    if (typeof loadEsoCadProjectFile === 'function') loadEsoCadProjectFile(f);
  } else if (low.endsWith('.ncn') || low.endsWith('.txt') || low.endsWith('.csv')) {
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = cad.parseCoordinateText(String(reader.result || ''), 'N');
      if (parsed.length > 0) {
        const res = cad.importPointsToSaved(parsed, { addToDrawing: true, layerName: 'ITHAL_NOKTALAR' });
        setPointNamesVisible(true, true);
        if (!cad.showBalastro) setBalastroVisible(true, true);
        renderLayersList();
        cad.fitToScreen(true);
        togglePointListPanel(true);
        hudSelection.textContent = `✔ ${f.name}: ${res.addedSaved} nokta listeye, ${res.addedDrawing} nokta çizime aktarıldı`;
      } else {
        showModal('Uyarı', `"${escapeHtml(f.name)}" içinde geçerli koordinat satırı bulunamadı.`);
      }
    };
    reader.readAsText(f, 'utf-8');
  } else {
    loadNCZFile(f);
  }
}

document.getElementById('btnOpenFile').onclick = () => { fileInput.value = ''; fileInput.click(); };
fileInput.onchange = (e) => {
  if (e.target.files.length > 0) dispatchDroppedOrPickedFile(e.target.files[0]);
};

if (btnOpenDxf && dxfFileInput) {
  btnOpenDxf.onclick = () => { dxfFileInput.value = ''; dxfFileInput.click(); };
  dxfFileInput.onchange = (e) => {
    if (e.target.files.length > 0) loadDXFFile(e.target.files[0]);
  };
}

if (btnOpenKml && kmlFileInput) {
  btnOpenKml.onclick = () => { kmlFileInput.value = ''; kmlFileInput.click(); };
  kmlFileInput.onchange = (e) => {
    if (e.target.files.length > 0) loadKMLFile(e.target.files[0]);
  };
}

workspace.addEventListener('dragover', (e) => {
  e.preventDefault();
  dropZone.classList.add('active');
});

workspace.addEventListener('dragleave', (e) => {
  if (e.relatedTarget === null || !workspace.contains(e.relatedTarget)) {
    dropZone.classList.remove('active');
  }
});

workspace.addEventListener('drop', (e) => {
  e.preventDefault();
  dropZone.classList.remove('active');
  if (e.dataTransfer.files.length > 0) {
    dispatchDroppedOrPickedFile(e.dataTransfer.files[0]);
  }
});

// Layer Panel Butonları
const btnToggleLayers = document.getElementById('btnToggleLayers');
if (btnToggleLayers) {
  btnToggleLayers.onclick = () => toggleLayerPanel();
}
const btnClosePanel = document.getElementById('btnClosePanel');
if (btnClosePanel) {
  btnClosePanel.onclick = () => toggleLayerPanel(false);
}

// Gelişmiş Tabaka Yönetimi Durumları
let layerSortMode = 'NAME'; // 'NAME' (A-Z) veya 'COUNT' (Geometri Çoktan Aza)
let filterOnlyNonEmpty = false; // Sadece geometrisi olan tabakaları göster

function updateLayerStats(totalLayers, visibleLayers, totalGeoms) {
  const statsBar = document.getElementById('layerStatsBar');
  if (statsBar) {
    statsBar.textContent = `${visibleLayers} / ${totalLayers} açık • Toplam ${totalGeoms.toLocaleString()} geometri`;
  }
}

function openAddLayerModal() {
  const box = document.createElement('div');
  box.style.display = 'flex';
  box.style.flexDirection = 'column';
  box.style.gap = '12px';

  const rowName = document.createElement('div');
  rowName.innerHTML = `
    <label style="display:block; font-size:12px; margin-bottom:4px; color:#c9d1d9;">Tabaka Adı:</label>
    <input type="text" id="newLayerNameInput" placeholder="Örn: 101_PARSEL veya BİNA" style="width:100%; padding:8px 10px; background:#0d1117; border:1px solid #30363d; border-radius:4px; color:#fff; font-size:13px;">
  `;

  const rowColor = document.createElement('div');
  rowColor.innerHTML = `
    <label style="display:block; font-size:12px; margin-bottom:4px; color:#c9d1d9;">Tabaka Rengi:</label>
    <div style="display:flex; align-items:center; gap:10px;">
      <input type="color" id="newLayerColorInput" value="#39c5cf" style="width:40px; height:32px; border:none; background:transparent; cursor:pointer;">
      <span style="font-size:11.5px; color:#8b949e;">Haritada bu renkle çizilecektir</span>
    </div>
  `;

  box.appendChild(rowName);
  box.appendChild(rowColor);

  const btnCancel = document.createElement('button');
  btnCancel.className = 'modal-btn';
  btnCancel.textContent = 'İPTAL';
  btnCancel.onclick = closeModal;

  const btnCreate = document.createElement('button');
  btnCreate.className = 'modal-btn primary';
  btnCreate.textContent = 'OLUŞTUR';
  btnCreate.onclick = () => {
    const inputName = document.getElementById('newLayerNameInput');
    const inputColor = document.getElementById('newLayerColorInput');
    const name = (inputName ? inputName.value.trim() : '') || 'Yeni Tabaka';
    const color = inputColor ? inputColor.value : '#39c5cf';

    const newIdx = cad.addNewLayer(name, color);
    closeModal();
    renderLayersList();
    hudSelection.textContent = `"${name}" tabakası oluşturuldu (No: ${newIdx})`;
  };

  showModal("Yeni Tabaka Ekle", box, null, [btnCancel, btnCreate]);
  setTimeout(() => {
    const inp = document.getElementById('newLayerNameInput');
    if (inp) inp.focus();
  }, 100);
}

// Tabaka Silme Modalı ve Akıllı Onay Akışı (Boş tabaka tek tıkla, dolu tabaka güvenli seçeneklerle)
function openDeleteLayerModal(preselectedIdx = null) {
  const counts = cad.layerCounts();
  const allIndices = Array.from(new Set([...Array(cad.layers.length).keys(), ...counts.keys()])).sort((a, b) => a - b);
  if (allIndices.length === 0) {
    showToast("Projede silinecek tabaka bulunamadı.", "info");
    return;
  }

  // Panel satırından tıklandıysa: kilit kontrolü & boş tabakada hızlı silme
  if (preselectedIdx !== null && preselectedIdx !== undefined) {
    const idx = parseInt(preselectedIdx, 10);
    if (cad.isLayerLocked(idx)) {
      showToast(`"${cad.layerName(idx)}" tabakası kilitli — silmek için önce kilidi açın.`, "warning", 3500);
      return;
    }
    const cnt = counts.get(idx) || 0;
    if (cnt === 0) {
      const res = cad.deleteLayer(idx, { mode: 'delete_entities' });
      if (res.success) {
        renderLayersList();
        hudSelection.textContent = `"${res.deletedName}" boş tabakası silindi`;
        showToast(`"${res.deletedName}" tabakası silindi (Geri Al ile kurtarılabilir)`, "success");
      } else {
        showToast(res.error || "Tabaka silinemedi.", "error");
      }
      return;
    }
  }

  const wrap = document.createElement('div');
  wrap.className = 'tkgm-form-container';

  const initialIdx = (preselectedIdx !== null && preselectedIdx !== undefined)
    ? parseInt(preselectedIdx, 10)
    : allIndices[0];

  const layerOptionsHtml = allIndices.map(i => {
    const c = counts.get(i) || 0;
    const lockTxt = cad.isLayerLocked(i) ? ' [KİLİTLİ]' : '';
    return `<option value="${i}" ${i === initialIdx ? 'selected' : ''}>[${i}] ${escapeHtml(cad.layerName(i))} (${c} obje)${lockTxt}</option>`;
  }).join('');

  wrap.innerHTML = `
    <div class="tkgm-col">
      <label>Silinecek Tabaka</label>
      <select id="delLayerSrcSel" class="tkgm-select">${layerOptionsHtml}</select>
    </div>
    <div id="delLayerInfoBanner" style="padding:9px 11px; border-radius:6px; background:#fff7ed; border:1px solid #fed7aa; color:#9a3412; font-size:12px; line-height:1.45;"></div>
    <div id="delLayerModeWrap" style="display:flex; flex-direction:column; gap:8px; margin-top:2px;">
      <label style="display:flex; align-items:flex-start; gap:8px; cursor:pointer; font-size:12.5px; color:#1e293b; padding:7px 9px; border:1px solid #e2e8f0; border-radius:6px; background:#ffffff;">
        <input type="radio" name="delLayerMode" value="delete_entities" checked style="margin-top:2px;">
        <span><b>Tabakayı ve içindeki tüm objeleri sil</b><br><span style="font-size:11px; color:#64748b;">Tabakaya ait çizgi, alan, yazı ve noktalar çizimden kaldırılır.</span></span>
      </label>
      <label id="delLayerMoveOpt" style="display:flex; align-items:flex-start; gap:8px; cursor:pointer; font-size:12.5px; color:#1e293b; padding:7px 9px; border:1px solid #e2e8f0; border-radius:6px; background:#ffffff;">
        <input type="radio" name="delLayerMode" value="move_entities" style="margin-top:2px;">
        <span style="flex:1;"><b>Objeleri başka tabakaya taşıyıp bu tabakayı sil</b>
          <select id="delLayerTargetSel" class="tkgm-select" style="margin-top:6px;"></select>
        </span>
      </label>
    </div>
    <div style="font-size:11px; color:#64748b;">İpucu: Silme işlemi <b>İşlem & Ölçüm → Son Proje İşlemini Geri Al</b> ile tek tıkla geri alınabilir.</div>
  `;

  const srcSel = wrap.querySelector('#delLayerSrcSel');
  const infoBanner = wrap.querySelector('#delLayerInfoBanner');
  const modeWrap = wrap.querySelector('#delLayerModeWrap');
  const moveOpt = wrap.querySelector('#delLayerMoveOpt');
  const targetSel = wrap.querySelector('#delLayerTargetSel');
  const modeRadios = wrap.querySelectorAll('input[name="delLayerMode"]');

  const btnCancel = document.createElement('button');
  btnCancel.className = 'modal-btn';
  btnCancel.textContent = 'İPTAL';
  btnCancel.onclick = closeModal;

  const btnDel = document.createElement('button');
  btnDel.className = 'modal-btn primary';
  btnDel.style.background = '#dc2626';
  btnDel.style.borderColor = '#dc2626';
  btnDel.innerHTML = `${CAD_ICONS.trash}<span>TABAKAYI SİL</span>`;

  const syncUi = () => {
    const selIdx = parseInt(srcSel.value, 10);
    const cnt = counts.get(selIdx) || 0;
    const locked = cad.isLayerLocked(selIdx);
    const col = cad.color(selIdx);

    if (locked) {
      infoBanner.style.background = '#fef2f2';
      infoBanner.style.borderColor = '#fecaca';
      infoBanner.style.color = '#991b1b';
      infoBanner.innerHTML = `<span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${col};margin-right:6px;vertical-align:middle;"></span><b>${escapeHtml(cad.layerName(selIdx))}</b> tabakası kilitli. Silmek için önce Tabaka Yöneticisinden kilidini açın.`;
      modeWrap.style.display = 'none';
      btnDel.disabled = true;
      btnDel.style.opacity = '0.5';
      return;
    }

    btnDel.disabled = false;
    btnDel.style.opacity = '1';

    if (cnt === 0) {
      infoBanner.style.background = '#f0fdf4';
      infoBanner.style.borderColor = '#bbf7d0';
      infoBanner.style.color = '#166534';
      infoBanner.innerHTML = `<span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${col};margin-right:6px;vertical-align:middle;"></span><b>${escapeHtml(cad.layerName(selIdx))}</b> tabakası boş (0 obje). Güvenle silinebilir.`;
      modeWrap.style.display = 'none';
      return;
    }

    infoBanner.style.background = '#fff7ed';
    infoBanner.style.borderColor = '#fed7aa';
    infoBanner.style.color = '#9a3412';
    infoBanner.innerHTML = `<span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${col};margin-right:6px;vertical-align:middle;"></span><b>${escapeHtml(cad.layerName(selIdx))}</b> tabakasında <b>${cnt} adet obje</b> bulunuyor. Aşağıdan nasıl silineceğini seçin:`;
    modeWrap.style.display = 'flex';

    // Hedef tabakaları doldur
    const otherLayers = [];
    for (let i = 0; i < cad.layers.length; i++) {
      if (i !== selIdx) otherLayers.push(i);
    }
    if (otherLayers.length > 0) {
      moveOpt.style.display = 'flex';
      targetSel.innerHTML = otherLayers.map(i => `<option value="${i}">[${i}] ${escapeHtml(cad.layerName(i))} (${counts.get(i) || 0} obje)</option>`).join('');
    } else {
      moveOpt.style.display = 'none';
      modeRadios[0].checked = true;
    }
  };

  targetSel.addEventListener('focus', () => {
    const moveRadio = wrap.querySelector('input[name="delLayerMode"][value="move_entities"]');
    if (moveRadio) moveRadio.checked = true;
  });
  srcSel.onchange = syncUi;
  syncUi();

  btnDel.onclick = () => {
    const selIdx = parseInt(srcSel.value, 10);
    const chosenModeEl = wrap.querySelector('input[name="delLayerMode"]:checked');
    const mode = chosenModeEl ? chosenModeEl.value : 'delete_entities';
    const targetLayerIdx = mode === 'move_entities' ? parseInt(targetSel.value, 10) : null;

    const res = cad.deleteLayer(selIdx, { mode, targetLayerIdx });
    if (!res.success) {
      showToast(res.error || "Tabaka silinemedi.", "error");
      return;
    }
    closeModal();
    renderLayersList();
    if (res.mode === 'move_entities' && res.affectedEntities > 0) {
      hudSelection.textContent = `"${res.deletedName}" tabakası silindi (${res.affectedEntities} obje → "${res.targetName}" tabakasına taşındı)`;
      showToast(`"${res.deletedName}" silindi, ${res.affectedEntities} obje "${res.targetName}" tabakasına taşındı`, "success", 3600);
    } else {
      hudSelection.textContent = `"${res.deletedName}" tabakası silindi (${res.affectedEntities} obje kaldırıldı)`;
      showToast(`"${res.deletedName}" tabakası silindi (Geri Al ile kurtarılabilir)`, "success", 3400);
    }
  };

  showModal("Tabaka Sil", wrap, null, [btnCancel, btnDel]);
}

function renderLayersList() {
  layerListContainer.innerHTML = '';
  const counts = cad.layerCounts();
  const allLayerIndices = new Set([...Array(cad.layers.length).keys(), ...counts.keys()]);
  if (layerCountHeader) layerCountHeader.textContent = allLayerIndices.size;

  let totalGeoms = 0;
  let visibleLayers = 0;

  const layerItems = Array.from(allLayerIndices).map(code => {
    const count = counts.get(code) || 0;
    totalGeoms += count;
    if (cad.isLayerVisible(code)) visibleLayers++;
    return {
      code,
      name: cad.layerName(code),
      count,
      visible: cad.isLayerVisible(code),
      textVisible: cad.isLayerTextVisible(code),
      pointNamesVisible: cad.isLayerPointNamesVisible(code),
      balastroVisible: cad.isLayerBalastroVisible(code),
      locked: cad.isLayerLocked(code),
      color: cad.color(code)
    };
  });

  updateLayerStats(allLayerIndices.size, visibleLayers, totalGeoms);

  // Sıralama
  layerItems.sort((a, b) => {
    if (layerSortMode === 'COUNT') {
      return b.count - a.count || a.name.localeCompare(b.name);
    }
    return a.name.localeCompare(b.name);
  });

  const query = layerSearchInput.value.trim().toLowerCase();

  for (let i = 0; i < layerItems.length; i++) {
    const item = layerItems[i];
    if (filterOnlyNonEmpty && item.count === 0) continue;
    if (query && !item.name.toLowerCase().includes(query) && !String(item.code).includes(query)) continue;

    const row = document.createElement('div');
    row.className = 'layer-row' + (item.locked ? ' locked' : '') + (cad.isolateState && cad.isolateState.layer === item.code ? ' isolated' : '');

    // Görünürlük Checkbox
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.className = 'layer-toggle';
    chk.checked = item.visible;
    chk.title = item.visible ? "Görünür (Gizlemek için tıkla)" : "Gizli (Göstermek için tıkla)";
    chk.onchange = (e) => {
      cad.setLayerVisible(item.code, e.target.checked);
      row.classList.toggle('isolated', false);
      updateLayerStats(allLayerIndices.size, Array.from(allLayerIndices).filter(c => cad.isLayerVisible(c)).length, totalGeoms);
    };

    // Renk Seçici Kutusu (Color Picker - rgb(...) değerlerini hex'e çevirerek gerçek rengi gösterir)
    const toHexColor = (c) => {
      if (!c || typeof c !== 'string') return '#000000';
      if (c.startsWith('#')) {
        if (c.length === 4) return '#' + c[1] + c[1] + c[2] + c[2] + c[3] + c[3];
        return c.slice(0, 7);
      }
      const m = c.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
      if (m) {
        const hex = (n) => Math.max(0, Math.min(255, parseInt(n, 10))).toString(16).padStart(2, '0');
        return `#${hex(m[1])}${hex(m[2])}${hex(m[3])}`;
      }
      return '#000000';
    };

    const colorWrap = document.createElement('div');
    colorWrap.className = 'layer-color-wrap';
    colorWrap.style.backgroundColor = item.color;
    colorWrap.style.border = '1px solid rgba(148, 163, 184, 0.75)';
    colorWrap.title = `Rengi Değiştir (${item.color})`;

    const colorInput = document.createElement('input');
    colorInput.type = 'color';
    colorInput.className = 'layer-color-input';
    colorInput.value = toHexColor(item.color);
    colorInput.onchange = (e) => {
      const newHex = e.target.value;
      colorWrap.style.backgroundColor = newHex;
      cad.setLayerColor(item.code, newHex);
      hudSelection.textContent = `"${item.name}" tabakasının rengi güncellendi`;
    };
    colorWrap.appendChild(colorInput);

    // Tabaka Adı
    const nameSpan = document.createElement('span');
    nameSpan.className = 'layer-name';
    nameSpan.textContent = item.name;
    nameSpan.title = `Tabaka No: ${item.code} • Çift tıklayarak adı düzenleyin`;
    nameSpan.ondblclick = () => {
      const newName = prompt(`"${item.name}" tabakası için yeni ad:`, item.name);
      if (newName && newName.trim() && newName.trim() !== item.name) {
        cad.layers[item.code] = newName.trim();
        nameSpan.textContent = newName.trim();
        hudSelection.textContent = `Tabaka adı güncellendi: ${newName.trim()}`;
      }
    };

    // Geometri Sayısı Rozeti
    const countBadge = document.createElement('span');
    countBadge.className = 'layer-count-badge';
    countBadge.textContent = item.count.toLocaleString();
    countBadge.title = `${item.count} adet geometri`;

    // Eylemler Barı
    const actionsWrap = document.createElement('div');
    actionsWrap.className = 'layer-row-actions';

    // 1. Kilit Butonu (Lock/Unlock)
    const lockBtn = document.createElement('button');
    lockBtn.className = 'layer-icon-btn' + (item.locked ? ' active' : '');
    lockBtn.innerHTML = item.locked ? CAD_ICONS.lock : CAD_ICONS.unlock;
    lockBtn.title = item.locked ? "Tabaka Kilitli (Açmak için tıkla)" : "Tabakayı Kilitle (Seçimden korur)";
    lockBtn.onclick = (e) => {
      e.stopPropagation();
      const isLocked = cad.toggleLayerLock(item.code);
      lockBtn.innerHTML = isLocked ? CAD_ICONS.lock : CAD_ICONS.unlock;
      lockBtn.classList.toggle('active', isLocked);
      row.classList.toggle('locked', isLocked);
      hudSelection.textContent = `"${item.name}" tabakası ${isLocked ? 'kilitlendi' : 'kilidi açıldı'}`;
    };

    // 2. Solo / İzole Butonu (Sadece Bu Tabakayı Göster)
    const soloBtn = document.createElement('button');
    soloBtn.className = 'layer-icon-btn' + (cad.isolateState && cad.isolateState.layer === item.code ? ' active' : '');
    soloBtn.innerHTML = CAD_ICONS.eye;
    soloBtn.title = `"${item.name}" tabakasını izole et (Sadece bu tabakayı göster)`;
    soloBtn.onclick = (e) => {
      e.stopPropagation();
      const isSolo = cad.isolateLayer(item.code);
      renderLayersList();
      hudSelection.textContent = isSolo ? `"${item.name}" tabakası izole edildi (Diğerleri gizlendi)` : "Tabaka izolasyonu kaldırıldı";
    };

    // 3. Tabakaya Odaklan Butonu (Zoom)
    const zoomBtn = document.createElement('button');
    zoomBtn.className = 'layer-icon-btn';
    zoomBtn.innerHTML = CAD_ICONS.zoom;
    zoomBtn.title = `"${item.name}" tabakasına ekranda odaklan`;
    zoomBtn.onclick = (e) => {
      e.stopPropagation();
      const success = cad.zoomToLayer(item.code);
      if (success) {
        hudSelection.textContent = `"${item.name}" tabakasına odaklanıldı`;
        chk.checked = true;
      } else {
        showModal("Bilgi", `"${item.name}" tabakasında çizilmiş geometri bulunamadı.`);
      }
    };

    // 4. Tabakadaki Tüm Objeleri Seç Butonu
    const selectBtn = document.createElement('button');
    selectBtn.className = 'layer-icon-btn';
    selectBtn.innerHTML = CAD_ICONS.select;
    selectBtn.title = `"${item.name}" tabakasındaki tüm nesneleri seç`;
    selectBtn.onclick = (e) => {
      e.stopPropagation();
      const c = cad.selectLayerEntities(item.code);
      if (c > 0) {
        hudSelection.textContent = `"${item.name}" tabakasındaki ${c} geometri seçildi`;
      } else {
        showModal("Bilgi", `"${item.name}" tabakasında seçilecek nesne yok.`);
      }
    };

    // 0A. Nokta Adları / Numaraları Aç-Kapa Butonu (Her Tabaka İçin Ayrı Ayrı)
    const ptNameBtn = document.createElement('button');
    ptNameBtn.className = 'layer-icon-btn' + (item.pointNamesVisible ? ' active' : ' dimmed');
    ptNameBtn.innerHTML = CAD_ICONS.tag;
    ptNameBtn.title = item.pointNamesVisible 
      ? `"${item.name}" tabakasının nokta adlarını gizle` 
      : `"${item.name}" tabakasının nokta adlarını göster`;
    ptNameBtn.onclick = (e) => {
      e.stopPropagation();
      const isPtOn = cad.toggleLayerPointNames(item.code);
      if (isPtOn && !cad.showPointNames) setPointNamesVisible(true, true);
      ptNameBtn.classList.toggle('active', isPtOn);
      ptNameBtn.classList.toggle('dimmed', !isPtOn);
      ptNameBtn.title = isPtOn 
        ? `"${item.name}" tabakasının nokta adlarını gizle` 
        : `"${item.name}" tabakasının nokta adlarını göster`;
      hudSelection.textContent = `"${item.name}" tabakasının nokta adları ${isPtOn ? 'açıldı' : 'kapatıldı'}`;
    };

    // 0B. Balastro (Nokta / Tarama İşareti) Aç-Kapa Butonu (Her Tabaka İçin Ayrı Ayrı)
    const balastroBtn = document.createElement('button');
    balastroBtn.className = 'layer-icon-btn' + (item.balastroVisible ? ' active' : ' dimmed');
    balastroBtn.innerHTML = CAD_ICONS.balastro;
    balastroBtn.title = item.balastroVisible
      ? `"${item.name}" tabakasının balastro / nokta işaretlerini gizle`
      : `"${item.name}" tabakasının balastro / nokta işaretlerini göster`;
    balastroBtn.onclick = (e) => {
      e.stopPropagation();
      if (!cad.showBalastro) {
        cad.showBalastro = true;
        cad.hiddenBalastroLayers.delete(item.code);
        setBalastroVisible(true, true);
        renderLayersList();
        hudSelection.textContent = `"${item.name}" tabakasının balastrosu açıldı`;
        return;
      }
      const isBalOn = cad.toggleLayerBalastro(item.code);
      balastroBtn.classList.toggle('active', isBalOn);
      balastroBtn.classList.toggle('dimmed', !isBalOn);
      balastroBtn.title = isBalOn
        ? `"${item.name}" tabakasının balastro / nokta işaretlerini gizle`
        : `"${item.name}" tabakasının balastro / nokta işaretlerini göster`;
      hudSelection.textContent = `"${item.name}" tabakasının balastrosu ${isBalOn ? 'açıldı' : 'kapatıldı'}`;
    };

    // 0C. Yazı / Alan / Parsel No Aç-Kapa Butonu (Text Toggle)
    const textBtn = document.createElement('button');
    textBtn.className = 'layer-icon-btn' + (item.textVisible ? ' active' : '');
    textBtn.innerHTML = item.textVisible ? CAD_ICONS.textOn : CAD_ICONS.textOff;
    textBtn.title = item.textVisible 
      ? `"${item.name}" tabakasının yazılarını gizle` 
      : `"${item.name}" tabakasının yazılarını göster`;
    textBtn.onclick = (e) => {
      e.stopPropagation();
      const isTextOn = cad.toggleLayerText(item.code);
      if (isTextOn && !cad.showAreas) setTextsVisible(true, true);
      textBtn.innerHTML = isTextOn ? CAD_ICONS.textOn : CAD_ICONS.textOff;
      textBtn.classList.toggle('active', isTextOn);
      textBtn.title = isTextOn 
        ? `"${item.name}" tabakasının yazılarını gizle` 
        : `"${item.name}" tabakasının yazılarını göster`;
      hudSelection.textContent = `"${item.name}" tabakasının yazıları ${isTextOn ? 'açıldı' : 'kapatıldı'}`;
    };

    // 5. Tabakayı Sil Butonu
    const deleteBtn = document.createElement('button');
    deleteBtn.className = 'layer-icon-btn danger';
    deleteBtn.innerHTML = CAD_ICONS.trash;
    deleteBtn.title = `"${item.name}" tabakasını sil`;
    deleteBtn.onclick = (e) => {
      e.stopPropagation();
      openDeleteLayerModal(item.code);
    };

    actionsWrap.appendChild(balastroBtn);
    actionsWrap.appendChild(ptNameBtn);
    actionsWrap.appendChild(textBtn);
    actionsWrap.appendChild(lockBtn);
    actionsWrap.appendChild(soloBtn);
    actionsWrap.appendChild(zoomBtn);
    actionsWrap.appendChild(selectBtn);
    actionsWrap.appendChild(deleteBtn);

    // Tabaka Kalem Kalınlığı (mm)
    const widthSel = document.createElement('select');
    widthSel.className = 'layer-width-select';
    widthSel.title = `"${item.name}" tabakasının çizgi kalınlığı (mm)`;
    const curMm = cad.getLayerLineWidth(item.code);
    const widthOpts = [
      { v: 0, lbl: 'Oto' },
      { v: 0.15, lbl: '0.15' },
      { v: 0.25, lbl: '0.25' },
      { v: 0.35, lbl: '0.35' },
      { v: 0.50, lbl: '0.50' },
      { v: 0.70, lbl: '0.70' },
      { v: 1.00, lbl: '1.00' },
      { v: 1.50, lbl: '1.50' }
    ];
    let matchedMm = 0;
    if (curMm > 0.01) {
      let minD = Infinity;
      for (const wo of widthOpts) {
        if (wo.v <= 0) continue;
        const d = Math.abs(wo.v - curMm);
        if (d < minD) { minD = d; matchedMm = wo.v; }
      }
    }
    widthOpts.forEach(wo => {
      const opt = document.createElement('option');
      opt.value = String(wo.v);
      opt.textContent = wo.lbl;
      if (wo.v === matchedMm) opt.selected = true;
      widthSel.appendChild(opt);
    });
    widthSel.onclick = (e) => e.stopPropagation();
    widthSel.onchange = (e) => {
      e.stopPropagation();
      const mm = parseFloat(widthSel.value);
      cad.setLayerLineWidth(item.code, mm);
      hudSelection.textContent = mm > 0
        ? `✏️ "${item.name}" tabakası çizgi kalınlığı: ${mm.toFixed(2)} mm`
        : `✏️ "${item.name}" tabakası çizgi kalınlığı: Otomatik`;
    };

    const rowTop = document.createElement('div');
    rowTop.className = 'layer-row-top';
    rowTop.appendChild(chk);
    rowTop.appendChild(colorWrap);
    rowTop.appendChild(nameSpan);
    rowTop.appendChild(countBadge);

    const rowBottom = document.createElement('div');
    rowBottom.className = 'layer-row-bottom';
    const widthWrap = document.createElement('div');
    widthWrap.className = 'layer-width-wrap';
    const widthLbl = document.createElement('span');
    widthLbl.className = 'layer-width-lbl';
    widthLbl.textContent = 'Kalınlık:';
    widthWrap.appendChild(widthLbl);
    widthWrap.appendChild(widthSel);

    rowBottom.appendChild(widthWrap);
    rowBottom.appendChild(actionsWrap);

    row.appendChild(rowTop);
    row.appendChild(rowBottom);

    row.onclick = (e) => {
      if (!e.target.closest('.layer-toggle') && !e.target.closest('.layer-color-wrap') && !e.target.closest('.layer-width-wrap') && !e.target.closest('.layer-row-actions')) {
        chk.checked = !chk.checked;
        cad.setLayerVisible(item.code, chk.checked);
        updateLayerStats(allLayerIndices.size, Array.from(allLayerIndices).filter(c => cad.isLayerVisible(c)).length, totalGeoms);
      }
    };

    layerListContainer.appendChild(row);
  }
}

layerSearchInput.oninput = renderLayersList;

// Panel İçi Hızlı Düğmeler
const btnPanelAddLayer = document.getElementById('btnPanelAddLayer');
if (btnPanelAddLayer) {
  btnPanelAddLayer.onclick = openAddLayerModal;
}

document.getElementById('btnAllLayersOn').onclick = () => {
  cad.setAllLayersVisible(true);
  renderLayersList();
  hudSelection.textContent = "Tüm tabakalar görünür yapıldı";
};

document.getElementById('btnAllLayersOff').onclick = () => {
  cad.setAllLayersVisible(false);
  renderLayersList();
  hudSelection.textContent = "Tüm tabakalar gizlendi";
};

const btnInvertLayers = document.getElementById('btnInvertLayers');
if (btnInvertLayers) {
  btnInvertLayers.onclick = () => {
    cad.invertLayersVisibility();
    renderLayersList();
    hudSelection.textContent = "Tabaka görünürlükleri tersine çevrildi";
  };
}

const btnSortLayers = document.getElementById('btnSortLayers');
if (btnSortLayers) {
  btnSortLayers.onclick = () => {
    layerSortMode = (layerSortMode === 'NAME') ? 'COUNT' : 'NAME';
    btnSortLayers.textContent = (layerSortMode === 'COUNT') ? 'SIRALA (SAYI)' : 'SIRALA (A-Z)';
    renderLayersList();
  };
}

// Üst Menü "Tabaka ▾" Eylemleri
const mBtnOpenLayerPanel = document.getElementById('mBtnOpenLayerPanel');
if (mBtnOpenLayerPanel) {
  mBtnOpenLayerPanel.onclick = () => {
    layerPanel.classList.remove('hidden');
    renderLayersList();
  };
}

const mBtnAddNewLayer = document.getElementById('mBtnAddNewLayer');
if (mBtnAddNewLayer) {
  mBtnAddNewLayer.onclick = openAddLayerModal;
}

const mBtnDeleteLayer = document.getElementById('mBtnDeleteLayer');
if (mBtnDeleteLayer) {
  mBtnDeleteLayer.onclick = () => openDeleteLayerModal(null);
}

const mBtnAllLayersOn = document.getElementById('mBtnAllLayersOn');
if (mBtnAllLayersOn) {
  mBtnAllLayersOn.onclick = () => {
    cad.setAllLayersVisible(true);
    renderLayersList();
    hudSelection.textContent = "Tüm tabakalar açıldı";
  };
}

const mBtnAllLayersOff = document.getElementById('mBtnAllLayersOff');
if (mBtnAllLayersOff) {
  mBtnAllLayersOff.onclick = () => {
    cad.setAllLayersVisible(false);
    renderLayersList();
    hudSelection.textContent = "Tüm tabakalar kapatıldı";
  };
}

const mBtnInvertLayers = document.getElementById('mBtnInvertLayers');
if (mBtnInvertLayers) {
  mBtnInvertLayers.onclick = () => {
    cad.invertLayersVisibility();
    renderLayersList();
    hudSelection.textContent = "Tabaka görünürlükleri tersine çevrildi";
  };
}

const mBtnAllLayerTextsOn = document.getElementById('mBtnAllLayerTextsOn');
if (mBtnAllLayerTextsOn) {
  mBtnAllLayerTextsOn.onclick = () => {
    cad.setAllLayerTextsVisible(true);
    setTextsVisible(true, true);
    renderLayersList();
    hudSelection.textContent = "Tüm tabakaların yazıları açıldı";
  };
}

const mBtnAllLayerTextsOff = document.getElementById('mBtnAllLayerTextsOff');
if (mBtnAllLayerTextsOff) {
  mBtnAllLayerTextsOff.onclick = () => {
    cad.setAllLayerTextsVisible(false);
    setTextsVisible(false, true);
    renderLayersList();
    hudSelection.textContent = "Tüm tabakaların yazıları kapatıldı";
  };
}

// Merkezi Çizim Yazıları (Texts) Durum Yöneticisi
function setTextsVisible(on, silent = false) {
  cad.showAreas = !!on;
  if (on && cad.hiddenTextLayers.size > 0 && cad.hiddenTextLayers.size >= cad.layers.length) {
    cad.setAllLayerTextsVisible(true);
  }
  cad.requestRender();

  const bBtnTexts = document.getElementById('bBtnTexts');
  if (textToggleLabel) {
    textToggleLabel.textContent = `Çizim Yazıları: ${on ? 'Açık' : 'Kapalı'}`;
  }
  if (btnToggleAreas) {
    btnToggleAreas.classList.toggle('active', on);
  }
  if (bBtnTexts) {
    bBtnTexts.classList.toggle('active', on);
  }
  if (!silent) {
    hudSelection.textContent = `Çizim yazıları: ${on ? 'Açık' : 'Kapalı'}`;
  }
}

// Merkezi Nokta Adı (Point Names) Durum Yöneticisi
function setPointNamesVisible(on, silent = false) {
  cad.showPointNames = !!on;
  if (on && cad.hiddenPointNameLayers.size > 0 && cad.hiddenPointNameLayers.size >= cad.layers.length) {
    cad.setAllLayerPointNamesVisible(true);
  }
  cad.requestRender();

  const mBtnTogglePointNames = document.getElementById('mBtnTogglePointNames');
  const mPointNamesLabel = document.getElementById('mPointNamesLabel');
  const btnPanelTogglePointNames = document.getElementById('btnPanelTogglePointNames');
  const bBtnPointNames = document.getElementById('bBtnPointNames');

  if (pointNamesLabel) {
    pointNamesLabel.textContent = `Nokta Adları: ${on ? 'Açık' : 'Kapalı'}`;
  }
  if (btnTogglePointNames) {
    btnTogglePointNames.classList.toggle('active', on);
  }
  if (mPointNamesLabel) {
    mPointNamesLabel.textContent = `Nokta Adları: ${on ? 'Açık' : 'Kapalı'}`;
  }
  if (mBtnTogglePointNames) {
    mBtnTogglePointNames.classList.toggle('active-mode', on);
  }
  if (btnPanelTogglePointNames) {
    btnPanelTogglePointNames.classList.toggle('active', on);
    btnPanelTogglePointNames.style.color = on ? '#ea580c' : '';
  }
  if (bBtnPointNames) {
    bBtnPointNames.classList.toggle('active', on);
  }

  if (!silent) {
    hudSelection.textContent = `Nokta adları ve numaraları: ${on ? 'Açık' : 'Kapalı'}`;
  }
}

// Merkezi Balastro (Nokta / Tarama İşaretleri) Durum Yöneticisi
function setBalastroVisible(on, silent = false) {
  cad.showBalastro = !!on;
  if (on) {
    cad.hiddenBalastroLayers.clear();
  }
  cad.requestRender();

  const mBtnToggleBalastro = document.getElementById('mBtnToggleBalastro');
  const mBalastroLabel = document.getElementById('mBalastroLabel');
  const btnSnapToggleBalastro = document.getElementById('btnSnapToggleBalastro');
  const snapBalastroLabel = document.getElementById('snapBalastroLabel');
  const btnPanelToggleBalastro = document.getElementById('btnPanelToggleBalastro');
  const bBtnBalastro = document.getElementById('bBtnBalastro');

  if (mBalastroLabel) {
    mBalastroLabel.textContent = `Balastro: ${on ? 'Açık' : 'Kapalı'}`;
  }
  if (mBtnToggleBalastro) {
    mBtnToggleBalastro.classList.toggle('active-mode', on);
  }
  if (snapBalastroLabel) {
    snapBalastroLabel.textContent = `Balastro: ${on ? 'Açık' : 'Kapalı'}`;
  }
  if (btnSnapToggleBalastro) {
    btnSnapToggleBalastro.classList.toggle('active-mode', on);
  }
  if (btnPanelToggleBalastro) {
    btnPanelToggleBalastro.classList.toggle('active', on);
    btnPanelToggleBalastro.style.color = on ? '#ea580c' : '';
  }
  if (bBtnBalastro) {
    bBtnBalastro.classList.toggle('active', on);
  }

  if (!silent) {
    hudSelection.textContent = `Balastro (nokta / tarama işaretleri): ${on ? 'Açık' : 'Kapalı'}`;
  }
}

// Tabaka & Nokta/Snap Menüsü: Balastro Aç/Kapat Butonları
const mBtnToggleBalastro = document.getElementById('mBtnToggleBalastro');
if (mBtnToggleBalastro) {
  mBtnToggleBalastro.onclick = () => {
    setBalastroVisible(!cad.showBalastro);
    renderLayersList();
  };
}

const mBtnAllBalastroOn = document.getElementById('mBtnAllBalastroOn');
if (mBtnAllBalastroOn) {
  mBtnAllBalastroOn.onclick = () => {
    cad.setAllLayerBalastroVisible(true);
    setBalastroVisible(true, true);
    renderLayersList();
    hudSelection.textContent = "Tüm balastrolar açıldı";
  };
}

const mBtnAllBalastroOff = document.getElementById('mBtnAllBalastroOff');
if (mBtnAllBalastroOff) {
  mBtnAllBalastroOff.onclick = () => {
    cad.setAllLayerBalastroVisible(false);
    setBalastroVisible(false, true);
    renderLayersList();
    hudSelection.textContent = "Tüm balastrolar kapatıldı";
  };
}

const btnSnapToggleBalastro = document.getElementById('btnSnapToggleBalastro');
if (btnSnapToggleBalastro) {
  btnSnapToggleBalastro.onclick = () => {
    setBalastroVisible(!cad.showBalastro);
    renderLayersList();
  };
}

const btnSnapAllBalastroOn = document.getElementById('btnSnapAllBalastroOn');
if (btnSnapAllBalastroOn) {
  btnSnapAllBalastroOn.onclick = () => {
    cad.setAllLayerBalastroVisible(true);
    setBalastroVisible(true, true);
    renderLayersList();
    hudSelection.textContent = "Tüm balastrolar açıldı";
  };
}

const btnSnapAllBalastroOff = document.getElementById('btnSnapAllBalastroOff');
if (btnSnapAllBalastroOff) {
  btnSnapAllBalastroOff.onclick = () => {
    cad.setAllLayerBalastroVisible(false);
    setBalastroVisible(false, true);
    renderLayersList();
    hudSelection.textContent = "Tüm balastrolar kapatıldı";
  };
}

const btnPanelToggleBalastro = document.getElementById('btnPanelToggleBalastro');
if (btnPanelToggleBalastro) {
  btnPanelToggleBalastro.onclick = () => {
    const nextState = !cad.showBalastro;
    cad.setAllLayerBalastroVisible(nextState);
    setBalastroVisible(nextState);
    renderLayersList();
  };
}

// Alt Şerit Hızlı Yazı, Nokta Adı ve Balastro Butonları
const bBtnTexts = document.getElementById('bBtnTexts');
if (bBtnTexts) {
  bBtnTexts.onclick = () => {
    setTextsVisible(!cad.showAreas);
    renderLayersList();
  };
}

const bBtnPointNames = document.getElementById('bBtnPointNames');
if (bBtnPointNames) {
  bBtnPointNames.onclick = () => {
    setPointNamesVisible(!cad.showPointNames);
    renderLayersList();
  };
}

const bBtnBalastro = document.getElementById('bBtnBalastro');
if (bBtnBalastro) {
  bBtnBalastro.onclick = () => {
    const nextState = !cad.showBalastro;
    cad.setAllLayerBalastroVisible(nextState);
    setBalastroVisible(nextState);
    renderLayersList();
  };
}

// Tabaka Menüsü: Nokta Adları Aç/Kapat Butonları
const mBtnTogglePointNames = document.getElementById('mBtnTogglePointNames');
if (mBtnTogglePointNames) {
  mBtnTogglePointNames.onclick = () => {
    setPointNamesVisible(!cad.showPointNames);
  };
}

const mBtnAllPointNamesOn = document.getElementById('mBtnAllPointNamesOn');
if (mBtnAllPointNamesOn) {
  mBtnAllPointNamesOn.onclick = () => {
    cad.setAllLayerPointNamesVisible(true);
    setPointNamesVisible(true);
    renderLayersList();
    hudSelection.textContent = "Tüm tabakaların nokta adları açıldı";
  };
}

const mBtnAllPointNamesOff = document.getElementById('mBtnAllPointNamesOff');
if (mBtnAllPointNamesOff) {
  mBtnAllPointNamesOff.onclick = () => {
    cad.setAllLayerPointNamesVisible(false);
    setPointNamesVisible(false, true);
    renderLayersList();
    hudSelection.textContent = "Tüm tabakaların nokta adları kapatıldı";
  };
}

// Tabaka Paneli: Nokta Adları Hızlı Butonu
const btnPanelTogglePointNames = document.getElementById('btnPanelTogglePointNames');
if (btnPanelTogglePointNames) {
  btnPanelTogglePointNames.onclick = () => {
    const nextState = !cad.showPointNames;
    if (nextState) {
      cad.setAllLayerPointNamesVisible(true);
    }
    setPointNamesVisible(nextState);
    renderLayersList();
  };
}

const mBtnFilterNonEmpty = document.getElementById('mBtnFilterNonEmpty');
if (mBtnFilterNonEmpty) {
  mBtnFilterNonEmpty.onclick = () => {
    filterOnlyNonEmpty = !filterOnlyNonEmpty;
    mBtnFilterNonEmpty.classList.toggle('active-mode', filterOnlyNonEmpty);
    renderLayersList();
    hudSelection.textContent = filterOnlyNonEmpty ? "Sadece dolu tabakalar gösteriliyor" : "Tüm tabakalar listeleniyor";
  };
}

// View Actions
document.getElementById('btnFit').onclick = () => cad.fitToScreen(true);
document.getElementById('qFit').onclick = () => cad.fitToScreen(true);
document.getElementById('btnZoomWindow').onclick = () => cad.startZoomWindow();
document.getElementById('qZoomIn').onclick = () => cad.zoomIn();
document.getElementById('qZoomOut').onclick = () => cad.zoomOut();

// Zoom Önceki / Sonraki
const btnZoomPrev = document.getElementById('btnZoomPrev');
if (btnZoomPrev) {
  btnZoomPrev.onclick = () => {
    if (!cad.zoomPrevious()) {
      hudSelection.textContent = "Önceki görünüm yok";
    }
  };
}

const btnZoomNext = document.getElementById('btnZoomNext');
if (btnZoomNext) {
  btnZoomNext.onclick = () => {
    if (!cad.zoomNext()) {
      hudSelection.textContent = "Sonraki görünüm yok";
    }
  };
}

// Kuşbakışı Minimap Aç/Kapat
const btnToggleMinimap = document.getElementById('btnToggleMinimap');
const minimapContainer = document.getElementById('minimapContainer');
const minimapStatusLabel = document.getElementById('minimapStatusLabel');
const btnMinimapClose = document.getElementById('btnMinimapClose');

function toggleMinimapState(open) {
  cad.showMinimap = open;
  const bBtnMinimap = document.getElementById('bBtnMinimap');
  if (open) {
    minimapContainer.classList.remove('hidden');
    minimapContainer.style.display = 'block';
    if (btnToggleMinimap) btnToggleMinimap.classList.add('active');
    if (bBtnMinimap) bBtnMinimap.classList.add('active');
    if (minimapStatusLabel) minimapStatusLabel.textContent = "Kuşbakışı: Açık";
    cad.requestRender();
  } else {
    minimapContainer.classList.add('hidden');
    minimapContainer.style.display = 'none';
    if (btnToggleMinimap) btnToggleMinimap.classList.remove('active');
    if (bBtnMinimap) bBtnMinimap.classList.remove('active');
    if (minimapStatusLabel) minimapStatusLabel.textContent = "Kuşbakışı: Kapalı";
  }
}

if (btnToggleMinimap) {
  btnToggleMinimap.onclick = () => {
    toggleMinimapState(!cad.showMinimap);
  };
}

if (btnMinimapClose) {
  btnMinimapClose.onclick = () => {
    toggleMinimapState(false);
  };
}

// Koordinata Git (Radar Beacon Reticle ile Uçuş)
const btnGotoCoord = document.getElementById('btnGotoCoord');
if (btnGotoCoord) {
  btnGotoCoord.onclick = () => {
    const box = document.createElement('div');
    box.style.display = 'flex';
    box.style.flexDirection = 'column';
    box.style.gap = '12px';

    const desc = document.createElement('div');
    desc.style.color = '#8b949e';
    desc.style.fontSize = '12px';
    desc.textContent = 'Gitmek istediğiniz harita koordinatlarını girin. Kamera yumuşak bir şekilde o noktaya uçacak ve radar reticle hedef işareti belirecektir.';
    box.appendChild(desc);

    const yInp = document.createElement('input');
    yInp.type = 'number';
    yInp.step = 'any';
    yInp.placeholder = 'Y (Sağa Değer / Easting ~500.000)';
    yInp.style.cssText = 'padding: 8px 12px; background: #0d1117; border: 1px solid #30363d; color: #fff; border-radius: 4px; font-family: monospace; font-size: 13px;';

    const xInp = document.createElement('input');
    xInp.type = 'number';
    xInp.step = 'any';
    xInp.placeholder = 'X (Yukarı Değer / Northing ~4.200.000)';
    xInp.style.cssText = yInp.style.cssText;

    // Eğer projede kayıtlı nokta veya daha önce seçilmiş nokta varsa varsayılan olarak yaz
    if (cad.lastWorldX && cad.lastWorldY) {
      yInp.value = cad.lastWorldX.toFixed(3);
      xInp.value = cad.lastWorldY.toFixed(3);
    }

    box.appendChild(yInp);
    box.appendChild(xInp);

    const btnCancel = document.createElement('button');
    btnCancel.className = 'modal-btn';
    btnCancel.textContent = 'İPTAL';
    btnCancel.onclick = closeModal;

    const btnGo = document.createElement('button');
    btnGo.className = 'modal-btn primary';
    btnGo.textContent = 'RADAR İLE GİT';
    btnGo.onclick = () => {
      const easting = parseFloat(yInp.value);
      const northing = parseFloat(xInp.value);
      if (isNaN(easting) || isNaN(northing)) {
        showToast("Lütfen geçerli Y ve X sayısal değerleri girin.", "warning");
        return;
      }
      cad.zoomToCoordinate(easting, northing, null, `Y:${easting.toFixed(0)} X:${northing.toFixed(0)}`);
      closeModal();
      hudSelection.textContent = `Hedefe uçuldu: Y (Sağa): ${easting.toFixed(3)}  X (Yukarı): ${northing.toFixed(3)}`;
    };

    showModal("Koordinata Git (Radar Beacon)", box, null, [btnCancel, btnGo]);
  };
}

document.getElementById('btnZoomSelected').onclick = () => {
  if (!cad.zoomToSelected()) {
    showModal("Bilgi", "Lütfen önce bir obje veya parsel seçin.");
  }
};

document.getElementById('btnCycleFill').onclick = () => {
  const mode = cad.cycleFillMode();
  const name = cad.fillModeName();
  fillModeLabel.textContent = name;
  hudSelection.textContent = `Tarama / Dolgu modu: ${name}`;
};

// Toggle Drawing Texts (Yazılar Açık/Kapalı)
if (btnToggleAreas) {
  btnToggleAreas.onclick = () => {
    setTextsVisible(!cad.showAreas);
  };
}

// Toggle Point Names / Numbers (Nokta Adları Açık/Kapalı)
if (btnTogglePointNames) {
  btnTogglePointNames.onclick = () => {
    setPointNamesVisible(!cad.showPointNames);
  };
}

// Yazı ve Nokta Adı Ölçeklendirici Butonu (0.8x -> 1.0x -> 1.3x -> 1.7x)
const btnCycleTextScale = document.getElementById('btnCycleTextScale');
const textScaleLabel = document.getElementById('textScaleLabel');
if (btnCycleTextScale) {
  btnCycleTextScale.onclick = () => {
    const newScale = cad.cycleTextScale();
    let scaleName = "1.0x (Normal)";
    if (newScale < 0.9) scaleName = "0.8x (Küçük)";
    else if (newScale > 1.5) scaleName = "1.7x (Büyük)";
    else if (newScale > 1.1) scaleName = "1.3x (Orta)";
    if (textScaleLabel) textScaleLabel.textContent = scaleName;
    hudSelection.textContent = `Yazı ve nokta adı boyutu: ${scaleName}`;
  };
}

// Genel Çizgi Kalınlığı Çarpanı (Görünüm Menüsü + Alt Bar Hızlı Buton)
const btnCycleLineWidth = document.getElementById('btnCycleLineWidth');
const lineWidthScaleLabel = document.getElementById('lineWidthScaleLabel');
const bBtnLineWidth = document.getElementById('bBtnLineWidth');

function updateLineWidthUI(scale) {
  let desc = `${scale.toFixed(1)}x`;
  if (scale <= 0.55) desc = '0.5x (İnce)';
  else if (scale <= 0.85) desc = '0.75x (Orta-İnce)';
  else if (scale <= 1.15) desc = '1.0x (Normal)';
  else if (scale <= 1.65) desc = '1.5x (Kalın)';
  else if (scale <= 2.3) desc = '2.0x (Çok Kalın)';
  else desc = '3.0x (Ekstra Kalın)';

  if (lineWidthScaleLabel) lineWidthScaleLabel.textContent = desc;
  if (bBtnLineWidth) {
    const shortVal = (scale === 0.75) ? '0.75x' : `${scale.toFixed(1)}x`;
    bBtnLineWidth.textContent = `KALINLIK ${shortVal}`;
    bBtnLineWidth.classList.toggle('active', Math.abs(scale - 1.0) > 0.05);
  }
}

function handleCycleLineWidth() {
  const newScale = cad.cycleLineWidthScale();
  updateLineWidthUI(newScale);
  hudSelection.textContent = `✏️ Genel çizgi kalınlığı: ${lineWidthScaleLabel ? lineWidthScaleLabel.textContent : newScale + 'x'}`;
}

if (btnCycleLineWidth) btnCycleLineWidth.onclick = handleCycleLineWidth;
if (bBtnLineWidth) bBtnLineWidth.onclick = handleCycleLineWidth;

document.getElementById('btnTogglePoints').onclick = () => {
  cad.showPoints = !cad.showPoints;
  cad.requestRender();
  pointStatusLabel.textContent = cad.showPoints ? "Görünür" : "Gizli";
  hudSelection.textContent = `Köşe nokta gösterimi: ${cad.showPoints ? 'Açık' : 'Kapalı'}`;
};

document.getElementById('btnToggleEdgeLengths').onclick = () => {
  cad.showEdgeLengths = !cad.showEdgeLengths;
  cad.requestRender();
  edgeLenStatusLabel.textContent = cad.showEdgeLengths ? "Görünür" : "Gizli";
  hudSelection.textContent = `Seçili kenar boyları: ${cad.showEdgeLengths ? 'Açık' : 'Kapalı'}`;
};

// Mode Actions
document.getElementById('btnQuerySelect').onclick = () => {
  cad.setQueryMode(cad.QueryMode.SELECT);
  setActiveModeBtn(document.getElementById('btnQuerySelect'));
  hudSelection.textContent = "SEÇİM MODU • Obje veya parsele tıklayarak seçin";
};

document.getElementById('btnQueryArea').onclick = () => {
  cad.setQueryMode(cad.QueryMode.AREA);
  setActiveModeBtn(document.getElementById('btnQueryArea'));
  hudSelection.textContent = "KAPALI ALAN SORGULA • Çizimdeki kapalı bir parsele tıklayın";
};

const btnMeasureFreeArea = document.getElementById('btnMeasureFreeArea');
if (btnMeasureFreeArea) {
  btnMeasureFreeArea.onclick = () => {
    cad.setQueryMode(cad.QueryMode.FREE_AREA);
    setActiveModeBtn(btnMeasureFreeArea);
    hudSelection.textContent = "SERBEST ÇOKGEN ALANI • Harita üzerinde köşelere tıklayın, çift tıkla tamamlayın";
  };
}

document.getElementById('btnMeasureDist').onclick = () => {
  cad.setQueryMode(cad.QueryMode.DISTANCE);
  setActiveModeBtn(document.getElementById('btnMeasureDist'));
  hudSelection.textContent = "2 NOKTA MESAFE • Başlangıç ve bitiş noktalarını seçin";
};

document.getElementById('btnMeasurePoly').onclick = () => {
  cad.setQueryMode(cad.QueryMode.POLYLINE);
  setActiveModeBtn(document.getElementById('btnMeasurePoly'));
  hudSelection.textContent = "KIRIK HAT TOPLAM MESAFE • Noktaları sırayla seçin, çift tıkla tamamlayın";
};

const btnMeasureAngle = document.getElementById('btnMeasureAngle');
if (btnMeasureAngle) {
  btnMeasureAngle.onclick = () => {
    cad.setQueryMode(cad.QueryMode.ANGLE);
    setActiveModeBtn(btnMeasureAngle);
    hudSelection.textContent = "AÇI ÖLÇÜMÜ • 1. Başlangıç, 2. Tepe (Köşe), 3. Bitiş noktasını seçin";
  };
}

const btnMeasurePerpendicular = document.getElementById('btnMeasurePerpendicular');
if (btnMeasurePerpendicular) {
  btnMeasurePerpendicular.onclick = () => {
    cad.setQueryMode(cad.QueryMode.PERPENDICULAR);
    setActiveModeBtn(btnMeasurePerpendicular);
    hudSelection.textContent = "DİK AYAK - DİK BOY • Önce hattın 2 ucunu, sonra dik düşülecek noktayı seçin";
  };
}

// ========================================================
// TKGM MEGSİS Sol Açılır/Kapanır Panel & Canlı Sorgu Motoru
// ========================================================
const parcelPanel = document.getElementById('parcelPanel');
const btnToggleParcelDock = document.getElementById('btnToggleParcelDock');
const btnCloseParcelPanel = document.getElementById('btnCloseParcelPanel');
const btnToggleLayerDock = document.getElementById('btnToggleLayerDock');

const tabParcelLive = document.getElementById('tabParcelLive');
const tabParcelSaved = document.getElementById('tabParcelSaved');
const viewParcelLive = document.getElementById('viewParcelLive');
const viewParcelSaved = document.getElementById('viewParcelSaved');
const parcelSavedBadge = document.getElementById('parcelSavedBadge');

const selPanelIl = document.getElementById('selPanelIl');
const selPanelIlce = document.getElementById('selPanelIlce');
const selPanelMahalle = document.getElementById('selPanelMahalle');
const inputPanelAda = document.getElementById('inputPanelAda');
const inputPanelParsel = document.getElementById('inputPanelParsel');
const btnPanelQueryExec = document.getElementById('btnPanelQueryExec');
const btnPanelQueryClear = document.getElementById('btnPanelQueryClear');
const panelQueryStatus = document.getElementById('panelQueryStatus');

// Kalıcı Sonuç Kartı Elemanları
const panelResultBox = document.getElementById('panelResultBox');
const resParcelBadge = document.getElementById('resParcelBadge');
const resLocationText = document.getElementById('resLocationText');
const resAdaParselText = document.getElementById('resAdaParselText');
const resTapuAlanText = document.getElementById('resTapuAlanText');
const resCadAlanText = document.getElementById('resCadAlanText');
const resPerimeterText = document.getElementById('resPerimeterText');
const resNitelikText = document.getElementById('resNitelikText');
const resMevkiiText = document.getElementById('resMevkiiText');
const resProjText = document.getElementById('resProjText');
const resCornerCount = document.getElementById('resCornerCount');
const resCoordTableWrap = document.getElementById('resCoordTableWrap');

const btnResZoom = document.getElementById('btnResZoom');
const btnResSave = document.getElementById('btnResSave');
const btnResRemove = document.getElementById('btnResRemove');
const btnResCopyCoords = document.getElementById('btnResCopyCoords');
const btnResExportDxf = document.getElementById('btnResExportDxf');
const btnResDrawLabels = document.getElementById('btnResDrawLabels');

// Kayıtlı Parseller Arama & Listeleme
const savedSearchInput = document.getElementById('savedSearchInput');
const btnSavedClearAll = document.getElementById('btnSavedClearAll');
const savedParcelsList = document.getElementById('savedParcelsList');

let activeCurrentParcel = null;
let provincesLoaded = false;

// Sol Parsel Panelini Aç/Kapat
function toggleParcelPanel(forceOpen = null, targetTab = null) {
  if (!parcelPanel) return;
  const isHidden = parcelPanel.classList.contains('hidden');
  const shouldOpen = (forceOpen !== null) ? forceOpen : isHidden;

  if (shouldOpen) {
    parcelPanel.classList.remove('hidden');
    if (btnToggleParcelDock) {
      btnToggleParcelDock.classList.add('active');
      btnToggleParcelDock.textContent = "◀ PARSEL";
    }
    if (!provincesLoaded) {
      loadProvincesIntoPanel();
    }
    if (targetTab === 'saved') {
      switchParcelTab('saved');
    } else if (targetTab === 'live') {
      switchParcelTab('live');
    }
  } else {
    parcelPanel.classList.add('hidden');
    if (btnToggleParcelDock) {
      btnToggleParcelDock.classList.remove('active');
      btnToggleParcelDock.innerHTML = `${CAD_ICONS.pin}<span>PARSEL SORGU</span>`;
    }
  }
}

// Sağ Tabaka Panelini Aç/Kapat
function toggleLayerPanel(forceOpen = null) {
  if (!layerPanel) return;
  const isHidden = layerPanel.classList.contains('hidden');
  const shouldOpen = (forceOpen !== null) ? forceOpen : isHidden;

  if (shouldOpen) {
    if (typeof togglePointListPanel === 'function') togglePointListPanel(false);
    layerPanel.classList.remove('hidden');
    if (btnToggleLayerDock) {
      btnToggleLayerDock.classList.add('active');
      btnToggleLayerDock.innerHTML = `<span>TABAKALAR</span> ${CAD_ICONS.layers}`;
    }
    renderLayersList();
  } else {
    layerPanel.classList.add('hidden');
    if (btnToggleLayerDock) {
      btnToggleLayerDock.classList.remove('active');
      btnToggleLayerDock.innerHTML = `${CAD_ICONS.layers}<span>TABAKALAR</span>`;
    }
  }
}

// Dock ve Kapatma Butonları
if (btnToggleParcelDock) btnToggleParcelDock.onclick = () => toggleParcelPanel();
if (btnCloseParcelPanel) btnCloseParcelPanel.onclick = () => toggleParcelPanel(false);
if (btnToggleLayerDock) btnToggleLayerDock.onclick = () => toggleLayerPanel();

// Menüdeki TKGM ve Kayıtlılar Butonları
const btnTkgmQuery = document.getElementById('btnTkgmQuery');
if (btnTkgmQuery) {
  btnTkgmQuery.onclick = () => {
    closeAllMenus();
    toggleParcelPanel(true, 'live');
  };
}

// Sekme Değiştirme
function switchParcelTab(tab) {
  if (tab === 'saved') {
    tabParcelLive.classList.remove('active');
    tabParcelSaved.classList.add('active');
    viewParcelLive.style.display = 'none';
    viewParcelSaved.style.display = 'flex';
    renderSavedParcelsInPanel();
  } else {
    tabParcelSaved.classList.remove('active');
    tabParcelLive.classList.add('active');
    viewParcelSaved.style.display = 'none';
    viewParcelLive.style.display = 'flex';
  }
}

if (tabParcelLive) tabParcelLive.onclick = () => switchParcelTab('live');
if (tabParcelSaved) tabParcelSaved.onclick = () => switchParcelTab('saved');

// İl Listesini Yükle
function loadProvincesIntoPanel() {
  if (!selPanelIl) return;
  selPanelIl.innerHTML = '<option value="">İller yükleniyor...</option>';
  setPanelStatus("İller yükleniyor...", "info");

  fetch('/api/tkgm/iller')
    .then(r => r.json())
    .then(data => {
      selPanelIl.innerHTML = '<option value="">İl Seçiniz</option>';
      if (data && data.features) {
        data.features.sort((a, b) => a.properties.text.localeCompare(b.properties.text, 'tr')).forEach(f => {
          const opt = document.createElement('option');
          opt.value = f.properties.id;
          opt.textContent = f.properties.text;
          selPanelIl.appendChild(opt);
        });
        provincesLoaded = true;
        clearPanelStatus();
      }
    })
    .catch(err => {
      selPanelIl.innerHTML = '<option value="">İller yüklenemedi</option>';
      setPanelStatus('İl listesi alınırken hata: ' + err.message, "error");
    });
}

// İl Değiştiğinde İlçeleri Getir
if (selPanelIl) {
  selPanelIl.onchange = () => {
    selPanelIlce.disabled = true;
    selPanelMahalle.disabled = true;
    selPanelIlce.innerHTML = '<option value="">Yükleniyor...</option>';
    selPanelMahalle.innerHTML = '<option value="">Önce ilçe seçiniz...</option>';

    if (!selPanelIl.value) {
      selPanelIlce.innerHTML = '<option value="">Önce il seçiniz...</option>';
      return;
    }

    setPanelStatus("İlçeler getiriliyor...", "info");
    fetch(`/api/tkgm/ilceler/${selPanelIl.value}`)
      .then(r => r.json())
      .then(data => {
        selPanelIlce.innerHTML = '<option value="">İlçe Seçiniz</option>';
        if (data && data.features) {
          data.features.sort((a, b) => a.properties.text.localeCompare(b.properties.text, 'tr')).forEach(f => {
            const opt = document.createElement('option');
            opt.value = f.properties.id;
            opt.textContent = f.properties.text;
            selPanelIlce.appendChild(opt);
          });
          selPanelIlce.disabled = false;
          clearPanelStatus();
        }
      })
      .catch(err => {
        selPanelIlce.innerHTML = '<option value="">Hata oluştu</option>';
        setPanelStatus('İlçe listesi alınamadı: ' + err.message, "error");
      });
  };
}

// İlçe Değiştiğinde Mahalleleri Getir
if (selPanelIlce) {
  selPanelIlce.onchange = () => {
    selPanelMahalle.disabled = true;
    selPanelMahalle.innerHTML = '<option value="">Yükleniyor...</option>';

    if (!selPanelIlce.value) {
      selPanelMahalle.innerHTML = '<option value="">Önce ilçe seçiniz...</option>';
      return;
    }

    setPanelStatus("Mahalle / köyler getiriliyor...", "info");
    fetch(`/api/tkgm/mahalleler/${selPanelIlce.value}`)
      .then(r => r.json())
      .then(data => {
        selPanelMahalle.innerHTML = '<option value="">Mahalle / Köy Seçiniz</option>';
        if (data && data.features) {
          data.features.sort((a, b) => a.properties.text.localeCompare(b.properties.text, 'tr')).forEach(f => {
            const opt = document.createElement('option');
            opt.value = f.properties.id;
            opt.textContent = f.properties.text;
            selPanelMahalle.appendChild(opt);
          });
          selPanelMahalle.disabled = false;
          clearPanelStatus();
        }
      })
      .catch(err => {
        selPanelMahalle.innerHTML = '<option value="">Hata oluştu</option>';
        setPanelStatus('Mahalle listesi alınamadı: ' + err.message, "error");
      });
  };
}

// Panel Durum Mesajı Yardımcıları
function setPanelStatus(msg, type = "info") {
  if (!panelQueryStatus) return;
  panelQueryStatus.style.display = 'block';
  panelQueryStatus.className = `parcel-status-box ${type}`;
  panelQueryStatus.textContent = msg;
}

function clearPanelStatus() {
  if (!panelQueryStatus) return;
  panelQueryStatus.style.display = 'none';
  panelQueryStatus.textContent = '';
}

// Formu Temizle
if (btnPanelQueryClear) {
  btnPanelQueryClear.onclick = () => {
    inputPanelAda.value = '';
    inputPanelParsel.value = '';
    clearPanelStatus();
  };
}

// Canlı TKGM MEGSİS Parsel Sorgulama Yürütme
if (btnPanelQueryExec) {
  btnPanelQueryExec.onclick = async () => {
    const mahalleId = selPanelMahalle ? selPanelMahalle.value : '';
    const ada = (inputPanelAda ? inputPanelAda.value.trim() : '') || '0';
    const parsel = inputPanelParsel ? inputPanelParsel.value.trim() : '';

    if (!mahalleId || !parsel) {
      setPanelStatus('Lütfen Mahalle ve Parsel No alanlarını doldurunuz.', 'error');
      return;
    }

    btnPanelQueryExec.disabled = true;
    setPanelStatus('TKGM MEGSİS parsel geometrisi sorgulanıyor...', 'info');

    try {
      const resp = await fetch(`/api/tkgm/parsel/${mahalleId}/${ada}/${parsel}`);
      if (!resp.ok) throw new Error(`Sunucu yanıtı: ${resp.status}`);
      const data = await resp.json();

      let feature = null;
      if (data.type === "Feature") feature = data;
      else if (data.features && data.features.length > 0) feature = data.features[0];

      if (!feature) {
        setPanelStatus('Belirtilen kriterlere uygun parsel kaydı bulunamadı.', 'error');
        btnPanelQueryExec.disabled = false;
        return;
      }

      // CAD Çizimine Ekle
      const res = cad.addTkgmParcel(data);
      if (!res.success) {
        setPanelStatus('Hata: ' + res.error, 'error');
        btnPanelQueryExec.disabled = false;
        return;
      }

      // Tabaka Listesini Yenile
      renderLayersList();

      // Projeksiyon Etiketini Güncelle
      const projNames = {
        'ITRF27': 'ITRF96 / TM27',
        'ITRF30': 'ITRF96 / TM30',
        'ITRF33': 'ITRF96 / TM33',
        'ITRF36': 'ITRF96 / TM36',
        'ITRF39': 'ITRF96 / TM39',
        'ITRF42': 'ITRF96 / TM42',
        'ITRF45': 'ITRF96 / TM45'
      };
      if (projLabel) projLabel.textContent = projNames[cad.projection] || cad.projection;
      if (cad.satelliteEnabled && btnSatellite && satStatusLabel) {
        btnSatellite.classList.add('active');
        satStatusLabel.textContent = "Google Uydu: Açık";
      }

      const p = res.props;
      const parcelRecord = {
        id: res.id,
        ilAd: p.ilAd || (selPanelIl.options[selPanelIl.selectedIndex]?.text || ''),
        ilceAd: p.ilceAd || (selPanelIlce.options[selPanelIlce.selectedIndex]?.text || ''),
        mahalleAd: p.mahalleAd || (selPanelMahalle.options[selPanelMahalle.selectedIndex]?.text || ''),
        adaNo: p.adaNo || ada,
        parselNo: p.parselNo || parsel,
        alan: p.alan || res.area.toFixed(2),
        nitelik: p.nitelik || '',
        mevkii: p.mevkii || '',
        cm: res.cm,
        targetProjCode: res.targetProjCode,
        cadArea: res.area,
        perimeter: res.perimeter,
        date: new Date().toLocaleString('tr-TR'),
        geojsonData: feature
      };

      // Kalıcı Depolamaya Kaydet
      saveParcelToStorage(parcelRecord);
      updateSavedParcelsBadge();

      // Kalıcı Sonuç Kartını Doldur ve Göster
      showParcelResultBox(parcelRecord);

      setPanelStatus('✓ Parsel başarıyla çizime eklendi ve sonuçlar kaydedildi!', 'success');
      hudSelection.textContent = `TKGM Parsel Eklendi: ${parcelRecord.ilceAd} ${parcelRecord.mahalleAd} ${ada}/${parsel} • ${parcelRecord.alan} m²`;
      btnPanelQueryExec.disabled = false;
    } catch (err) {
      console.error(err);
      setPanelStatus('Parsel sorgulama hatası: ' + err.message, 'error');
      btnPanelQueryExec.disabled = false;
    }
  };
}

// Kalıcı Sonuç Kartını Doldurma Fonksiyonu (Asla Kaybolmaz!)
function showParcelResultBox(parcel) {
  if (!panelResultBox || !parcel) return;
  activeCurrentParcel = parcel;

  if (resParcelBadge) resParcelBadge.textContent = `PARSEL: ${parcel.adaNo} / ${parcel.parselNo}`;
  if (resLocationText) resLocationText.textContent = `${parcel.ilAd || ''} / ${parcel.ilceAd || ''} / ${parcel.mahalleAd || ''}`;
  if (resAdaParselText) resAdaParselText.textContent = `Ada: ${parcel.adaNo} • Parsel: ${parcel.parselNo}`;
  if (resTapuAlanText) resTapuAlanText.textContent = `${parcel.alan} m²`;
  if (resCadAlanText) resCadAlanText.textContent = parcel.cadArea ? `${parcel.cadArea.toFixed(2)} m²` : `${parcel.alan} m²`;
  if (resPerimeterText) resPerimeterText.textContent = parcel.perimeter ? `${parcel.perimeter.toFixed(2)} m` : '-';
  if (resNitelikText) resNitelikText.textContent = parcel.nitelik || 'Belirtilmemiş';
  if (resMevkiiText) resMevkiiText.textContent = parcel.mevkii || 'Belirtilmemiş';
  if (resProjText) resProjText.textContent = `ITRF96 Dilim ${parcel.cm || 33} (TM${parcel.cm || 33})`;

  // Haritadaki Poligon Noktalarını Bulup Tabloya Bas
  const targetPid = parcel.id != null ? String(parcel.id) : '';
  const poly = cad.entities.find(e => e.kind === "Polygon" && e.tkgmId != null && String(e.tkgmId) === targetPid);
  if (poly && poly.points && poly.points.length > 0) {
    if (resCornerCount) resCornerCount.textContent = poly.points.length;
    let tableHtml = `
      <table class="result-coord-table">
        <thead>
          <tr>
            <th>Nokta</th>
            <th>Y (Sağa)</th>
            <th>X (Yukarı)</th>
          </tr>
        </thead>
        <tbody>
    `;
    for (let i = 0; i < poly.points.length; i++) {
      const pt = poly.points[i];
      tableHtml += `
        <tr>
          <td><b>P${i + 1}</b></td>
          <td>${pt.x.toFixed(3)}</td>
          <td>${pt.y.toFixed(3)}</td>
        </tr>
      `;
    }
    tableHtml += `</tbody></table>`;
    if (resCoordTableWrap) resCoordTableWrap.innerHTML = tableHtml;
  } else {
    if (resCoordTableWrap) resCoordTableWrap.innerHTML = '<div style="padding: 8px; color: #64748b; font-size: 11px;">Koordinat geometrisi haritada bulunamadı.</div>';
  }

  panelResultBox.style.display = 'flex';
}

// Tüm Kayıtlı / Aktif TKGM Parsellerine Tek Elden Kusursuz Odaklanma Motoru
function syncProjAndSatUiAfterParcel() {
  const projNames = {
    'ITRF27': 'ITRF96 / TM27',
    'ITRF30': 'ITRF96 / TM30',
    'ITRF33': 'ITRF96 / TM33',
    'ITRF36': 'ITRF96 / TM36',
    'ITRF39': 'ITRF96 / TM39',
    'ITRF42': 'ITRF96 / TM42',
    'ITRF45': 'ITRF96 / TM45'
  };
  if (typeof projLabel !== 'undefined' && projLabel) {
    projLabel.textContent = projNames[cad.projection] || cad.projection;
  }
  if (cad.satelliteEnabled && typeof btnSatellite !== 'undefined' && btnSatellite && typeof satStatusLabel !== 'undefined' && satStatusLabel) {
    btnSatellite.classList.add('active');
    satStatusLabel.textContent = "Google Uydu: Açık";
  }
}

function focusSavedParcel(p, options = {}) {
  if (!p) return false;
  const { switchToLive = false, closeModalFirst = false } = options;
  if (closeModalFirst && typeof closeModal === 'function') closeModal();

  let targetId = p.id;
  const findExisting = (id) => {
    const sid = id != null ? String(id) : '';
    return cad.entities.find(e => e.kind === "Polygon" && e.tkgmId != null && String(e.tkgmId) === sid);
  };

  let poly = findExisting(targetId);
  if (!poly && p.geojsonData) {
    // Çift animasyon çakışmasını önlemek için focus=false ile ekle, ardından tek temiz odaklanma yap
    const res = cad.addTkgmParcel(p.geojsonData, false);
    if (res && res.success) {
      if (res.id != null) targetId = res.id;
      renderLayersList();
      syncProjAndSatUiAfterParcel();
      poly = findExisting(targetId);
    }
  }

  if (switchToLive && typeof switchParcelTab === 'function') {
    switchParcelTab('live');
  }

  // Çok dar/mobil ekranlarda panel tüm haritayı kaplıyorsa odaklanınca paneli otomatik kapat
  if (window.innerWidth <= 820 && parcelPanel && !parcelPanel.classList.contains('hidden')) {
    toggleParcelPanel(false);
  }

  const ok = cad.zoomToTkgmParcel(targetId, p);
  if (!ok) {
    if (typeof showToast === 'function') {
      showToast('Bu kaydın harita geometrisi bulunamadı, lütfen parseli yeniden sorgulayın.', 'warning', 3200);
    }
    return false;
  }

  if (typeof showParcelResultBox === 'function') {
    showParcelResultBox({ ...p, id: targetId });
  }
  renderLayersList();
  hudSelection.textContent = `Parsele odaklanıldı: ${p.ilceAd || ''} ${p.mahalleAd || ''} ${p.adaNo}/${p.parselNo}`.replace(/\s+/g, ' ').trim();
  return true;
}

// Sonuç Kartı Buton Eylemleri
if (btnResZoom) {
  btnResZoom.onclick = () => {
    if (!activeCurrentParcel) return;
    focusSavedParcel(activeCurrentParcel);
  };
}

if (btnResSave) {
  btnResSave.onclick = () => {
    if (!activeCurrentParcel) return;
    saveParcelToStorage(activeCurrentParcel);
    updateSavedParcelsBadge();
    setPanelStatus(`✓ ${activeCurrentParcel.adaNo}/${activeCurrentParcel.parselNo} kalıcı hafızaya kaydedildi!`, 'success');
  };
}

if (btnResRemove) {
  btnResRemove.onclick = () => {
    if (!activeCurrentParcel) return;
    cad.removeTkgmParcel(activeCurrentParcel.id);
    panelResultBox.style.display = 'none';
    hudSelection.textContent = "Parsel çizimden kaldırıldı";
    setPanelStatus("Parsel çizimden kaldırıldı.", "info");
  };
}

if (btnResCopyCoords) {
  btnResCopyCoords.onclick = () => {
    if (!activeCurrentParcel) return;
    const poly = cad.entities.find(e => e.tkgmId === activeCurrentParcel.id && e.kind === "Polygon");
    if (!poly || !poly.points) return;
    let t = `NO\tY (SAĞA)\tX (YUKARI)\n`;
    poly.points.forEach((p, idx) => {
      t += `P${idx + 1}\t${p.x.toFixed(3)}\t${p.y.toFixed(3)}\n`;
    });
    navigator.clipboard.writeText(t).then(() => {
      hudSelection.textContent = `✓ ${poly.points.length} köşe koordinatı panoya kopyalandı!`;
      setPanelStatus(`✓ ${poly.points.length} köşe koordinatı panoya kopyalandı (Harita Y-X formatı)!`, 'success');
    });
  };
}

if (btnResExportDxf) {
  btnResExportDxf.onclick = () => {
    if (!activeCurrentParcel) return;
    downloadParcelDxf(activeCurrentParcel);
    hudSelection.textContent = `${activeCurrentParcel.adaNo}_${activeCurrentParcel.parselNo}.dxf indirildi`;
  };
}

if (btnResDrawLabels) {
  btnResDrawLabels.onclick = () => {
    if (!activeCurrentParcel) return;
    const poly = cad.entities.find(e => e.tkgmId === activeCurrentParcel.id && e.kind === "Polygon");
    if (poly) {
      const n = cad.drawParcelEdgeLengths(poly);
      hudSelection.textContent = `${n} kenar boyu çizime yazdırıldı`;
      setPanelStatus(`✓ ${n} kenar boyu haritaya yazdırıldı!`, 'success');
    }
  };
}

function formatSavedParcelLocation(p) {
  const parts = [p.ilAd, p.ilceAd, p.mahalleAd]
    .map(v => (v == null ? '' : String(v).trim()))
    .filter(v => v && v !== '-');
  return parts.length > 0 ? parts.join(' / ') : 'Konum Bilgisi Yok';
}

// Kayıtlı Parseller Sekmesini Doldurma
function renderSavedParcelsInPanel(filterText = '') {
  if (!savedParcelsList) return;
  const list = getStoredParcels();
  const filter = filterText.toLowerCase().trim();

  const filtered = filter ? list.filter(p => {
    const hay = `${p.ilAd || ''} ${p.ilceAd || ''} ${p.mahalleAd || ''} ${p.adaNo} ${p.parselNo} ${p.nitelik || ''}`.toLowerCase();
    return hay.includes(filter);
  }) : list;

  if (filtered.length === 0) {
    savedParcelsList.innerHTML = `<div class="saved-empty-msg">${filter ? 'Aramanıza uygun kayıt bulunamadı.' : 'Henüz kayıtlı parsel bulunmamaktadır.'}</div>`;
    return;
  }

  savedParcelsList.innerHTML = '';
  filtered.forEach(p => {
    const item = document.createElement('div');
    item.className = 'saved-parcel-item';

    const main = document.createElement('div');
    main.className = 'saved-parcel-main';
    const fullLoc = formatSavedParcelLocation(p);
    const adaText = `Ada ${escapeHtml(p.adaNo ?? '-')} / Parsel ${escapeHtml(p.parselNo ?? '-')}`;
    const alanText = `${escapeHtml(p.alan || '-')} m²`;
    const srcTag = p.source === 'Tıkla Parsel'
      ? `<span class="saved-parcel-src-tag">Tıkla</span>`
      : '';
    main.innerHTML = `
      <div class="saved-parcel-title" title="${escapeHtml(fullLoc)}">${escapeHtml(fullLoc)}</div>
      <div class="saved-parcel-meta-row">
        <span class="saved-parcel-ada-badge">${adaText}</span>
        <span class="saved-parcel-area-badge">${alanText}</span>
        ${srcTag}
      </div>
    `;
    main.onclick = () => {
      // Tıklandığında canlı görünüme geç, sonuç kutusuna yükle ve haritada görünür alana odaklan
      focusSavedParcel(p, { switchToLive: true });
    };

    const footer = document.createElement('div');
    footer.className = 'saved-parcel-footer';

    const details = document.createElement('div');
    details.className = 'saved-parcel-details';
    details.innerHTML = `${escapeHtml(p.nitelik || 'Nitelik Yok')}${p.date ? ` • <span style="color:#64748b;">${escapeHtml(p.date)}</span>` : ''}`;

    const actions = document.createElement('div');
    actions.className = 'saved-parcel-actions';

    // Odaklan
    const btnZoom = document.createElement('button');
    btnZoom.className = 'sp-btn';
    btnZoom.innerHTML = '<svg class="cad-ico sm"><use href="#ico-target"/></svg><span>Odaklan</span>';
    btnZoom.title = 'Haritada Odaklan';
    btnZoom.onclick = (e) => {
      e.stopPropagation();
      focusSavedParcel(p);
    };

    // DXF İndir
    const btnDxf = document.createElement('button');
    btnDxf.className = 'sp-btn';
    btnDxf.innerHTML = '<svg class="cad-ico sm"><use href="#ico-download"/></svg><span>DXF</span>';
    btnDxf.title = 'DXF İndir';
    btnDxf.onclick = (e) => {
      e.stopPropagation();
      downloadParcelDxf(p);
    };

    // Sil
    const btnDel = document.createElement('button');
    btnDel.className = 'sp-btn danger';
    btnDel.innerHTML = '<svg class="cad-ico sm"><use href="#ico-x"/></svg>';
    btnDel.title = 'Hafızadan Sil';
    btnDel.onclick = (e) => {
      e.stopPropagation();
      deleteStoredParcel(p.id);
      renderSavedParcelsInPanel(savedSearchInput ? savedSearchInput.value : '');
      if (activeCurrentParcel && activeCurrentParcel.id === p.id) {
        panelResultBox.style.display = 'none';
      }
    };

    actions.appendChild(btnZoom);
    actions.appendChild(btnDxf);
    actions.appendChild(btnDel);

    footer.appendChild(details);
    footer.appendChild(actions);

    item.appendChild(main);
    item.appendChild(footer);
    savedParcelsList.appendChild(item);
  });
}

// Kayıtlı Parseller Arama Kutusu
if (savedSearchInput) {
  savedSearchInput.oninput = () => {
    renderSavedParcelsInPanel(savedSearchInput.value);
  };
}

// Tüm Kayıtları Temizle
if (btnSavedClearAll) {
  btnSavedClearAll.onclick = () => {
    if (confirm("Kayıtlı tüm parselleri silmek istediğinize emin misiniz?")) {
      clearAllStoredParcels();
      renderSavedParcelsInPanel();
      if (panelResultBox) panelResultBox.style.display = 'none';
      hudSelection.textContent = "Tüm kayıtlı parseller silindi";
    }
  };
}

// --- TKGM PARSEL KALICI HAFIZA SİSTEMİ (LOCALSTORAGE ENGINE) ---
const TKGM_STORAGE_KEY = 'CEPN_TKGM_SAVED_PARCELS';

function getStoredParcels() {
  try {
    const raw = localStorage.getItem(TKGM_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    console.error("Depolama okuma hatası:", e);
    return [];
  }
}

function saveParcelToStorage(record) {
  if (!record || !record.id) return;
  const list = getStoredParcels();
  const existingIdx = list.findIndex(p => p.id === record.id);
  if (existingIdx >= 0) {
    list.splice(existingIdx, 1);
  }
  list.unshift(record); // En son sorgulanan/tıklanan parsel her zaman en üstte
  if (list.length > 200) list.length = 200;
  try {
    localStorage.setItem(TKGM_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    console.error("Depolama yazma hatası:", e);
  }
}

function deleteStoredParcel(id) {
  const list = getStoredParcels().filter(p => p.id !== id);
  try {
    localStorage.setItem(TKGM_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {}
  cad.removeTkgmParcel(id);
  updateSavedParcelsBadge();
}

function clearAllStoredParcels() {
  const list = getStoredParcels();
  list.forEach(p => cad.removeTkgmParcel(p.id));
  try {
    localStorage.removeItem(TKGM_STORAGE_KEY);
  } catch (e) {}
  updateSavedParcelsBadge();
}

function updateSavedParcelsBadge() {
  const count = getStoredParcels().length;
  const label = document.getElementById('savedParcelsCountLabel');
  if (label) {
    label.textContent = count > 0 ? `Kayıtlı Parseller (${count})` : 'Kayıtlı Parseller';
  }
  const badge = document.getElementById('parcelSavedBadge');
  if (badge) {
    badge.textContent = count;
  }
}

// AutoCAD / CAD Uyumlu DXF Dosyası İndirme (ITRF LWPOLYLINE)
function downloadParcelDxf(p) {
  if (!p || !p.geojsonData) return;
  const data = p.geojsonData;
  let ring = data.geometry ? data.geometry.coordinates : null;
  while (Array.isArray(ring) && ring.length > 0 && Array.isArray(ring[0]) && typeof ring[0][0] !== 'number') {
    ring = ring[0];
  }
  if (!Array.isArray(ring) || ring.length < 3) {
    showToast("Geçerli parsel koordinatı bulunamadı.", "warning");
    return;
  }

  const cm = p.cm || 33;
  const itrfProj = `+proj=tmerc +lat_0=0 +lon_0=${cm} +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs`;

  let dxf = "  0\nSECTION\n  2\nENTITIES\n";
  dxf += "  0\nLWPOLYLINE\n  8\nTKGM_PARSEL\n 90\n" + ring.length + "\n 70\n1\n";

  ring.forEach(pt => {
    let proj = null;
    try {
      proj = window.proj4("EPSG:4326", itrfProj, [pt[0], pt[1]]);
    } catch (e) {
      proj = [pt[0], pt[1]];
    }
    // CAD: X = Easting, Y = Northing
    dxf += ` 10\n${proj[0]}\n 20\n${proj[1]}\n`;
  });

  dxf += "  0\nENDSEC\n  0\nEOF";

  const blob = new Blob([dxf], { type: 'application/dxf;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  const safeIlce = (p.ilceAd || '').replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ_-]/g, '_');
  const safeMahalle = (p.mahalleAd || '').replace(/[^a-zA-Z0-9çÇğĞıİöÖşŞüÜ_-]/g, '_');
  a.download = `${safeIlce}_${safeMahalle}_Ada${p.adaNo}_Parsel${p.parselNo}_itrf${cm}.dxf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// Kayıtlı Parselleri Haritaya Geri Yükleme
function restoreAllStoredParcelsToMap(focus = false) {
  const list = getStoredParcels();
  if (list.length === 0) return 0;
  let count = 0;
  list.forEach(p => {
    if (p.geojsonData) {
      cad.addTkgmParcel(p.geojsonData, focus);
      count++;
    }
  });
  renderLayersList();
  if (focus && count > 0) {
    cad.fitToScreen(true);
  }
  return count;
}

// Kayıtlı Parseller Modalını Açma
function openSavedParcelsModal() {
  const list = getStoredParcels();
  if (list.length === 0) {
    showModal("Kayıtlı Parseller", `<div style="text-align: center; color: #8b949e; padding: 20px 0;">Henüz kaydedilmiş bir parsel bulunmuyor.<br><br>Üst menüdeki <b>TKGM Sorgu</b> butonundan parsel sorguladığınızda burada kalıcı olarak saklanacaktır.</div>`);
    return;
  }

  const wrap = document.createElement('div');
  wrap.style.display = 'flex';
  wrap.style.flexDirection = 'column';
  wrap.style.gap = '12px';

  const info = document.createElement('div');
  info.style.fontSize = '12px';
  info.style.color = '#8b949e';
  info.textContent = `Toplam ${list.length} adet kayıtlı parseliniz bulunmaktadır. İstediğiniz parsele tıklayarak odaklanabilir veya CAD (DXF) olarak indirebilirsiniz.`;
  wrap.appendChild(info);

  const listDiv = document.createElement('div');
  listDiv.className = 'saved-parcels-list';

  list.forEach(p => {
    const item = document.createElement('div');
    item.className = 'saved-parcel-item';

    const main = document.createElement('div');
    main.className = 'saved-parcel-main';
    const fullLoc = formatSavedParcelLocation(p);
    const adaText = `Ada ${escapeHtml(p.adaNo ?? '-')} / Parsel ${escapeHtml(p.parselNo ?? '-')}`;
    const alanText = `${escapeHtml(p.alan || '-')} m²`;
    const srcTag = p.source === 'Tıkla Parsel'
      ? `<span class="saved-parcel-src-tag">Tıkla</span>`
      : '';
    main.innerHTML = `
      <div class="saved-parcel-title" title="${escapeHtml(fullLoc)}">${escapeHtml(fullLoc)}</div>
      <div class="saved-parcel-meta-row">
        <span class="saved-parcel-ada-badge">${adaText}</span>
        <span class="saved-parcel-area-badge">${alanText}</span>
        ${srcTag}
      </div>
    `;

    const footer = document.createElement('div');
    footer.className = 'saved-parcel-footer';

    const details = document.createElement('div');
    details.className = 'saved-parcel-details';
    details.innerHTML = `${escapeHtml(p.nitelik || 'Nitelik Yok')} • ITRF96 (TM${escapeHtml(p.cm || 33)})${p.date ? ` • <span style="color:#6e7681;">${escapeHtml(p.date)}</span>` : ''}`;

    const actions = document.createElement('div');
    actions.className = 'saved-parcel-actions';

    // Odaklan (Zoom)
    const btnZoom = document.createElement('button');
    btnZoom.className = 'sp-btn';
    btnZoom.innerHTML = '<svg class="cad-ico sm"><use href="#ico-target"/></svg><span>Odaklan</span>';
    btnZoom.title = 'Haritada bu parsele odaklan ve radar reticle göster';
    btnZoom.onclick = (e) => {
      if (e) e.stopPropagation();
      focusSavedParcel(p, { closeModalFirst: true });
    };

    // DXF İndir
    const btnDxf = document.createElement('button');
    btnDxf.className = 'sp-btn';
    btnDxf.innerHTML = '<svg class="cad-ico sm"><use href="#ico-download"/></svg><span>DXF</span>';
    btnDxf.title = 'AutoCAD ve CAD uyumlu ITRF DXF dosyası indir';
    btnDxf.onclick = () => {
      downloadParcelDxf(p);
      hudSelection.textContent = `${p.adaNo}_${p.parselNo}.dxf indirildi`;
    };

    // Sil
    const btnDel = document.createElement('button');
    btnDel.className = 'sp-btn danger';
    btnDel.innerHTML = '<svg class="cad-ico sm"><use href="#ico-x"/></svg>';
    btnDel.title = 'Bu parseli hafızadan ve haritadan sil';
    btnDel.onclick = (e) => {
      e.stopPropagation();
      deleteStoredParcel(p.id);
      item.remove();
      if (getStoredParcels().length === 0) {
        closeModal();
      }
      hudSelection.textContent = "Parsel hafızadan silindi";
    };

    actions.appendChild(btnZoom);
    actions.appendChild(btnDxf);
    actions.appendChild(btnDel);

    footer.appendChild(details);
    footer.appendChild(actions);

    main.onclick = () => btnZoom.click();

    item.appendChild(main);
    item.appendChild(footer);
    listDiv.appendChild(item);
  });

  wrap.appendChild(listDiv);

  // Modal Butonları
  const btnClose = document.createElement('button');
  btnClose.className = 'modal-btn';
  btnClose.textContent = 'KAPAT';
  btnClose.onclick = closeModal;

  const btnReloadAll = document.createElement('button');
  btnReloadAll.className = 'modal-btn';
  btnReloadAll.textContent = 'TÜMÜNÜ ÇİZİME YÜKLE';
  btnReloadAll.onclick = () => {
    const loaded = restoreAllStoredParcelsToMap(true);
    closeModal();
    hudSelection.textContent = `${loaded} kayıtlı parsel haritaya yüklendi`;
  };

  const btnClearAll = document.createElement('button');
  btnClearAll.className = 'modal-btn danger';
  btnClearAll.style.backgroundColor = '#da3633';
  btnClearAll.textContent = 'TÜMÜNÜ SİL';
  let confirmTimer = null;
  btnClearAll.onclick = () => {
    if (btnClearAll.dataset.confirming === "true") {
      clearAllStoredParcels();
      closeModal();
      hudSelection.textContent = "Tüm kayıtlı parseller silindi";
    } else {
      btnClearAll.dataset.confirming = "true";
      btnClearAll.textContent = 'EMİN MİSİNİZ? (ONAYLA)';
      btnClearAll.style.backgroundColor = '#b62324';
      if (confirmTimer) clearTimeout(confirmTimer);
      confirmTimer = setTimeout(() => {
        btnClearAll.dataset.confirming = "false";
        btnClearAll.textContent = 'TÜMÜNÜ SİL';
        btnClearAll.style.backgroundColor = '#da3633';
      }, 3500);
    }
  };

  showModal(`Kayıtlı Parseller (${list.length})`, wrap, null, [btnClearAll, btnReloadAll, btnClose]);
}

// Menüdeki Kayıtlı Parseller Butonu Bağlantısı (Sol Panel Kayıtlılar Sekmesini Açar)
const btnSavedParcels = document.getElementById('btnSavedParcels');
if (btnSavedParcels) {
  btnSavedParcels.onclick = () => {
    closeAllMenus();
    toggleParcelPanel(true, 'saved');
  };
}

document.getElementById('btnParcelInfo').onclick = () => {
  const sum = cad.selectedParcelSummary();
  if (sum) {
    showModal("Parsel Bilgisi", `<div style="font-size: 15px; font-weight: 500; color: #58a6ff;">${sum}</div>`);
  } else {
    showModal("Uyarı", "Lütfen önce bir kapalı parsel (Polygon) seçin.");
  }
};

document.getElementById('btnParcelTable').onclick = () => {
  const table = cad.selectedParcelCornerTable();
  if (table) {
    const wrap = document.createElement('div');
    const pre = document.createElement('div');
    pre.className = 'mono-table';
    pre.textContent = table;
    wrap.appendChild(pre);
    showModal("Parsel Köşe • Kenar • Semt Tablosu", wrap);
  } else {
    showModal("Uyarı", "Lütfen önce bir kapalı parsel seçin.");
  }
};

document.getElementById('btnParcelLabels').onclick = () => {
  const n = cad.labelSelectedParcelEdges();
  if (n > 0) {
    hudSelection.textContent = `${n} kenar uzunluğu çizime yazdırıldı`;
  } else {
    showModal("Uyarı", "Lütfen önce bir kapalı parsel seçin.");
  }
};

document.getElementById('btnParcelSaveCorners').onclick = () => {
  const n = cad.saveSelectedParcelCorners();
  if (n > 0) {
    hudSelection.textContent = `${n} parsel köşesi Nokta Listesine eklendi`;
  } else {
    showModal("Uyarı", "Lütfen önce bir kapalı parsel seçin.");
  }
};

document.getElementById('btnMeasureLabel').onclick = () => {
  cad.setQueryMode(cad.QueryMode.LENGTH_LABEL);
  setActiveModeBtn(null);
  hudSelection.textContent = "UZUNLUK YAZDIR • İstediğiniz kenara tıklayın";
};

document.getElementById('btnMeasureClearLabels').onclick = () => cad.clearLengthLabels();
document.getElementById('btnMeasureClear').onclick = () => cad.clearMeasure();

// Snap & Point Actions
btnCadToggleSnap.onclick = () => {
  cad.snapEnabled = !cad.snapEnabled;
  if (cad.snapEnabled) {
    btnCadToggleSnap.classList.add('active');
    snapStatusText.textContent = "Snap: Açık";
    hudSelection.textContent = "SNAP motoru: Açık";
  } else {
    btnCadToggleSnap.classList.remove('active');
    snapStatusText.textContent = "Snap: Kapalı";
    hudSelection.textContent = "SNAP motoru: Kapalı";
  }
};

document.getElementById('btnPointCapture').onclick = () => {
  cad.setQueryMode(cad.QueryMode.POINT_CAPTURE);
  cad.snapEnabled = true;
  btnCadToggleSnap.classList.add('active');
  snapStatusText.textContent = "Snap: Açık";
  setActiveModeBtn(document.getElementById('btnPointCapture'));
  hudSelection.textContent = "NOKTA YAKALA • Köşe / Orta / Kesişim / Yakın";
};

document.getElementById('btnSnapSettings').onclick = () => {
  const kinds = ["KÖŞE", "ORTA", "KESİŞİM", "DİK", "YAKIN"];
  const div = document.createElement('div');
  div.className = 'snap-checkbox-group';

  kinds.forEach(k => {
    const row = document.createElement('label');
    row.className = 'snap-checkbox-row';
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = cad.snapKinds.has(k);
    chk.onchange = (e) => {
      if (e.target.checked) cad.snapKinds.add(k);
      else cad.snapKinds.delete(k);
      cad.requestRender();
    };
    row.appendChild(chk);
    row.appendChild(document.createTextNode(k));
    div.appendChild(row);
  });

  showModal("SNAP (Mıknatıs) Ayarları", div);
};

document.getElementById('btnPointSaveCurrent').onclick = () => {
  const p = cad.saveCurrentPoint();
  if (!p) {
    showModal("Bilgi", "Haritada bir konuma tıklayın veya ölçüm noktası seçin.");
  }
};

document.getElementById('btnPointManual').onclick = () => {
  const box = document.createElement('div');
  box.style.display = 'flex';
  box.style.flexDirection = 'column';
  box.style.gap = '10px';

  const yInp = document.createElement('input');
  yInp.type = 'number';
  yInp.step = 'any';
  yInp.placeholder = 'Y (Sağa Değer / Easting ~500.000)';
  yInp.style.cssText = 'padding: 8px; background: #0d1117; border: 1px solid #30363d; color: #fff; border-radius: 4px;';

  const xInp = document.createElement('input');
  xInp.type = 'number';
  xInp.step = 'any';
  xInp.placeholder = 'X (Yukarı Değer / Northing ~4.200.000)';
  xInp.style.cssText = yInp.style.cssText;

  box.appendChild(yInp);
  box.appendChild(xInp);

  const btnCancel = document.createElement('button');
  btnCancel.className = 'modal-btn';
  btnCancel.textContent = 'İPTAL';
  btnCancel.onclick = closeModal;

  const btnAdd = document.createElement('button');
  btnAdd.className = 'modal-btn primary';
  btnAdd.textContent = 'EKLE';
  btnAdd.onclick = () => {
    const easting = parseFloat(yInp.value);
    const northing = parseFloat(xInp.value);
    if (isNaN(easting) || isNaN(northing)) {
      showToast("Lütfen geçerli Y ve X sayısal değerleri girin.", "warning");
      return;
    }
    const idx = cad.addSavedPoint(easting, northing);
    cad.zoomToSavedPoint(idx - 1);
    closeModal();
    hudSelection.textContent = `N${idx} • Y (Sağa): ${easting.toFixed(3)} • X (Yukarı): ${northing.toFixed(3)}`;
  };

  showModal("Harita Koordinatından Nokta Ekle (Y-X)", box, null, [btnCancel, btnAdd]);
};

// ============================================================
// GELİŞMİŞ NOKTA LİSTESİ & KOORDİNAT YÖNETİCİSİ PANELİ
// ============================================================
const pointListPanel = document.getElementById('pointListPanel');
const qBtnPoints = document.getElementById('qBtnPoints');
const qPointsCount = document.getElementById('qPointsCount');
const btnClosePointPanel = document.getElementById('btnClosePointPanel');
const btnPtPanelImport = document.getElementById('btnPtPanelImport');
const pointPanelTotalCount = document.getElementById('pointPanelTotalCount');
const ptTabSavedCount = document.getElementById('ptTabSavedCount');
const ptTabDrawingCount = document.getElementById('ptTabDrawingCount');
const tabPtsSaved = document.getElementById('tabPtsSaved');
const tabPtsDrawing = document.getElementById('tabPtsDrawing');
const viewPtsSaved = document.getElementById('viewPtsSaved');
const viewPtsDrawing = document.getElementById('viewPtsDrawing');
const ptAddName = document.getElementById('ptAddName');
const ptAddY = document.getElementById('ptAddY');
const ptAddX = document.getElementById('ptAddX');
const ptAddZ = document.getElementById('ptAddZ');
const ptAddNote = document.getElementById('ptAddNote');
const btnPtQuickAdd = document.getElementById('btnPtQuickAdd');
const ptSavedSearch = document.getElementById('ptSavedSearch');
const ptSavedSort = document.getElementById('ptSavedSort');
const btnPtRenumber = document.getElementById('btnPtRenumber');
const btnPtClearAll = document.getElementById('btnPtClearAll');
const ptSavedStatsBar = document.getElementById('ptSavedStatsBar');
const ptSavedListBody = document.getElementById('ptSavedListBody');
const btnPtMakePolyline = document.getElementById('btnPtMakePolyline');
const btnPtMakePolygon = document.getElementById('btnPtMakePolygon');
const btnPtPushToDrawing = document.getElementById('btnPtPushToDrawing');
const btnPtExportNcn = document.getElementById('btnPtExportNcn');
const btnPtExportCsv = document.getElementById('btnPtExportCsv');
const btnPtExportDxf = document.getElementById('btnPtExportDxf');
const btnPtCopyAll = document.getElementById('btnPtCopyAll');
const ptDrawLayerFilter = document.getElementById('ptDrawLayerFilter');
const btnPtTransferDrawing = document.getElementById('btnPtTransferDrawing');
const ptDrawSearch = document.getElementById('ptDrawSearch');
const ptDrawStatsBar = document.getElementById('ptDrawStatsBar');
const ptDrawListBody = document.getElementById('ptDrawListBody');
const pointFileInput = document.getElementById('pointFileInput');

let activePointTab = 'saved';

function updatePointCountsUI() {
  const savedCnt = cad.savedPoints ? cad.savedPoints.length : 0;
  let drawCnt = 0;
  for (let i = 0; i < cad.entities.length; i++) {
    if (cad.entities[i].kind === 'Point') drawCnt++;
  }
  if (qPointsCount) qPointsCount.textContent = String(savedCnt);
  if (pointPanelTotalCount) pointPanelTotalCount.textContent = String(savedCnt);
  if (ptTabSavedCount) ptTabSavedCount.textContent = String(savedCnt);
  if (ptTabDrawingCount) ptTabDrawingCount.textContent = String(drawCnt);
}

function togglePointListPanel(forceOpen = null) {
  if (!pointListPanel) return;
  const isHidden = pointListPanel.classList.contains('hidden');
  const shouldOpen = (forceOpen !== null) ? forceOpen : isHidden;

  if (shouldOpen) {
    if (layerPanel && !layerPanel.classList.contains('hidden')) {
      toggleLayerPanel(false);
    }
    pointListPanel.classList.remove('hidden');
    if (qBtnPoints) qBtnPoints.classList.add('active');
    renderPointListPanel();
  } else {
    pointListPanel.classList.add('hidden');
    if (qBtnPoints) qBtnPoints.classList.remove('active');
  }
}

function refreshPointListIfOpen() {
  updatePointCountsUI();
  if (pointListPanel && !pointListPanel.classList.contains('hidden')) {
    renderPointListPanel();
  }
}

function setActivePointTab(tabName) {
  activePointTab = (tabName === 'drawing') ? 'drawing' : 'saved';
  if (tabPtsSaved) tabPtsSaved.classList.toggle('active', activePointTab === 'saved');
  if (tabPtsDrawing) tabPtsDrawing.classList.toggle('active', activePointTab === 'drawing');
  if (viewPtsSaved) viewPtsSaved.style.display = (activePointTab === 'saved') ? 'flex' : 'none';
  if (viewPtsDrawing) viewPtsDrawing.style.display = (activePointTab === 'drawing') ? 'flex' : 'none';
  renderPointListPanel();
}

function renderPointListPanel() {
  updatePointCountsUI();
  if (activePointTab === 'saved') {
    renderSavedPointsTab();
  } else {
    renderDrawingPointsTab();
  }
}

function renderSavedPointsTab() {
  if (!ptSavedListBody) return;
  const pts = cad.savedPoints || [];

  // Sıradaki nokta adı ipucunu güncelle
  if (ptAddName && !ptAddName.value) {
    ptAddName.placeholder = `Ad (N${cad.getNextGeneratedPointNumber('N')})`;
  }

  // Canlı istatistik: ardışık hat uzunluğu & kapalı alan
  if (ptSavedStatsBar) {
    if (pts.length === 0) {
      ptSavedStatsBar.textContent = '0 nokta • Hat: 0.00 m';
    } else if (pts.length === 1) {
      ptSavedStatsBar.textContent = '1 nokta kayıtlı';
    } else {
      const pathLen = cad.calcLength(pts, false);
      if (pts.length >= 3) {
        const closedArea = cad.calcArea(pts);
        const perim = cad.calcPerimeter(pts);
        ptSavedStatsBar.textContent = `${pts.length} nokta • Hat: ${pathLen.toFixed(2)} m • Kapalı: ${closedArea.toFixed(2)} m² (${perim.toFixed(2)} m)`;
      } else {
        ptSavedStatsBar.textContent = `${pts.length} nokta • Mesafe: ${pathLen.toFixed(2)} m`;
      }
    }
  }

  ptSavedListBody.innerHTML = '';
  if (pts.length === 0) {
    ptSavedListBody.innerHTML = `<div class="point-empty-state">
      Henüz kayıtlı nokta yok.<br><br>
      Yukarıdan <b>Y-X</b> koordinatı girebilir, <b>📥 İçe Aktar</b> ile <b>.NCN / .TXT / .CSV</b> yükleyebilir,<br>
      ya da haritada bir çizgi/parsel seçip <b>📍 Nokta Üret</b> butonunu kullanabilirsiniz.
    </div>`;
    return;
  }

  const q = (ptSavedSearch ? ptSavedSearch.value : '').trim().toLowerCase();
  const sortBy = ptSavedSort ? ptSavedSort.value : 'order';

  let rows = pts.map((p, idx) => ({
    idx,
    p,
    name: p.name || `N${idx + 1}`,
    z: Number.isFinite(p.z) ? p.z : 0,
    note: p.note || ''
  }));

  if (q) {
    rows = rows.filter(r =>
      r.name.toLowerCase().includes(q) ||
      r.note.toLowerCase().includes(q) ||
      r.p.x.toFixed(3).includes(q) ||
      r.p.y.toFixed(3).includes(q)
    );
  }

  if (sortBy === 'name') {
    rows.sort((a, b) => a.name.localeCompare(b.name, 'tr', { numeric: true }));
  } else if (sortBy === 'y') {
    rows.sort((a, b) => a.p.x - b.p.x);
  } else if (sortBy === 'x') {
    rows.sort((a, b) => a.p.y - b.p.y);
  }

  if (rows.length === 0) {
    ptSavedListBody.innerHTML = `<div class="point-empty-state">Arama kriterine uyan nokta bulunamadı.</div>`;
    return;
  }

  const frag = document.createDocumentFragment();
  rows.forEach(r => {
    const card = document.createElement('div');
    card.className = 'point-row-card';
    const zText = Math.abs(r.z) > 0.0001 ? ` <span class="coord-k">Z:</span>${r.z.toFixed(2)}` : '';
    const noteHtml = r.note ? `<span class="point-note-tag" title="${escapeHtml(r.note)}">${escapeHtml(r.note)}</span>` : '';

    card.innerHTML = `
      <div class="point-row-main">
        <div class="point-row-head">
          <span class="point-name-badge">${escapeHtml(r.name)}</span>
          ${noteHtml}
        </div>
        <div class="point-row-coords">
          <span class="coord-k">Y:</span>${r.p.x.toFixed(3)} &nbsp;<span class="coord-k">X:</span>${r.p.y.toFixed(3)}${zText}
        </div>
      </div>
      <div class="point-row-actions">
        <button class="pt-row-btn" data-act="zoom" title="Haritada bu noktaya odaklan">${CAD_ICONS.target}</button>
        <button class="pt-row-btn" data-act="edit" title="Nokta adı ve koordinatlarını düzenle">${CAD_ICONS.edit}</button>
        <button class="pt-row-btn danger" data-act="del" title="Bu noktayı sil">${CAD_ICONS.trash}</button>
      </div>
    `;

    card.onclick = () => {
      cad.zoomToSavedPoint(r.idx);
      hudSelection.textContent = `🎯 ${r.name} • Y (Sağa): ${r.p.x.toFixed(3)} • X (Yukarı): ${r.p.y.toFixed(3)}`;
    };

    card.querySelector('[data-act="zoom"]').onclick = (ev) => {
      ev.stopPropagation();
      cad.zoomToSavedPoint(r.idx);
      hudSelection.textContent = `🎯 ${r.name} • Y (Sağa): ${r.p.x.toFixed(3)} • X (Yukarı): ${r.p.y.toFixed(3)}`;
    };

    card.querySelector('[data-act="edit"]').onclick = (ev) => {
      ev.stopPropagation();
      openEditPointModal(r.idx);
    };

    card.querySelector('[data-act="del"]').onclick = (ev) => {
      ev.stopPropagation();
      cad.removeSavedPoint(r.idx);
      hudSelection.textContent = `${r.name} nokta listesinden silindi`;
    };

    frag.appendChild(card);
  });

  ptSavedListBody.appendChild(frag);
}

function renderDrawingPointsTab() {
  if (!ptDrawListBody) return;
  const allPts = cad.getDrawingPoints('ALL');

  // Tabaka filtresi seçeneklerini güncelle
  if (ptDrawLayerFilter) {
    const prevVal = ptDrawLayerFilter.value || 'ALL';
    const layerMap = new Map();
    for (let i = 0; i < allPts.length; i++) {
      const l = allPts[i].layer;
      layerMap.set(l, (layerMap.get(l) || 0) + 1);
    }
    ptDrawLayerFilter.innerHTML = `<option value="ALL">Tüm Tabakalar (${allPts.length} nokta)</option>`;
    for (const [lIdx, cnt] of layerMap.entries()) {
      const opt = document.createElement('option');
      opt.value = String(lIdx);
      opt.textContent = `[${lIdx}] ${cad.layerName(lIdx)} (${cnt})`;
      if (String(lIdx) === prevVal) opt.selected = true;
      ptDrawLayerFilter.appendChild(opt);
    }
  }

  const selLayer = ptDrawLayerFilter ? ptDrawLayerFilter.value : 'ALL';
  const q = (ptDrawSearch ? ptDrawSearch.value : '').trim().toLowerCase();

  let filtered = (selLayer === 'ALL') ? allPts : allPts.filter(p => String(p.layer) === selLayer);
  if (q) {
    filtered = filtered.filter(p =>
      p.name.toLowerCase().includes(q) ||
      p.layerName.toLowerCase().includes(q) ||
      p.x.toFixed(3).includes(q) ||
      p.y.toFixed(3).includes(q)
    );
  }

  const MAX_RENDER = 250;
  if (ptDrawStatsBar) {
    ptDrawStatsBar.textContent = filtered.length > MAX_RENDER
      ? `${filtered.length.toLocaleString('tr-TR')} çizim noktası (ilk ${MAX_RENDER} gösteriliyor — aratarak daraltın)`
      : `Çizimde ${filtered.length.toLocaleString('tr-TR')} nokta objesi bulundu`;
  }

  ptDrawListBody.innerHTML = '';
  if (filtered.length === 0) {
    ptDrawListBody.innerHTML = `<div class="point-empty-state">Bu filtrede çizim noktası (Point) bulunamadı.</div>`;
    return;
  }

  const frag = document.createDocumentFragment();
  const limit = Math.min(filtered.length, MAX_RENDER);
  for (let i = 0; i < limit; i++) {
    const p = filtered[i];
    const card = document.createElement('div');
    card.className = 'point-row-card';
    card.style.borderLeftColor = p.color || '#0284c7';
    const zText = Math.abs(p.z) > 0.0001 ? ` <span class="coord-k">Z:</span>${p.z.toFixed(2)}` : '';
    card.innerHTML = `
      <div class="point-row-main">
        <div class="point-row-head">
          <span class="point-name-badge">${escapeHtml(p.name)}</span>
          <span class="point-note-tag">${escapeHtml(p.layerName)}</span>
        </div>
        <div class="point-row-coords">
          <span class="coord-k">Y:</span>${p.x.toFixed(3)} &nbsp;<span class="coord-k">X:</span>${p.y.toFixed(3)}${zText}
        </div>
      </div>
      <div class="point-row-actions">
        <button class="pt-row-btn" data-act="zoom" title="Bu çizim noktasına odaklan">${CAD_ICONS.target}</button>
        <button class="pt-row-btn" data-act="add" title="Kayıtlı nokta listesine ekle">${CAD_ICONS.plus}</button>
      </div>
    `;

    card.onclick = () => {
      cad.zoomToCoordinate(p.x, p.y, null, p.name);
      hudSelection.textContent = `🎯 ${p.name} [${p.layerName}] • Y: ${p.x.toFixed(3)} • X: ${p.y.toFixed(3)}`;
    };
    card.querySelector('[data-act="zoom"]').onclick = (ev) => {
      ev.stopPropagation();
      cad.zoomToCoordinate(p.x, p.y, null, p.name);
    };
    card.querySelector('[data-act="add"]').onclick = (ev) => {
      ev.stopPropagation();
      cad.addSavedPoint(p.x, p.y, p.z, p.name, p.layerName);
      hudSelection.textContent = `✔ "${p.name}" kayıtlı nokta listesine eklendi`;
    };
    frag.appendChild(card);
  }
  ptDrawListBody.appendChild(frag);
}

// Tek Nokta Düzenleme Penceresi
function openEditPointModal(index) {
  const p = cad.savedPoints[index];
  if (!p) return;
  const wrap = document.createElement('div');
  wrap.className = 'tkgm-form-container';
  wrap.innerHTML = `
    <div class="tkgm-row">
      <div class="tkgm-col">
        <label>Nokta Adı</label>
        <input id="editPtName" type="text" class="tkgm-input" value="${escapeHtml(p.name || `N${index + 1}`)}" />
      </div>
      <div class="tkgm-col">
        <label>Z (Kot)</label>
        <input id="editPtZ" type="number" step="any" class="tkgm-input" value="${Number.isFinite(p.z) ? p.z : 0}" />
      </div>
    </div>
    <div class="tkgm-row">
      <div class="tkgm-col">
        <label>Y (Sağa / Easting)</label>
        <input id="editPtY" type="number" step="any" class="tkgm-input" value="${p.x.toFixed(3)}" />
      </div>
      <div class="tkgm-col">
        <label>X (Yukarı / Northing)</label>
        <input id="editPtX" type="number" step="any" class="tkgm-input" value="${p.y.toFixed(3)}" />
      </div>
    </div>
    <div class="tkgm-col">
      <label>Açıklama / Not</label>
      <input id="editPtNote" type="text" class="tkgm-input" value="${escapeHtml(p.note || '')}" placeholder="Örn: Parsel köşesi, poligon noktası..." />
    </div>
  `;

  const btnCancel = document.createElement('button');
  btnCancel.className = 'modal-btn';
  btnCancel.textContent = 'İPTAL';
  btnCancel.onclick = closeModal;

  const btnSave = document.createElement('button');
  btnSave.className = 'modal-btn primary';
  btnSave.textContent = 'KAYDET';
  btnSave.onclick = () => {
    const nx = parseFloat(wrap.querySelector('#editPtY').value);
    const ny = parseFloat(wrap.querySelector('#editPtX').value);
    const nz = parseFloat(wrap.querySelector('#editPtZ').value) || 0;
    const nm = wrap.querySelector('#editPtName').value.trim();
    const nt = wrap.querySelector('#editPtNote').value.trim();
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) return;
    cad.updateSavedPoint(index, { name: nm, x: nx, y: ny, z: nz, note: nt });
    closeModal();
    cad.zoomToSavedPoint(index);
    hudSelection.textContent = `✔ ${nm || `N${index + 1}`} güncellendi (Y: ${nx.toFixed(3)}, X: ${ny.toFixed(3)})`;
  };

  showModal(`Nokta Düzenle (${p.name || `N${index + 1}`})`, wrap, null, [btnCancel, btnSave]);
}

// Toplu Nokta İçe Aktarma Penceresi (NCN / TXT / CSV veya Panodan Yapıştır)
function openImportPointsModal() {
  const wrap = document.createElement('div');
  wrap.className = 'tkgm-form-container';
  wrap.innerHTML = `
    <div style="font-size:12px; color:#334155; background:#f0f9ff; border:1px solid #bae6fd; padding:8px 10px; border-radius:4px; line-height:1.45;">
      <b>Desteklenen Formatlar:</b> Netcad <b>.NCN</b>, <b>.TXT</b>, <b>.CSV</b><br>
      <span style="font-family:monospace; font-size:11px; color:#0369a1;">N1  500123.450  4201234.560  1015.20</span> veya <span style="font-family:monospace; font-size:11px; color:#0369a1;">Y;X</span>
    </div>
    <div style="display:flex; gap:8px; align-items:center;">
      <button type="button" id="btnPickPtFile" class="modal-btn" style="flex:0 0 auto;">📂 Dosyadan Seç (.NCN/.TXT/.CSV)</button>
      <span id="impPtFileLabel" style="font-size:11.5px; color:#64748b; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">Dosya seçilmedi (veya aşağıya yapıştırın)</span>
    </div>
    <textarea id="impPtTextarea" rows="7" placeholder="Koordinat satırlarını buraya yapıştırın...&#10;Örn:&#10;P1 500100.000 4200100.000 0&#10;P2 500125.500 4200100.000 0" style="width:100%; font-family:monospace; font-size:12px; padding:8px; border:1px solid #cbd5e1; border-radius:4px; resize:vertical;"></textarea>
    <div class="tkgm-row">
      <div class="tkgm-col">
        <label>Hedef Tabaka Adı</label>
        <input id="impPtLayerName" type="text" class="tkgm-input" value="ITHAL_NOKTALAR" />
      </div>
      <div class="tkgm-col" style="justify-content:flex-end;">
        <label style="display:flex; align-items:center; gap:6px; cursor:pointer; text-transform:none; font-size:12px; color:#0f172a; padding-bottom:6px;">
          <input id="impPtToDraw" type="checkbox" checked /> Çizime de Point olarak ekle
        </label>
      </div>
    </div>
    <div id="impPtPreview" style="font-size:11.5px; font-weight:700; color:#0369a1;">0 geçerli nokta algılandı</div>
  `;

  const ta = wrap.querySelector('#impPtTextarea');
  const prev = wrap.querySelector('#impPtPreview');
  const fileLbl = wrap.querySelector('#impPtFileLabel');
  const btnPick = wrap.querySelector('#btnPickPtFile');

  const updateParsePreview = () => {
    const parsed = cad.parseCoordinateText(ta.value, 'N');
    prev.textContent = parsed.length > 0
      ? `✨ ${parsed.length} geçerli nokta algılandı (İlk: ${parsed[0].name} → Y:${parsed[0].x.toFixed(3)}, X:${parsed[0].y.toFixed(3)})`
      : '0 geçerli nokta algılandı';
  };
  ta.oninput = updateParsePreview;

  btnPick.onclick = () => {
    if (!pointFileInput) return;
    pointFileInput.value = '';
    pointFileInput.onchange = (ev) => {
      const f = ev.target.files && ev.target.files[0];
      if (!f) return;
      fileLbl.textContent = f.name;
      const reader = new FileReader();
      reader.onload = () => {
        ta.value = String(reader.result || '');
        updateParsePreview();
      };
      reader.readAsText(f, 'utf-8');
    };
    pointFileInput.click();
  };

  const btnCancel = document.createElement('button');
  btnCancel.className = 'modal-btn';
  btnCancel.textContent = 'VAZGEÇ';
  btnCancel.onclick = closeModal;

  const btnImport = document.createElement('button');
  btnImport.className = 'modal-btn primary';
  btnImport.textContent = '📥 İÇE AKTAR';
  btnImport.onclick = () => {
    const parsed = cad.parseCoordinateText(ta.value, 'N');
    if (parsed.length === 0) {
      prev.style.color = '#dc2626';
      prev.textContent = 'Geçerli koordinat satırı bulunamadı! (Biçim: Ad Y X [Z])';
      return;
    }
    const addDraw = wrap.querySelector('#impPtToDraw').checked;
    const layerName = wrap.querySelector('#impPtLayerName').value.trim() || 'ITHAL_NOKTALAR';
    const res = cad.importPointsToSaved(parsed, { addToDrawing: addDraw, layerName });
    closeModal();
    if (addDraw) {
      setPointNamesVisible(true, true);
      if (!cad.showBalastro) setBalastroVisible(true, true);
      renderLayersList();
    }
    if (cad.savedPoints.length > 0) {
      cad.fitToScreen(true);
    }
    togglePointListPanel(true);
    setActivePointTab('saved');
    hudSelection.textContent = `✔ ${res.addedSaved} nokta listeye, ${res.addedDrawing} nokta "${res.layerName}" tabakasına aktarıldı`;
  };

  showModal("Toplu Nokta İçe Aktar (NCN / TXT / CSV)", wrap, null, [btnCancel, btnImport]);
}

// Yeniden Numaralandırma Penceresi
function openRenumberPointsModal() {
  if (!cad.savedPoints || cad.savedPoints.length === 0) return;
  const wrap = document.createElement('div');
  wrap.className = 'tkgm-form-container';
  wrap.innerHTML = `
    <div class="tkgm-row">
      <div class="tkgm-col">
        <label>Ön Ek (Prefix)</label>
        <input id="renumPrefix" type="text" class="tkgm-input" value="N" maxlength="8" />
      </div>
      <div class="tkgm-col">
        <label>Başlangıç Numarası</label>
        <input id="renumStart" type="number" min="1" step="1" class="tkgm-input" value="1" />
      </div>
    </div>
    <div style="font-size:12px; color:#64748b;">Listedeki <b>${cad.savedPoints.length}</b> nokta sırasıyla yeniden adlandırılacaktır.</div>
  `;

  const btnCancel = document.createElement('button');
  btnCancel.className = 'modal-btn';
  btnCancel.textContent = 'İPTAL';
  btnCancel.onclick = closeModal;

  const btnOk = document.createElement('button');
  btnOk.className = 'modal-btn primary';
  btnOk.textContent = 'NUMARALANDIR';
  btnOk.onclick = () => {
    const pref = wrap.querySelector('#renumPrefix').value.trim() || 'N';
    const startNo = parseInt(wrap.querySelector('#renumStart').value, 10) || 1;
    const cnt = cad.renumberSavedPoints(pref, startNo);
    closeModal();
    hudSelection.textContent = `✔ ${cnt} nokta ${pref}${startNo}–${pref}${startNo + cnt - 1} olarak numaralandırıldı`;
  };

  showModal("Noktaları Yeniden Numaralandır", wrap, null, [btnCancel, btnOk]);
}

// Hızlı Ekle İşleyicisi
function handleQuickAddPoint() {
  const yVal = parseFloat(ptAddY ? ptAddY.value : '');
  const xVal = parseFloat(ptAddX ? ptAddX.value : '');
  if (!Number.isFinite(yVal) || !Number.isFinite(xVal)) {
    if (ptAddY && !Number.isFinite(yVal)) ptAddY.focus();
    else if (ptAddX) ptAddX.focus();
    hudSelection.textContent = 'Lütfen geçerli Y (Sağa) ve X (Yukarı) koordinatları girin';
    return;
  }
  const zVal = parseFloat(ptAddZ ? ptAddZ.value : '') || 0;
  const nameVal = ptAddName ? ptAddName.value.trim() : '';
  const noteVal = ptAddNote ? ptAddNote.value.trim() : '';
  const newLen = cad.addSavedPoint(yVal, xVal, zVal, nameVal, noteVal);
  if (newLen > 0) {
    cad.zoomToSavedPoint(newLen - 1);
    const added = cad.savedPoints[newLen - 1];
    hudSelection.textContent = `✔ ${added.name} eklendi • Y: ${added.x.toFixed(3)} • X: ${added.y.toFixed(3)}`;
    if (ptAddName) ptAddName.value = '';
    if (ptAddY) ptAddY.value = '';
    if (ptAddX) ptAddX.value = '';
    if (ptAddZ) ptAddZ.value = '';
    if (ptAddNote) ptAddNote.value = '';
    if (ptAddY) ptAddY.focus();
  }
}

// Panel ve Buton Bağlantıları
cad.onSavedPointsChanged = () => {
  refreshPointListIfOpen();
};

if (qBtnPoints) qBtnPoints.onclick = () => togglePointListPanel();
if (btnClosePointPanel) btnClosePointPanel.onclick = () => togglePointListPanel(false);
if (btnPtPanelImport) btnPtPanelImport.onclick = () => openImportPointsModal();
if (tabPtsSaved) tabPtsSaved.onclick = () => setActivePointTab('saved');
if (tabPtsDrawing) tabPtsDrawing.onclick = () => setActivePointTab('drawing');
if (btnPtQuickAdd) btnPtQuickAdd.onclick = handleQuickAddPoint;
[ptAddName, ptAddY, ptAddX, ptAddZ, ptAddNote].forEach(el => {
  if (el) el.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      handleQuickAddPoint();
    }
  });
});

if (ptSavedSearch) ptSavedSearch.oninput = () => renderSavedPointsTab();
if (ptSavedSort) ptSavedSort.onchange = () => renderSavedPointsTab();
if (btnPtRenumber) btnPtRenumber.onclick = () => openRenumberPointsModal();
if (btnPtClearAll) {
  btnPtClearAll.onclick = () => {
    if (!cad.savedPoints || cad.savedPoints.length === 0) return;
    const btnCancel = document.createElement('button');
    btnCancel.className = 'modal-btn';
    btnCancel.textContent = 'VAZGEÇ';
    btnCancel.onclick = closeModal;
    const btnDel = document.createElement('button');
    btnDel.className = 'modal-btn';
    btnDel.style.backgroundColor = '#dc2626';
    btnDel.style.color = '#ffffff';
    btnDel.textContent = 'TÜMÜNÜ SİL';
    btnDel.onclick = () => {
      cad.clearSavedPoints();
      closeModal();
      hudSelection.textContent = 'Kayıtlı nokta listesi temizlendi';
    };
    showModal('Nokta Listesini Temizle', `${cad.savedPoints.length} kayıtlı noktanın tamamı silinsin mi?`, null, [btnCancel, btnDel]);
  };
}

if (ptDrawLayerFilter) ptDrawLayerFilter.onchange = () => renderDrawingPointsTab();
if (ptDrawSearch) ptDrawSearch.oninput = () => renderDrawingPointsTab();
if (btnPtTransferDrawing) {
  btnPtTransferDrawing.onclick = () => {
    const selLayer = ptDrawLayerFilter ? ptDrawLayerFilter.value : 'ALL';
    const res = cad.importDrawingPointsToSaved(selLayer);
    if (res.added > 0) {
      setActivePointTab('saved');
      hudSelection.textContent = `✔ Çizimden ${res.added} nokta Kayıtlı Nokta Listesine aktarıldı`;
    } else {
      hudSelection.textContent = 'Aktarılacak yeni çizim noktası bulunamadı (tümü zaten listede)';
    }
  };
}

if (btnPtMakePolyline) {
  btnPtMakePolyline.onclick = () => {
    const res = cad.createEntityFromSavedPoints('Polyline', 'NOKTADAN_CIZGI');
    if (!res.success) {
      showModal('Uyarı', escapeHtml(res.error));
      return;
    }
    renderLayersList();
    hudSelection.textContent = `〰 ${res.count} noktadan çizgi oluşturuldu (${res.length.toFixed(2)} m • Tabaka: ${res.layerName})`;
  };
}

if (btnPtMakePolygon) {
  btnPtMakePolygon.onclick = () => {
    const res = cad.createEntityFromSavedPoints('Polygon', 'NOKTADAN_ALAN');
    if (!res.success) {
      showModal('Uyarı', escapeHtml(res.error));
      return;
    }
    renderLayersList();
    hudSelection.textContent = `⬟ ${res.count} noktadan kapalı alan oluşturuldu (Alan: ${res.area.toFixed(2)} m² • Çevre: ${res.length.toFixed(2)} m)`;
  };
}

if (btnPtPushToDrawing) {
  btnPtPushToDrawing.onclick = () => {
    const res = cad.pushSavedPointsToDrawingLayer('NOKTA_LISTESI');
    if (!res.success) {
      showModal('Uyarı', escapeHtml(res.error));
      return;
    }
    setPointNamesVisible(true, true);
    if (!cad.showBalastro) setBalastroVisible(true, true);
    renderLayersList();
    hudSelection.textContent = `📌 ${res.added} nokta çizime "${res.layerName}" tabakası olarak eklendi`;
  };
}

function downloadTextBlob(content, filename, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

if (btnPtExportNcn) {
  btnPtExportNcn.onclick = () => {
    if (!cad.savedPoints || cad.savedPoints.length === 0) {
      hudSelection.textContent = 'Dışa aktarılacak kayıtlı nokta yok';
      return;
    }
    const baseName = currentLoadedFileName ? currentLoadedFileName.replace(/\.ncz$/i, '') : 'EsoCAD';
    downloadTextBlob(cad.exportSavedPointsToNcn(), `${baseName}_noktalar.ncn`);
    hudSelection.textContent = `📄 ${cad.savedPoints.length} nokta Netcad .NCN olarak indirildi`;
  };
}

if (btnPtExportCsv) {
  btnPtExportCsv.onclick = () => {
    if (!cad.savedPoints || cad.savedPoints.length === 0) {
      hudSelection.textContent = 'Dışa aktarılacak kayıtlı nokta yok';
      return;
    }
    const baseName = currentLoadedFileName ? currentLoadedFileName.replace(/\.ncz$/i, '') : 'EsoCAD';
    downloadTextBlob(cad.exportSavedPointsToCsv(), `${baseName}_noktalar.csv`, 'text/csv;charset=utf-8');
    hudSelection.textContent = `📊 ${cad.savedPoints.length} nokta Excel .CSV olarak indirildi`;
  };
}

if (btnPtExportDxf) {
  btnPtExportDxf.onclick = () => {
    if (!cad.savedPoints || cad.savedPoints.length === 0) {
      hudSelection.textContent = 'Dışa aktarılacak kayıtlı nokta yok';
      return;
    }
    const ptEntities = cad.savedPoints.map((p, idx) => ({
      kind: 'Point',
      layer: 0,
      points: [{ x: p.x, y: p.y, z: p.z || 0 }],
      text: p.name || `N${idx + 1}`
    }));
    const dxf = exportEntitiesToDxf(ptEntities, ['NOKTA_LISTESI'], ['rgb(2,132,199)']);
    const baseName = currentLoadedFileName ? currentLoadedFileName.replace(/\.ncz$/i, '') : 'EsoCAD';
    downloadTextBlob(dxf, `${baseName}_noktalar.dxf`, 'application/dxf;charset=utf-8');
    hudSelection.textContent = `📐 ${cad.savedPoints.length} nokta AutoCAD .DXF olarak indirildi`;
  };
}

if (btnPtCopyAll) {
  btnPtCopyAll.onclick = () => {
    if (!cad.savedPoints || cad.savedPoints.length === 0) {
      hudSelection.textContent = 'Kopyalanacak kayıtlı nokta yok';
      return;
    }
    const lines = ['SIRA\tNOKTA_ADI\tY (Sağa)\tX (Yukarı)\tZ (Kot)\tACIKLAMA'];
    cad.savedPoints.forEach((p, idx) => {
      lines.push(`${idx + 1}\t${p.name || `N${idx + 1}`}\t${p.x.toFixed(3)}\t${p.y.toFixed(3)}\t${(p.z || 0).toFixed(3)}\t${p.note || ''}`);
    });
    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      hudSelection.textContent = `✔ ${cad.savedPoints.length} nokta koordinatı panoya kopyalandı!`;
    }).catch(() => {});
  };
}

document.getElementById('btnPointList').onclick = () => {
  togglePointListPanel(true);
};

// Export Google Earth KML
// AutoCAD DXF (R2000) Dışa Aktarma
const btnExportDxf = document.getElementById('btnExportDxf');
if (btnExportDxf) {
  btnExportDxf.onclick = () => {
    if (cad.entities.length === 0) {
      showModal("Bilgi", "Dışa aktarılacak çizim geometrisi bulunamadı.");
      return;
    }
    const dxfContent = exportEntitiesToDxf(cad.entities, cad.layers, cad.layerColors);
    const blob = new Blob([dxfContent], { type: 'application/dxf;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const baseName = currentLoadedFileName ? currentLoadedFileName.replace(/\.ncz$/i, "") : "EsoCAD_Proje";
    a.download = `${baseName}_cad.dxf`;
    a.click();
    URL.revokeObjectURL(url);
    hudSelection.textContent = `AutoCAD DXF (${cad.entities.length.toLocaleString()} obje, ${cad.layers.length} tabaka) başarıyla indirildi`;
  };
}

// Excel / CSV Koordinat Cetveli (Y-X-Z) Dışa Aktarma
const btnExportCsv = document.getElementById('btnExportCsv');
if (btnExportCsv) {
  btnExportCsv.onclick = () => {
    if (cad.entities.length === 0) {
      showModal("Bilgi", "Dışa aktarılacak koordinat verisi bulunamadı.");
      return;
    }
    const csvContent = exportEntitiesToCsv(cad.entities, cad.layers);
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const baseName = currentLoadedFileName ? currentLoadedFileName.replace(/\.ncz$/i, "") : "EsoCAD_Proje";
    a.download = `${baseName}_koordinat_cetveli.csv`;
    a.click();
    URL.revokeObjectURL(url);
    hudSelection.textContent = "Excel / CSV Koordinat Cetveli (Y-X-Z) başarıyla indirildi";
  };
}

// Kapanmayan Parselleri Bul (Açık Uç Avcısı)
const btnFindOpenPolygons = document.getElementById('btnFindOpenPolygons');
if (btnFindOpenPolygons) {
  btnFindOpenPolygons.onclick = () => {
    if (cad.entities.length === 0) {
      showModal("Bilgi", "Lütfen önce bir NCZ dosyası açınız.");
      return;
    }
    const errCount = cad.findOpenPolygons();
    if (errCount > 0) {
      hudSelection.textContent = `🔍 ${errCount} adet kapanmayan açık uç tespit edildi (Haritada kırmızı işaretlendi)`;
    } else {
      hudSelection.textContent = "Tebrikler! Çizimde açık kalmış parsel ucu bulunamadı (Topoloji temiz).";
    }
  };
}

const btnClearTopologyErrors = document.getElementById('btnClearTopologyErrors');
if (btnClearTopologyErrors) {
  btnClearTopologyErrors.onclick = () => {
    cad.clearTopologyErrors();
    hudSelection.textContent = "Topoloji hata işaretleri temizlendi";
  };
}

// Nokta Kot Değerleri (Z) Aç / Kapat
const btnToggleElevations = document.getElementById('btnToggleElevations');
const elevStatusLabel = document.getElementById('elevStatusLabel');
if (btnToggleElevations) {
  btnToggleElevations.onclick = () => {
    const on = cad.toggleElevations();
    if (elevStatusLabel) elevStatusLabel.textContent = on ? "Açık" : "Gizli";
    hudSelection.textContent = on ? "Nokta Z kot değerleri çizime yansıtıldı" : "Nokta Z kot değerleri gizlendi";
  };
}

// CAD Teması Değiştir (Beyaz & Turuncu / Koyu Gece)
const btnToggleTheme = document.getElementById('btnToggleTheme');
const themeStatusLabel = document.getElementById('themeStatusLabel');
if (btnToggleTheme) {
  btnToggleTheme.onclick = () => {
    const t = cad.toggleTheme();
    if (themeStatusLabel) {
      themeStatusLabel.textContent = (t === "dark") ? "CAD Teması: Koyu (Gece)" : "CAD Teması: Beyaz (Açık)";
    }
    hudSelection.textContent = (t === "dark") ? "Koyu CAD teması aktif edildi" : "Açık (Beyaz) CAD teması aktif edildi";
  };
}

const btnExportKml = document.getElementById('btnExportKml');
if (btnExportKml) {
  btnExportKml.onclick = () => {
    const kml = cad.exportKML();
    if (!kml) return;
    const blob = new Blob([kml], { type: 'application/vnd.google-earth.kml+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `proje_${cad.projection || 'kml'}.kml`;
    a.click();
    URL.revokeObjectURL(url);
    hudSelection.textContent = "Google Earth KML dosyası başarıyla indirildi";
  };
}

// Export GeoJSON
const btnExportGeoJson = document.getElementById('btnExportGeoJson');
if (btnExportGeoJson) {
  btnExportGeoJson.onclick = () => {
    const geojson = cad.exportGeoJSON();
    if (!geojson) return;
    const blob = new Blob([geojson], { type: 'application/geo+json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `proje_${cad.projection || 'geojson'}.geojson`;
    a.click();
    URL.revokeObjectURL(url);
    hudSelection.textContent = "GeoJSON CBS dosyası başarıyla indirildi";
  };
}

document.getElementById('btnPointClear').onclick = () => {
  if (cad.savedPoints.length === 0) {
    showModal("Bilgi", "Kayıtlı nokta yok.");
    return;
  }
  const btnCancel = document.createElement('button');
  btnCancel.className = 'modal-btn';
  btnCancel.textContent = 'VAZGEÇ';
  btnCancel.onclick = closeModal;

  const btnDel = document.createElement('button');
  btnDel.className = 'modal-btn';
  btnDel.style.backgroundColor = '#da3633';
  btnDel.textContent = 'SİL';
  btnDel.onclick = () => {
    cad.clearSavedPoints();
    closeModal();
    hudSelection.textContent = "Nokta listesi temizlendi";
  };

  showModal("Noktaları Temizle", `${cad.savedPoints.length} kayıtlı noktanın tamamı silinsin mi?`, null, [btnCancel, btnDel]);
};

// Ready state
window.addEventListener('DOMContentLoaded', () => {
  fileInfo.textContent = "Dosya bekleniyor... ('Aç' butonunu kullanın veya NCZ sürükleyin)";
  hudSelection.textContent = "Hazır • Lütfen dosya açınız";

  // Kayıtlı TKGM parsellerini kontrol et ve geri yükle
  updateSavedParcelsBadge();
  const restored = restoreAllStoredParcelsToMap(false);
  if (restored > 0) {
    hudSelection.textContent = `Hazır • ${restored} kayıtlı TKGM parseli haritaya yüklendi`;
  }
});

// ========================================================
// Alt Şerit (Bottombar) & Seçim Menüsü Sistemi
// ========================================================
const bBtnMenuSelect = document.getElementById('bBtnMenuSelect');
const menuBottomSelect = document.getElementById('menu-bottom-select');

if (bBtnMenuSelect && menuBottomSelect) {
  bBtnMenuSelect.onclick = (e) => {
    e.stopPropagation();
    const isOpen = menuBottomSelect.classList.toggle('show');
    bBtnMenuSelect.classList.toggle('open', isOpen);
  };
}

// Menü dışına tıklanınca bottom dropup'ı kapat
window.addEventListener('click', (e) => {
  if (menuBottomSelect && !e.target.closest('#appBottombar')) {
    menuBottomSelect.classList.remove('show');
    if (bBtnMenuSelect) bBtnMenuSelect.classList.remove('open');
  }
});

// Canlı CAD Koordinat Gösterimi (Y: Easting / Sağa, X: Northing / Yukarı)
const valCoordY = document.getElementById('valCoordY');
const valCoordX = document.getElementById('valCoordX');

cad.onCoordUpdate = ({ zoom, x, y, wgs }) => {
  if (valCoordY && valCoordX) {
    if (x !== null && y !== null) {
      valCoordY.textContent = x.toLocaleString('tr-TR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
      valCoordX.textContent = y.toLocaleString('tr-TR', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
    } else {
      valCoordY.textContent = '---';
      valCoordX.textContent = '---';
    }
  }
  if (hudNav) {
    hudNav.textContent = zoom.toFixed(2) + 'x';
  }
};

// Alt Şerit Hızlı Seçim Butonları
const bBtnSelectMode = document.getElementById('bBtnSelectMode');
const bBtnBoxSelect = document.getElementById('bBtnBoxSelect');
const bBtnSelectAll = document.getElementById('bBtnSelectAll');
const bBtnClearSelect = document.getElementById('bBtnClearSelect');
const bBtnZoomSelected = document.getElementById('bBtnZoomSelected');

function setBottomSelectActive(activeBtn) {
  [bBtnSelectMode, bBtnBoxSelect].forEach(btn => {
    if (btn) btn.classList.remove('active');
  });
  if (activeBtn) activeBtn.classList.add('active');
}

if (bBtnSelectMode) {
  bBtnSelectMode.onclick = () => {
    cad.cancelBoxSelect();
    cad.setQueryMode(cad.QueryMode.SELECT);
    setActiveModeBtn(document.getElementById('btnQuerySelect'));
    hudSelection.textContent = "SEÇİM MODU (El İmleci Aktif) • Obje veya parsele tıklayarak seçin";
  };
}

if (bBtnBoxSelect) {
  bBtnBoxSelect.onclick = () => {
    cad.startBoxSelect();
    setBottomSelectActive(bBtnBoxSelect);
  };
}

if (bBtnSelectAll) {
  bBtnSelectAll.onclick = () => {
    const total = cad.selectAll();
    if (total > 0) {
      hudSelection.textContent = `Tüm Geometriler Seçildi • Toplam ${total.toLocaleString()} obje`;
    }
  };
}

if (bBtnClearSelect) {
  bBtnClearSelect.onclick = () => {
    cad.clearSelection();
    cad.cancelBoxSelect();
    setBottomSelectActive(bBtnSelectMode);
    hudSelection.textContent = "Seçim temizlendi";
  };
}

if (bBtnZoomSelected) {
  bBtnZoomSelected.onclick = () => {
    if (!cad.zoomToSelected()) {
      showModal("Bilgi", "Lütfen önce bir obje veya parsel seçin.");
    }
  };
}

// Alt Seçim Dropup Menüsü Eylemleri
const bMenuSingleSelect = document.getElementById('bMenuSingleSelect');
if (bMenuSingleSelect) {
  bMenuSingleSelect.onclick = () => {
    cad.cancelBoxSelect();
    cad.setQueryMode(cad.QueryMode.SELECT);
    setActiveModeBtn(document.getElementById('btnQuerySelect'));
    hudSelection.textContent = "SEÇİM MODU (El İmleci Aktif) • Obje veya parsele tıklayarak seçin";
    menuBottomSelect.classList.remove('show');
    if (bBtnMenuSelect) bBtnMenuSelect.classList.remove('open');
  };
}

const bMenuBoxSelect = document.getElementById('bMenuBoxSelect');
if (bMenuBoxSelect) {
  bMenuBoxSelect.onclick = () => {
    cad.startBoxSelect();
    setBottomSelectActive(bBtnBoxSelect);
    menuBottomSelect.classList.remove('show');
    if (bBtnMenuSelect) bBtnMenuSelect.classList.remove('open');
  };
}

const bMenuSelectAll = document.getElementById('bMenuSelectAll');
if (bMenuSelectAll) {
  bMenuSelectAll.onclick = () => {
    cad.selectAll();
    menuBottomSelect.classList.remove('show');
    if (bBtnMenuSelect) bBtnMenuSelect.classList.remove('open');
  };
}

const bMenuClearSelect = document.getElementById('bMenuClearSelect');
if (bMenuClearSelect) {
  bMenuClearSelect.onclick = () => {
    cad.clearSelection();
    cad.cancelBoxSelect();
    setBottomSelectActive(bBtnSelectMode);
    menuBottomSelect.classList.remove('show');
    if (bBtnMenuSelect) bBtnMenuSelect.classList.remove('open');
  };
}

const bMenuZoomSelected = document.getElementById('bMenuZoomSelected');
if (bMenuZoomSelected) {
  bMenuZoomSelected.onclick = () => {
    cad.zoomToSelected();
    menuBottomSelect.classList.remove('show');
    if (bBtnMenuSelect) bBtnMenuSelect.classList.remove('open');
  };
}

// Seçili Obje / Parsel Bilgilerini ve Koordinatlarını Panoya Kopyala
function copySelectedEntityInfo() {
  if (!cad.selected) {
    const text = hudSelection.textContent;
    if (text) {
      navigator.clipboard.writeText(text).then(() => {
        const prev = hudSelection.textContent;
        hudSelection.textContent = "✔ Bilgi Panoya Kopyalandı!";
        setTimeout(() => { hudSelection.textContent = prev; }, 1500);
      }).catch(() => {});
    }
    return;
  }

  const s = cad.selected;
  let lines = [];
  const layerName = cad.layerName(s.layer);
  lines.push(`TABAKA: ${layerName} | TİP: ${s.kind}`);

  if (s.points && s.points.length > 0) {
    const ep = cad.getEntityEndpoints(s);
    if (s.kind === "Polygon") {
      const area = cad.calcArea(s.points);
      const perim = cad.calcPerimeter(s.points);
      lines.push(`ALAN: ${area.toFixed(2)} m² | ÇEVRE: ${perim.toFixed(2)} m | KÖŞE SAYISI: ${s.points.length}`);
    } else if (ep && ep.isOpenLine) {
      lines.push(`UZUNLUK: ${ep.length.toFixed(2)} m | SEMT: ${ep.azimuthGon.toFixed(2)} gon`);
      lines.push(`BAŞLANGIÇ: Y (Sağa)=${ep.start.x.toFixed(3)}  X (Yukarı)=${ep.start.y.toFixed(3)}`);
      lines.push(`BİTİŞ:     Y (Sağa)=${ep.end.x.toFixed(3)}  X (Yukarı)=${ep.end.y.toFixed(3)}`);
    }

    const ptsToCopy = (s.kind === "Arc" && ep && ep.start && ep.end) ? [ep.start, ep.end] : s.points;
    lines.push("SIRA\tNOKTA_ADI\tY (Sağa)\tX (Yukarı)\tZ (Kot)");
    for (let i = 0; i < ptsToCopy.length; i++) {
      const pt = ptsToCopy[i];
      let pName = `P${i + 1}`;
      if (ptsToCopy.length === 1 && s.text) pName = s.text;
      else if (ep && ep.isOpenLine && i === 0) pName = "BASLANGIC";
      else if (ep && ep.isOpenLine && i === ptsToCopy.length - 1) pName = "BITIS";
      lines.push(`${i + 1}\t${pName}\t${pt.x.toFixed(3)}\t${pt.y.toFixed(3)}\t${(pt.z || 0).toFixed(3)}`);
    }
  }

  const payload = lines.join("\n");
  navigator.clipboard.writeText(payload).then(() => {
    const prev = hudSelection.textContent;
    hudSelection.textContent = `✔ Seçili Geometri Koordinatları Panoya Kopyalandı (${s.points ? s.points.length : 1} nokta)!`;
    setTimeout(() => { hudSelection.textContent = prev; }, 2000);
  }).catch(() => {
    showModal("Kopyalandı", `<textarea style="width:100%;height:150px;background:#15181e;color:#fff;border:1px solid #38455e;font-family:monospace;padding:8px;" readonly>${payload}</textarea>`);
  });
}

const bMenuCopyCoords = document.getElementById('bMenuCopyCoords');
if (bMenuCopyCoords) {
  bMenuCopyCoords.onclick = () => {
    copySelectedEntityInfo();
    menuBottomSelect.classList.remove('show');
    if (bBtnMenuSelect) bBtnMenuSelect.classList.remove('open');
  };
}

if (hudSelection) {
  hudSelection.style.cursor = "pointer";
  hudSelection.title = "Tıklayarak seçili bilgiyi / koordinatları panoya kopyalayabilirsiniz";
  hudSelection.onclick = () => copySelectedEntityInfo();
}

const bMenuSaveParcel = document.getElementById('bMenuSaveParcel');
if (bMenuSaveParcel) {
  bMenuSaveParcel.onclick = () => {
    if (cad.selected && cad.selected.kind === "Polygon") {
      saveParcelToStorage(cad.selected);
      updateSavedParcelsBadge();
      hudSelection.textContent = "Seçili parsel hafızaya kaydedildi";
    } else {
      showModal("Uyarı", "Lütfen önce bir kapalı parsel seçin.");
    }
    menuBottomSelect.classList.remove('show');
    if (bBtnMenuSelect) bBtnMenuSelect.classList.remove('open');
  };
}

const bMenuDeleteSelected = document.getElementById('bMenuDeleteSelected');
if (bMenuDeleteSelected) {
  bMenuDeleteSelected.onclick = () => {
    const res = cad.deleteSelectedEntities(true);
    if (res.success) {
      hudSelection.textContent = `🗑️ ${res.deletedCount} obje çizimden silindi (İşlem & Ölçüm → Geri Al ile döndürülebilir)`;
      showToast(`${res.deletedCount} obje silindi (Geri Al ile kurtarılabilir)`, 'info');
    } else {
      showToast("Silinecek bir obje seçili değil.", 'warning');
    }
    menuBottomSelect.classList.remove('show');
    if (bBtnMenuSelect) bBtnMenuSelect.classList.remove('open');
  };
}

const bMenuParcelTable = document.getElementById('bMenuParcelTable');
if (bMenuParcelTable) {
  bMenuParcelTable.onclick = () => {
    const tableData = cad.selectedParcelCornerTable();
    if (tableData) {
      const wrap = document.createElement('div');
      const pre = document.createElement('div');
      pre.className = 'mono-table';
      pre.textContent = tableData;
      wrap.appendChild(pre);
      showModal("Parsel Köşe • Kenar • Semt Tablosu", wrap);
    } else {
      showModal("Uyarı", "Lütfen önce bir kapalı parsel seçin.");
    }
    menuBottomSelect.classList.remove('show');
    if (bBtnMenuSelect) bBtnMenuSelect.classList.remove('open');
  };
}

const bMenuParcelLabels = document.getElementById('bMenuParcelLabels');
if (bMenuParcelLabels) {
  bMenuParcelLabels.onclick = () => {
    const n = cad.labelSelectedParcelEdges();
    if (n > 0) {
      hudSelection.textContent = `${n} kenar boyu çizime yazdırıldı`;
    } else {
      showModal("Uyarı", "Lütfen önce bir kapalı parsel seçin.");
    }
    menuBottomSelect.classList.remove('show');
    if (bBtnMenuSelect) bBtnMenuSelect.classList.remove('open');
  };
}

// Alt Şerit Hızlı Snap Butonu
const bBtnSnap = document.getElementById('bBtnSnap');
if (bBtnSnap) {
  bBtnSnap.onclick = () => {
    cad.snapEnabled = !cad.snapEnabled;
    bBtnSnap.classList.toggle('active', cad.snapEnabled);
    bBtnSnap.textContent = cad.snapEnabled ? 'SNAP' : 'SNAP: KAPALI';
    hudSelection.textContent = cad.snapEnabled ? "Snap motoru aktif" : "Snap motoru kapatıldı";
    if (btnCadToggleSnap) {
      btnCadToggleSnap.classList.toggle('active', cad.snapEnabled);
      snapStatusText.textContent = cad.snapEnabled ? "Snap Motoru: Açık" : "Snap Motoru: Kapalı";
    }
  };
}

// Alt Şerit Kuşbakışı (Minimap) Butonu
const bBtnMinimap = document.getElementById('bBtnMinimap');
if (bBtnMinimap) {
  bBtnMinimap.onclick = () => {
    toggleMinimapState(!cad.showMinimap);
    hudSelection.textContent = cad.showMinimap ? "Kuşbakışı minimap açıldı" : "Kuşbakışı minimap gizlendi";
  };
}

// Başlangıç Açılış Durumu (Doğrudan Türkiye Üzerinde Google Uydu Aktif; Yazılar ve Nokta Adları Kapalı)
if (projLabel) projLabel.textContent = "ITRF96 / TM33";
if (btnSatellite) btnSatellite.classList.add('active');
if (satStatusLabel) satStatusLabel.textContent = "Google Uydu: Açık";
setTextsVisible(false, true);
setPointNamesVisible(false, true);
setBalastroVisible(true, true);

// Açılışta tam Türkiye coğrafi sınırlarına odaklan
cad.focusOnTurkey(false);
cad.requestRender();

// ========================================================
// Açılış Bilgilendirme & Uyarı Modalı
// ========================================================
setTimeout(() => {
  const alertBox = document.createElement('div');
  alertBox.style.cssText = 'display: flex; flex-direction: column; gap: 14px; padding: 6px 2px;';

  const iconRow = document.createElement('div');
  iconRow.style.cssText = 'display: flex; align-items: center; gap: 10px; color: #ea580c;';
  iconRow.innerHTML = `
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2">
      <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"></path>
      <line x1="12" y1="9" x2="12" y2="13"></line>
      <line x1="12" y1="17" x2="12.01" y2="17"></line>
    </svg>
    <span style="font-weight: 700; font-size: 14px; letter-spacing: 0.5px; color: #f97316;">ÖNEMLİ KULLANIM BİLGİSİ</span>
  `;

  const msgText = document.createElement('div');
  msgText.style.cssText = 'font-size: 13.5px; line-height: 1.6; color: #f1f5f9; background: #0b0f17; border: 1px solid #334155; padding: 14px; border-radius: 4px; font-weight: 600; text-align: justify;';
  msgText.textContent = "PROGRAMIN STABİL ÇALIŞMASI İÇİN AÇTIĞINIZ NCZ PROJELERİNİN TABAKALARI KAPALI OLABİLİR TABAKALAR MENÜSÜNDEN KONTROL EDİNİZ.";

  const tipText = document.createElement('div');
  tipText.style.cssText = 'font-size: 12px; color: #94a3b8; display: flex; align-items: center; gap: 6px;';
  tipText.innerHTML = `💡 <i>İpucu: Üst menüden <b>Tabaka ▾</b> &gt; <b>Tüm Tabakaları Aç</b> seçeneğini veya sağdaki Tabakalar panelini kullanabilirsiniz.</i>`;

  alertBox.appendChild(iconRow);
  alertBox.appendChild(msgText);
  alertBox.appendChild(tipText);

  showModal("SİSTEM BİLGİLENDİRMESİ", alertBox);
}, 300);

// ========================================================
// İmar Çekme Mesafesi & Yapı Yaklaşma Sınırı (TAKS) Motoru
// ========================================================
(function initSetbackController() {
  const setbackModal = document.getElementById('setbackModal');
  if (!setbackModal) return;

  const btnSetbackClose = document.getElementById('btnSetbackClose');
  const btnSetbackCancel = document.getElementById('btnSetbackCancel');
  const btnSetbackCommit = document.getElementById('btnSetbackCommit');
  const btnSetbackExportDxf = document.getElementById('btnSetbackExportDxf');

  const inpSetbackRoadDefault = document.getElementById('inpSetbackRoadDefault');
  const inpSetbackSideDefault = document.getElementById('inpSetbackSideDefault');
  const inpSetbackRearDefault = document.getElementById('inpSetbackRearDefault');
  const btnApplyAllSide = document.getElementById('btnApplyAllSide');
  const btnApplyStandard = document.getElementById('btnApplyStandard');

  const setbackEdgesTableBody = document.getElementById('setbackEdgesTableBody');
  const setbackEdgeCountBadge = document.getElementById('setbackEdgeCountBadge');

  const sbStepTab1 = document.getElementById('sbStepTab1');
  const sbStepTab2 = document.getElementById('sbStepTab2');
  const setbackStepPick = document.getElementById('setbackStepPick');
  const setbackStepAdjust = document.getElementById('setbackStepAdjust');
  const btnBrushRoad = document.getElementById('btnBrushRoad');
  const btnBrushSide = document.getElementById('btnBrushSide');
  const btnBrushRear = document.getElementById('btnBrushRear');
  const btnPickRemainingSide = document.getElementById('btnPickRemainingSide');
  const btnPickReset = document.getElementById('btnPickReset');
  const sbPickProgressBadge = document.getElementById('sbPickProgressBadge');
  const setbackPickList = document.getElementById('setbackPickList');
  const btnGoToAdjustStep = document.getElementById('btnGoToAdjustStep');
  const btnBackToPickStep = document.getElementById('btnBackToPickStep');

  const sbOrigAreaText = document.getElementById('sbOrigAreaText');
  const sbNewAreaText = document.getElementById('sbNewAreaText');
  const sbTaksText = document.getElementById('sbTaksText');
  const sbGardenAreaText = document.getElementById('sbGardenAreaText');
  const sbPerimeterText = document.getElementById('sbPerimeterText');
  const setbackStatusMsg = document.getElementById('setbackStatusMsg');

  // TAKS Bina Yerleştirme Elemanları
  const chkEnableTaksBuilding = document.getElementById('chkEnableTaksBuilding');
  const setbackTaksControls = document.getElementById('setbackTaksControls');
  const inpTargetTaks = document.getElementById('inpTargetTaks');
  const inpFloorCount = document.getElementById('inpFloorCount');
  const selBuildingMode = document.getElementById('selBuildingMode');
  const selBuildingAlign = document.getElementById('selBuildingAlign');
  const sbTargetAreaText = document.getElementById('sbTargetAreaText');
  const sbPlacedAreaText = document.getElementById('sbPlacedAreaText');
  const sbPlacedDimsText = document.getElementById('sbPlacedDimsText');
  const sbTotalFloorAreaText = document.getElementById('sbTotalFloorAreaText');
  const sbBuildingNote = document.getElementById('sbBuildingNote');
  const taksChips = document.querySelectorAll('.taks-chip');

  const btnOpenSetbackTool = document.getElementById('btnOpenSetbackTool');
  const btnResOpenSetback = document.getElementById('btnResOpenSetback');
  const btnEntSetback = document.getElementById('btnEntSetback');

  let currentPolyPoints = null;
  let currentEdges = [];
  let currentResult = null;
  let currentBuildingResult = null;
  let currentStage = 'pick'; // 'pick' (1. Adım: Yol/Komşu seç) | 'adjust' (2. Adım: Çekme ayarla)
  let activeBrush = 'road'; // 'road' | 'side' | 'rear'

  function getRoadDefault() {
    const v = parseFloat(inpSetbackRoadDefault ? inpSetbackRoadDefault.value : 5.0);
    return Number.isFinite(v) && v >= 0 ? v : 5.0;
  }
  function getSideDefault() {
    const v = parseFloat(inpSetbackSideDefault ? inpSetbackSideDefault.value : 3.0);
    return Number.isFinite(v) && v >= 0 ? v : 3.0;
  }
  function getRearDefault() {
    const v = parseFloat(inpSetbackRearDefault ? inpSetbackRearDefault.value : 3.0);
    return Number.isFinite(v) && v >= 0 ? v : 3.0;
  }

  function defaultDistForType(type) {
    if (type === 'road') return getRoadDefault();
    if (type === 'rear') return getRearDefault();
    return getSideDefault();
  }

  function setActiveBrush(brush) {
    activeBrush = brush;
    if (btnBrushRoad) btnBrushRoad.classList.toggle('active', brush === 'road');
    if (btnBrushSide) btnBrushSide.classList.toggle('active', brush === 'side');
    if (btnBrushRear) btnBrushRear.classList.toggle('active', brush === 'rear');
  }

  function updatePickPreview() {
    if (!currentPolyPoints || currentPolyPoints.length < 3) return;
    cad.setSetbackPreview({
      stage: 'pick',
      originalPoints: currentPolyPoints,
      setbackPoints: [],
      distances: currentEdges.map(e => e.distance || 0),
      edgeTypes: currentEdges.map(e => e.type)
    });
  }

  function renderPickList() {
    if (!setbackPickList) return;
    setbackPickList.innerHTML = '';
    const n = currentEdges.length;
    let pickedCount = 0;

    currentEdges.forEach((edge, idx) => {
      if (edge.type !== 'none') pickedCount++;
      const row = document.createElement('div');
      row.className = 'setback-pick-row';

      const left = document.createElement('div');
      left.className = 'pick-left';
      left.innerHTML = `<span class="edge-num-badge">${idx + 1}</span><span>P${idx + 1} - P${((idx + 1) % n) + 1}</span><span class="pick-len">(${edge.length.toFixed(2)} m)</span>`;

      const pill = document.createElement('span');
      const pillClass = edge.type === 'road' ? 'type-road' : (edge.type === 'rear' ? 'type-rear' : (edge.type === 'side' ? 'type-side' : 'type-none'));
      pill.className = `setback-pick-pill ${pillClass}`;
      pill.textContent = edge.type === 'road'
        ? '🛣️ Yol Cephesi'
        : (edge.type === 'rear' ? '🌳 Arka Bahçe' : (edge.type === 'side' ? '🏡 Komşu Parsel' : '⬜ Seçilmedi'));

      row.appendChild(left);
      row.appendChild(pill);

      row.addEventListener('mouseenter', () => cad.setSetbackHoveredEdge(idx));
      row.addEventListener('mouseleave', () => cad.setSetbackHoveredEdge(-1));
      row.addEventListener('click', () => handleEdgeClicked(idx));

      setbackPickList.appendChild(row);
    });

    if (sbPickProgressBadge) {
      sbPickProgressBadge.textContent = `${pickedCount} / ${n} Seçildi`;
    }
  }

  function handleEdgeClicked(edgeIdx) {
    const edge = currentEdges[edgeIdx];
    if (!edge) return;

    if (currentStage === 'pick') {
      // Aynı fırçayla tekrar tıklanırsa seçimi kaldır, değilse aktif fırçayı ata
      if (edge.type === activeBrush) {
        edge.type = 'none';
        edge.distance = 0;
      } else {
        edge.type = activeBrush;
        edge.distance = defaultDistForType(activeBrush);
      }
      renderPickList();
      updatePickPreview();
      if (typeof hudSelection !== 'undefined' && hudSelection) {
        const label = edge.type === 'road' ? 'Yol Cephesi' : (edge.type === 'rear' ? 'Arka Bahçe' : (edge.type === 'side' ? 'Komşu Parsel' : 'Seçim kaldırıldı'));
        hudSelection.textContent = `📐 Cephe ${edgeIdx + 1} (P${edgeIdx + 1}-P${((edgeIdx + 1) % currentEdges.length) + 1}) → ${label}`;
      }
    } else {
      // 2. adımda haritada kenara tıklanınca Yol -> Komşu -> Arka döngüsüyle anında güncelle
      const cycle = ['road', 'side', 'rear'];
      const curPos = cycle.indexOf(edge.type);
      const nextType = cycle[(curPos + 1) % cycle.length];
      edge.type = nextType;
      edge.distance = defaultDistForType(nextType);
      renderEdgesTable();
      recalcSetback();
    }
  }

  function setStage(stage) {
    currentStage = stage;
    const isPick = (stage === 'pick');

    if (sbStepTab1) sbStepTab1.classList.toggle('active', isPick);
    if (sbStepTab2) sbStepTab2.classList.toggle('active', !isPick);
    if (setbackStepPick) setbackStepPick.style.display = isPick ? 'flex' : 'none';
    if (setbackStepAdjust) setbackStepAdjust.style.display = isPick ? 'none' : 'flex';

    if (isPick) {
      if (btnSetbackCommit) btnSetbackCommit.style.display = 'none';
      if (btnSetbackExportDxf) btnSetbackExportDxf.style.display = 'none';
      renderPickList();
      updatePickPreview();
    } else {
      // Seçilmemiş kenar kalmışsa otomatik Komşu Parsel yap ve mesafelerini uygula
      currentEdges.forEach(e => {
        if (e.type === 'none') {
          e.type = 'side';
          e.distance = getSideDefault();
        } else if (e.type === 'road' && !e.customDistance) {
          e.distance = getRoadDefault();
        } else if (e.type === 'side' && !e.customDistance) {
          e.distance = getSideDefault();
        } else if (e.type === 'rear' && !e.customDistance) {
          e.distance = getRearDefault();
        }
      });
      if (btnSetbackCommit) btnSetbackCommit.style.display = '';
      if (btnSetbackExportDxf) btnSetbackExportDxf.style.display = '';
      renderEdgesTable();
      recalcSetback();
    }
  }

  function findTargetPolygon() {
    // 1. Seçili obje poligon mu?
    if (cad.selected && cad.selected.points && cad.selected.points.length >= 3) {
      return cad.selected.points;
    }
    // 2. Tıklanıp bilgi paneline gelen obje
    if (currentSelectedInfo && currentSelectedInfo.entity && currentSelectedInfo.entity.points && currentSelectedInfo.entity.points.length >= 3) {
      return currentSelectedInfo.entity.points;
    }
    // 3. Aktif sorgulanan TKGM parseli varsa
    if (typeof activeCurrentParcel !== 'undefined' && activeCurrentParcel && cad.entities) {
      const tkgmPoly = cad.entities.find(e => (e.tkgmId === activeCurrentParcel.id || e.id === activeCurrentParcel.id) && (e.kind === "Polygon" || e.points));
      if (tkgmPoly && tkgmPoly.points && tkgmPoly.points.length >= 3) {
        return tkgmPoly.points;
      }
    }
    // 4. Çizim tabakalarındaki PARSEL veya genel entities içindeki poligon
    if (cad.entities && cad.entities.length > 0) {
      for (let i = cad.entities.length - 1; i >= 0; i--) {
        const ent = cad.entities[i];
        if (ent && (ent.kind === "Polygon" || ent.isPolygon) && ent.points && ent.points.length >= 3) {
          return ent.points;
        }
      }
    }
    // 5. Layers içindeki poligonlar
    if (cad.layers && cad.layers.length > 0) {
      for (let l = cad.layers.length - 1; l >= 0; l--) {
        const layer = cad.layers[l];
        if (layer && layer.polygons && layer.polygons.length > 0) {
          return layer.polygons[layer.polygons.length - 1].points;
        }
      }
    }
    return null;
  }

  function openSetbackModal(points) {
    if (!points || points.length < 3) {
      points = findTargetPolygon();
    }
    if (!points || points.length < 3) {
      showToast("İmar çekme için önce haritadan bir parsel/poligon seçin.", "warning", 3800);
      return;
    }

    // Noktaları temiz kopyala
    let cleanPoints = points.map(p => ({ x: Number(p.x), y: Number(p.y) }));
    if (cleanPoints.length > 3) {
      const first = cleanPoints[0];
      const last = cleanPoints[cleanPoints.length - 1];
      if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-4) {
        cleanPoints.pop();
      }
    }
    if (cleanPoints.length < 3) {
      showToast("Seçilen obje geçerli bir kapalı poligon alanı oluşturmuyor.", "warning");
      return;
    }

    currentPolyPoints = cleanPoints;
    const n = currentPolyPoints.length;

    // Kenarları 1. Adım (Kullanıcı haritadan Yol / Komşu seçsin) olarak boş başlat
    currentEdges = [];
    for (let i = 0; i < n; i++) {
      const p1 = currentPolyPoints[i];
      const p2 = currentPolyPoints[(i + 1) % n];
      const len = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      currentEdges.push({
        index: i,
        p1,
        p2,
        length: len,
        type: 'none',
        distance: 0,
        customDistance: false
      });
    }

    if (setbackEdgeCountBadge) setbackEdgeCountBadge.textContent = `${n} Kenar / Cephe`;

    // Haritadan tıklama olayını bağla
    cad.onSetbackEdgeClick = (edgeIdx) => {
      handleEdgeClicked(edgeIdx);
    };

    // Parseli sol-orta alana (yüzer panelin yanına) rahatça sığdır
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const pt of currentPolyPoints) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
    const spanX = Math.max(10, maxX - minX);
    const spanY = Math.max(10, maxY - minY);
    cad.zoomToBounds(minX - spanX * 0.25, maxX + spanX * 0.85, minY - spanY * 0.25, maxY + spanY * 0.25, true);

    setActiveBrush('road');
    setStage('pick');
    setbackModal.style.display = 'flex';
    if (typeof hudSelection !== 'undefined' && hudSelection) {
      hudSelection.textContent = "📐 İmar Çekme: Haritada Yol ve Komşu cephelere tıklayıp seçin, ardından 'Çekme Mesafelerini Ayarla'ya basın.";
    }
  }

  function closeSetbackModal() {
    setbackModal.style.display = 'none';
    cad.onSetbackEdgeClick = null;
    cad.clearSetbackPreview();
    cad.updateCursor();
  }

  function renderEdgesTable() {
    if (!setbackEdgesTableBody) return;
    setbackEdgesTableBody.innerHTML = '';
    const n = currentEdges.length;

    currentEdges.forEach((edge, idx) => {
      const tr = document.createElement('tr');

      // Sıra No
      const tdNo = document.createElement('td');
      tdNo.style.textAlign = 'center';
      tdNo.style.fontWeight = '600';
      tdNo.textContent = String(idx + 1);

      // Köşeler
      const tdIdx = document.createElement('td');
      tdIdx.style.textAlign = 'center';
      tdIdx.innerHTML = `<span class="edge-num-badge">P${idx + 1} - P${((idx + 1) % n) + 1}</span>`;

      // Kenar Uzunluğu
      const tdLen = document.createElement('td');
      tdLen.style.fontWeight = '600';
      tdLen.textContent = `${edge.length.toFixed(2)} m`;

      // Cephe Türü Seçimi
      const tdType = document.createElement('td');
      const select = document.createElement('select');
      select.className = 'setback-edge-select';
      select.innerHTML = `
        <option value="road" ${edge.type === 'road' ? 'selected' : ''}>🛣️ Ön Bahçe (Yol)</option>
        <option value="side" ${edge.type === 'side' ? 'selected' : ''}>🏡 Yan Bahçe (Komşu)</option>
        <option value="rear" ${edge.type === 'rear' ? 'selected' : ''}>🌳 Arka Bahçe</option>
        <option value="custom" ${edge.type === 'custom' ? 'selected' : ''}>⚙️ Özel Mesafe</option>
      `;

      // Çekme Mesafesi Girişi
      const tdDist = document.createElement('td');
      const distWrap = document.createElement('div');
      distWrap.className = 'setback-input-unit';
      distWrap.style.width = '100px';

      const input = document.createElement('input');
      input.type = 'number';
      input.min = '0';
      input.max = '200';
      input.step = '0.5';
      input.value = edge.distance.toFixed(1);

      const spanM = document.createElement('span');
      spanM.textContent = 'm';

      distWrap.appendChild(input);
      distWrap.appendChild(spanM);
      tdDist.appendChild(distWrap);

      // Olaylar
      tr.addEventListener('mouseenter', () => cad.setSetbackHoveredEdge(idx));
      tr.addEventListener('mouseleave', () => cad.setSetbackHoveredEdge(-1));

      select.addEventListener('change', () => {
        edge.type = select.value;
        edge.customDistance = (edge.type === 'custom');
        if (edge.type === 'road') {
          edge.distance = getRoadDefault();
          input.value = edge.distance.toFixed(1);
        } else if (edge.type === 'side') {
          edge.distance = getSideDefault();
          input.value = edge.distance.toFixed(1);
        } else if (edge.type === 'rear') {
          edge.distance = getRearDefault();
          input.value = edge.distance.toFixed(1);
        }
        recalcSetback();
      });

      input.addEventListener('input', () => {
        const val = parseFloat(input.value);
        if (!isNaN(val) && val >= 0) {
          edge.distance = val;
          edge.customDistance = true;
          if (edge.type !== 'custom' &&
              ((edge.type === 'road' && val !== getRoadDefault()) ||
               (edge.type === 'side' && val !== getSideDefault()) ||
               (edge.type === 'rear' && val !== getRearDefault()))) {
            edge.type = 'custom';
            select.value = 'custom';
          }
          recalcSetback();
        }
      });

      tr.appendChild(tdNo);
      tr.appendChild(tdIdx);
      tr.appendChild(tdLen);
      tr.appendChild(tdType);
      tr.appendChild(tdDist);
      setbackEdgesTableBody.appendChild(tr);
    });
  }

  function recalcSetback() {
    if (!currentPolyPoints || currentPolyPoints.length < 3) return;

    const distances = currentEdges.map(e => Math.max(0, Number(e.distance) || 0));
    const res = cad.computePolygonSetback(currentPolyPoints, distances);
    currentResult = res;

    if (res && res.success) {
      let buildingRes = null;
      const taksEnabled = !!(chkEnableTaksBuilding && chkEnableTaksBuilding.checked);

      if (taksEnabled) {
        const targetTaks = parseFloat(inpTargetTaks ? inpTargetTaks.value : '0.30') || 0.30;
        const bMode = selBuildingMode ? selBuildingMode.value : 'rect';
        const bAlign = selBuildingAlign ? selBuildingAlign.value : 'front';
        buildingRes = cad.computeTaksBuilding(res.points, res.originalArea, targetTaks, {
          mode: bMode,
          align: bAlign,
          origPoints: currentPolyPoints,
          edgeTypes: currentEdges.map(e => e.type)
        });
      }
      currentBuildingResult = (buildingRes && buildingRes.success) ? buildingRes : null;

      cad.setSetbackPreview({
        stage: 'adjust',
        originalPoints: currentPolyPoints,
        setbackPoints: res.points,
        distances: distances,
        edgeTypes: currentEdges.map(e => e.type),
        newArea: res.newArea,
        taks: res.taksRatio,
        taksRatio: res.taksRatio,
        perimeter: res.perimeter,
        buildingPoints: currentBuildingResult ? currentBuildingResult.points : null,
        buildingInfo: currentBuildingResult
      });

      if (sbOrigAreaText) sbOrigAreaText.textContent = `${res.originalArea.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
      if (sbNewAreaText) sbNewAreaText.textContent = `${res.newArea.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
      if (sbTaksText) sbTaksText.textContent = `%${res.taksRatio.toFixed(1)}`;
      if (sbGardenAreaText) sbGardenAreaText.textContent = `${res.gardenArea.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
      if (sbPerimeterText) sbPerimeterText.textContent = `${res.perimeter.toFixed(2)} m`;

      // TAKS Bina Sonuç Kartını Güncelle
      if (taksEnabled && buildingRes) {
        const floors = Math.max(1, parseInt(inpFloorCount ? inpFloorCount.value : '2', 10) || 1);
        if (buildingRes.success) {
          if (sbTargetAreaText) sbTargetAreaText.textContent = `${buildingRes.targetArea.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
          if (sbPlacedAreaText) sbPlacedAreaText.textContent = `${buildingRes.area.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m² (TAKS: ${buildingRes.effectiveTaks.toFixed(2)})`;
          if (sbPlacedDimsText) sbPlacedDimsText.textContent = (buildingRes.width && buildingRes.depth) ? ` • ${buildingRes.width.toFixed(2)}×${buildingRes.depth.toFixed(2)} m` : '';
          if (sbTotalFloorAreaText) sbTotalFloorAreaText.textContent = `${(buildingRes.area * floors).toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m² (${floors} kat)`;
          if (sbBuildingNote) {
            if (buildingRes.limitedBySetback) {
              sbBuildingNote.style.display = 'block';
              sbBuildingNote.textContent = `⚠️ ${buildingRes.message}`;
            } else {
              sbBuildingNote.style.display = 'none';
            }
          }
        } else {
          if (sbPlacedAreaText) sbPlacedAreaText.textContent = '0.00 m²';
          if (sbPlacedDimsText) sbPlacedDimsText.textContent = '';
          if (sbTotalFloorAreaText) sbTotalFloorAreaText.textContent = '-';
          if (sbBuildingNote) {
            sbBuildingNote.style.display = 'block';
            sbBuildingNote.textContent = `⚠️ ${buildingRes.error}`;
          }
        }
      }

      if (setbackStatusMsg) {
        setbackStatusMsg.style.display = 'block';
        setbackStatusMsg.className = 'setback-status-msg success';
        if (currentBuildingResult) {
          const dims = (currentBuildingResult.width && currentBuildingResult.depth)
            ? ` (${currentBuildingResult.width.toFixed(2)}×${currentBuildingResult.depth.toFixed(2)} m)`
            : '';
          setbackStatusMsg.textContent = `🏢 Bina çekme içine yerleştirildi: ${currentBuildingResult.area.toFixed(2)} m²${dims} • TAKS: ${currentBuildingResult.effectiveTaks.toFixed(2)}`;
        } else {
          setbackStatusMsg.textContent = `✅ Yapı yaklaşma sınırı hesaplandı. Taban Alanı: ${res.newArea.toFixed(2)} m² (TAKS: %${res.taksRatio.toFixed(1)})`;
        }
      }

      if (btnSetbackCommit) btnSetbackCommit.disabled = false;
      if (btnSetbackExportDxf) btnSetbackExportDxf.disabled = false;
    } else {
      currentBuildingResult = null;
      // Parsel cephelerini haritada göstermeye devam et (sadece iç oturumu gizle)
      cad.setSetbackPreview({
        stage: 'adjust',
        originalPoints: currentPolyPoints,
        setbackPoints: [],
        distances: distances,
        edgeTypes: currentEdges.map(e => e.type)
      });
      if (sbOrigAreaText && res && Number.isFinite(res.originalArea)) {
        sbOrigAreaText.textContent = `${res.originalArea.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
      }
      if (sbNewAreaText) sbNewAreaText.textContent = '0.00 m²';
      if (sbTaksText) sbTaksText.textContent = '%0.0';
      if (sbGardenAreaText) sbGardenAreaText.textContent = '-';
      if (sbPerimeterText) sbPerimeterText.textContent = '-';

      if (setbackStatusMsg) {
        setbackStatusMsg.style.display = 'block';
        setbackStatusMsg.className = 'setback-status-msg error';
        setbackStatusMsg.textContent = `⚠️ ${res && res.error ? res.error : 'Girilen çekme mesafeleri parsel boyutlarını aşıyor veya geçersiz alan oluşuyor.'}`;
      }

      if (btnSetbackCommit) btnSetbackCommit.disabled = true;
      if (btnSetbackExportDxf) btnSetbackExportDxf.disabled = true;
    }
  }

  // Adım ve Fırça Butonları
  if (btnBrushRoad) btnBrushRoad.addEventListener('click', () => setActiveBrush('road'));
  if (btnBrushSide) btnBrushSide.addEventListener('click', () => setActiveBrush('side'));
  if (btnBrushRear) btnBrushRear.addEventListener('click', () => setActiveBrush('rear'));

  if (btnPickRemainingSide) {
    btnPickRemainingSide.addEventListener('click', () => {
      const sideDef = getSideDefault();
      currentEdges.forEach(e => {
        if (e.type === 'none') {
          e.type = 'side';
          e.distance = sideDef;
          e.customDistance = false;
        }
      });
      renderPickList();
      updatePickPreview();
    });
  }

  if (btnPickReset) {
    btnPickReset.addEventListener('click', () => {
      currentEdges.forEach(e => {
        e.type = 'none';
        e.distance = 0;
        e.customDistance = false;
      });
      renderPickList();
      updatePickPreview();
    });
  }

  if (btnGoToAdjustStep) btnGoToAdjustStep.addEventListener('click', () => setStage('adjust'));
  if (btnBackToPickStep) btnBackToPickStep.addEventListener('click', () => setStage('pick'));
  if (sbStepTab1) sbStepTab1.addEventListener('click', () => setStage('pick'));
  if (sbStepTab2) sbStepTab2.addEventListener('click', () => setStage('adjust'));

  // Ön ayar butonları
  if (btnApplyAllSide) {
    btnApplyAllSide.addEventListener('click', () => {
      const sideDef = getSideDefault();
      currentEdges.forEach(e => {
        e.type = 'side';
        e.distance = sideDef;
        e.customDistance = false;
      });
      renderEdgesTable();
      recalcSetback();
    });
  }

  if (btnApplyStandard) {
    btnApplyStandard.addEventListener('click', () => {
      const roadDef = getRoadDefault();
      const sideDef = getSideDefault();
      let longestIdx = 0;
      let maxLen = -1;
      currentEdges.forEach((e, idx) => {
        if (e.length > maxLen) {
          maxLen = e.length;
          longestIdx = idx;
        }
      });
      currentEdges.forEach((e, idx) => {
        e.customDistance = false;
        if (idx === longestIdx) {
          e.type = 'road';
          e.distance = roadDef;
        } else {
          e.type = 'side';
          e.distance = sideDef;
        }
      });
      renderEdgesTable();
      recalcSetback();
    });
  }

  [inpSetbackRoadDefault, inpSetbackSideDefault, inpSetbackRearDefault].forEach(inp => {
    if (inp) {
      const syncDefaults = () => {
        currentEdges.forEach(e => {
          if (e.type === 'road') { e.distance = getRoadDefault(); e.customDistance = false; }
          else if (e.type === 'side') { e.distance = getSideDefault(); e.customDistance = false; }
          else if (e.type === 'rear') { e.distance = getRearDefault(); e.customDistance = false; }
        });
        if (currentStage === 'adjust') {
          renderEdgesTable();
          recalcSetback();
        }
      };
      inp.addEventListener('input', syncDefaults);
      inp.addEventListener('change', syncDefaults);
    }
  });

  // TAKS Bina Yerleştirme Olayları
  if (chkEnableTaksBuilding) {
    chkEnableTaksBuilding.addEventListener('change', () => {
      if (setbackTaksControls) {
        setbackTaksControls.style.display = chkEnableTaksBuilding.checked ? 'flex' : 'none';
      }
      if (currentStage === 'adjust') recalcSetback();
    });
  }

  [inpTargetTaks, inpFloorCount, selBuildingMode, selBuildingAlign].forEach(el => {
    if (el) {
      el.addEventListener('input', () => { if (currentStage === 'adjust') recalcSetback(); });
      el.addEventListener('change', () => { if (currentStage === 'adjust') recalcSetback(); });
    }
  });

  if (taksChips && taksChips.length > 0) {
    taksChips.forEach(chip => {
      chip.addEventListener('click', () => {
        const val = chip.getAttribute('data-taks');
        if (inpTargetTaks && val) inpTargetTaks.value = val;
        taksChips.forEach(c => c.classList.toggle('active', c === chip));
        if (chkEnableTaksBuilding && !chkEnableTaksBuilding.checked) {
          chkEnableTaksBuilding.checked = true;
          if (setbackTaksControls) setbackTaksControls.style.display = 'flex';
        }
        if (currentStage === 'adjust') recalcSetback();
      });
    });
  }

  // Kapat / Vazgeç
  if (btnSetbackClose) btnSetbackClose.addEventListener('click', closeSetbackModal);
  if (btnSetbackCancel) btnSetbackCancel.addEventListener('click', closeSetbackModal);

  // Çizime Ekle & Kaydet
  if (btnSetbackCommit) {
    btnSetbackCommit.addEventListener('click', () => {
      if (!currentResult || !currentResult.success) return;
      const created = cad.commitSetbackAsEntity(currentResult, "YAPI_YAKLASMA");
      let createdBld = null;
      if (currentBuildingResult && currentBuildingResult.success) {
        createdBld = cad.commitBuildingAsEntity(currentBuildingResult, "BINA_OTURUMU");
      }
      if (created) {
        if (typeof renderLayersList === 'function') renderLayersList();
        closeSetbackModal();
        if (typeof hudSelection !== 'undefined' && hudSelection) {
          hudSelection.textContent = createdBld
            ? `✅ Yapı yaklaşma ("YAPI_YAKLASMA") ve bina oturumu ("BINA_OTURUMU": ${currentBuildingResult.area.toFixed(2)} m², TAKS: ${currentBuildingResult.effectiveTaks.toFixed(2)}) çizime eklendi`
            : `✅ Yapı yaklaşma sınırı "YAPI_YAKLASMA" tabakasına eklendi (Taban: ${currentResult.newArea.toFixed(2)} m², TAKS: %${currentResult.taksRatio.toFixed(1)})`;
        }
      }
    });
  }

  // DXF Olarak Dışa Aktar
  if (btnSetbackExportDxf) {
    btnSetbackExportDxf.addEventListener('click', () => {
      if (!currentResult || !currentResult.success || !currentPolyPoints) return;
      exportSetbackDxf(currentPolyPoints, currentResult.points, currentResult, currentBuildingResult);
    });
  }

  function exportSetbackDxf(parcelPts, footprintPts, stats, buildingStats = null) {
    let dxf = "0\nSECTION\n2\nHEADER\n9\n$ACADVER\n1\nAC1009\n0\nENDSEC\n";
    dxf += "0\nSECTION\n2\nTABLES\n0\nTABLE\n2\nLAYER\n";
    // Layer PARSEL
    dxf += "0\nLAYER\n2\nPARSEL\n70\n0\n62\n7\n6\nCONTINUOUS\n0\n";
    // Layer YAPI_YAKLASMA
    dxf += "0\nLAYER\n2\nYAPI_YAKLASMA\n70\n0\n62\n1\n6\nDASHED\n0\n";
    // Layer BINA_OTURUMU
    if (buildingStats && buildingStats.points && buildingStats.points.length >= 3) {
      dxf += "0\nLAYER\n2\nBINA_OTURUMU\n70\n0\n62\n5\n6\nCONTINUOUS\n0\n";
    }
    dxf += "ENDTAB\n0\nENDSEC\n";

    dxf += "0\nSECTION\n2\nENTITIES\n";

    // Parsel Polyline
    dxf += "0\nPOLYLINE\n8\nPARSEL\n66\n1\n70\n1\n";
    for (const p of parcelPts) {
      dxf += `0\nVERTEX\n8\nPARSEL\n10\n${p.x.toFixed(4)}\n20\n${p.y.toFixed(4)}\n30\n0.0\n`;
    }
    dxf += "0\nSEQEND\n";

    // Yapı Yaklaşma Polyline
    dxf += "0\nPOLYLINE\n8\nYAPI_YAKLASMA\n66\n1\n70\n1\n";
    for (const p of footprintPts) {
      dxf += `0\nVERTEX\n8\nYAPI_YAKLASMA\n10\n${p.x.toFixed(4)}\n20\n${p.y.toFixed(4)}\n30\n0.0\n`;
    }
    dxf += "0\nSEQEND\n";

    // Yerleştirilen TAKS Bina Oturumu
    if (buildingStats && buildingStats.points && buildingStats.points.length >= 3) {
      dxf += "0\nPOLYLINE\n8\nBINA_OTURUMU\n66\n1\n70\n1\n";
      for (const p of buildingStats.points) {
        dxf += `0\nVERTEX\n8\nBINA_OTURUMU\n10\n${p.x.toFixed(4)}\n20\n${p.y.toFixed(4)}\n30\n0.0\n`;
      }
      dxf += "0\nSEQEND\n";

      let bcx = 0, bcy = 0;
      buildingStats.points.forEach(p => { bcx += p.x; bcy += p.y; });
      bcx /= buildingStats.points.length;
      bcy /= buildingStats.points.length;
      dxf += `0\nTEXT\n8\nBINA_OTURUMU\n10\n${bcx.toFixed(4)}\n20\n${bcy.toFixed(4)}\n30\n0.0\n40\n1.2\n1\nBINA OTURUMU: ${buildingStats.area.toFixed(2)} m2 (TAKS: ${buildingStats.effectiveTaks.toFixed(2)})\n`;
    }

    // Bina Taban Alanı Text
    if (footprintPts.length > 0 && !(buildingStats && buildingStats.points && buildingStats.points.length >= 3)) {
      let cx = 0, cy = 0;
      footprintPts.forEach(p => { cx += p.x; cy += p.y; });
      cx /= footprintPts.length;
      cy /= footprintPts.length;
      dxf += `0\nTEXT\n8\nYAPI_YAKLASMA\n10\n${cx.toFixed(4)}\n20\n${cy.toFixed(4)}\n30\n0.0\n40\n1.2\n1\nYAPI YAKLASMA ALANI: ${stats.newArea.toFixed(2)} m2 (TAKS: %${stats.taksRatio.toFixed(1)})\n`;
    }

    dxf += "0\nENDSEC\n0\nEOF\n";

    const blob = new Blob([dxf], { type: "application/dxf;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `yapi_yaklasma_oturum_${Date.now()}.dxf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  // Buton Tetikleyicileri
  if (btnOpenSetbackTool) {
    btnOpenSetbackTool.addEventListener('click', () => {
      openSetbackModal();
    });
  }

  if (btnResOpenSetback) {
    btnResOpenSetback.addEventListener('click', () => {
      openSetbackModal();
    });
  }

  if (btnEntSetback) {
    btnEntSetback.addEventListener('click', () => {
      if (currentSelectedInfo && currentSelectedInfo.entity && currentSelectedInfo.entity.points) {
        openSetbackModal(currentSelectedInfo.entity.points);
      } else if (cad.selected && cad.selected.points) {
        openSetbackModal(cad.selected.points);
      } else {
        openSetbackModal();
      }
    });
  }

  // Global ESC kontrolü
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && setbackModal.style.display !== 'none') {
      closeSetbackModal();
    }
  });

  // Global erişim
  window.openSetbackModal = openSetbackModal;
})();

// =========================================================================
// MEVCUT MENÜLER ÜZERİNDEN GÜÇLENDİRİLMİŞ PROJE & MÜHENDİSLİK ARAÇLARI
// =========================================================================
cad.onEntitiesChanged = () => {
  if (typeof renderLayersList === 'function') renderLayersList();
  if (typeof refreshPointListIfOpen === 'function') refreshPointListIfOpen();
};

// 1. DOSYA MENÜSÜ: Proje Kaydet / Aç (.esocad.json), PNG Çıktı, Proje İstatistikleri
function saveEsoCadProject() {
  if (cad.entities.length === 0 && (!cad.savedPoints || cad.savedPoints.length === 0)) {
    showModal("Proje Kaydet", "Kaydedilecek çizim geometrisi veya nokta bulunmuyor.");
    return;
  }
  const baseName = currentLoadedFileName ? currentLoadedFileName.replace(/\.(ncz|json|esocad\.json)$/i, '') : 'EsoCAD_Proje';
  const payload = cad.serializeProject({ fileName: currentLoadedFileName || baseName });
  const jsonStr = JSON.stringify(payload);
  downloadTextBlob(jsonStr, `${baseName}.esocad.json`, 'application/json;charset=utf-8');
  hudSelection.textContent = `💾 Proje kaydedildi: ${baseName}.esocad.json (${payload.entities.length.toLocaleString('tr-TR')} obje, ${payload.layers.length} tabaka, ${payload.savedPoints.length} nokta)`;
}

function loadEsoCadProjectFile(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || '{}'));
      const res = cad.loadProjectData(data);
      if (!res.success) {
        showModal("Proje Yükleme Hatası", escapeHtml(res.error || "Dosya okunamadı."));
        return;
      }
      currentLoadedFileName = file.name;
      if (fileInfo) fileInfo.textContent = `${file.name} (${res.entityCount.toLocaleString('tr-TR')} obje)`;
      if (typeof setTextsVisible === 'function') setTextsVisible(cad.showAreas, true);
      if (typeof setPointNamesVisible === 'function') setPointNamesVisible(cad.showPointNames, true);
      if (typeof updateLineWidthUI === 'function') updateLineWidthUI(cad.lineWidthScale || 1.0);
      const gridLbl = document.getElementById('gridStatusLabel');
      if (gridLbl) gridLbl.textContent = cad.showGrid ? 'Açık' : 'Kapalı';
      renderLayersList();
      if (typeof refreshPointListIfOpen === 'function') refreshPointListIfOpen();
      hudSelection.textContent = `📂 Proje yüklendi: ${file.name} (${res.entityCount.toLocaleString('tr-TR')} obje, ${res.layerCount} tabaka, ${res.savedPointsCount} nokta)`;
    } catch (err) {
      showModal("Proje Yükleme Hatası", `JSON ayrıştırma hatası: ${escapeHtml(err.message || String(err))}`);
    }
  };
  reader.readAsText(file, 'utf-8');
}

const btnSaveProject = document.getElementById('btnSaveProject');
if (btnSaveProject) btnSaveProject.onclick = saveEsoCadProject;

const btnLoadProject = document.getElementById('btnLoadProject');
const projectFileInput = document.getElementById('projectFileInput');
if (btnLoadProject && projectFileInput) {
  btnLoadProject.onclick = () => {
    projectFileInput.value = '';
    projectFileInput.click();
  };
  projectFileInput.onchange = (e) => {
    if (e.target.files && e.target.files[0]) {
      loadEsoCadProjectFile(e.target.files[0]);
    }
  };
}

// Ctrl+S ile projeyi kaydet
window.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && (e.key === 's' || e.key === 'S')) {
    e.preventDefault();
    saveEsoCadProject();
  }
});

// Ekran Görüntüsü (PNG) İndir
const btnExportPng = document.getElementById('btnExportPng');
if (btnExportPng) {
  btnExportPng.onclick = () => {
    try {
      const dataUrl = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      const baseName = currentLoadedFileName ? currentLoadedFileName.replace(/\.(ncz|json)$/i, '') : 'EsoCAD_Harita';
      a.href = dataUrl;
      a.download = `${baseName}_${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      hudSelection.textContent = '🖼️ Ekran görüntüsü PNG olarak indirildi';
    } catch (err) {
      showModal(
        "PNG Dışa Aktarma Bilgisi",
        `<div style="font-size:13px; color:#334155; line-height:1.5;">
          Uydu haritası altlığı tarayıcı güvenlik politikası (CORS) nedeniyle doğrudan PNG'ye aktarılamadı.<br><br>
          <b>Çözüm:</b> <b>GIS & Uydu ▾</b> menüsünden uydu altlığını geçici olarak kapatıp temiz beyaz/koyu CAD görünümünde tekrar <b>PNG İndir</b> yapabilirsiniz.
        </div>`
      );
    }
  };
}

// Proje İstatistik & Özet Raporu
const btnProjectStats = document.getElementById('btnProjectStats');
if (btnProjectStats) {
  btnProjectStats.onclick = () => {
    const st = cad.getProjectStats();
    const html = `
      <div style="display:flex; flex-direction:column; gap:10px; font-size:12.5px; color:#0f172a;">
        <div style="display:grid; grid-template-columns:1fr 1fr 1fr; gap:8px;">
          <div style="background:#f0f9ff; border:1px solid #bae6fd; padding:8px; border-radius:4px; text-align:center;">
            <div style="font-size:10.5px; color:#0369a1; font-weight:700;">TOPLAM OBJE</div>
            <div style="font-size:17px; font-weight:800;">${st.totalEntities.toLocaleString('tr-TR')}</div>
          </div>
          <div style="background:#fff7ed; border:1px solid #fed7aa; padding:8px; border-radius:4px; text-align:center;">
            <div style="font-size:10.5px; color:#c2410c; font-weight:700;">TABAKA (AKTİF/TOP)</div>
            <div style="font-size:17px; font-weight:800;">${st.visibleLayers} / ${st.totalLayers}</div>
          </div>
          <div style="background:#f0fdf4; border:1px solid #bbf7d0; padding:8px; border-radius:4px; text-align:center;">
            <div style="font-size:10.5px; color:#15803d; font-weight:700;">KAYITLI NOKTA</div>
            <div style="font-size:17px; font-weight:800;">${st.savedPointsCount}</div>
          </div>
        </div>

        <table style="width:100%; border-collapse:collapse; font-size:12px;">
          <tbody>
            <tr><td style="padding:5px 6px; border-bottom:1px solid #e2e8f0; color:#475569;">Kapalı Alan (Polygon)</td><td style="padding:5px 6px; border-bottom:1px solid #e2e8f0; text-align:right; font-weight:700;">${st.byKind.Polygon.toLocaleString('tr-TR')} adet (${st.totalArea.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m²)</td></tr>
            <tr><td style="padding:5px 6px; border-bottom:1px solid #e2e8f0; color:#475569;">Çizgi / Kırık Hat</td><td style="padding:5px 6px; border-bottom:1px solid #e2e8f0; text-align:right; font-weight:700;">${(st.byKind.Line + st.byKind.Polyline).toLocaleString('tr-TR')} adet (${st.totalLineLength.toLocaleString('tr-TR', { maximumFractionDigits: 2 })} m)</td></tr>
            <tr><td style="padding:5px 6px; border-bottom:1px solid #e2e8f0; color:#475569;">Nokta (Point) / Sembol</td><td style="padding:5px 6px; border-bottom:1px solid #e2e8f0; text-align:right; font-weight:700;">${st.byKind.Point.toLocaleString('tr-TR')} / ${st.byKind.Symbol.toLocaleString('tr-TR')}</td></tr>
            <tr><td style="padding:5px 6px; border-bottom:1px solid #e2e8f0; color:#475569;">Yazı (Text) / Yay & Çember</td><td style="padding:5px 6px; border-bottom:1px solid #e2e8f0; text-align:right; font-weight:700;">${st.byKind.Text.toLocaleString('tr-TR')} / ${(st.byKind.Arc + st.byKind.Circle).toLocaleString('tr-TR')}</td></tr>
            <tr><td style="padding:5px 6px; border-bottom:1px solid #e2e8f0; color:#475569;">Boş Tabaka Sayısı</td><td style="padding:5px 6px; border-bottom:1px solid #e2e8f0; text-align:right; font-weight:700;">${st.emptyLayers}</td></tr>
            <tr><td style="padding:5px 6px; border-bottom:1px solid #e2e8f0; color:#475569;">Projeksiyon</td><td style="padding:5px 6px; border-bottom:1px solid #e2e8f0; text-align:right; font-weight:700;">${escapeHtml(st.projection)}</td></tr>
            <tr><td style="padding:5px 6px; color:#475569;">Kapsama (Y / X)</td><td style="padding:5px 6px; text-align:right; font-family:monospace; font-size:11px;">Y: ${st.bounds.minX.toFixed(1)}–${st.bounds.maxX.toFixed(1)}<br>X: ${st.bounds.minY.toFixed(1)}–${st.bounds.maxY.toFixed(1)}</td></tr>
          </tbody>
        </table>
      </div>
    `;
    showModal("Proje İstatistik & Özet Raporu", html);
  };
}

// 2. TABAKA MENÜSÜ: Tabaka Birleştir, Boş Tabaka Temizle, Kalınlık Sıfırla
const mBtnMergeLayers = document.getElementById('mBtnMergeLayers');
if (mBtnMergeLayers) {
  mBtnMergeLayers.onclick = () => {
    if (!cad.layers || cad.layers.length < 2) {
      showModal("Tabaka Birleştir", "Birleştirme için projede en az 2 tabaka bulunmalıdır.");
      return;
    }
    const counts = cad.layerCounts();
    let opts = '';
    for (let i = 0; i < cad.layers.length; i++) {
      opts += `<option value="${i}">[${i}] ${escapeHtml(cad.layerName(i))} (${counts.get(i) || 0} obje)</option>`;
    }
    const wrap = document.createElement('div');
    wrap.className = 'tkgm-form-container';
    wrap.innerHTML = `
      <div style="font-size:12px; color:#334155;">Kaynak tabakadaki tüm objeler hedef tabakaya taşınır. İşlem <b>Geri Al</b> ile geri alınabilir.</div>
      <div class="tkgm-col">
        <label>Kaynak Tabaka (Objeleri Alınacak)</label>
        <select id="mergeSrcSel" class="tkgm-select">${opts}</select>
      </div>
      <div class="tkgm-col">
        <label>Hedef Tabaka (Objelerin Taşınacağı)</label>
        <select id="mergeDstSel" class="tkgm-select">${opts}</select>
      </div>
    `;
    const dstSel = wrap.querySelector('#mergeDstSel');
    if (dstSel.options.length > 1) dstSel.selectedIndex = 1;

    const btnCancel = document.createElement('button');
    btnCancel.className = 'modal-btn';
    btnCancel.textContent = 'İPTAL';
    btnCancel.onclick = closeModal;

    const btnGo = document.createElement('button');
    btnGo.className = 'modal-btn primary';
    btnGo.textContent = '🔀 BİRLEŞTİR';
    btnGo.onclick = () => {
      const src = parseInt(wrap.querySelector('#mergeSrcSel').value, 10);
      const dst = parseInt(wrap.querySelector('#mergeDstSel').value, 10);
      const res = cad.mergeLayers(src, dst);
      if (!res.success) {
        showModal("Uyarı", escapeHtml(res.error));
        return;
      }
      closeModal();
      hudSelection.textContent = `🔀 ${res.movedCount} obje "${res.sourceName}" → "${res.targetName}" tabakasına birleştirildi`;
    };
    showModal("İki Tabakayı Birleştir (Merge)", wrap, null, [btnCancel, btnGo]);
  };
}

const mBtnPurgeEmptyLayers = document.getElementById('mBtnPurgeEmptyLayers');
if (mBtnPurgeEmptyLayers) {
  mBtnPurgeEmptyLayers.onclick = () => {
    const res = cad.purgeEmptyLayers();
    hudSelection.textContent = res.removedCount > 0
      ? `🧹 ${res.removedCount} boş tabaka temizlendi (${res.remainingCount} dolu tabaka kaldı)`
      : 'Projede temizlenecek boş tabaka bulunamadı';
  };
}

const mBtnResetLayerWidths = document.getElementById('mBtnResetLayerWidths');
if (mBtnResetLayerWidths) {
  mBtnResetLayerWidths.onclick = () => {
    cad.resetAllLayerWidths();
    if (typeof updateLineWidthUI === 'function') updateLineWidthUI(1.0);
    renderLayersList();
    hudSelection.textContent = '✏️ Tüm tabaka ve obje çizgi kalınlıkları varsayılana (1.0x) sıfırlandı';
  };
}

// 3. GIS & UYDU MENÜSÜ: Koordinat Dönüştürücü & Google Maps'te Aç
function getProj4DefByCode(code) {
  if (typeof cad.getProj4Def === 'function') {
    const d = cad.getProj4Def(code);
    if (d) return d;
  }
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
    UTM37: "+proj=utm +zone=37 +datum=WGS84 +units=m +no_defs",
    WGS84: "EPSG:4326"
  };
  return defs[code] || defs.ITRF33;
}

const btnOpenInGoogleMaps = document.getElementById('btnOpenInGoogleMaps');
if (btnOpenInGoogleMaps) {
  btnOpenInGoogleMaps.onclick = () => {
    if (typeof proj4 === 'undefined') {
      showModal("Bilgi", "Projeksiyon kütüphanesi (proj4) yüklenmemiş.");
      return;
    }
    const projCode = (cad.projection && cad.projection !== 'NONE') ? cad.projection : 'ITRF33';
    let targetX = (cad.minX + cad.maxX) / 2;
    let targetY = (cad.minY + cad.maxY) / 2;
    if (cad.selected && cad.selected.points && cad.selected.points.length > 0) {
      let sx = 0, sy = 0;
      cad.selected.points.forEach(p => { sx += p.x; sy += p.y; });
      targetX = sx / cad.selected.points.length;
      targetY = sy / cad.selected.points.length;
    } else {
      const mid = cad.worldAt(cad.width / 2, cad.height / 2);
      if (mid && Number.isFinite(mid.x) && Number.isFinite(mid.y)) {
        targetX = mid.x;
        targetY = mid.y;
      }
    }
    try {
      const [lon, lat] = proj4(getProj4DefByCode(projCode), "EPSG:4326", [targetX, targetY]);
      if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90) {
        showModal("Uyarı", "Mevcut projeksiyon dilimiyle geçerli coğrafi enlem/boylam hesaplanamadı. Lütfen GIS & Uydu menüsünden doğru dilimi seçin.");
        return;
      }
      window.open(`https://www.google.com/maps?q=${lat.toFixed(7)},${lon.toFixed(7)}`, '_blank', 'noopener,noreferrer');
      hudSelection.textContent = `🗺️ Google Maps açıldı (${projCode} → ${lat.toFixed(6)}, ${lon.toFixed(6)})`;
    } catch (err) {
      showModal("Hata", "Koordinat dönüşümü yapılamadı.");
    }
  };
}

const btnCoordConverter = document.getElementById('btnCoordConverter');
if (btnCoordConverter) {
  btnCoordConverter.onclick = () => {
    if (typeof proj4 === 'undefined') {
      showModal("Bilgi", "Projeksiyon kütüphanesi (proj4) bulunamadı.");
      return;
    }
    const curProj = (cad.projection && cad.projection !== 'NONE') ? cad.projection : 'ITRF33';
    let defY = '', defX = '';
    if (cad.selected && cad.selected.points && cad.selected.points[0]) {
      defY = cad.selected.points[0].x.toFixed(3);
      defX = cad.selected.points[0].y.toFixed(3);
    }
    const projOptions = [
      ['ITRF27', 'ITRF96 / TM27 (3°)'], ['ITRF30', 'ITRF96 / TM30 (3°)'], ['ITRF33', 'ITRF96 / TM33 (3°)'],
      ['ITRF36', 'ITRF96 / TM36 (3°)'], ['ITRF39', 'ITRF96 / TM39 (3°)'], ['ITRF42', 'ITRF96 / TM42 (3°)'], ['ITRF45', 'ITRF96 / TM45 (3°)'],
      ['ED50_TM27', 'ED50 / TM27 (3°)'], ['ED50_TM30', 'ED50 / TM30 (3°)'], ['ED50_TM33', 'ED50 / TM33 (3°)'], ['ED50_TM36', 'ED50 / TM36 (3°)'],
      ['UTM35', 'WGS84 / UTM 35 (6°)'], ['UTM36', 'WGS84 / UTM 36 (6°)'], ['UTM37', 'WGS84 / UTM 37 (6°)'],
      ['WGS84', 'WGS84 Coğrafi (Enlem / Boylam)']
    ];
    const mkOpts = (sel) => projOptions.map(([v, l]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${l}</option>`).join('');

    const wrap = document.createElement('div');
    wrap.className = 'tkgm-form-container';
    wrap.innerHTML = `
      <div class="tkgm-row">
        <div class="tkgm-col">
          <label>Kaynak Sistem</label>
          <select id="ccSrcProj" class="tkgm-select">${mkOpts(curProj)}</select>
        </div>
        <div class="tkgm-col">
          <label>Hedef Sistem</label>
          <select id="ccDstProj" class="tkgm-select">${mkOpts('WGS84')}</select>
        </div>
      </div>
      <div class="tkgm-row">
        <div class="tkgm-col">
          <label id="ccLbl1">Y (Sağa / Easting)</label>
          <input id="ccVal1" type="number" step="any" class="tkgm-input" value="${defY}" placeholder="Örn: 500123.450" />
        </div>
        <div class="tkgm-col">
          <label id="ccLbl2">X (Yukarı / Northing)</label>
          <input id="ccVal2" type="number" step="any" class="tkgm-input" value="${defX}" placeholder="Örn: 4201234.560" />
        </div>
      </div>
      <div id="ccResultBox" style="background:#f0f9ff; border:1px solid #bae6fd; padding:10px; border-radius:4px; font-family:monospace; font-size:12px; color:#0f172a; line-height:1.55;">
        Koordinat girin, sonuç anında hesaplansın...
      </div>
    `;

    const srcEl = wrap.querySelector('#ccSrcProj');
    const dstEl = wrap.querySelector('#ccDstProj');
    const lbl1 = wrap.querySelector('#ccLbl1');
    const lbl2 = wrap.querySelector('#ccLbl2');
    const v1 = wrap.querySelector('#ccVal1');
    const v2 = wrap.querySelector('#ccVal2');
    const outBox = wrap.querySelector('#ccResultBox');
    let lastWgs = null;
    let lastCadPt = null;

    const recalc = () => {
      const isSrcWgs = (srcEl.value === 'WGS84');
      lbl1.textContent = isSrcWgs ? 'Enlem (Latitude °)' : 'Y (Sağa / Easting)';
      lbl2.textContent = isSrcWgs ? 'Boylam (Longitude °)' : 'X (Yukarı / Northing)';
      const a = parseFloat(v1.value);
      const b = parseFloat(v2.value);
      if (!Number.isFinite(a) || !Number.isFinite(b)) {
        outBox.textContent = 'Geçerli iki sayısal koordinat değeri girin...';
        lastWgs = null;
        lastCadPt = null;
        return;
      }
      try {
        // proj4 expects [lon, lat] for WGS84 and [Easting/Y, Northing/X] for projected
        const srcCoord = isSrcWgs ? [b, a] : [a, b];
        const dstCoord = proj4(getProj4DefByCode(srcEl.value), getProj4DefByCode(dstEl.value), srcCoord);
        const wgs = proj4(getProj4DefByCode(srcEl.value), "EPSG:4326", srcCoord);
        lastWgs = { lat: wgs[1], lon: wgs[0] };
        const activeProj = (cad.projection && cad.projection !== 'NONE') ? cad.projection : 'ITRF33';
        const cadC = proj4(getProj4DefByCode(srcEl.value), getProj4DefByCode(activeProj), srcCoord);
        lastCadPt = { x: cadC[0], y: cadC[1] };

        if (dstEl.value === 'WGS84') {
          outBox.innerHTML = `<b>WGS84 Sonuç:</b><br>Enlem (Lat): <b>${dstCoord[1].toFixed(7)}°</b><br>Boylam (Lon): <b>${dstCoord[0].toFixed(7)}°</b>`;
        } else {
          outBox.innerHTML = `<b>${escapeHtml(dstEl.value)} Sonuç:</b><br>Y (Sağa): <b>${dstCoord[0].toFixed(3)} m</b><br>X (Yukarı): <b>${dstCoord[1].toFixed(3)} m</b><br><span style="color:#64748b; font-size:11px;">WGS84: ${lastWgs.lat.toFixed(6)}°, ${lastWgs.lon.toFixed(6)}°</span>`;
        }
      } catch (err) {
        outBox.textContent = 'Dönüşüm hatası: Koordinat aralığını kontrol edin.';
      }
    };

    srcEl.onchange = recalc;
    dstEl.onchange = recalc;
    v1.oninput = recalc;
    v2.oninput = recalc;
    recalc();

    const btnMaps = document.createElement('button');
    btnMaps.className = 'modal-btn';
    btnMaps.textContent = '🗺️ GOOGLE MAPS';
    btnMaps.onclick = () => {
      if (lastWgs && Number.isFinite(lastWgs.lat)) {
        window.open(`https://www.google.com/maps?q=${lastWgs.lat.toFixed(7)},${lastWgs.lon.toFixed(7)}`, '_blank', 'noopener,noreferrer');
      }
    };

    const btnGoto = document.createElement('button');
    btnGoto.className = 'modal-btn primary';
    btnGoto.textContent = '🎯 HARİTADA GİT';
    btnGoto.onclick = () => {
      if (lastCadPt && Number.isFinite(lastCadPt.x)) {
        closeModal();
        cad.zoomToCoordinate(lastCadPt.x, lastCadPt.y, null, 'Dönüştürülen Nokta');
      }
    };

    const btnClose = document.createElement('button');
    btnClose.className = 'modal-btn';
    btnClose.textContent = 'KAPAT';
    btnClose.onclick = closeModal;

    showModal("Koordinat Dönüştürücü (ITRF / ED50 / WGS84)", wrap, null, [btnMaps, btnGoto, btnClose]);
  };
}

// 4. PARSEL & TKGM MENÜSÜ: Parsel & Hızlı TAKS İmar Özeti
const btnParcelSummaryReport = document.getElementById('btnParcelSummaryReport');
if (btnParcelSummaryReport) {
  btnParcelSummaryReport.onclick = () => {
    const e = cad.selected;
    if (!e || e.kind !== 'Polygon' || !e.points || e.points.length < 3) {
      showModal("Parsel Özeti", "Lütfen önce haritadan bir kapalı alan (parsel) seçin.");
      return;
    }
    const area = cad.calcArea(e.points);
    const perim = cad.calcPerimeter(e.points);
    let pts = e.points;
    if (pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 0.001) {
      pts = pts.slice(0, pts.length - 1);
    }
    let cx = 0, cy = 0;
    pts.forEach(p => { cx += p.x; cy += p.y; });
    cx /= pts.length;
    cy /= pts.length;

    const taksList = [0.20, 0.25, 0.30, 0.35, 0.40, 0.50];
    const taksRows = taksList.map(t => {
      const taban = area * t;
      return `<tr>
        <td style="padding:4px 8px; border-bottom:1px solid #e2e8f0; font-weight:700;">%${Math.round(t * 100)} (${t.toFixed(2)})</td>
        <td style="padding:4px 8px; border-bottom:1px solid #e2e8f0; text-align:right; font-family:monospace; font-weight:700; color:#0369a1;">${taban.toFixed(2)} m²</td>
        <td style="padding:4px 8px; border-bottom:1px solid #e2e8f0; text-align:right; font-family:monospace;">${(taban * 2).toFixed(1)} m²</td>
        <td style="padding:4px 8px; border-bottom:1px solid #e2e8f0; text-align:right; font-family:monospace;">${(taban * 3).toFixed(1)} m²</td>
        <td style="padding:4px 8px; border-bottom:1px solid #e2e8f0; text-align:right; font-family:monospace;">${(taban * 4).toFixed(1)} m²</td>
      </tr>`;
    }).join('');

    const html = `
      <div style="display:flex; flex-direction:column; gap:10px; font-size:12.5px; color:#0f172a;">
        <div style="background:#fff7ed; border:1px solid #fed7aa; border-left:4px solid #ea580c; padding:8px 10px; border-radius:4px; line-height:1.5;">
          <div><b>Tabaka:</b> ${escapeHtml(cad.layerName(e.layer))} ${e.text ? `• <b>Etiket:</b> ${escapeHtml(e.text)}` : ''}</div>
          <div><b>Tapu/Çizim Alanı:</b> <span style="color:#ea580c; font-weight:800;">${area.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²</span> • <b>Çevre:</b> ${perim.toFixed(2)} m • <b>Köşe:</b> ${pts.length}</div>
          <div style="font-family:monospace; font-size:11px; color:#475569;">Ağırlık Merkezi: Y (Sağa)=${cx.toFixed(3)} &nbsp; X (Yukarı)=${cy.toFixed(3)}</div>
        </div>
        <div style="font-size:11.5px; font-weight:700; color:#475569;">HIZLI TAKS / EMSAL TABAN ALANI TABLOSU</div>
        <table style="width:100%; border-collapse:collapse; font-size:11.5px; border:1px solid #cbd5e1;">
          <thead style="background:#f8fafc;">
            <tr>
              <th style="padding:5px 8px; text-align:left; border-bottom:1px solid #cbd5e1;">TAKS</th>
              <th style="padding:5px 8px; text-align:right; border-bottom:1px solid #cbd5e1;">Taban (1 Kat)</th>
              <th style="padding:5px 8px; text-align:right; border-bottom:1px solid #cbd5e1;">2 Kat</th>
              <th style="padding:5px 8px; text-align:right; border-bottom:1px solid #cbd5e1;">3 Kat</th>
              <th style="padding:5px 8px; text-align:right; border-bottom:1px solid #cbd5e1;">4 Kat</th>
            </tr>
          </thead>
          <tbody>${taksRows}</tbody>
        </table>
      </div>
    `;
    showModal("Parsel & Hızlı TAKS İmar Özeti", html);
  };
}

// 5. İŞLEM & ÖLÇÜM MENÜSÜ: Çizime Çizgi / Alan Çiz, Paralel (Offset), Çizgi↔Alan, Geri Al
const btnDrawPolyline = document.getElementById('btnDrawPolyline');
if (btnDrawPolyline) {
  btnDrawPolyline.onclick = () => {
    cad.startDrawMode('Polyline', 'CIZIM_HAT');
    setActiveModeBtn(btnDrawPolyline);
  };
}

const btnDrawPolygon = document.getElementById('btnDrawPolygon');
if (btnDrawPolygon) {
  btnDrawPolygon.onclick = () => {
    cad.startDrawMode('Polygon', 'CIZIM_ALAN');
    setActiveModeBtn(btnDrawPolygon);
  };
}

const btnOffsetLine = document.getElementById('btnOffsetLine');
if (btnOffsetLine) {
  btnOffsetLine.onclick = () => {
    const e = cad.selected;
    if (!e || (e.kind !== 'Line' && e.kind !== 'Polyline') || !e.points || e.points.length < 2) {
      showModal("Paralel (Offset) Hat", "Lütfen önce paralel atmak istediğiniz bir <b>Çizgi</b> veya <b>Kırık Hat</b> seçin.");
      return;
    }
    const wrap = document.createElement('div');
    wrap.className = 'tkgm-form-container';
    wrap.innerHTML = `
      <div style="font-size:12px; color:#334155;">Seçili hat (<b>${cad.calcLength(e.points, false).toFixed(2)} m</b>) için paralel mesafesi ve yönü belirleyin:</div>
      <div class="tkgm-row">
        <div class="tkgm-col">
          <label>Paralel Mesafesi (metre)</label>
          <input id="offDistInp" type="number" step="0.5" min="0.05" value="5" class="tkgm-input" />
        </div>
        <div class="tkgm-col">
          <label>Yön / Taraf</label>
          <select id="offSideSel" class="tkgm-select">
            <option value="left">Sol Taraf (+)</option>
            <option value="right">Sağ Taraf (−)</option>
            <option value="both">Her İki Taraf (± Koridor)</option>
          </select>
        </div>
      </div>
      <div class="tkgm-col">
        <label>Hedef Tabaka</label>
        <input id="offLayerInp" type="text" value="PARALEL_HAT" class="tkgm-input" />
      </div>
    `;
    const btnCancel = document.createElement('button');
    btnCancel.className = 'modal-btn';
    btnCancel.textContent = 'İPTAL';
    btnCancel.onclick = closeModal;

    const btnRun = document.createElement('button');
    btnRun.className = 'modal-btn primary';
    btnRun.textContent = '📐 PARALEL AT';
    btnRun.onclick = () => {
      const dist = parseFloat(wrap.querySelector('#offDistInp').value);
      const side = wrap.querySelector('#offSideSel').value;
      const lyr = wrap.querySelector('#offLayerInp').value.trim() || 'PARALEL_HAT';
      const res = cad.offsetSelectedLine(dist, side, lyr);
      if (!res.success) {
        showModal("Uyarı", escapeHtml(res.error));
        return;
      }
      closeModal();
      hudSelection.textContent = `📐 ${res.count} paralel hat oluşturuldu (${dist} m • Tabaka: ${res.layerName})`;
    };
    showModal("Çizgiye Paralel (Offset) At", wrap, null, [btnCancel, btnRun]);
  };
}

const btnConvertGeometry = document.getElementById('btnConvertGeometry');
if (btnConvertGeometry) {
  btnConvertGeometry.onclick = () => {
    const res = cad.convertSelectedGeometry();
    if (!res.success) {
      showModal("Geometri Dönüştür", escapeHtml(res.error));
      return;
    }
    if (res.action === 'toPolygon') {
      hudSelection.textContent = `🔀 Kırık hat kapalı alana dönüştürüldü (Alan: ${res.area.toFixed(2)} m² • Çevre: ${res.perimeter.toFixed(2)} m)`;
    } else {
      hudSelection.textContent = `🔀 Kapalı alan ${res.count} adet ayrı kenar çizgisine ayrıldı`;
    }
  };
}

const btnUndoEdit = document.getElementById('btnUndoEdit');
if (btnUndoEdit) {
  btnUndoEdit.onclick = () => {
    const res = cad.undoLastEdit();
    hudSelection.textContent = res.success
      ? `↩ Geri alındı: ${res.label}`
      : (res.message || 'Geri alınacak proje işlemi yok');
  };
}

// 6. NOKTA & SNAP MENÜSÜ: Toplu Nokta İçe Aktar Kısayolu
const btnMenuImportPoints = document.getElementById('btnMenuImportPoints');
if (btnMenuImportPoints) {
  btnMenuImportPoints.onclick = () => {
    if (typeof openImportPointsModal === 'function') openImportPointsModal();
  };
}

// 7. GÖRÜNÜM MENÜSÜ: Koordinat Izgarası (Grid), Performans Modu, Kısayollar Rehberi
const btnToggleGrid = document.getElementById('btnToggleGrid');
const gridStatusLabel = document.getElementById('gridStatusLabel');
if (btnToggleGrid) {
  btnToggleGrid.onclick = () => {
    cad.showGrid = !cad.showGrid;
    cad.requestRender();
    if (gridStatusLabel) gridStatusLabel.textContent = cad.showGrid ? 'Açık' : 'Kapalı';
    hudSelection.textContent = `🧭 Koordinat ızgarası (Grid): ${cad.showGrid ? 'Açık' : 'Kapalı'}`;
  };
}

const btnTogglePerfMode = document.getElementById('btnTogglePerfMode');
const perfModeStatusLabel = document.getElementById('perfModeStatusLabel');
if (btnTogglePerfMode) {
  btnTogglePerfMode.onclick = () => {
    cad.performanceMode = !cad.performanceMode;
    cad.requestRender();
    if (perfModeStatusLabel) perfModeStatusLabel.textContent = cad.performanceMode ? 'Açık' : 'Kapalı';
    hudSelection.textContent = `⚡ Performans modu: ${cad.performanceMode ? 'Açık (Büyük çizim hızlandırma)' : 'Kapalı (Tam detay)'}`;
  };
}

const btnShortcutsHelp = document.getElementById('btnShortcutsHelp');
if (btnShortcutsHelp) {
  btnShortcutsHelp.onclick = () => {
    const shortcuts = [
      ['Ctrl + O', 'NCZ Dosyası Aç'],
      ['Ctrl + S', 'Projeyi Kaydet (.esocad.json)'],
      ['Ctrl + L', 'Tabakalar Panelini Aç / Kapat'],
      ['Ctrl + C', 'Seçili Obje Koordinatlarını Panoya Kopyala'],
      ['Ctrl + Z / Y', 'Önceki / Sonraki Görünüme Git'],
      ['Home', 'Tüm Projeyi Ekrana Sığdır'],
      ['F3', 'Snap (Yakalama) Motorunu Aç / Kapat'],
      ['N', 'Nokta Adlarını Aç / Kapat'],
      ['S / Esc', 'Seçim Moduna Dön / Aktif İşlemi İptal Et'],
      ['W', 'Pencere / Kutu Seçimi'],
      ['M / K', 'Mesafe / Kırık Hat Ölçümü'],
      ['A / Shift+A', 'Alan Sorgula / Serbest Çokgen Alanı'],
      ['Shift+K / Shift+D', '3 Nokta Açı / Hatta Dik Ayak-Dik Boy'],
      ['Del', 'Seçili Objeyi Çizimden Sil'],
      ['F11', 'Tam Ekran Modu']
    ];
    const rows = shortcuts.map(([k, d]) => `<tr>
      <td style="padding:5px 8px; border-bottom:1px solid #e2e8f0;"><kbd style="background:#f1f5f9; border:1px solid #cbd5e1; border-radius:3px; padding:1px 6px; font-family:monospace; font-size:11px; font-weight:700;">${k}</kbd></td>
      <td style="padding:5px 8px; border-bottom:1px solid #e2e8f0; color:#334155;">${d}</td>
    </tr>`).join('');
    showModal("Klavye Kısayolları Rehberi", `<table style="width:100%; border-collapse:collapse; font-size:12px;"><tbody>${rows}</tbody></table>`);
  };
}

// =========================================================================
// HARİTADAN TIKLAYARAK CANLI TKGM PARSEL GÖSTERME (TKGM_PICK)
// =========================================================================
const btnTkgmPickMode = document.getElementById('btnTkgmPickMode');
const qBtnTkgmPick = document.getElementById('qBtnTkgmPick');
let tkgmPickBusy = false;

function syncTkgmPickButtons() {
  const isOn = (cad.queryMode === cad.QueryMode.TKGM_PICK);
  if (qBtnTkgmPick) qBtnTkgmPick.classList.toggle('active', isOn);
  if (btnTkgmPickMode) btnTkgmPickMode.classList.toggle('active-mode', isOn);
}

function toggleTkgmPickMode(forceState = null) {
  const currentlyOn = (cad.queryMode === cad.QueryMode.TKGM_PICK);
  const nextOn = (forceState !== null) ? !!forceState : !currentlyOn;

  if (nextOn) {
    cad.cancelBoxSelect();
    cad.setQueryMode(cad.QueryMode.TKGM_PICK);
    setActiveModeBtn(btnTkgmPickMode);
    hudSelection.textContent = "📍 TIKLA PARSEL MODU AKTİF • Haritada herhangi bir yere tıklayarak canlı TKGM parselini gösterin (Çıkmak için Esc)";
  } else {
    cad.setQueryMode(cad.QueryMode.SELECT);
    setActiveModeBtn(document.getElementById('btnQuerySelect'));
    hudSelection.textContent = "SEÇİM MODU • Tıkla Parsel modu kapatıldı";
  }
  syncTkgmPickButtons();
}

if (btnTkgmPickMode) btnTkgmPickMode.onclick = () => toggleTkgmPickMode();
if (qBtnTkgmPick) qBtnTkgmPick.onclick = () => toggleTkgmPickMode();

// Başka bir moda geçildiğinde veya Esc basıldığında Tıkla Parsel butonlarının görünümünü senkronize et
const _origSetQueryMode = cad.setQueryMode.bind(cad);
cad.setQueryMode = (mode) => {
  _origSetQueryMode(mode);
  syncTkgmPickButtons();
};

cad.onTkgmMapClick = async ({ lat, lon }) => {
  if (tkgmPickBusy) return;
  tkgmPickBusy = true;
  hudSelection.textContent = `🔍 TKGM Parsel sorgulanıyor (${lat.toFixed(5)}°K, ${lon.toFixed(5)}°D)...`;

  try {
    const resp = await fetch(`/api/tkgm/koordinat/${lat.toFixed(7)}/${lon.toFixed(7)}`);
    const data = await resp.json();

    if (!resp.ok || !data || data.error || (!data.geometry && (!data.features || data.features.length === 0))) {
      cad.activeBeacon = null;
      cad.requestRender();
      hudSelection.textContent = (data && data.error)
        ? `⚠ ${data.error}`
        : `⚠ Bu noktada (${lat.toFixed(5)}°, ${lon.toFixed(5)}°) kayıtlı TKGM parseli bulunamadı`;
      return;
    }

    // Kamerayı zıplatmadan (focus=false) tam tıklanan yere parseli çiz
    const result = cad.addTkgmParcel(data, false);
    if (!result || !result.success) {
      hudSelection.textContent = `⚠ ${result ? result.error : 'Parsel çizilemedi'}`;
      return;
    }

    renderLayersList();
    if (typeof refreshPointListIfOpen === 'function') refreshPointListIfOpen();

    const p = result.props || {};
    const adaNo = p.adaNo || p.ada || '-';
    const parselNo = p.parselNo || p.parsel || '-';
    const ilAd = p.ilAd || '';
    const ilceAd = p.ilceAd || '';
    const mahAd = p.mahalleAd || '';
    const alan = p.alan || result.area.toFixed(2);
    const nitelik = p.nitelik || '';

    // Tıkla Parsel ile gelen GeoJSON verisini kalıcı Parsel Sorgu hafızasına kaydet ve paneli güncelle
    const feature = (data && data.type === 'FeatureCollection' && Array.isArray(data.features))
      ? data.features[0]
      : data;
    const parcelRecord = {
      id: result.id,
      ilAd,
      ilceAd,
      mahalleAd: mahAd,
      adaNo,
      parselNo,
      alan,
      nitelik,
      mevkii: p.mevkii || '',
      pafta: p.pafta || '',
      cm: result.cm || 33,
      targetProjCode: result.targetProjCode || 'ITRF33',
      cadArea: result.area,
      perimeter: result.perimeter,
      date: new Date().toLocaleString('tr-TR'),
      source: 'Tıkla Parsel',
      geojsonData: feature
    };

    saveParcelToStorage(parcelRecord);
    updateSavedParcelsBadge();
    if (typeof renderSavedParcelsInPanel === 'function') {
      renderSavedParcelsInPanel(savedSearchInput ? savedSearchInput.value : '');
    }
    if (typeof showParcelResultBox === 'function') {
      showParcelResultBox(parcelRecord);
    }
    if (typeof setPanelStatus === 'function') {
      setPanelStatus(`✓ Tıkla Parsel kaydedildi: ${mahAd || ilceAd} ${adaNo}/${parselNo} (${alan} m²)`, 'success');
    }

    const loc = [ilAd, ilceAd, mahAd].filter(Boolean).join(' / ');
    const summaryMsg = `${loc ? loc + ' • ' : ''}Ada ${adaNo} / Parsel ${parselNo} • Tapu: ${alan} m²${nitelik ? ' (' + nitelik + ')' : ''}`;
    hudSelection.textContent = `✔ ${summaryMsg} • Çizim: ${result.area.toFixed(2)} m² (Kayıtlılara eklendi)`;
    showToast(`${summaryMsg} — Kayıtlılara eklendi`, 'success', 3400);
  } catch (err) {
    cad.activeBeacon = null;
    cad.requestRender();
    hudSelection.textContent = `⚠ TKGM parsel sorgusu başarısız oldu: ${err.message || 'Bağlantı hatası'}`;
    showToast("TKGM parsel sorgusu başarısız oldu.", 'error');
  } finally {
    tkgmPickBusy = false;
  }
};

// =========================================================================
// KULLANICI TERCİHLERİ KALICI HAFIZASI & DEL TUŞU GERİ ALINABİLİR SİLME
// =========================================================================
const ESOCAD_PREFS_KEY = 'esocad_user_prefs_v1';
let currentUiAccent = 'orange'; // 'orange' | 'turquoise'

function setUiAccent(mode, notify = false) {
  currentUiAccent = (mode === 'turquoise') ? 'turquoise' : 'orange';
  if (currentUiAccent === 'turquoise') {
    document.documentElement.setAttribute('data-accent', 'turquoise');
  } else {
    document.documentElement.removeAttribute('data-accent');
  }

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', currentUiAccent === 'turquoise' ? '#0891b2' : '#ea580c');

  const lbl = document.getElementById('accentColorLabel');
  if (lbl) lbl.textContent = currentUiAccent === 'turquoise' ? 'Turkuaz & Beyaz' : 'Turuncu & Beyaz';

  const btnO = document.getElementById('btnAccentOrange');
  const btnT = document.getElementById('btnAccentTurquoise');
  if (btnO) btnO.classList.toggle('active', currentUiAccent === 'orange');
  if (btnT) btnT.classList.toggle('active', currentUiAccent === 'turquoise');

  saveUserPrefs();
  if (notify) {
    const name = currentUiAccent === 'turquoise' ? 'Turkuaz & Beyaz' : 'Turuncu & Beyaz';
    hudSelection.textContent = `Arayüz rengi değiştirildi: ${name}`;
    showToast(`Arayüz rengi: ${name}`, 'success', 2200);
  }
}

const btnToggleAccentColor = document.getElementById('btnToggleAccentColor');
if (btnToggleAccentColor) {
  btnToggleAccentColor.onclick = () => {
    setUiAccent(currentUiAccent === 'orange' ? 'turquoise' : 'orange', true);
  };
}
const btnAccentOrange = document.getElementById('btnAccentOrange');
if (btnAccentOrange) btnAccentOrange.onclick = () => setUiAccent('orange', true);
const btnAccentTurquoise = document.getElementById('btnAccentTurquoise');
if (btnAccentTurquoise) btnAccentTurquoise.onclick = () => setUiAccent('turquoise', true);

function saveUserPrefs() {
  try {
    const prefs = {
      lineWidthScale: cad.lineWidthScale,
      showGrid: !!cad.showGrid,
      snapEnabled: !!cad.snapEnabled,
      showMinimap: !!cad.showMinimap,
      uiAccent: currentUiAccent
    };
    localStorage.setItem(ESOCAD_PREFS_KEY, JSON.stringify(prefs));
  } catch (e) {}
}

function restoreUserPrefs() {
  try {
    const raw = localStorage.getItem(ESOCAD_PREFS_KEY);
    if (!raw) return;
    const p = JSON.parse(raw);
    if (p.uiAccent === 'turquoise' || p.uiAccent === 'orange') {
      setUiAccent(p.uiAccent, false);
    }
    if (Number.isFinite(p.lineWidthScale) && p.lineWidthScale >= 0.4 && p.lineWidthScale <= 4.0) {
      cad.setLineWidthScale(p.lineWidthScale);
      if (typeof updateLineWidthUI === 'function') updateLineWidthUI(p.lineWidthScale);
    }
    if (typeof p.showGrid === 'boolean') {
      cad.showGrid = p.showGrid;
      const gl = document.getElementById('gridStatusLabel');
      if (gl) gl.textContent = p.showGrid ? 'Açık' : 'Kapalı';
    }
    if (typeof p.snapEnabled === 'boolean') {
      cad.snapEnabled = p.snapEnabled;
      const st = document.getElementById('snapStatusText');
      if (st) st.textContent = `Snap Motoru: ${p.snapEnabled ? 'Açık' : 'Kapalı'}`;
      const bs = document.getElementById('bBtnSnap');
      if (bs) bs.classList.toggle('active', p.snapEnabled);
    }
    if (typeof p.showMinimap === 'boolean' && !p.showMinimap) {
      cad.showMinimap = false;
      const mc = document.getElementById('minimapContainer');
      if (mc) mc.classList.add('hidden');
      const bm = document.getElementById('bBtnMinimap');
      if (bm) bm.classList.remove('active');
    }
    cad.requestRender();
  } catch (e) {}
}

// Tercih değişimlerinde otomatik kaydet & Del tuşunu geri alınabilir silmeye bağla
window.addEventListener('beforeunload', saveUserPrefs);
window.addEventListener('keydown', (e) => {
  if (e.key === 'Delete' && cad.selected) {
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    e.preventDefault();
    const res = cad.deleteSelectedEntities(false);
    if (res.success) {
      hudSelection.textContent = `🗑️ Seçili obje silindi (İşlem & Ölçüm → Geri Al ile kurtarılabilir)`;
      showToast('Seçili obje silindi (Geri Al ile kurtarılabilir)', 'info');
    }
  }
});

restoreUserPrefs();


// ============================================================================
// 60 FPS ÇOKLU İKİLİ VEKTÖR İMAR PLANI MOTORU (CİHANBEYLİ, KANDİL & YAPALI)
// ============================================================================
(function initImarBinaryModule() {
  const overlay = document.getElementById('imarSvgOverlay');
  if (overlay) {
    overlay.innerHTML = '';
    overlay.classList.remove('visible');
  }

  const IMAR_CATALOG = [
    {
      id: 'cihanbeyli',
      title: 'Cihanbeyli Merkez',
      shortTitle: 'Cihanbeyli',
      fullTitle: 'Cihanbeyli Merkez İmar Planı',
      summary: '38.5K obje • 13 tabaka',
      binUrl: 'imar_cihanbeyli.esobin',
      svgUrl: 'imar_cihanbeyli.svg',
      svgDownload: 'IMARCIHANBEYLI_ITRF33.svg'
    },
    {
      id: 'kandil',
      title: 'Kandil Mahallesi',
      shortTitle: 'Kandil',
      fullTitle: 'Kandil Mahallesi İmar Planı',
      summary: '5.1K obje • 13 tabaka',
      binUrl: 'imar_kandil.esobin',
      svgUrl: 'imar_kandil.svg',
      svgDownload: 'KANDIL_IMAR_ITRF33.svg'
    },
    {
      id: 'yapali',
      title: 'Yapalı Mahallesi',
      shortTitle: 'Yapalı',
      fullTitle: 'Yapalı Mahallesi İmar Planı',
      summary: '60.3K obje • 132 tabaka',
      binUrl: 'imar_yapali.esobin',
      svgUrl: 'imar_yapali.svg',
      svgDownload: 'YAPALI_IMAR_ITRF33.svg'
    }
  ];
  const CATALOG_BY_ID = new Map(IMAR_CATALOG.map(c => [c.id, c]));

  const loadingPlans = new Set();
  let userPickedStyle = false;
  let activeLayerPlanId = 'cihanbeyli';

  const imarMenuPanel = document.getElementById('menu-imar');
  const cardsListEl = document.getElementById('imarPlanCardsList');
  const activeCountPill = document.getElementById('imarActiveCountPill');
  const btnPlansAllOn = document.getElementById('btnImarPlansAllOn');
  const btnPlansAllOff = document.getElementById('btnImarPlansAllOff');
  const btnWithSat = document.getElementById('btnImarWithSatellite');
  const btnToggleTexts = document.getElementById('btnToggleImarTexts');
  const lblTexts = document.getElementById('imarTextsStatusLabel');
  const selLayerPlan = document.getElementById('selImarLayerPlan');
  const inpLayerSearch = document.getElementById('inpImarLayerSearch');
  const layerListEl = document.getElementById('imarLayerToggleList');
  const btnAllOn = document.getElementById('btnImarLayersAllOn');
  const btnAllOff = document.getElementById('btnImarLayersAllOff');
  const btnInfo = document.getElementById('btnImarSvgInfo');
  const imarMenuBtn = document.querySelector('.menubar-btn[data-menu="menu-imar"]');

  // İmar menüsü içindeki buton/input tıklamalarının menüyü kapatmasını engelle
  if (imarMenuPanel) {
    imarMenuPanel.addEventListener('click', (e) => e.stopPropagation());
  }

  function getPlan(planId) {
    return cad.imarPlans ? cad.imarPlans.get(planId) : null;
  }

  function isPlanVisible(planId) {
    const p = getPlan(planId);
    return !!(p && p.loaded && p.visible);
  }

  function getVisiblePlanIds() {
    return IMAR_CATALOG.map(c => c.id).filter(isPlanVisible);
  }

  function syncPlanSelector() {
    if (!selLayerPlan) return;
    selLayerPlan.innerHTML = IMAR_CATALOG.map(c => {
      const vis = isPlanVisible(c.id);
      const sel = c.id === activeLayerPlanId ? 'selected' : '';
      return `<option value="${c.id}" ${sel}>${c.shortTitle}${vis ? ' ●' : ''}</option>`;
    }).join('');
  }

  function renderImarPlanCards() {
    if (!cardsListEl) return;
    cardsListEl.innerHTML = '';

    for (const cat of IMAR_CATALOG) {
      const plan = getPlan(cat.id);
      const vis = !!(plan && plan.loaded && plan.visible);
      const busy = loadingPlans.has(cat.id);

      const card = document.createElement('div');
      card.className = 'imar-plan-card' + (vis ? ' active' : '');

      const main = document.createElement('label');
      main.className = 'imar-plan-card-main';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = vis;
      cb.disabled = busy;
      cb.onchange = () => setPlanVisible(cat.id, cb.checked, cb.checked);

      const txt = document.createElement('span');
      txt.className = 'imar-plan-card-text';
      const subText = busy
        ? 'Yükleniyor...'
        : (plan && plan.meta ? `${plan.meta.totalEntities.toLocaleString('tr-TR')} obje • ${plan.meta.layers.length} tabaka` : cat.summary);
      txt.innerHTML = `<span class="imar-plan-name">${escapeHtml(cat.title)}</span><span class="imar-plan-sub">${escapeHtml(subText)}</span>`;

      main.appendChild(cb);
      main.appendChild(txt);

      const acts = document.createElement('div');
      acts.className = 'imar-plan-actions';

      // Odaklan (Target)
      const btnFocus = document.createElement('button');
      btnFocus.type = 'button';
      btnFocus.className = 'imar-plan-act-btn';
      btnFocus.title = `${cat.title} planına odaklan`;
      btnFocus.innerHTML = `<svg class="cad-ico sm"><use href="#ico-target"/></svg>`;
      btnFocus.onclick = async (e) => {
        e.stopPropagation();
        await focusOnPlan(cat.id);
      };

      // Tabakalarını Göster
      const btnLayers = document.createElement('button');
      btnLayers.type = 'button';
      btnLayers.className = 'imar-plan-act-btn';
      btnLayers.title = `${cat.title} tabakalarını listele`;
      btnLayers.innerHTML = `<svg class="cad-ico sm"><use href="#ico-layers"/></svg>`;
      btnLayers.onclick = async (e) => {
        e.stopPropagation();
        if (!getPlan(cat.id)?.loaded) {
          await setPlanVisible(cat.id, true, false);
        }
        activeLayerPlanId = cat.id;
        syncPlanSelector();
        renderImarLayerToggles(cat.id);
      };

      // Koordinatlı SVG İndir
      const btnSvg = document.createElement('button');
      btnSvg.type = 'button';
      btnSvg.className = 'imar-plan-act-btn';
      btnSvg.title = `${cat.title} koordinatlı SVG indir (.svg)`;
      btnSvg.innerHTML = `<svg class="cad-ico sm"><use href="#ico-download"/></svg>`;
      btnSvg.onclick = (e) => {
        e.stopPropagation();
        const a = document.createElement('a');
        a.href = cat.svgUrl;
        a.download = cat.svgDownload;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        showToast(`${cat.title} koordinatlı SVG indiriliyor...`, 'success');
      };

      acts.appendChild(btnFocus);
      acts.appendChild(btnLayers);
      acts.appendChild(btnSvg);

      card.appendChild(main);
      card.appendChild(acts);
      cardsListEl.appendChild(card);
    }
  }

  function applyImarVisualSettings() {
    const ov = cad.imarOverlay;
    const visIds = getVisiblePlanIds();
    const anyVis = visIds.length > 0;
    ov.visible = anyVis;

    if (activeCountPill) {
      activeCountPill.textContent = `${visIds.length} / ${IMAR_CATALOG.length} Açık`;
      activeCountPill.classList.toggle('has-active', anyVis);
    }
    if (imarMenuBtn) imarMenuBtn.classList.toggle('accent', anyVis);
    if (lblTexts) lblTexts.textContent = `Yazılar: ${ov.showTexts ? 'Açık' : 'Kapalı'}`;
    if (btnToggleTexts) btnToggleTexts.classList.toggle('active', ov.showTexts);

    document.querySelectorAll('[data-imar-style]').forEach(el => {
      el.classList.toggle('active', el.dataset.imarStyle === ov.styleMode);
    });
    document.querySelectorAll('[data-imar-opacity]').forEach(el => {
      el.classList.toggle('active', Math.abs(parseFloat(el.dataset.imarOpacity) - ov.opacity) < 0.01);
    });

    renderImarPlanCards();
    syncPlanSelector();
    cad.requestRender();
  }

  function renderImarLayerToggles(planId = activeLayerPlanId) {
    const plan = getPlan(planId);
    if (!layerListEl) return;
    if (!plan || !plan.meta || !Array.isArray(plan.meta.layers)) {
      layerListEl.innerHTML = '<div class="imar-layer-empty">Tabakaları görmek için yukarıdan bir plan açın.</div>';
      return;
    }
    activeLayerPlanId = planId;
    const q = (inpLayerSearch ? inpLayerSearch.value.trim() : '').toLocaleLowerCase('tr-TR');
    const filtered = q
      ? plan.meta.layers.filter(l => l.name.toLocaleLowerCase('tr-TR').includes(q))
      : plan.meta.layers;

    if (filtered.length === 0) {
      layerListEl.innerHTML = '<div class="imar-layer-empty">Aramaya uygun tabaka bulunamadı.</div>';
      return;
    }

    layerListEl.innerHTML = '';
    for (const lyr of filtered) {
      const row = document.createElement('label');
      row.className = 'imar-layer-toggle-row';

      const left = document.createElement('span');
      left.className = 'imar-layer-toggle-left';

      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = !plan.hiddenLayers.has(lyr.id);
      cb.onchange = () => {
        if (cb.checked) plan.hiddenLayers.delete(lyr.id);
        else plan.hiddenLayers.add(lyr.id);
        cad.requestRender();
      };

      const sw = document.createElement('span');
      sw.className = 'imar-layer-swatch';
      sw.style.background = lyr.color || '#334155';

      const nm = document.createElement('span');
      nm.textContent = lyr.name;

      left.appendChild(cb);
      left.appendChild(sw);
      left.appendChild(nm);

      const cnt = document.createElement('span');
      cnt.className = 'imar-layer-cnt';
      cnt.textContent = lyr.count.toLocaleString('tr-TR');

      row.appendChild(left);
      row.appendChild(cnt);
      layerListEl.appendChild(row);
    }
  }

  async function ensureImarBinLoaded(planId = 'cihanbeyli') {
    const existing = getPlan(planId);
    if (existing && existing.loaded && existing.meta) return true;
    if (loadingPlans.has(planId)) return false;
    const cat = CATALOG_BY_ID.get(planId);
    if (!cat) return false;

    loadingPlans.add(planId);
    renderImarPlanCards();
    const t0 = performance.now();
    try {
      const resp = await fetch(cat.binUrl, { cache: 'no-cache' });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const ab = await resp.arrayBuffer();
      const meta = cad.loadImarBinary(ab, planId);
      const ms = Math.round(performance.now() - t0);
      console.info(`[EsoCAD] ${cat.fullTitle} (.esobin) ${ms} ms içinde yüklendi (${meta.totalEntities} obje, ${meta.layers.length} tabaka)`);
      return true;
    } catch (err) {
      showToast(`${cat.title} yüklenemedi: ${err.message}`, 'error', 4000);
      return false;
    } finally {
      loadingPlans.delete(planId);
    }
  }

  function ensureCanvasCameraForPlan(planId, forceZoom = false) {
    const plan = getPlan(planId);
    if (!plan || !plan.meta) return;
    const m = plan.meta;
    const hasEntities = cad.entities && cad.entities.length > 0;

    if (cad.projection === 'NONE' || !cad.projection) {
      cad.projection = m.projection || 'ITRF33';
      if (projLabel) projLabel.textContent = 'ITRF96 / TM33';
    }

    const otherVisible = Array.from(cad.imarPlans.values()).some(p => p.id !== planId && p.visible);
    if (!hasEntities && !otherVisible) {
      cad.minX = m.minX;
      cad.maxX = m.maxX;
      cad.minY = m.minY;
      cad.maxY = m.maxY;
      cad.zoom = 1.0;
      cad.ox = 0;
      cad.oy = 0;
      cad.navUpdate();
      cad.requestRender();
      return;
    }

    const tl = cad.worldAt(0, 0);
    const br = cad.worldAt(cad.width || 800, cad.height || 600);
    const vpMinX = Math.min(tl.x, br.x), vpMaxX = Math.max(tl.x, br.x);
    const vpMinY = Math.min(tl.y, br.y), vpMaxY = Math.max(tl.y, br.y);
    const overlaps = !(vpMaxX < m.minX || vpMinX > m.maxX || vpMaxY < m.minY || vpMinY > m.maxY);

    if (forceZoom || !overlaps) {
      cad.zoomToBounds(m.minX, m.maxX, m.minY, m.maxY, true);
    } else {
      cad.requestRender();
    }
  }

  async function setPlanVisible(planId, on, zoomToPlan = false) {
    const cat = CATALOG_BY_ID.get(planId);
    if (!cat) return;
    if (on) {
      const ok = await ensureImarBinLoaded(planId);
      if (!ok) {
        renderImarPlanCards();
        return;
      }
      const plan = getPlan(planId);
      if (!plan) return;
      plan.visible = true;
      activeLayerPlanId = planId;
      if (!userPickedStyle && cad.satelliteEnabled) {
        cad.imarOverlay.styleMode = 'satellite';
      } else if (!userPickedStyle && !cad.satelliteEnabled) {
        cad.imarOverlay.styleMode = 'color';
      }
      ensureCanvasCameraForPlan(planId, zoomToPlan);
      applyImarVisualSettings();
      renderImarLayerToggles(planId);
      hudSelection.textContent = `${cat.fullTitle} açık (${plan.meta.totalEntities.toLocaleString('tr-TR')} obje • 60 FPS • ${plan.meta.projection})`;
      showToast(`${cat.fullTitle} açıldı (${plan.meta.layers.length} tabaka • 60 FPS)`, 'success', 2600);
    } else {
      const plan = getPlan(planId);
      if (plan) plan.visible = false;
      applyImarVisualSettings();
      hudSelection.textContent = `${cat.fullTitle} kapatıldı`;
    }
  }

  async function focusOnPlan(planId) {
    const p = getPlan(planId);
    if (!p || !p.visible) {
      await setPlanVisible(planId, true, true);
    } else {
      activeLayerPlanId = planId;
      syncPlanSelector();
      renderImarLayerToggles(planId);
      cad.zoomToBounds(p.meta.minX, p.meta.maxX, p.meta.minY, p.meta.maxY, true);
      hudSelection.textContent = `${CATALOG_BY_ID.get(planId).fullTitle} sınırlarına odaklanıldı`;
    }
    closeAllMenus();
  }

  if (btnPlansAllOn) {
    btnPlansAllOn.onclick = async () => {
      for (const cat of IMAR_CATALOG) {
        await setPlanVisible(cat.id, true, false);
      }
      // Tüm planları kapsayan genel sınıra odaklan
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of cad.imarPlans.values()) {
        if (p.visible && p.meta) {
          if (p.meta.minX < minX) minX = p.meta.minX;
          if (p.meta.maxX > maxX) maxX = p.meta.maxX;
          if (p.meta.minY < minY) minY = p.meta.minY;
          if (p.meta.maxY > maxY) maxY = p.meta.maxY;
        }
      }
      if (Number.isFinite(minX)) {
        if (!cad.entities || cad.entities.length === 0) {
          cad.minX = minX; cad.maxX = maxX; cad.minY = minY; cad.maxY = maxY;
          cad.zoom = 1.0; cad.ox = 0; cad.oy = 0;
          cad.navUpdate();
          cad.requestRender();
        } else {
          cad.zoomToBounds(minX, maxX, minY, maxY, true);
        }
      }
    };
  }

  if (btnPlansAllOff) {
    btnPlansAllOff.onclick = () => {
      for (const p of cad.imarPlans.values()) p.visible = false;
      applyImarVisualSettings();
      hudSelection.textContent = 'Tüm imar planları kapatıldı';
    };
  }

  if (btnWithSat) {
    btnWithSat.onclick = async () => {
      const targetId = getVisiblePlanIds()[0] || activeLayerPlanId || 'cihanbeyli';
      const ok = await ensureImarBinLoaded(targetId);
      if (!ok) return;
      const plan = getPlan(targetId);
      if (plan) plan.visible = true;
      cad.imarOverlay.styleMode = 'satellite';
      cad.projection = 'ITRF33';
      if (projLabel) projLabel.textContent = 'ITRF96 / TM33';
      cad.satelliteEnabled = true;
      if (satStatusLabel) satStatusLabel.textContent = 'Google Uydu: Açık';
      if (btnSatellite) btnSatellite.classList.add('active-mode');
      ensureCanvasCameraForPlan(targetId, true);
      applyImarVisualSettings();
      renderImarLayerToggles(targetId);
      showToast(`Google Uydu + ${CATALOG_BY_ID.get(targetId).fullTitle} açıldı`, 'success', 3000);
      closeAllMenus();
    };
  }

  if (btnToggleTexts) {
    btnToggleTexts.onclick = () => {
      cad.imarOverlay.showTexts = !cad.imarOverlay.showTexts;
      applyImarVisualSettings();
      hudSelection.textContent = `İmar Planı yazıları: ${cad.imarOverlay.showTexts ? 'Açık' : 'Kapalı'}`;
    };
  }

  document.querySelectorAll('[data-imar-style]').forEach(el => {
    el.addEventListener('click', async () => {
      userPickedStyle = true;
      cad.imarOverlay.styleMode = el.dataset.imarStyle || 'color';
      if (!cad.hasVisibleImarPlans()) await setPlanVisible(activeLayerPlanId || 'cihanbeyli', true, false);
      else applyImarVisualSettings();
    });
  });

  document.querySelectorAll('[data-imar-opacity]').forEach(el => {
    el.addEventListener('click', async () => {
      const val = parseFloat(el.dataset.imarOpacity);
      if (Number.isFinite(val)) cad.imarOverlay.opacity = val;
      if (!cad.hasVisibleImarPlans()) await setPlanVisible(activeLayerPlanId || 'cihanbeyli', true, false);
      else applyImarVisualSettings();
    });
  });

  if (selLayerPlan) {
    selLayerPlan.onchange = async () => {
      const id = selLayerPlan.value;
      activeLayerPlanId = id;
      if (!getPlan(id)?.loaded) {
        await setPlanVisible(id, true, false);
      } else {
        renderImarLayerToggles(id);
      }
    };
  }

  if (inpLayerSearch) {
    inpLayerSearch.oninput = () => renderImarLayerToggles(activeLayerPlanId);
  }

  function setAllImarLayers(visible) {
    const plan = getPlan(activeLayerPlanId);
    if (!plan || !plan.meta) return;
    plan.hiddenLayers.clear();
    if (!visible) {
      for (const lyr of plan.meta.layers) plan.hiddenLayers.add(lyr.id);
    }
    renderImarLayerToggles(activeLayerPlanId);
    cad.requestRender();
  }

  if (btnAllOn) btnAllOn.onclick = () => setAllImarLayers(true);
  if (btnAllOff) btnAllOff.onclick = () => setAllImarLayers(false);

  if (btnInfo) {
    btnInfo.onclick = async () => {
      closeAllMenus();
      const targetIds = getVisiblePlanIds();
      const showIds = targetIds.length > 0 ? targetIds : [activeLayerPlanId || 'cihanbeyli'];
      for (const id of showIds) await ensureImarBinLoaded(id);

      let blocks = '';
      for (const id of showIds) {
        const plan = getPlan(id);
        const cat = CATALOG_BY_ID.get(id);
        if (!plan || !plan.meta || !cat) continue;
        const m = plan.meta;
        blocks += `
          <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:7px; padding:9px 11px;">
            <div style="font-weight:700; color:#0f172a; margin-bottom:4px;">${escapeHtml(cat.fullTitle)} <span style="font-weight:600; color:#ea580c; font-size:11px;">(${escapeHtml(m.source)})</span></div>
            <div style="font-size:11.5px; color:#334155; line-height:1.55;">
              <b>Projeksiyon:</b> ${escapeHtml(m.crsLabel || m.projection)} (${escapeHtml(m.epsg || 'EPSG:5255')})<br>
              <b>Obje / Tabaka:</b> ${m.totalEntities.toLocaleString('tr-TR')} obje • ${m.layers.length} tabaka (ESOBIN 60 FPS)<br>
              <span style="font-family:monospace;">Y: ${m.minX.toFixed(1)} .. ${m.maxX.toFixed(1)} m &nbsp;|&nbsp; X: ${m.minY.toFixed(1)} .. ${m.maxY.toFixed(1)} m</span>
            </div>
          </div>
        `;
      }
      showModal('İmar Planları — Koordinat & Kapsam Bilgisi', `<div style="display:flex; flex-direction:column; gap:8px;">${blocks}</div>`);
    };
  }

  // İlk kart & seçici çizimi
  applyImarVisualSettings();
})();


// ============================================================================
// A4 PAFTA & ÇIKTI ÖNİZLEME STÜDYOSU (PENCERE SEÇ → YATAY / DİKEY A4 & PDF)
// ============================================================================
(function initA4PrintStudio() {
  const modalEl = document.getElementById('a4PrintModal');
  const stageEl = document.getElementById('a4PreviewStage');
  const sheetFrame = document.getElementById('a4SheetFrame');
  const previewCanvas = document.getElementById('a4PreviewCanvas');
  if (!modalEl || !previewCanvas) return;

  const btnMenuWindow = document.getElementById('btnPrintA4Window');
  const btnMenuCurrent = document.getElementById('btnPrintA4Current');
  const btnToggleA4Window = document.getElementById('btnToggleA4Window');
  const btnMenuA4Land = document.getElementById('btnMenuA4Land');
  const btnMenuA4Port = document.getElementById('btnMenuA4Port');
  const btnMenuA4Png = document.getElementById('btnMenuA4Png');
  const btnMenuA4Pdf = document.getElementById('btnMenuA4Pdf');
  const btnClose = document.getElementById('btnA4Close');
  const btnMinimize = document.getElementById('btnA4Minimize');
  const btnExpand = document.getElementById('btnA4Expand');
  const dragHandle = document.getElementById('a4DragHandle');
  const btnCancel = document.getElementById('btnA4Cancel');
  const btnReselect = document.getElementById('btnA4Reselect');
  const btnDownloadPng = document.getElementById('btnA4DownloadPng');
  const btnPrintPdf = document.getElementById('btnA4PrintPdf');
  const btnLandscape = document.getElementById('btnA4Landscape');
  const btnPortrait = document.getElementById('btnA4Portrait');

  const selScale = document.getElementById('selA4Scale');
  const selBgMode = document.getElementById('selA4BgMode');
  const chkTitleBlock = document.getElementById('chkA4TitleBlock');
  const chkNorthArrow = document.getElementById('chkA4NorthArrow');
  const chkFrame = document.getElementById('chkA4Frame');
  const chkScaleBar = document.getElementById('chkA4ScaleBar');
  const chkCoordGrid = document.getElementById('chkA4CoordGrid');
  const chkImarLayer = document.getElementById('chkA4ImarLayer');
  const titleFieldsWrap = document.getElementById('a4TitleFieldsWrap');
  const inpTitle = document.getElementById('inpA4Title');
  const inpSubtitle = document.getElementById('inpA4Subtitle');
  const inpAuthor = document.getElementById('inpA4Author');
  const scalePill = document.getElementById('a4ScalePill');
  const dimPill = document.getElementById('a4DimPill');
  const boundsInfo = document.getElementById('a4BoundsInfo');
  const printImg = document.getElementById('a4PrintImg');

  const state = {
    bounds: null,
    orientation: 'landscape', // 'landscape' (297x210) | 'portrait' (210x297)
    lastScaleDenom: 1000
  };

  function niceStep(raw) {
    if (!Number.isFinite(raw) || raw <= 0) return 10;
    const pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / pow;
    if (norm <= 1.2) return 1 * pow;
    if (norm <= 2.5) return 2 * pow;
    if (norm <= 6.0) return 5 * pow;
    return 10 * pow;
  }

  function formatScaleText(denom) {
    if (!Number.isFinite(denom) || denom <= 0) return '1 / —';
    const r = denom < 50 ? Math.round(denom) : (denom < 500 ? Math.round(denom / 5) * 5 : Math.round(denom / 10) * 10);
    return `1 / ${Math.max(1, r).toLocaleString('tr-TR')}`;
  }

  function getProjDisplayName() {
    const map = {
      NONE: 'Yerel CAD (Projeksiyonsuz)',
      ITRF33: 'ITRF96 / TM33 (3°)',
      ITRF30: 'ITRF96 / TM30 (3°)',
      ITRF36: 'ITRF96 / TM36 (3°)',
      ITRF27: 'ITRF96 / TM27 (3°)',
      ED50_TM33: 'ED50 / TM33 (3°)',
      ED50_TM30: 'ED50 / TM30 (3°)',
      ED50_TM36: 'ED50 / TM36 (3°)',
      ED50_TM27: 'ED50 / TM27 (3°)',
      UTM35: 'WGS84 / UTM 35',
      UTM36: 'WGS84 / UTM 36',
      UTM37: 'WGS84 / UTM 37'
    };
    return map[cad.projection] || cad.projection || 'Yerel CAD';
  }

  // Tam A4 pafta kompozisyonu (297x210 mm Yatay veya 210x297 mm Dikey, istenen DPI'da)
  function composeA4Sheet(targetCanvas, dpi = 120, forceWhiteBg = false) {
    if (!state.bounds) return null;

    const isLand = state.orientation === 'landscape';
    const pageWmm = isLand ? 297 : 210;
    const pageHmm = isLand ? 210 : 297;
    const pxPerMm = dpi / 25.4;

    const W = Math.round(pageWmm * pxPerMm);
    const H = Math.round(pageHmm * pxPerMm);
    targetCanvas.width = W;
    targetCanvas.height = H;
    const ctx = targetCanvas.getContext('2d');

    // Beyaz A4 Kağıt Zemini
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const showTitle = chkTitleBlock ? chkTitleBlock.checked : false;
    const showNorth = chkNorthArrow ? chkNorthArrow.checked : true;
    const showFrame = chkFrame ? chkFrame.checked : true;
    const showScaleBar = chkScaleBar ? chkScaleBar.checked : false;
    const showCoords = chkCoordGrid ? chkCoordGrid.checked : false;
    const showImar = chkImarLayer ? chkImarLayer.checked : true;
    const bgMode = forceWhiteBg ? 'white' : (selBgMode ? selBgMode.value : 'current');
    const reqScale = selScale ? (parseInt(selScale.value, 10) || 0) : 0;

    // Kenar boşlukları (mm) — varsayılan: sadece harita + çerçeve + kuzey oku
    const marginMm = showFrame ? 8 : 5;
    const innerPadMm = showFrame ? (showCoords ? 6.5 : 2.2) : 0;
    const titleH_mm = showTitle ? (isLand ? 20 : 22) : 0;
    const gapTitleMm = showTitle ? 3 : 0;

    const outerX = marginMm * pxPerMm;
    const outerY = marginMm * pxPerMm;
    const outerW = (pageWmm - marginMm * 2) * pxPerMm;
    const outerH = (pageHmm - marginMm * 2) * pxPerMm;

    const mapX = (marginMm + innerPadMm) * pxPerMm;
    const mapY = (marginMm + innerPadMm) * pxPerMm;
    const mapWmm = pageWmm - (marginMm + innerPadMm) * 2;
    const mapHmm = pageHmm - marginMm * 2 - innerPadMm * 2 - titleH_mm - gapTitleMm;
    const mapW = Math.max(60, Math.round(mapWmm * pxPerMm));
    const mapH = Math.max(60, Math.round(mapHmm * pxPerMm));

    // Harita içeriğini yüksek çözünürlükle çiz
    let includeSatellite = cad.satelliteEnabled;
    let forceLightTheme = false;
    if (bgMode === 'white') {
      includeSatellite = false;
      forceLightTheme = true;
    } else if (bgMode === 'satellite') {
      includeSatellite = true;
    }

    const rendered = cad.renderRegionToCanvas(state.bounds, mapW, mapH, {
      scaleDenom: reqScale,
      mapWidthMm: mapWmm,
      includeSatellite,
      forceLightTheme,
      includeImar: showImar
    });

    // Dış Pafta Çerçevesi
    if (showFrame) {
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(1.3, 0.50 * pxPerMm);
      ctx.strokeRect(outerX, outerY, outerW, outerH);
    }

    // Harita Görüntüsünü Yerleştir
    ctx.drawImage(rendered.canvas, mapX, mapY, mapW, mapH);

    // Harita İç Çerçevesi (Neatline)
    if (showFrame) {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = Math.max(1.0, 0.35 * pxPerMm);
      ctx.strokeRect(mapX, mapY, mapW, mapH);
    }

    // Kenar Koordinat Değerleri ve Kılavuz Çentikleri (Y: Sağa, X: Yukarı)
    if (showCoords) {
      const fb = rendered.frameBounds;
      const spanX = fb.maxX - fb.minX;
      const spanY = fb.maxY - fb.minY;
      const stepX = niceStep(spanX / (isLand ? 5 : 4));
      const stepY = niceStep(spanY / (isLand ? 4 : 5));
      const tickLen = 2.0 * pxPerMm;
      const fontPx = Math.max(7.5, Math.round(2.35 * pxPerMm));

      ctx.save();
      ctx.font = `600 ${fontPx}px ui-monospace, SFMono-Regular, Consolas, monospace`;
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = Math.max(0.8, 0.22 * pxPerMm);

      // Yatay eksen (Y — Sağa) üst & alt çentikler
      const startX = Math.ceil(fb.minX / stepX) * stepX;
      for (let wx = startX; wx <= fb.maxX; wx += stepX) {
        const t = (wx - fb.minX) / spanX;
        if (t < 0.04 || t > 0.96) continue;
        const px = mapX + t * mapW;
        const lbl = `Y:${Math.round(wx)}`;

        // Üst çentik
        ctx.beginPath();
        ctx.moveTo(px, mapY); ctx.lineTo(px, mapY - tickLen);
        ctx.moveTo(px, mapY + mapH); ctx.lineTo(px, mapY + mapH + tickLen);
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(lbl, px, mapY - tickLen - 1.2);
        ctx.textBaseline = 'top';
        ctx.fillText(lbl, px, mapY + mapH + tickLen + 1.2);
      }

      // Dikey eksen (X — Yukarı) sol & sağ çentikler
      const startY = Math.ceil(fb.minY / stepY) * stepY;
      for (let wy = startY; wy <= fb.maxY; wy += stepY) {
        const t = (fb.maxY - wy) / spanY;
        if (t < 0.05 || t > 0.95) continue;
        const py = mapY + t * mapH;
        const lbl = `X:${Math.round(wy)}`;

        ctx.beginPath();
        ctx.moveTo(mapX, py); ctx.lineTo(mapX - tickLen, py);
        ctx.moveTo(mapX + mapW, py); ctx.lineTo(mapX + mapW + tickLen, py);
        ctx.stroke();

        // Sol dikey yazı
        ctx.save();
        ctx.translate(mapX - tickLen - 1.5, py);
        ctx.rotate(-Math.PI / 2);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(lbl, 0, 0);
        ctx.restore();

        // Sağ dikey yazı
        ctx.save();
        ctx.translate(mapX + mapW + tickLen + 1.5, py);
        ctx.rotate(Math.PI / 2);
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(lbl, 0, 0);
        ctx.restore();
      }
      ctx.restore();
    }

    // 1. Kuzey Oku (Sağ Üst)
    if (showNorth) {
      const nr = 7.2 * pxPerMm;
      const ncx = mapX + mapW - nr - 4.5 * pxPerMm;
      const ncy = mapY + nr + 4.5 * pxPerMm;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(1, 0.3 * pxPerMm);
      ctx.beginPath();
      ctx.arc(ncx, ncy, nr, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Kuzey üçgeni
      ctx.fillStyle = '#ea580c';
      ctx.beginPath();
      ctx.moveTo(ncx, ncy - nr * 0.68);
      ctx.lineTo(ncx + nr * 0.36, ncy + nr * 0.45);
      ctx.lineTo(ncx, ncy + nr * 0.18);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.moveTo(ncx, ncy - nr * 0.68);
      ctx.lineTo(ncx - nr * 0.36, ncy + nr * 0.45);
      ctx.lineTo(ncx, ncy + nr * 0.18);
      ctx.closePath();
      ctx.fill();

      ctx.font = `800 ${Math.max(8, Math.round(2.8 * pxPerMm))}px 'Segoe UI', Arial, sans-serif`;
      ctx.fillStyle = '#0f172a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('K', ncx, ncy + nr * 0.56);
      ctx.restore();
    }

    // 2. Çizgisel Ölçek Çubuğu (Sol Alt — isteğe bağlı)
    if (showScaleBar) {
      const targetBarMm = isLand ? 44 : 36;
      const rawMeters = (targetBarMm / 1000) * rendered.actualScaleDenom;
      const barMeters = niceStep(rawMeters);
      const barPx = barMeters * rendered.pxPerMeter;
      const boxPadX = 3.5 * pxPerMm;
      const boxPadY = 2.6 * pxPerMm;
      const barH = 2.1 * pxPerMm;
      const sFont = Math.max(7.5, Math.round(2.4 * pxPerMm));
      const boxW = barPx + boxPadX * 2;
      const boxH = barH + sFont * 1.55 + boxPadY * 2;
      const bx = mapX + 4 * pxPerMm;
      const by = mapY + mapH - boxH - 4 * pxPerMm;

      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = Math.max(0.8, 0.25 * pxPerMm);
      ctx.fillRect(bx, by, boxW, boxH);
      ctx.strokeRect(bx, by, boxW, boxH);

      // 4 parçalı siyah-beyaz çizgisel ölçek
      const segW = barPx / 4;
      const barTop = by + boxPadY + sFont * 1.15;
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = (k % 2 === 0) ? '#0f172a' : '#ffffff';
        ctx.fillRect(bx + boxPadX + k * segW, barTop, segW, barH);
        ctx.strokeRect(bx + boxPadX + k * segW, barTop, segW, barH);
      }
      ctx.font = `700 ${sFont}px ui-monospace, SFMono-Regular, Consolas, monospace`;
      ctx.fillStyle = '#0f172a';
      ctx.textBaseline = 'bottom';
      ctx.textAlign = 'left';
      ctx.fillText('0', bx + boxPadX, barTop - 1.5);
      ctx.textAlign = 'center';
      const halfLbl = barMeters >= 1000 ? `${(barMeters / 2000).toFixed(1)} km` : `${Math.round(barMeters / 2)}`;
      ctx.fillText(halfLbl, bx + boxPadX + barPx / 2, barTop - 1.5);
      ctx.textAlign = 'right';
      const fullLbl = barMeters >= 1000 ? `${(barMeters / 1000).toFixed(1)} km` : `${barMeters} m`;
      ctx.fillText(fullLbl, bx + boxPadX + barPx, barTop - 1.5);
      ctx.restore();
    }

    // Alt Teknik Antet Bloğu (Title Block)
    if (showTitle) {
      const tbX = outerX + 1.2 * pxPerMm;
      const tbW = outerW - 2.4 * pxPerMm;
      const tbH = titleH_mm * pxPerMm;
      const tbY = outerY + outerH - tbH - 1.2 * pxPerMm;

      ctx.save();
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(tbX, tbY, tbW, tbH);
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = Math.max(1.0, 0.35 * pxPerMm);
      ctx.strokeRect(tbX, tbY, tbW, tbH);

      // Sol turuncu vurgu şeridi
      ctx.fillStyle = '#ea580c';
      ctx.fillRect(tbX, tbY, 2.2 * pxPerMm, tbH);

      // Kolon bölmeleri
      const col1W = tbW * 0.50;
      const col2W = tbW * 0.27;
      const col1X = tbX + col1W;
      const col2X = col1X + col2W;

      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = Math.max(0.8, 0.25 * pxPerMm);
      ctx.beginPath();
      ctx.moveTo(col1X, tbY); ctx.lineTo(col1X, tbY + tbH);
      ctx.moveTo(col2X, tbY); ctx.lineTo(col2X, tbY + tbH);
      ctx.moveTo(col1X, tbY + tbH / 2); ctx.lineTo(tbX + tbW, tbY + tbH / 2);
      ctx.stroke();

      // Başlık & Alt Başlık (Kolon 1)
      const titleTxt = (inpTitle ? inpTitle.value.trim() : '') || 'ESOCAD PAFTA ÇIKTISI';
      const subTxt = (inpSubtitle ? inpSubtitle.value.trim() : '') || (currentLoadedFileName || 'Cihanbeyli / Harita & İmar Çıktısı');
      const authorTxt = (inpAuthor ? inpAuthor.value.trim() : '') || 'EsoCAD Web CAD & GIS';

      const fTitle = Math.max(10, Math.round(3.8 * pxPerMm));
      const fSub = Math.max(8, Math.round(2.55 * pxPerMm));
      const fLbl = Math.max(7, Math.round(2.05 * pxPerMm));
      const fVal = Math.max(8.5, Math.round(2.7 * pxPerMm));
      const padL = 4.6 * pxPerMm;

      ctx.fillStyle = '#0f172a';
      ctx.font = `800 ${fTitle}px 'Segoe UI', Arial, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(titleTxt, tbX + padL, tbY + tbH * 0.34, col1W - padL * 1.5);

      ctx.fillStyle = '#475569';
      ctx.font = `500 ${fSub}px 'Segoe UI', Arial, sans-serif`;
      ctx.fillText(subTxt, tbX + padL, tbY + tbH * 0.72, col1W - padL * 1.5);

      const drawCell = (cx0, cy0, cw, ch, label, value, accent = false) => {
        const p = 2.4 * pxPerMm;
        ctx.fillStyle = '#64748b';
        ctx.font = `700 ${fLbl}px 'Segoe UI', Arial, sans-serif`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillText(label, cx0 + p, cy0 + 1.4 * pxPerMm, cw - p * 2);

        ctx.fillStyle = accent ? '#c2410c' : '#0f172a';
        ctx.font = `700 ${fVal}px ui-monospace, SFMono-Regular, Consolas, monospace`;
        ctx.textBaseline = 'bottom';
        ctx.fillText(value, cx0 + p, cy0 + ch - 1.4 * pxPerMm, cw - p * 2);
      };

      const todayStr = new Date().toLocaleDateString('tr-TR');
      const scaleText = reqScale > 0 ? `1 / ${reqScale.toLocaleString('tr-TR')}` : formatScaleText(rendered.actualScaleDenom);

      drawCell(col1X, tbY, col2W, tbH / 2, 'PROJEKSİYON', getProjDisplayName(), false);
      drawCell(col1X, tbY + tbH / 2, col2W, tbH / 2, 'HAZIRLAYAN', authorTxt, false);
      drawCell(col2X, tbY, tbW - col1W - col2W, tbH / 2, 'ÖLÇEK (A4 ' + (isLand ? 'YATAY' : 'DİKEY') + ')', scaleText, true);
      drawCell(col2X, tbY + tbH / 2, tbW - col1W - col2W, tbH / 2, 'TARİH', todayStr, false);
      ctx.restore();
    }

    state.lastScaleDenom = reqScale > 0 ? reqScale : rendered.actualScaleDenom;
    return rendered;
  }

  function layoutPreviewSheetBox() {
    if (!stageEl || !sheetFrame) return;
    const isLand = state.orientation === 'landscape';
    const ratio = isLand ? (297 / 210) : (210 / 297);
    const availW = Math.max(200, stageEl.clientWidth - 44);
    const availH = Math.max(200, stageEl.clientHeight - 44);
    let w = availW;
    let h = w / ratio;
    if (h > availH) {
      h = availH;
      w = h * ratio;
    }
    sheetFrame.style.width = `${Math.round(w)}px`;
    sheetFrame.style.height = `${Math.round(h)}px`;
  }

  function refreshPreview() {
    if (!state.bounds || modalEl.classList.contains('hidden')) return;
    layoutPreviewSheetBox();
    const res = composeA4Sheet(previewCanvas, 115);
    if (!res) return;

    const isLand = state.orientation === 'landscape';
    if (scalePill) scalePill.textContent = formatScaleText(state.lastScaleDenom);
    if (dimPill) dimPill.textContent = isLand ? 'A4 Yatay • 297 × 210 mm' : 'A4 Dikey • 210 × 297 mm';
    if (boundsInfo) {
      const fb = res.frameBounds;
      boundsInfo.innerHTML =
        `Kapsam: ${(fb.maxX - fb.minX).toFixed(1)} m × ${(fb.maxY - fb.minY).toFixed(1)} m<br>` +
        `Y: ${fb.minX.toFixed(1)} .. ${fb.maxX.toFixed(1)}<br>` +
        `X: ${fb.minY.toFixed(1)} .. ${fb.maxY.toFixed(1)}`;
    }
  }

  function setOrientation(orient) {
    state.orientation = orient === 'portrait' ? 'portrait' : 'landscape';
    if (btnLandscape) btnLandscape.classList.toggle('active', state.orientation === 'landscape');
    if (btnPortrait) btnPortrait.classList.toggle('active', state.orientation === 'portrait');
    refreshPreview();
  }

  function openA4ModalWithBounds(bounds) {
    state.bounds = bounds;
    const bw = Math.abs(bounds.maxX - bounds.minX);
    const bh = Math.abs(bounds.maxY - bounds.minY);
    state.orientation = bw >= bh ? 'landscape' : 'portrait';
    if (btnLandscape) btnLandscape.classList.toggle('active', state.orientation === 'landscape');
    if (btnPortrait) btnPortrait.classList.toggle('active', state.orientation === 'portrait');

    if (inpTitle && (inpTitle.value === 'ESOCAD PAFTA ÇIKTISI' || !inpTitle.value.trim())) {
      if (currentLoadedFileName) {
        inpTitle.value = currentLoadedFileName.replace(/\.[^.]+$/, '').toUpperCase() + ' — PAFTA ÇIKTISI';
      } else if (cad.imarOverlay && cad.imarOverlay.visible) {
        inpTitle.value = 'CİHANBEYLİ İMAR PLANI — A4 PAFTA';
      }
    }
    if (chkImarLayer) {
      const hasImar = !!(cad.imarOverlay && cad.imarOverlay.loaded && cad.imarOverlay.visible);
      chkImarLayer.checked = hasImar;
      chkImarLayer.disabled = !(cad.imarOverlay && cad.imarOverlay.loaded);
    }

    modalEl.classList.remove('hidden', 'minimized');
    requestAnimationFrame(() => refreshPreview());
  }

  function closeA4Modal() {
    modalEl.classList.add('hidden');
  }

  function ensureBoundsOrCurrent() {
    if (!state.bounds) {
      const tl = cad.worldAt(0, 0);
      const br = cad.worldAt(cad.width || 800, cad.height || 600);
      state.bounds = {
        minX: Math.min(tl.x, br.x),
        maxX: Math.max(tl.x, br.x),
        minY: Math.min(tl.y, br.y),
        maxY: Math.max(tl.y, br.y)
      };
    }
  }

  function startSelectA4Window() {
    closeA4Modal();
    showToast('Haritada A4 çıktı alınacak dikdörtgen pencereyi sürükleyip bırakın', 'info', 3600);
    cad.startPrintWindow((bounds) => {
      openA4ModalWithBounds(bounds);
    });
  }

  function openCurrentViewportAsA4() {
    const tl = cad.worldAt(0, 0);
    const br = cad.worldAt(cad.width || 800, cad.height || 600);
    openA4ModalWithBounds({
      minX: Math.min(tl.x, br.x),
      maxX: Math.max(tl.x, br.x),
      minY: Math.min(tl.y, br.y),
      maxY: Math.max(tl.y, br.y)
    });
  }

  function buildHighResDataUrl() {
    ensureBoundsOrCurrent();
    const hiCanvas = document.createElement('canvas');
    composeA4Sheet(hiCanvas, 212, false); // ~2480 x 1754 px (212 DPI A4)
    try {
      return hiCanvas.toDataURL('image/png');
    } catch (e) {
      // Harici uydu karosu CORS engeli çıkarırsa beyaz kağıt modunda temiz çıktı al
      composeA4Sheet(hiCanvas, 212, true);
      showToast('Uydu karosu CORS kısıtı nedeniyle beyaz kağıt modunda çıktı üretildi.', 'warning', 3800);
      return hiCanvas.toDataURL('image/png');
    }
  }

  // Yüzer A4 Penceresini Başlık Çubuğundan Taşıma (Haritayı Kilitlemeden)
  if (dragHandle) {
    let draggingWin = false;
    let dx0 = 0, dy0 = 0, origL = 0, origT = 0;
    dragHandle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      if (modalEl.classList.contains('expanded')) return;
      draggingWin = true;
      const rect = modalEl.getBoundingClientRect();
      modalEl.style.left = `${rect.left}px`;
      modalEl.style.top = `${rect.top}px`;
      modalEl.style.right = 'auto';
      origL = rect.left;
      origT = rect.top;
      dx0 = e.clientX;
      dy0 = e.clientY;
      e.preventDefault();
    });
    window.addEventListener('mousemove', (e) => {
      if (!draggingWin) return;
      const nx = Math.max(8, Math.min(window.innerWidth - 160, origL + (e.clientX - dx0)));
      const ny = Math.max(38, Math.min(window.innerHeight - 50, origT + (e.clientY - dy0)));
      modalEl.style.left = `${nx}px`;
      modalEl.style.top = `${ny}px`;
    });
    window.addEventListener('mouseup', () => { draggingWin = false; });
  }

  if (btnMinimize) {
    btnMinimize.onclick = () => {
      modalEl.classList.toggle('minimized');
      if (!modalEl.classList.contains('minimized')) {
        requestAnimationFrame(() => refreshPreview());
      }
    };
  }

  if (btnExpand) {
    btnExpand.onclick = () => {
      modalEl.classList.remove('minimized');
      modalEl.classList.toggle('expanded');
      if (!modalEl.classList.contains('expanded')) {
        modalEl.style.left = '';
        modalEl.style.top = '';
        modalEl.style.right = '';
      }
      setTimeout(() => refreshPreview(), 170);
    };
  }

  if (btnMenuWindow) btnMenuWindow.onclick = startSelectA4Window;
  if (btnMenuCurrent) btnMenuCurrent.onclick = openCurrentViewportAsA4;
  if (btnToggleA4Window) {
    btnToggleA4Window.onclick = () => {
      if (!modalEl.classList.contains('hidden')) {
        closeA4Modal();
      } else if (state.bounds) {
        modalEl.classList.remove('hidden', 'minimized');
        requestAnimationFrame(() => refreshPreview());
      } else {
        openCurrentViewportAsA4();
      }
    };
  }
  if (btnMenuA4Land) {
    btnMenuA4Land.onclick = () => {
      ensureBoundsOrCurrent();
      state.orientation = 'landscape';
      if (btnLandscape) btnLandscape.classList.add('active');
      if (btnPortrait) btnPortrait.classList.remove('active');
      modalEl.classList.remove('hidden', 'minimized');
      requestAnimationFrame(() => refreshPreview());
    };
  }
  if (btnMenuA4Port) {
    btnMenuA4Port.onclick = () => {
      ensureBoundsOrCurrent();
      state.orientation = 'portrait';
      if (btnPortrait) btnPortrait.classList.add('active');
      if (btnLandscape) btnLandscape.classList.remove('active');
      modalEl.classList.remove('hidden', 'minimized');
      requestAnimationFrame(() => refreshPreview());
    };
  }
  if (btnMenuA4Png) {
    btnMenuA4Png.onclick = () => {
      if (btnDownloadPng) btnDownloadPng.click();
    };
  }
  if (btnMenuA4Pdf) {
    btnMenuA4Pdf.onclick = () => {
      if (btnPrintPdf) btnPrintPdf.click();
    };
  }
  if (btnClose) btnClose.onclick = closeA4Modal;
  if (btnCancel) btnCancel.onclick = closeA4Modal;
  if (btnReselect) btnReselect.onclick = startSelectA4Window;

  if (btnLandscape) btnLandscape.onclick = () => setOrientation('landscape');
  if (btnPortrait) btnPortrait.onclick = () => setOrientation('portrait');

  [selScale, selBgMode, chkTitleBlock, chkNorthArrow, chkFrame, chkScaleBar, chkCoordGrid, chkImarLayer].forEach(el => {
    if (el) el.addEventListener('change', () => {
      if (titleFieldsWrap && chkTitleBlock) {
        titleFieldsWrap.style.display = chkTitleBlock.checked ? 'flex' : 'none';
      }
      refreshPreview();
    });
  });
  [inpTitle, inpSubtitle, inpAuthor].forEach(el => {
    if (el) el.addEventListener('input', refreshPreview);
  });

  if (btnDownloadPng) {
    btnDownloadPng.onclick = () => {
      const dataUrl = buildHighResDataUrl();
      const orientTag = state.orientation === 'landscape' ? 'YATAY' : 'DIKEY';
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `EsoCAD_A4_${orientTag}_${Date.now()}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast(`Yüksek çözünürlüklü A4 (${orientTag}) PNG indirildi`, 'success');
    };
  }

  if (btnPrintPdf) {
    btnPrintPdf.onclick = () => {
      const dataUrl = buildHighResDataUrl();
      if (!printImg) return;

      // Dinamik @page yön kuralı (A4 landscape / portrait)
      let pageStyle = document.getElementById('esocadDynamicPageStyle');
      if (!pageStyle) {
        pageStyle = document.createElement('style');
        pageStyle.id = 'esocadDynamicPageStyle';
        document.head.appendChild(pageStyle);
      }
      pageStyle.textContent = `@page { size: A4 ${state.orientation}; margin: 0; }`;

      printImg.onload = () => {
        setTimeout(() => window.print(), 80);
      };
      printImg.src = dataUrl;
    };
  }

  // Ctrl+P ile doğrudan A4 pencere seçimi + Esc ile iptal
  window.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
      e.preventDefault();
      if (!modalEl.classList.contains('hidden')) {
        if (btnPrintPdf) btnPrintPdf.click();
      } else {
        startSelectA4Window();
      }
    } else if (e.key === 'Escape') {
      if (!modalEl.classList.contains('hidden')) {
        closeA4Modal();
      } else if (cad.printWindow) {
        cad.cancelPrintWindow();
        hudSelection.textContent = 'A4 çıktı pencere seçimi iptal edildi';
      }
    }
  });

  window.addEventListener('resize', () => {
    if (!modalEl.classList.contains('hidden')) refreshPreview();
  });
})();
