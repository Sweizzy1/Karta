/* ============================================
   MAP.JS - ОСНОВНОЙ КЛАСС КАРТЫ
   (ZOOM TO CURSOR + SVG BACKGROUND + OPTIMIZED + START CENTER)
   + Marker IconPack
   ============================================ */

class CityMap {
    constructor(canvasId) {
        this.canvas = document.getElementById(canvasId);
        this.ctx = this.canvas.getContext('2d', { alpha: false, desynchronized: true });

        // DPR
        this.dpr = window.devicePixelRatio || 1;

        // Размеры (CSS px)
        this.width = 0;
        this.height = 0;

        // Данные объектов
        this.objects = [];
        this.selectedObject = null;
        this.hoveredObject = null;

        // Слои
        this.layers = {};
        this.initializeLayers();

        // Трансформация
        this.zoom = CONFIG.map.zoomDefault;
        this.panX = 0;
        this.panY = 0;

        // Редактор
        this.isEditing = false;
        this.currentTool = 'pointer';
        this.currentPath = [];
        this.mousePos = null;

        // Панорамирование
        this._isPanning = false;
        this._panStartX = 0;
        this._panStartY = 0;

        // ===== OPTIMIZATION =====
        this._rafPending = false;
        this._needsStaticRedraw = true;
        this._lastHoverId = null;

        // Offscreen static cache (фон + слои)
        this.staticCanvas = document.createElement('canvas');
        this.staticCtx = this.staticCanvas.getContext('2d', { alpha: false, desynchronized: true });

        // Background SVG
        this.bg = {
            url: (CONFIG.background && CONFIG.background.url) ? CONFIG.background.url : './ГуглКартаGVCRP.svg',
            enabled: !(CONFIG.background && CONFIG.background.enabled === false),
            alpha: (CONFIG.background && typeof CONFIG.background.alpha === 'number') ? CONFIG.background.alpha : 1,
            x: (CONFIG.background && typeof CONFIG.background.x === 'number') ? CONFIG.background.x : 0,
            y: (CONFIG.background && typeof CONFIG.background.y === 'number') ? CONFIG.background.y : 0,
            scale: (CONFIG.background && typeof CONFIG.background.scale === 'number') ? CONFIG.background.scale : 1,
            offsetX: (CONFIG.background && typeof CONFIG.background.offsetX === 'number') ? CONFIG.background.offsetX : 0,
            offsetY: (CONFIG.background && typeof CONFIG.background.offsetY === 'number') ? CONFIG.background.offsetY : 0,
            width: (CONFIG.background && typeof CONFIG.background.width === 'number') ? CONFIG.background.width : null,
            height: (CONFIG.background && typeof CONFIG.background.height === 'number') ? CONFIG.background.height : null,

            fitOnLoad: !(CONFIG.background && CONFIG.background.fitOnLoad === false),
            centerOnLoad: !(CONFIG.background && CONFIG.background.centerOnLoad === false),
            padding: (CONFIG.background && typeof CONFIG.background.padding === 'number') ? CONFIG.background.padding : 40,

            loading: false,
            loaded: false,
            img: null,
            naturalWidth: 0,
            naturalHeight: 0,
        };

        // ✅ Marker IconPack cache
        this.markerIconImages = {};
        this._markerIconsLoaded = false;

        // Инициализация размеров canvas
        this.resizeCanvas();

        // События
        this.setupEventListeners();

        // Загрузка данных
        this.loadMapData();

        // Загрузка SVG-фона
        this.loadBackgroundSVG();

        // ✅ Загрузка PNG иконок маркеров
        this.loadMarkerIcons();

        // Первый рендер
        this.requestRender(true);
    }

    /* ============================================
       MARKER ICONS
       ============================================ */

