/**
 * CadView.js - High-Performance Web CAD View Engine with Satellite Layer & Projection Support
 */

export class CadView {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });

    // Enums
    this.FillMode = { NONE: 0, SOLID: 1, HATCH: 2 };
    this.QueryMode = {
      SELECT: "SELECT",
      AREA: "AREA",
      FREE_AREA: "FREE_AREA", // Serbest Çokgen Alanı Ölçümü
      LENGTH: "LENGTH",
      DISTANCE: "DISTANCE",
      POLYLINE: "POLYLINE",
      ANGLE: "ANGLE", // 3 Nokta ile Kırıklık Açısı (° / gon)
      PERPENDICULAR: "PERPENDICULAR", // Hatta Dik Ayak - Dik Boy Ölçümü
      COORDINATE: "COORDINATE",
      POINT_CAPTURE: "POINT_CAPTURE",
      LENGTH_LABEL: "LENGTH_LABEL",
      TKGM_PICK: "TKGM_PICK"
    };

    // State
    this.entities = [];
    this.layers = [];
    this.layerColors = [];
    this.layerWidths = [];
    this.lineTypes = [];
    this.meta = [];
    this.hidden = new Set();
    this.hiddenTextLayers = new Set(); // Tabaka bazlı yazı/alan/numara gizleme kümesi
    this.hiddenPointNameLayers = new Set(); // Tabaka bazlı nokta adı/numarası gizleme kümesi
    this.hiddenBalastroLayers = new Set(); // Tabaka bazlı balastro (nokta/tarama işareti) gizleme kümesi
    this.lockedLayers = new Set();
    this.isolateState = null;
    this.selected = null;
    this.boxSelectedEntities = [];
    this.layerChangeHistory = [];
    this.undoStack = [];
    this.drawCommitTarget = null;
    this.onSavedPointsChanged = null;
    this.onEntitiesChanged = null;
    this.onTkgmMapClick = null;

    this.fillMode = this.FillMode.NONE;
    this.showAreas = false; // Çizim yazıları açılışta kapalı
    this.showPointNames = false; // Nokta adları açılışta kapalı
    this.showBalastro = true; // Balastro (nokta / tarama işaretleri) genel durumu
    this.showGrid = false; // Metrik koordinat ızgarası (Y-X Grid)
    this.textScale = 1.0; // Çizim Metinleri ve Nokta Adları Boyut Çarpanı (0.6x - 2.5x)
    this.lineWidthScale = 1.0; // Genel Çizgi Kalınlığı Çarpanı (0.5x - 3.0x)
    this.showPoints = false;
    this.showElevations = false; // Z Kot Değerlerini Göster
    this.showEdgeLengths = false;
    this.topologyErrors = []; // Kapanmayan parsel ve açık uç hataları
    this.queryMode = this.QueryMode.SELECT;
    this.performanceMode = false;
    this.theme = "light"; // Varsayılan: Modern Beyaz & Turuncu CAD Teması

    // Viewport & Transform
    this.zoom = 1.0;
    this.ox = 0;
    this.oy = 0;
    this.minX = 0;
    this.maxX = 1;
    this.minY = 0;
    this.maxY = 1;
    this.maxZoom = 500000;

    // View History Stack (Zoom Önceki / Sonraki)
    this.viewHistory = [];
    this.viewHistoryIndex = -1;
    this.historyDebounceTimer = null;
    this.isHistoryNavigating = false;

    // Animated Camera (Yumuşak Kamera Uçuşu)
    this.animatingCamera = false;
    this.cameraAnimId = null;

    // Target Beacon (Koordinata Git Radar Efekti)
    this.activeBeacon = null;

    // Minimap Engine (Kuşbakışı Navigasyon)
    this.minimapCanvas = null;
    this.minimapCtx = null;
    this.minimapDragging = false;
    this.showMinimap = true;

    // Projection & Satellite Tile Engine (Açılışta Tam Türkiye Görünümü & Google Hibrit)
    this.projection = "ITRF33"; // Açılışta standart ulusal ITRF96 / TM33
    this.satelliteEnabled = true;
    this.satelliteProvider = 'google-hybrid'; // Google Hibrit Uydu ve Yol Katmanı
    this.satelliteOpacity = 0.90;
    this.tileCache = new Map();
    this.maxTileCache = 500;
    this.loadingTiles = new Set();
    this.failedTiles = new Map(); // url -> fail timestamp
    this.tileRenderTimer = null;
    this.activeTileRequests = 0;
    this.maxConcurrentTileRequests = 6;
    this.lastMinimapDraw = 0;
    this.navUpdateScheduled = false;

    this.snapEnabled = true;
    this.snapKinds = new Set(["KÖŞE", "ORTA", "KESİŞİM", "DİK", "YAKIN"]);
    this.measurePts = [];
    this.measureHoverPt = null;
    this.measureFinished = false;
    this.savedPoints = [];
    this.lengthLabels = [];
    this.snapHit = null;
    this.draggedMeasureGrip = null; // { type: 'vertex'|'midpoint', index: number }
    this.hoverMeasureGrip = null; // Fare altındaki tutamaç
    this.setbackPreview = null; // İmar Çekme Mesafesi Canlı Önizleme Nesnesi
    this.setbackHoveredEdge = -1; // İmar çekme modunda fare altındaki parsel kenarı
    this.onSetbackEdgeClick = null; // Haritadan parsel kenarı seçme callback'i

    this.zoomWindow = false;
    this.zoomWindowStart = null;
    this.zoomWindowNow = null;

    this.boxSelect = false;
    this.boxSelectStart = null;
    this.boxSelectNow = null;

    this.printWindow = false;
    this.printWindowStart = null;
    this.printWindowNow = null;
    this.onPrintWindowSelected = null;
    this._isPrintRender = false;

    this.lastWorldX = null;
    this.lastWorldY = null;
    this.isDragging = false;
    this.lastMouseX = 0;
    this.lastMouseY = 0;

    // Spatial Grid for instant snap & hit testing with 100k+ entities
    this.spatialGrid = new Map();
    this.gridCellSize = 50;

    // 60 FPS Çoklu İkili Vektör İmar Planı Katmanları (.esobin / Float32Array)
    this.imarPlans = new Map();
    this.imarOverlay = {
      loaded: false,
      visible: false,
      showTexts: true,
      styleMode: 'color', // 'color' | 'satellite' | 'mono'
      opacity: 1.0,
      meta: null,
      layers: [],
      hiddenLayers: new Set()
    };

    // Callbacks
    this.onSelectionChanged = null;
    this.onMeasureInfo = null;
    this.onNavigationInfo = null;
    this.onCoordUpdate = null;

    this.palette = [
      "rgb(255,170,55)",
      "rgb(80,200,255)",
      "rgb(110,220,130)",
      "rgb(255,110,130)",
      "rgb(210,150,255)",
      "rgb(255,220,90)",
      "rgb(100,230,220)"
    ];

    this.setupEvents();
    this.resize();
  }

  resize() {
    const rect = this.canvas.parentElement.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = rect.width * dpr;
    this.canvas.height = rect.height * dpr;
    this.canvas.style.width = `${rect.width}px`;
    this.canvas.style.height = `${rect.height}px`;
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.scale(dpr, dpr);
    this.width = rect.width;
    this.height = rect.height;
    this.requestRender();
  }

  setEntities(entities, layers = [], colors = [], layerVisibility = [], options = {}) {
    this.entities = entities;
    this.layers = layers;
    this.layerColors = colors;
    this.layerVisibility = layerVisibility;
    this.layerWidths = options.layerWidths || [];
    this.lineTypes = options.lineTypes || [];
    this.hidden.clear();

    // Respect default closed/hidden layer states
    if (layerVisibility && layerVisibility.length > 0) {
      for (let i = 0; i < layers.length; i++) {
        if (layerVisibility[i] === false) {
          this.hidden.add(i);
        }
      }
    }
    this.selected = null;
    this.hiddenTextLayers = new Set();
    this.hiddenPointNameLayers = new Set();
    this.hiddenBalastroLayers = new Set();
    this.lengthLabels = [];
    this.measurePts = [];
    this.computeBounds();

    const totalPts = entities.reduce((acc, e) => acc + (e.points ? e.points.length : 0), 0);
    this.performanceMode = entities.length > 5000 || totalPts > 100000;

    if (this.performanceMode) {
      this.fillMode = this.FillMode.NONE;
      this.showPoints = false;
      this.showEdgeLengths = false;
    }

    this.rebuildSpatialIndex();

    this.viewHistory = [];
    this.viewHistoryIndex = -1;
    if (this.entities.length > 0) {
      this.fitToScreen(false);
    } else {
      this.focusOnTurkey(false);
      this.preloadTurkeyTiles();
    }
  }

  rebuildSpatialIndex() {
    this.computeBounds();
    const span = Math.max(this.maxX - this.minX, this.maxY - this.minY);
    this.gridCellSize = Math.max(10, span / 60);
    this.spatialGrid.clear();
    this.largeMetas = [];

    this.meta = this.entities.map((e, idx) => {
      const ps = e.points || [];
      const ar = (e.kind === "Polygon") ? this.calcArea(ps) : 0.0;
      const per = (e.kind === "Polygon") ? this.calcPerimeter(ps) : 0.0;
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      let sumX = 0, sumY = 0;
      for (let i = 0; i < ps.length; i++) {
        const p = ps[i];
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
        sumX += p.x;
        sumY += p.y;
      }
      if (ps.length === 0) {
        minX = maxX = minY = maxY = 0;
      } else if ((e.kind === "Circle" || e.kind === "Arc") && e.radius > 0) {
        minX -= e.radius;
        maxX += e.radius;
        minY -= e.radius;
        maxY += e.radius;
      }

      const m = {
        idx,
        e,
        minX, maxX, minY, maxY,
        area: ar,
        perimeter: per,
        cx: ps.length ? sumX / ps.length : 0,
        cy: ps.length ? sumY / ps.length : 0
      };

      this.insertToGrid(m);
      return m;
    });
  }

  insertToGrid(m) {
    const cs = this.gridCellSize;
    const gx0 = Math.floor(m.minX / cs);
    const gx1 = Math.floor(m.maxX / cs);
    const gy0 = Math.floor(m.minY / cs);
    const gy1 = Math.floor(m.maxY / cs);

    if ((gx1 - gx0) * (gy1 - gy0) > 40) {
      if (!this.largeMetas) this.largeMetas = [];
      this.largeMetas.push(m);
      return;
    }

    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gy = gy0; gy <= gy1; gy++) {
        const key = `${gx},${gy}`;
        let list = this.spatialGrid.get(key);
        if (!list) {
          list = [];
          this.spatialGrid.set(key, list);
        }
        list.push(m);
      }
    }
  }

  queryGrid(x, y, radius) {
    const cs = this.gridCellSize;
    const gx0 = Math.floor((x - radius) / cs);
    const gx1 = Math.floor((x + radius) / cs);
    const gy0 = Math.floor((y - radius) / cs);
    const gy1 = Math.floor((y + radius) / cs);

    const results = new Set();
    for (let gx = gx0; gx <= gx1; gx++) {
      for (let gy = gy0; gy <= gy1; gy++) {
        const list = this.spatialGrid.get(`${gx},${gy}`);
        if (list) {
          for (let i = 0; i < list.length; i++) {
            results.add(list[i]);
          }
        }
      }
    }
    if (this.largeMetas && this.largeMetas.length > 0) {
      const qMinX = x - radius, qMaxX = x + radius;
      const qMinY = y - radius, qMaxY = y + radius;
      for (let i = 0; i < this.largeMetas.length; i++) {
        const m = this.largeMetas[i];
        if (m.maxX >= qMinX && m.minX <= qMaxX && m.maxY >= qMinY && m.minY <= qMaxY) {
          results.add(m);
        }
      }
    }
    return Array.from(results);
  }

  computeBounds() {
    let loX = Infinity, hiX = -Infinity, loY = Infinity, hiY = -Infinity;
    let found = false;
    // Aşırı bozuk koordinatları (|coord| > 1e8 veya NaN/Infinity) sınır hesabından hariç tut
    const validCoord = (p) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Math.abs(p.x) <= 1e8 && Math.abs(p.y) <= 1e8;

    // Eğer çizim harita koordinatlarında (>10.000) ise tek tük (0,0) orijin kaçaklarını dışla
    let highCoordCount = 0;
    let originCount = 0;
    for (const e of this.entities) {
      if (!e.points) continue;
      for (let i = 0; i < e.points.length; i++) {
        const p = e.points[i];
        if (!validCoord(p)) continue;
        if (Math.abs(p.x) > 10000 || Math.abs(p.y) > 10000) highCoordCount++;
        else if (Math.abs(p.x) < 1 && Math.abs(p.y) < 1) originCount++;
      }
    }
    const skipOriginOutliers = (highCoordCount > 20 && originCount > 0 && originCount < highCoordCount * 0.05);

    for (const e of this.entities) {
      if (!e.points) continue;
      for (let i = 0; i < e.points.length; i++) {
        const p = e.points[i];
        if (!validCoord(p)) continue;
        if (skipOriginOutliers && Math.abs(p.x) < 1 && Math.abs(p.y) < 1) continue;
        found = true;
        if (p.x < loX) loX = p.x;
        if (p.x > hiX) hiX = p.x;
        if (p.y < loY) loY = p.y;
        if (p.y > hiY) hiY = p.y;
      }
    }
    if (!found && this.savedPoints && this.savedPoints.length > 0) {
      for (let i = 0; i < this.savedPoints.length; i++) {
        const p = this.savedPoints[i];
        found = true;
        if (p.x < loX) loX = p.x;
        if (p.x > hiX) hiX = p.x;
        if (p.y < loY) loY = p.y;
        if (p.y > hiY) hiY = p.y;
      }
      if (hiX - loX < 1) { loX -= 20; hiX += 20; }
      if (hiY - loY < 1) { loY -= 20; hiY += 20; }
    }
    if (found) {
      this.minX = loX;
      this.maxX = hiX;
      this.minY = loY;
      this.maxY = hiY;
    } else {
      // Türkiye Coğrafi Sınırları (Açılış Standardı - 16:9 Oranlı)
      this.minX = -170000;
      this.maxX = 1530000;
      this.minY = 3840000;
      this.maxY = 4800000;
    }
  }

  bs() {
    if (this.width < 80 || this.height < 80) return 1.0;
    const dx = Math.max(0.001, this.maxX - this.minX);
    const dy = Math.max(0.001, this.maxY - this.minY);
    return Math.min((this.width - 70) / dx, (this.height - 70) / dy);
  }

  sx(x, y) {
    const cx = (this.minX + this.maxX) / 2.0;
    return (x - cx) * this.bs() * this.zoom + this.width / 2.0 + this.ox;
  }

  sy(x, y) {
    const cy = (this.minY + this.maxY) / 2.0;
    return (cy - y) * this.bs() * this.zoom + this.height / 2.0 + this.oy;
  }

  worldAt(px, py) {
    const s = Math.max(0.000001, this.bs() * this.zoom);
    const cx = (this.minX + this.maxX) / 2.0;
    const cy = (this.minY + this.maxY) / 2.0;
    return {
      x: cx + (px - this.width / 2.0 - this.ox) / s,
      y: cy - (py - this.height / 2.0 - this.oy) / s,
      z: 0
    };
  }

  // --- VIEW HISTORY & CAMERA ANIMATION ---
  pushViewHistory(force = false) {
    if (this.isHistoryNavigating) return;

    const current = { zoom: this.zoom, ox: this.ox, oy: this.oy };
    if (!force && this.viewHistory.length > 0 && this.viewHistoryIndex >= 0) {
      const last = this.viewHistory[this.viewHistoryIndex];
      const dz = Math.abs(last.zoom - current.zoom);
      const dp = Math.hypot(last.ox - current.ox, last.oy - current.oy);
      if (dz < 0.005 && dp < 2.0) return; // Değişim çok ufaksa kaydetme
    }

    if (this.historyDebounceTimer) clearTimeout(this.historyDebounceTimer);
    const doPush = () => {
      // Eğer geçmişte geri gidilmişse ve yeni işlem yapıldıysa ileri tarafı kes
      if (this.viewHistoryIndex < this.viewHistory.length - 1) {
        this.viewHistory = this.viewHistory.slice(0, this.viewHistoryIndex + 1);
      }
      this.viewHistory.push(current);
      if (this.viewHistory.length > 35) {
        this.viewHistory.shift();
      }
      this.viewHistoryIndex = this.viewHistory.length - 1;
    };

    if (force) {
      doPush();
    } else {
      this.historyDebounceTimer = setTimeout(doPush, 350);
    }
  }

  canZoomPrevious() {
    return this.viewHistoryIndex > 0;
  }

  canZoomNext() {
    return this.viewHistoryIndex < this.viewHistory.length - 1;
  }

  zoomPrevious() {
    if (!this.canZoomPrevious()) return false;
    this.viewHistoryIndex--;
    const state = this.viewHistory[this.viewHistoryIndex];
    this.isHistoryNavigating = true;
    this.animateTo(state.zoom, state.ox, state.oy, 260, () => {
      this.isHistoryNavigating = false;
    });
    return true;
  }

  zoomNext() {
    if (!this.canZoomNext()) return false;
    this.viewHistoryIndex++;
    const state = this.viewHistory[this.viewHistoryIndex];
    this.isHistoryNavigating = true;
    this.animateTo(state.zoom, state.ox, state.oy, 260, () => {
      this.isHistoryNavigating = false;
    });
    return true;
  }

  animateTo(targetZoom, targetOx, targetOy, duration = 280, callback = null) {
    if (!Number.isFinite(targetZoom) || !Number.isFinite(targetOx) || !Number.isFinite(targetOy)) {
      return;
    }
    if (this.cameraAnimId) {
      cancelAnimationFrame(this.cameraAnimId);
      this.cameraAnimId = null;
    }

    const startZoom = Math.max(0.001, Number.isFinite(this.zoom) ? this.zoom : 1.0);
    const startOx = Number.isFinite(this.ox) ? this.ox : 0;
    const startOy = Number.isFinite(this.oy) ? this.oy : 0;
    const base = Math.max(0.000001, this.bs());
    const projectCx = (this.minX + this.maxX) / 2.0;
    const projectCy = (this.minY + this.maxY) / 2.0;

    // Ekran merkezinin başlangıç ve hedef dünya koordinatları (logaritmik zoom ile kaymasız uçuş)
    const startWx = projectCx - startOx / (base * startZoom);
    const startWy = projectCy + startOy / (base * startZoom);
    const endWx = projectCx - targetOx / (base * targetZoom);
    const endWy = projectCy + targetOy / (base * targetZoom);
    const zoomRatio = Math.max(targetZoom / startZoom, startZoom / targetZoom);
    const useLogZoom = zoomRatio > 2.2;

    const startTime = performance.now();

    const step = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(1.0, elapsed / duration);
      // easeOutCubic: 1 - pow(1 - t, 3)
      const ease = 1.0 - Math.pow(1.0 - progress, 3);

      if (useLogZoom) {
        const curZoom = startZoom * Math.pow(targetZoom / startZoom, ease);
        const curWx = startWx + (endWx - startWx) * ease;
        const curWy = startWy + (endWy - startWy) * ease;
        this.zoom = curZoom;
        this.ox = -((curWx - projectCx) * base * curZoom);
        this.oy = ((curWy - projectCy) * base * curZoom);
      } else {
        this.zoom = startZoom + (targetZoom - startZoom) * ease;
        this.ox = startOx + (targetOx - startOx) * ease;
        this.oy = startOy + (targetOy - startOy) * ease;
      }

      this.navUpdate();
      this.requestRender();

      if (progress < 1.0) {
        this.cameraAnimId = requestAnimationFrame(step);
      } else {
        this.zoom = targetZoom;
        this.ox = targetOx;
        this.oy = targetOy;
        this.cameraAnimId = null;
        this.navUpdate();
        this.requestRender();
        this.pushViewHistory();
        if (callback) callback();
      }
    };

    this.cameraAnimId = requestAnimationFrame(step);
  }

  fitToScreen(animate = true) {
    this.zoomWindow = false;
    this.zoomWindowStart = null;
    this.zoomWindowNow = null;
    if (animate && (this.zoom !== 1.0 || Math.abs(this.ox) > 1 || Math.abs(this.oy) > 1)) {
      this.animateTo(1.0, 0, 0, 300);
    } else {
      if (this.cameraAnimId) {
        cancelAnimationFrame(this.cameraAnimId);
        this.cameraAnimId = null;
      }
      this.zoom = 1.0;
      this.ox = 0;
      this.oy = 0;
      this.navUpdate();
      this.requestRender();
      this.pushViewHistory();
    }
  }

  zoomAt(fx, fy, factor, animate = false) {
    if (!animate && this.cameraAnimId) {
      cancelAnimationFrame(this.cameraAnimId);
      this.cameraAnimId = null;
    }
    const old = this.zoom;
    const next = Math.min(Math.max(0.01, this.zoom * factor), this.maxZoom);
    if (next === old) return;
    const r = next / old;
    const cx = this.width / 2;
    const cy = this.height / 2;
    const targetOx = (fx - cx) - ((fx - cx) - this.ox) * r;
    const targetOy = (fy - cy) - ((fy - cy) - this.oy) * r;

    if (animate) {
      this.animateTo(next, targetOx, targetOy, 220);
    } else {
      this.zoom = next;
      this.ox = targetOx;
      this.oy = targetOy;
      this.navUpdate();
      this.requestRender();
      this.pushViewHistory();
    }
  }

  zoomIn() { this.zoomAt(this.width / 2, this.height / 2, 1.45, true); }
  zoomOut() { this.zoomAt(this.width / 2, this.height / 2, 1 / 1.45, true); }

  // Açık sol/sağ yan panelleri hesaba katarak haritanın gerçekten görünür alanını döndürür
  getVisibleViewportInsets() {
    let left = 0;
    let right = 0;
    if (typeof document !== 'undefined') {
      const parcelEl = document.getElementById('parcelPanel');
      if (parcelEl && !parcelEl.classList.contains('hidden')) {
        const r = parcelEl.getBoundingClientRect();
        if (r.width > 0 && r.left < 40) left = Math.max(left, r.width);
      }
      for (const id of ['layerPanel', 'pointListPanel']) {
        const el = document.getElementById(id);
        if (el && !el.classList.contains('hidden')) {
          const r = el.getBoundingClientRect();
          if (r.width > 0 && r.right > (window.innerWidth - 40)) {
            right = Math.max(right, r.width);
          }
        }
      }
    }
    const availW = this.width - left - right;
    // Çok dar ekranda panel tüm ekranı kaplıyorsa kaydırma yapma (paneli çağıran taraf kapatır)
    if (availW < 220) {
      return { left: 0, right: 0, availW: Math.max(100, this.width), shiftX: 0 };
    }
    return {
      left,
      right,
      availW,
      shiftX: (left - right) / 2.0
    };
  }

  zoomToBounds(x0, x1, y0, y1, animate = true) {
    if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(y0) || !Number.isFinite(y1)) return;
    const rawW = Math.abs(x1 - x0);
    const rawH = Math.abs(y1 - y0);
    // Çok küçük objelerde/parsellerde uyduyu piksel piksel yaklaştırmamak için asgari 12m pencere
    const w = Math.max(rawW, 0.001);
    const h = Math.max(rawH, 0.001);
    const base = Math.max(0.000001, this.bs());
    const inset = this.getVisibleViewportInsets();
    const fitW = Math.max(120, inset.availW * 0.74);
    const fitH = Math.max(120, this.height * 0.74);
    const targetZoom = Math.min(Math.max(0.01, Math.min(fitW / (w * base), fitH / (h * base))), this.maxZoom);
    const cx = (x0 + x1) / 2.0;
    const cy = (y0 + y1) / 2.0;
    const projectCx = (this.minX + this.maxX) / 2.0;
    const projectCy = (this.minY + this.maxY) / 2.0;
    const targetOx = -((cx - projectCx) * base * targetZoom) + inset.shiftX;
    const targetOy = ((cy - projectCy) * base * targetZoom);

    if (animate) {
      this.animateTo(targetZoom, targetOx, targetOy, 320);
    } else {
      if (this.cameraAnimId) {
        cancelAnimationFrame(this.cameraAnimId);
        this.cameraAnimId = null;
      }
      this.zoom = targetZoom;
      this.ox = targetOx;
      this.oy = targetOy;
      this.navUpdate();
      this.requestRender();
      this.pushViewHistory();
    }
  }

  zoomToSelected() {
    if (!this.selected || !this.selected.points || !this.selected.points.length) return false;
    const ps = this.selected.points;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    this.zoomToBounds(minX, maxX, minY, maxY, true);
    return true;
  }

  // Tabakaya Odaklan (Zoom to Layer)
  zoomToLayer(layerIndex) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let count = 0;
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.layer !== layerIndex || !e.points || e.points.length === 0) continue;
      for (let j = 0; j < e.points.length; j++) {
        const p = e.points[j];
        count++;
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
    }
    if (count === 0) return false;
    // Tabakayı görünür yap
    this.setLayerVisible(layerIndex, true);
    this.zoomToBounds(minX, maxX, minY, maxY, true);
    return true;
  }

  // Koordinata Git (Zoom to Coordinate with Pulse Beacon Radar)
  zoomToCoordinate(worldX, worldY, zoomFactor = null, label = "Hedef Nokta") {
    if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) return false;
    const base = Math.max(0.000001, this.bs());
    const inset = this.getVisibleViewportInsets();
    let targetZoom = zoomFactor;
    if (!targetZoom) {
      // Makul bir detay seviyesi: görünür alanda ~85m görüş alanı
      targetZoom = Math.min(this.maxZoom, Math.max(0.25, (inset.availW / (85 * base))));
    }

    const projectCx = (this.minX + this.maxX) / 2.0;
    const projectCy = (this.minY + this.maxY) / 2.0;
    const targetOx = -((worldX - projectCx) * base * targetZoom) + inset.shiftX;
    const targetOy = ((worldY - projectCy) * base * targetZoom);

    // Radar Beacon başlat
    this.activeBeacon = {
      x: worldX,
      y: worldY,
      label: label,
      startTime: performance.now(),
      duration: 3800 // 3.8 saniye sürecek parıldama efekti
    };

    this.animateTo(targetZoom, targetOx, targetOy, 350, () => {
      this.requestRender();
    });
    return true;
  }

  startZoomWindow() {
    this.zoomWindow = true;
    this.zoomWindowStart = null;
    this.zoomWindowNow = null;
    if (this.onMeasureInfo) this.onMeasureInfo("ZOOM PENCERE • Haritada alanı sürükleyin");
  }

  cancelZoomWindow() {
    this.zoomWindow = false;
    this.zoomWindowStart = null;
    this.zoomWindowNow = null;
    this.updateCursor();
    this.requestRender();
  }

  startBoxSelect() {
    this.boxSelect = true;
    this.boxSelectStart = null;
    this.boxSelectNow = null;
    this.canvas.style.cursor = "crosshair";
    if (this.onMeasureInfo) this.onMeasureInfo("KUTU SEÇİMİ • Sol tıkla sürükleyerek seçim alanını belirleyin");
    this.requestRender();
  }

  cancelBoxSelect() {
    this.boxSelect = false;
    this.boxSelectStart = null;
    this.boxSelectNow = null;
    this.updateCursor();
    this.requestRender();
  }

  startPrintWindow(onSelected) {
    this.zoomWindow = false;
    this.zoomWindowStart = null;
    this.zoomWindowNow = null;
    this.boxSelect = false;
    this.boxSelectStart = null;
    this.boxSelectNow = null;
    this.printWindow = true;
    this.printWindowStart = null;
    this.printWindowNow = null;
    this.onPrintWindowSelected = typeof onSelected === "function" ? onSelected : null;
    this.canvas.style.cursor = "crosshair";
    if (this.onMeasureInfo) this.onMeasureInfo("A4 ÇIKTI PENCERESİ • Haritada çıktı alınacak dikdörtgen alanı sol tıkla sürükleyin (Sağ tık / Esc: İptal)");
    this.requestRender();
  }

  cancelPrintWindow() {
    this.printWindow = false;
    this.printWindowStart = null;
    this.printWindowNow = null;
    this.onPrintWindowSelected = null;
    this.updateCursor();
    this.requestRender();
  }

  // Seçilen dünya koordinat penceresini yüksek çözünürlüklü ayrı bir Canvas'a çiz (A4 Çıktı & PDF)
  renderRegionToCanvas(bounds, targetW, targetH, options = {}) {
    const offCanvas = document.createElement('canvas');
    offCanvas.width = Math.max(100, Math.round(targetW));
    offCanvas.height = Math.max(100, Math.round(targetH));
    const offCtx = offCanvas.getContext('2d', { alpha: false });

    const bMinX = Math.min(bounds.minX, bounds.maxX);
    const bMaxX = Math.max(bounds.minX, bounds.maxX);
    const bMinY = Math.min(bounds.minY, bounds.maxY);
    const bMaxY = Math.max(bounds.minY, bounds.maxY);
    const bcx = (bMinX + bMaxX) / 2.0;
    const bcy = (bMinY + bMaxY) / 2.0;
    const bw = Math.max(0.01, bMaxX - bMinX);
    const bh = Math.max(0.01, bMaxY - bMinY);

    const mapWidthMm = Math.max(20, Number(options.mapWidthMm) || 277);
    const reqScale = Number(options.scaleDenom) || 0;

    let s;
    if (reqScale > 0) {
      const worldWAtScale = (mapWidthMm / 1000.0) * reqScale;
      s = offCanvas.width / Math.max(0.001, worldWAtScale);
    } else {
      s = Math.min(offCanvas.width / bw, offCanvas.height / bh) * 0.96;
    }
    const worldW = offCanvas.width / s;
    const worldH = offCanvas.height / s;
    const actualScaleDenom = worldW / (mapWidthMm / 1000.0);

    const saved = {
      ctx: this.ctx,
      width: this.width,
      height: this.height,
      zoom: this.zoom,
      ox: this.ox,
      oy: this.oy,
      minX: this.minX,
      maxX: this.maxX,
      minY: this.minY,
      maxY: this.maxY,
      isDragging: this.isDragging,
      performanceMode: this.performanceMode,
      showMinimap: this.showMinimap,
      satelliteEnabled: this.satelliteEnabled,
      theme: this.theme,
      imarVisible: this.imarOverlay ? this.imarOverlay.visible : false,
      imarStyle: this.imarOverlay ? this.imarOverlay.styleMode : 'color',
      imarPlanVis: this.imarPlans ? Array.from(this.imarPlans.entries()).map(([k, p]) => [k, p.visible]) : [],
      snapHit: this.snapHit
    };

    try {
      this._isPrintRender = true;
      this.ctx = offCtx;
      this.width = offCanvas.width;
      this.height = offCanvas.height;
      this.isDragging = false;
      this.performanceMode = false;
      this.showMinimap = false;
      this.snapHit = null;

      if (typeof options.includeSatellite === 'boolean') {
        this.satelliteEnabled = options.includeSatellite;
      }
      if (options.forceLightTheme && !this.satelliteEnabled) {
        this.theme = 'light';
      }
      if (this.imarOverlay) {
        if (typeof options.includeImar === 'boolean') {
          this.imarOverlay.visible = options.includeImar && this.imarOverlay.loaded;
          if (!options.includeImar && this.imarPlans) {
            for (const p of this.imarPlans.values()) p.visible = false;
          }
        }
        if (!this.satelliteEnabled && this.imarOverlay.styleMode === 'satellite') {
          this.imarOverlay.styleMode = 'color';
        }
      }

      if (!Number.isFinite(this.minX) || !Number.isFinite(this.maxX) || Math.abs(this.maxX - this.minX) < 0.001) {
        this.minX = bMinX;
        this.maxX = bMaxX;
        this.minY = bMinY;
        this.maxY = bMaxY;
      }

      const base = Math.max(0.000001, this.bs());
      const projCx = (this.minX + this.maxX) / 2.0;
      const projCy = (this.minY + this.maxY) / 2.0;
      this.zoom = s / base;
      this.ox = -(bcx - projCx) * s;
      this.oy = (bcy - projCy) * s;

      this.render();
    } finally {
      this._isPrintRender = false;
      this.ctx = saved.ctx;
      this.width = saved.width;
      this.height = saved.height;
      this.zoom = saved.zoom;
      this.ox = saved.ox;
      this.oy = saved.oy;
      this.minX = saved.minX;
      this.maxX = saved.maxX;
      this.minY = saved.minY;
      this.maxY = saved.maxY;
      this.isDragging = saved.isDragging;
      this.performanceMode = saved.performanceMode;
      this.showMinimap = saved.showMinimap;
      this.satelliteEnabled = saved.satelliteEnabled;
      this.theme = saved.theme;
      this.snapHit = saved.snapHit;
      if (this.imarOverlay) {
        this.imarOverlay.visible = saved.imarVisible;
        this.imarOverlay.styleMode = saved.imarStyle;
      }
      if (this.imarPlans && Array.isArray(saved.imarPlanVis)) {
        for (const [k, vis] of saved.imarPlanVis) {
          const p = this.imarPlans.get(k);
          if (p) p.visible = vis;
        }
      }
    }

    return {
      canvas: offCanvas,
      actualScaleDenom,
      pxPerMeter: s,
      frameBounds: {
        minX: bcx - worldW / 2.0,
        maxX: bcx + worldW / 2.0,
        minY: bcy - worldH / 2.0,
        maxY: bcy + worldH / 2.0
      }
    };
  }

  selectInBox(minX, maxX, minY, maxY) {
    let chosen = null;
    const matched = [];
    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      if (this.hidden.has(e.layer) || this.lockedLayers.has(e.layer)) continue;
      if (!e.points || e.points.length === 0) continue;

      let inside = false;
      for (let pIdx = 0; pIdx < e.points.length; pIdx++) {
        const p = e.points[pIdx];
        if (p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY) {
          inside = true;
          break;
        }
      }
      if (inside) {
        matched.push(e);
        if (!chosen || (chosen.kind !== "Polygon" && e.kind === "Polygon")) {
          chosen = e;
        }
      }
    }

    if (chosen) {
      this.selected = chosen;
      this.boxSelectedEntities = matched;
      this.emitSelectionInfo(chosen);
      if (this.onMeasureInfo) {
        const desc = chosen.kind === "Polygon" ? `Alan: ${this.calcArea(chosen.points).toFixed(2)} m²` : `${chosen.points.length} nokta`;
        const extra = matched.length > 1 ? ` (+${matched.length - 1} obje daha kutuda)` : "";
        this.onMeasureInfo(`Kutu ile Seçildi • ${this.layerName(chosen.layer)} • ${desc}${extra}`);
      }
    } else {
      this.clearSelection();
      if (this.onMeasureInfo) this.onMeasureInfo("Kutu içinde seçilecek obje bulunamadı");
    }
  }

  selectAll() {
    if (this.entities.length === 0) {
      if (this.onMeasureInfo) this.onMeasureInfo("Çizimde seçilecek geometri yok");
      return 0;
    }
    const poly = this.entities.find(e => e.kind === "Polygon" && !this.hidden.has(e.layer));
    if (poly) {
      this.selected = poly;
      const p0 = (poly.points && poly.points[0]) ? poly.points[0] : { x: 0, y: 0 };
      const perimeter = this.calcLength(poly.points, true);
      if (this.onSelectionChanged) {
        this.onSelectionChanged({
          entity: poly,
          kind: poly.kind,
          layer: poly.layer,
          layerName: this.layerName(poly.layer),
          layerColor: this.color(poly.layer),
          text: poly.text || '',
          area: this.calcArea(poly.points),
          perimeter,
          length: perimeter,
          pointsCount: poly.points.length,
          tkgmId: poly.tkgmId,
          x: p0.x,
          y: p0.y,
          allCount: this.entities.length,
          queryMode: this.queryMode
        });
      }
      if (this.onMeasureInfo) {
        this.onMeasureInfo(`Tüm Çizim Seçildi • Toplam ${this.entities.length.toLocaleString()} obje`);
      }
      this.requestRender();
      return this.entities.length;
    }
    return 0;
  }

  toggleElevations() {
    this.showElevations = !this.showElevations;
    this.requestRender();
    return this.showElevations;
  }

  // Yazı & Nokta Adı Ölçeği Ayarla (0.6x - 2.5x)
  setTextScale(scale) {
    this.textScale = Math.max(0.5, Math.min(3.0, scale));
    this.requestRender();
    return this.textScale;
  }

  cycleTextScale() {
    const scales = [0.8, 1.0, 1.3, 1.7];
    const current = this.textScale || 1.0;
    let nextIdx = 0;
    for (let i = 0; i < scales.length; i++) {
      if (Math.abs(scales[i] - current) < 0.05) {
        nextIdx = (i + 1) % scales.length;
        break;
      }
    }
    return this.setTextScale(scales[nextIdx]);
  }

  findOpenPolygons() {
    this.topologyErrors = [];
    const endpoints = [];

    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (this.hidden.has(e.layer)) continue;
      if (e.kind === "Line" && e.points.length >= 2) {
        endpoints.push({ x: e.points[0].x, y: e.points[0].y, layer: e.layer });
        endpoints.push({ x: e.points[1].x, y: e.points[1].y, layer: e.layer });
      } else if (e.kind === "Polyline" && e.points.length >= 2) {
        endpoints.push({ x: e.points[0].x, y: e.points[0].y, layer: e.layer });
        endpoints.push({ x: e.points[e.points.length - 1].x, y: e.points[e.points.length - 1].y, layer: e.layer });
      }
    }

    // O(n) uzamsal kova indeksi ile açık uç tespiti (büyük çizimlerde donmayı önler)
    const eps = 0.05;
    const buckets = new Map();
    for (let i = 0; i < endpoints.length; i++) {
      const p = endpoints[i];
      const bx = Math.floor(p.x / eps);
      const by = Math.floor(p.y / eps);
      const key = `${bx},${by}`;
      let list = buckets.get(key);
      if (!list) {
        list = [];
        buckets.set(key, list);
      }
      list.push(i);
    }

    for (let i = 0; i < endpoints.length; i++) {
      const p1 = endpoints[i];
      const bx = Math.floor(p1.x / eps);
      const by = Math.floor(p1.y / eps);
      let matched = false;
      for (let dx = -1; dx <= 1 && !matched; dx++) {
        for (let dy = -1; dy <= 1 && !matched; dy++) {
          const list = buckets.get(`${bx + dx},${by + dy}`);
          if (!list) continue;
          for (let k = 0; k < list.length; k++) {
            const j = list[k];
            if (i === j) continue;
            const p2 = endpoints[j];
            if (Math.hypot(p1.x - p2.x, p1.y - p2.y) <= eps) {
              matched = true;
              break;
            }
          }
        }
      }
      if (!matched) {
        this.topologyErrors.push(p1);
        if (this.topologyErrors.length >= 50) break;
      }
    }

    this.requestRender();
    return this.topologyErrors.length;
  }

  clearTopologyErrors() {
    this.topologyErrors = [];
    this.requestRender();
  }

  cycleFillMode() {
    if (this.fillMode === this.FillMode.NONE) this.fillMode = this.FillMode.SOLID;
    else if (this.fillMode === this.FillMode.SOLID) this.fillMode = this.FillMode.HATCH;
    else this.fillMode = this.FillMode.NONE;
    this.requestRender();
    return this.fillMode;
  }

  fillModeName() {
    switch (this.fillMode) {
      case this.FillMode.NONE: return "Yok";
      case this.FillMode.SOLID: return "Dolu";
      case this.FillMode.HATCH: return "Taralı";
    }
  }

  setLayerVisible(idx, v) {
    if (v) this.hidden.delete(idx);
    else this.hidden.add(idx);
    this.requestRender();
  }

  setAllLayersVisible(v) {
    this.hidden.clear();
    if (!v) {
      const distinct = new Set(this.entities.map(e => e.layer));
      for (const l of distinct) this.hidden.add(l);
    }
    this.requestRender();
  }

  isLayerVisible(idx) {
    return !this.hidden.has(idx);
  }

  setLayerColor(idx, colorHex) {
    if (!this.layerColors) this.layerColors = [];
    this.layerColors[idx] = colorHex;
    this.requestRender();
  }

  toggleLayerLock(idx) {
    if (this.lockedLayers.has(idx)) {
      this.lockedLayers.delete(idx);
      return false;
    } else {
      this.lockedLayers.add(idx);
      return true;
    }
  }

  isLayerLocked(idx) {
    return this.lockedLayers.has(idx);
  }

  // Tabaka Bazlı Yazı / Parsel No / Nokta Adı Aç/Kapat
  toggleLayerText(idx) {
    if (this.hiddenTextLayers.has(idx)) {
      this.hiddenTextLayers.delete(idx);
      this.requestRender();
      return true; // Yazılar açık
    } else {
      this.hiddenTextLayers.add(idx);
      this.requestRender();
      return false; // Yazılar kapalı
    }
  }

  isLayerTextVisible(idx) {
    return !this.hiddenTextLayers.has(idx);
  }

  setAllLayerTextsVisible(v) {
    this.hiddenTextLayers.clear();
    if (!v) {
      const distinct = new Set(this.entities.map(e => e.layer));
      for (const l of distinct) this.hiddenTextLayers.add(l);
    }
    this.requestRender();
  }

  // Tabaka Bazlı Nokta Adı / Numarası Aç/Kapat (Ayrı Ayrı Yönetim)
  toggleLayerPointNames(idx) {
    if (this.hiddenPointNameLayers.has(idx)) {
      this.hiddenPointNameLayers.delete(idx);
      this.requestRender();
      return true; // Bu tabakanın nokta adları açık
    } else {
      this.hiddenPointNameLayers.add(idx);
      this.requestRender();
      return false; // Bu tabakanın nokta adları kapalı
    }
  }

  isLayerPointNamesVisible(idx) {
    return !this.hiddenPointNameLayers.has(idx);
  }

  setAllLayerPointNamesVisible(v) {
    this.hiddenPointNameLayers.clear();
    if (!v) {
      const distinct = new Set(this.entities.map(e => e.layer));
      for (const l of distinct) this.hiddenPointNameLayers.add(l);
    }
    this.requestRender();
  }

  // Tabaka Bazlı Balastro (Nokta / Tarama İşareti) Aç/Kapat
  toggleLayerBalastro(idx) {
    if (this.hiddenBalastroLayers.has(idx)) {
      this.hiddenBalastroLayers.delete(idx);
      this.requestRender();
      return true;
    } else {
      this.hiddenBalastroLayers.add(idx);
      this.requestRender();
      return false;
    }
  }

  isLayerBalastroVisible(idx) {
    return this.showBalastro && !this.hiddenBalastroLayers.has(idx);
  }

  setAllLayerBalastroVisible(v) {
    this.hiddenBalastroLayers.clear();
    this.showBalastro = !!v;
    if (!v) {
      const distinct = new Set(this.entities.map(e => e.layer));
      for (const l of distinct) this.hiddenBalastroLayers.add(l);
    }
    this.requestRender();
  }

  isolateLayer(idx) {
    if (this.isolateState && this.isolateState.layer === idx) {
      // Önceki duruma geri dön (Restore)
      this.hidden = new Set(this.isolateState.hidden);
      this.isolateState = null;
    } else {
      // Mevcut durumu sakla ve sadece bu tabakayı aç
      this.isolateState = {
        layer: idx,
        hidden: new Set(this.hidden)
      };
      const distinct = new Set(this.entities.map(e => e.layer));
      this.hidden.clear();
      for (const l of distinct) {
        if (l !== idx) this.hidden.add(l);
      }
    }
    this.requestRender();
    return this.isolateState !== null;
  }

  invertLayersVisibility() {
    const distinct = new Set(this.entities.map(e => e.layer));
    const newHidden = new Set();
    for (const l of distinct) {
      if (!this.hidden.has(l)) {
        newHidden.add(l);
      }
    }
    this.hidden = newHidden;
    this.requestRender();
  }

  addNewLayer(name, color = "#58a6ff") {
    if (!this.layers) this.layers = [];
    if (!this.layerColors) this.layerColors = [];
    const newIdx = this.layers.length;
    this.layers.push(name.trim() || `Tabaka ${newIdx}`);
    this.layerColors.push(color);
    this.hidden.delete(newIdx);
    this.requestRender();
    return newIdx;
  }

  // Seçili obje bilgisini tüm dinleyicilere standart formatta bildir
  emitSelectionInfo(e = null) {
    const ent = e || this.selected;
    if (!this.onSelectionChanged) return;
    if (!ent) {
      this.onSelectionChanged(null);
      return;
    }
    const ep = this.getEntityEndpoints(ent);
    const p0 = (ep && ep.start) ? ep.start : ((ent.points && ent.points[0]) ? ent.points[0] : { x: 0, y: 0 });
    const area = (ent.kind === "Polygon") ? this.calcArea(ent.points) : 0;
    const perimeter = (ent.kind === "Polygon") ? this.calcPerimeter(ent.points) : 0;
    const len = (ent.kind === "Polygon")
      ? perimeter
      : ((ent.kind === "Circle")
        ? 2 * Math.PI * (ent.radius || 0)
        : (ep ? ep.length : this.calcLength(ent.points, false)));
    this.onSelectionChanged({
      entity: ent,
      kind: ent.kind,
      layer: ent.layer,
      layerName: this.layerName(ent.layer),
      layerColor: this.color(ent.layer),
      pointsCount: ent.points ? ent.points.length : 1,
      text: ent.text || '',
      tkgmId: ent.tkgmId,
      x: p0.x,
      y: p0.y,
      isOpenLine: !!(ep && ep.isOpenLine),
      startPoint: ep ? ep.start : null,
      endPoint: ep ? ep.end : null,
      azimuthGon: ep ? ep.azimuthGon : null,
      area,
      perimeter,
      length: len,
      boxSelectedCount: (this.boxSelectedEntities && this.boxSelectedEntities.length > 1) ? this.boxSelectedEntities.length : 1,
      queryMode: this.queryMode
    });
  }

  // Proje içinde seçili objenin (veya çoklu seçilen objelerin) tabakasını değiştir
  changeEntityLayer(targetLayerIdx, entitiesList = null) {
    const idx = parseInt(targetLayerIdx, 10);
    if (!Number.isInteger(idx) || idx < 0 || idx >= this.layers.length) {
      return { success: false, error: "Geçersiz hedef tabaka seçildi." };
    }

    const targets = Array.isArray(entitiesList) && entitiesList.length > 0
      ? entitiesList.filter(Boolean)
      : (this.selected ? [this.selected] : []);

    if (targets.length === 0) {
      return { success: false, error: "Tabakası değiştirilecek seçili obje bulunamadı." };
    }

    const changes = [];
    for (let i = 0; i < targets.length; i++) {
      const ent = targets[i];
      if (!ent || ent.layer === idx) continue;
      const oldLayer = ent.layer;
      ent.layer = idx;
      changes.push({ entity: ent, oldLayer, newLayer: idx });
    }

    if (changes.length === 0) {
      return {
        success: true,
        changedCount: 0,
        newLayer: idx,
        newLayerName: this.layerName(idx),
        newLayerColor: this.color(idx),
        message: "Seçili obje zaten bu tabakada."
      };
    }

    // Geri alma geçmişine ekle
    this.layerChangeHistory.push(changes);
    if (this.layerChangeHistory.length > 50) {
      this.layerChangeHistory.shift();
    }
    this.pushUndoAction({ type: 'layerChanges', label: 'Tabaka Değiştir', changes });

    // Hedef tabaka gizliyse görünür yap
    this.hidden.delete(idx);

    if (this.selected) {
      this.emitSelectionInfo(this.selected);
    }
    this.requestRender();

    const firstOld = changes[0].oldLayer;
    return {
      success: true,
      changedCount: changes.length,
      oldLayer: firstOld,
      oldLayerName: this.layerName(firstOld),
      newLayer: idx,
      newLayerName: this.layerName(idx),
      newLayerColor: this.color(idx)
    };
  }

  // Son tabaka değişikliğini geri al
  undoLastLayerChange() {
    if (!this.layerChangeHistory || this.layerChangeHistory.length === 0) {
      return { success: false, restoredCount: 0 };
    }
    const lastChanges = this.layerChangeHistory.pop();
    let restored = 0;
    for (const item of lastChanges) {
      if (item && item.entity) {
        item.entity.layer = item.oldLayer;
        this.hidden.delete(item.oldLayer);
        restored++;
      }
    }
    if (this.selected) {
      this.emitSelectionInfo(this.selected);
    }
    this.requestRender();
    return { success: true, restoredCount: restored };
  }

  // =========================================================================
  // GÜÇLENDİRİLMİŞ PROJE GERİ ALMA (UNDO), KAYDET/YÜKLE & MÜHENDİSLİK MOTORU
  // =========================================================================
  notifyEntitiesChanged() {
    if (typeof this.onEntitiesChanged === "function") {
      try { this.onEntitiesChanged(); } catch (e) {}
    }
  }

  pushUndoAction(action) {
    if (!action) return;
    if (!this.undoStack) this.undoStack = [];
    this.undoStack.push(action);
    if (this.undoStack.length > 30) {
      this.undoStack.shift();
    }
  }

  undoLastEdit() {
    if (!this.undoStack || this.undoStack.length === 0) {
      return { success: false, message: "Geri alınacak proje işlemi bulunmuyor." };
    }
    const act = this.undoStack.pop();
    if (act.type === 'layerChanges' && Array.isArray(act.changes)) {
      for (const ch of act.changes) {
        if (ch && ch.entity) {
          ch.entity.layer = ch.oldLayer;
          this.hidden.delete(ch.oldLayer);
        }
      }
      if (this.selected) this.emitSelectionInfo(this.selected);
      this.requestRender();
      this.notifyEntitiesChanged();
      return { success: true, label: act.label || 'Tabaka Değişikliği', count: act.changes.length };
    }
    if (act.type === 'addEntities' && Array.isArray(act.entities)) {
      const toRemove = new Set(act.entities);
      this.entities = this.entities.filter(e => !toRemove.has(e));
      if (this.selected && toRemove.has(this.selected)) this.clearSelection();
      this.rebuildSpatialIndex();
      this.requestRender();
      this.notifyEntitiesChanged();
      return { success: true, label: act.label || 'Obje Ekleme', count: act.entities.length };
    }
    if (act.type === 'removeEntities' && Array.isArray(act.items)) {
      const sorted = act.items.slice().sort((a, b) => a.index - b.index);
      for (const item of sorted) {
        if (!item || !item.entity) continue;
        const idx = Math.max(0, Math.min(this.entities.length, item.index));
        this.entities.splice(idx, 0, item.entity);
      }
      this.rebuildSpatialIndex();
      if (sorted[0] && sorted[0].entity) {
        this.selected = sorted[0].entity;
        this.emitSelectionInfo(this.selected);
      }
      this.requestRender();
      this.notifyEntitiesChanged();
      return { success: true, label: act.label || 'Obje Silme', count: sorted.length };
    }
    if (act.type === 'replaceEntity' && act.oldEntity) {
      const addedSet = new Set(act.newEntities || []);
      const idx = this.entities.findIndex(e => addedSet.has(e));
      this.entities = this.entities.filter(e => !addedSet.has(e));
      if (idx >= 0) this.entities.splice(idx, 0, act.oldEntity);
      else this.entities.push(act.oldEntity);
      this.selected = act.oldEntity;
      this.rebuildSpatialIndex();
      this.emitSelectionInfo(this.selected);
      this.requestRender();
      this.notifyEntitiesChanged();
      return { success: true, label: act.label || 'Geometri Dönüşümü', count: 1 };
    }
    if (act.type === 'snapshot') {
      this.entities = act.entities;
      this.layers = act.layers;
      this.layerColors = act.layerColors;
      this.layerWidths = act.layerWidths;
      this.hidden = new Set(act.hidden || []);
      this.lockedLayers = new Set(act.lockedLayers || []);
      if (act.hiddenTextLayers) this.hiddenTextLayers = new Set(act.hiddenTextLayers);
      if (act.hiddenPointNameLayers) this.hiddenPointNameLayers = new Set(act.hiddenPointNameLayers);
      if (act.hiddenBalastroLayers) this.hiddenBalastroLayers = new Set(act.hiddenBalastroLayers);
      this.isolateState = null;
      this.clearSelection();
      this.rebuildSpatialIndex();
      this.requestRender();
      this.notifyEntitiesChanged();
      return { success: true, label: act.label || 'Tabaka İşlemi', count: 1 };
    }
    return { success: false, message: "Geri alma işlemi uygulanamadı." };
  }

  // Dışarıdan (DXF / KML) gelen veriyi mevcut çizimin üzerine katman olarak ekle
  mergeImportedEntities(imported, layerPrefix = "") {
    if (!imported || !Array.isArray(imported.entities) || imported.entities.length === 0) {
      return { success: false, addedEntities: 0, addedLayers: 0 };
    }
    const layerRemap = new Map();
    let addedLayers = 0;
    const srcLayers = imported.layers || [];
    const srcColors = imported.layerColors || [];
    const srcWidths = imported.layerWidths || [];
    const srcVis = imported.layerVisibility || [];

    for (let i = 0; i < srcLayers.length; i++) {
      const baseName = srcLayers[i] || `KATMAN_${i}`;
      const fullName = layerPrefix ? `${layerPrefix}_${baseName}` : baseName;
      let dstIdx = this.layers.indexOf(fullName);
      if (dstIdx === -1) {
        dstIdx = this.addNewLayer(fullName, srcColors[i] || "#0284c7");
        if (srcWidths[i] > 0) this.layerWidths[dstIdx] = srcWidths[i];
        if (srcVis[i] === false) this.hidden.add(dstIdx);
        addedLayers++;
      }
      layerRemap.set(i, dstIdx);
    }

    const added = [];
    for (let i = 0; i < imported.entities.length; i++) {
      const e = imported.entities[i];
      let dstLayer = layerRemap.get(e.layer);
      if (dstLayer === undefined) {
        const fallbackName = layerPrefix ? `${layerPrefix}_0` : "ITHAL_KATMAN";
        dstLayer = this.layers.indexOf(fallbackName);
        if (dstLayer === -1) {
          dstLayer = this.addNewLayer(fallbackName, "#0284c7");
          addedLayers++;
        }
      }
      const cloned = {
        ...e,
        layer: dstLayer,
        points: (e.points || []).map(p => ({ x: p.x, y: p.y, z: p.z || 0 }))
      };
      this.entities.push(cloned);
      added.push(cloned);
    }

    if (added.length > 0) {
      this.pushUndoAction({ type: 'addEntities', label: `${imported.format || 'Dosya'} Üzerine Ekle`, entities: added });
      this.rebuildSpatialIndex();
      this.requestRender();
      this.notifyEntitiesChanged();
    }
    return { success: true, addedEntities: added.length, addedLayers };
  }

  // Tüm projeyi taşınabilir EsoCAD JSON formatında paketle
  serializeProject(meta = {}) {
    return {
      format: "EsoCAD-Project",
      version: 2,
      savedAt: new Date().toISOString(),
      meta,
      projection: this.projection || "NONE",
      theme: this.theme || "light",
      lineWidthScale: this.lineWidthScale || 1.0,
      textScale: this.textScale || 1.0,
      showGrid: !!this.showGrid,
      showAreas: !!this.showAreas,
      showPointNames: !!this.showPointNames,
      showBalastro: this.showBalastro !== false,
      layers: (this.layers || []).slice(),
      layerColors: (this.layerColors || []).slice(),
      layerWidths: (this.layerWidths || []).slice(),
      lineTypes: (this.lineTypes || []).slice(),
      hidden: Array.from(this.hidden || []),
      lockedLayers: Array.from(this.lockedLayers || []),
      hiddenTextLayers: Array.from(this.hiddenTextLayers || []),
      hiddenPointNameLayers: Array.from(this.hiddenPointNameLayers || []),
      hiddenBalastroLayers: Array.from(this.hiddenBalastroLayers || []),
      savedPoints: (this.savedPoints || []).map(p => ({
        x: p.x, y: p.y, z: p.z || 0, name: p.name || "", note: p.note || ""
      })),
      entities: (this.entities || []).map(e => ({
        kind: e.kind,
        layer: e.layer,
        points: (e.points || []).map(pt => ({ x: pt.x, y: pt.y, z: pt.z || 0 })),
        text: e.text || "",
        radius: e.radius || 0,
        startAngle: e.startAngle || 0,
        endAngle: e.endAngle || 0,
        textHeight: e.textHeight || 0,
        rotation: e.rotation || 0,
        symbolCode: e.symbolCode !== undefined ? e.symbolCode : -1,
        scale: e.scale || 1,
        lineType: e.lineType || 0,
        lineWidth: e.lineWidth || undefined,
        tkgmId: e.tkgmId || undefined,
        meta: e.meta || undefined
      })),
      camera: { zoom: this.zoom, ox: this.ox, oy: this.oy }
    };
  }

  // Kayıtlı EsoCAD JSON projesini yükle
  loadProjectData(data) {
    if (!data || data.format !== "EsoCAD-Project" || !Array.isArray(data.entities)) {
      return { success: false, error: "Geçerli bir EsoCAD proje dosyası (.esocad.json) değil." };
    }
    this.entities = data.entities;
    this.layers = Array.isArray(data.layers) ? data.layers.slice() : [];
    this.layerColors = Array.isArray(data.layerColors) ? data.layerColors.slice() : [];
    this.layerWidths = Array.isArray(data.layerWidths) ? data.layerWidths.slice() : [];
    this.lineTypes = Array.isArray(data.lineTypes) ? data.lineTypes.slice() : [];
    this.hidden = new Set(Array.isArray(data.hidden) ? data.hidden : []);
    this.lockedLayers = new Set(Array.isArray(data.lockedLayers) ? data.lockedLayers : []);
    this.hiddenTextLayers = new Set(Array.isArray(data.hiddenTextLayers) ? data.hiddenTextLayers : []);
    this.hiddenPointNameLayers = new Set(Array.isArray(data.hiddenPointNameLayers) ? data.hiddenPointNameLayers : []);
    this.hiddenBalastroLayers = new Set(Array.isArray(data.hiddenBalastroLayers) ? data.hiddenBalastroLayers : []);
    this.savedPoints = Array.isArray(data.savedPoints) ? data.savedPoints.slice() : [];
    if (data.projection) this.projection = data.projection;
    if (Number.isFinite(data.lineWidthScale)) this.lineWidthScale = data.lineWidthScale;
    if (Number.isFinite(data.textScale)) this.textScale = data.textScale;
    this.showGrid = !!data.showGrid;
    this.showAreas = !!data.showAreas;
    this.showPointNames = !!data.showPointNames;
    this.showBalastro = data.showBalastro !== false;
    this.undoStack = [];
    this.layerChangeHistory = [];
    this.clearSelection();
    this.rebuildSpatialIndex();

    if (data.camera && Number.isFinite(data.camera.zoom) && data.camera.zoom > 0) {
      this.zoom = data.camera.zoom;
      this.ox = Number.isFinite(data.camera.ox) ? data.camera.ox : 0;
      this.oy = Number.isFinite(data.camera.oy) ? data.camera.oy : 0;
    } else if (this.entities.length > 0 || this.savedPoints.length > 0) {
      this.fitToScreen(false);
    }

    this.requestRender();
    this.notifySavedPointsChanged();
    this.notifyEntitiesChanged();
    return {
      success: true,
      entityCount: this.entities.length,
      layerCount: this.layers.length,
      savedPointsCount: this.savedPoints.length,
      projection: this.projection
    };
  }

  // Proje istatistik özeti
  getProjectStats() {
    const byKind = { Polygon: 0, Line: 0, Polyline: 0, Point: 0, Text: 0, Arc: 0, Circle: 0, Symbol: 0, Other: 0 };
    let totalArea = 0;
    let totalLineLength = 0;
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (byKind[e.kind] !== undefined) byKind[e.kind]++;
      else byKind.Other++;
      if (e.kind === "Polygon" && e.points && e.points.length >= 3) {
        totalArea += this.calcArea(e.points);
      } else if ((e.kind === "Line" || e.kind === "Polyline") && e.points && e.points.length >= 2) {
        totalLineLength += this.calcLength(e.points, false);
      } else if (e.kind === "Arc" && e.radius > 0) {
        const ep = this.getEntityEndpoints(e);
        if (ep) totalLineLength += ep.length;
      }
    }
    const counts = this.layerCounts();
    let emptyLayers = 0;
    let visibleLayers = 0;
    for (let i = 0; i < this.layers.length; i++) {
      if (!counts.get(i)) emptyLayers++;
      if (!this.hidden.has(i)) visibleLayers++;
    }
    return {
      totalEntities: this.entities.length,
      byKind,
      totalLayers: this.layers.length,
      visibleLayers,
      emptyLayers,
      totalArea,
      totalLineLength,
      savedPointsCount: this.savedPoints ? this.savedPoints.length : 0,
      projection: this.projection || "NONE",
      bounds: { minX: this.minX, maxX: this.maxX, minY: this.minY, maxY: this.maxY }
    };
  }

  // İki tabakayı birleştir (Kaynak -> Hedef)
  mergeLayers(sourceIdx, targetIdx) {
    const src = parseInt(sourceIdx, 10);
    const dst = parseInt(targetIdx, 10);
    if (!Number.isInteger(src) || !Number.isInteger(dst) || src === dst || src < 0 || dst < 0 || src >= this.layers.length || dst >= this.layers.length) {
      return { success: false, error: "Lütfen farklı ve geçerli iki tabaka seçin." };
    }
    const changes = [];
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.layer === src) {
        e.layer = dst;
        changes.push({ entity: e, oldLayer: src, newLayer: dst });
      }
    }
    if (changes.length > 0) {
      this.pushUndoAction({ type: 'layerChanges', label: `Tabaka Birleştir (${this.layerName(src)} → ${this.layerName(dst)})`, changes });
    }
    this.hidden.delete(dst);
    if (this.selected) this.emitSelectionInfo(this.selected);
    this.requestRender();
    this.notifyEntitiesChanged();
    return { success: true, movedCount: changes.length, sourceName: this.layerName(src), targetName: this.layerName(dst) };
  }

  // İçinde hiç obje olmayan boş tabakaları temizle (indeksleri güvenle yeniden eşle)
  purgeEmptyLayers() {
    const counts = this.layerCounts();
    const keepIndices = [];
    for (let i = 0; i < this.layers.length; i++) {
      if ((counts.get(i) || 0) > 0) keepIndices.push(i);
    }
    const removedCount = this.layers.length - keepIndices.length;
    if (removedCount === 0) {
      return { success: true, removedCount: 0, remainingCount: this.layers.length };
    }

    // Geri alma için anlık kopya sakla
    this.pushUndoAction({
      type: 'snapshot',
      label: 'Boş Tabakaları Temizle',
      entities: this.entities.map(e => ({ ...e })),
      layers: this.layers.slice(),
      layerColors: this.layerColors.slice(),
      layerWidths: this.layerWidths.slice(),
      hidden: Array.from(this.hidden),
      lockedLayers: Array.from(this.lockedLayers),
      hiddenTextLayers: Array.from(this.hiddenTextLayers),
      hiddenPointNameLayers: Array.from(this.hiddenPointNameLayers),
      hiddenBalastroLayers: Array.from(this.hiddenBalastroLayers)
    });

    const remap = new Map();
    const newLayers = [];
    const newColors = [];
    const newWidths = [];
    keepIndices.forEach((oldIdx, newIdx) => {
      remap.set(oldIdx, newIdx);
      newLayers.push(this.layers[oldIdx]);
      newColors.push(this.layerColors[oldIdx]);
      newWidths.push(this.layerWidths[oldIdx] || 0);
    });

    const remapSet = (setObj) => {
      const next = new Set();
      for (const oldIdx of setObj) {
        if (remap.has(oldIdx)) next.add(remap.get(oldIdx));
      }
      return next;
    };

    for (let i = 0; i < this.entities.length; i++) {
      const nl = remap.get(this.entities[i].layer);
      if (nl !== undefined) this.entities[i].layer = nl;
    }

    this.layers = newLayers;
    this.layerColors = newColors;
    this.layerWidths = newWidths;
    this.hidden = remapSet(this.hidden);
    this.lockedLayers = remapSet(this.lockedLayers);
    this.hiddenTextLayers = remapSet(this.hiddenTextLayers);
    this.hiddenPointNameLayers = remapSet(this.hiddenPointNameLayers);
    this.hiddenBalastroLayers = remapSet(this.hiddenBalastroLayers);
    this.isolateState = null;

    if (this.selected) this.emitSelectionInfo(this.selected);
    this.requestRender();
    this.notifyEntitiesChanged();
    return { success: true, removedCount, remainingCount: newLayers.length };
  }

  // Belirli bir tabakayı geri alınabilir şekilde sil (objeleri silerek veya başka tabakaya taşıyarak)
  deleteLayer(layerIdx, options = {}) {
    const idx = parseInt(layerIdx, 10);
    const counts = this.layerCounts();
    const existsInList = Number.isInteger(idx) && idx >= 0 && idx < this.layers.length;
    const entityCount = counts.get(idx) || 0;

    if (!existsInList && entityCount === 0) {
      return { success: false, error: "Geçersiz tabaka seçildi." };
    }
    if (this.lockedLayers && this.lockedLayers.has(idx) && !options.force) {
      return { success: false, error: `"${this.layerName(idx)}" tabakası kilitli. Silmek için önce kilidi açın.` };
    }

    const mode = options.mode === 'move_entities' ? 'move_entities' : 'delete_entities';
    let targetIdx = null;
    if (mode === 'move_entities' && entityCount > 0) {
      targetIdx = parseInt(options.targetLayerIdx, 10);
      if (!Number.isInteger(targetIdx) || targetIdx < 0 || targetIdx >= this.layers.length || targetIdx === idx) {
        return { success: false, error: "Objelerin taşınacağı geçerli ve farklı bir hedef tabaka seçin." };
      }
    }

    const deletedName = this.layerName(idx);
    const targetName = targetIdx !== null ? this.layerName(targetIdx) : null;

    // Geri alma için tam proje anlık kopyası sakla
    this.pushUndoAction({
      type: 'snapshot',
      label: `Tabaka Sil (${deletedName})`,
      entities: this.entities.map(e => ({ ...e })),
      layers: this.layers.slice(),
      layerColors: this.layerColors.slice(),
      layerWidths: this.layerWidths.slice(),
      hidden: Array.from(this.hidden),
      lockedLayers: Array.from(this.lockedLayers),
      hiddenTextLayers: Array.from(this.hiddenTextLayers),
      hiddenPointNameLayers: Array.from(this.hiddenPointNameLayers),
      hiddenBalastroLayers: Array.from(this.hiddenBalastroLayers)
    });

    let affectedEntities = 0;
    if (mode === 'move_entities' && targetIdx !== null) {
      for (let i = 0; i < this.entities.length; i++) {
        if (this.entities[i].layer === idx) {
          this.entities[i].layer = targetIdx;
          affectedEntities++;
        }
      }
    } else {
      const prevLen = this.entities.length;
      this.entities = this.entities.filter(e => e.layer !== idx);
      affectedEntities = prevLen - this.entities.length;
    }

    if (existsInList) {
      this.layers.splice(idx, 1);
      if (this.layerColors.length > idx) this.layerColors.splice(idx, 1);
      if (this.layerWidths.length > idx) this.layerWidths.splice(idx, 1);

      const shiftSet = (setObj) => {
        const next = new Set();
        for (const v of setObj) {
          if (v === idx) continue;
          next.add(v > idx ? v - 1 : v);
        }
        return next;
      };

      for (let i = 0; i < this.entities.length; i++) {
        if (this.entities[i].layer > idx) {
          this.entities[i].layer -= 1;
        }
      }

      this.hidden = shiftSet(this.hidden);
      this.lockedLayers = shiftSet(this.lockedLayers);
      this.hiddenTextLayers = shiftSet(this.hiddenTextLayers);
      this.hiddenPointNameLayers = shiftSet(this.hiddenPointNameLayers);
      this.hiddenBalastroLayers = shiftSet(this.hiddenBalastroLayers);
      if (targetIdx !== null) {
        const remappedTarget = targetIdx > idx ? targetIdx - 1 : targetIdx;
        this.hidden.delete(remappedTarget);
      }
    } else {
      this.hidden.delete(idx);
      this.lockedLayers.delete(idx);
      this.hiddenTextLayers.delete(idx);
      this.hiddenPointNameLayers.delete(idx);
      this.hiddenBalastroLayers.delete(idx);
    }

    this.isolateState = null;
    this.layerChangeHistory = [];

    if (this.selected && !this.entities.includes(this.selected)) {
      this.clearSelection();
    } else if (this.selected) {
      this.emitSelectionInfo(this.selected);
    }
    if (Array.isArray(this.boxSelectedEntities) && this.boxSelectedEntities.length > 0) {
      const alive = new Set(this.entities);
      this.boxSelectedEntities = this.boxSelectedEntities.filter(e => alive.has(e));
    }

    this.rebuildSpatialIndex();
    this.requestRender();
    this.notifyEntitiesChanged();

    return {
      success: true,
      deletedName,
      mode,
      affectedEntities,
      targetName,
      remainingLayers: this.layers.length
    };
  }

  // Seçili objeyi (veya kutu ile seçilenleri) geri alınabilir şekilde çizimden sil
  deleteSelectedEntities(includeBoxSelection = false) {
    const targets = (includeBoxSelection && this.boxSelectedEntities && this.boxSelectedEntities.length > 0)
      ? this.boxSelectedEntities.slice()
      : (this.selected ? [this.selected] : []);
    if (targets.length === 0) return { success: false, deletedCount: 0 };

    const targetSet = new Set(targets);
    const removedItems = [];
    for (let i = 0; i < this.entities.length; i++) {
      if (targetSet.has(this.entities[i])) {
        removedItems.push({ index: i, entity: this.entities[i] });
      }
    }
    if (removedItems.length === 0) return { success: false, deletedCount: 0 };

    this.entities = this.entities.filter(e => !targetSet.has(e));
    this.pushUndoAction({ type: 'removeEntities', label: `Obje Silme (${removedItems.length})`, items: removedItems });
    this.clearSelection();
    this.rebuildSpatialIndex();
    this.requestRender();
    this.notifyEntitiesChanged();
    return { success: true, deletedCount: removedItems.length };
  }

  // Tüm tabaka ve genel çizgi kalınlıklarını sıfırla
  resetAllLayerWidths() {
    this.layerWidths = (this.layers || []).map(() => 0);
    this.lineWidthScale = 1.0;
    for (let i = 0; i < this.entities.length; i++) {
      if (this.entities[i].lineWidth !== undefined) delete this.entities[i].lineWidth;
    }
    this.requestRender();
    return true;
  }

  // Seçili Çizgi / Kırık Hata Paralel (Offset) At (Sol / Sağ / Çift Taraf)
  offsetSelectedLine(distanceMeters, side = "left", layerName = "PARALEL_HAT") {
    const e = this.selected;
    if (!e || (e.kind !== "Line" && e.kind !== "Polyline") || !e.points || e.points.length < 2) {
      return { success: false, error: "Lütfen önce paralel atmak istediğiniz bir Çizgi veya Kırık Hat seçin." };
    }
    const dist = parseFloat(distanceMeters);
    if (!Number.isFinite(dist) || dist <= 0) {
      return { success: false, error: "Lütfen 0'dan büyük geçerli bir paralel mesafesi (metre) girin." };
    }

    const computeOneSide = (pts, signedD) => {
      const segs = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 1e-6) continue;
        // Sol normal: (-dy/len, dx/len)
        const nx = (-dy / len) * signedD;
        const ny = (dx / len) * signedD;
        segs.push({
          ax: a.x + nx, ay: a.y + ny, az: a.z || 0,
          bx: b.x + nx, by: b.y + ny, bz: b.z || 0,
          dx, dy
        });
      }
      if (segs.length === 0) return [];
      const out = [{ x: segs[0].ax, y: segs[0].ay, z: segs[0].az }];
      for (let i = 0; i < segs.length - 1; i++) {
        const s1 = segs[i], s2 = segs[i + 1];
        const cross = s1.dx * s2.dy - s1.dy * s2.dx;
        if (Math.abs(cross) < 1e-6) {
          out.push({ x: s1.bx, y: s1.by, z: s1.bz });
        } else {
          const rx = s2.ax - s1.ax;
          const ry = s2.ay - s1.ay;
          const t = (rx * s2.dy - ry * s2.dx) / cross;
          const ix = s1.ax + t * s1.dx;
          const iy = s1.ay + t * s1.dy;
          // Keskin açıda aşırı sivri miter patlamasını önle
          const origV = pts[i + 1];
          if (Math.hypot(ix - origV.x, iy - origV.y) > Math.abs(signedD) * 4.0) {
            out.push({ x: s1.bx, y: s1.by, z: s1.bz });
            out.push({ x: s2.ax, y: s2.ay, z: s2.az });
          } else {
            out.push({ x: ix, y: iy, z: s1.bz });
          }
        }
      }
      const last = segs[segs.length - 1];
      out.push({ x: last.bx, y: last.by, z: last.bz });
      return out;
    };

    const targetLayer = (layerName && layerName.trim()) ? layerName.trim() : "PARALEL_HAT";
    let layerIdx = this.layers.indexOf(targetLayer);
    if (layerIdx === -1) layerIdx = this.addNewLayer(targetLayer, "#0284c7");
    this.hidden.delete(layerIdx);

    const sides = (side === "both") ? [dist, -dist] : (side === "right" ? [-dist] : [dist]);
    const created = [];
    for (const sd of sides) {
      const offPts = computeOneSide(e.points, sd);
      if (offPts.length >= 2) {
        const newEnt = {
          kind: offPts.length === 2 ? "Line" : "Polyline",
          layer: layerIdx,
          points: offPts,
          text: "",
          meta: { isOffset: true, distance: dist }
        };
        this.entities.push(newEnt);
        created.push(newEnt);
      }
    }

    if (created.length === 0) {
      return { success: false, error: "Paralel hat oluşturulamadı." };
    }

    this.pushUndoAction({ type: 'addEntities', label: `Paralel Hat (${dist} m)`, entities: created });
    this.rebuildSpatialIndex();
    this.selected = created[0];
    this.emitSelectionInfo(this.selected);
    this.requestRender();
    this.notifyEntitiesChanged();
    return { success: true, count: created.length, layerName: targetLayer, entities: created };
  }

  // Seçili Kırık Hattı Kapalı Alana (Polygon) veya Kapalı Alanı Kenar Çizgilerine (Line) Dönüştür
  convertSelectedGeometry() {
    const e = this.selected;
    if (!e || !e.points) {
      return { success: false, error: "Lütfen önce bir Kırık Hat veya Kapalı Alan seçin." };
    }
    const idx = this.entities.indexOf(e);
    if (idx === -1) return { success: false, error: "Seçili obje projede bulunamadı." };

    if (e.kind === "Polyline" || e.kind === "Line") {
      if (e.points.length < 3) {
        return { success: false, error: "Kapalı alana dönüştürmek için çizginin en az 3 kırık noktası olmalıdır." };
      }
      const newPoly = {
        kind: "Polygon",
        layer: e.layer,
        points: e.points.map(p => ({ x: p.x, y: p.y, z: p.z || 0 })),
        text: e.text || "",
        lineWidth: e.lineWidth
      };
      this.entities.splice(idx, 1, newPoly);
      this.pushUndoAction({ type: 'replaceEntity', label: 'Çizgiden Alan Oluştur', oldEntity: e, newEntities: [newPoly] });
      this.rebuildSpatialIndex();
      this.selected = newPoly;
      this.emitSelectionInfo(newPoly);
      this.requestRender();
      this.notifyEntitiesChanged();
      return {
        success: true,
        action: 'toPolygon',
        area: this.calcArea(newPoly.points),
        perimeter: this.calcPerimeter(newPoly.points)
      };
    }

    if (e.kind === "Polygon") {
      if (e.points.length < 3) return { success: false, error: "Poligonda yeterli köşe yok." };
      let pts = e.points.slice();
      if (pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 0.001) {
        pts = pts.slice(0, pts.length - 1);
      }
      const lines = [];
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (Math.hypot(a.x - b.x, a.y - b.y) < 1e-6) continue;
        lines.push({
          kind: "Line",
          layer: e.layer,
          points: [{ x: a.x, y: a.y, z: a.z || 0 }, { x: b.x, y: b.y, z: b.z || 0 }],
          text: "",
          lineWidth: e.lineWidth
        });
      }
      this.entities.splice(idx, 1, ...lines);
      this.pushUndoAction({ type: 'replaceEntity', label: 'Alanı Çizgilere Ayır', oldEntity: e, newEntities: lines });
      this.rebuildSpatialIndex();
      this.selected = lines[0] || null;
      this.emitSelectionInfo(this.selected);
      this.requestRender();
      this.notifyEntitiesChanged();
      return { success: true, action: 'toLines', count: lines.length };
    }

    return { success: false, error: "Bu dönüşüm yalnızca Kırık Hat veya Kapalı Alan objelerinde uygulanır." };
  }

  // Aktif ölçüm/çizim noktalarını projeye kalıcı CAD objesi olarak ekle
  commitMeasureAsEntity(kind = "Polyline", layerName = "") {
    const isPoly = (kind === "Polygon");
    const minPts = isPoly ? 3 : 2;
    if (!this.measurePts || this.measurePts.length < minPts) {
      return { success: false, error: isPoly ? "En az 3 köşe işaretleyin." : "En az 2 nokta işaretleyin." };
    }
    const targetLayer = (layerName && layerName.trim()) ? layerName.trim() : (isPoly ? "CIZIM_ALAN" : "CIZIM_HAT");
    let layerIdx = this.layers.indexOf(targetLayer);
    if (layerIdx === -1) layerIdx = this.addNewLayer(targetLayer, isPoly ? "#ea580c" : "#0284c7");
    this.hidden.delete(layerIdx);

    const pts = this.measurePts.map(p => ({ x: p.x, y: p.y, z: p.z || 0 }));
    const entKind = (!isPoly && pts.length === 2) ? "Line" : (isPoly ? "Polygon" : "Polyline");
    const area = isPoly ? this.calcArea(pts) : 0;
    const len = isPoly ? this.calcPerimeter(pts) : this.calcLength(pts, false);
    const newEnt = {
      kind: entKind,
      layer: layerIdx,
      points: pts,
      text: isPoly ? `ALAN ${area.toFixed(2)} m²` : "",
      meta: { drawnByUser: true, createdDate: new Date().toISOString() }
    };

    this.entities.push(newEnt);
    this.pushUndoAction({ type: 'addEntities', label: isPoly ? 'Alan Çizimi' : 'Çizgi Çizimi', entities: [newEnt] });
    this.measurePts = [];
    this.measureHoverPt = null;
    this.measureFinished = false;
    this.rebuildSpatialIndex();
    this.selected = newEnt;
    this.emitSelectionInfo(newEnt);
    this.requestRender();
    this.notifyEntitiesChanged();
    return { success: true, entity: newEnt, kind: entKind, layerName: targetLayer, area, length: len, count: pts.length };
  }

  // Metrik Koordinat Izgarası (Y-Sağa / X-Yukarı Grid)
  drawCoordinateGrid(ctx) {
    const pxPerMeter = this.bs() * this.zoom;
    if (!Number.isFinite(pxPerMeter) || pxPerMeter <= 1e-9) return;

    // 1-2-5 adım seçimi (~100-180 px aralık hedefle)
    const targetWorld = 120 / pxPerMeter;
    const pow10 = Math.pow(10, Math.floor(Math.log10(Math.max(1e-6, targetWorld))));
    let step = pow10;
    if (targetWorld / pow10 >= 5) step = pow10 * 5;
    else if (targetWorld / pow10 >= 2) step = pow10 * 2;

    const tl = this.worldAt(0, 0);
    const br = this.worldAt(this.width, this.height);
    const minX = Math.min(tl.x, br.x);
    const maxX = Math.max(tl.x, br.x);
    const minY = Math.min(tl.y, br.y);
    const maxY = Math.max(tl.y, br.y);

    const startX = Math.ceil(minX / step) * step;
    const startY = Math.ceil(minY / step) * step;
    const isLight = (this.theme === "light" && !this.satelliteEnabled);

    ctx.save();
    ctx.strokeStyle = isLight ? "rgba(15, 23, 42, 0.09)" : "rgba(255, 255, 255, 0.14)";
    ctx.lineWidth = 1;
    ctx.beginPath();

    const xTicks = [];
    for (let x = startX, guard = 0; x <= maxX && guard < 120; x += step, guard++) {
      const px = Math.round(this.sx(x, minY)) + 0.5;
      ctx.moveTo(px, 0);
      ctx.lineTo(px, this.height);
      xTicks.push({ px, val: x });
    }
    const yTicks = [];
    for (let y = startY, guard = 0; y <= maxY && guard < 120; y += step, guard++) {
      const py = Math.round(this.sy(minX, y)) + 0.5;
      ctx.moveTo(0, py);
      ctx.lineTo(this.width, py);
      yTicks.push({ py, val: y });
    }
    ctx.stroke();

    // Kenar koordinat etiketleri (Y: Sağa üstte, X: Yukarı solda)
    ctx.font = "600 10px ui-monospace, SFMono-Regular, Consolas, monospace";
    const fmt = (v) => (step < 1 ? v.toFixed(1) : Math.round(v).toString());
    const bg = isLight ? "rgba(255,255,255,0.86)" : "rgba(15,23,42,0.78)";
    const fg = isLight ? "#475569" : "#cbd5e1";

    ctx.textBaseline = "top";
    ctx.textAlign = "center";
    for (const t of xTicks) {
      if (t.px < 60 || t.px > this.width - 60) continue;
      const lbl = `Y:${fmt(t.val)}`;
      const tw = ctx.measureText(lbl).width + 6;
      ctx.fillStyle = bg;
      ctx.fillRect(t.px - tw / 2, 4, tw, 14);
      ctx.fillStyle = fg;
      ctx.fillText(lbl, t.px, 6);
    }

    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    for (const t of yTicks) {
      if (t.py < 28 || t.py > this.height - 45) continue;
      const lbl = `X:${fmt(t.val)}`;
      const tw = ctx.measureText(lbl).width + 6;
      ctx.fillStyle = bg;
      ctx.fillRect(4, t.py - 7, tw, 14);
      ctx.fillStyle = fg;
      ctx.fillText(lbl, 7, t.py);
    }
    ctx.restore();
  }

  selectLayerEntities(layerIdx) {
    let firstPoly = null;
    let count = 0;
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.layer === layerIdx) {
        count++;
        if (!firstPoly && e.kind === "Polygon") firstPoly = e;
      }
    }
    if (firstPoly) {
      this.selected = firstPoly;
      const p0 = (firstPoly.points && firstPoly.points[0]) ? firstPoly.points[0] : { x: 0, y: 0 };
      const perimeter = this.calcLength(firstPoly.points, true);
      if (this.onSelectionChanged) {
        this.onSelectionChanged({
          entity: firstPoly,
          kind: firstPoly.kind,
          layer: layerIdx,
          layerName: this.layerName(layerIdx),
          layerColor: this.color(layerIdx),
          text: firstPoly.text || '',
          x: p0.x,
          y: p0.y,
          area: this.calcArea(firstPoly.points),
          perimeter,
          length: perimeter,
          pointsCount: firstPoly.points.length,
          allCount: count,
          queryMode: this.queryMode
        });
      }
      this.zoomToLayer(layerIdx);
    }
    this.requestRender();
    return count;
  }

  deleteLayerEntities(layerIdx) {
    const initialLen = this.entities.length;
    this.entities = this.entities.filter(e => e.layer !== layerIdx);
    const deletedCount = initialLen - this.entities.length;
    if (this.selected && this.selected.layer === layerIdx) {
      this.clearSelection();
    }
    this.rebuildSpatialIndex();
    this.requestRender();
    return deletedCount;
  }

  layerName(idx) {
    if (this.layers && this.layers[idx] && this.layers[idx].trim().length > 0) {
      return this.layers[idx];
    }
    return `Tabaka ${idx}`;
  }

  layerCounts() {
    const map = new Map();
    for (let i = 0; i < this.entities.length; i++) {
      const l = this.entities[i].layer;
      map.set(l, (map.get(l) || 0) + 1);
    }
    return map;
  }

  setQueryMode(mode) {
    this.queryMode = mode;
    this.drawCommitTarget = null;
    this.measurePts = [];
    this.measureHoverPt = null;
    this.measureFinished = false;
    this.clearSelection();
    this.updateCursor();
    if (this.onMeasureInfo) this.onMeasureInfo(this.queryModeName());
  }

  startDrawMode(kind = "Polyline", layerName = "") {
    const isPoly = (kind === "Polygon");
    this.setQueryMode(isPoly ? this.QueryMode.FREE_AREA : this.QueryMode.POLYLINE);
    this.drawCommitTarget = {
      kind: isPoly ? "Polygon" : "Polyline",
      layerName: (layerName && layerName.trim()) ? layerName.trim() : (isPoly ? "CIZIM_ALAN" : "CIZIM_HAT")
    };
    if (this.onMeasureInfo) {
      this.onMeasureInfo(isPoly
        ? `⬟ ÇİZİM MODU: Kapalı Alan (${this.drawCommitTarget.layerName}) • Köşeleri tıklayın, bitirmek için Çift Tık / Sağ Tık`
        : `✏️ ÇİZİM MODU: Çizgi / Kırık Hat (${this.drawCommitTarget.layerName}) • Noktaları tıklayın, bitirmek için Çift Tık / Sağ Tık`);
    }
  }

  updateCursor() {
    if (this.isMiddleDragging || (this.isDragging && this.hasMoved)) {
      this.canvas.style.cursor = "grabbing";
      return;
    }
    if (this.isSpacePressed) {
      this.canvas.style.cursor = "grab";
      return;
    }
    if (this.zoomWindow || this.boxSelect || this.printWindow) {
      this.canvas.style.cursor = "crosshair";
      return;
    }
    if (this.queryMode === this.QueryMode.SELECT) {
      this.canvas.style.cursor = "pointer"; // Seç butonunda net el işareti!
      return;
    }
    if (this.queryMode === this.QueryMode.AREA) {
      this.canvas.style.cursor = "pointer";
      return;
    }
    this.canvas.style.cursor = "crosshair";
  }

  queryModeName() {
    switch (this.queryMode) {
      case this.QueryMode.SELECT: return "Seçim";
      case this.QueryMode.AREA: return "Kapalı Alan";
      case this.QueryMode.FREE_AREA: return "Serbest Çokgen Alanı";
      case this.QueryMode.LENGTH: return "Uzunluk";
      case this.QueryMode.DISTANCE: return "2 Nokta Mesafe";
      case this.QueryMode.POLYLINE: return "Kırık Hat";
      case this.QueryMode.ANGLE: return "3 Nokta Açı Ölçümü";
      case this.QueryMode.PERPENDICULAR: return "Hatta Dik Ayak - Dik Boy";
      case this.QueryMode.COORDINATE: return "Koordinat";
      case this.QueryMode.POINT_CAPTURE: return "Nokta Yakala";
      case this.QueryMode.LENGTH_LABEL: return "Uzunluk Yazdır";
      case this.QueryMode.TKGM_PICK: return "📍 Tıkla Parsel Göster (TKGM) • Haritada istediğiniz yere tıklayın (Çıkmak için Esc)";
      default: return this.queryMode;
    }
  }

  clearSelection() {
    this.selected = null;
    this.boxSelectedEntities = [];
    if (this.onSelectionChanged) this.onSelectionChanged(null);
    this.requestRender();
  }

  clearMeasure() {
    this.measurePts = [];
    this.measureHoverPt = null;
    this.measureFinished = false;
    this.requestRender();
    if (this.onMeasureInfo) this.onMeasureInfo("Ölçüm temizlendi");
  }

  finishMeasure() {
    if (this.queryMode === this.QueryMode.POLYLINE && this.measurePts.length >= 2) {
      if (this.drawCommitTarget && this.drawCommitTarget.kind === 'Polyline') {
        const res = this.commitMeasureAsEntity('Polyline', this.drawCommitTarget.layerName || 'CIZIM_HAT');
        if (res.success && this.onMeasureInfo) {
          this.onMeasureInfo(`✔ ÇİZİME EKLENDİ (${res.layerName}) • ${res.count} Nokta • Uzunluk: ${res.length.toFixed(2)} m (Yeni hat çizebilir veya Esc ile çıkabilirsiniz)`);
        }
        return res.success;
      }
      this.measureFinished = true;
      this.measureHoverPt = null;
      const total = this.calcLength(this.measurePts, false);
      this.requestRender();
      if (this.onMeasureInfo) {
        this.onMeasureInfo(`✔ KIRIK HAT TAMAMLANDI • ${this.measurePts.length} Nokta • TOPLAM MESAFE: ${total.toFixed(3)} m (Çift tık / Sağ tıkla bitti)`);
      }
      return true;
    } else if (this.queryMode === this.QueryMode.FREE_AREA && this.measurePts.length >= 3) {
      if (this.drawCommitTarget && this.drawCommitTarget.kind === 'Polygon') {
        const res = this.commitMeasureAsEntity('Polygon', this.drawCommitTarget.layerName || 'CIZIM_ALAN');
        if (res.success && this.onMeasureInfo) {
          this.onMeasureInfo(`✔ ALAN ÇİZİME EKLENDİ (${res.layerName}) • Alan: ${res.area.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m² • Çevre: ${res.length.toFixed(2)} m`);
        }
        return res.success;
      }
      this.measureFinished = true;
      this.measureHoverPt = null;
      const area = this.calcArea(this.measurePts);
      const per = this.calcLength(this.measurePts, true);
      this.requestRender();
      if (this.onMeasureInfo) {
        this.onMeasureInfo(`✔ ÇOKGEN ALANI TAMAMLANDI • ${this.measurePts.length} Köşe • ALAN: ${area.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m² • ÇEVRE: ${per.toFixed(2)} m`);
      }
      return true;
    }
    return false;
  }

  undoMeasure() {
    if (this.measureFinished) {
      // Eğer ölçüm tamamlanmışsa, tamamlanma kilidini açıp son noktadan devam et
      this.measureFinished = false;
      this.requestRender();
      this.updateMeasureInfo();
      return;
    }
    if (this.measurePts.length > 0) {
      this.measurePts.pop();
      this.requestRender();
      this.updateMeasureInfo();
    }
  }

  // Ölçüm Tutamaçlarını (Vertex Grips ve Midpoint Grips) Algılama
  findMeasureGrip(px, py) {
    if (!this.measurePts || this.measurePts.length === 0) return null;
    const isFreeArea = (this.queryMode === this.QueryMode.FREE_AREA);
    const isPolyline = (this.queryMode === this.QueryMode.POLYLINE);
    if (!isFreeArea && !isPolyline) return null;

    const threshold = 14; // Kolay yakalama için 14px tolerans

    // 1. Önce Köşe (Vertex) Tutamaçlarını Kontrol Et
    for (let i = 0; i < this.measurePts.length; i++) {
      const p = this.measurePts[i];
      const sx = this.sx(p.x, p.y);
      const sy = this.sy(p.x, p.y);
      const d = Math.hypot(px - sx, py - sy);
      if (d <= threshold) {
        return { type: 'vertex', index: i, pt: p, screenX: sx, screenY: sy, dist: d };
      }
    }

    // 2. Ardından Kenar Orta Noktası (Midpoint) Tutamaçlarını Kontrol Et
    // Serbest çokgende tüm kapalı kenarlar; kırık hatta ardışık kenarlar
    const pts = this.measurePts;
    const edgeCount = isFreeArea ? (pts.length >= 3 ? pts.length : pts.length - 1) : pts.length - 1;

    for (let i = 0; i < edgeCount; i++) {
      const p1 = pts[i];
      const p2 = pts[(i + 1) % pts.length];
      const midWorld = { x: (p1.x + p2.x) / 2.0, y: (p1.y + p2.y) / 2.0 };
      const sx = this.sx(midWorld.x, midWorld.y);
      const sy = this.sy(midWorld.x, midWorld.y);
      const d = Math.hypot(px - sx, py - sy);
      if (d <= threshold) {
        return { type: 'midpoint', insertIndex: (i + 1), pt: midWorld, screenX: sx, screenY: sy, dist: d };
      }
    }

    return null;
  }

  // Ölçümdeki Bir Noktayı İptal Et / Sil
  deleteMeasurePoint(index) {
    if (!this.measurePts || index < 0 || index >= this.measurePts.length) return false;
    this.measurePts.splice(index, 1);
    this.draggedMeasureGrip = null;
    this.hoverMeasureGrip = null;

    if (this.queryMode === this.QueryMode.FREE_AREA) {
      if (this.measurePts.length < 3) {
        this.measureFinished = false;
        if (this.onMeasureInfo) {
          this.onMeasureInfo(`Köşe silindi. Çokgen için en az 3 köşe gereklidir (${this.measurePts.length} köşe kaldı).`);
        }
      } else {
        const area = this.calcArea(this.measurePts);
        const per = this.calcLength(this.measurePts, true);
        if (this.onMeasureInfo) {
          this.onMeasureInfo(`✔ Köşe silindi (${this.measurePts.length} Köşe) • ALAN: ${area.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m² • ÇEVRE: ${per.toFixed(2)} m`);
        }
      }
    } else if (this.queryMode === this.QueryMode.POLYLINE) {
      if (this.measurePts.length < 2) {
        this.measureFinished = false;
        if (this.onMeasureInfo) {
          this.onMeasureInfo(`Nokta silindi (${this.measurePts.length} nokta kaldı).`);
        }
      } else {
        const total = this.calcLength(this.measurePts, false);
        if (this.onMeasureInfo) {
          this.onMeasureInfo(`✔ Nokta silindi (${this.measurePts.length} Nokta) • TOPLAM: ${total.toFixed(3)} m`);
        }
      }
    }

    this.requestRender();
    return true;
  }

  clearLengthLabels() {
    this.lengthLabels = [];
    this.requestRender();
    if (this.onMeasureInfo) this.onMeasureInfo("Uzunluk yazıları temizlendi");
  }

  notifySavedPointsChanged() {
    if (typeof this.onSavedPointsChanged === "function") {
      try {
        this.onSavedPointsChanged(this.savedPoints);
      } catch (e) {}
    }
  }

  saveCurrentPoint() {
    let p = null;
    if (this.measurePts.length > 0) {
      p = this.measurePts[this.measurePts.length - 1];
    } else if (this.lastWorldX !== null && this.lastWorldY !== null) {
      p = { x: this.lastWorldX, y: this.lastWorldY };
    }
    if (p) {
      const nextNo = this.getNextGeneratedPointNumber("N");
      const name = `N${nextNo}`;
      this.savedPoints.push({ x: p.x, y: p.y, z: p.z || 0, name, note: "" });
      this.requestRender();
      this.notifySavedPointsChanged();
      if (this.onMeasureInfo) {
        this.onMeasureInfo(`${name} • Y (Sağa): ${p.x.toFixed(3)} • X (Yukarı): ${p.y.toFixed(3)}`);
      }
    }
    return p;
  }

  addSavedPoint(easting, northing, z = 0, name = "", note = "") {
    if (!Number.isFinite(easting) || !Number.isFinite(northing)) return -1;
    const ptName = (name && String(name).trim()) ? String(name).trim() : `N${this.getNextGeneratedPointNumber("N")}`;
    const ptZ = Number.isFinite(parseFloat(z)) ? parseFloat(z) : 0;
    this.savedPoints.push({
      x: easting,
      y: northing,
      z: ptZ,
      name: ptName,
      note: note ? String(note).trim() : ""
    });
    if (this.entities.length === 0) {
      this.computeBounds();
    }
    this.requestRender();
    this.notifySavedPointsChanged();
    return this.savedPoints.length;
  }

  updateSavedPoint(index, patch = {}) {
    const p = this.savedPoints[index];
    if (!p) return false;
    if (patch.name !== undefined) {
      p.name = String(patch.name).trim() || p.name || `N${index + 1}`;
    }
    if (patch.x !== undefined && Number.isFinite(parseFloat(patch.x))) {
      p.x = parseFloat(patch.x);
    }
    if (patch.y !== undefined && Number.isFinite(parseFloat(patch.y))) {
      p.y = parseFloat(patch.y);
    }
    if (patch.z !== undefined && Number.isFinite(parseFloat(patch.z))) {
      p.z = parseFloat(patch.z);
    }
    if (patch.note !== undefined) {
      p.note = String(patch.note).trim();
    }
    if (this.entities.length === 0) {
      this.computeBounds();
    }
    this.requestRender();
    this.notifySavedPointsChanged();
    return true;
  }

  removeSavedPoint(index) {
    if (index >= 0 && index < this.savedPoints.length) {
      this.savedPoints.splice(index, 1);
      this.requestRender();
      this.notifySavedPointsChanged();
    }
  }

  clearSavedPoints() {
    this.savedPoints = [];
    this.requestRender();
    this.notifySavedPointsChanged();
  }

  renumberSavedPoints(prefix = "N", startNo = 1) {
    const pref = (prefix && String(prefix).trim()) ? String(prefix).trim() : "N";
    let num = Math.max(1, parseInt(startNo, 10) || 1);
    for (let i = 0; i < this.savedPoints.length; i++) {
      this.savedPoints[i].name = `${pref}${num++}`;
    }
    this.requestRender();
    this.notifySavedPointsChanged();
    return this.savedPoints.length;
  }

  zoomToSavedPoint(index) {
    const p = this.savedPoints[index];
    if (!p) return false;
    if (this.entities.length === 0) {
      this.computeBounds();
    }
    const lbl = p.name || `N${index + 1}`;
    return this.zoomToCoordinate(p.x, p.y, null, lbl);
  }

  // Çizimdeki (NCZ) tüm Point objelerini listele (opsiyonel tabaka filtresi)
  getDrawingPoints(layerFilter = "ALL") {
    const out = [];
    const wantLayer = (layerFilter !== "ALL" && layerFilter !== null && layerFilter !== undefined && layerFilter !== "")
      ? parseInt(layerFilter, 10)
      : null;
    for (let i = 0; i < this.entities.length; i++) {
      const e = this.entities[i];
      if (e.kind !== "Point" || !e.points || !e.points[0]) continue;
      if (wantLayer !== null && e.layer !== wantLayer) continue;
      const p = e.points[0];
      out.push({
        entityIndex: i,
        name: (e.text && e.text.trim()) ? e.text.trim() : `P${out.length + 1}`,
        x: p.x,
        y: p.y,
        z: Number.isFinite(p.z) ? p.z : 0,
        layer: e.layer,
        layerName: this.layerName(e.layer),
        color: this.color(e.layer)
      });
    }
    return out;
  }

  // Çizimdeki Point objelerini kayıtlı nokta listesine aktar (tekrarları atla)
  importDrawingPointsToSaved(layerFilter = "ALL", maxCount = 5000) {
    const pts = this.getDrawingPoints(layerFilter);
    let added = 0;
    for (let i = 0; i < pts.length && added < maxCount; i++) {
      const p = pts[i];
      const dup = this.savedPoints.some(sp => Math.hypot(sp.x - p.x, sp.y - p.y) < 0.001);
      if (!dup) {
        this.savedPoints.push({
          x: p.x,
          y: p.y,
          z: p.z || 0,
          name: p.name,
          note: p.layerName
        });
        added++;
      }
    }
    if (added > 0) {
      this.requestRender();
      this.notifySavedPointsChanged();
    }
    return { added, totalFound: pts.length };
  }

  // NCN / TXT / CSV metninden toplu nokta ayrıştırıcı (Türkçe Y-Sağa, X-Yukarı standardı)
  parseCoordinateText(rawText, defaultPrefix = "N") {
    if (!rawText || !String(rawText).trim()) return [];
    const lines = String(rawText).replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
    const results = [];
    let autoNo = this.getNextGeneratedPointNumber(defaultPrefix || "N");

    const toNum = (tok) => {
      if (tok === undefined || tok === null) return NaN;
      let s = String(tok).trim().replace(/^["']|["']$/g, "");
      if (!s) return NaN;
      // Sadece tek virgül varsa ve nokta yoksa ondalık virgülü noktaya çevir (örn: 500123,45)
      if (s.includes(",") && !s.includes(".")) {
        s = s.replace(",", ".");
      }
      if (!/^[+-]?\d+(\.\d+)?$/.test(s)) return NaN;
      return parseFloat(s);
    };

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || line.startsWith("#") || line.startsWith("//")) continue;

      // Ayırıcı algıla: noktalı virgül, tab, virgül (3+ sütun) veya boşluk
      let parts = [];
      if (line.includes(";")) {
        parts = line.split(";").map(s => s.trim()).filter(Boolean);
      } else if (line.includes("\t")) {
        parts = line.split("\t").map(s => s.trim()).filter(Boolean);
      } else if ((line.match(/,/g) || []).length >= 2) {
        parts = line.split(",").map(s => s.trim()).filter(Boolean);
      } else {
        parts = line.split(/\s+/).filter(Boolean);
      }
      if (parts.length < 2) continue;

      const n0 = toNum(parts[0]);
      const n1 = toNum(parts[1]);
      const n2 = parts.length >= 3 ? toNum(parts[2]) : NaN;
      const n3 = parts.length >= 4 ? toNum(parts[3]) : NaN;

      // Başlık satırını atla (hiç sayısal koordinat çifti yok)
      let name = "", yVal = NaN, xVal = NaN, zVal = 0, note = "";

      if (!Number.isFinite(n0) && Number.isFinite(n1) && Number.isFinite(n2)) {
        // Biçim: NoktaAdı  Y  X  [Z]  [Açıklama]
        name = parts[0].replace(/^["']|["']$/g, "");
        yVal = n1;
        xVal = n2;
        if (Number.isFinite(n3)) {
          zVal = n3;
          if (parts.length > 4) note = parts.slice(4).join(" ");
        } else if (parts.length > 3) {
          note = parts.slice(3).join(" ");
        }
      } else if (Number.isFinite(n0) && Number.isFinite(n1) && Number.isFinite(n2) && parts.length >= 3) {
        // İlk sütun sayısal nokta numarası olabilir (örn: 101 500123.45 4201234.56 1020.5)
        // Eğer n0 küçük tamsayı (< 100000) ve n1, n2 harita koordinatı gibiyse n0 nokta adıdır
        if (Math.abs(n0) < 100000 && (Math.abs(n1) > 1000 || Math.abs(n2) > 1000)) {
          name = parts[0];
          yVal = n1;
          xVal = n2;
          if (Number.isFinite(n3)) {
            zVal = n3;
            if (parts.length > 4) note = parts.slice(4).join(" ");
          }
        } else {
          // Biçim: Y  X  Z
          name = `${defaultPrefix || "N"}${autoNo++}`;
          yVal = n0;
          xVal = n1;
          zVal = n2;
          if (parts.length > 3) note = parts.slice(3).join(" ");
        }
      } else if (Number.isFinite(n0) && Number.isFinite(n1)) {
        // Biçim: Y  X
        name = `${defaultPrefix || "N"}${autoNo++}`;
        yVal = n0;
        xVal = n1;
        if (parts.length > 2) note = parts.slice(2).join(" ");
      } else {
        continue;
      }

      if (Number.isFinite(yVal) && Number.isFinite(xVal)) {
        results.push({ name, x: yVal, y: xVal, z: Number.isFinite(zVal) ? zVal : 0, note });
      }
    }
    return results;
  }

  // Ayrıştırılmış noktaları listeye (ve isteğe bağlı çizim tabakasına) aktar
  importPointsToSaved(pointsList, options = {}) {
    if (!Array.isArray(pointsList) || pointsList.length === 0) {
      return { success: false, addedSaved: 0, addedDrawing: 0 };
    }
    const addToDrawing = options.addToDrawing !== false;
    const layerName = (options.layerName && String(options.layerName).trim()) ? String(options.layerName).trim() : "ITHAL_NOKTALAR";
    let layerIdx = -1;
    if (addToDrawing) {
      layerIdx = this.layers.indexOf(layerName);
      if (layerIdx === -1) layerIdx = this.addNewLayer(layerName, "#0ea5e9");
      this.hidden.delete(layerIdx);
      this.hiddenBalastroLayers.delete(layerIdx);
      this.hiddenPointNameLayers.delete(layerIdx);
      this.showBalastro = true;
      this.showPointNames = true;
    }

    let addedSaved = 0;
    let addedDrawing = 0;
    for (const p of pointsList) {
      if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
      const name = (p.name && String(p.name).trim()) ? String(p.name).trim() : `N${this.getNextGeneratedPointNumber("N")}`;
      const z = Number.isFinite(p.z) ? p.z : 0;
      const dupSaved = this.savedPoints.some(sp => Math.hypot(sp.x - p.x, sp.y - p.y) < 0.001);
      if (!dupSaved) {
        this.savedPoints.push({ x: p.x, y: p.y, z, name, note: p.note || "" });
        addedSaved++;
      }
      if (addToDrawing && layerIdx >= 0) {
        const dupDraw = this.entities.some(ent =>
          ent.kind === "Point" && ent.layer === layerIdx && ent.points && ent.points[0] &&
          Math.hypot(ent.points[0].x - p.x, ent.points[0].y - p.y) < 0.001
        );
        if (!dupDraw) {
          this.entities.push({
            kind: "Point",
            layer: layerIdx,
            points: [{ x: p.x, y: p.y, z }],
            text: name,
            meta: { imported: true }
          });
          addedDrawing++;
        }
      }
    }

    if (addedDrawing > 0) {
      this.rebuildSpatialIndex();
    } else if (this.entities.length === 0 && this.savedPoints.length > 0) {
      this.computeBounds();
    }
    this.requestRender();
    this.notifySavedPointsChanged();
    return { success: true, addedSaved, addedDrawing, layerName, layerIdx };
  }

  // Kayıtlı noktalardan çizime Point tabakası aktar
  pushSavedPointsToDrawingLayer(layerName = "NOKTA_LISTESI") {
    if (!this.savedPoints || this.savedPoints.length === 0) {
      return { success: false, added: 0, error: "Listede kayıtlı nokta yok." };
    }
    let layerIdx = this.layers.indexOf(layerName);
    if (layerIdx === -1) layerIdx = this.addNewLayer(layerName, "#0284c7");
    this.hidden.delete(layerIdx);
    this.hiddenBalastroLayers.delete(layerIdx);
    this.hiddenPointNameLayers.delete(layerIdx);
    this.showBalastro = true;
    this.showPointNames = true;

    let added = 0;
    this.savedPoints.forEach((p, idx) => {
      const name = p.name || `N${idx + 1}`;
      const dup = this.entities.some(ent =>
        ent.kind === "Point" && ent.layer === layerIdx && ent.points && ent.points[0] &&
        Math.hypot(ent.points[0].x - p.x, ent.points[0].y - p.y) < 0.001
      );
      if (!dup) {
        this.entities.push({
          kind: "Point",
          layer: layerIdx,
          points: [{ x: p.x, y: p.y, z: p.z || 0 }],
          text: name,
          meta: { fromPointList: true }
        });
        added++;
      }
    });
    if (added > 0) this.rebuildSpatialIndex();
    this.requestRender();
    return { success: true, added, layerIdx, layerName };
  }

  // Kayıtlı noktalardan sırasıyla Kırık Hat (Polyline) veya Kapalı Alan (Polygon) oluştur
  createEntityFromSavedPoints(kind = "Polyline", layerName = "") {
    const isPoly = (kind === "Polygon");
    const minPts = isPoly ? 3 : 2;
    if (!this.savedPoints || this.savedPoints.length < minPts) {
      return {
        success: false,
        error: isPoly
          ? "Kapalı alan (poligon) oluşturmak için listede en az 3 nokta olmalıdır."
          : "Çizgi / kırık hat oluşturmak için listede en az 2 nokta olmalıdır."
      };
    }

    const targetLayer = (layerName && layerName.trim())
      ? layerName.trim()
      : (isPoly ? "NOKTADAN_ALAN" : "NOKTADAN_CIZGI");
    let layerIdx = this.layers.indexOf(targetLayer);
    if (layerIdx === -1) {
      layerIdx = this.addNewLayer(targetLayer, isPoly ? "#ea580c" : "#2563eb");
    }
    this.hidden.delete(layerIdx);

    const pts = this.savedPoints.map(p => ({ x: p.x, y: p.y, z: p.z || 0 }));
    const entKind = (!isPoly && pts.length === 2) ? "Line" : (isPoly ? "Polygon" : "Polyline");
    const area = isPoly ? this.calcArea(pts) : 0;
    const len = isPoly ? this.calcPerimeter(pts) : this.calcLength(pts, false);

    const newEnt = {
      kind: entKind,
      layer: layerIdx,
      points: pts,
      text: isPoly ? `ALAN ${area.toFixed(2)} m²` : "",
      meta: { fromPointList: true, createdDate: new Date().toISOString() }
    };

    this.entities.push(newEnt);
    this.rebuildSpatialIndex();
    this.selected = newEnt;
    this.boxSelectedEntities = [];
    this.emitSelectionInfo(newEnt);
    this.zoomToSelected();
    this.requestRender();

    return { success: true, entity: newEnt, kind: entKind, layerName: targetLayer, area, length: len, count: pts.length };
  }

  // Netcad .NCN formatında dışa aktar (NoktaAdı Y X Z)
  exportSavedPointsToNcn() {
    const lines = [];
    this.savedPoints.forEach((p, idx) => {
      const name = String(p.name || `N${idx + 1}`).replace(/\s+/g, "_");
      const yStr = p.x.toFixed(3);
      const xStr = p.y.toFixed(3);
      const zStr = (Number.isFinite(p.z) ? p.z : 0).toFixed(3);
      lines.push(`${name.padEnd(10)} ${yStr.padStart(12)} ${xStr.padStart(12)} ${zStr.padStart(9)}`);
    });
    return lines.join("\r\n") + "\r\n";
  }

  // Excel uyumlu Türkçe CSV formatında dışa aktar (UTF-8 BOM + ;)
  exportSavedPointsToCsv() {
    const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const lines = ["SIRA;NOKTA_ADI;Y (SAGA);X (YUKARI);Z (KOT);ACIKLAMA"];
    this.savedPoints.forEach((p, idx) => {
      const name = p.name || `N${idx + 1}`;
      const z = Number.isFinite(p.z) ? p.z : 0;
      lines.push(`${idx + 1};${esc(name)};${p.x.toFixed(3)};${p.y.toFixed(3)};${z.toFixed(3)};${esc(p.note || "")}`);
    });
    return "\uFEFF" + lines.join("\r\n") + "\r\n";
  }

  selectedParcelSummary() {
    const e = this.selected;
    if (!e || e.kind !== "Polygon" || !e.points || e.points.length < 3) return null;
    const a = this.calcArea(e.points);
    const per = this.calcPerimeter(e.points);
    return `Alan ${a.toFixed(2)} m² • Çevre ${per.toFixed(2)} m • ${e.points.length} köşe`;
  }

  drawParcelEdgeLengths(poly = null) {
    const e = poly || this.selected;
    if (!e || e.kind !== "Polygon" || !e.points || e.points.length < 2) return 0;
    this.lengthLabels = [];
    for (let i = 0; i < e.points.length; i++) {
      const a = e.points[i];
      const b = e.points[(i + 1) % e.points.length];
      const mid = { x: (a.x + b.x) / 2.0, y: (a.y + b.y) / 2.0 };
      this.lengthLabels.push({
        a, b, mid,
        value: Math.hypot(a.x - b.x, a.y - b.y)
      });
    }
    this.requestRender();
    return this.lengthLabels.length;
  }

  labelSelectedParcelEdges() {
    return this.drawParcelEdgeLengths(this.selected);
  }

  saveSelectedParcelCorners() {
    const e = this.selected;
    if (!e || e.kind !== "Polygon" || !e.points) return 0;
    let pts = e.points;
    if (pts.length > 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 0.001) {
      pts = pts.slice(0, pts.length - 1);
    }
    let added = 0;
    for (const p of pts) {
      if (!this.savedPoints.some(sp => Math.hypot(sp.x - p.x, sp.y - p.y) < 0.001)) {
        this.savedPoints.push({ x: p.x, y: p.y, z: p.z || 0, name: `N${this.getNextGeneratedPointNumber("N")}`, note: "Parsel Köşesi" });
        added++;
      }
    }
    this.requestRender();
    if (added > 0) this.notifySavedPointsChanged();
    return added;
  }

  selectedParcelCornerTable() {
    const e = this.selected;
    if (!e || e.kind !== "Polygon" || !e.points || e.points.length < 3) return null;
    let pts = e.points;
    if (Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) < 0.001) {
      pts = pts.slice(0, pts.length - 1);
    }
    let s = "No       Y (Sağa)      X (Yukarı)   Kenar      Semt(g)\n";
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      let gon = Math.atan2(dx, dy) * 200.0 / Math.PI;
      if (gon < 0) gon += 400.0;
      const len = Math.hypot(dx, dy);
      s += `N${String(i + 1).padEnd(3)} ${a.x.toFixed(3).padStart(12)} ${a.y.toFixed(3).padStart(12)} ${len.toFixed(3).padStart(9)} ${gon.toFixed(4).padStart(9)}\n`;
    }
    return s.trimEnd();
  }

  calcArea(pts) {
    if (!pts || pts.length < 3) return 0;
    let s = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      s += a.x * b.y - b.x * a.y;
    }
    return Math.abs(s) / 2.0;
  }

  calcLength(pts, closed = false) {
    if (!pts || pts.length < 2) return 0;
    let s = 0;
    for (let i = 0; i < pts.length - 1; i++) {
      s += Math.hypot(pts[i].x - pts[i + 1].x, pts[i].y - pts[i + 1].y);
    }
    if (closed && pts.length > 2) {
      s += Math.hypot(pts[pts.length - 1].x - pts[0].x, pts[pts.length - 1].y - pts[0].y);
    }
    return s;
  }

  calcPerimeter(pts) {
    return this.calcLength(pts, true);
  }

  // İmar Çekme Mesafesi / İç Ofset (Yapı Yaklaşma Sınırı) Hesaplama Motoru
  // Dış bükey kurplar, iç bükey kurplar, pahlı köşeler ve L-tipi parsellerde kendini kesmeyen (self-intersection-free) temiz poligon üretir
  computePolygonSetback(points, distances) {
    if (!points || points.length < 3) return null;

    // Yardımcılar
    const calcSignedArea = (pts) => {
      let s = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        s += (a.x * b.y - b.x * a.y);
      }
      return s / 2.0;
    };

    const pointInPolyWorld = (px, py, poly) => {
      let inside = false;
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y;
        const xj = poly[j].x, yj = poly[j].y;
        const intersect = ((yi > py) !== (yj > py)) &&
          (px < (xj - xi) * (py - yi) / ((yj - yi) || 1e-12) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    };

    // İçbükey poligonun garanti iç noktası (centroid dışarı düşerse kenar ortasının iç tarafını dener)
    const getInteriorSamplePoint = (poly, ccw) => {
      let cx = 0, cy = 0;
      for (const p of poly) { cx += p.x; cy += p.y; }
      cx /= poly.length;
      cy /= poly.length;
      if (pointInPolyWorld(cx, cy, poly)) return { x: cx, y: cy };
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        const dx = b.x - a.x, dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 1e-4) continue;
        const nx = ccw ? -dy / len : dy / len;
        const ny = ccw ? dx / len : -dx / len;
        const test = { x: (a.x + b.x) / 2 + nx * 0.05, y: (a.y + b.y) / 2 + ny * 0.05 };
        if (pointInPolyWorld(test.x, test.y, poly)) return test;
      }
      return { x: cx, y: cy };
    };

    const cleanVertices = (pts) => {
      if (!pts || pts.length < 3) return [];
      // 1. Çok yakın ardışık köşeleri birleştir
      const dedup = [];
      for (let i = 0; i < pts.length; i++) {
        const cur = pts[i];
        if (!Number.isFinite(cur.x) || !Number.isFinite(cur.y)) continue;
        if (dedup.length === 0 || Math.hypot(cur.x - dedup[dedup.length - 1].x, cur.y - dedup[dedup.length - 1].y) > 1e-3) {
          dedup.push({ x: cur.x, y: cur.y });
        }
      }
      if (dedup.length > 1 && Math.hypot(dedup[0].x - dedup[dedup.length - 1].x, dedup[0].y - dedup[dedup.length - 1].y) <= 1e-3) {
        dedup.pop();
      }
      if (dedup.length < 3) return dedup;

      // 2. Doğrusal (gereksiz) ara köşeleri sadeleştir
      const out = [];
      const m = dedup.length;
      for (let i = 0; i < m; i++) {
        const prev = dedup[(i - 1 + m) % m];
        const cur = dedup[i];
        const next = dedup[(i + 1) % m];
        const v1x = cur.x - prev.x, v1y = cur.y - prev.y;
        const v2x = next.x - cur.x, v2y = next.y - cur.y;
        const l1 = Math.hypot(v1x, v1y);
        const l2 = Math.hypot(v2x, v2y);
        if (l1 < 1e-4 || l2 < 1e-4) continue;
        const cross = Math.abs((v1x * v2y - v1y * v2x) / (l1 * l2));
        const dot = (v1x * v2x + v1y * v2y) / (l1 * l2);
        if (cross < 1e-4 && dot > 0) continue; // Aynı doğrultuda ara nokta
        out.push(cur);
      }
      return out;
    };

    // İki doğru parçasının (uç noktalar hariç) gerçek kesişimini bul
    const segIntersectProper = (a, b, c, d) => {
      const rX = b.x - a.x, rY = b.y - a.y;
      const sX = d.x - c.x, sY = d.y - c.y;
      const denom = rX * sY - rY * sX;
      if (Math.abs(denom) < 1e-10) return null;
      const qpx = c.x - a.x, qpy = c.y - a.y;
      const t = (qpx * sY - qpy * sX) / denom;
      const u = (qpx * rY - qpy * rX) / denom;
      const eps = 1e-6;
      if (t > eps && t < 1 - eps && u > eps && u < 1 - eps) {
        return { x: a.x + t * rX, y: a.y + t * rY };
      }
      return null;
    };

    // Kendini kesen poligonu kesişim noktalarından bölerek basit alt-döngülere ayır (papyon/düğüm temizliği)
    const decomposeSimpleLoops = (poly, depth = 0) => {
      const cleaned = cleanVertices(poly);
      if (cleaned.length < 3 || depth > 24) return cleaned.length >= 3 ? [cleaned] : [];
      const m = cleaned.length;
      for (let i = 0; i < m; i++) {
        const a = cleaned[i];
        const b = cleaned[(i + 1) % m];
        for (let j = i + 2; j < m; j++) {
          if (i === 0 && j === m - 1) continue; // Komşu kenarlar
          const c = cleaned[j];
          const d = cleaned[(j + 1) % m];
          const hit = segIntersectProper(a, b, c, d);
          if (hit) {
            // İki ayrı basit alt-döngü oluştur: [hit, i+1..j] ve [hit, j+1..i]
            const loop1 = [hit];
            for (let k = i + 1; k <= j; k++) loop1.push(cleaned[k]);
            const loop2 = [hit];
            for (let k = j + 1; k < m; k++) loop2.push(cleaned[k]);
            for (let k = 0; k <= i; k++) loop2.push(cleaned[k]);
            return [
              ...decomposeSimpleLoops(loop1, depth + 1),
              ...decomposeSimpleLoops(loop2, depth + 1)
            ];
          }
        }
      }
      return [cleaned];
    };

    // Sutherland-Hodgman yarı-düzlem kırpma (Dışbükey poligon ve dışbükey yol kurpları için %100 kesin)
    const clipPolyByHalfPlane = (poly, A, B, C) => {
      if (!poly || poly.length < 3) return [];
      const out = [];
      const evalFn = (p) => A * p.x + B * p.y + C;
      const eps = -1e-7;
      for (let i = 0; i < poly.length; i++) {
        const curr = poly[i];
        const next = poly[(i + 1) % poly.length];
        const dCurr = evalFn(curr);
        const dNext = evalFn(next);
        const inCurr = dCurr >= eps;
        const inNext = dNext >= eps;
        if (inCurr && inNext) {
          out.push(next);
        } else if (inCurr && !inNext) {
          const t = dCurr / (dCurr - dNext);
          out.push({ x: curr.x + t * (next.x - curr.x), y: curr.y + t * (next.y - curr.y) });
        } else if (!inCurr && inNext) {
          const t = dCurr / (dCurr - dNext);
          out.push({ x: curr.x + t * (next.x - curr.x), y: curr.y + t * (next.y - curr.y) });
          out.push(next);
        }
      }
      return out;
    };

    // 1. Alan yönünü (Orientation) ve dışbükeyliği belirle
    const signedAreaRaw = calcSignedArea(points);
    const origArea = Math.abs(signedAreaRaw);
    if (origArea < 1e-4) return null;
    const isCCW = (signedAreaRaw > 0);

    // 2. Her kenar için içe ötelenmiş doğru denklemini (A*x + B*y + C = 0, iç taraf >= 0) kur
    const lines = [];
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const p1 = points[i];
      const p2 = points[(i + 1) % n];
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;

      const ux = dx / len;
      const uy = dy / len;

      // İçeri bakan birim normal vektör (Inward unit normal)
      const nx = isCCW ? -uy : uy;
      const ny = isCCW ? ux : -ux;

      const dist = (Array.isArray(distances) ? (distances[i] !== undefined ? Number(distances[i]) : 3.0) : (Number(distances) || 3.0));
      const safeDist = Math.max(0, Number.isFinite(dist) ? dist : 0);

      // Ötelenmiş doğru üzerindeki uç noktalar
      const ox1 = p1.x + nx * safeDist;
      const oy1 = p1.y + ny * safeDist;
      const ox2 = p2.x + nx * safeDist;
      const oy2 = p2.y + ny * safeDist;

      // Doğru denklemi: A*x + B*y + C = 0 (iç taraf A*x + B*y + C >= 0)
      const A = nx;
      const B = ny;
      const C = -(nx * ox1 + ny * oy1);

      lines.push({ A, B, C, dist: safeDist, p1, p2, ox1, oy1, ox2, oy2, ux, uy, nx, ny, len });
    }

    if (lines.length < 3) return null;

    // Poligonun dışbükey olup olmadığını kontrol et (tüm köşe dönüşleri aynı yönde mi?)
    let isConvex = true;
    for (let i = 0; i < lines.length; i++) {
      const L1 = lines[i];
      const L2 = lines[(i + 1) % lines.length];
      const cross = L1.ux * L2.uy - L1.uy * L2.ux;
      if (isCCW ? (cross < -1e-4) : (cross > 1e-4)) {
        isConvex = false;
        break;
      }
    }

    const intersectOffsetLines = (L1, L2) => {
      const det = L1.A * L2.B - L1.B * L2.A;
      if (Math.abs(det) < 1e-6) {
        // Paralel veya teğet ardışık kurp kenarları: ötelenmiş uç noktaların ortalamasını al (asla orijinal sınıra geri sıçrama!)
        return {
          x: (L1.ox2 + L2.ox1) / 2.0,
          y: (L1.oy2 + L2.oy1) / 2.0
        };
      }
      return {
        x: (L1.B * L2.C - L2.B * L1.C) / det,
        y: (L2.A * L1.C - L1.A * L2.C) / det
      };
    };

    let finalPoints = [];

    if (isConvex) {
      // A. DIŞBÜKEY PARSEL / DIŞBÜKEY YOL KURPU:
      // Yarı-düzlem kırpması matematiksel olarak %100 kesindir, kurp kırıklarında asla düğüm veya çift alan oluşturmaz.
      let clipped = points.map(p => ({ x: p.x, y: p.y }));
      for (let i = 0; i < lines.length; i++) {
        clipped = clipPolyByHalfPlane(clipped, lines[i].A, lines[i].B, lines[i].C);
        if (clipped.length < 3) break;
      }
      finalPoints = cleanVertices(clipped);
    } else {
      // B. İÇBÜKEY PARSEL / İÇBÜKEY YOL KURPU / L-PARSEL:
      // 1) Çöken / ters dönen kısa kenarları (kurp kirişleri ve pahlar) yinelemeli olarak temizle
      let active = lines.slice();
      for (let iter = 0; iter < lines.length && active.length >= 3; iter++) {
        const m = active.length;
        const verts = [];
        for (let i = 0; i < m; i++) {
          verts.push(intersectOffsetLines(active[(i - 1 + m) % m], active[i]));
        }

        // Yönü ters dönen (çökmüş) kenarı tespit et
        let worstIdx = -1;
        let worstProj = 1e-4;
        for (let i = 0; i < m; i++) {
          const a = verts[i];
          const b = verts[(i + 1) % m];
          const proj = (b.x - a.x) * active[i].ux + (b.y - a.y) * active[i].uy;
          if (proj < worstProj) {
            worstProj = proj;
            worstIdx = i;
          }
        }

        if (worstIdx === -1) {
          finalPoints = verts;
          break;
        }
        active.splice(worstIdx, 1);
      }

      if (finalPoints.length === 0 && active.length >= 3) {
        const m = active.length;
        for (let i = 0; i < m; i++) {
          finalPoints.push(intersectOffsetLines(active[(i - 1 + m) % m], active[i]));
        }
      }

      // 2) Kalan küresel kesişim (papyon / iki alan) varsa basit alt-döngülere böl ve geçerli iç alanı seç
      if (finalPoints.length >= 3) {
        const loops = decomposeSimpleLoops(finalPoints);
        let bestLoop = null;
        let bestArea = 0;
        for (const lp of loops) {
          if (lp.length < 3) continue;
          const sa = calcSignedArea(lp);
          const area = Math.abs(sa);
          const sameOrient = (sa > 0) === isCCW;
          if (!sameOrient || area < 1.0 || area > origArea + 1e-2) continue;

          // Alt-döngünün iç noktası orijinal parselin gerçekten içinde olmalı
          const sample = getInteriorSamplePoint(lp, isCCW);
          if (!pointInPolyWorld(sample.x, sample.y, points)) continue;

          if (area > bestArea) {
            bestArea = area;
            bestLoop = lp;
          }
        }
        finalPoints = bestLoop ? cleanVertices(bestLoop) : [];
      }
    }

    // 4. Doğrulama: Yeni poligonun alanı pozitif, basit ve orijinal parsel içinde olmalı
    const newSignedArea = finalPoints.length >= 3 ? calcSignedArea(finalPoints) : 0;
    const newIsCCW = (newSignedArea > 0);
    const newArea = Math.abs(newSignedArea);
    const hasPositiveDist = lines.some(l => l.dist > 1e-4);

    if (finalPoints.length < 3 || (hasPositiveDist && newArea >= origArea) || (!hasPositiveDist && newArea > origArea + 1e-3) || (newSignedArea !== 0 && newIsCCW !== isCCW) || newArea < 1.0) {
      return {
        success: false,
        error: "Girilen çekme mesafeleri parsel boyutunu aşıyor! Parsel içine bina oturumu sığmıyor.",
        origArea,
        originalArea: origArea,
        newArea: 0,
        gardenArea: origArea,
        taks: 0,
        taksRatio: 0,
        perimeter: 0,
        points: [],
        lines
      };
    }

    const taksRatio = origArea > 0 ? (newArea / origArea) * 100 : 0;
    const gardenArea = Math.max(0, origArea - newArea);

    return {
      success: true,
      origArea,
      originalArea: origArea,
      newArea,
      gardenArea,
      taks: taksRatio,
      taksRatio,
      perimeter: this.calcLength(finalPoints, true),
      points: finalPoints,
      lines
    };
  }

  // TAKS Değerine Göre Yapı Yaklaşma Sınırı İçine Bina Oturumu Yerleştirme Motoru
  // mode: 'rect' (Yola paralel dikdörtgen bina) | 'polygon' (Çekme sınırına uyumlu bina)
  // align: 'front' (Yol cephesine / ön bahçe sınırına dayalı) | 'center' (Ortalanmış)
  computeTaksBuilding(setbackPoints, origArea, targetTaksInput, options = {}) {
    if (!setbackPoints || setbackPoints.length < 3 || !origArea || origArea <= 0) {
      return { success: false, error: "Geçerli bir yapı yaklaşma sınırı bulunamadı." };
    }

    // TAKS 0.30 veya 30 (%30) şeklinde girilebilir
    let taks = Number(targetTaksInput);
    if (!Number.isFinite(taks) || taks <= 0) {
      return { success: false, error: "Lütfen 0'dan büyük bir TAKS değeri girin (örn: 0.30)." };
    }
    if (taks > 1.0) taks = taks / 100.0;
    if (taks > 1.0) taks = 1.0;

    const mode = options.mode || 'rect';
    const align = options.align || 'front';
    const origPts = options.origPoints || null;
    const edgeTypes = options.edgeTypes || null;

    const setbackArea = this.calcArea(setbackPoints);
    const targetArea = origArea * taks;

    // 1. Referans yol yönü vektörünü (ux, uy) ve içeri bakan dik vektörü (vx, vy) bul
    let refAx = 0, refAy = 0, refBx = 1, refBy = 0;
    let foundRoad = false;
    if (origPts && edgeTypes && origPts.length >= 3) {
      let bestRoadLen = -1;
      for (let i = 0; i < origPts.length; i++) {
        if (edgeTypes[i] === 'road') {
          const a = origPts[i];
          const b = origPts[(i + 1) % origPts.length];
          const l = Math.hypot(b.x - a.x, b.y - a.y);
          if (l > bestRoadLen) {
            bestRoadLen = l;
            refAx = a.x; refAy = a.y; refBx = b.x; refBy = b.y;
            foundRoad = true;
          }
        }
      }
    }
    if (!foundRoad) {
      let bestLen = -1;
      for (let i = 0; i < setbackPoints.length; i++) {
        const a = setbackPoints[i];
        const b = setbackPoints[(i + 1) % setbackPoints.length];
        const l = Math.hypot(b.x - a.x, b.y - a.y);
        if (l > bestLen) {
          bestLen = l;
          refAx = a.x; refAy = a.y; refBx = b.x; refBy = b.y;
        }
      }
    }

    const rdx = refBx - refAx;
    const rdy = refBy - refAy;
    const rlen = Math.max(1e-6, Math.hypot(rdx, rdy));
    const ux = rdx / rlen;
    const uy = rdy / rlen;

    // v ekseninin parselin/çekmenin içine doğru (+v) baktığından emin ol
    let sbCx = 0, sbCy = 0;
    for (const p of setbackPoints) { sbCx += p.x; sbCy += p.y; }
    sbCx /= setbackPoints.length;
    sbCy /= setbackPoints.length;

    let vx = -uy, vy = ux;
    const refMidX = (refAx + refBx) / 2;
    const refMidY = (refAy + refBy) / 2;
    if ((sbCx - refMidX) * vx + (sbCy - refMidY) * vy < 0) {
      vx = -vx;
      vy = -vy;
    }

    const toLocal = (p) => ({
      u: (p.x - refMidX) * ux + (p.y - refMidY) * uy,
      v: (p.x - refMidX) * vx + (p.y - refMidY) * vy
    });
    const toWorld = (u, v) => ({
      x: refMidX + u * ux + v * vx,
      y: refMidY + u * uy + v * vy
    });

    const localPoly = setbackPoints.map(toLocal);

    // Yatay (v = sabit) kesitte poligon içindeki [uMin, uMax] aralıklarını bul
    const getHorizontalIntervals = (poly, vVal) => {
      const xs = [];
      const m = poly.length;
      for (let i = 0; i < m; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % m];
        if ((a.v <= vVal && b.v > vVal) || (b.v <= vVal && a.v > vVal)) {
          const t = (vVal - a.v) / (b.v - a.v);
          xs.push(a.u + t * (b.u - a.u));
        }
      }
      xs.sort((a, b) => a - b);
      const intervals = [];
      for (let i = 0; i + 1 < xs.length; i += 2) {
        if (xs[i + 1] - xs[i] > 1e-4) {
          intervals.push([xs[i], xs[i + 1]]);
        }
      }
      return intervals;
    };

    const intersectIntervalLists = (listA, listB) => {
      const res = [];
      for (const [a0, a1] of listA) {
        for (const [b0, b1] of listB) {
          const lo = Math.max(a0, b0);
          const hi = Math.min(a1, b1);
          if (hi - lo > 1e-4) res.push([lo, hi]);
        }
      }
      return res;
    };

    // Bir [v0, v1] şeridinde poligon içinde kesin kalan en geniş [uL, uR] aralığını bul
    const getBandSpan = (v0, v1) => {
      if (v1 - v0 < 1e-4) return null;
      const eps = Math.min(1e-4, (v1 - v0) * 0.01);
      const sampleVs = [v0 + eps, v1 - eps, (v0 + v1) / 2];
      for (const pt of localPoly) {
        if (pt.v > v0 + eps && pt.v < v1 - eps) {
          sampleVs.push(pt.v);
        }
      }
      // Ek ara örnekler (içbükey kıvrımlar için tam güvence)
      for (let s = 1; s <= 4; s++) {
        sampleVs.push(v0 + (v1 - v0) * (s / 5));
      }
      let cur = getHorizontalIntervals(localPoly, sampleVs[0]);
      for (let k = 1; k < sampleVs.length && cur.length > 0; k++) {
        cur = intersectIntervalLists(cur, getHorizontalIntervals(localPoly, sampleVs[k]));
      }
      if (cur.length === 0) return null;
      let best = cur[0];
      for (const iv of cur) {
        if ((iv[1] - iv[0]) > (best[1] - best[0])) best = iv;
      }
      return best;
    };

    // Yardımcı: Sutherland-Hodgman ile yerel poligonu v <= vCut veya v >= vCut ile kırp
    const clipLocalByV = (poly, vLimit, keepBelow) => {
      const out = [];
      const evalFn = (pt) => keepBelow ? (vLimit - pt.v) : (pt.v - vLimit);
      for (let i = 0; i < poly.length; i++) {
        const curr = poly[i];
        const next = poly[(i + 1) % poly.length];
        const dC = evalFn(curr);
        const dN = evalFn(next);
        const inC = dC >= -1e-7;
        const inN = dN >= -1e-7;
        if (inC && inN) out.push(next);
        else if (inC && !inN) {
          const t = dC / (dC - dN);
          out.push({ u: curr.u + t * (next.u - curr.u), v: curr.v + t * (next.v - curr.v) });
        } else if (!inC && inN) {
          const t = dC / (dC - dN);
          out.push({ u: curr.u + t * (next.u - curr.u), v: curr.v + t * (next.v - curr.v) });
          out.push(next);
        }
      }
      return out;
    };

    const localArea = (poly) => {
      if (!poly || poly.length < 3) return 0;
      let s = 0;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i], b = poly[(i + 1) % poly.length];
        s += a.u * b.v - b.u * a.v;
      }
      return Math.abs(s) / 2.0;
    };

    // Durum 1: TAKS hedefi çekme sınırının tamamından büyük veya eşitse (polygon modunda çekme sınırı tamamen doluyor)
    if (mode === 'polygon' && targetArea >= setbackArea - 0.05) {
      const effTaks = setbackArea / origArea;
      return {
        success: true,
        points: setbackPoints.map(p => ({ x: p.x, y: p.y })),
        area: setbackArea,
        targetArea,
        effectiveTaks: effTaks,
        taksPercent: effTaks * 100,
        perimeter: this.calcLength(setbackPoints, true),
        width: null,
        depth: null,
        mode,
        align,
        limitedBySetback: targetArea > setbackArea + 0.1,
        message: targetArea > setbackArea + 0.1
          ? `TAKS hedefi (${targetArea.toFixed(1)} m²) çekme içi alandan (${setbackArea.toFixed(1)} m²) büyük; çekme sınırının tamamı yerleştirildi.`
          : `Bina çekme sınırı içine tam oturdu (${setbackArea.toFixed(2)} m²).`
      };
    }

    let vMin = Infinity, vMax = -Infinity;
    for (const pt of localPoly) {
      if (pt.v < vMin) vMin = pt.v;
      if (pt.v > vMax) vMax = pt.v;
    }

    // MOD A: Çekme Formuna Uyumlu (Yoldan içeri doğru veya ortadan orantılı kırpılmış bina)
    if (mode === 'polygon') {
      let chosenLocal = null;
      if (align === 'front') {
        // Ön cepheye (vMin) yaslı, arka cepheden ikili arama ile tam targetArea'ya kırp
        let lo = vMin, hi = vMax;
        for (let iter = 0; iter < 36; iter++) {
          const mid = (lo + hi) / 2;
          const clipped = clipLocalByV(localPoly, mid, true);
          const ar = localArea(clipped);
          if (ar < targetArea) lo = mid;
          else hi = mid;
        }
        chosenLocal = clipLocalByV(localPoly, (lo + hi) / 2, true);
      } else {
        // Ortalanmış: ağırlık merkezine göre sqrt(targetArea / setbackArea) oranında ölçekle
        const ratio = Math.sqrt(Math.max(0.01, Math.min(1.0, targetArea / setbackArea)));
        let cu = 0, cv = 0;
        for (const pt of localPoly) { cu += pt.u; cv += pt.v; }
        cu /= localPoly.length;
        cv /= localPoly.length;
        chosenLocal = localPoly.map(pt => ({
          u: cu + (pt.u - cu) * ratio,
          v: cv + (pt.v - cv) * ratio
        }));
      }

      if (!chosenLocal || chosenLocal.length < 3) {
        return { success: false, error: "Bina oturumu oluşturulamadı." };
      }
      const worldPts = chosenLocal.map(pt => toWorld(pt.u, pt.v));
      const area = this.calcArea(worldPts);
      const effTaks = area / origArea;
      return {
        success: true,
        points: worldPts,
        area,
        targetArea,
        effectiveTaks: effTaks,
        taksPercent: effTaks * 100,
        perimeter: this.calcLength(worldPts, true),
        width: null,
        depth: null,
        mode,
        align,
        limitedBySetback: false,
        message: `Çekme formuna uyumlu bina yerleştirildi: ${area.toFixed(2)} m² (TAKS: ${effTaks.toFixed(2)})`
      };
    }

    // MOD B: Dikdörtgen Bina (Yola Paralel — Maksimum İç Dikdörtgen ve Hedef TAKS Yerleştirme)
    const vSteps = 44;
    const vCandidatesSet = new Set();
    for (let i = 0; i <= vSteps; i++) {
      vCandidatesSet.add(vMin + (vMax - vMin) * (i / vSteps));
    }
    for (const pt of localPoly) {
      vCandidatesSet.add(pt.v);
    }
    const vList = Array.from(vCandidatesSet).sort((a, b) => a - b);
    const vMidPoly = (vMin + vMax) / 2;

    let maxRect = null; // En büyük sığan dikdörtgen
    let bestFit = null; // targetArea'yı tam sağlayan en iyi oranlı dikdörtgen
    let bestFitScore = -Infinity;

    for (let i = 0; i < vList.length; i++) {
      for (let j = i + 1; j < vList.length; j++) {
        const v0 = vList[i];
        const v1 = vList[j];
        const depth = v1 - v0;
        if (depth < 1.0) continue;

        const span = getBandSpan(v0, v1);
        if (!span) continue;
        const maxW = span[1] - span[0];
        if (maxW < 1.0) continue;

        const capArea = maxW * depth;
        if (!maxRect || capArea > maxRect.area) {
          maxRect = { u0: span[0], u1: span[1], v0, v1, width: maxW, depth, area: capArea };
        }

        if (capArea >= targetArea - 1e-3) {
          // Bu bant içine tam targetArea alanlı bir dikdörtgen sığar: reqW = targetArea / depth
          const reqW = Math.min(maxW, targetArea / depth);
          if (reqW < 1.0) continue;
          const aspect = Math.max(reqW / depth, depth / reqW);
          const minSide = Math.min(reqW, depth);

          // Mimari kalite skoru: dengeli oran (1.0..1.8 arası ideal), geniş cephe, seçilen hizalama
          let score = -Math.abs(aspect - 1.35) * 18 + Math.min(minSide, 12) * 2.5;
          if (align === 'front') {
            // Yola (vMin) en yakın olanı güçlü tercih et
            score -= (v0 - vMin) * 8.0;
            // Mümkünse tam cephe genişliğini kullansın (daha az girinti)
            score -= (maxW - reqW) * 0.4;
          } else {
            // Merkeze en yakın olanı tercih et
            const bandCenterV = (v0 + v1) / 2;
            score -= Math.abs(bandCenterV - vMidPoly) * 5.0;
          }

          if (score > bestFitScore) {
            bestFitScore = score;
            const uCenter = (span[0] + span[1]) / 2;
            bestFit = {
              u0: uCenter - reqW / 2,
              u1: uCenter + reqW / 2,
              v0,
              v1,
              width: reqW,
              depth,
              area: reqW * depth
            };
          }
        }
      }
    }

    const chosen = bestFit || maxRect;
    if (!chosen || chosen.area < 1.0) {
      return { success: false, error: "Yapı yaklaşma sınırı içine dikdörtgen bina sığdırılamadı." };
    }

    const limitedByRect = !bestFit;
    const rectWorld = [
      toWorld(chosen.u0, chosen.v0),
      toWorld(chosen.u1, chosen.v0),
      toWorld(chosen.u1, chosen.v1),
      toWorld(chosen.u0, chosen.v1)
    ];

    const area = chosen.width * chosen.depth;
    const effTaks = area / origArea;

    return {
      success: true,
      points: rectWorld,
      area,
      targetArea,
      effectiveTaks: effTaks,
      taksPercent: effTaks * 100,
      perimeter: 2 * (chosen.width + chosen.depth),
      width: chosen.width,
      depth: chosen.depth,
      mode,
      align,
      limitedBySetback: limitedByRect,
      message: limitedByRect
        ? `Çekme sınırı içine dikdörtgen olarak en fazla ${area.toFixed(2)} m² (${chosen.width.toFixed(2)}m × ${chosen.depth.toFixed(2)}m, TAKS: ${effTaks.toFixed(2)}) sığabildi. Tam TAKS (${targetArea.toFixed(1)} m²) için "Çekme Formuna Uyumlu" seçeneğini kullanabilirsiniz.`
        : `Bina yerleştirildi: ${chosen.width.toFixed(2)} m × ${chosen.depth.toFixed(2)} m = ${area.toFixed(2)} m² (TAKS: ${effTaks.toFixed(2)})`
    };
  }

  // Hesaplanan TAKS Bina Oturumunu Çizime Ayrı Tabaka Olarak Kaydet
  commitBuildingAsEntity(buildingData, layerName = "BINA_OTURUMU") {
    if (!buildingData || !buildingData.points || buildingData.points.length < 3) return null;

    let layerIdx = this.layers.indexOf(layerName);
    if (layerIdx === -1) {
      layerIdx = this.addNewLayer(layerName, "#2563eb");
    }

    const newEntity = {
      kind: "Polygon",
      layer: layerIdx,
      points: buildingData.points.map(p => ({ x: p.x, y: p.y })),
      text: `BİNA ${buildingData.area.toFixed(1)} m²`,
      meta: {
        isBuilding: true,
        area: buildingData.area,
        effectiveTaks: buildingData.effectiveTaks,
        width: buildingData.width,
        depth: buildingData.depth,
        createdDate: new Date().toISOString()
      }
    };

    this.entities.push(newEntity);
    this.rebuildSpatialIndex();
    this.requestRender();

    return newEntity;
  }

  // İmar Çekme Önizlemesini Ayarla / Güncelle
  setSetbackPreview(previewData) {
    this.setbackPreview = previewData;
    this.requestRender();
  }

  // İmar Çekme Önizlemesini Temizle
  clearSetbackPreview() {
    this.setbackPreview = null;
    this.setbackHoveredEdge = -1;
    this.requestRender();
  }

  // İmar Çekme Modunda Harita Üzerinde Kenar Vurgusunu Güncelle
  setSetbackHoveredEdge(edgeIdx) {
    const next = (typeof edgeIdx === 'number') ? edgeIdx : -1;
    if (this.setbackHoveredEdge !== next) {
      this.setbackHoveredEdge = next;
      this.requestRender();
    }
  }

  // Ekran Koordinatına (px, py) En Yakın Parsel Kenarını Bul (İmar Çekme Seçimi)
  findSetbackEdgeAt(px, py) {
    if (!this.setbackPreview) return -1;
    const origPts = this.setbackPreview.origPoints || this.setbackPreview.originalPoints;
    if (!origPts || origPts.length < 3) return -1;

    let bestIdx = -1;
    let bestDist = 20; // Piksel yakalama toleransı

    for (let i = 0; i < origPts.length; i++) {
      const a = origPts[i];
      const b = origPts[(i + 1) % origPts.length];
      const ax = this.sx(a.x, a.y);
      const ay = this.sy(a.x, a.y);
      const bx = this.sx(b.x, b.y);
      const by = this.sy(b.x, b.y);

      // Kenar orta rozetine tıklamayı da kolaylaştır
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      if (Math.abs(px - mx) <= 52 && Math.abs(py - my) <= 14) {
        return i;
      }

      const d = this.segmentDistance(px, py, ax, ay, bx, by);
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    return bestIdx;
  }

  // Hesaplanan Yapı Oturum Alanını Çizime Yeni Bir Tabaka Olarak Kaydet
  commitSetbackAsEntity(setbackData, layerName = "YAPI_YAKLASMA") {
    if (!setbackData || !setbackData.points || setbackData.points.length < 3) return null;

    // Tabakayı bul veya oluştur
    let layerIdx = this.layers.indexOf(layerName);
    if (layerIdx === -1) {
      layerIdx = this.addNewLayer(layerName, "#e11d48"); // CAD yapı yaklaşma rengi
    }

    const newEntity = {
      kind: "Polygon",
      layer: layerIdx,
      points: setbackData.points.map(p => ({ x: p.x, y: p.y })),
      meta: {
        isSetback: true,
        origArea: setbackData.origArea,
        newArea: setbackData.newArea,
        taks: setbackData.taks,
        createdDate: new Date().toISOString()
      }
    };

    this.entities.push(newEntity);
    this.rebuildSpatialIndex();
    this.requestRender();

    return newEntity;
  }

  segmentDistance(px, py, ax, ay, bx, by) {
    const vx = bx - ax;
    const vy = by - ay;
    const wx = px - ax;
    const wy = py - ay;
    const vv = vx * vx + vy * vy;
    if (vv <= 0.0001) return Math.hypot(px - ax, py - ay);
    const t = Math.max(0, Math.min(1, (wx * vx + wy * vy) / vv));
    return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
  }

  screenDistanceToEntity(x, y, e) {
    if (!e.points || e.points.length === 0) return Infinity;
    if (e.kind === "Circle" && e.radius > 0) {
      const p = e.points[0];
      const cx = this.sx(p.x, p.y);
      const cy = this.sy(p.x, p.y);
      const rPx = e.radius * this.bs() * this.zoom;
      return Math.abs(Math.hypot(x - cx, y - cy) - rPx);
    }
    if (e.kind === "Arc" && e.radius > 0) {
      const p = e.points[0];
      const cx = this.sx(p.x, p.y);
      const cy = this.sy(p.x, p.y);
      const rPx = e.radius * this.bs() * this.zoom;
      const dx = x - cx;
      const dy = -(y - cy); // world Y is up
      const twoPi = Math.PI * 2;
      let sweep = ((e.endAngle - e.startAngle) % twoPi + twoPi) % twoPi;
      if (sweep < 1e-6) sweep = twoPi;
      const ptAng = Math.atan2(dy, dx);
      const rel = ((ptAng - e.startAngle) % twoPi + twoPi) % twoPi;
      if (rel <= sweep) {
        return Math.abs(Math.hypot(dx, dy) - rPx);
      }
      const ep = this.getEntityEndpoints(e);
      if (ep && ep.start && ep.end) {
        const ds = Math.hypot(this.sx(ep.start.x, ep.start.y) - x, this.sy(ep.start.x, ep.start.y) - y);
        const de = Math.hypot(this.sx(ep.end.x, ep.end.y) - x, this.sy(ep.end.x, ep.end.y) - y);
        return Math.min(ds, de);
      }
      return Math.abs(Math.hypot(dx, dy) - rPx);
    }
    if (e.points.length < 2) {
      return Math.hypot(this.sx(e.points[0].x, e.points[0].y) - x, this.sy(e.points[0].x, e.points[0].y) - y);
    }
    let best = Infinity;
    for (let i = 0; i < e.points.length - 1; i++) {
      const a = e.points[i];
      const b = e.points[i + 1];
      best = Math.min(best, this.segmentDistance(x, y, this.sx(a.x, a.y), this.sy(a.x, a.y), this.sx(b.x, b.y), this.sy(b.x, b.y)));
    }
    if (e.kind === "Polygon") {
      const a = e.points[e.points.length - 1];
      const b = e.points[0];
      best = Math.min(best, this.segmentDistance(x, y, this.sx(a.x, a.y), this.sy(a.x, a.y), this.sx(b.x, b.y), this.sy(b.x, b.y)));
    }
    return best;
  }

  // Harita mühendisliği semt açısı (0-400 gon, Kuzey/+X ekseninden saat yönünde)
  calcAzimuthGon(a, b) {
    if (!a || !b) return 0;
    const dY = b.x - a.x; // Sağa (Easting)
    const dX = b.y - a.y; // Yukarı (Northing)
    let rad = Math.atan2(dY, dX);
    if (rad < 0) rad += Math.PI * 2;
    return (rad * 200) / Math.PI;
  }

  // Açık çizgi / kırık hat / yay için başlangıç-bitiş, uzunluk ve semt bilgisi
  getEntityEndpoints(e) {
    if (!e || !e.points || e.points.length === 0) return null;
    if (e.kind === "Arc" && e.radius > 0) {
      const c = e.points[0];
      const twoPi = Math.PI * 2;
      let sweep = ((e.endAngle - e.startAngle) % twoPi + twoPi) % twoPi;
      if (sweep < 1e-6) sweep = twoPi;
      const start = {
        x: c.x + e.radius * Math.cos(e.startAngle),
        y: c.y + e.radius * Math.sin(e.startAngle),
        z: c.z || 0
      };
      const end = {
        x: c.x + e.radius * Math.cos(e.endAngle),
        y: c.y + e.radius * Math.sin(e.endAngle),
        z: c.z || 0
      };
      return {
        isOpenLine: true,
        start,
        end,
        length: e.radius * sweep,
        azimuthGon: this.calcAzimuthGon(start, end),
        sweep
      };
    }
    if (e.kind !== "Polygon" && e.points.length >= 2) {
      const start = e.points[0];
      const end = e.points[e.points.length - 1];
      return {
        isOpenLine: true,
        start,
        end,
        length: this.calcLength(e.points, false),
        azimuthGon: this.calcAzimuthGon(start, end)
      };
    }
    return null;
  }

  // Mevcut üretilen / kayıtlı noktalardan sonraki sıradaki numarayı bul
  getNextGeneratedPointNumber(prefix = "N") {
    const cleanPrefix = (prefix || "N").trim();
    const esc = cleanPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`^${esc}(\\d+)$`, 'i');
    let maxNum = 0;

    if (this.savedPoints && this.savedPoints.length > 0) {
      maxNum = Math.max(maxNum, this.savedPoints.length);
      for (const sp of this.savedPoints) {
        if (sp && sp.name) {
          const m = String(sp.name).trim().match(re);
          if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
        }
      }
    }
    for (const ent of this.entities) {
      if (ent.kind === "Point" && ent.text) {
        const m = String(ent.text).trim().match(re);
        if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10));
      }
    }
    return maxNum + 1;
  }

  // Seçili çizgi (Line / Polyline / Arc) veya kapalı alandan (Polygon) üretilecek ham noktaları hesapla
  computeGeneratedPointsForEntity(e, options = {}) {
    if (!e || !e.points || e.points.length === 0) return [];
    const mode = options.mode || "vertices"; // "vertices" | "interval" | "count"
    const interval = Math.max(0.01, parseFloat(options.interval) || 10);
    const segmentCount = Math.max(1, Math.min(2000, parseInt(options.count, 10) || 4));
    const MAX_PTS = 2000;

    const dedupePush = (arr, pt, tol = 0.001) => {
      if (arr.length >= MAX_PTS) return;
      if (arr.length > 0) {
        const prev = arr[arr.length - 1];
        if (Math.hypot(prev.x - pt.x, prev.y - pt.y) < tol) return;
      }
      arr.push({ x: pt.x, y: pt.y, z: Number.isFinite(pt.z) ? pt.z : 0 });
    };

    const rawPts = [];

    if (e.kind === "Arc" && e.radius > 0) {
      const c = e.points[0];
      const twoPi = Math.PI * 2;
      let sweep = ((e.endAngle - e.startAngle) % twoPi + twoPi) % twoPi;
      if (sweep < 1e-6) sweep = twoPi;
      const totalLen = e.radius * sweep;
      const arcPt = (t) => {
        const ang = e.startAngle + t * sweep;
        return {
          x: c.x + e.radius * Math.cos(ang),
          y: c.y + e.radius * Math.sin(ang),
          z: Number.isFinite(c.z) ? c.z : 0
        };
      };

      if (mode === "vertices") {
        dedupePush(rawPts, arcPt(0));
        dedupePush(rawPts, arcPt(0.5));
        dedupePush(rawPts, arcPt(1));
      } else if (mode === "interval") {
        const steps = Math.max(1, Math.min(MAX_PTS - 1, Math.ceil(totalLen / interval)));
        for (let i = 0; i <= steps; i++) {
          dedupePush(rawPts, arcPt(i / steps));
        }
      } else if (mode === "count") {
        for (let i = 0; i <= segmentCount; i++) {
          dedupePush(rawPts, arcPt(i / segmentCount));
        }
      }
      return rawPts;
    }

    const isPolygon = (e.kind === "Polygon");
    let verts = e.points.slice();
    if (isPolygon && verts.length > 2 &&
        Math.hypot(verts[0].x - verts[verts.length - 1].x, verts[0].y - verts[verts.length - 1].y) < 0.001) {
      verts = verts.slice(0, verts.length - 1);
    }

    if (verts.length < 2) return [];

    if (mode === "vertices") {
      for (const p of verts) {
        dedupePush(rawPts, p);
      }
      return rawPts;
    }

    // Segment listesi oluştur (Poligon için son köşeden ilk köşeye kapama kenarı dahil)
    const segs = [];
    let totalLen = 0;
    const segTotal = isPolygon ? verts.length : verts.length - 1;
    for (let i = 0; i < segTotal; i++) {
      const a = verts[i];
      const b = verts[(i + 1) % verts.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len > 1e-6) {
        segs.push({ a, b, len });
        totalLen += len;
      }
    }
    if (segs.length === 0 || totalLen < 1e-6) {
      for (const p of verts) dedupePush(rawPts, p);
      return rawPts;
    }

    if (mode === "interval") {
      // Her kenar üzerinde köşe noktalarını koruyarak belirli aralıklarla ara nokta üret
      for (let s = 0; s < segs.length; s++) {
        const { a, b, len } = segs[s];
        dedupePush(rawPts, a);
        const az = Number.isFinite(a.z) ? a.z : 0;
        const bz = Number.isFinite(b.z) ? b.z : 0;
        let dist = interval;
        while (dist < len - 0.005 && rawPts.length < MAX_PTS) {
          const t = dist / len;
          dedupePush(rawPts, {
            x: a.x + (b.x - a.x) * t,
            y: a.y + (b.y - a.y) * t,
            z: az + (bz - az) * t
          });
          dist += interval;
        }
        if (!isPolygon && s === segs.length - 1) {
          dedupePush(rawPts, b);
        }
      }
    } else if (mode === "count") {
      // Toplam hat / çevre uzunluğunu eşit N parçaya böl
      const stepLen = totalLen / segmentCount;
      const sampleAtDist = (targetD) => {
        let acc = 0;
        for (let s = 0; s < segs.length; s++) {
          const { a, b, len } = segs[s];
          if (targetD <= acc + len + 1e-6 || s === segs.length - 1) {
            const t = Math.max(0, Math.min(1, (targetD - acc) / len));
            const az = Number.isFinite(a.z) ? a.z : 0;
            const bz = Number.isFinite(b.z) ? b.z : 0;
            return {
              x: a.x + (b.x - a.x) * t,
              y: a.y + (b.y - a.y) * t,
              z: az + (bz - az) * t
            };
          }
          acc += len;
        }
        return segs[segs.length - 1].b;
      };
      const maxIdx = isPolygon ? segmentCount - 1 : segmentCount;
      for (let i = 0; i <= maxIdx; i++) {
        dedupePush(rawPts, sampleAtDist(i * stepLen));
      }
    }

    // Kapalı alanda son nokta ilk noktayla çakışıyorsa tekilleştir
    if (isPolygon && rawPts.length > 2 &&
        Math.hypot(rawPts[0].x - rawPts[rawPts.length - 1].x, rawPts[0].y - rawPts[rawPts.length - 1].y) < 0.001) {
      rawPts.pop();
    }

    return rawPts;
  }

  // Seçili çizgi veya kapalı alandan otomatik nokta üret (Çizim tabakasına + Nokta Listesine)
  generatePointsFromSelected(options = {}) {
    const e = options.entity || this.selected;
    if (!e || !e.points || e.points.length === 0) {
      return { success: false, error: "Lütfen önce bir çizgi veya kapalı alan seçin." };
    }
    const supported = (e.kind === "Polygon" || e.kind === "Line" || e.kind === "Polyline" || e.kind === "Arc");
    if (!supported) {
      return { success: false, error: "Otomatik nokta üretimi yalnızca Çizgi, Kırık Hat, Yay veya Kapalı Alan objelerinde desteklenir." };
    }

    const rawPts = this.computeGeneratedPointsForEntity(e, options);
    if (!rawPts || rawPts.length === 0) {
      return { success: false, error: "Seçili geometriden nokta üretilemedi." };
    }

    const prefix = (options.prefix !== undefined && String(options.prefix).trim() !== "") ? String(options.prefix).trim() : "N";
    let nextNo = Number.isFinite(parseInt(options.startNo, 10)) && parseInt(options.startNo, 10) >= 1
      ? parseInt(options.startNo, 10)
      : this.getNextGeneratedPointNumber(prefix);
    const layerName = (options.layerName && String(options.layerName).trim()) ? String(options.layerName).trim() : "URETILEN_NOKTALAR";
    const addToDrawing = options.addToDrawing !== false;
    const addToSavedList = options.addToSavedList !== false;

    let layerIdx = -1;
    if (addToDrawing) {
      layerIdx = this.layers.indexOf(layerName);
      if (layerIdx === -1) {
        layerIdx = this.addNewLayer(layerName, "#0284c7");
      }
      // Hedef tabaka ve balastro görünür olsun
      this.hidden.delete(layerIdx);
      this.hiddenBalastroLayers.delete(layerIdx);
      this.hiddenPointNameLayers.delete(layerIdx);
      this.showBalastro = true;
      this.showPointNames = true;
    }

    const generated = [];
    let addedSaved = 0;
    let addedDrawing = 0;

    for (const pt of rawPts) {
      const name = `${prefix}${nextNo}`;
      nextNo++;
      generated.push({ name, x: pt.x, y: pt.y, z: pt.z || 0 });

      if (addToDrawing && layerIdx >= 0) {
        // Aynı tabakada aynı koordinatta nokta varsa tekrar ekleme
        const existsInLayer = this.entities.some(ent =>
          ent.kind === "Point" &&
          ent.layer === layerIdx &&
          ent.points && ent.points[0] &&
          Math.hypot(ent.points[0].x - pt.x, ent.points[0].y - pt.y) < 0.001
        );
        if (!existsInLayer) {
          this.entities.push({
            kind: "Point",
            layer: layerIdx,
            points: [{ x: pt.x, y: pt.y, z: pt.z || 0 }],
            text: name,
            meta: { autoGenerated: true, sourceKind: e.kind }
          });
          addedDrawing++;
        }
      }

      if (addToSavedList) {
        const existsInSaved = this.savedPoints.some(sp => Math.hypot(sp.x - pt.x, sp.y - pt.y) < 0.001);
        if (!existsInSaved) {
          this.savedPoints.push({ x: pt.x, y: pt.y, z: pt.z || 0, name });
          addedSaved++;
        }
      }
    }

    if (addedDrawing > 0) {
      this.rebuildSpatialIndex();
    }
    this.requestRender();
    if (addedSaved > 0) this.notifySavedPointsChanged();

    return {
      success: true,
      entityKind: e.kind,
      count: generated.length,
      addedDrawing,
      addedSaved,
      points: generated,
      layerIndex: layerIdx,
      layerName
    };
  }

  pointInPolygon(px, py, pts) {
    let inside = false;
    let j = pts.length - 1;
    for (let i = 0; i < pts.length; i++) {
      const xi = this.sx(pts[i].x, pts[i].y);
      const yi = this.sy(pts[i].x, pts[i].y);
      const xj = this.sx(pts[j].x, pts[j].y);
      const yj = this.sy(pts[j].x, pts[j].y);
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi + 0.00001) + xi)) {
        inside = !inside;
      }
      j = i;
    }
    return inside;
  }

  nearestOnSegment(p, a, b) {
    const vx = b.x - a.x;
    const vy = b.y - a.y;
    const l2 = vx * vx + vy * vy;
    if (l2 < 1e-18) return a;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l2));
    return { x: a.x + t * vx, y: a.y + t * vy, z: 0 };
  }

  intersection(a, b, c, d) {
    const den = (a.x - b.x) * (c.y - d.y) - (a.y - b.y) * (c.x - d.x);
    if (Math.abs(den) < 1e-12) return null;
    const t = ((a.x - c.x) * (c.y - d.y) - (a.y - c.y) * (c.x - d.x)) / den;
    const u = -((a.x - b.x) * (a.y - c.y) - (a.y - b.y) * (a.x - c.x)) / den;
    if (t < 0 || t > 1 || u < 0 || u > 1) return null;
    return { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y), z: 0 };
  }

  snapPoint(px, py) {
    const raw = this.worldAt(px, py);
    if (!this.snapEnabled) {
      this.snapHit = null;
      return raw;
    }

    const searchRadiusWorld = (28 / (Math.max(0.000001, this.bs()) * this.zoom));
    const candidates = [];
    const segments = [];

    const localMetas = this.queryGrid(raw.x, raw.y, searchRadiusWorld);

    for (let mi = 0; mi < localMetas.length; mi++) {
      const m = localMetas[mi];
      const e = m.e;
      if (this.hidden.has(e.layer) || !this.visible(m) || e.kind === "Text") continue;

      for (let pi = 0; pi < e.points.length; pi++) {
        const p = e.points[pi];
        const d = Math.hypot(this.sx(p.x, p.y) - px, this.sy(p.x, p.y) - py);
        if (this.snapKinds.has("KÖŞE") && d <= 26) {
          candidates.push({ p, kind: "KÖŞE", distance: d });
        }
      }

      if (e.points.length > 1) {
        const n = (e.kind === "Polygon") ? e.points.length : e.points.length - 1;
        for (let i = 0; i < n; i++) {
          const p1 = e.points[i];
          const p2 = e.points[(i + 1) % e.points.length];
          segments.push([p1, p2]);

          const mid = { x: (p1.x + p2.x) / 2.0, y: (p1.y + p2.y) / 2.0 };
          const md = Math.hypot(this.sx(mid.x, mid.y) - px, this.sy(mid.x, mid.y) - py);
          if (this.snapKinds.has("ORTA") && md <= 24) {
            candidates.push({ p: mid, kind: "ORTA", distance: md });
          }

          const near = this.nearestOnSegment(raw, p1, p2);
          const nd = Math.hypot(this.sx(near.x, near.y) - px, this.sy(near.x, near.y) - py);
          if (this.snapKinds.has("YAKIN") && nd <= 18) {
            candidates.push({ p: near, kind: "YAKIN", distance: nd });
          }

          if (this.measurePts.length > 0) {
            const base = this.measurePts[this.measurePts.length - 1];
            const vx = p2.x - p1.x;
            const vy = p2.y - p1.y;
            const seg2 = vx * vx + vy * vy;
            if (seg2 > 1e-12) {
              const t = ((base.x - p1.x) * vx + (base.y - p1.y) * vy) / seg2;
              if (t >= 0 && t <= 1) {
                const foot = { x: p1.x + t * vx, y: p1.y + t * vy };
                const fd = Math.hypot(this.sx(foot.x, foot.y) - px, this.sy(foot.x, foot.y) - py);
                if (this.snapKinds.has("DİK") && fd <= 24) {
                  candidates.push({ p: foot, kind: "DİK", distance: fd });
                }
              }
            }
          }
        }
      }
    }

    const nearby = segments.filter(([p1, p2]) => {
      const d1 = Math.hypot(this.sx(p1.x, p1.y) - px, this.sy(p1.x, p1.y) - py);
      const d2 = Math.hypot(this.sx(p2.x, p2.y) - px, this.sy(p2.x, p2.y) - py);
      const near = this.nearestOnSegment(raw, p1, p2);
      const dn = Math.hypot(this.sx(near.x, near.y) - px, this.sy(near.x, near.y) - py);
      return Math.min(d1, d2) < 60 || dn < 26;
    }).slice(0, 25);

    for (let i = 0; i < nearby.length; i++) {
      for (let j = i + 1; j < nearby.length; j++) {
        const q = this.intersection(nearby[i][0], nearby[i][1], nearby[j][0], nearby[j][1]);
        if (q) {
          const d = Math.hypot(this.sx(q.x, q.y) - px, this.sy(q.x, q.y) - py);
          if (this.snapKinds.has("KESİŞİM") && d <= 24) {
            candidates.push({ p: q, kind: "KESİŞİM", distance: d });
          }
        }
      }
    }

    if (candidates.length > 0) {
      const priority = { "KESİŞİM": 0, "KÖŞE": 1, "DİK": 2, "ORTA": 3, "YAKIN": 4 };
      candidates.sort((a, b) => {
        const pa = priority[a.kind] ?? 5;
        const pb = priority[b.kind] ?? 5;
        if (pa !== pb) return pa - pb;
        return a.distance - b.distance;
      });
      this.snapHit = candidates[0];
      return this.snapHit.p;
    }

    this.snapHit = null;
    return raw;
  }

  visible(m) {
    const l = this.sx(m.minX, m.minY);
    const r = this.sx(m.maxX, m.maxY);
    const t = this.sy(m.minX, m.maxY);
    const b = this.sy(m.maxX, m.minY);
    return r >= -80 && l <= this.width + 80 && b >= -80 && t <= this.height + 80;
  }

  toggleTheme() {
    this.theme = (this.theme === "dark") ? "light" : "dark";
    this.requestRender();
    return this.theme;
  }

  // Tabaka kalem kalınlığı (mm -> ekran piksel kalınlığı) + genel kalınlık çarpanı + obje özel kalınlığı
  lineWidthForLayer(layer, defaultWidth = 1.4, entity = null) {
    const scale = Number.isFinite(this.lineWidthScale) ? Math.max(0.25, Math.min(5.0, this.lineWidthScale)) : 1.0;
    if (entity && Number.isFinite(entity.lineWidth) && entity.lineWidth > 0) {
      return Math.max(0.4, Math.min(14.0, entity.lineWidth * scale));
    }
    const mm = (this.layerWidths && this.layerWidths[layer]) ? this.layerWidths[layer] : 0;
    let base = defaultWidth;
    if (mm > 0.01) {
      // 0.15 mm -> ~0.85px, 0.25 mm -> ~1.35px, 0.50 mm -> ~2.4px, 1.0 mm -> ~4.2px, 1.5 mm -> ~5.8px
      base = Math.max(0.55, Math.min(8.0, 0.35 + mm * 3.8));
    }
    return Math.max(0.4, Math.min(14.0, base * scale));
  }

  setLineWidthScale(scale) {
    const val = parseFloat(scale);
    if (!Number.isFinite(val)) return this.lineWidthScale;
    this.lineWidthScale = Math.max(0.3, Math.min(4.0, val));
    this.requestRender();
    return this.lineWidthScale;
  }

  cycleLineWidthScale() {
    const steps = [0.5, 0.75, 1.0, 1.5, 2.0, 3.0];
    let next = steps[0];
    for (let i = 0; i < steps.length; i++) {
      if (this.lineWidthScale < steps[i] - 0.05) {
        next = steps[i];
        break;
      }
    }
    this.lineWidthScale = next;
    this.requestRender();
    return this.lineWidthScale;
  }

  getLayerLineWidth(layerIdx) {
    if (!this.layerWidths || !Number.isFinite(this.layerWidths[layerIdx])) return 0;
    return this.layerWidths[layerIdx];
  }

  setLayerLineWidth(layerIdx, mm) {
    const idx = parseInt(layerIdx, 10);
    if (!Number.isInteger(idx) || idx < 0) return false;
    if (!this.layerWidths) this.layerWidths = [];
    const val = parseFloat(mm);
    this.layerWidths[idx] = (Number.isFinite(val) && val > 0) ? Math.min(5.0, val) : 0;
    this.requestRender();
    return true;
  }

  setEntityLineWidth(widthPx, entitiesList = null) {
    const targets = Array.isArray(entitiesList) && entitiesList.length > 0
      ? entitiesList.filter(Boolean)
      : (this.selected ? [this.selected] : []);
    if (targets.length === 0) return 0;
    const val = parseFloat(widthPx);
    for (let i = 0; i < targets.length; i++) {
      if (Number.isFinite(val) && val > 0) {
        targets[i].lineWidth = Math.max(0.4, Math.min(12.0, val));
      } else {
        delete targets[i].lineWidth;
      }
    }
    if (this.selected) this.emitSelectionInfo(this.selected);
    this.requestRender();
    return targets.length;
  }

  // Geometri çizgi stili (kesikli / noktalı / düz)
  dashForEntity(e) {
    if (!e || !e.lineType || !this.lineTypes || !this.lineTypes[e.lineType]) return null;
    return this.lineTypes[e.lineType].dash || null;
  }

  color(layer) {
    // Çizimdeki gerçek tabaka rengini birebir yansıt (beyaza/siyaha zorla çevirme yok)
    if (this.layerColors && this.layerColors[layer] !== undefined && this.layerColors[layer] !== null && this.layerColors[layer] !== "") {
      return this.layerColors[layer];
    }
    return this.palette[Math.abs(layer) % this.palette.length];
  }

  navUpdate(force = false) {
    if (force) {
      this._doNavUpdate();
      return;
    }
    if (this.navUpdateScheduled) return;
    this.navUpdateScheduled = true;
    requestAnimationFrame(() => {
      this.navUpdateScheduled = false;
      this._doNavUpdate();
    });
  }

  _doNavUpdate() {
    const x = this.lastWorldX; // Easting (CAD Y: Sağa Değer)
    const y = this.lastWorldY; // Northing (CAD X: Yukarı Değer)
    let wgs = null;
    if (x !== null && y !== null && this.projection !== "NONE") {
      wgs = this.toWgs84(x, y);
    }
    if (this.onCoordUpdate) {
      this.onCoordUpdate({ zoom: this.zoom, x, y, wgs });
    }
    if (this.onNavigationInfo) {
      let coordStr = "";
      if (x !== null && y !== null) {
        let wgsStr = wgs ? `  [${wgs.lat.toFixed(5)}°K, ${wgs.lon.toFixed(5)}°D]` : "";
        coordStr = `  •  Y (Sağa): ${x.toFixed(2)}  X (Yukarı): ${y.toFixed(2)}${wgsStr}`;
      }
      this.onNavigationInfo(`ZOOM ${this.zoom.toFixed(2)}x${coordStr}`);
    }
  }

  updateMeasureInfo() {
    const total = this.calcLength(this.measurePts, false);
    if (!this.onMeasureInfo) return;

    if (this.queryMode === this.QueryMode.DISTANCE) {
      if (this.measurePts.length < 2) {
        this.onMeasureInfo("2 Nokta Mesafe • Başlangıç seçildi, bitiş noktasını seçin");
      } else {
        const a = this.measurePts[0];
        const b = this.measurePts[1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        let az = Math.atan2(dy, dx) * 200.0 / Math.PI;
        if (az < 0) az += 400.0;
        let dzStr = "";
        if (a.z !== undefined && b.z !== undefined && (a.z !== 0 || b.z !== 0)) {
          const dz = b.z - a.z;
          const slope = d > 0.001 ? ((dz / d) * 100).toFixed(2) : "0.00";
          dzStr = ` • ΔZ ${dz.toFixed(2)} m (%${slope})`;
        }
        this.onMeasureInfo(`ΔY ${dy.toFixed(3)} • ΔX ${dx.toFixed(3)} • D ${d.toFixed(3)} m${dzStr} • Az ${az.toFixed(4)} gon`);
      }
    } else if (this.queryMode === this.QueryMode.POLYLINE) {
      if (this.measurePts.length < 2) {
        this.onMeasureInfo(`Kırık hat • ${this.measurePts.length} nokta (Sonraki noktaya tıklayın)`);
      } else {
        const a = this.measurePts[this.measurePts.length - 2];
        const b = this.measurePts[this.measurePts.length - 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        let az = Math.atan2(dy, dx) * 200.0 / Math.PI;
        if (az < 0) az += 400.0;
        this.onMeasureInfo(`Kırık hat • ${this.measurePts.length} nokta • Σ ${total.toFixed(3)} m • Son ${Math.hypot(dx, dy).toFixed(3)} m • ${az.toFixed(4)} gon`);
      }
    } else if (this.queryMode === this.QueryMode.FREE_AREA) {
      if (this.measurePts.length < 3) {
        this.onMeasureInfo(`Serbest Alan • ${this.measurePts.length} nokta seçildi (En az 3 köşe seçin)`);
      } else {
        const area = this.calcArea(this.measurePts);
        const per = this.calcLength(this.measurePts, true);
        this.onMeasureInfo(`📐 Serbest Alan • ${this.measurePts.length} Köşe • Alan: ${area.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m² • Çevre: ${per.toFixed(2)} m`);
      }
    } else if (this.queryMode === this.QueryMode.ANGLE) {
      if (this.measurePts.length === 1) {
        this.onMeasureInfo("Açı Ölçümü • 1. Nokta seçildi, 2. Tepe (Köşe) noktasını seçin");
      } else if (this.measurePts.length === 2) {
        this.onMeasureInfo("Açı Ölçümü • 2. Tepe noktası seçildi, 3. Bitiş noktasını seçin");
      } else if (this.measurePts.length >= 3) {
        const A = this.measurePts[0];
        const B = this.measurePts[1];
        const C = this.measurePts[2];
        const v1x = A.x - B.x, v1y = A.y - B.y;
        const v2x = C.x - B.x, v2y = C.y - B.y;
        const d1 = Math.hypot(v1x, v1y);
        const d2 = Math.hypot(v2x, v2y);
        if (d1 > 1e-9 && d2 > 1e-9) {
          const dot = (v1x * v2x + v1y * v2y) / (d1 * d2);
          const clamped = Math.max(-1.0, Math.min(1.0, dot));
          const rad = Math.acos(clamped);
          const deg = rad * 180.0 / Math.PI;
          const gon = rad * 200.0 / Math.PI;
          this.onMeasureInfo(`📐 Köşe Açısı • α = ${deg.toFixed(4)}° (${gon.toFixed(4)} gon) • BA: ${d1.toFixed(2)} m • BC: ${d2.toFixed(2)} m`);
        }
      }
    } else if (this.queryMode === this.QueryMode.PERPENDICULAR) {
      if (this.measurePts.length === 1) {
        this.onMeasureInfo("Dik Ayak - Dik Boy • Hat başlangıç noktası seçildi, hat bitiş noktasını seçin");
      } else if (this.measurePts.length === 2) {
        this.onMeasureInfo("Dik Ayak - Dik Boy • Hat belirlendi, hatta dik düşülecek noktayı seçin");
      } else if (this.measurePts.length >= 3) {
        const A = this.measurePts[0];
        const B = this.measurePts[1];
        const C = this.measurePts[2];
        const vx = B.x - A.x, vy = B.y - A.y;
        const len2 = vx * vx + vy * vy;
        if (len2 > 1e-9) {
          const t = ((C.x - A.x) * vx + (C.y - A.y) * vy) / len2;
          const H = { x: A.x + t * vx, y: A.y + t * vy };
          const dPerp = Math.hypot(C.x - H.x, C.y - H.y);
          const dPar = t * Math.sqrt(len2);
          this.onMeasureInfo(`📍 Dik Boy: ${dPerp.toFixed(3)} m • Dik Ayak: ${dPar.toFixed(3)} m • H(Y: ${H.x.toFixed(3)}, X: ${H.y.toFixed(3)})`);
        }
      }
    } else {
      this.onMeasureInfo(this.queryModeName());
    }
  }

  // Satellite & Projection Engine
  setProjection(projCode) {
    this.projection = projCode;
    if (projCode !== "NONE" && this.entities.length === 0) {
      this.focusOnProjection();
    }
    this.requestRender();
  }

  toggleSatellite() {
    this.satelliteEnabled = !this.satelliteEnabled;
    this.requestRender();
    return this.satelliteEnabled;
  }

  setSatelliteProvider(provider) {
    this.satelliteProvider = provider;
    this.requestRender();
  }

  setSatelliteOpacity(alpha) {
    this.satelliteOpacity = Math.max(0.1, Math.min(1.0, alpha));
    this.requestRender();
  }

  focusOnProjection() {
    this.focusOnTurkey(false, true);
  }

  // Türkiye Haritasına ve Coğrafi Sınırlarına Odaklanma (Açılış Standardı)
  focusOnTurkey(animate = false, preserveProjection = false) {
    if (!preserveProjection || !this.projection || this.projection === 'NONE') {
      this.projection = 'ITRF33';
    }
    this.satelliteEnabled = true;
    if (!this.satelliteProvider) {
      this.satelliteProvider = 'google-hybrid';
    }
    this.ensureProjDefs();

    if (preserveProjection && this.projection !== 'ITRF33') {
      const sw = this.fromWgs84(25.6, 35.8);
      const ne = this.fromWgs84(44.8, 42.1);
      if (sw && ne) {
        this.minX = Math.min(sw.x, ne.x);
        this.maxX = Math.max(sw.x, ne.x);
        this.minY = Math.min(sw.y, ne.y);
        this.maxY = Math.max(sw.y, ne.y);
      }
    } else {
      // Tüm Türkiye Coğrafi Bounding Box (16:9 Ekran Oranına Tam Uyumlu Merkez Meridyen 33):
      // Merkez: Boylam 35.2° E, Enlem 39.0° N -> Easting: ~680,000 m, Northing: ~4,320,000 m
      // Batı-Doğu Açıklığı: 1,700,000 m (Edirne'den Iğdır'a)
      // Güney-Kuzey Açıklığı: 960,000 m (Hatay'dan Sinop'a)
      const cx = 680000;
      const cy = 4320000;
      const halfW = 850000;
      const halfH = 480000;

      this.minX = cx - halfW; // -170,000
      this.maxX = cx + halfW; // 1,530,000
      this.minY = cy - halfH; // 3,840,000
      this.maxY = cy + halfH; // 4,800,000
    }

    this.zoomWindow = false;
    this.zoomWindowStart = null;
    this.zoomWindowNow = null;

    if (animate) {
      this.animateTo(1.0, 0, 0, 350);
    } else {
      this.zoom = 1.0;
      this.ox = 0;
      this.oy = 0;
      this.navUpdate();
      this.requestRender();
      this.pushViewHistory(true);
    }
  }

  detectProjection() {
    if (this.entities.length === 0) return null;
    const cx = (this.minX + this.maxX) / 2.0; // Easting (CAD Y)
    const cy = (this.minY + this.maxY) / 2.0; // Northing (CAD X)

    // Check Turkey bounding box (Northing: 3.9M - 4.7M, Easting: 200k - 800k)
    if (cy >= 3900000 && cy <= 4700000 && cx >= 200000 && cx <= 800000) {
      this.ensureProjDefs();
      try {
        const p33 = window.proj4('EPSG:7935', 'EPSG:4326', [cx, cy]);
        if (p33 && p33[0] >= 31.5 && p33[0] <= 34.5) return 'ITRF33';
        const p30 = window.proj4('EPSG:7934', 'EPSG:4326', [cx, cy]);
        if (p30 && p30[0] >= 28.5 && p30[0] <= 31.5) return 'ITRF30';
        const p36 = window.proj4('EPSG:7936', 'EPSG:4326', [cx, cy]);
        if (p36 && p36[0] >= 34.5 && p36[0] <= 37.5) return 'ITRF36';
        const p27 = window.proj4('EPSG:7933', 'EPSG:4326', [cx, cy]);
        if (p27 && p27[0] >= 25.5 && p27[0] <= 28.5) return 'ITRF27';
      } catch (e) {}
      return 'ITRF33';
    }
    return null;
  }

  ensureProjDefs() {
    if (typeof window.proj4 === 'undefined') return;
    if (!window.proj4.defs('EPSG:7935')) {
      // ITRF96 / TM (3-degree zones, GRS80 ellipsoid)
      window.proj4.defs('EPSG:7935', '+proj=tmerc +lat_0=0 +lon_0=33 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs');
      window.proj4.defs('EPSG:7934', '+proj=tmerc +lat_0=0 +lon_0=30 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs');
      window.proj4.defs('EPSG:7936', '+proj=tmerc +lat_0=0 +lon_0=36 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs');
      window.proj4.defs('EPSG:7933', '+proj=tmerc +lat_0=0 +lon_0=27 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs');
      window.proj4.defs('ITRF39', '+proj=tmerc +lat_0=0 +lon_0=39 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs');
      window.proj4.defs('ITRF42', '+proj=tmerc +lat_0=0 +lon_0=42 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs');
      window.proj4.defs('ITRF45', '+proj=tmerc +lat_0=0 +lon_0=45 +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs');

      // ED50 / TM (Hayford 1924 / International ellipsoid)
      window.proj4.defs('ED50_TM33', '+proj=tmerc +lat_0=0 +lon_0=33 +k=1 +x_0=500000 +y_0=0 +ellps=intl +towgs84=-87,-98,-121 +units=m +no_defs');
      window.proj4.defs('ED50_TM30', '+proj=tmerc +lat_0=0 +lon_0=30 +k=1 +x_0=500000 +y_0=0 +ellps=intl +towgs84=-87,-98,-121 +units=m +no_defs');
      window.proj4.defs('ED50_TM36', '+proj=tmerc +lat_0=0 +lon_0=36 +k=1 +x_0=500000 +y_0=0 +ellps=intl +towgs84=-87,-98,-121 +units=m +no_defs');
      window.proj4.defs('ED50_TM27', '+proj=tmerc +lat_0=0 +lon_0=27 +k=1 +x_0=500000 +y_0=0 +ellps=intl +towgs84=-87,-98,-121 +units=m +no_defs');

      // UTM (6-degree zones, WGS84)
      window.proj4.defs('UTM35', '+proj=utm +zone=35 +ellps=WGS84 +datum=WGS84 +units=m +no_defs');
      window.proj4.defs('UTM36', '+proj=utm +zone=36 +ellps=WGS84 +datum=WGS84 +units=m +no_defs');
      window.proj4.defs('UTM37', '+proj=utm +zone=37 +ellps=WGS84 +datum=WGS84 +units=m +no_defs');
    }
  }

  getProjEpsg() {
    switch (this.projection) {
      case 'ITRF30': return 'EPSG:7934';
      case 'ITRF36': return 'EPSG:7936';
      case 'ITRF27': return 'EPSG:7933';
      case 'ITRF39': return 'ITRF39';
      case 'ITRF42': return 'ITRF42';
      case 'ITRF45': return 'ITRF45';
      case 'ED50_TM33': return 'ED50_TM33';
      case 'ED50_TM30': return 'ED50_TM30';
      case 'ED50_TM36': return 'ED50_TM36';
      case 'ED50_TM27': return 'ED50_TM27';
      case 'UTM35': return 'UTM35';
      case 'UTM36': return 'UTM36';
      case 'UTM37': return 'UTM37';
      case 'ITRF33':
      default: return 'EPSG:7935';
    }
  }

  // Convert CAD Easting (X) and Northing (Y) to WGS84 (lon, lat) using Proj4
  toWgs84(worldX, worldY) {
    if (typeof window.proj4 === 'undefined' || this.projection === "NONE") return null;
    this.ensureProjDefs();
    const srcEpsg = this.getProjEpsg();

    try {
      // CAD coords: worldX = Easting (~500,000), worldY = Northing (~4,200,000)
      const res = window.proj4(srcEpsg, 'EPSG:4326', [worldX, worldY]);
      if (isNaN(res[0]) || isNaN(res[1])) return null;
      return { lon: res[0], lat: res[1] };
    } catch (e) {
      return null;
    }
  }

  // Convert WGS84 back to CAD coordinates
  fromWgs84(lon, lat) {
    if (typeof window.proj4 === 'undefined' || this.projection === "NONE") return null;
    this.ensureProjDefs();
    const srcEpsg = this.getProjEpsg();

    try {
      const res = window.proj4('EPSG:4326', srcEpsg, [lon, lat]);
      if (isNaN(res[0]) || isNaN(res[1])) return null;
      return { x: res[0], y: res[1] };
    } catch (e) {
      return null;
    }
  }

  // Convert WGS84 (lon, lat) to Google XYZ Tile coordinates at a given zoom level
  latLonToTile(lat, lon, z) {
    const latRad = (lat * Math.PI) / 180;
    const n = Math.pow(2, z);
    const xtile = ((lon + 180) / 360) * n;
    const ytile = ((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2) * n;
    return { x: xtile, y: ytile };
  }

  // Convert Tile coordinate to WGS84
  tileToLatLon(x, y, z) {
    const n = Math.pow(2, z);
    const lon = (x / n) * 360 - 180;
    const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
    const lat = (latRad * 180) / Math.PI;
    return { lat, lon };
  }

  getTileUrl(tx, ty, z) {
    // Dynamic Google Subdomain Load Balancing (mt0, mt1, mt2, mt3)
    const sub = Math.abs((tx + ty) % 4);

    switch (this.satelliteProvider) {
      case 'google-satellite':
        return `https://mt${sub}.google.com/vt/lyrs=s&x=${tx}&y=${ty}&z=${z}`;
      case 'google-terrain':
        return `https://mt${sub}.google.com/vt/lyrs=p&x=${tx}&y=${ty}&z=${z}`;
      case 'google-roads':
        return `https://mt${sub}.google.com/vt/lyrs=m&x=${tx}&y=${ty}&z=${z}`;
      case 'osm': {
        const osmSub = ['a', 'b', 'c'][Math.abs((tx + ty) % 3)];
        return `https://${osmSub}.tile.openstreetmap.org/${z}/${tx}/${ty}.png`;
      }
      case 'esri':
        return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${ty}/${tx}`;
      case 'carto-dark': {
        const cSub = ['a', 'b', 'c', 'd'][Math.abs((tx + ty) % 4)];
        return `https://${cSub}.basemaps.cartocdn.com/dark_all/${z}/${tx}/${ty}.png`;
      }
      case 'google-hybrid':
      default:
        return `https://mt${sub}.google.com/vt/lyrs=y&x=${tx}&y=${ty}&z=${z}`;
    }
  }

  scheduleTileRender() {
    if (this.tileRenderTimer) return;
    this.tileRenderTimer = setTimeout(() => {
      this.tileRenderTimer = null;
      this.requestRender();
    }, 65);
  }

  drawSatelliteTiles(ctx) {
    if (!this.satelliteEnabled || this.projection === "NONE") return;

    // Viewport 4 corners in world coordinates
    const c00 = this.worldAt(0, 0);
    const c10 = this.worldAt(this.width, 0);
    const c01 = this.worldAt(0, this.height);
    const c11 = this.worldAt(this.width, this.height);

    const w00 = this.toWgs84(c00.x, c00.y);
    const w10 = this.toWgs84(c10.x, c10.y);
    const w01 = this.toWgs84(c01.x, c01.y);
    const w11 = this.toWgs84(c11.x, c11.y);

    const validWgs = [w00, w10, w01, w11].filter(Boolean);
    if (validWgs.length < 2) return;

    let minLat = Infinity, maxLat = -Infinity, minLon = Infinity, maxLon = -Infinity;
    for (const w of validWgs) {
      if (w.lat < minLat) minLat = w.lat;
      if (w.lat > maxLat) maxLat = w.lat;
      if (w.lon < minLon) minLon = w.lon;
      if (w.lon > maxLon) maxLon = w.lon;
    }

    const midLatRad = ((minLat + maxLat) / 2.0) * (Math.PI / 180.0);
    const metersPerPx = 1.0 / (Math.max(0.000001, this.bs()) * this.zoom);
    let tileZoom = Math.round(Math.log2((156543.03 * Math.cos(midLatRad)) / Math.max(0.05, metersPerPx)));
    tileZoom = Math.min(20, Math.max(2, tileZoom));

    let t0 = this.latLonToTile(maxLat, minLon, tileZoom);
    let t1 = this.latLonToTile(minLat, maxLon, tileZoom);

    let minTX = Math.floor(Math.min(t0.x, t1.x));
    let maxTX = Math.ceil(Math.max(t0.x, t1.x));
    let minTY = Math.floor(Math.min(t0.y, t1.y));
    let maxTY = Math.ceil(Math.max(t0.y, t1.y));

    // Dynamic tile count clamping (Kare kare açılmayı ve aşırı karo yığılmasını önler)
    let totalTiles = (maxTX - minTX + 1) * (maxTY - minTY + 1);
    while (totalTiles > 64 && tileZoom > 2) {
      tileZoom--;
      t0 = this.latLonToTile(maxLat, minLon, tileZoom);
      t1 = this.latLonToTile(minLat, maxLon, tileZoom);
      minTX = Math.floor(Math.min(t0.x, t1.x));
      maxTX = Math.ceil(Math.max(t0.x, t1.x));
      minTY = Math.floor(Math.min(t0.y, t1.y));
      maxTY = Math.ceil(Math.max(t0.y, t1.y));
      totalTiles = (maxTX - minTX + 1) * (maxTY - minTY + 1);
    }

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.globalAlpha = this.satelliteOpacity;

    const tilesToFetch = [];
    const midTX = (minTX + maxTX) / 2;
    const midTY = (minTY + maxTY) / 2;

    for (let tx = minTX; tx <= maxTX; tx++) {
      for (let ty = minTY; ty <= maxTY; ty++) {
        const key = `${this.satelliteProvider}_${tileZoom}_${tx}_${ty}`;
        let img = this.tileCache.get(key);

        // Compute screen coordinates for this tile
        const tlLatLon = this.tileToLatLon(tx, ty, tileZoom);
        const brLatLon = this.tileToLatLon(tx + 1, ty + 1, tileZoom);

        const tlWorld = this.fromWgs84(tlLatLon.lon, tlLatLon.lat);
        const brWorld = this.fromWgs84(brLatLon.lon, brLatLon.lat);

        if (!tlWorld || !brWorld) continue;

        const sx0 = this.sx(tlWorld.x, tlWorld.y);
        const sy0 = this.sy(tlWorld.x, tlWorld.y);
        const sx1 = this.sx(brWorld.x, brWorld.y);
        const sy1 = this.sy(brWorld.x, brWorld.y);

        // Seam-free pixel alignment (sıfır boşluklu karo hizalama)
        const x0 = Math.floor(Math.min(sx0, sx1));
        const y0 = Math.floor(Math.min(sy0, sy1));
        const w = Math.ceil(Math.abs(sx1 - sx0)) + 1;
        const h = Math.ceil(Math.abs(sy1 - sy0)) + 1;

        if (img) {
          ctx.drawImage(img, x0, y0, w, h);
        } else {
          // 1. Fallback: 1-level parent tile while loading
          const parentKey = `${this.satelliteProvider}_${tileZoom - 1}_${tx >> 1}_${ty >> 1}`;
          const parentImg = this.tileCache.get(parentKey);
          if (parentImg) {
            const qx = (tx & 1) * 128;
            const qy = (ty & 1) * 128;
            ctx.drawImage(parentImg, qx, qy, 128, 128, x0, y0, w, h);
          } else {
            // 2. Fallback: 2-level grandparent tile
            const grandKey = `${this.satelliteProvider}_${tileZoom - 2}_${tx >> 2}_${ty >> 2}`;
            const grandImg = this.tileCache.get(grandKey);
            if (grandImg) {
              const gx = ((tx >> 1) & 1) * 128 + (tx & 1) * 64;
              const gy = ((ty >> 1) & 1) * 128 + (ty & 1) * 64;
              ctx.drawImage(grandImg, gx, gy, 64, 64, x0, y0, w, h);
            }
          }

          // Pan / sürükleme esnasında gereksiz HTTP isteklerini dondur (60 FPS koruması)
          if (!this.isDragging && !this.loadingTiles.has(key)) {
            const now = performance.now();
            const lastFail = this.failedTiles.get(key);
            if (!lastFail || (now - lastFail >= 8000)) {
              const dist = Math.hypot(tx - midTX, ty - midTY);
              tilesToFetch.push({ key, tx, ty, z: tileZoom, dist });
            }
          }
        }
      }
    }
    ctx.restore();

    // Merkeze en yakın karoları öncelikli olarak havuz sınırıyla (max 6 paralel) indir
    if (tilesToFetch.length > 0 && !this.isDragging) {
      tilesToFetch.sort((a, b) => a.dist - b.dist);
      for (const item of tilesToFetch) {
        if (this.activeTileRequests >= this.maxConcurrentTileRequests) break;
        if (this.loadingTiles.has(item.key)) continue;

        this.loadingTiles.add(item.key);
        this.activeTileRequests++;
        const tileImg = new Image();
        tileImg.crossOrigin = "anonymous";
        tileImg.src = this.getTileUrl(item.tx, item.ty, item.z);
        tileImg.onload = () => {
          this.activeTileRequests = Math.max(0, this.activeTileRequests - 1);
          this.loadingTiles.delete(item.key);
          this.failedTiles.delete(item.key);

          if (this.tileCache.size > this.maxTileCache) {
            let count = 0;
            for (const k of this.tileCache.keys()) {
              this.tileCache.delete(k);
              if (++count >= 25) break;
            }
          }
          this.tileCache.set(item.key, tileImg);
          this.scheduleTileRender();
        };
        tileImg.onerror = () => {
          this.activeTileRequests = Math.max(0, this.activeTileRequests - 1);
          this.loadingTiles.delete(item.key);
          this.failedTiles.set(item.key, performance.now());
        };
      }
    }
  }

  // Açılışta Türkiye Uydu Karolarını Önceden Yükleme (Kare Kare Açılmayı ve Boşluğu Önler)
  preloadTurkeyTiles() {
    // Zoom 5 seviyesindeki 9 temel Türkiye karosu (tüm ülkeyi tek parça örter)
    const z = 5;
    for (let tx = 18; tx <= 20; tx++) {
      for (let ty = 11; ty <= 13; ty++) {
        const key = `${this.satelliteProvider}_${z}_${tx}_${ty}`;
        if (this.tileCache.has(key) || this.loadingTiles.has(key)) continue;

        this.loadingTiles.add(key);
        const tileImg = new Image();
        tileImg.crossOrigin = "anonymous";
        tileImg.src = this.getTileUrl(tx, ty, z);
        tileImg.onload = () => {
          this.tileCache.set(key, tileImg);
          this.loadingTiles.delete(key);
          this.scheduleTileRender();
        };
        tileImg.onerror = () => {
          this.loadingTiles.delete(key);
        };
      }
    }
  }

  // Export CAD polygons and points to Google Earth KML
  exportKML() {
    if (this.projection === "NONE") {
      alert("KML dışa aktarmak için lütfen önce bir Projeksiyon (örn: ITRF96 / TM33) seçin.");
      return null;
    }
    const polygons = this.entities.filter(e => e.kind === "Polygon" && e.points && e.points.length >= 3);
    const points = this.entities.filter(e => (e.kind === "Point" || (e.points && e.points.length === 1)));

    const escapeXml = (str) => String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');

    let kml = `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2">\n  <Document>\n    <name>EsoCAD_Proje_KML</name>\n`;
    kml += `    <Style id="polyStyle"><LineStyle><color>ff00ffff</color><width>2</width></LineStyle><PolyStyle><color>4d00ffff</color></PolyStyle></Style>\n`;
    kml += `    <Folder><name>Parseller (Alanlar)</name>\n`;

    for (let i = 0; i < polygons.length; i++) {
      const poly = polygons[i];
      let coords = "";
      for (const pt of poly.points) {
        const wgs = this.toWgs84(pt.x, pt.y);
        if (wgs) coords += `${wgs.lon.toFixed(7)},${wgs.lat.toFixed(7)},0 `;
      }
      const firstWgs = this.toWgs84(poly.points[0].x, poly.points[0].y);
      if (firstWgs) coords += `${firstWgs.lon.toFixed(7)},${firstWgs.lat.toFixed(7)},0`;

      const pName = escapeXml(poly.text || `Parsel ${i + 1}`);
      kml += `      <Placemark><name>${pName}</name><styleUrl>#polyStyle</styleUrl><Polygon><outerBoundaryIs><LinearRing><coordinates>${coords}</coordinates></LinearRing></outerBoundaryIs></Polygon></Placemark>\n`;
    }

    kml += `    </Folder>\n    <Folder><name>Noktalar</name>\n`;
    for (const pt of points) {
      const p = pt.points[0];
      const wgs = this.toWgs84(p.x, p.y);
      if (wgs) {
        const pName = escapeXml(pt.text || `Nokta`);
        kml += `      <Placemark><name>${pName}</name><Point><coordinates>${wgs.lon.toFixed(7)},${wgs.lat.toFixed(7)},0</coordinates></Point></Placemark>\n`;
      }
    }
    kml += `    </Folder>\n  </Document>\n</kml>`;
    return kml;
  }

  // Export to GeoJSON FeatureCollection
  exportGeoJSON() {
    if (this.projection === "NONE") {
      alert("GeoJSON dışa aktarmak için lütfen önce bir Projeksiyon (örn: ITRF96 / TM33) seçin.");
      return null;
    }
    const features = [];
    for (const e of this.entities) {
      if (e.kind === "Polygon" && e.points && e.points.length >= 3) {
        const ring = [];
        for (const pt of e.points) {
          const w = this.toWgs84(pt.x, pt.y);
          if (w) ring.push([Number(w.lon.toFixed(7)), Number(w.lat.toFixed(7))]);
        }
        if (ring.length >= 3) {
          ring.push([...ring[0]]);
          features.push({
            type: "Feature",
            properties: { kind: e.kind, layer: this.layerName(e.layer), name: e.text || "" },
            geometry: { type: "Polygon", coordinates: [ring] }
          });
        }
      } else if (e.kind === "Point" || (e.points && e.points.length === 1)) {
        const p = e.points[0];
        const w = this.toWgs84(p.x, p.y);
        if (w) {
          features.push({
            type: "Feature",
            properties: { kind: "Point", layer: this.layerName(e.layer), name: e.text || "" },
            geometry: { type: "Point", coordinates: [Number(w.lon.toFixed(7)), Number(w.lat.toFixed(7))] }
          });
        }
      }
    }
    return JSON.stringify({ type: "FeatureCollection", features }, null, 2);
  }

  // TKGM MEGSİS Parsel Verisini CAD Çizimine Ekleme ve Odaklanma Motoru
  addTkgmParcel(geojsonData, focus = true) {
    if (!geojsonData) return { success: false, error: "Geçersiz parsel verisi" };

    let feature = null;
    if (geojsonData.type === "Feature") feature = geojsonData;
    else if (geojsonData.features && geojsonData.features.length > 0) feature = geojsonData.features[0];

    if (!feature || !feature.geometry || !feature.geometry.coordinates) {
      return { success: false, error: "Parsel geometrisi bulunamadı" };
    }

    const props = feature.properties || {};
    let ring = feature.geometry.coordinates;
    while (Array.isArray(ring) && ring.length > 0 && Array.isArray(ring[0]) && typeof ring[0][0] !== 'number') {
      ring = ring[0];
    }

    if (!Array.isArray(ring) || ring.length < 3) {
      return { success: false, error: "Geçerli bir parsel poligonu bulunamadı" };
    }

    const flatCoords = ring; // Array of [lon, lat]

    // Ortalama boylamdan Türkiye 3° ITRF96 Dilimini tespit et
    let lonSum = 0;
    flatCoords.forEach(p => { lonSum += p[0]; });
    const avgLon = lonSum / flatCoords.length;

    const zones = [27, 30, 33, 36, 39, 42, 45];
    const cm = zones.reduce((prev, curr) => Math.abs(curr - avgLon) < Math.abs(prev - avgLon) ? curr : prev);
    const targetProjCode = `ITRF${cm}`;

    // Eğer projeksiyon seçilmemişse (veya odaklanma istendiyse ve çizim boşsa) parselin gerçek 3° dilimine geç
    if (this.projection === "NONE" || (focus && this.entities.length === 0)) {
      this.projection = targetProjCode;
      if (!this.satelliteEnabled) {
        this.satelliteEnabled = true;
      }
    }

    this.ensureProjDefs();
    const projEpsg = this.getProjEpsg() || 'EPSG:7935';

    // WGS84 (Lon, Lat) -> CAD Koordinatlarına Dönüştür (CAD: Y = Easting, X = Northing)
    const cadPoints = [];
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let sumX = 0, sumY = 0;

    flatCoords.forEach(p => {
      // proj4('EPSG:4326', targetEpsg, [lon, lat]) -> [easting, northing]
      let pr = null;
      try {
        pr = window.proj4('EPSG:4326', projEpsg, [p[0], p[1]]);
      } catch (e) {
        // Fallback custom proj4 def
        const fallbackDef = `+proj=tmerc +lat_0=0 +lon_0=${cm} +k=1 +x_0=500000 +y_0=0 +ellps=GRS80 +units=m +no_defs`;
        pr = window.proj4('EPSG:4326', fallbackDef, [p[0], p[1]]);
      }

      if (pr) {
        const pt = { x: pr[0], y: pr[1] };
        cadPoints.push(pt);
        if (pt.x < minX) minX = pt.x;
        if (pt.x > maxX) maxX = pt.x;
        if (pt.y < minY) minY = pt.y;
        if (pt.y > maxY) maxY = pt.y;
        sumX += pt.x;
        sumY += pt.y;
      }
    });

    if (cadPoints.length < 3) {
      return { success: false, error: "Koordinat dönüşümü başarısız oldu" };
    }

    // TKGM Tabakası Bul veya Oluştur (Ekranda kolay seçilebilir canlı kırmızı)
    let tkgmLayerIdx = this.layers.findIndex(l => l && l.toUpperCase().includes("TKGM"));
    if (tkgmLayerIdx < 0) {
      tkgmLayerIdx = this.layers.length;
      this.layers.push("TKGM_PARSEL");
      this.layerColors.push("#ef4444"); // Canlı Kırmızı
      if (this.layerWidths) this.layerWidths[tkgmLayerIdx] = 0.45;
    } else if (!this.layerColors[tkgmLayerIdx] || this.layerColors[tkgmLayerIdx] === "#ea580c") {
      this.layerColors[tkgmLayerIdx] = "#ef4444";
    }

    // Tabakayı görünür yap
    this.hidden.delete(tkgmLayerIdx);

    const adaNo = props.adaNo || props.ada || '';
    const parselNo = props.parselNo || props.parsel || '';
    const labelTitle = `Ada: ${adaNo}  Parsel: ${parselNo}`;
    const subTitle = props.alan ? `${props.alan} m²` : (props.nitelik || '');
    const parcelId = props.id || `${props.ilceAd || ''}_${props.mahalleAd || ''}_${adaNo}_${parselNo}`.replace(/\s+/g, '_');

    // Eğer daha önce bu parsel eklenmişse eskilerini temizle
    this.removeTkgmParcel(parcelId);

    // Parsel içinde taşmadan oturacak görsel merkez ve kullanılabilir en/boy (m) hesabı
    const labelFit = this.computeParcelLabelBox(cadPoints);
    const dynamicTextHeight = Math.max(0.8, Math.min(18.0, Math.min(labelFit.innerW * 0.16, labelFit.innerH * 0.28)));

    // 1. Parsel Poligonu
    const polygonEntity = {
      kind: "Polygon",
      layer: tkgmLayerIdx,
      points: cadPoints,
      text: `${adaNo}/${parselNo}`,
      tkgmId: parcelId,
      tkgmProps: props
    };

    this.entities.push(polygonEntity);

    // 2. Köşe Noktaları (Point)
    for (let i = 0; i < cadPoints.length; i++) {
      const pt = cadPoints[i];
      this.entities.push({
        kind: "Point",
        layer: tkgmLayerIdx,
        points: [{ x: pt.x, y: pt.y }],
        text: `P${i + 1}`,
        tkgmId: parcelId
      });
    }

    // 3. Merkez Yazı (Text) - Parsel içine oranlı sığar, asla dışarı taşmaz
    const cx = labelFit.cx;
    const cy = labelFit.cy;
    const compactLabel = subTitle ? `${adaNo}/${parselNo}\n${subTitle}` : `${adaNo}/${parselNo}`;
    this.entities.push({
      kind: "Text",
      layer: tkgmLayerIdx,
      points: [{ x: cx, y: cy }],
      text: compactLabel,
      textHeight: dynamicTextHeight,
      fitBoxW: labelFit.innerW * 0.80,
      fitBoxH: labelFit.innerH * 0.72,
      isTkgmParcelLabel: true,
      rotation: 0,
      align: 1, // center
      tkgmId: parcelId
    });

    // Spatial index sınırları değişmeden önceki gerçek dünya kamerasını sakla (odaklanırken zıplamayı önler)
    const prevCenter = this.worldAt(this.width / 2.0, this.height / 2.0);
    const prevPxPerMeter = this.bs() * this.zoom;

    // Spatial Grid ve Meta İndeksini Yeniden Oluştur
    this.rebuildSpatialIndex();

    if (prevCenter && prevPxPerMeter > 0) {
      const newBs = Math.max(1e-9, this.bs());
      const newCx = (this.minX + this.maxX) / 2.0;
      const newCy = (this.minY + this.maxY) / 2.0;
      this.zoom = Math.max(0.01, Math.min(this.maxZoom, prevPxPerMeter / newBs));
      this.ox = -((prevCenter.x - newCx) * prevPxPerMeter);
      this.oy = ((prevCenter.y - newCy) * prevPxPerMeter);
    }

    // Seçili obje olarak işaretle
    this.selected = polygonEntity;
    this.emitSelectionInfo(polygonEntity);

    if (focus) {
      // Parselin üzerine çevresiyle birlikte okunaklı odaklan ve Radar Reticle Beacon'ı başlat
      const padX = Math.max((maxX - minX) * 0.12, Math.max(0, (16 - (maxX - minX)) / 2));
      const padY = Math.max((maxY - minY) * 0.12, Math.max(0, (16 - (maxY - minY)) / 2));
      this.zoomToBounds(minX - padX, maxX + padX, minY - padY, maxY + padY, true);

      this.activeBeacon = {
        x: cx,
        y: cy,
        label: `${labelTitle}`,
        startTime: performance.now(),
        duration: 4000
      };
    } else {
      // Kamera kaymadan sadece parsel üzerinde kısa vurgu radarı göster
      this.activeBeacon = {
        x: cx,
        y: cy,
        label: `${labelTitle}`,
        startTime: performance.now(),
        duration: 2200
      };
    }

    this.requestRender();

    return {
      success: true,
      id: parcelId,
      props,
      cm,
      targetProjCode,
      area: this.calcArea(cadPoints),
      perimeter: this.calcPerimeter(cadPoints),
      cx, cy,
      pointsCount: cadPoints.length,
      geojsonData: feature
    };
  }

  // Haritadan belirli bir TKGM parselini silme
  // Poligonun görsel iç merkezini ve o noktadaki yatay/dikey iç genişliğini hesapla (taşmayan etiket için)
  computeParcelLabelBox(pts) {
    if (!pts || pts.length < 3) {
      const p = (pts && pts[0]) || { x: 0, y: 0 };
      return { cx: p.x, cy: p.y, innerW: 10, innerH: 10 };
    }
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    let a2 = 0, cSumX = 0, cSumY = 0;
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p0 = pts[i];
      const p1 = pts[(i + 1) % n];
      if (p0.x < minX) minX = p0.x;
      if (p0.x > maxX) maxX = p0.x;
      if (p0.y < minY) minY = p0.y;
      if (p0.y > maxY) maxY = p0.y;
      const cr = p0.x * p1.y - p1.x * p0.y;
      a2 += cr;
      cSumX += (p0.x + p1.x) * cr;
      cSumY += (p0.y + p1.y) * cr;
    }

    const bboxW = Math.max(0.1, maxX - minX);
    const bboxH = Math.max(0.1, maxY - minY);

    const isInside = (px, py) => {
      let inside = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const xi = pts[i].x, yi = pts[i].y;
        const xj = pts[j].x, yj = pts[j].y;
        if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi)) {
          inside = !inside;
        }
      }
      return inside;
    };

    const spanAt = (px, py) => {
      let leftX = -Infinity, rightX = Infinity;
      let botY = -Infinity, topY = Infinity;
      for (let i = 0; i < n; i++) {
        const a = pts[i], b = pts[(i + 1) % n];
        // Yatay kesim (y = py)
        if ((a.y <= py && b.y > py) || (b.y <= py && a.y > py)) {
          const ix = a.x + ((py - a.y) / (b.y - a.y)) * (b.x - a.x);
          if (ix <= px && ix > leftX) leftX = ix;
          if (ix >= px && ix < rightX) rightX = ix;
        }
        // Dikey kesim (x = px)
        if ((a.x <= px && b.x > px) || (b.x <= px && a.x > px)) {
          const iy = a.y + ((px - a.x) / (b.x - a.x)) * (b.y - a.y);
          if (iy <= py && iy > botY) botY = iy;
          if (iy >= py && iy < topY) topY = iy;
        }
      }
      const w = (Number.isFinite(leftX) && Number.isFinite(rightX)) ? Math.max(0, rightX - leftX) : 0;
      const h = (Number.isFinite(botY) && Number.isFinite(topY)) ? Math.max(0, topY - botY) : 0;
      return { w, h, midX: Number.isFinite(leftX) && Number.isFinite(rightX) ? (leftX + rightX) / 2 : px, midY: Number.isFinite(botY) && Number.isFinite(topY) ? (botY + topY) / 2 : py };
    };

    let cx = Math.abs(a2) > 1e-6 ? cSumX / (3 * a2) : (minX + maxX) / 2;
    let cy = Math.abs(a2) > 1e-6 ? cSumY / (3 * a2) : (minY + maxY) / 2;

    if (!isInside(cx, cy)) {
      // İçbükey (L / C şekilli) parsellerde kesinlikle parsel içinde kalan en geniş alanı bul
      let bestScore = -1;
      for (let gx = 1; gx <= 7; gx++) {
        for (let gy = 1; gy <= 7; gy++) {
          const tx = minX + (bboxW * gx) / 8;
          const ty = minY + (bboxH * gy) / 8;
          if (!isInside(tx, ty)) continue;
          const sp = spanAt(tx, ty);
          const sc = Math.min(sp.w, sp.h) * Math.sqrt(Math.max(0.01, sp.w * sp.h));
          if (sc > bestScore) {
            bestScore = sc;
            // Yatay ve dikey ortayı sadece nokta hâlâ poligon içinde kalıyorsa uygula
            const candX = isInside(sp.midX, ty) ? sp.midX : tx;
            const candY = isInside(candX, sp.midY) ? sp.midY : ty;
            cx = candX;
            cy = candY;
          }
        }
      }
    }

    const spCenter = spanAt(cx, cy);
    const finalX = isInside(spCenter.midX, cy) ? spCenter.midX : cx;
    const finalY = isInside(finalX, spCenter.midY) ? spCenter.midY : cy;
    const spFinal = spanAt(finalX, finalY);

    // Etiket bandının üst/alt çeyreğinde daralan köşeleri hesaba kat
    let safeW = spFinal.w > 0 ? spFinal.w : bboxW * 0.6;
    const safeH = spFinal.h > 0 ? spFinal.h : bboxH * 0.6;
    const offY = safeH * 0.2;
    if (offY > 0.05) {
      const spUp = spanAt(finalX, finalY + offY);
      const spDn = spanAt(finalX, finalY - offY);
      if (spUp.w > 0) safeW = Math.min(safeW, spUp.w);
      if (spDn.w > 0) safeW = Math.min(safeW, spDn.w);
    }

    return {
      cx: finalX,
      cy: finalY,
      innerW: Math.max(0.5, safeW),
      innerH: Math.max(0.5, safeH)
    };
  }

  removeTkgmParcel(parcelId) {
    if (parcelId == null || parcelId === '') return false;
    const sid = String(parcelId);
    const beforeCount = this.entities.length;
    this.entities = this.entities.filter(e => e.tkgmId == null || String(e.tkgmId) !== sid);
    if (this.entities.length !== beforeCount) {
      if (this.selected && this.selected.tkgmId != null && String(this.selected.tkgmId) === sid) {
        this.selected = null;
      }
      this.rebuildSpatialIndex();
      this.requestRender();
      return true;
    }
    return false;
  }

  // Haritadaki belirli bir TKGM parseline odaklanma
  zoomToTkgmParcel(parcelId, fallbackRecord = null) {
    const sid = parcelId != null ? String(parcelId) : '';
    let poly = this.entities.find(e => e.kind === "Polygon" && e.tkgmId != null && String(e.tkgmId) === sid);

    // ID formatı (sayı/metin) veya eski kayıttan dolayı bulunamazsa Ada/Parsel metniyle dene
    if (!poly && fallbackRecord && fallbackRecord.adaNo != null && fallbackRecord.parselNo != null) {
      const targetText = `${fallbackRecord.adaNo}/${fallbackRecord.parselNo}`;
      poly = this.entities.find(e => e.kind === "Polygon" && e.tkgmId && e.text === targetText);
    }

    if (!poly || !poly.points || poly.points.length < 3) return false;

    // TKGM tabakası gizliyse otomatik görünür yap ki odaklanılan parsel ekranda görünsün
    if (typeof poly.layer === 'number' && this.hidden.has(poly.layer)) {
      this.hidden.delete(poly.layer);
    }

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of poly.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }

    // Çok küçük (ör. 3-5m) parsellerde aşırı zoom yerine çevresiyle birlikte okunaklı odaklanma
    const padX = Math.max((maxX - minX) * 0.12, Math.max(0, (16 - (maxX - minX)) / 2));
    const padY = Math.max((maxY - minY) * 0.12, Math.max(0, (16 - (maxY - minY)) / 2));

    const labelFit = this.computeParcelLabelBox(poly.points);
    const cx = labelFit ? labelFit.cx : (minX + maxX) / 2.0;
    const cy = labelFit ? labelFit.cy : (minY + maxY) / 2.0;

    // Parseli seçili olarak vurgula
    this.selected = poly;
    this.emitSelectionInfo(poly);

    this.zoomToBounds(minX - padX, maxX + padX, minY - padY, maxY + padY, true);
    this.activeBeacon = {
      x: cx,
      y: cy,
      label: poly.text || "Parsel",
      startTime: performance.now(),
      duration: 3800
    };
    this.requestRender();
    return true;
  }

  requestRender() {
    if (!this.renderRequested) {
      this.renderRequested = true;
      requestAnimationFrame(() => {
        this.renderRequested = false;
        this.render();
      });
    }
  }

  render() {
    const ctx = this.ctx;
    ctx.fillStyle = this.satelliteEnabled ? "#0a0c10" : (this.theme === "light" ? "#ffffff" : "#15181e");
    ctx.fillRect(0, 0, this.width, this.height);

    // 1. Draw Satellite imagery if enabled
    if (this.satelliteEnabled && this.projection !== "NONE") {
      this.drawSatelliteTiles(ctx);
    }

    // 1.5 Draw Metric Coordinate Grid if enabled
    if (this.showGrid) {
      this.drawCoordinateGrid(ctx);
    }

    if (this.entities.length > 0) {
      const fastFrame = this.isDragging || this.performanceMode;
    const detail = !fastFrame && this.zoom >= 0.55;
    const labels = this.showAreas && !fastFrame && this.zoom >= 0.8;
    const allowText = this.showAreas && !this.isDragging && (!this.performanceMode || this.zoom >= 1.0);
    const allowPointNames = this.showPointNames && !this.isDragging && this.zoom >= 0.5;
    const allowFill = !this.isDragging && (!this.performanceMode || this.zoom >= 2.0);

    const batchedPaths = new Map();
    const textsToDraw = [];
    const pointNamesToDraw = [];

    // Ultra-fast Viewport Bounding Box Culling in World Space
    const vMin = this.worldAt(-80, this.height + 80);
    const vMax = this.worldAt(this.width + 80, -80);
    const vpMinX = Math.min(vMin.x, vMax.x);
    const vpMaxX = Math.max(vMin.x, vMax.x);
    const vpMinY = Math.min(vMin.y, vMax.y);
    const vpMaxY = Math.max(vMin.y, vMax.y);

    const pxPerMeter = this.bs() * this.zoom;
    const pointDotsByColor = new Map();
    const pointCrossByColor = new Map();
    const taramaLayerCache = new Map();
    const isTaramaLayer = (layerIdx) => {
      if (taramaLayerCache.has(layerIdx)) return taramaLayerCache.get(layerIdx);
      const ln = (this.layers && this.layers[layerIdx]) ? this.layers[layerIdx].toUpperCase() : '';
      const res = ln.startsWith('TR_') || ln.includes('TARAMA');
      taramaLayerCache.set(layerIdx, res);
      return res;
    };

    for (let mi = 0; mi < this.meta.length; mi++) {
      const m = this.meta[mi];
      const e = m.e;
      if (this.hidden.has(e.layer) || !e.points || e.points.length === 0) continue;

      // Fast AABB intersection rejection
      if (m.maxX < vpMinX || m.minX > vpMaxX || m.maxY < vpMinY || m.minY > vpMaxY) continue;

      const strokeColor = this.color(e.layer);
      const baseLw = this.performanceMode ? 1.0 : 1.4;
      const entLw = this.lineWidthForLayer(e.layer, baseLw, e);
      const entDash = this.dashForEntity(e);

      switch (e.kind) {
        case "Polygon": {
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = entLw;
          if (entDash) ctx.setLineDash(entDash);
          const polyPath = new Path2D();
          polyPath.moveTo(this.sx(e.points[0].x, e.points[0].y), this.sy(e.points[0].x, e.points[0].y));
          for (let i = 1; i < e.points.length; i++) {
            polyPath.lineTo(this.sx(e.points[i].x, e.points[i].y), this.sy(e.points[i].x, e.points[i].y));
          }
          polyPath.closePath();

          if (allowFill && this.fillMode === this.FillMode.SOLID) {
            ctx.fillStyle = strokeColor;
            ctx.globalAlpha = 0.22;
            ctx.fill(polyPath);
            ctx.globalAlpha = 1.0;
          } else if (allowFill && this.fillMode === this.FillMode.HATCH) {
            ctx.save();
            ctx.clip(polyPath);
            ctx.setLineDash([]);
            ctx.strokeStyle = "rgba(255, 190, 70, 0.4)";
            ctx.lineWidth = 1;
            const step = 18;
            ctx.beginPath();
            for (let x = -this.height; x < this.width + this.height; x += step) {
              ctx.moveTo(x, 0);
              ctx.lineTo(x + this.height, this.height);
            }
            ctx.stroke();
            ctx.restore();
          }
          ctx.stroke(polyPath);
          if (entDash) ctx.setLineDash([]);

          // TKGM parsellerinin kendi parsel içine oranlı sığan tek etiketi (isTkgmParcelLabel) olduğundan çift yazı çizme
          if (labels && !e.tkgmId && !this.hiddenTextLayers.has(e.layer) && m.area > 0.01) {
            const cx = this.sx(m.cx, m.cy);
            const cy = this.sy(m.cx, m.cy);
            ctx.save();
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";

            const isLight = (this.theme === "light" && !this.satelliteEnabled);
            if (e.text && e.text.trim()) {
              // Parsel Numarası (Üstte) + Alan Bilgisi (Altta)
              ctx.font = "bold 12px 'Segoe UI', Arial, sans-serif";
              ctx.strokeStyle = isLight ? "rgba(255, 255, 255, 0.95)" : "rgba(0, 0, 0, 0.92)";
              ctx.lineWidth = 3.0;
              ctx.strokeText(e.text, cx, cy - 7);
              ctx.fillStyle = isLight ? "#ea580c" : "#ffdd57"; // Açık temada CAD Turuncu, koyu temada altın sarısı
              ctx.fillText(e.text, cx, cy - 7);

              ctx.font = "11px monospace";
              ctx.strokeText(`${m.area.toFixed(2)} m²`, cx, cy + 7);
              ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
              ctx.fillText(`${m.area.toFixed(2)} m²`, cx, cy + 7);
            } else {
              ctx.font = "11px monospace";
              ctx.strokeStyle = isLight ? "rgba(255, 255, 255, 0.95)" : "rgba(0, 0, 0, 0.92)";
              ctx.lineWidth = 3.0;
              ctx.strokeText(`${m.area.toFixed(2)} m²`, cx, cy);
              ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
              ctx.fillText(`${m.area.toFixed(2)} m²`, cx, cy);
            }
            ctx.restore();
          }
          break;
        }

        case "Circle": {
          const p = e.points[0];
          const cx = this.sx(p.x, p.y);
          const cy = this.sy(p.x, p.y);
          const r = e.radius * this.bs() * this.zoom;
          if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(r) || r <= 0 || r > 500000) break;
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = entLw;
          if (entDash) ctx.setLineDash(entDash);
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(1, r), 0, Math.PI * 2);
          ctx.stroke();
          if (entDash) ctx.setLineDash([]);
          break;
        }

        case "Arc": {
          const p = e.points[0];
          const cx = this.sx(p.x, p.y);
          const cy = this.sy(p.x, p.y);
          const r = e.radius * this.bs() * this.zoom;
          if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(r) || r <= 0 || r > 500000) break;
          ctx.strokeStyle = strokeColor;
          ctx.lineWidth = entLw;
          if (entDash) ctx.setLineDash(entDash);
          ctx.beginPath();
          // NCZ yay açıları +X ekseninden radyan cinsindedir.
          // Canvas Y ekseni ters (aşağı doğru) olduğu için açı -angle ve anticlockwise=true olarak çizilir.
          ctx.arc(cx, cy, Math.max(1, r), -e.startAngle, -e.endAngle, true);
          ctx.stroke();
          if (entDash) ctx.setLineDash([]);
          break;
        }

        case "Text": {
          if ((allowText || e.isTkgmParcelLabel) && !this.hiddenTextLayers.has(e.layer) && e.text && e.text.trim()) {
            textsToDraw.push({ e, strokeColor });
          }
          break;
        }

        case "Symbol": {
          if (this.isDragging) continue;
          const p = e.points[0];
          const x = this.sx(p.x, p.y);
          const y = this.sy(p.x, p.y);
          const r = Math.min(18, Math.max(1.5, (e.textHeight || 2.0) * pxPerMeter * 0.4));
          if (r < 2.4) {
            let dp = pointDotsByColor.get(strokeColor);
            if (!dp) { dp = new Path2D(); pointDotsByColor.set(strokeColor, dp); }
            dp.rect(x - 1, y - 1, 2, 2);
            break;
          }
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate((-e.rotation * Math.PI) / 180);
          ctx.strokeStyle = strokeColor;
          ctx.fillStyle = strokeColor;
          ctx.lineWidth = r < 5 ? 1.0 : 1.3;

          const code = (e.symbolCode || 0) % 10;
          switch (code) {
            case 0: { // 0: Genel / Poligon Çaprazlı Daire
              ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
              ctx.beginPath(); ctx.moveTo(-r, 0); ctx.lineTo(r, 0); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.stroke();
              ctx.beginPath(); ctx.arc(0, 0, 1.5, 0, Math.PI * 2); ctx.fill();
              break;
            }
            case 1: { // 1: Nirengi Noktası (Eşkenar Üçgen ve Merkez Nokta)
              ctx.beginPath();
              ctx.moveTo(0, -r * 1.15);
              ctx.lineTo(r, r * 0.7);
              ctx.lineTo(-r, r * 0.7);
              ctx.closePath();
              ctx.stroke();
              ctx.beginPath(); ctx.arc(0, 0, 1.8, 0, Math.PI * 2); ctx.fill();
              break;
            }
            case 2: { // 2: Nivelman / RS Kot Taşı (Üçgen ve Yatay Zemin)
              ctx.beginPath();
              ctx.moveTo(0, -r);
              ctx.lineTo(r * 0.8, r * 0.6);
              ctx.lineTo(-r * 0.8, r * 0.6);
              ctx.closePath();
              ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(-r * 1.1, r * 0.6);
              ctx.lineTo(r * 1.1, r * 0.6);
              ctx.moveTo(-r * 0.7, r * 0.85);
              ctx.lineTo(r * 0.7, r * 0.85);
              ctx.stroke();
              break;
            }
            case 3: { // 3: Elektrik Direği (Daire ve Çapraz Çubuklar)
              ctx.beginPath(); ctx.arc(0, 0, r * 0.6, 0, Math.PI * 2); ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(-r, 0); ctx.lineTo(r, 0);
              ctx.moveTo(0, -r); ctx.lineTo(0, r);
              ctx.moveTo(-r * 0.7, -r * 0.7); ctx.lineTo(r * 0.7, r * 0.7);
              ctx.moveTo(r * 0.7, -r * 0.7); ctx.lineTo(-r * 0.7, r * 0.7);
              ctx.stroke();
              break;
            }
            case 4: { // 4: Ağaç / Yeşil Alan
              ctx.beginPath(); ctx.arc(0, -r * 0.2, r * 0.75, 0, Math.PI * 2); ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(0, r * 0.55); ctx.lineTo(0, r * 1.1);
              ctx.moveTo(-r * 0.4, 0); ctx.lineTo(r * 0.4, 0);
              ctx.stroke();
              break;
            }
            case 5: { // 5: Kuyu / Sarnıç (Eşmerkezli Çift Halka)
              ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
              ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2); ctx.stroke();
              break;
            }
            case 6: { // 6: Rögar / Muayene Bacası (Kare + İç Çember)
              ctx.strokeRect(-r * 0.85, -r * 0.85, r * 1.7, r * 1.7);
              ctx.beginPath(); ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2); ctx.stroke();
              break;
            }
            case 7: { // 7: Vana / Yangın Hidrantı (Kum Saati / Papyon ⧓)
              ctx.beginPath();
              ctx.moveTo(-r, -r * 0.7); ctx.lineTo(r, r * 0.7); ctx.lineTo(-r, r * 0.7); ctx.lineTo(r, -r * 0.7);
              ctx.closePath();
              ctx.stroke();
              break;
            }
            case 8: { // 8: Kuzey Oku (Yön İbresi)
              ctx.beginPath();
              ctx.moveTo(0, -r * 1.2); ctx.lineTo(r * 0.5, r * 0.8); ctx.lineTo(0, r * 0.3);
              ctx.closePath();
              ctx.fill();
              ctx.beginPath();
              ctx.moveTo(0, -r * 1.2); ctx.lineTo(-r * 0.5, r * 0.8); ctx.lineTo(0, r * 0.3);
              ctx.closePath();
              ctx.stroke();
              break;
            }
            case 9: { // 9: Sınır / Taşınmaz Köşe Taşı (Dolu Çekirdekli Çift Kare)
              ctx.strokeRect(-r * 0.8, -r * 0.8, r * 1.6, r * 1.6);
              ctx.fillRect(-r * 0.3, -r * 0.3, r * 0.6, r * 0.6);
              break;
            }
          }
          ctx.restore();
          break;
        }

        default: { // Line / Polyline / Point
          if (e.points.length === 1) {
            const p = e.points[0];
            const x = this.sx(p.x, p.y);
            const y = this.sy(p.x, p.y);

            // Netcad stili sade & keskin nokta / balastro çizimi (Balastro kapalıysa gizlenir)
            const tarama = isTaramaLayer(e.layer);
            const balastroOn = this.showBalastro && !this.hiddenBalastroLayers.has(e.layer);
            if (balastroOn) {
              if (tarama || (pxPerMeter < 0.9 && !this.showPoints)) {
                let dp = pointDotsByColor.get(strokeColor);
                if (!dp) { dp = new Path2D(); pointDotsByColor.set(strokeColor, dp); }
                const sz = tarama ? 1.5 : 2.0;
                dp.rect(x - sz / 2, y - sz / 2, sz, sz);
              } else {
                const arm = (pxPerMeter >= 3.5 || this.showPoints) ? 3.2 : 2.2;
                let cp = pointCrossByColor.get(strokeColor);
                if (!cp) { cp = new Path2D(); pointCrossByColor.set(strokeColor, cp); }
                cp.moveTo(x - arm, y);
                cp.lineTo(x + arm, y);
                cp.moveTo(x, y - arm);
                cp.lineTo(x, y + arm);

                let dp = pointDotsByColor.get(strokeColor);
                if (!dp) { dp = new Path2D(); pointDotsByColor.set(strokeColor, dp); }
                dp.rect(x - 1, y - 1, 2, 2);
              }
            }

            // Nokta adlarını topla (tarama noktaları hariç; çakışma filtresi aşağıda uygulanır)
            if (!tarama && allowPointNames && !this.hiddenPointNameLayers.has(e.layer) && e.text && e.text.trim()) {
              pointNamesToDraw.push({
                x, y,
                text: e.text.trim(),
                color: strokeColor,
                z: (this.showElevations && !this.hiddenTextLayers.has(e.layer) && p.z && p.z !== 0) ? p.z : null
              });
            } else if (!tarama && this.showElevations && !this.hiddenPointNameLayers.has(e.layer) && !this.hiddenTextLayers.has(e.layer) && p.z && p.z !== 0 && pxPerMeter >= 1.2) {
              pointNamesToDraw.push({
                x, y,
                text: '',
                color: strokeColor,
                z: p.z
              });
            }
          } else {
            const lwKey = entLw.toFixed(1);
            const dashKey = entDash ? entDash.join(',') : '';
            const batchKey = `${strokeColor}|${lwKey}|${dashKey}`;
            let bucket = batchedPaths.get(batchKey);
            if (!bucket) {
              bucket = { color: strokeColor, lineWidth: entLw, dash: entDash, path: new Path2D() };
              batchedPaths.set(batchKey, bucket);
            }
            const pth = bucket.path;
            pth.moveTo(this.sx(e.points[0].x, e.points[0].y), this.sy(e.points[0].x, e.points[0].y));
            for (let i = 1; i < e.points.length; i++) {
              pth.lineTo(this.sx(e.points[i].x, e.points[i].y), this.sy(e.points[i].x, e.points[i].y));
            }
          }
        }
      }

      if (this.showPoints && detail && e.kind !== "Text" && e.kind !== "Point" && e.points.length < 500) {
        let dp = pointDotsByColor.get(strokeColor);
        if (!dp) { dp = new Path2D(); pointDotsByColor.set(strokeColor, dp); }
        for (let i = 0; i < e.points.length; i++) {
          const pt = e.points[i];
          const vx = this.sx(pt.x, pt.y);
          const vy = this.sy(pt.x, pt.y);
          dp.rect(vx - 1.5, vy - 1.5, 3, 3);
        }
      }
    }

    // Render batched lines (renk + kalem kalınlığı + kesikli çizgi stili gruplu)
    for (const bucket of batchedPaths.values()) {
      ctx.strokeStyle = bucket.color;
      ctx.lineWidth = bucket.lineWidth;
      if (bucket.dash) ctx.setLineDash(bucket.dash);
      ctx.stroke(bucket.path);
      if (bucket.dash) ctx.setLineDash([]);
    }

    // Render batched crisp Netcad points (artı işaretleri ve sade noktalar)
    if (pointCrossByColor.size > 0) {
      ctx.lineWidth = 1.0;
      for (const [clr, pth] of pointCrossByColor.entries()) {
        ctx.strokeStyle = clr;
        ctx.stroke(pth);
      }
    }
    if (pointDotsByColor.size > 0) {
      for (const [clr, pth] of pointDotsByColor.entries()) {
        ctx.fillStyle = clr;
        ctx.fill(pth);
      }
    }

    // Render Drawing Texts (Yazıların Asla Kaybolmaması İçin Sağlamlaştırıldı)
    if (textsToDraw.length > 0) {
      for (let i = 0; i < textsToDraw.length; i++) {
        const { e, strokeColor } = textsToDraw[i];
        const p = e.points[0];
        const x = this.sx(p.x, p.y);
        const y = this.sy(p.x, p.y);

        if (x < -100 || x > this.width + 100 || y < -100 || y > this.height + 100) continue;

        const lines = (e.text || "").split('\n');
        const textH = (typeof e.textHeight === "number" && !isNaN(e.textHeight) && e.textHeight > 0) ? e.textHeight : 3.0;
        let fontSize;

        if (e.fitBoxW > 0 && e.fitBoxH > 0) {
          // Sorgulanan parsel yazısını kendi parsel sınırları içine milimetrik sığdır (asla taşmaz)
          const availW = e.fitBoxW * pxPerMeter;
          const availH = e.fitBoxH * pxPerMeter;
          if (availW < 18 || availH < 10) continue;

          ctx.font = `700 100px 'Segoe UI', Arial, sans-serif`;
          let maxRefW = 1;
          for (let li = 0; li < lines.length; li++) {
            const w = ctx.measureText(lines[li]).width;
            if (w > maxRefW) maxRefW = w;
          }
          const byW = (availW / maxRefW) * 100;
          const byH = availH / (lines.length * 1.28);
          fontSize = Math.min(28, byW, byH);
          if (fontSize < 5.5) continue;
        } else {
          fontSize = Math.min(160, Math.max(7, textH * pxPerMeter * (this.textScale || 1.0)));
          if (fontSize < 5) continue;
        }

        ctx.save();
        ctx.translate(x, y);
        const rotRad = (-((e.rotation || 0) * Math.PI)) / 180.0;
        ctx.rotate(rotRad);

        const isLight = (this.theme === "light" && !this.satelliteEnabled);
        ctx.font = `${e.isTkgmParcelLabel ? 700 : 600} ${fontSize.toFixed(1)}px 'Segoe UI', Arial, sans-serif`;
        ctx.textAlign = (e.align === 1 ? "center" : (e.align === 2 ? "right" : "left"));
        ctx.textBaseline = "middle";

        // Halo outline: Yazının kendi gerçek rengini bozmadan kontrast halo uygula
        let textLum = 0;
        const cm = (typeof strokeColor === 'string') ? strokeColor.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/) : null;
        if (cm) {
          textLum = 0.299 * parseInt(cm[1], 10) + 0.587 * parseInt(cm[2], 10) + 0.114 * parseInt(cm[3], 10);
        } else if (typeof strokeColor === 'string' && strokeColor.startsWith('#') && strokeColor.length >= 7) {
          const r = parseInt(strokeColor.slice(1, 3), 16);
          const g = parseInt(strokeColor.slice(3, 5), 16);
          const b = parseInt(strokeColor.slice(5, 7), 16);
          textLum = 0.299 * r + 0.587 * g + 0.114 * b;
        }
        const haloColor = (textLum < 128) ? "rgba(255, 255, 255, 0.85)" : "rgba(0, 0, 0, 0.85)";
        const textColor = strokeColor;

        ctx.strokeStyle = haloColor;
        ctx.lineWidth = Math.max(2.0, fontSize * 0.22);
        ctx.lineJoin = "round";

        const lineSpacing = fontSize * 1.25;
        const startY = -((lines.length - 1) * lineSpacing) / 2;

        for (let li = 0; li < lines.length; li++) {
          const ly = startY + li * lineSpacing;
          ctx.strokeText(lines[li], 0, ly);
          ctx.fillStyle = textColor;
          ctx.fillText(lines[li], 0, ly);
        }
        ctx.restore();
      }
    }

    // Render Point Names / Numbers (Çakışma Önleyici Temiz Netcad Nokta Etiketleri)
    if ((this.showPointNames || this.showElevations) && pointNamesToDraw.length > 0 && !this.isDragging) {
      const isLight = (this.theme === "light" && !this.satelliteEnabled);
      const scale = this.textScale || 1.0;
      const baseFontSize = Math.max(9, Math.round(10.5 * scale));
      ctx.font = `600 ${baseFontSize}px 'Segoe UI', Arial, sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";

      // Ekran uzayı ızgara çakışma filtresi (etiketlerin üst üste yığılıp balastrolu görünmesini önler)
      const cellW = 54;
      const cellH = Math.max(15, baseFontSize + 5);
      const occupied = new Set();

      for (let i = 0; i < pointNamesToDraw.length; i++) {
        const pt = pointNamesToDraw[i];
        const label = pt.text || (pt.z !== null ? `Z:${pt.z.toFixed(2)}` : '');
        if (!label) continue;

        const lx = pt.x + 5;
        const ly = pt.y - 3;
        if (lx < -40 || lx > this.width + 40 || ly < -20 || ly > this.height + 20) continue;

        const gx = Math.floor(lx / cellW);
        const gy = Math.floor(ly / cellH);
        const key = `${gx},${gy}`;
        if (occupied.has(key)) continue;
        occupied.add(key);

        // Yazının gerçek tabaka rengine göre ince okunabilirlik konturu (kutu balonu yok)
        const clr = pt.color || (isLight ? "#0f172a" : "#f8fafc");
        let lum = 0;
        const cm = (typeof clr === 'string') ? clr.match(/(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/) : null;
        if (cm) lum = 0.299 * parseInt(cm[1], 10) + 0.587 * parseInt(cm[2], 10) + 0.114 * parseInt(cm[3], 10);
        else if (typeof clr === 'string' && clr.startsWith('#') && clr.length >= 7) {
          lum = 0.299 * parseInt(clr.slice(1, 3), 16) + 0.587 * parseInt(clr.slice(3, 5), 16) + 0.114 * parseInt(clr.slice(5, 7), 16);
        }

        ctx.strokeStyle = (lum < 128) ? "rgba(255, 255, 255, 0.85)" : "rgba(0, 0, 0, 0.85)";
        ctx.lineWidth = 2.2;
        ctx.strokeText(label, lx, ly);
        ctx.fillStyle = clr;
        ctx.fillText(label, lx, ly);

        if (pt.text && pt.z !== null && pxPerMeter >= 1.2) {
          const zText = `Z:${pt.z.toFixed(2)}`;
          ctx.strokeText(zText, lx, ly + baseFontSize + 1);
          ctx.fillStyle = isLight ? "#0284c7" : "#38bdf8";
          ctx.fillText(zText, lx, ly + baseFontSize + 1);
        }
      }
    }

    // Render Selected Entity
    if (this.selected) {
      const e = this.selected;
      const drawEndpointBadge = (px, py, tag, pt, bgColor, alignRight, placeAbove) => {
        const txt = `${tag} • Y:${pt.x.toFixed(3)}  X:${pt.y.toFixed(3)}`;
        ctx.save();
        ctx.font = "700 10.5px ui-monospace, SFMono-Regular, Consolas, monospace";
        const tw = ctx.measureText(txt).width;
        const padX = 7;
        const boxW = tw + padX * 2;
        const boxH = 20;
        let bx = alignRight ? (px - boxW - 10) : (px + 10);
        let by = placeAbove ? (py - boxH - 8) : (py + 8);
        // Ekran dışına taşmayı engelle
        bx = Math.max(6, Math.min(w - boxW - 6, bx));
        by = Math.max(6, Math.min(h - boxH - 6, by));

        // İnce bağlantı çizgisi
        ctx.strokeStyle = bgColor;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(alignRight ? bx + boxW : bx, by + boxH / 2);
        ctx.stroke();

        // Kutu arka planı
        ctx.fillStyle = "rgba(15, 23, 42, 0.90)";
        ctx.strokeStyle = bgColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        if (ctx.roundRect) {
          ctx.roundRect(bx, by, boxW, boxH, 4);
        } else {
          ctx.rect(bx, by, boxW, boxH);
        }
        ctx.fill();
        ctx.stroke();

        // Renkli etiket sol şeridi
        ctx.fillStyle = bgColor;
        ctx.fillRect(bx, by, 4, boxH);

        // Koordinat metni
        ctx.fillStyle = "#f8fafc";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(txt, bx + padX + 2, by + boxH / 2 + 0.5);
        ctx.restore();
      };

      const drawEndpointMarker = (px, py, fillColor) => {
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, py, 6.5, 0, Math.PI * 2);
        ctx.fillStyle = fillColor;
        ctx.fill();
        ctx.lineWidth = 2.2;
        ctx.strokeStyle = "#ffffff";
        ctx.stroke();
        ctx.restore();
      };

      ctx.strokeStyle = "#ea580c";
      ctx.lineWidth = 3.5;
      if (e.kind === "Polygon") {
        ctx.beginPath();
        ctx.moveTo(this.sx(e.points[0].x, e.points[0].y), this.sy(e.points[0].x, e.points[0].y));
        for (let i = 1; i < e.points.length; i++) {
          ctx.lineTo(this.sx(e.points[i].x, e.points[i].y), this.sy(e.points[i].x, e.points[i].y));
        }
        ctx.closePath();
        ctx.stroke();

        if (this.showEdgeLengths && this.zoom >= 0.4 && e.points.length >= 2 && e.points.length <= 150) {
          for (let i = 0; i < e.points.length; i++) {
            const a = e.points[i];
            const b = e.points[(i + 1) % e.points.length];
            const len = Math.hypot(a.x - b.x, a.y - b.y);
            const mx = (a.x + b.x) / 2.0;
            const my = (a.y + b.y) / 2.0;
            const sx0 = this.sx(a.x, a.y);
            const sy0 = this.sy(a.x, a.y);
            const sx1 = this.sx(b.x, b.y);
            const sy1 = this.sy(b.x, b.y);
            const angle = Math.atan2(sy1 - sy0, sx1 - sx0);
            this.drawEdgeLabelBadge(ctx, this.sx(mx, my), this.sy(mx, my), len, angle, -14);
          }
        }
      } else if (e.kind === "Arc" && e.radius > 0 && e.points.length >= 1) {
        const c = e.points[0];
        const cx = this.sx(c.x, c.y);
        const cy = this.sy(c.x, c.y);
        const rPx = Math.max(1, e.radius * this.bs() * this.zoom);
        // Parlak dış hale + turuncu çizgi
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.arc(cx, cy, rPx, -e.startAngle, -e.endAngle, true);
        ctx.stroke();
        ctx.strokeStyle = "#ea580c";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(cx, cy, rPx, -e.startAngle, -e.endAngle, true);
        ctx.stroke();
        ctx.restore();

        const ep = this.getEntityEndpoints(e);
        if (ep && ep.start && ep.end) {
          const sx0 = this.sx(ep.start.x, ep.start.y);
          const sy0 = this.sy(ep.start.x, ep.start.y);
          const sx1 = this.sx(ep.end.x, ep.end.y);
          const sy1 = this.sy(ep.end.x, ep.end.y);
          drawEndpointMarker(sx0, sy0, "#16a34a");
          drawEndpointMarker(sx1, sy1, "#dc2626");
          const startRight = sx0 > sx1;
          drawEndpointBadge(sx0, sy0, "BAŞ", ep.start, "#16a34a", !startRight, true);
          drawEndpointBadge(sx1, sy1, "BİT", ep.end, "#dc2626", startRight, false);
        }
      } else if (e.kind === "Circle" && e.radius > 0 && e.points.length >= 1) {
        const c = e.points[0];
        const rPx = Math.max(2, e.radius * this.bs() * this.zoom);
        ctx.beginPath();
        ctx.arc(this.sx(c.x, c.y), this.sy(c.x, c.y), rPx, 0, Math.PI * 2);
        ctx.stroke();
      } else if (e.points.length > 1) {
        // Kapalı alan olmayan çizgi / kırık hat vurgusu
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(this.sx(e.points[0].x, e.points[0].y), this.sy(e.points[0].x, e.points[0].y));
        for (let i = 1; i < e.points.length; i++) {
          ctx.lineTo(this.sx(e.points[i].x, e.points[i].y), this.sy(e.points[i].x, e.points[i].y));
        }
        ctx.stroke();

        ctx.strokeStyle = "#ea580c";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(this.sx(e.points[0].x, e.points[0].y), this.sy(e.points[0].x, e.points[0].y));
        for (let i = 1; i < e.points.length; i++) {
          ctx.lineTo(this.sx(e.points[i].x, e.points[i].y), this.sy(e.points[i].x, e.points[i].y));
        }
        ctx.stroke();
        ctx.restore();

        // Ara kırık noktaları
        if (e.points.length > 2 && e.points.length <= 200) {
          ctx.save();
          ctx.fillStyle = "#f97316";
          ctx.strokeStyle = "#ffffff";
          ctx.lineWidth = 1.5;
          for (let i = 1; i < e.points.length - 1; i++) {
            const vx = this.sx(e.points[i].x, e.points[i].y);
            const vy = this.sy(e.points[i].x, e.points[i].y);
            ctx.beginPath();
            ctx.arc(vx, vy, 3.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }

        // Kenar uzunluğu etiketi (2 noktalı çizgide her zaman, kırık hatta <= 30 kenarda)
        if (e.points.length === 2 || (e.points.length <= 31 && this.zoom >= 0.4)) {
          for (let i = 0; i < e.points.length - 1; i++) {
            const a = e.points[i];
            const b = e.points[i + 1];
            const len = Math.hypot(a.x - b.x, a.y - b.y);
            if (len < 0.001) continue;
            const sx0 = this.sx(a.x, a.y);
            const sy0 = this.sy(a.x, a.y);
            const sx1 = this.sx(b.x, b.y);
            const sy1 = this.sy(b.x, b.y);
            const segPx = Math.hypot(sx1 - sx0, sy1 - sy0);
            if (e.points.length > 2 && segPx < 36) continue;
            const mx = (a.x + b.x) / 2.0;
            const my = (a.y + b.y) / 2.0;
            const angle = Math.atan2(sy1 - sy0, sx1 - sx0);
            this.drawEdgeLabelBadge(ctx, this.sx(mx, my), this.sy(mx, my), len, angle, -14);
          }
        }

        // Başlangıç (Yeşil) ve Bitiş (Kırmızı) noktaları + koordinat rozetleri
        const startPt = e.points[0];
        const endPt = e.points[e.points.length - 1];
        const sx0 = this.sx(startPt.x, startPt.y);
        const sy0 = this.sy(startPt.x, startPt.y);
        const sx1 = this.sx(endPt.x, endPt.y);
        const sy1 = this.sy(endPt.x, endPt.y);

        drawEndpointMarker(sx0, sy0, "#16a34a");
        drawEndpointMarker(sx1, sy1, "#dc2626");

        // İki rozetin üst üste binmemesi için başlangıç/bitiş yönüne göre yerleştir
        const startOnLeft = sx0 <= sx1;
        const startHigher = sy0 <= sy1;
        drawEndpointBadge(sx0, sy0, "BAŞ", startPt, "#16a34a", startOnLeft, startHigher);
        drawEndpointBadge(sx1, sy1, "BİT", endPt, "#dc2626", !startOnLeft, !startHigher);
      } else if (e.points.length === 1) {
        ctx.beginPath();
        ctx.arc(this.sx(e.points[0].x, e.points[0].y), this.sy(e.points[0].x, e.points[0].y), 10, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Seçili objenin tabaka ve detay bilgisi sağ alttaki bilgi kutusunda (entityInfoBox) gösterilmektedir.
    }

    // Length Labels (Çizime Yazdırılan Kenar Boyları)
    if (this.lengthLabels.length > 0 && !this.isDragging) {
      for (const l of this.lengthLabels) {
        const mx = this.sx(l.mid.x, l.mid.y);
        const my = this.sy(l.mid.x, l.mid.y);
        let angle = 0;
        if (l.a && l.b) {
          const sx0 = this.sx(l.a.x, l.a.y);
          const sy0 = this.sy(l.a.x, l.a.y);
          const sx1 = this.sx(l.b.x, l.b.y);
          const sy1 = this.sy(l.b.x, l.b.y);
          angle = Math.atan2(sy1 - sy0, sx1 - sx0);
        }
        this.drawEdgeLabelBadge(ctx, mx, my, l.value, angle);
      }
    }

    // Saved Points
    if (this.savedPoints.length > 0) {
      ctx.save();
      ctx.font = "700 11px ui-monospace, SFMono-Regular, monospace";
      this.savedPoints.forEach((p, idx) => {
        const x = this.sx(p.x, p.y);
        const y = this.sy(p.x, p.y);
        if (x < -30 || x > w + 30 || y < -30 || y > h + 30) return;
        ctx.strokeStyle = isLight ? "#0284c7" : "#ffd700";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 5.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - 8, y); ctx.lineTo(x + 8, y);
        ctx.moveTo(x, y - 8); ctx.lineTo(x, y + 8);
        ctx.stroke();
        const lbl = p.name || `N${idx + 1}`;
        ctx.lineWidth = 3;
        ctx.strokeStyle = isLight ? "rgba(255,255,255,0.92)" : "rgba(0,0,0,0.85)";
        ctx.strokeText(lbl, x + 8, y - 6);
        ctx.fillStyle = isLight ? "#0369a1" : "#ffd700";
        ctx.fillText(lbl, x + 8, y - 6);
      });
      ctx.restore();
    }

    // Measurement Points & Line
    if (this.measurePts.length > 0) {
      ctx.strokeStyle = "#00ffff";
      ctx.fillStyle = "#00ffff";
      ctx.lineWidth = 2.5;
      if (this.measurePts.length > 1) {
        ctx.beginPath();
        ctx.moveTo(this.sx(this.measurePts[0].x, this.measurePts[0].y), this.sy(this.measurePts[0].x, this.measurePts[0].y));
        for (let i = 1; i < this.measurePts.length; i++) {
          ctx.lineTo(this.sx(this.measurePts[i].x, this.measurePts[i].y), this.sy(this.measurePts[i].x, this.measurePts[i].y));
        }
        ctx.stroke();
      }
      for (const p of this.measurePts) {
        ctx.beginPath();
        ctx.arc(this.sx(p.x, p.y), this.sy(p.x, p.y), 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Zoom Window Box
    if (this.zoomWindow && this.zoomWindowStart && this.zoomWindowNow) {
      ctx.strokeStyle = "#ff00ff";
      ctx.lineWidth = 2;
      const x1 = this.sx(this.zoomWindowStart.x, this.zoomWindowStart.y);
      const y1 = this.sy(this.zoomWindowStart.x, this.zoomWindowStart.y);
      const x2 = this.sx(this.zoomWindowNow.x, this.zoomWindowNow.y);
      const y2 = this.sy(this.zoomWindowNow.x, this.zoomWindowNow.y);
      ctx.strokeRect(Math.min(x1, x2), Math.min(y1, y2), Math.abs(x2 - x1), Math.abs(y2 - y1));
    }

    if (this.boxSelect && this.boxSelectStart && this.boxSelectNow) {
      const x1 = this.sx(this.boxSelectStart.x, this.boxSelectStart.y);
      const y1 = this.sy(this.boxSelectStart.x, this.boxSelectStart.y);
      const x2 = this.sx(this.boxSelectNow.x, this.boxSelectNow.y);
      const y2 = this.sy(this.boxSelectNow.x, this.boxSelectNow.y);
      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.abs(x2 - x1);
      const rh = Math.abs(y2 - y1);

      ctx.fillStyle = "rgba(234, 88, 12, 0.16)";
      ctx.fillRect(rx, ry, rw, rh);
      ctx.strokeStyle = "#ea580c";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.setLineDash([]);
    }

    // Snap Hit Marker
    if (this.snapHit) {
      const s = this.snapHit;
      const x = this.sx(s.p.x, s.p.y);
      const y = this.sy(s.p.x, s.p.y);
      ctx.strokeStyle = "#00ff66";
      ctx.fillStyle = "#00ff66";
      ctx.lineWidth = 2;
      if (s.kind === "KÖŞE") {
        ctx.strokeRect(x - 7, y - 7, 14, 14);
      } else if (s.kind === "ORTA") {
        ctx.beginPath();
        ctx.moveTo(x, y - 8);
        ctx.lineTo(x + 8, y + 6);
        ctx.lineTo(x - 8, y + 6);
        ctx.closePath();
        ctx.stroke();
      } else if (s.kind === "KESİŞİM") {
        ctx.beginPath();
        ctx.moveTo(x - 8, y - 8); ctx.lineTo(x + 8, y + 8);
        ctx.moveTo(x + 8, y - 8); ctx.lineTo(x - 8, y + 8);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, 7, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.font = "11px monospace";
      ctx.fillText(s.kind, x + 10, y - 8);
    }

    // Topoloji Hata Gösterimi (Kapanmayan Açık Parsel Uçları)
    if (this.topologyErrors.length > 0) {
      ctx.strokeStyle = "#f85149";
      ctx.fillStyle = "rgba(248, 81, 73, 0.25)";
      ctx.lineWidth = 2;
      ctx.font = "10.5px monospace";
      for (let i = 0; i < this.topologyErrors.length; i++) {
        const err = this.topologyErrors[i];
        const x = this.sx(err.x, err.y);
        const y = this.sy(err.x, err.y);
        ctx.beginPath();
        ctx.arc(x, y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = "#f85149";
        ctx.fillText(`AÇIK UÇ #${i + 1}`, x + 15, y + 4);
      }
    }
    } // End of if (this.entities.length > 0)

    // 60 FPS Çoklu İkili Vektör İmar Planı Katmanları (NCZ açık olsun veya olmasın her zaman çizilir!)
    if (this.hasVisibleImarPlans()) {
      this.drawImarOverlay(ctx);
    }

    // Active Beacon Radar Reticle (Her zaman çizilebilir)
    if (!this._isPrintRender && this.activeBeacon) {
      this.drawBeacon(ctx);
    }

    // Aktif Ölçüm Çizgileri ve Canlı Rozetler (Distance, Polyline, Free Area, Angle, Perpendicular)
    this.drawActiveMeasurements(ctx);

    // İmar Çekme Mesafesi ve Yapı Yaklaşma Sınırı Canlı Önizlemesi
    this.drawSetbackPreview(ctx);

    // A4 Çıktı Pencere Seçimi (NCZ açık olsun/olmasın her zaman en üstte görünür)
    if (!this._isPrintRender && this.printWindow && this.printWindowStart && this.printWindowNow) {
      const x1 = this.sx(this.printWindowStart.x, this.printWindowStart.y);
      const y1 = this.sy(this.printWindowStart.x, this.printWindowStart.y);
      const x2 = this.sx(this.printWindowNow.x, this.printWindowNow.y);
      const y2 = this.sy(this.printWindowNow.x, this.printWindowNow.y);
      const rx = Math.min(x1, x2);
      const ry = Math.min(y1, y2);
      const rw = Math.abs(x2 - x1);
      const rh = Math.abs(y2 - y1);

      ctx.save();
      // Dış alanı hafif karart, seçili A4 alanını net bırak
      ctx.fillStyle = "rgba(15, 23, 42, 0.28)";
      ctx.beginPath();
      ctx.rect(0, 0, this.width, this.height);
      ctx.rect(rx, ry, rw, rh);
      ctx.fill("evenodd");

      ctx.strokeStyle = "#0ea5e9";
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 4]);
      ctx.strokeRect(rx, ry, rw, rh);
      ctx.setLineDash([]);

      // Köşe çerçeve işaretleri
      const cs = 10;
      ctx.strokeStyle = "#f97316";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(rx, ry + cs); ctx.lineTo(rx, ry); ctx.lineTo(rx + cs, ry);
      ctx.moveTo(rx + rw - cs, ry); ctx.lineTo(rx + rw, ry); ctx.lineTo(rx + rw, ry + cs);
      ctx.moveTo(rx, ry + rh - cs); ctx.lineTo(rx, ry + rh); ctx.lineTo(rx + cs, ry + rh);
      ctx.moveTo(rx + rw - cs, ry + rh); ctx.lineTo(rx + rw, ry + rh); ctx.lineTo(rx + rw, ry + rh - cs);
      ctx.stroke();

      // Canlı boyut & yön rozeti
      const wM = Math.abs(this.printWindowNow.x - this.printWindowStart.x);
      const hM = Math.abs(this.printWindowNow.y - this.printWindowStart.y);
      const orientLbl = rw >= rh ? "A4 YATAY" : "A4 DİKEY";
      const badgeTxt = `${orientLbl}  •  ${wM.toFixed(1)} m × ${hM.toFixed(1)} m`;
      ctx.font = "700 11.5px ui-monospace, SFMono-Regular, Consolas, monospace";
      const tw = ctx.measureText(badgeTxt).width;
      const bx = Math.max(8, Math.min(this.width - tw - 24, rx + rw / 2 - tw / 2 - 8));
      const by = ry > 34 ? ry - 30 : ry + 8;
      ctx.fillStyle = "rgba(15, 23, 42, 0.92)";
      ctx.fillRect(bx, by, tw + 16, 22);
      ctx.strokeStyle = "#0ea5e9";
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx, by, tw + 16, 22);
      ctx.fillStyle = "#f8fafc";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(badgeTxt, bx + 8, by + 11);
      ctx.restore();
    }

    if (!this._isPrintRender) {
      this.drawScaleBar(ctx);
    }

    // Kuşbakışı Minimap güncelle (Throttled: Sürükleme anında render kasmalarını önler)
    if (!this._isPrintRender && this.showMinimap && this.minimapCanvas) {
      const now = performance.now();
      if (!this.isDragging && (now - this.lastMinimapDraw > 140)) {
        this.lastMinimapDraw = now;
        this.drawMinimap();
      }
    }

    // Harici koordinatlı katman senkronizasyonu
    if (!this._isPrintRender && typeof this.onRender === "function") {
      this.onRender();
    }
  }

  // =========================================================================
  // 60 FPS ÇOKLU İKİLİ VEKTÖR İMAR PLANI (.esobin / Float32Array) MOTORU
  // =========================================================================
  hasVisibleImarPlans() {
    if (this.imarPlans && this.imarPlans.size > 0) {
      for (const p of this.imarPlans.values()) {
        if (p && p.loaded && p.visible) return true;
      }
    }
    return !!(this.imarOverlay && this.imarOverlay.visible && this.imarOverlay.loaded);
  }

  loadImarBinary(arrayBuffer, planId = 'cihanbeyli') {
    if (!arrayBuffer || arrayBuffer.byteLength < 12) {
      throw new Error("Geçersiz .esobin ikili dosyası");
    }
    const dv = new DataView(arrayBuffer);
    const magic = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
    if (magic !== "ESOB") {
      throw new Error("Bozuk .esobin başlığı (ESOB bekleniyordu)");
    }
    const version = dv.getUint32(4, true);
    if (version !== 1) {
      throw new Error(`Desteklenmeyen .esobin sürümü: ${version}`);
    }
    const metaLen = dv.getUint32(8, true);
    const pad4 = (n) => (n + 3) & ~3;
    const decoder = new TextDecoder("utf-8");
    const metaStr = decoder.decode(new Uint8Array(arrayBuffer, 12, metaLen));
    const meta = JSON.parse(metaStr);

    let off = 12 + pad4(metaLen);
    const parsedLayers = [];

    for (const lm of meta.layers) {
      const lines = lm.lineCount > 0 ? new Float32Array(arrayBuffer, off, lm.lineCount * 4) : null;
      off += lm.lineCount * 16;

      const circles = lm.circleCount > 0 ? new Float32Array(arrayBuffer, off, lm.circleCount * 3) : null;
      off += lm.circleCount * 12;

      const arcs = lm.arcCount > 0 ? new Float32Array(arrayBuffer, off, lm.arcCount * 5) : null;
      off += lm.arcCount * 20;

      const polyMeta = lm.polyCount > 0 ? new Int32Array(arrayBuffer, off, lm.polyCount * 2) : null;
      off += lm.polyCount * 8;

      const polyVerts = lm.polyVertCount > 0 ? new Float32Array(arrayBuffer, off, lm.polyVertCount * 2) : null;
      off += lm.polyVertCount * 8;

      const textNums = lm.textCount > 0 ? new Float32Array(arrayBuffer, off, lm.textCount * 4) : null;
      off += lm.textCount * 16;

      let textStrs = null;
      if (lm.textBlobBytes > 0) {
        const blobStr = decoder.decode(new Uint8Array(arrayBuffer, off, lm.textBlobBytes));
        textStrs = blobStr.split("\0");
        off += pad4(lm.textBlobBytes);
      }

      parsedLayers.push({
        id: lm.id,
        name: lm.name,
        color: lm.color || "#1e293b",
        satColor: lm.satColor || "#fde047",
        width: lm.width || 1.2,
        dash: Array.isArray(lm.dash) ? lm.dash : [],
        count: lm.count,
        lines,
        circles,
        arcs,
        polyMeta,
        polyVerts,
        textNums,
        textStrs
      });
    }

    const existing = this.imarPlans.get(planId);
    const planObj = {
      id: planId,
      loaded: true,
      visible: existing ? existing.visible : false,
      meta,
      layers: parsedLayers,
      hiddenLayers: existing ? existing.hiddenLayers : new Set()
    };
    this.imarPlans.set(planId, planObj);

    // Geriye uyumluluk: son yüklenen planı ana overlay alanına da yansıt
    this.imarOverlay.meta = meta;
    this.imarOverlay.layers = parsedLayers;
    this.imarOverlay.loaded = true;
    return meta;
  }

  drawImarOverlay(ctx) {
    const ov = this.imarOverlay;
    if (!ov) return;

    const plansToDraw = [];
    if (this.imarPlans && this.imarPlans.size > 0) {
      for (const p of this.imarPlans.values()) {
        if (p && p.loaded && p.visible && p.meta) plansToDraw.push(p);
      }
    }
    if (plansToDraw.length === 0 && ov.visible && ov.loaded && ov.meta) {
      plansToDraw.push(ov);
    }
    if (plansToDraw.length === 0) return;

    const s = Math.max(0.000001, this.bs() * this.zoom);
    const cx = (this.minX + this.maxX) / 2.0;
    const cy = (this.minY + this.maxY) / 2.0;
    const padPx = 60;

    const isSatMode = ov.styleMode === 'satellite';
    const isMonoMode = ov.styleMode === 'mono';
    const fastDrag = this.isDragging;
    const minSegWorld = fastDrag ? (1.6 / s) : (0.65 / s);
    const minRadWorld = fastDrag ? (1.2 / s) : (0.6 / s);
    const drawTexts = ov.showTexts && !fastDrag && s >= 0.16;

    ctx.save();
    ctx.globalAlpha = Math.max(0.05, Math.min(1.0, ov.opacity));
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const occupiedTextCells = drawTexts && s < 1.8 ? new Set() : null;
    const haloColor = (isSatMode || this.satelliteEnabled || this.theme === "dark")
      ? "rgba(15, 23, 42, 0.88)"
      : "rgba(255, 255, 255, 0.88)";

    for (let pi = 0; pi < plansToDraw.length; pi++) {
      const plan = plansToDraw[pi];
      const meta = plan.meta;
      const hiddenSet = plan.hiddenLayers || ov.hiddenLayers;
      const originX = meta.originX;
      const originY = meta.originY;

      const baseSx = (originX - cx) * s + this.width / 2.0 + this.ox;
      const baseSy = (cy - originY) * s + this.height / 2.0 + this.oy;

      const lvMinX = (-padPx - baseSx) / s;
      const lvMaxX = (this.width + padPx - baseSx) / s;
      const lvMinY = (baseSy - (this.height + padPx)) / s;
      const lvMaxY = (baseSy + padPx) / s;

      // Bu imar planı ekran dışındaysa sıfır maliyetle atla
      if (meta.width < lvMinX || 0 > lvMaxX || meta.height < lvMinY || 0 > lvMaxY) continue;

      for (let li = 0; li < plan.layers.length; li++) {
        const lyr = plan.layers[li];
        if (hiddenSet && hiddenSet.has(lyr.id)) continue;

        const strokeCol = isMonoMode
          ? (this.satelliteEnabled || this.theme === "dark" ? "#f8fafc" : "#111827")
          : (isSatMode ? lyr.satColor : lyr.color);
        const lw = (isSatMode ? lyr.width + 0.2 : lyr.width) * (fastDrag ? 0.95 : 1.0);

        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = lw;
        if (lyr.dash && lyr.dash.length > 0 && !fastDrag) {
          ctx.setLineDash(lyr.dash);
        } else {
          ctx.setLineDash([]);
        }

        if (lyr.lines) {
          const arr = lyr.lines;
          const len = arr.length;
          ctx.beginPath();
          let hasAny = false;
          for (let i = 0; i < len; i += 4) {
            const x0 = arr[i], y0 = arr[i + 1], x1 = arr[i + 2], y1 = arr[i + 3];
            const mx0 = x0 < x1 ? x0 : x1;
            const mx1 = x0 < x1 ? x1 : x0;
            if (mx1 < lvMinX || mx0 > lvMaxX) continue;
            const my0 = y0 < y1 ? y0 : y1;
            const my1 = y0 < y1 ? y1 : y0;
            if (my1 < lvMinY || my0 > lvMaxY) continue;
            if ((mx1 - mx0) < minSegWorld && (my1 - my0) < minSegWorld) continue;

            ctx.moveTo(baseSx + x0 * s, baseSy - y0 * s);
            ctx.lineTo(baseSx + x1 * s, baseSy - y1 * s);
            hasAny = true;
          }
          if (hasAny) ctx.stroke();
        }

        if (lyr.polyMeta && lyr.polyVerts) {
          const pm = lyr.polyMeta;
          const pv = lyr.polyVerts;
          ctx.beginPath();
          let hasAny = false;
          for (let i = 0; i < pm.length; i += 2) {
            const vOff = pm[i] * 2;
            const signedLen = pm[i + 1];
            const closed = signedLen < 0;
            const count = closed ? -signedLen : signedLen;
            if (count < 2) continue;

            ctx.moveTo(baseSx + pv[vOff] * s, baseSy - pv[vOff + 1] * s);
            for (let k = 1; k < count; k++) {
              const vi = vOff + k * 2;
              ctx.lineTo(baseSx + pv[vi] * s, baseSy - pv[vi + 1] * s);
            }
            if (closed) ctx.closePath();
            hasAny = true;
          }
          if (hasAny) ctx.stroke();
        }

        if (lyr.circles) {
          const arr = lyr.circles;
          const len = arr.length;
          ctx.beginPath();
          let hasAny = false;
          for (let i = 0; i < len; i += 3) {
            const x = arr[i], y = arr[i + 1], r = arr[i + 2];
            if (r < minRadWorld) continue;
            if (x + r < lvMinX || x - r > lvMaxX || y + r < lvMinY || y - r > lvMaxY) continue;
            const px = baseSx + x * s;
            const py = baseSy - y * s;
            const pr = r * s;
            ctx.moveTo(px + pr, py);
            ctx.arc(px, py, pr, 0, Math.PI * 2);
            hasAny = true;
          }
          if (hasAny) ctx.stroke();
        }

        if (lyr.arcs) {
          const arr = lyr.arcs;
          const len = arr.length;
          ctx.beginPath();
          let hasAny = false;
          for (let i = 0; i < len; i += 5) {
            const x = arr[i], y = arr[i + 1], r = arr[i + 2];
            if (r < minRadWorld) continue;
            if (x + r < lvMinX || x - r > lvMaxX || y + r < lvMinY || y - r > lvMaxY) continue;
            const sa = arr[i + 3], ea = arr[i + 4];
            const px = baseSx + x * s;
            const py = baseSy - y * s;
            const pr = r * s;
            ctx.moveTo(px + pr * Math.cos(sa), py - pr * Math.sin(sa));
            ctx.arc(px, py, pr, -sa, -ea, true);
            hasAny = true;
          }
          if (hasAny) ctx.stroke();
        }

        if (drawTexts && lyr.textNums && lyr.textStrs) {
          const tn = lyr.textNums;
          const ts = lyr.textStrs;
          ctx.setLineDash([]);
          ctx.fillStyle = strokeCol;
          ctx.strokeStyle = haloColor;
          ctx.textAlign = "left";
          ctx.textBaseline = "alphabetic";
          let lastFontPx = -1;

          for (let i = 0, ti = 0; i < tn.length; i += 4, ti++) {
            const x = tn[i], y = tn[i + 1];
            if (x < lvMinX || x > lvMaxX || y < lvMinY || y > lvMaxY) continue;
            const hPx = tn[i + 2] * s;
            if (hPx < 4.5) continue;

            const px = baseSx + x * s;
            const py = baseSy - y * s;

            if (occupiedTextCells) {
              const cellKey = (((px / 26) | 0) << 16) ^ ((py / 13) | 0);
              if (occupiedTextCells.has(cellKey)) continue;
              occupiedTextCells.add(cellKey);
            }

            const fontPx = Math.min(28, Math.max(8, Math.round(hPx)));
            if (fontPx !== lastFontPx) {
              ctx.font = `600 ${fontPx}px 'Segoe UI', Arial, sans-serif`;
              ctx.lineWidth = Math.max(1.8, fontPx * 0.22);
              lastFontPx = fontPx;
            }

            const str = ts[ti];
            if (!str) continue;
            const rotDeg = tn[i + 3];
            if (Math.abs(rotDeg) > 0.05) {
              ctx.save();
              ctx.translate(px, py);
              ctx.rotate((-rotDeg * Math.PI) / 180);
              ctx.strokeText(str, 0, 0);
              ctx.fillText(str, 0, 0);
              ctx.restore();
            } else {
              ctx.strokeText(str, px, py);
              ctx.fillText(str, px, py);
            }
          }
        }
      }
    }

    ctx.restore();
  }

  // İmar Çekme Mesafesi ve Yapı Yaklaşma Sınırı Canlı Çizimi
  drawSetbackPreview(ctx) {
    if (!this.setbackPreview) return;
    const sp = this.setbackPreview;
    const origPts = sp.origPoints || sp.originalPoints;
    const pts = sp.points || sp.setbackPoints;
    if ((!origPts || origPts.length < 3) && (!pts || pts.length < 3)) return;

    const isPickStage = (sp.stage === 'pick');
    ctx.save();

    // 1. Orijinal Parsel Kenarlarını Çekme Türüne Göre Renkli Vurgula
    if (origPts && origPts.length >= 3) {
      // Seçim aşamasında parselin içine hafif bir dolgu ver ki haritada net seçilsin
      if (isPickStage) {
        ctx.beginPath();
        ctx.moveTo(this.sx(origPts[0].x, origPts[0].y), this.sy(origPts[0].x, origPts[0].y));
        for (let i = 1; i < origPts.length; i++) {
          ctx.lineTo(this.sx(origPts[i].x, origPts[i].y), this.sy(origPts[i].x, origPts[i].y));
        }
        ctx.closePath();
        ctx.fillStyle = "rgba(15, 23, 42, 0.14)";
        ctx.fill();
      }

      for (let i = 0; i < origPts.length; i++) {
        const a = origPts[i];
        const b = origPts[(i + 1) % origPts.length];
        const type = (sp.edgeTypes && sp.edgeTypes[i]) ? sp.edgeTypes[i] : 'none';
        const dist = (sp.distances && sp.distances[i] !== undefined) ? sp.distances[i] : 0;
        const isHovered = (this.setbackHoveredEdge === i);

        const isRoad = (type === 'road' || type === 'yol' || type === 'on');
        const isRear = (type === 'rear' || type === 'arka');
        const isSide = (type === 'side' || type === 'komsu' || type === 'yan');
        const isCustom = (type === 'custom');
        const isNone = (!isRoad && !isRear && !isSide && !isCustom);

        const ax = this.sx(a.x, a.y);
        const ay = this.sy(a.x, a.y);
        const bx = this.sx(b.x, b.y);
        const by = this.sy(b.x, b.y);

        const strokeColor = isRoad ? "#0284c7" : (isRear ? "#10b981" : (isSide ? "#f59e0b" : (isCustom ? "#8b5cf6" : "#64748b")));

        // Hover parıltısı
        if (isHovered) {
          ctx.save();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
          ctx.lineWidth = 10;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
          ctx.restore();
        }

        ctx.strokeStyle = strokeColor;
        ctx.lineWidth = isHovered ? 6 : (isNone ? 3 : 4.5);
        ctx.lineCap = "round";
        if (isNone) ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.setLineDash([]);

        // Kenar Orta Noktasına Cephe Türü (ve 2. adımda Mesafe) Rozeti
        const mx = (ax + bx) / 2;
        const my = (ay + by) / 2;
        let label = '';
        if (isPickStage) {
          if (isRoad) label = `${i + 1}: 🛣️ YOL`;
          else if (isRear) label = `${i + 1}: 🌳 ARKA`;
          else if (isSide) label = `${i + 1}: 🏡 KOMŞU`;
          else if (isCustom) label = `${i + 1}: ⚙️ ÖZEL`;
          else label = `${i + 1}: Seç (Tıkla)`;
        } else {
          if (isRoad) label = `🛣️ YOL: ${dist.toFixed(1)}m`;
          else if (isRear) label = `🌳 ARKA: ${dist.toFixed(1)}m`;
          else if (isCustom) label = `⚙️ ÖZEL: ${dist.toFixed(1)}m`;
          else label = `🏡 KOMŞU: ${dist.toFixed(1)}m`;
        }

        ctx.font = isHovered ? "bold 11px 'Segoe UI', Arial, sans-serif" : "bold 10px 'Segoe UI', Arial, sans-serif";
        const tm = ctx.measureText(label);
        const tw = tm.width + 12;
        const th = isHovered ? 22 : 20;
        ctx.fillStyle = isRoad
          ? "rgba(2, 132, 199, 0.94)"
          : (isRear ? "rgba(16, 185, 129, 0.94)" : (isSide ? "rgba(217, 119, 6, 0.94)" : (isCustom ? "rgba(124, 58, 237, 0.94)" : "rgba(51, 65, 85, 0.90)")));
        ctx.fillRect(mx - tw / 2, my - th / 2, tw, th);
        ctx.strokeStyle = isHovered ? "#fef08a" : "#ffffff";
        ctx.lineWidth = isHovered ? 2 : 1;
        ctx.strokeRect(mx - tw / 2, my - th / 2, tw, th);
        ctx.fillStyle = "#ffffff";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, mx, my);
      }

      // Orijinal Parsel Köşe Etiketleri (P1, P2, ...)
      for (let i = 0; i < origPts.length; i++) {
        const p = origPts[i];
        const px = this.sx(p.x, p.y);
        const py = this.sy(p.x, p.y);
        ctx.fillStyle = "#0f172a";
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.font = "bold 10px monospace";
        const ptTag = `P${i + 1}`;
        const tw = ctx.measureText(ptTag).width + 6;
        ctx.fillStyle = "rgba(15, 23, 42, 0.85)";
        ctx.fillRect(px + 6, py - 18, tw, 14);
        ctx.fillStyle = "#f8fafc";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(ptTag, px + 9, py - 11);
      }
    }

    // 2. Yapı Yaklaşma Sınırı (Oturum Poligonu) - sadece hesaplandığında çizilir
    if (!pts || pts.length < 3) {
      ctx.restore();
      return;
    }

    ctx.beginPath();
    ctx.moveTo(this.sx(pts[0].x, pts[0].y), this.sy(pts[0].x, pts[0].y));
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(this.sx(pts[i].x, pts[i].y), this.sy(pts[i].x, pts[i].y));
    }
    ctx.closePath();

    // Bina Tabanı Yarı Saydam Gül Kırmızısı Dolgu
    ctx.fillStyle = "rgba(225, 29, 72, 0.22)";
    ctx.fill();

    // Kesikli Yapı Yaklaşma Konturu (İmar Standardı)
    ctx.strokeStyle = "#e11d48";
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 5]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Köşe Noktaları (Yapı Köşeleri)
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const sx = this.sx(p.x, p.y);
      const sy = this.sy(p.x, p.y);

      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(sx, sy, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#e11d48";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = "bold 9px monospace";
      ctx.fillStyle = "#e11d48";
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      ctx.fillText(`B${i + 1}`, sx, sy - 6);
    }

    // Kenar Boyları (Bina Cephe Ölçüleri)
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const ax = this.sx(a.x, a.y);
      const ay = this.sy(a.x, a.y);
      const bx = this.sx(b.x, b.y);
      const by = this.sy(b.x, b.y);
      const mx = (ax + bx) / 2.0;
      const my = (ay + by) / 2.0;
      const angle = Math.atan2(by - ay, bx - ax);
      if (d > 0.05) {
        this.drawEdgeLabelBadge(ctx, mx, my, d, angle, -14);
      }
    }

    // 2B. TAKS Hesabına Göre Yerleştirilen Bina Oturumu (Yapı Yaklaşma Sınırı İçinde)
    const bPts = sp.buildingPoints;
    const bInfo = sp.buildingInfo;
    if (bPts && bPts.length >= 3) {
      ctx.save();
      const bPath = new Path2D();
      bPath.moveTo(this.sx(bPts[0].x, bPts[0].y), this.sy(bPts[0].x, bPts[0].y));
      for (let i = 1; i < bPts.length; i++) {
        bPath.lineTo(this.sx(bPts[i].x, bPts[i].y), this.sy(bPts[i].x, bPts[i].y));
      }
      bPath.closePath();

      // Mimari mavi yarı saydam dolgu + sadece bina içi kırpılmış diyagonal tarama
      ctx.fillStyle = "rgba(37, 99, 235, 0.30)";
      ctx.fill(bPath);

      ctx.save();
      ctx.clip(bPath);
      ctx.strokeStyle = "rgba(37, 99, 235, 0.35)";
      ctx.lineWidth = 1;
      let bMinSx = Infinity, bMaxSx = -Infinity, bMinSy = Infinity, bMaxSy = -Infinity;
      for (const p of bPts) {
        const px = this.sx(p.x, p.y), py = this.sy(p.x, p.y);
        if (px < bMinSx) bMinSx = px;
        if (px > bMaxSx) bMaxSx = px;
        if (py < bMinSy) bMinSy = py;
        if (py > bMaxSy) bMaxSy = py;
      }
      const bSpan = Math.min(4000, Math.max(bMaxSx - bMinSx, bMaxSy - bMinSy));
      const hatchPath = new Path2D();
      for (let d = -bSpan; d <= bSpan * 2; d += 12) {
        hatchPath.moveTo(bMinSx + d, bMinSy);
        hatchPath.lineTo(bMinSx + d - bSpan, bMinSy + bSpan);
      }
      ctx.stroke(hatchPath);
      ctx.restore();

      // Bina dış konturu (ayrı Path2D ile çizildiği için tarama asla dışarı taşmaz)
      ctx.strokeStyle = "#1d4ed8";
      ctx.lineWidth = 2.6;
      ctx.stroke(bPath);

      // Bina kenar ölçüleri (En × Boy)
      for (let i = 0; i < bPts.length; i++) {
        const a = bPts[i];
        const b = bPts[(i + 1) % bPts.length];
        const d = Math.hypot(b.x - a.x, b.y - a.y);
        if (d > 0.3) {
          const ax = this.sx(a.x, a.y), ay = this.sy(a.x, a.y);
          const bx = this.sx(b.x, b.y), by = this.sy(b.x, b.y);
          const mx = (ax + bx) / 2, my = (ay + by) / 2;
          const angle = Math.atan2(by - ay, bx - ax);
          this.drawEdgeLabelBadge(ctx, mx, my, d, angle, 12);
        }
      }
      ctx.restore();
    }

    // 3. Merkezde Bina Taban Alanı & TAKS Rozeti
    const badgePoly = (bPts && bPts.length >= 3) ? bPts : pts;
    if (badgePoly.length >= 3) {
      let cx = 0, cy = 0;
      badgePoly.forEach(p => { cx += p.x; cy += p.y; });
      cx /= badgePoly.length;
      cy /= badgePoly.length;

      const scx = this.sx(cx, cy);
      const scy = this.sy(cx, cy);

      const hasBuilding = (bPts && bPts.length >= 3 && bInfo);
      const newArea = hasBuilding ? bInfo.area : ((sp.newArea !== undefined) ? sp.newArea : this.calcArea(pts));
      const taksVal = hasBuilding ? bInfo.taksPercent : ((sp.taks !== undefined) ? sp.taks : (sp.taksRatio !== undefined ? sp.taksRatio : 0));
      const perimVal = hasBuilding ? bInfo.perimeter : ((sp.perimeter !== undefined) ? sp.perimeter : this.calcLength(pts, true));

      const title = hasBuilding ? "🏢 BİNA OTURUMU (TAKS)" : "🏗️ YAPI YAKLAŞMA ALANI";
      const dimPart = (hasBuilding && bInfo.width && bInfo.depth) ? ` (${bInfo.width.toFixed(2)}×${bInfo.depth.toFixed(2)} m)` : '';
      const line1 = `TABAN: ${newArea.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²${dimPart}`;
      const line2 = `TAKS: ${(taksVal / 100).toFixed(2)} (%${taksVal.toFixed(1)}) • ÇEVRE: ${perimVal.toFixed(2)} m`;

      ctx.font = "bold 11px 'Segoe UI', Arial, sans-serif";
      const w0 = ctx.measureText(title).width;
      ctx.font = "bold 12px monospace";
      const w1 = ctx.measureText(line1).width;
      ctx.font = "10.5px monospace";
      const w2 = ctx.measureText(line2).width;

      const boxW = Math.max(w0, w1, w2) + 24;
      const boxH = 56;
      const boxX = scx - boxW / 2;
      const boxY = scy - boxH / 2;

      ctx.fillStyle = "rgba(15, 23, 42, 0.94)";
      ctx.fillRect(boxX, boxY, boxW, boxH);
      ctx.strokeStyle = hasBuilding ? "#3b82f6" : "#e11d48";
      ctx.lineWidth = 1.8;
      ctx.strokeRect(boxX, boxY, boxW, boxH);

      // Üst Başlık
      ctx.font = "bold 10px 'Segoe UI', Arial, sans-serif";
      ctx.fillStyle = hasBuilding ? "#60a5fa" : "#fb7185";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(title, scx, boxY + 12);

      // Alan Satırı
      ctx.font = "bold 12px monospace";
      ctx.fillStyle = "#ffffff";
      ctx.fillText(line1, scx, boxY + 28);

      // TAKS Satırı
      ctx.font = "10.5px monospace";
      ctx.fillStyle = "#facc15"; // Sarı altın vurgusu
      ctx.fillText(line2, scx, boxY + 44);
    }

    ctx.restore();
  }

  drawBeacon(ctx) {
    const b = this.activeBeacon;
    const now = performance.now();
    const elapsed = now - b.startTime;
    if (elapsed > b.duration) {
      this.activeBeacon = null;
      return;
    }

    const t = elapsed / b.duration; // 0..1
    const sx = this.sx(b.x, b.y);
    const sy = this.sy(b.x, b.y);

    // Ekran dışındaysa yine de gösterge çizilebilir ama ekran içindeyse animasyonu çiz
    ctx.save();
    const waveProgress = (elapsed % 1200) / 1200; // Her 1.2 sn'de bir yeni dalga
    const r1 = 15 + waveProgress * 65;
    const alpha1 = Math.max(0, (1.0 - waveProgress) * (1.0 - t * 0.5));

    // Dış genişleyen dalga 1
    ctx.strokeStyle = `rgba(234, 88, 12, ${alpha1})`;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(sx, sy, r1, 0, Math.PI * 2);
    ctx.stroke();

    // İkinci iç dalga
    const wave2 = ((elapsed + 600) % 1200) / 1200;
    const r2 = 15 + wave2 * 65;
    const alpha2 = Math.max(0, (1.0 - wave2) * (1.0 - t * 0.5));
    ctx.strokeStyle = `rgba(249, 115, 22, ${alpha2})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sx, sy, r2, 0, Math.PI * 2);
    ctx.stroke();

    // Sabit hedef reticle (Crosshair)
    ctx.strokeStyle = "#ea580c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    // Merkez daire
    ctx.arc(sx, sy, 10, 0, Math.PI * 2);
    ctx.stroke();

    // Çapraz/Düz çizgiler
    ctx.beginPath();
    ctx.moveTo(sx - 26, sy); ctx.lineTo(sx - 12, sy);
    ctx.moveTo(sx + 12, sy); ctx.lineTo(sx + 26, sy);
    ctx.moveTo(sx, sy - 26); ctx.lineTo(sx, sy - 12);
    ctx.moveTo(sx, sy + 12); ctx.lineTo(sx, sy + 26);
    ctx.stroke();

    // Merkez parlayan nokta
    ctx.fillStyle = "#ea580c";
    ctx.beginPath();
    ctx.arc(sx, sy, 4, 0, Math.PI * 2);
    ctx.fill();

    // Etiket ve Koordinat Balonu
    ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
    ctx.strokeStyle = "#ea580c";
    ctx.lineWidth = 1.5;
    const labelText = `${b.label || 'HEDEF'} • Y: ${b.x.toFixed(2)} X: ${b.y.toFixed(2)}`;
    ctx.font = "bold 12px monospace";
    const textWidth = ctx.measureText(labelText).width;
    const bx = sx + 18;
    const by = sy - 34;
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(bx, by, textWidth + 14, 24, 4) : ctx.rect(bx, by, textWidth + 14, 24);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#ea580c";
    ctx.fillText(labelText, bx + 7, by + 16);

    ctx.restore();

    // Animasyon devam ettiği sürece bir sonraki kareyi iste
    this.requestRender();
  }

  drawScaleBar(ctx) {
    if (this.width < 100 || this.height < 100) return;
    const metersPerPx = 1.0 / (Math.max(0.000001, this.bs()) * this.zoom);
    const target = metersPerPx * 120.0;
    const pow10 = Math.pow(10, Math.floor(Math.log10(Math.max(0.000001, target))));
    const n = target / pow10;
    const nice = (n < 2 ? 1.0 : (n < 5 ? 2.0 : (n < 10 ? 5.0 : 10.0))) * pow10;
    const px = nice / metersPerPx;
    const y = this.height - 25;
    const x = 20;

    // Standart Türk Standart Pafta Ölçeği Tahmini (1 px ≈ 0.264 mm)
    const rawScale = metersPerPx / 0.000264583;
    const standardScales = [100, 200, 500, 1000, 2000, 5000, 10000, 25000, 50000, 100000];
    let bestScale = standardScales[0];
    let minDiff = Infinity;
    for (const sc of standardScales) {
      const diff = Math.abs(Math.log(sc) - Math.log(rawScale));
      if (diff < minDiff) {
        minDiff = diff;
        bestScale = sc;
      }
    }

    ctx.save();
    // Arka plan kutusu
    const isLight = (this.theme === "light" && !this.satelliteEnabled);
    ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.95)" : "rgba(12, 16, 24, 0.75)";
    ctx.strokeStyle = isLight ? "#fdba74" : "rgba(255, 255, 255, 0.15)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.rect(x - 8, y - 28, Math.max(px + 16, 110), 38);
    ctx.fill();
    ctx.stroke();

    // Standart Pafta Ölçeği Metni
    ctx.fillStyle = isLight ? "#ea580c" : "#58a6ff";
    ctx.font = "bold 11px -apple-system, monospace";
    ctx.fillText(`ÖLÇEK: 1/${bestScale.toLocaleString()}`, x, y - 14);

    // Çift Bölmeli Metrik Bar (Standart Pafta Formatı)
    const halfPx = px / 2;
    ctx.fillStyle = isLight ? "#ea580c" : "#ffffff";
    ctx.fillRect(x, y - 6, halfPx, 5);
    ctx.fillStyle = isLight ? "#ffffff" : "#000000";
    ctx.fillRect(x + halfPx, y - 6, halfPx, 5);
    ctx.strokeStyle = isLight ? "#0f172a" : "#ffffff";
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y - 6, px, 5);

    // Uç işaretleri ve Değer
    ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
    ctx.font = "10px monospace";
    const label = (nice >= 1000) ? `${(nice / 1000).toFixed(1)} km` : `${nice.toFixed(0)} m`;
    ctx.fillText("0", x - 2, y + 8);
    ctx.fillText(label, x + px - 12, y + 8);
    ctx.restore();
  }

  // Serbest Çokgen Alanı Rozeti (Merkezde Çift Satır: Alan ve Çevre)
  drawAreaBadge(ctx, mx, my, area, per) {
    const line1 = `ALAN: ${area.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m²`;
    const line2 = `ÇEVRE: ${per.toFixed(2)} m`;

    ctx.save();
    ctx.translate(mx, my);

    ctx.font = "bold 11.5px monospace";
    const w1 = ctx.measureText(line1).width;
    ctx.font = "10.5px monospace";
    const w2 = ctx.measureText(line2).width;

    const boxW = Math.max(w1, w2) + 18;
    const boxH = 36;
    const boxX = -boxW / 2;
    const boxY = -boxH / 2;

    const isLight = (this.theme === "light" && !this.satelliteEnabled);
    ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.96)" : "rgba(10, 14, 22, 0.92)";
    ctx.strokeStyle = "#ea580c";
    ctx.lineWidth = 1.4;

    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    ctx.fillStyle = "#ea580c";
    ctx.fillRect(boxX, boxY, 3, boxH);

    ctx.textAlign = "center";
    ctx.fillStyle = "#ea580c";
    ctx.font = "bold 11.5px monospace";
    ctx.fillText(line1, 1.5, -4);

    ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
    ctx.font = "10.5px monospace";
    ctx.fillText(line2, 1.5, 11);

    ctx.restore();
  }

  // 3 Nokta Açı Ölçümü Yayı ve Rozeti
  drawAngleArcAndBadge(ctx, A, B, C) {
    const v1x = A.x - B.x, v1y = A.y - B.y;
    const v2x = C.x - B.x, v2y = C.y - B.y;
    const d1 = Math.hypot(v1x, v1y);
    const d2 = Math.hypot(v2x, v2y);
    if (d1 < 1e-6 || d2 < 1e-6) return;

    const dot = (v1x * v2x + v1y * v2y) / (d1 * d2);
    const rad = Math.acos(Math.max(-1.0, Math.min(1.0, dot)));
    const deg = rad * 180.0 / Math.PI;
    const gon = rad * 200.0 / Math.PI;

    const bx = this.sx(B.x, B.y);
    const by = this.sy(B.x, B.y);
    const ang1 = Math.atan2(this.sy(A.x, A.y) - by, this.sx(A.x, A.y) - bx);
    const ang2 = Math.atan2(this.sy(C.x, C.y) - by, this.sx(C.x, C.y) - bx);

    // Açı Yayı Çizimi
    ctx.save();
    ctx.strokeStyle = "#ea580c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    let diff = ang2 - ang1;
    while (diff < -Math.PI) diff += Math.PI * 2;
    while (diff > Math.PI) diff -= Math.PI * 2;
    const anticlockwise = diff < 0;
    ctx.arc(bx, by, 28, ang1, ang2, anticlockwise);
    ctx.stroke();

    // Açı rozeti
    const midAngle = ang1 + diff / 2;
    const badgeX = bx + Math.cos(midAngle) * 52;
    const badgeY = by + Math.sin(midAngle) * 52;

    const text = `α: ${deg.toFixed(2)}° (${gon.toFixed(2)} gon)`;
    ctx.font = "bold 11px monospace";
    const textW = ctx.measureText(text).width;
    const boxW = textW + 14;
    const boxH = 19;

    const isLight = (this.theme === "light" && !this.satelliteEnabled);
    ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.96)" : "rgba(10, 14, 22, 0.92)";
    ctx.strokeStyle = "#ea580c";
    ctx.lineWidth = 1.2;
    ctx.fillRect(badgeX - boxW / 2, badgeY - boxH / 2, boxW, boxH);
    ctx.strokeRect(badgeX - boxW / 2, badgeY - boxH / 2, boxW, boxH);

    ctx.fillStyle = "#ea580c";
    ctx.fillRect(badgeX - boxW / 2, badgeY - boxH / 2, 3, boxH);

    ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, badgeX + 1.5, badgeY + 0.5);

    ctx.restore();
  }

  // Kırık Hat Çoklu Ölçüm Özet Rozeti (Toplam Mesafe & Segment Sayısı)
  drawPolylineSummaryBadge(ctx, mx, my, totalDist, segCount, isFinished = false) {
    const text = isFinished 
      ? `✔ TOPLAM: ${totalDist.toFixed(3)} m (${segCount} segment)` 
      : `Σ TOPLAM: ${totalDist.toFixed(3)} m (${segCount} seg)`;

    ctx.save();
    ctx.font = "bold 12px monospace";
    const textW = ctx.measureText(text).width;
    const boxW = textW + 20;
    const boxH = 26;

    const isLight = (this.theme === "light" && !this.satelliteEnabled);
    ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.98)" : "rgba(15, 23, 42, 0.95)";
    ctx.strokeStyle = isFinished ? "#22c55e" : "#ea580c";
    ctx.lineWidth = 1.6;

    ctx.fillRect(mx - boxW / 2, my - boxH / 2, boxW, boxH);
    ctx.strokeRect(mx - boxW / 2, my - boxH / 2, boxW, boxH);

    // Sol vurgulu dikey çizgi
    ctx.fillStyle = isFinished ? "#22c55e" : "#ea580c";
    ctx.fillRect(mx - boxW / 2, my - boxH / 2, 4, boxH);

    ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, mx + 2, my);

    ctx.restore();
  }

  // Seçili Objenin Üzerinde Yüzen Şık CAD Tabaka Rozeti (HUD Badge)
  drawSelectedEntityBadge(ctx, e) {
    if (!e || !e.points || e.points.length === 0) return;

    let bx = 0, by = 0;
    if (e.kind === "Polygon" && e.points.length >= 3) {
      let sumX = 0, sumY = 0;
      for (const p of e.points) { sumX += p.x; sumY += p.y; }
      bx = this.sx(sumX / e.points.length, sumY / e.points.length);
      by = this.sy(sumX / e.points.length, sumY / e.points.length) - 18;
    } else if (e.points.length > 1) {
      const midIdx = Math.floor(e.points.length / 2);
      bx = this.sx(e.points[midIdx].x, e.points[midIdx].y);
      by = this.sy(e.points[midIdx].x, e.points[midIdx].y) - 22;
    } else {
      bx = this.sx(e.points[0].x, e.points[0].y);
      by = this.sy(e.points[0].x, e.points[0].y) - 24;
    }

    const layerName = this.layerName(e.layer);
    const layerColor = this.color(e.layer);
    const typeName = (e.kind === "Polygon") ? "Parsel / Alan" : ((e.kind === "Point") ? "Nokta" : ((e.kind === "Line") ? "Çizgi / Hat" : e.kind));
    const text = `📁 ${layerName}  •  ${typeName}`;

    ctx.save();
    ctx.font = "bold 11px 'Segoe UI', Arial, sans-serif";
    const textW = ctx.measureText(text).width;
    const boxW = textW + 20;
    const boxH = 24;

    const isLight = (this.theme === "light" && !this.satelliteEnabled);
    ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.98)" : "rgba(15, 23, 42, 0.96)";
    ctx.strokeStyle = "#ea580c";
    ctx.lineWidth = 1.6;

    // Arka plan kutusu
    ctx.fillRect(bx - boxW / 2, by - boxH / 2, boxW, boxH);
    ctx.strokeRect(bx - boxW / 2, by - boxH / 2, boxW, boxH);

    // Tabakanın kendi renginde sol dikey şerit
    ctx.fillStyle = layerColor;
    ctx.fillRect(bx - boxW / 2, by - boxH / 2, 4.5, boxH);

    // Metin
    ctx.fillStyle = isLight ? "#0f172a" : "#f8fafc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, bx + 2, by);

    ctx.restore();
  }

  // Hatta Dik Ayak - Dik Boy Rozeti
  drawPerpendicularBadge(ctx, mx, my, dPerp, dPar) {
    const text = `Dik Boy: ${dPerp.toFixed(2)} m • Dik Ayak: ${dPar.toFixed(2)} m`;
    ctx.save();
    ctx.font = "bold 11px monospace";
    const textW = ctx.measureText(text).width;
    const boxW = textW + 14;
    const boxH = 20;

    const isLight = (this.theme === "light" && !this.satelliteEnabled);
    ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.96)" : "rgba(10, 14, 22, 0.92)";
    ctx.strokeStyle = "#388bfd";
    ctx.lineWidth = 1.3;
    ctx.fillRect(mx - boxW / 2, my - boxH / 2, boxW, boxH);
    ctx.strokeRect(mx - boxW / 2, my - boxH / 2, boxW, boxH);

    ctx.fillStyle = "#388bfd";
    ctx.fillRect(mx - boxW / 2, my - boxH / 2, 3, boxH);

    ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, mx + 1.5, my + 0.5);

    ctx.restore();
  }

  // Aktif Ölçüm Hatları, Canlı Lastik Bant (Rubberband) ve Metraj Rozetleri
  drawActiveMeasurements(ctx) {
    const pts = this.measurePts;
    const hover = this.measureHoverPt;
    if (pts.length === 0 && !hover) return;

    ctx.save();

    // 1. DISTANCE (2 Nokta Mesafe & Eğim)
    if (this.queryMode === this.QueryMode.DISTANCE) {
      if (pts.length === 1 && hover) {
        const x0 = this.sx(pts[0].x, pts[0].y);
        const y0 = this.sy(pts[0].x, pts[0].y);
        const x1 = this.sx(hover.x, hover.y);
        const y1 = this.sy(hover.x, hover.y);
        const d = Math.hypot(hover.x - pts[0].x, hover.y - pts[0].y);

        ctx.strokeStyle = "#ea580c";
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = "#ea580c";
        ctx.beginPath(); ctx.arc(x0, y0, 5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.stroke();

        ctx.beginPath(); ctx.arc(x1, y1, 4, 0, Math.PI * 2); ctx.fill();

        const angle = Math.atan2(y1 - y0, x1 - x0);
        this.drawEdgeLabelBadge(ctx, (x0 + x1) / 2, (y0 + y1) / 2, d, angle);
      } else if (pts.length >= 2) {
        const x0 = this.sx(pts[0].x, pts[0].y);
        const y0 = this.sy(pts[0].x, pts[0].y);
        const x1 = this.sx(pts[1].x, pts[1].y);
        const y1 = this.sy(pts[1].x, pts[1].y);
        const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);

        ctx.strokeStyle = "#ea580c";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.stroke();

        [pts[0], pts[1]].forEach((p) => {
          const px = this.sx(p.x, p.y);
          const py = this.sy(p.x, p.y);
          ctx.fillStyle = "#ea580c";
          ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.stroke();
        });

        const angle = Math.atan2(y1 - y0, x1 - x0);
        this.drawEdgeLabelBadge(ctx, (x0 + x1) / 2, (y0 + y1) / 2, d, angle);
      }
    }

    // 2. POLYLINE (Kırık Hat Toplam Mesafe)
    else if (this.queryMode === this.QueryMode.POLYLINE) {
      if (pts.length > 0) {
        ctx.strokeStyle = "#ea580c";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(this.sx(pts[0].x, pts[0].y), this.sy(pts[0].x, pts[0].y));
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(this.sx(pts[i].x, pts[i].y), this.sy(pts[i].x, pts[i].y));
        }
        ctx.stroke();

        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const d = Math.hypot(b.x - a.x, b.y - a.y);
          const ax = this.sx(a.x, a.y);
          const ay = this.sy(a.y, a.y);
          const bx = this.sx(b.x, b.y);
          const by = this.sy(b.y, b.y);
          const mx = (ax + bx) / 2.0;
          const my = (ay + by) / 2.0;
          const angle = Math.atan2(by - ay, bx - ax);
          this.drawEdgeLabelBadge(ctx, mx, my, d, angle, -16);

          // Kenar Orta Noktası Tutamacı (Midpoint Grip)
          if (pts.length >= 2 && (!hover || this.measureFinished)) {
            const isHoverMid = (this.hoverMeasureGrip && this.hoverMeasureGrip.type === 'midpoint' && this.hoverMeasureGrip.insertIndex === (i + 1));
            const midSize = isHoverMid ? 9 : 6;
            ctx.fillStyle = isHoverMid ? "#ea580c" : "#ffffff";
            ctx.strokeStyle = isHoverMid ? "#ffffff" : "#ea580c";
            ctx.lineWidth = isHoverMid ? 2 : 1.5;
            ctx.fillRect(mx - midSize / 2, my - midSize / 2, midSize, midSize);
            ctx.strokeRect(mx - midSize / 2, my - midSize / 2, midSize, midSize);
          }
        }

        // Köşe Tutamaçları
        pts.forEach((p, idx) => {
          const px = this.sx(p.x, p.y);
          const py = this.sy(p.x, p.y);
          const isDragged = (this.draggedMeasureGrip && this.draggedMeasureGrip.index === idx);
          const isHover = (this.hoverMeasureGrip && this.hoverMeasureGrip.type === 'vertex' && this.hoverMeasureGrip.index === idx);

          if (isDragged || isHover) {
            ctx.fillStyle = isDragged ? "#16a34a" : "#ea580c";
            ctx.beginPath();
            ctx.arc(px, py, isDragged ? 8 : 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2.5;
            ctx.stroke();

            ctx.strokeStyle = isDragged ? "rgba(22, 163, 74, 0.45)" : "rgba(234, 88, 12, 0.45)";
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(px, py, 13, 0, Math.PI * 2);
            ctx.stroke();

            const tipText = isDragged ? `N${idx + 1} Taşınıyor...` : `N${idx + 1} • Taşı / Sağ Tık: Sil`;
            ctx.font = "bold 10px 'Segoe UI', Arial, sans-serif";
            const tm = ctx.measureText(tipText);
            const tw = tm.width + 10;
            ctx.fillStyle = "rgba(15, 23, 42, 0.90)";
            ctx.fillRect(px + 10, py - 20, tw, 18);
            ctx.strokeStyle = isDragged ? "#16a34a" : "#ea580c";
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 10, py - 20, tw, 18);
            ctx.fillStyle = "#ffffff";
            ctx.textBaseline = "middle";
            ctx.fillText(tipText, px + 15, py - 11);
          } else {
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(px, py, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#ea580c";
            ctx.lineWidth = 2;
            ctx.stroke();

            ctx.font = "bold 9px monospace";
            ctx.fillStyle = "#ea580c";
            ctx.textBaseline = "bottom";
            ctx.fillText(`${idx + 1}`, px + 6, py - 4);
          }
        });

        if (hover) {
          const last = pts[pts.length - 1];
          const lx = this.sx(last.x, last.y);
          const ly = this.sy(last.x, last.y);
          const hx = this.sx(hover.x, hover.y);
          const hy = this.sy(hover.x, hover.y);
          const segD = Math.hypot(hover.x - last.x, hover.y - last.y);

          ctx.strokeStyle = "#ea580c";
          ctx.lineWidth = 1.8;
          ctx.setLineDash([5, 4]);
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(hx, hy);
          ctx.stroke();
          ctx.setLineDash([]);

          const angle = Math.atan2(hy - ly, hx - lx);
          this.drawEdgeLabelBadge(ctx, (lx + hx) / 2, (ly + hy) / 2, segD, angle);
        }

        // Kırık Hat Çoklu Ölçüm Toplam Rozeti (Canlı / Tamamlanmış)
        if (pts.length >= 2) {
          let totalDist = this.calcLength(pts, false);
          let segCount = pts.length - 1;
          if (hover && !this.measureFinished) {
            const last = pts[pts.length - 1];
            totalDist += Math.hypot(hover.x - last.x, hover.y - last.y);
            segCount++;
          }
          const targetPt = (hover && !this.measureFinished) ? hover : pts[pts.length - 1];
          const badgeX = this.sx(targetPt.x, targetPt.y);
          const badgeY = this.sy(targetPt.x, targetPt.y) - 34;
          this.drawPolylineSummaryBadge(ctx, badgeX, badgeY, totalDist, segCount, this.measureFinished);
        }
      }
    }

    // 3. FREE_AREA (Serbest Çokgen Alanı, Kenar Boyları ve Dinamik Köşe/Orta Nokta Tutamaçları)
    else if (this.queryMode === this.QueryMode.FREE_AREA) {
      const allPts = [...pts];
      if (hover && !this.measureFinished) allPts.push(hover);

      if (allPts.length >= 2) {
        // Çokgen Dolgusu ve Ana Konturu
        ctx.beginPath();
        ctx.moveTo(this.sx(allPts[0].x, allPts[0].y), this.sy(allPts[0].x, allPts[0].y));
        for (let i = 1; i < allPts.length; i++) {
          ctx.lineTo(this.sx(allPts[i].x, allPts[i].y), this.sy(allPts[i].x, allPts[i].y));
        }
        if (allPts.length >= 3) {
          ctx.closePath();
          ctx.fillStyle = "rgba(234, 88, 12, 0.22)";
          ctx.fill();
        }
        ctx.strokeStyle = "#ea580c";
        ctx.lineWidth = 2.4;
        ctx.stroke();

        // Kenar Uzunlukları ve Kenar Orta Noktası Tutamaçları (Midpoint Grips)
        const edgeCount = (allPts.length >= 3) ? allPts.length : allPts.length - 1;
        for (let i = 0; i < edgeCount; i++) {
          const a = allPts[i];
          const b = allPts[(i + 1) % allPts.length];
          const d = Math.hypot(b.x - a.x, b.y - a.y);
          const ax = this.sx(a.x, a.y);
          const ay = this.sy(a.x, a.y);
          const bx = this.sx(b.x, b.y);
          const by = this.sy(b.x, b.y);
          const mx = (ax + bx) / 2.0;
          const my = (ay + by) / 2.0;
          const angle = Math.atan2(by - ay, bx - ax);

          // Kenar Uzunluğu Rozeti (Orta nokta tutamacıyla çakışmaması için çizginin yukarısına ötelendi)
          if (d > 0.05) {
            this.drawEdgeLabelBadge(ctx, mx, my, d, angle, -16);
          }

          // Kenar Orta Noktası Tutamacı (Midpoint Grip: Çekilerek araya yeni köşe eklenir)
          if (pts.length >= 3 && (!hover || this.measureFinished)) {
            const isHoverMid = (this.hoverMeasureGrip && this.hoverMeasureGrip.type === 'midpoint' && this.hoverMeasureGrip.insertIndex === (i + 1));
            const midSize = isHoverMid ? 9 : 6;
            ctx.fillStyle = isHoverMid ? "#ea580c" : "#ffffff";
            ctx.strokeStyle = isHoverMid ? "#ffffff" : "#ea580c";
            ctx.lineWidth = isHoverMid ? 2 : 1.5;
            ctx.fillRect(mx - midSize / 2, my - midSize / 2, midSize, midSize);
            ctx.strokeRect(mx - midSize / 2, my - midSize / 2, midSize, midSize);

            if (isHoverMid) {
              ctx.font = "bold 10px 'Segoe UI', Arial, sans-serif";
              ctx.fillStyle = "#ea580c";
              ctx.textBaseline = "middle";
              ctx.fillText("➕ Yeni Köşe Ekle", mx + 10, my - 6);
            }
          }
        }

        // Köşe Tutamaçları (Vertex Grips: Taşınabilir ve Sağ Tıkla Silinebilir)
        pts.forEach((p, idx) => {
          const px = this.sx(p.x, p.y);
          const py = this.sy(p.x, p.y);
          const isDragged = (this.draggedMeasureGrip && this.draggedMeasureGrip.index === idx);
          const isHover = (this.hoverMeasureGrip && this.hoverMeasureGrip.type === 'vertex' && this.hoverMeasureGrip.index === idx);

          if (isDragged || isHover) {
            // Canlı Vurgulu Köşe
            ctx.fillStyle = isDragged ? "#16a34a" : "#ea580c";
            ctx.beginPath();
            ctx.arc(px, py, isDragged ? 8 : 7, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#ffffff";
            ctx.lineWidth = 2.5;
            ctx.stroke();

            // Dış Hedef Halkası
            ctx.strokeStyle = isDragged ? "rgba(22, 163, 74, 0.45)" : "rgba(234, 88, 12, 0.45)";
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.arc(px, py, 13, 0, Math.PI * 2);
            ctx.stroke();

            // Bilgi Rozeti
            const tipText = isDragged ? `K${idx + 1} Taşınıyor...` : `K${idx + 1} • Taşı / Sağ Tık: Sil`;
            ctx.font = "bold 10.5px 'Segoe UI', Arial, sans-serif";
            const tm = ctx.measureText(tipText);
            const tw = tm.width + 12;
            ctx.fillStyle = "rgba(15, 23, 42, 0.90)";
            ctx.fillRect(px + 10, py - 20, tw, 18);
            ctx.strokeStyle = isDragged ? "#16a34a" : "#ea580c";
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 10, py - 20, tw, 18);
            ctx.fillStyle = "#ffffff";
            ctx.textBaseline = "middle";
            ctx.fillText(tipText, px + 16, py - 11);
          } else {
            // Standart Şık CAD Tutamacı
            ctx.fillStyle = "#ffffff";
            ctx.beginPath();
            ctx.arc(px, py, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "#ea580c";
            ctx.lineWidth = 2;
            ctx.stroke();

            // Köşe Numarası
            ctx.font = "bold 9px monospace";
            ctx.fillStyle = "#ea580c";
            ctx.textBaseline = "bottom";
            ctx.fillText(`${idx + 1}`, px + 6, py - 4);
          }
        });

        // Merkezdeki Alan ve Çevre Rozeti
        if (allPts.length >= 3) {
          const area = this.calcArea(allPts);
          const per = this.calcLength(allPts, true);
          let cx = 0, cy = 0;
          allPts.forEach(p => { cx += p.x; cy += p.y; });
          cx /= allPts.length;
          cy /= allPts.length;

          this.drawAreaBadge(ctx, this.sx(cx, cy), this.sy(cx, cy), area, per);
        }
      }
    }

    // 4. ANGLE (3 Nokta ile Kırıklık Açısı)
    else if (this.queryMode === this.QueryMode.ANGLE) {
      if (pts.length === 1 && hover) {
        const ax = this.sx(pts[0].x, pts[0].y);
        const ay = this.sy(pts[0].x, pts[0].y);
        const hx = this.sx(hover.x, hover.y);
        const hy = this.sy(hover.x, hover.y);
        ctx.strokeStyle = "#ea580c";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.setLineDash([]);
      } else if (pts.length === 2) {
        const ax = this.sx(pts[0].x, pts[0].y);
        const ay = this.sy(pts[0].x, pts[0].y);
        const bx = this.sx(pts[1].x, pts[1].y);
        const by = this.sy(pts[1].x, pts[1].y);

        ctx.strokeStyle = "#ea580c";
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();

        if (hover) {
          const hx = this.sx(hover.x, hover.y);
          const hy = this.sy(hover.x, hover.y);
          ctx.setLineDash([5, 4]);
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(hx, hy); ctx.stroke();
          ctx.setLineDash([]);
          this.drawAngleArcAndBadge(ctx, pts[0], pts[1], hover);
        }
      } else if (pts.length >= 3) {
        const ax = this.sx(pts[0].x, pts[0].y);
        const ay = this.sy(pts[0].x, pts[0].y);
        const bx = this.sx(pts[1].x, pts[1].y);
        const by = this.sy(pts[1].x, pts[1].y);
        const cx = this.sx(pts[2].x, pts[2].y);
        const cy = this.sy(pts[2].x, pts[2].y);

        ctx.strokeStyle = "#ea580c";
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.lineTo(cx, cy); ctx.stroke();

        [pts[0], pts[1], pts[2]].forEach((p, idx) => {
          const px = this.sx(p.x, p.y);
          const py = this.sy(p.x, p.y);
          ctx.fillStyle = idx === 1 ? "#388bfd" : "#ea580c";
          ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.stroke();
        });

        this.drawAngleArcAndBadge(ctx, pts[0], pts[1], pts[2]);
      }
    }

    // 5. PERPENDICULAR (Hatta Dik Ayak - Dik Boy)
    else if (this.queryMode === this.QueryMode.PERPENDICULAR) {
      if (pts.length === 1 && hover) {
        const ax = this.sx(pts[0].x, pts[0].y);
        const ay = this.sy(pts[0].x, pts[0].y);
        const hx = this.sx(hover.x, hover.y);
        const hy = this.sy(hover.x, hover.y);
        ctx.strokeStyle = "#388bfd";
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.setLineDash([]);
      } else if (pts.length >= 2) {
        const A = pts[0];
        const B = pts[1];
        const ax = this.sx(A.x, A.y);
        const ay = this.sy(A.x, A.y);
        const bx = this.sx(B.x, B.y);
        const by = this.sy(B.x, B.y);

        ctx.strokeStyle = "#388bfd";
        ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();

        const C = (pts.length >= 3) ? pts[2] : hover;
        if (C) {
          const vx = B.x - A.x;
          const vy = B.y - A.y;
          const len2 = vx * vx + vy * vy;
          if (len2 > 1e-9) {
            const t = ((C.x - A.x) * vx + (C.y - A.y) * vy) / len2;
            const H = { x: A.x + t * vx, y: A.y + t * vy };
            const hx = this.sx(H.x, H.y);
            const hy = this.sy(H.y, H.y);
            const cx = this.sx(C.x, C.y);
            const cy = this.sy(C.x, C.y);

            const dPerp = Math.hypot(C.x - H.x, C.y - H.y);
            const dPar = t * Math.sqrt(len2);

            ctx.strokeStyle = "#ea580c";
            ctx.lineWidth = 2;
            ctx.setLineDash([5, 4]);
            ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(hx, hy); ctx.stroke();
            ctx.setLineDash([]);

            ctx.fillStyle = "#ea580c";
            ctx.beginPath(); ctx.arc(hx, hy, 5, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = "#ffffff"; ctx.lineWidth = 1.5; ctx.stroke();

            this.drawPerpendicularBadge(ctx, (cx + hx) / 2, (cy + hy) / 2, dPerp, dPar);
          }
        }
      }
    }

    ctx.restore();
  }

  // Yüksek Kontrastlı ve Çizgiye Paralel CAD Kenar Boyu Rozeti (Okunabilirlik Garantisi)
  drawEdgeLabelBadge(ctx, mx, my, lenVal, angle = 0, offsetDist = 0) {
    const text = `${lenVal.toFixed(2)} m`;
    ctx.save();
    ctx.translate(mx, my);

    if (angle !== 0) {
      let rot = angle;
      if (rot > Math.PI / 2 || rot < -Math.PI / 2) {
        rot += Math.PI;
      }
      ctx.rotate(rot);
    }

    // Çizgiye dik yönde öteleme (Orta nokta tutamaçları veya çizgiyle çakışmayı önler)
    if (offsetDist !== 0) {
      ctx.translate(0, offsetDist);
    }

    ctx.font = "bold 11px monospace";
    const textW = ctx.measureText(text).width;
    const boxW = Math.ceil(textW + 14);
    const boxH = 19;
    const boxX = -boxW / 2;
    const boxY = -boxH / 2;

    const isLight = (this.theme === "light" && !this.satelliteEnabled);
    // Güçlü kontrastlı arka plan: Uyduda veya koyu temada derin siyah/lacivert, açık temada beyaz
    ctx.fillStyle = isLight ? "rgba(255, 255, 255, 0.96)" : "rgba(10, 14, 22, 0.92)";
    ctx.strokeStyle = "#ea580c";
    ctx.lineWidth = 1.2;

    // Keskin 90° CAD rozeti
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    // Sol taraf estetik turuncu CAD çizgi vurgusu
    ctx.fillStyle = "#ea580c";
    ctx.fillRect(boxX, boxY, 3, boxH);

    // Metin: Koyu zeminde kristal beyaz, açık zeminde koyu siyah
    ctx.fillStyle = isLight ? "#0f172a" : "#ffffff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 1.5, 0.5);

    ctx.restore();
  }

  // --- KUŞBAKIŞI MİNİMAP (OVERVIEW / BIRDS EYE ENGINE) ---
  setupMinimap(canvas) {
    if (!canvas) return;
    this.minimapCanvas = canvas;
    this.minimapCtx = canvas.getContext('2d');

    // Minimap Tıklama ve Sürükleme Eventleri
    const handleMinimapInteraction = (e) => {
      const rect = this.minimapCanvas.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      const mw = this.minimapCanvas.width;
      const mh = this.minimapCanvas.height;

      // Minimap koordinatından CAD koordinatına dönüşüm
      const rangeX = Math.max(1, this.maxX - this.minX);
      const rangeY = Math.max(1, this.maxY - this.minY);
      const pad = 12;
      const usableW = mw - pad * 2;
      const usableH = mh - pad * 2;
      const scale = Math.min(usableW / rangeX, usableH / rangeY);

      const offsetX = pad + (usableW - rangeX * scale) / 2;
      const offsetY = pad + (usableH - rangeY * scale) / 2;

      const worldX = this.minX + (mx - offsetX) / scale;
      const worldY = this.maxY - (my - offsetY) / scale;

      // Kamerayı bu dünya koordinatına merkezle
      const base = Math.max(0.000001, this.bs());
      const projectCx = (this.minX + this.maxX) / 2.0;
      const projectCy = (this.minY + this.maxY) / 2.0;
      this.ox = -((worldX - projectCx) * base * this.zoom);
      this.oy = ((worldY - projectCy) * base * this.zoom);

      this.navUpdate();
      this.requestRender();
    };

    this.minimapCanvas.addEventListener('mousedown', (e) => {
      this.minimapDragging = true;
      handleMinimapInteraction(e);
    });

    window.addEventListener('mousemove', (e) => {
      if (this.minimapDragging) {
        handleMinimapInteraction(e);
      }
    });

    window.addEventListener('mouseup', () => {
      if (this.minimapDragging) {
        this.minimapDragging = false;
        this.pushViewHistory();
      }
    });
  }

  drawMinimap() {
    if (!this.minimapCanvas || !this.minimapCtx) return;
    const ctx = this.minimapCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;

    const isLight = (this.theme === "light" && !this.satelliteEnabled);
    ctx.fillStyle = isLight ? "#ffffff" : "#0c1017";
    ctx.fillRect(0, 0, w, h);

    if (this.entities.length === 0) {
      ctx.fillStyle = "#6e7681";
      ctx.font = "11px sans-serif";
      ctx.fillText("Proje Yok", w / 2 - 25, h / 2);
      return;
    }

    const rangeX = Math.max(1, this.maxX - this.minX);
    const rangeY = Math.max(1, this.maxY - this.minY);
    const pad = 10;
    const usableW = w - pad * 2;
    const usableH = h - pad * 2;
    const scale = Math.min(usableW / rangeX, usableH / rangeY);

    const offX = pad + (usableW - rangeX * scale) / 2;
    const offY = pad + (usableH - rangeY * scale) / 2;

    const mx = (x) => offX + (x - this.minX) * scale;
    const my = (y) => offY + (this.maxY - y) * scale;

    // Basitleştirilmiş çizim (Sadece tabaka renkleriyle hızlı konturlar)
    ctx.lineWidth = 1;
    const step = Math.max(1, Math.floor(this.entities.length / 400)); // En fazla 400 çizgiyle ultra hızlı render
    for (let i = 0; i < this.entities.length; i += step) {
      const e = this.entities[i];
      if (this.hidden.has(e.layer) || !e.points || e.points.length < 2) continue;
      ctx.strokeStyle = this.color(e.layer) || "#388bfd";
      ctx.beginPath();
      ctx.moveTo(mx(e.points[0].x), my(e.points[0].y));
      for (let j = 1; j < e.points.length; j++) {
        ctx.lineTo(mx(e.points[j].x), my(e.points[j].y));
      }
      if (e.kind === "Polygon") ctx.closePath();
      ctx.stroke();
    }

    // Mevcut Ekran Görüş Alanı Dikdörtgeni (Viewport Frame)
    const tl = this.worldAt(0, 0);
    const br = this.worldAt(this.width, this.height);

    const px0 = mx(tl.x);
    const py0 = my(tl.y);
    const px1 = mx(br.x);
    const py1 = my(br.y);

    const vx0 = Math.max(0, Math.min(w - 6, Math.min(px0, px1)));
    const vy0 = Math.max(0, Math.min(h - 6, Math.min(py0, py1)));
    const vx1 = Math.min(w, Math.max(6, Math.max(px0, px1)));
    const vy1 = Math.min(h, Math.max(6, Math.max(py0, py1)));

    const vw = Math.max(6, vx1 - vx0);
    const vh = Math.max(6, vy1 - vy0);

    // Yarı saydam turuncu görüş alanı (Viewport Frame)
    ctx.fillStyle = "rgba(234, 88, 12, 0.22)";
    ctx.fillRect(vx0, vy0, vw, vh);
    ctx.strokeStyle = "#ea580c";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx0, vy0, vw, vh);

    // Çerçeve kenarı
    ctx.strokeStyle = isLight ? "#fdba74" : "#30363d";
    ctx.lineWidth = 1;
    ctx.strokeRect(0, 0, w, h);
  }

  setupEvents() {
    window.addEventListener('resize', () => this.resize());
    this.updateCursor();

    // State for advanced navigation
    this.isMiddleDragging = false;
    this.isSpacePressed = false;
    this.touchPinchDist = null;
    this.touchMidX = 0;
    this.touchMidY = 0;

    // Wheel Zoom (Mouse tekerleği ile odak noktalı yumuşak yakınlaşma)
    this.canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const rect = this.canvas.getBoundingClientRect();
      const fx = e.clientX - rect.left;
      const fy = e.clientY - rect.top;
      // Fare tekerleği ve hassas touchpad kaydırması için yumuşak normalize zoom çarpanı
      const delta = Math.max(-180, Math.min(180, e.deltaY));
      const factor = Math.pow(1.0022, -delta);
      this.zoomAt(fx, fy, factor);
    }, { passive: false });

    // Mouse Down
    this.canvas.addEventListener('mousedown', (e) => {
      if (this.cameraAnimId) {
        cancelAnimationFrame(this.cameraAnimId);
        this.cameraAnimId = null;
      }
      const rect = this.canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      // Orta Tuş (Wheel Click) veya Spacebar basılıyken Sol Tuş: Anında PAN
      if (e.button === 1 || (e.button === 0 && this.isSpacePressed)) {
        e.preventDefault();
        this.isMiddleDragging = true;
        this.lastMouseX = px;
        this.lastMouseY = py;
        this.canvas.style.cursor = "grabbing";
        return;
      }

      if (e.button !== 0) return; // Sadece sol tık diğer işlemler için

      if (this.zoomWindow) {
        this.zoomWindowStart = this.worldAt(px, py);
        this.zoomWindowNow = this.zoomWindowStart;
        this.requestRender();
        return;
      }

      if (this.boxSelect) {
        this.boxSelectStart = this.worldAt(px, py);
        this.boxSelectNow = this.boxSelectStart;
        this.requestRender();
        return;
      }

      if (this.printWindow) {
        this.printWindowStart = this.worldAt(px, py);
        this.printWindowNow = this.printWindowStart;
        this.requestRender();
        return;
      }

      // Ölçüm Modunda Tutamaç Yakalama (Köşe Taşıma & Kenar Ortasından Yeni Köşe Ekleme)
      if ((this.queryMode === this.QueryMode.FREE_AREA || this.queryMode === this.QueryMode.POLYLINE) && this.measurePts.length >= 2) {
        const grip = this.findMeasureGrip(px, py);
        if (grip) {
          e.preventDefault();
          if (grip.type === 'midpoint') {
            // Kenar orta noktası tutuldu: oraya anında yeni bir köşe ekle ve sürüklemeye başla
            this.measurePts.splice(grip.insertIndex, 0, { x: grip.pt.x, y: grip.pt.y });
            this.draggedMeasureGrip = { type: 'vertex', index: grip.insertIndex };
            this.updateMeasureInfo();
          } else {
            this.draggedMeasureGrip = grip;
          }
          this.isDragging = false;
          this.canvas.style.cursor = "grabbing";
          this.requestRender();
          return;
        }
      }

      this.isDragging = true;
      this.hasMoved = false;
      this.lastMouseX = px;
      this.lastMouseY = py;
    });

    // Mouse Move
    this.canvas.addEventListener('mousemove', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      const wp = this.worldAt(px, py);
      this.lastWorldX = wp.x;
      this.lastWorldY = wp.y;
      this.navUpdate();

      // Orta tuş pan
      if (this.isMiddleDragging) {
        const dx = px - this.lastMouseX;
        const dy = py - this.lastMouseY;
        this.ox += dx;
        this.oy += dy;
        this.lastMouseX = px;
        this.lastMouseY = py;
        this.requestRender();
        return;
      }

      if (this.zoomWindow && this.zoomWindowStart) {
        this.zoomWindowNow = wp;
        this.requestRender();
        return;
      }

      if (this.boxSelect && this.boxSelectStart) {
        this.boxSelectNow = wp;
        this.requestRender();
        return;
      }

      if (this.printWindow && this.printWindowStart) {
        this.printWindowNow = wp;
        this.requestRender();
        return;
      }

      // Ölçüm Tutamacı Sürükleniyorsa (Köşe Taşıma)
      if (this.draggedMeasureGrip) {
        const snapped = this.snapPoint(px, py);
        this.measurePts[this.draggedMeasureGrip.index] = { x: snapped.x, y: snapped.y };
        this.updateMeasureInfo();
        this.requestRender();
        return;
      }

      if (this.isDragging) {
        const dx = px - this.lastMouseX;
        const dy = py - this.lastMouseY;
        if (Math.hypot(dx, dy) > 2) {
          this.hasMoved = true;
          this.ox += dx;
          this.oy += dy;
          this.lastMouseX = px;
          this.lastMouseY = py;
          this.canvas.style.cursor = "grabbing";
          this.requestRender();
        }
      } else {
        let shouldRender = false;

        // İmar Çekme Modunda Haritadan Cephe Hover Algılama
        if (this.setbackPreview && this.onSetbackEdgeClick) {
          const hEdge = this.findSetbackEdgeAt(px, py);
          if (hEdge !== this.setbackHoveredEdge) {
            this.setbackHoveredEdge = hEdge;
            this.canvas.style.cursor = (hEdge >= 0) ? "pointer" : "grab";
            shouldRender = true;
          }
        }

        // Ölçüm Tutamacı Hover Algılama (İmleç Değişimi & Görsel Vurgu)
        if ((this.queryMode === this.QueryMode.FREE_AREA || this.queryMode === this.QueryMode.POLYLINE) && this.measurePts.length >= 2) {
          const hGrip = this.findMeasureGrip(px, py);
          const oldGrip = this.hoverMeasureGrip;
          const gripChanged = (oldGrip === null && hGrip !== null) ||
                              (oldGrip !== null && hGrip === null) ||
                              (oldGrip !== null && hGrip !== null && (oldGrip.index !== hGrip.index || oldGrip.type !== hGrip.type));
          if (gripChanged) {
            this.hoverMeasureGrip = hGrip;
            shouldRender = true;
          }
          if (hGrip) {
            this.canvas.style.cursor = (hGrip.type === 'vertex') ? 'move' : 'crosshair';
          } else {
            this.updateCursor();
          }
        } else {
          if (this.hoverMeasureGrip) {
            this.hoverMeasureGrip = null;
            shouldRender = true;
          }
          this.updateCursor();
        }

        const isMeasuring = !this.measureFinished && (
          (this.queryMode === this.QueryMode.DISTANCE && this.measurePts.length === 1) ||
          (this.queryMode === this.QueryMode.POLYLINE && this.measurePts.length >= 1) ||
          (this.queryMode === this.QueryMode.FREE_AREA && this.measurePts.length >= 1) ||
          (this.queryMode === this.QueryMode.ANGLE && this.measurePts.length >= 1 && this.measurePts.length < 3) ||
          (this.queryMode === this.QueryMode.PERPENDICULAR && this.measurePts.length >= 1 && this.measurePts.length < 3)
        );

        if (this.snapEnabled) {
          const oldHit = this.snapHit;
          const snapped = this.snapPoint(px, py);
          const newHit = this.snapHit;
          const hitChanged = (oldHit === null && newHit !== null) ||
                             (oldHit !== null && newHit === null) ||
                             (oldHit !== null && newHit !== null && (oldHit.p.x !== newHit.p.x || oldHit.p.y !== newHit.p.y || oldHit.kind !== newHit.kind));
          if (hitChanged) shouldRender = true;

          if (isMeasuring) {
            this.measureHoverPt = snapped;
            shouldRender = true;
          } else if (this.measureHoverPt) {
            this.measureHoverPt = null;
            shouldRender = true;
          }
        } else {
          if (isMeasuring) {
            this.measureHoverPt = wp;
            shouldRender = true;
          } else if (this.measureHoverPt) {
            this.measureHoverPt = null;
            shouldRender = true;
          }
        }

        if (shouldRender) {
          this.requestRender();
        }
      }
    });

    // Mouse Up
    this.canvas.addEventListener('mouseup', (e) => {
      const rect = this.canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;

      // Ölçüm Tutamacı Sürüklemesi Tamamlandı
      if (this.draggedMeasureGrip) {
        this.draggedMeasureGrip = null;
        this.updateCursor();
        if (this.queryMode === this.QueryMode.FREE_AREA && this.measurePts.length >= 3) {
          const area = this.calcArea(this.measurePts);
          const per = this.calcLength(this.measurePts, true);
          if (this.onMeasureInfo) {
            this.onMeasureInfo(`✔ ALAN GÜNCELLENDİ (${this.measurePts.length} Köşe) • ALAN: ${area.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m² • ÇEVRE: ${per.toFixed(2)} m`);
          }
        } else {
          this.updateMeasureInfo();
        }
        this.requestRender();
        return;
      }

      if (this.isMiddleDragging) {
        this.isMiddleDragging = false;
        this.updateCursor();
        this.pushViewHistory();
        if (this.showMinimap && this.minimapCanvas) {
          this.lastMinimapDraw = 0;
          this.drawMinimap();
        }
        this.requestRender();
        return;
      }

      if (this.zoomWindow && this.zoomWindowStart) {
        const a = this.zoomWindowStart;
        const b = this.worldAt(px, py);
        if (Math.abs(a.x - b.x) > 0.001 && Math.abs(a.y - b.y) > 0.001) {
          this.zoomToBounds(Math.min(a.x, b.x), Math.max(a.x, b.x), Math.min(a.y, b.y), Math.max(a.y, b.y), true);
        }
        this.zoomWindow = false;
        this.zoomWindowStart = null;
        this.zoomWindowNow = null;
        if (this.onMeasureInfo) this.onMeasureInfo("Zoom pencere tamamlandı");
        return;
      }

      if (this.boxSelect && this.boxSelectStart) {
        const a = this.boxSelectStart;
        const b = this.worldAt(px, py);
        const minX = Math.min(a.x, b.x);
        const maxX = Math.max(a.x, b.x);
        const minY = Math.min(a.y, b.y);
        const maxY = Math.max(a.y, b.y);

        this.boxSelect = false;
        this.boxSelectStart = null;
        this.boxSelectNow = null;
        this.updateCursor();

        if (Math.abs(maxX - minX) > 0.01 && Math.abs(maxY - minY) > 0.01) {
          this.selectInBox(minX, maxX, minY, maxY);
        }
        this.requestRender();
        return;
      }

      if (this.printWindow && this.printWindowStart) {
        const a = this.printWindowStart;
        const b = this.worldAt(px, py);
        const minX = Math.min(a.x, b.x);
        const maxX = Math.max(a.x, b.x);
        const minY = Math.min(a.y, b.y);
        const maxY = Math.max(a.y, b.y);
        const cb = this.onPrintWindowSelected;

        this.printWindow = false;
        this.printWindowStart = null;
        this.printWindowNow = null;
        this.onPrintWindowSelected = null;
        this.updateCursor();
        this.requestRender();

        if (Math.abs(maxX - minX) > 0.05 && Math.abs(maxY - minY) > 0.05 && typeof cb === "function") {
          cb({ minX, maxX, minY, maxY });
        } else if (this.onMeasureInfo) {
          this.onMeasureInfo("A4 çıktı penceresi çok küçük — lütfen haritada sürükleyerek bir alan seçin.");
        }
        return;
      }

      if (this.isDragging) {
        if (!this.hasMoved) {
          this.handleClick(px, py);
        } else {
          this.pushViewHistory();
        }
        this.isDragging = false;
        this.updateCursor();
        if (this.showMinimap && this.minimapCanvas) {
          this.lastMinimapDraw = 0;
          this.drawMinimap();
        }
        this.requestRender();
      }
    });

    // Mouse Leave: İmleç canvas dışına çıkınca snap temizliği
    this.canvas.addEventListener('mouseleave', () => {
      if (this.snapHit) {
        this.snapHit = null;
        this.requestRender();
      }
    });

    // Prevent default context menu on right click or middle click
    this.canvas.addEventListener('contextmenu', (e) => {
      // Ölçüm modunda bir köşe tutamacına sağ tıklandıysa: O köşeyi sil / iptal et!
      if ((this.queryMode === this.QueryMode.FREE_AREA || this.queryMode === this.QueryMode.POLYLINE) && this.measurePts.length > 0) {
        const rect = this.canvas.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const py = e.clientY - rect.top;
        const grip = this.findMeasureGrip(px, py);
        if (grip && grip.type === 'vertex') {
          e.preventDefault();
          this.deleteMeasurePoint(grip.index);
          return;
        }
      }

      // Sağ tık: Seçimi veya ölçümü iptal etme / son noktayı geri alma CAD standardı
      if (this.zoomWindow) {
        e.preventDefault();
        this.cancelZoomWindow();
        return;
      }
      if (this.boxSelect) {
        e.preventDefault();
        this.cancelBoxSelect();
        return;
      }
      if (this.printWindow) {
        e.preventDefault();
        this.cancelPrintWindow();
        if (this.onMeasureInfo) this.onMeasureInfo("A4 çıktı pencere seçimi iptal edildi");
        return;
      }
      // Ölçüm modunda sağ tık: Kırık hat veya serbest alanda ölçümü bitirme (CAD standardı)
      if ((this.queryMode === this.QueryMode.POLYLINE && this.measurePts.length >= 2) ||
          (this.queryMode === this.QueryMode.FREE_AREA && this.measurePts.length >= 3)) {
        if (!this.measureFinished) {
          e.preventDefault();
          this.finishMeasure();
          return;
        }
      }
      if (this.measurePts.length > 0) {
        e.preventDefault();
        this.undoMeasure();
        return;
      }
    });

    // Double Click (Çift Tıklama: Çokgen/Kırık Hat Ölçümünü Tamamlama veya Hızlı Zoom)
    this.canvas.addEventListener('dblclick', (e) => {
      if ((this.queryMode === this.QueryMode.FREE_AREA && this.measurePts.length >= 3) ||
          (this.queryMode === this.QueryMode.POLYLINE && this.measurePts.length >= 2)) {
        e.preventDefault();
        this.finishMeasure();
        return;
      }
      const rect = this.canvas.getBoundingClientRect();
      this.zoomAt(e.clientX - rect.left, e.clientY - rect.top, 1.8, true);
    });

    // Touch Pinch-to-Zoom & Pan (Mobil / Tablet Desteği)
    this.canvas.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) {
        const t = e.touches[0];
        const rect = this.canvas.getBoundingClientRect();
        this.isDragging = true;
        this.hasMoved = false;
        this.lastMouseX = t.clientX - rect.left;
        this.lastMouseY = t.clientY - rect.top;
      } else if (e.touches.length === 2) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        this.touchPinchDist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
        const rect = this.canvas.getBoundingClientRect();
        this.touchMidX = (t1.clientX + t2.clientX) / 2 - rect.left;
        this.touchMidY = (t1.clientY + t2.clientY) / 2 - rect.top;
      }
    }, { passive: false });

    this.canvas.addEventListener('touchmove', (e) => {
      if (e.touches.length === 1 && this.isDragging) {
        const t = e.touches[0];
        const rect = this.canvas.getBoundingClientRect();
        const px = t.clientX - rect.left;
        const py = t.clientY - rect.top;
        const dx = px - this.lastMouseX;
        const dy = py - this.lastMouseY;
        if (Math.hypot(dx, dy) > 2) {
          this.hasMoved = true;
          this.ox += dx;
          this.oy += dy;
          this.lastMouseX = px;
          this.lastMouseY = py;
          this.requestRender();
        }
      } else if (e.touches.length === 2 && this.touchPinchDist) {
        e.preventDefault();
        const t1 = e.touches[0];
        const t2 = e.touches[1];
        const newDist = Math.hypot(t1.clientX - t2.clientX, t1.clientY - t2.clientY);
        const factor = newDist / this.touchPinchDist;
        const rect = this.canvas.getBoundingClientRect();
        const newMidX = (t1.clientX + t2.clientX) / 2 - rect.left;
        const newMidY = (t1.clientY + t2.clientY) / 2 - rect.top;

        // İki parmak hareketiyle hem pinch zoom hem de pan yap
        this.zoomAt(newMidX, newMidY, factor, false);
        this.ox += (newMidX - this.touchMidX);
        this.oy += (newMidY - this.touchMidY);

        this.touchPinchDist = newDist;
        this.touchMidX = newMidX;
        this.touchMidY = newMidY;
        this.requestRender();
      }
    }, { passive: false });

    this.canvas.addEventListener('touchend', (e) => {
      if (e.touches.length < 2) {
        this.touchPinchDist = null;
      }
      if (e.touches.length === 0) {
        if (this.isDragging && !this.hasMoved) {
          this.handleClick(this.lastMouseX, this.lastMouseY);
        } else {
          this.pushViewHistory();
        }
        this.isDragging = false;
        if (this.showMinimap && this.minimapCanvas) {
          this.lastMinimapDraw = 0;
          this.drawMinimap();
        }
        this.requestRender();
      }
    });

    // Keyboard Shortcuts (Klavye Kısayolları)
    window.addEventListener('keydown', (e) => {
      // Modal açıkken veya bir input aktifken kısayolları engelle
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

      if (e.code === 'Space' && !this.isSpacePressed) {
        this.isSpacePressed = true;
        this.canvas.style.cursor = "grab";
      } else if (e.key === '+' || e.key === '=' || e.code === 'NumpadAdd') {
        this.zoomIn();
      } else if (e.key === '-' || e.code === 'NumpadSubtract') {
        this.zoomOut();
      } else if (e.key === 'Home') {
        this.fitToScreen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        this.zoomPrevious();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        this.zoomNext();
      } else if (e.key === 'ArrowLeft') {
        this.ox += 50; this.requestRender(); this.pushViewHistory();
      } else if (e.key === 'ArrowRight') {
        this.ox -= 50; this.requestRender(); this.pushViewHistory();
      } else if (e.key === 'ArrowUp') {
        this.oy += 50; this.requestRender(); this.pushViewHistory();
      } else if (e.key === 'ArrowDown') {
        this.oy -= 50; this.requestRender(); this.pushViewHistory();
      } else if (e.key.toLowerCase() === 'w' && !e.ctrlKey && !e.altKey) {
        this.startZoomWindow();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (this.hoverMeasureGrip && this.hoverMeasureGrip.type === 'vertex') {
          e.preventDefault();
          this.deleteMeasurePoint(this.hoverMeasureGrip.index);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        this.isSpacePressed = false;
        this.updateCursor();
      }
    });
  }

  handleClick(px, py) {
    // İmar Çekme Mesafesi modunda haritadan kenar seçimi önceliklidir
    if (this.setbackPreview && this.onSetbackEdgeClick) {
      const edgeIdx = this.findSetbackEdgeAt(px, py);
      if (edgeIdx >= 0) {
        this.onSetbackEdgeClick(edgeIdx);
        return;
      }
    }

    if (this.queryMode === this.QueryMode.TKGM_PICK) {
      const w = this.worldAt(px, py);
      const wgs = this.toWgs84(w.x, w.y);
      if (!wgs || !Number.isFinite(wgs.lat) || !Number.isFinite(wgs.lon)) {
        if (this.onMeasureInfo) {
          this.onMeasureInfo("⚠ Coğrafi projeksiyon bulunamadı! GIS & Uydu menüsünden ITRF/ED50 dilimi seçin.");
        }
        return;
      }
      this.activeBeacon = {
        x: w.x,
        y: w.y,
        label: "Parsel aranıyor...",
        startTime: performance.now(),
        duration: 5000
      };
      this.requestRender();
      if (typeof this.onTkgmMapClick === "function") {
        this.onTkgmMapClick({ worldX: w.x, worldY: w.y, lat: wgs.lat, lon: wgs.lon, px, py });
      }
    } else if (this.queryMode === this.QueryMode.LENGTH_LABEL) {
      this.lengthLabelTap(px, py);
    } else if (this.queryMode === this.QueryMode.POINT_CAPTURE) {
      this.capturePoint(px, py);
    } else if (
      this.queryMode === this.QueryMode.DISTANCE ||
      this.queryMode === this.QueryMode.POLYLINE ||
      this.queryMode === this.QueryMode.FREE_AREA ||
      this.queryMode === this.QueryMode.ANGLE ||
      this.queryMode === this.QueryMode.PERPENDICULAR ||
      this.queryMode === this.QueryMode.COORDINATE
    ) {
      this.measureTap(px, py);
    } else {
      this.selectAt(px, py);
    }
  }

  lengthLabelTap(px, py) {
    const raw = this.worldAt(px, py);
    const searchRadiusWorld = (32 / (Math.max(0.000001, this.bs()) * this.zoom));
    const localMetas = this.queryGrid(raw.x, raw.y, searchRadiusWorld);

    let best = 28.0;
    let ba = null, bb = null;

    for (let mi = 0; mi < localMetas.length; mi++) {
      const m = localMetas[mi];
      const e = m.e;
      if (this.hidden.has(e.layer) || !this.visible(m) || e.kind === "Text" || !e.points || e.points.length < 2) continue;
      const n = (e.kind === "Polygon") ? e.points.length : e.points.length - 1;
      for (let i = 0; i < n; i++) {
        const a = e.points[i];
        const b = e.points[(i + 1) % e.points.length];
        const q = this.nearestOnSegment(raw, a, b);
        const d = Math.hypot(this.sx(q.x, q.y) - px, this.sy(q.x, q.y) - py);
        if (d < best) {
          best = d;
          ba = a;
          bb = b;
        }
      }
    }

    if (!ba || !bb) {
      if (this.onMeasureInfo) this.onMeasureInfo("Kenar bulunamadı");
      return;
    }

    const mid = { x: (ba.x + bb.x) / 2.0, y: (ba.y + bb.y) / 2.0 };
    const value = Math.hypot(ba.x - bb.x, ba.y - bb.y);
    const existing = this.lengthLabels.findIndex(l => Math.hypot(l.mid.x - mid.x, l.mid.y - mid.y) < 0.001);

    if (existing >= 0) {
      this.lengthLabels.splice(existing, 1);
      if (this.onMeasureInfo) this.onMeasureInfo("Uzunluk yazısı kaldırıldı");
    } else {
      this.lengthLabels.push({ a: ba, b: bb, mid, value });
      if (this.onMeasureInfo) this.onMeasureInfo(`Uzunluk ${value.toFixed(3)} m yazdırıldı`);
    }
    this.requestRender();
  }

  capturePoint(px, py) {
    const p = this.snapPoint(px, py);
    const kind = this.snapHit ? this.snapHit.kind : "SERBEST";
    const name = `N${this.getNextGeneratedPointNumber("N")}`;
    this.savedPoints.push({ x: p.x, y: p.y, z: p.z || 0, name, note: kind });
    this.requestRender();
    this.notifySavedPointsChanged();
    if (this.onMeasureInfo) {
      this.onMeasureInfo(`${name} • ${kind} • Y (Sağa): ${p.x.toFixed(3)} • X (Yukarı): ${p.y.toFixed(3)}`);
    }
  }

  measureTap(px, py) {
    const p = this.snapPoint(px, py);
    if (this.queryMode === this.QueryMode.COORDINATE) {
      if (this.onMeasureInfo) this.onMeasureInfo(`Y (Sağa): ${p.x.toFixed(3)} • X (Yukarı): ${p.y.toFixed(3)}`);
    } else if (this.queryMode === this.QueryMode.DISTANCE) {
      if (this.measurePts.length >= 2) this.measurePts = [];
      this.measureFinished = false;
      this.measurePts.push(p);
      this.updateMeasureInfo();
    } else if (this.queryMode === this.QueryMode.POLYLINE) {
      // Eğer önceki ölçüm tamamlanmışsa, yeni bir kırık hat başlat
      if (this.measureFinished) {
        this.measurePts = [];
        this.measureFinished = false;
      }
      // Aynı noktaya çift tıklama veya çok yakın tıklamada son noktayı tekrarlamayı engelle
      if (this.measurePts.length > 0) {
        const last = this.measurePts[this.measurePts.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) < 0.0001) {
          this.requestRender();
          return;
        }
      }
      this.measurePts.push(p);
      this.updateMeasureInfo();
    } else if (this.queryMode === this.QueryMode.FREE_AREA) {
      // Eğer önceki alan tamamlanmışsa, yeni bir alan başlat
      if (this.measureFinished) {
        this.measurePts = [];
        this.measureFinished = false;
      }
      if (this.measurePts.length > 0) {
        const last = this.measurePts[this.measurePts.length - 1];
        if (Math.hypot(p.x - last.x, p.y - last.y) < 0.0001) {
          this.requestRender();
          return;
        }
      }
      this.measurePts.push(p);
      this.updateMeasureInfo();
    } else if (this.queryMode === this.QueryMode.ANGLE) {
      if (this.measurePts.length >= 3) this.measurePts = [];
      this.measureFinished = false;
      this.measurePts.push(p);
      this.updateMeasureInfo();
    } else if (this.queryMode === this.QueryMode.PERPENDICULAR) {
      if (this.measurePts.length >= 3) this.measurePts = [];
      this.measureFinished = false;
      this.measurePts.push(p);
      this.updateMeasureInfo();
    }
    this.requestRender();
  }

  selectAt(px, py) {
    const raw = this.worldAt(px, py);
    let chosen = null;

    const searchRadiusWorld = (40 / (Math.max(0.000001, this.bs()) * this.zoom));
    const localMetas = this.queryGrid(raw.x, raw.y, searchRadiusWorld);

    if (this.queryMode === this.QueryMode.AREA) {
      for (let i = localMetas.length - 1; i >= 0; i--) {
        const m = localMetas[i];
        if (this.hidden.has(m.e.layer) || this.lockedLayers.has(m.e.layer)) continue;
        if (this.visible(m) && m.e.kind === "Polygon" && m.e.points.length >= 3 && this.pointInPolygon(px, py, m.e.points)) {
          chosen = m;
          break;
        }
      }
    } else if (this.queryMode === this.QueryMode.LENGTH) {
      let best = 35.0;
      for (let i = 0; i < localMetas.length; i++) {
        const m = localMetas[i];
        const hasLinear = (m.e.points && m.e.points.length >= 2) || (m.e.kind === "Arc" && m.e.radius > 0) || (m.e.kind === "Circle" && m.e.radius > 0);
        if (this.hidden.has(m.e.layer) || this.lockedLayers.has(m.e.layer) || !this.visible(m) || m.e.kind === "Text" || !hasLinear) continue;
        const d = this.screenDistanceToEntity(px, py, m.e);
        if (d < best) {
          best = d;
          chosen = m;
        }
      }
    } else { // SELECT Mode
      // 1) Önce doğrudan çizgi / kırık hat / yay üzerine tıklanmışsa (<= 10 px) onu yakala
      let bestLineDist = 10.0;
      for (let i = 0; i < localMetas.length; i++) {
        const m = localMetas[i];
        if (this.hidden.has(m.e.layer) || this.lockedLayers.has(m.e.layer) || !this.visible(m)) continue;
        const isOpenLinear = (m.e.kind === "Line" || m.e.kind === "Polyline" || (m.e.kind === "Arc" && m.e.radius > 0));
        if (!isOpenLinear) continue;
        const d = this.screenDistanceToEntity(px, py, m.e);
        if (d < bestLineDist) {
          bestLineDist = d;
          chosen = m;
        }
      }
      // 2) Doğrudan çizgi yoksa kapalı alan (Poligon / Parsel) içindeyse onu seç
      if (!chosen) {
        let bestPolyArea = Infinity;
        for (let i = localMetas.length - 1; i >= 0; i--) {
          const m = localMetas[i];
          if (this.hidden.has(m.e.layer) || this.lockedLayers.has(m.e.layer)) continue;
          if (this.visible(m) && m.e.kind === "Polygon" && m.e.points.length >= 3 && this.pointInPolygon(px, py, m.e.points)) {
            const ar = (m.area > 0) ? m.area : Infinity;
            if (ar < bestPolyArea) {
              bestPolyArea = ar;
              chosen = m;
            }
          }
        }
      }
      // 3) Hâlâ bulunmadıysa en yakın herhangi bir objeyi seç (40 px yarıçap)
      if (!chosen) {
        let best = 40.0;
        for (let i = 0; i < localMetas.length; i++) {
          const m = localMetas[i];
          if (this.hidden.has(m.e.layer) || this.lockedLayers.has(m.e.layer) || !this.visible(m)) continue;
          const d = this.screenDistanceToEntity(px, py, m.e);
          if (d < best) {
            best = d;
            chosen = m;
          }
        }
      }
    }

    this.selected = chosen ? chosen.e : null;
    this.boxSelectedEntities = [];

    if (this.onSelectionChanged) {
      if (chosen) {
        const e = chosen.e;
        const ep = this.getEntityEndpoints(e);
        const p = (ep && ep.start) ? ep.start : (e.points[0] || { x: 0, y: 0 });
        const len = (e.kind === "Polygon")
          ? chosen.perimeter
          : ((e.kind === "Circle")
            ? 2 * Math.PI * (e.radius || 0)
            : (ep ? ep.length : this.calcLength(e.points, false)));
        this.onSelectionChanged({
          entity: e,
          kind: e.kind,
          layer: e.layer,
          layerName: this.layerName(e.layer),
          layerColor: this.color(e.layer),
          pointsCount: e.points ? e.points.length : 1,
          text: e.text || '',
          x: p.x,
          y: p.y,
          isOpenLine: !!(ep && ep.isOpenLine),
          startPoint: ep ? ep.start : null,
          endPoint: ep ? ep.end : null,
          azimuthGon: ep ? ep.azimuthGon : null,
          area: chosen.area,
          perimeter: chosen.perimeter,
          length: len,
          queryMode: this.queryMode
        });
      } else {
        this.onSelectionChanged(null);
      }
    }

    this.requestRender();
  }
}