    loadMarkerIcons() {
        const list = Array.isArray(CONFIG.markerIcons) ? CONFIG.markerIcons : [];
        if (list.length === 0) return;

        let pending = 0;
        let anyLoaded = false;

        const done = () => {
            this._markerIconsLoaded = true;
            if (anyLoaded) {
                this._needsStaticRedraw = true;
                this.requestRender(true);
            }
        };

        for (const it of list) {
            if (!it || !it.id || !it.src) continue;

            pending++;
            const img = new Image();
            img.onload = () => {
                this.markerIconImages[it.id] = img;
                anyLoaded = true;
                pending--;
                if (pending <= 0) done();
            };
            img.onerror = () => {
                pending--;
                if (pending <= 0) done();
            };
            img.src = it.src;
        }

        if (pending === 0) done();
    }

    getMarkerIconImage(iconId) {
        if (!iconId) return null;
        return this.markerIconImages[iconId] || null;
    }

    /* ============================================
       RESIZE
       ============================================ */

    resizeCanvas() {
        this.dpr = window.devicePixelRatio || 1;

        this.width = this.canvas.clientWidth;
        this.height = this.canvas.clientHeight;

        this.canvas.width = Math.floor(this.width * this.dpr);
        this.canvas.height = Math.floor(this.height * this.dpr);

        // static cache canvas
        this.staticCanvas.width = this.canvas.width;
        this.staticCanvas.height = this.canvas.height;

        // 1 единица = 1 CSS px
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.staticCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

        if (this.bg.loaded && this.bg.fitOnLoad) {
            this.setInitialViewToBackground();
        }

        this._needsStaticRedraw = true;
        this.requestRender(true);
    }

    /* ============================================
       СЛОИ
       ============================================ */

    initializeLayers() {
        this.layers = {};
        Object.keys(CONFIG.layers).forEach(layerId => {
            this.layers[layerId] = {
                ...CONFIG.layers[layerId],
                enabled: !!CONFIG.layers[layerId].enabled,
                objects: [],
            };
        });
    }

    resolveLayerIdForObject(obj) {
        if (!obj || !obj.type) return null;

        if (obj.type === 'districts') obj.type = 'district';
        if (obj.type === 'markers') obj.type = 'marker';

        if (obj.type === 'street') return 'street';
        if (obj.type === 'district') return 'district';
        if (obj.type === 'marker') return 'markers';

        if (this.layers[obj.type]) return obj.type;

        return null;
    }

    rebuildLayerIndex() {
        Object.keys(this.layers).forEach(k => (this.layers[k].objects = []));
        for (const obj of this.objects) {
            const layerId = this.resolveLayerIdForObject(obj);
            if (layerId && this.layers[layerId]) this.layers[layerId].objects.push(obj);
        }
    }

    toggleLayer(layerId, enabled) {
        if (this.layers[layerId]) {
            this.layers[layerId].enabled = enabled;
            this._needsStaticRedraw = true;
            this.requestRender(true);
        }
    }

    /* ============================================
       ОБЪЕКТЫ
       ============================================ */

    addObject(object) {
        const id = 'obj_' + Date.now() + '_' + Math.random().toString(36).slice(2, 11);
        object.id = id;
        object.createdAt = new Date().toISOString();
        object.updatedAt = new Date().toISOString();

        this.objects.push(object);

        const layerId = this.resolveLayerIdForObject(object);
        if (layerId && this.layers[layerId]) {
            this.layers[layerId].objects.push(object);
        }

        this._needsStaticRedraw = true;
        this.requestRender(true);
        return object;
    }

    updateObject(objectId, updates) {
        const object = this.objects.find(o => o.id === objectId);
        if (!object) return;

        for (const k of Object.keys(updates)) {
            if (updates[k] === undefined) delete object[k];
            else object[k] = updates[k];
        }

        object.updatedAt = new Date().toISOString();

        this.rebuildLayerIndex();
        this._needsStaticRedraw = true;
        this.requestRender(true);
    }

    deleteObject(objectId) {
        const idx = this.objects.findIndex(o => o.id === objectId);
        if (idx === -1) return;

        this.objects.splice(idx, 1);
        this.rebuildLayerIndex();
        this.deselectObject();

        this._needsStaticRedraw = true;
        this.requestRender(true);
    }

    /* ============================================
       SELECT / HOVER
       ============================================ */

    selectObject(objectId) {
        this.selectedObject = this.objects.find(o => o.id === objectId) || null;
        this.requestRender(false);
    }

    deselectObject() {
        this.selectedObject = null;
        this.requestRender(false);
    }

    hoverObject(objectId) {
        this.hoveredObject = this.objects.find(o => o.id === objectId) || null;
    }

    unhoverObject() {
        this.hoveredObject = null;
    }

    /* ============================================
       TRANSFORM
       ============================================ */

    clampZoom(z) {
        return Math.max(CONFIG.map.zoomMin, Math.min(CONFIG.map.zoomMax, z));
    }

    zoomAt(clientX, clientY, zoomFactor) {
        const oldZoom = this.zoom;
        const newZoom = this.clampZoom(oldZoom * zoomFactor);
        if (newZoom === oldZoom) return;

        const rect = this.canvas.getBoundingClientRect();
        const cx = clientX - rect.left;
        const cy = clientY - rect.top;

        const worldBefore = this.screenToWorld(cx, cy, oldZoom, this.panX, this.panY);

        this.zoom = newZoom;

        const panAfter = this.panToKeepWorldUnderCursor(cx, cy, worldBefore, newZoom);
        this.panX = panAfter.x;
        this.panY = panAfter.y;

        this._needsStaticRedraw = true;
        this.requestRender(true);
    }

    pan(dx, dy) {
        this.panX += dx;
        this.panY += dy;
        this._needsStaticRedraw = true;
        this.requestRender(true);
    }

    resetView() {
        this.zoom = CONFIG.map.zoomDefault;
        this.panX = 0;
        this.panY = 0;
        this.deselectObject();
        this._needsStaticRedraw = true;
        this.requestRender(true);
    }

    centerOnWorld(worldX, worldY) {
        this.panX = (this.width / 2) - (worldX * this.zoom);
        this.panY = (this.height / 2) - (worldY * this.zoom);
    }

    setInitialViewToBackground() {
        if (!this.bg.enabled || !this.bg.loaded || !this.bg.img) return;

        const baseW = (this.bg.width != null ? this.bg.width : this.bg.naturalWidth);
        const baseH = (this.bg.height != null ? this.bg.height : this.bg.naturalHeight);

        const bgW = baseW * this.bg.scale;
        const bgH = baseH * this.bg.scale;

        const bgX = this.bg.x + this.bg.offsetX;
        const bgY = this.bg.y + this.bg.offsetY;

        const pad = Math.max(0, this.bg.padding || 0);
        const availW = Math.max(1, this.width - pad * 2);
        const availH = Math.max(1, this.height - pad * 2);

        if (this.bg.fitOnLoad) {
            const fitZoom = Math.min(availW / bgW, availH / bgH);
            this.zoom = this.clampZoom(fitZoom);
        }

        if (this.bg.centerOnLoad) {
            const centerX = bgX + bgW / 2;
            const centerY = bgY + bgH / 2;
            this.centerOnWorld(centerX, centerY);
        }

        this._needsStaticRedraw = true;
        this.requestRender(true);
    }

    /* ============================================
       SCREEN <-> WORLD
       ============================================ */

    screenToWorld(cx, cy, zoom, panX, panY) {
        const worldX = (cx - this.width / 2) / zoom + this.width / (2 * zoom) - panX / zoom;
        const worldY = (cy - this.height / 2) / zoom + this.height / (2 * zoom) - panY / zoom;
        return { x: worldX, y: worldY };
    }

    panToKeepWorldUnderCursor(cx, cy, worldPoint, zoom) {
        const panX = (((cx - this.width / 2) / zoom) + (this.width / (2 * zoom)) - worldPoint.x) * zoom;
        const panY = (((cy - this.height / 2) / zoom) + (this.height / (2 * zoom)) - worldPoint.y) * zoom;
        return { x: panX, y: panY };
    }

    getCanvasCoordinates(e) {
        const rect = this.canvas.getBoundingClientRect();
        const cx = e.clientX - rect.left;
        const cy = e.clientY - rect.top;
        return this.screenToWorld(cx, cy, this.zoom, this.panX, this.panY);
    }

    /* ============================================
       SVG BACKGROUND
       ============================================ */

    async loadBackgroundSVG() {
        if (!this.bg.enabled || !this.bg.url) return;

        try {
            this.bg.loading = true;

            const res = await fetch(this.bg.url, { cache: 'no-cache' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);

            const svgText = await res.text();

            const vb = this.parseSvgViewBox(svgText);
            if (vb) {
                this.bg.naturalWidth = vb.width;
                this.bg.naturalHeight = vb.height;
            }

            const blob = new Blob([svgText], { type: 'image/svg+xml' });
            const blobUrl = URL.createObjectURL(blob);

            const img = new Image();
            img.onload = () => {
                this.bg.img = img;
                this.bg.loaded = true;
                this.bg.loading = false;

                if (!this.bg.naturalWidth || !this.bg.naturalHeight) {
                    this.bg.naturalWidth = img.naturalWidth || 2000;
                    this.bg.naturalHeight = img.naturalHeight || 2000;
                }

                this.setInitialViewToBackground();
                setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
            };
            img.onerror = () => {
                this.bg.loading = false;
                this.bg.loaded = false;
                console.error('[Map][BG] Ошибка загрузки SVG как Image');
            };
            img.src = blobUrl;
        } catch (e) {
            this.bg.loading = false;
            this.bg.loaded = false;
            console.error('[Map][BG] Ошибка загрузки SVG:', e);
        }
    }

    parseSvgViewBox(svgText) {
        try {
            const m = svgText.match(/viewBox\s*=\s*"([^"]+)"/i);
            if (!m) return null;
            const parts = m[1].trim().split(/[\s,]+/).map(Number);
            if (parts.length !== 4 || parts.some(n => Number.isNaN(n))) return null;
            const [minX, minY, width, height] = parts;
            return { minX, minY, width, height };
        } catch {
            return null;
        }
    }

    drawBackground(ctx) {
        if (!this.bg.enabled || !this.bg.loaded || !this.bg.img) return;

        const baseW = (this.bg.width != null ? this.bg.width : this.bg.naturalWidth);
        const baseH = (this.bg.height != null ? this.bg.height : this.bg.naturalHeight);

        const w = baseW * this.bg.scale;
        const h = baseH * this.bg.scale;

        const x = this.bg.x + this.bg.offsetX;
        const y = this.bg.y + this.bg.offsetY;

        ctx.save();
        ctx.globalAlpha = this.bg.alpha;
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        ctx.drawImage(this.bg.img, x, y, w, h);
        ctx.restore();
    }

    /* ============================================
       RENDER PIPELINE (OPTIMIZED)
       ============================================ */

    requestRender(staticChanged = false) {
        if (staticChanged) this._needsStaticRedraw = true;
        if (this._rafPending) return;
        this._rafPending = true;

        requestAnimationFrame(() => {
            this._rafPending = false;
            this.render();
        });
    }

    applyWorldTransform(ctx) {
        ctx.translate(this.width / 2, this.height / 2);
        ctx.scale(this.zoom, this.zoom);
        ctx.translate(
            -this.width / (2 * this.zoom) + this.panX / this.zoom,
            -this.height / (2 * this.zoom) + this.panY / this.zoom
        );
    }

    redrawStatic() {
        const ctx = this.staticCtx;

        ctx.save();
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--bg-primary');
        ctx.fillRect(0, 0, this.width, this.height);

        this.applyWorldTransform(ctx);
        this.drawBackground(ctx);

        const entries = Object.entries(this.layers).sort((a, b) => a[1].zIndex - b[1].zIndex);
        for (const [layerId, layer] of entries) {
            if (!layer.enabled) continue;
            this.drawLayer(layerId, layer, ctx);
        }

        if (this.isEditing) this.drawGrid(ctx);

        ctx.restore();
        this._needsStaticRedraw = false;
    }

    render() {
        if (this._needsStaticRedraw) this.redrawStatic();

        this.ctx.save();
        this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.ctx.drawImage(this.staticCanvas, 0, 0, this.width, this.height);

        this.applyWorldTransform(this.ctx);
        this.drawDynamicOverlays();

        if (this.isEditing && this.currentPath.length > 0) {
            this.drawEditorOverlay(this.ctx);
        }

        this.ctx.restore();
    }

    drawDynamicOverlays() {
        const sel = this.selectedObject;
        const hov = this.hoveredObject;

        if (!sel && !hov) return;

        const drawPathHighlight = (obj, isSelected) => {
            if (!obj || !obj.points || obj.points.length < 2) return;
            this.ctx.save();
            this.ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-primary');
            this.ctx.globalAlpha = isSelected ? 1 : 0.65;
            this.ctx.lineWidth = (isSelected ? CONFIG.styles.lines.selectedWidth : 3) / this.zoom;
            this.ctx.lineCap = 'round';
            this.ctx.lineJoin = 'round';

            this.ctx.beginPath();
            this.ctx.moveTo(obj.points[0].x, obj.points[0].y);
            for (const p of obj.points.slice(1)) this.ctx.lineTo(p.x, p.y);
            if (obj.type === 'district' && obj.points.length >= 3) this.ctx.closePath();
            this.ctx.stroke();
            this.ctx.restore();
        };

        const drawPointHighlight = (obj, isSelected) => {
            if (!obj || obj.x === undefined || obj.y === undefined) return;
            const size = CONFIG.markers.size / this.zoom;

            this.ctx.save();
            this.ctx.shadowColor = 'transparent';
            this.ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-primary');
            this.ctx.globalAlpha = isSelected ? 1 : 0.6;
            this.ctx.lineWidth = (isSelected ? CONFIG.styles.lines.selectedWidth : 2) / this.zoom;
            this.ctx.strokeRect(obj.x - size / 2, obj.y - size / 2, size, size);
            this.ctx.restore();
        };

        if (hov) {
            if (hov.points) drawPathHighlight(hov, false);
            else drawPointHighlight(hov, false);
        }

        if (sel) {
            if (sel.points) drawPathHighlight(sel, true);
            else drawPointHighlight(sel, true);
        }
    }

    /* ============================================
       DRAW HELPERS
       ============================================ */

    drawGrid(ctx = this.ctx) {
        const gridSize = CONFIG.map.gridSize;
        const gridColor = getComputedStyle(document.documentElement).getPropertyValue('--color-border');

        ctx.save();
        ctx.strokeStyle = gridColor;
        ctx.globalAlpha = 0.1;
        ctx.lineWidth = 1 / this.zoom;

        for (let x = 0; x < this.width; x += gridSize) {
            ctx.beginPath();
            ctx.moveTo(x, 0);
            ctx.lineTo(x, this.height);
            ctx.stroke();
        }

        for (let y = 0; y < this.height; y += gridSize) {
            ctx.beginPath();
            ctx.moveTo(0, y);
            ctx.lineTo(this.width, y);
            ctx.stroke();
        }

        ctx.restore();
    }

    drawLayer(layerId, layer, ctx = this.ctx) {
        if (!layer.objects || layer.objects.length === 0) return;

        if (layerId === 'district') return this.drawDistricts(layer, ctx);
        if (layerId === 'street') return this.drawStreets(layer, ctx);
        if (layerId === 'boundaries') return;

        return this.drawBuildings(layer, layerId, ctx);
    }

    drawDistricts(layer, ctx = this.ctx) {
        for (const district of layer.objects) {
            if (!district.points || district.points.length < 3) continue;

            ctx.save();
            ctx.fillStyle = district.color || '#3498db';
            ctx.globalAlpha = CONFIG.styles.districts.defaultAlpha;

            ctx.beginPath();
            ctx.moveTo(district.points[0].x, district.points[0].y);
            for (const p of district.points.slice(1)) ctx.lineTo(p.x, p.y);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            if (district.name && this.layers['district']?.enabled) {
                const c = district.centroid || this.calculateCentroid(district.points);
                this.drawText(district.name, c.x, c.y, 'center', null, ctx);
            }
        }
    }

    drawStreets(layer, ctx = this.ctx) {
        for (const street of layer.objects) {
            if (!street.points || street.points.length < 2) continue;

            ctx.save();
            ctx.strokeStyle = street.color || CONFIG.styles.lines.street;
            ctx.lineWidth = CONFIG.styles.lines.width / this.zoom;
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';

            ctx.beginPath();
            ctx.moveTo(street.points[0].x, street.points[0].y);
            for (const p of street.points.slice(1)) ctx.lineTo(p.x, p.y);
            ctx.stroke();
            ctx.restore();

            if (street.name && this.layers['street-names']?.enabled) {
                const mid = street.points[Math.floor(street.points.length / 2)];
                this.drawText(street.name, mid.x, mid.y - 15, 'center', null, ctx);
            }
        }
    }

    drawMarkerIcon(obj, size, ctx) {
        const iconId =
            obj.iconId ||
            (CONFIG.markerDefaults && CONFIG.markerDefaults.iconId) ||
            'STANDART';

        const img = this.getMarkerIconImage(iconId);
        if (!img) return false;

        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.25)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetX = 2;
        ctx.shadowOffsetY = 2;
        ctx.globalAlpha = 1;
        ctx.drawImage(img, obj.x - size / 2, obj.y - size / 2, size, size);
        ctx.restore();
        return true;
    }

    drawBuildings(layer, layerId, ctx = this.ctx) {
        for (const obj of layer.objects) {
            if (obj.x === undefined || obj.y === undefined) continue;

            const size = CONFIG.markers.size / this.zoom;

            // ✅ МАРКЕРЫ: рисуем PNG-иконкой
            if (layerId === 'markers' || obj.type === 'marker') {
                const drawn = this.drawMarkerIcon(obj, size, ctx);

                if (!drawn) {
                    const color = obj.color || getComputedStyle(document.documentElement).getPropertyValue('--color-primary') || '#3498db';

                    ctx.save();
                    ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
                    ctx.shadowBlur = 8;
                    ctx.shadowOffsetX = 2;
                    ctx.shadowOffsetY = 2;

                    ctx.fillStyle = color;
                    ctx.fillRect(obj.x - size / 2, obj.y - size / 2, size, size);

                    ctx.shadowColor = 'transparent';
                    ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
                    ctx.lineWidth = CONFIG.styles.lines.width / this.zoom;
                    ctx.strokeRect(obj.x - size / 2, obj.y - size / 2, size, size);
                    ctx.restore();
                }

                continue;
            }

            const color = obj.color || (CONFIG.styles.buildings[obj.type] || '#95a5a6');

            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
            ctx.shadowBlur = 8;
            ctx.shadowOffsetX = 2;
            ctx.shadowOffsetY = 2;

            ctx.fillStyle = color;
            ctx.globalAlpha = 1;
            ctx.fillRect(obj.x - size / 2, obj.y - size / 2, size, size);

            ctx.shadowColor = 'transparent';
            ctx.strokeStyle = 'rgba(0, 0, 0, 0.2)';
            ctx.lineWidth = CONFIG.styles.lines.width / this.zoom;
            ctx.strokeRect(obj.x - size / 2, obj.y - size / 2, size, size);
            ctx.restore();

            if (obj.name && this.layers['house-numbers']?.enabled && layerId !== 'markers') {
                this.drawText(obj.name, obj.x, obj.y, 'center', 8, ctx);
            }
        }
    }

    drawText(text, x, y, align = 'left', fontSize = null, ctx = this.ctx) {
        ctx.save();
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-primary');
        ctx.font = `${fontSize || CONFIG.styles.text.size}px ${CONFIG.styles.text.fontFamily}`;
        ctx.textAlign = align;
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = 0.85;
        ctx.fillText(text, x, y);
        ctx.restore();
    }

    drawEditorOverlay(ctx = this.ctx) {
        ctx.save();
        ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-primary');
        ctx.lineWidth = (this.currentTool === 'district' ? 2 : 3) / this.zoom;
        ctx.globalAlpha = 0.7;

        ctx.beginPath();
        ctx.moveTo(this.currentPath[0].x, this.currentPath[0].y);
        for (const p of this.currentPath.slice(1)) ctx.lineTo(p.x, p.y);
        if (this.mousePos) ctx.lineTo(this.mousePos.x, this.mousePos.y);
        ctx.stroke();

        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-primary');
        const pointSize = 5 / this.zoom;
        this.currentPath.forEach((p, i) => {
            ctx.beginPath();
            ctx.arc(p.x, p.y, pointSize, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = 'white';
            ctx.font = `bold ${10 / this.zoom}px Arial`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(String(i + 1), p.x, p.y);
            ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--color-primary');
        });

        ctx.globalAlpha = 1;
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--text-primary');
        ctx.font = `bold ${14 / this.zoom}px Arial`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.shadowColor = 'rgba(0, 0, 0, 0.3)';
        ctx.shadowBlur = 4;
        ctx.fillText('✓ КЛИК = добавить точку  |  ⊘ ДВОЙНОЙ КЛИК = завершить', 10, 10);
        ctx.restore();
    }

    /* ============================================
       INPUT EVENTS
       ============================================ */

    setupEventListeners() {
        this.canvas.addEventListener('wheel', (e) => {
            e.preventDefault();
            const zoomFactor = (e.deltaY < 0) ? 1.1 : 1 / 1.1;
            this.zoomAt(e.clientX, e.clientY, zoomFactor);
        }, { passive: false });

        this.canvas.addEventListener('mousedown', (e) => {
            if (e.button === 2) {
                this._isPanning = true;
                this._panStartX = e.clientX;
                this._panStartY = e.clientY;
            } else if (e.button === 0 && this.isEditing) {
                this.handleEditorMouseDown(e);
            }
        });

        this.canvas.addEventListener('mousemove', (e) => {
            if (this._isPanning) {
                const dx = e.clientX - this._panStartX;
                const dy = e.clientY - this._panStartY;
                this.pan(dx, dy);
                this._panStartX = e.clientX;
                this._panStartY = e.clientY;
                return;
            }

            if (this.isEditing) this.handleEditorMouseMove(e);
        });

        this.canvas.addEventListener('mouseup', () => {
            this._isPanning = false;
        });

        this.canvas.addEventListener('dblclick', (e) => {
            if (this.isEditing) this.handleEditorDoubleClick(e);
        });

        this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    }

    /* ============================================
       EDITOR EVENTS
       ============================================ */

    handleEditorMouseDown(e) {
        const point = this.getCanvasCoordinates(e);

        if (this.currentTool === 'pointer') {
            this.selectNearestObject(point);
            return;
        }

        if (this.currentTool === 'street' || this.currentTool === 'district') {
            this.currentPath.push(point);
            this.requestRender(false);
            return;
        }

        if (this.currentTool === 'marker') {
            const iconId =
                (window.mapEditor && typeof window.mapEditor.getCurrentMarkerIconId === 'function')
                    ? window.mapEditor.getCurrentMarkerIconId()
                    : ((CONFIG.markerDefaults && CONFIG.markerDefaults.iconId) ? CONFIG.markerDefaults.iconId : 'DOT');

            this.addObject({
                type: 'marker',
                x: point.x,
                y: point.y,
                name: 'Метка ' + (this.objects.filter(o => o.type === 'marker').length + 1),
                color: getComputedStyle(document.documentElement).getPropertyValue('--color-primary') || '#3498db',
                iconId: iconId,
            });

            if (window.mapEditor) window.mapEditor.showNotification('Маркер добавлен', 'success');
        }
    }

    handleEditorMouseMove(e) {
        const point = this.getCanvasCoordinates(e);
        this.mousePos = point;

        if (this.currentTool === 'pointer') {
            const id = this.getNearestObjectId(point);
            if (id !== this._lastHoverId) {
                this._lastHoverId = id;
                if (id) this.hoverObject(id);
                else this.unhoverObject();
                this.requestRender(false);
            }
            return;
        }

        this.requestRender(false);
    }

    handleEditorDoubleClick(e) {
        e.preventDefault();

        if (this.currentPath.length < 2) return;

        if (this.currentTool === 'street') {
            this.addObject({
                type: 'street',
                points: [...this.currentPath],
                name: 'Улица ' + (this.objects.filter(o => o.type === 'street').length + 1),
                color: CONFIG.styles.lines.street,
            });

            if (window.mapEditor) window.mapEditor.showNotification('Улица добавлена', 'success');
        }

        if (this.currentTool === 'district') {
            if (this.currentPath.length < 3) {
                if (window.mapEditor) window.mapEditor.showNotification('Для района нужно минимум 3 точки', 'warning');
                return;
            }

            const centroid = this.calculateCentroid(this.currentPath);
            this.addObject({
                type: 'district',
                points: [...this.currentPath],
                centroid,
                name: 'Район ' + (this.objects.filter(o => o.type === 'district').length + 1),
                color: '#3498db',
            });

            if (window.mapEditor) window.mapEditor.showNotification('Район добавлен', 'success');
        }

        this.currentPath = [];
        this.mousePos = null;

        this.requestRender(true);
    }

    selectNearestObject(point) {
        let nearest = null;
        let minDistance = 25;

        for (const obj of this.objects) {
            const d = this.distanceToObject(point, obj);
            if (d !== null && d < minDistance) {
                minDistance = d;
                nearest = obj;
            }
        }

        if (nearest) this.selectObject(nearest.id);
        else this.deselectObject();
    }

    getNearestObjectId(point) {
        let nearestId = null;
        let minDistance = 25;

        for (const obj of this.objects) {
            const d = this.distanceToObject(point, obj);
            if (d !== null && d < minDistance) {
                minDistance = d;
                nearestId = obj.id;
            }
        }

        return nearestId;
    }

    distanceToObject(point, obj) {
        if (!obj) return null;

        if (obj.x !== undefined && obj.y !== undefined) {
            return Math.hypot(obj.x - point.x, obj.y - point.y);
        }

        if (obj.points && obj.points.length > 1) {
            return this.distanceToPath(point, obj.points);
        }

        return null;
    }

    distanceToPath(point, path) {
        let minDistance = Infinity;
        for (let i = 0; i < path.length - 1; i++) {
            minDistance = Math.min(minDistance, this.distanceToSegment(point, path[i], path[i + 1]));
        }
        return minDistance;
    }

    distanceToSegment(point, p1, p2) {
        const A = point.x - p1.x;
        const B = point.y - p1.y;
        const C = p2.x - p1.x;
        const D = p2.y - p1.y;

        const dot = A * C + B * D;
        const lenSq = C * C + D * D;
        let param = -1;
        if (lenSq !== 0) param = dot / lenSq;

        let xx, yy;
        if (param < 0) { xx = p1.x; yy = p1.y; }
        else if (param > 1) { xx = p2.x; yy = p2.y; }
        else { xx = p1.x + param * C; yy = p1.y + param * D; }

        const dx = point.x - xx;
        const dy = point.y - yy;
        return Math.sqrt(dx * dx + dy * dy);
    }

    calculateCentroid(points) {
        const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }), { x: 0, y: 0 });
        return { x: sum.x / points.length, y: sum.y / points.length };
    }

    /* ============================================
       SAVE / LOAD
       ============================================ */

    saveMapData() {
        const data = {
            version: '1.0',
            objects: this.objects,
            metadata: {
                savedAt: new Date().toISOString(),
                zoomLevel: this.zoom,
                pan: { x: this.panX, y: this.panY }
            }
        };

        if (CONFIG.storage.type === 'localStorage') {
            try {
                localStorage.setItem(CONFIG.storage.key, JSON.stringify(data));
                return true;
            } catch {
                return false;
            }
        }
        return false;
    }

    loadMapData() {
        if (CONFIG.storage.type === 'localStorage') {
            try {
                const raw = localStorage.getItem(CONFIG.storage.key);
                if (raw) {
                    const parsed = JSON.parse(raw);
                    this.objects = Array.isArray(parsed.objects) ? parsed.objects : [];
                } else {
                    this.objects = [];
                }
            } catch {
                this.objects = [];
            }
        }

        this.rebuildLayerIndex();
        this._needsStaticRedraw = true;
        this.requestRender(true);
    }

    clearMapData() {
        if (confirm('Вы уверены? Все данные карты будут удалены!')) {
            this.objects = [];
            this.rebuildLayerIndex();
            localStorage.removeItem(CONFIG.storage.key);
            this.deselectObject();
            this._needsStaticRedraw = true;
            this.requestRender(true);
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.cityMap = new CityMap('mapCanvas');
});
