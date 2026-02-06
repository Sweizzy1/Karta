/* ============================================
   EDITOR.JS - РЕДАКТОР КАРТЫ
   + Marker Icons (IconPack) - FIXED
   ============================================ */

class MapEditor {
    constructor() {
        this.isActive = false;
        this.currentTool = 'pointer';
        this.adminSession = null;
        this.currentMarkerIconId =
    (CONFIG.markerDefaults && CONFIG.markerDefaults.iconId)
        ? CONFIG.markerDefaults.iconId
        : 'STANDART';


        // DOM элементы
        this.editorOverlay = document.getElementById('editorOverlay');
        this.editorPanel = document.getElementById('editorPanel');
        this.editorModeBtn = document.getElementById('editorModeBtn');
        this.editorLoginForm = document.getElementById('editorLoginForm');
        this.editorPassword = document.getElementById('editorPassword');
        this.editorError = document.getElementById('editorError');
        this.closeEditorBtn = document.getElementById('closeEditor');
        this.exitEditorBtn = document.getElementById('exitEditor');

        // Инструменты
        this.toolBtns = document.querySelectorAll('.tool-btn');
        this.objectNameInput = document.getElementById('objectName');
        this.objectTypeSelect = document.getElementById('objectType');
        this.objectColorInput = document.getElementById('objectColor');

        // ✅ ИКОНКИ МАРКЕРОВ
        this.markerIconGroup = document.getElementById('markerIconGroup');
        this.markerIconSelect = document.getElementById('markerIcon');
        this.currentMarkerIconId = (CONFIG.markerDefaults && CONFIG.markerDefaults.iconId) ? CONFIG.markerDefaults.iconId : 'DOT';

        this.deleteObjectBtn = document.getElementById('deleteObjectBtn');
        this.saveChangesBtn = document.getElementById('saveChangesBtn');
        this.clearMapBtn = document.getElementById('clearMapBtn');

        this.setupMarkerIconSelect();
        this.setupEventListeners();
        this.checkAdminSession();

        // ✅ чтобы не было "всё скрыто" навсегда
        this.updateMarkerIconUIByType(this.objectTypeSelect ? this.objectTypeSelect.value : '');
    }

    /* ============================================
       MARKER ICON SELECT
       ============================================ */

    setupMarkerIconSelect() {
        if (!this.markerIconSelect) return;

        const list = Array.isArray(CONFIG.markerIcons) ? CONFIG.markerIcons : [];
        this.markerIconSelect.innerHTML = '';

        if (list.length === 0) {
            const opt = document.createElement('option');
            opt.value = 'DOT';
            opt.textContent = 'DOT (нет CONFIG.markerIcons)';
            this.markerIconSelect.appendChild(opt);
            this.currentMarkerIconId = 'DOT';
            this.markerIconSelect.value = 'DOT';
            return;
        }

        for (const it of list) {
            if (!it || !it.id) continue;
            const opt = document.createElement('option');
            opt.value = it.id;
            opt.textContent = it.name || it.id;
            this.markerIconSelect.appendChild(opt);
        }

        // выставить дефолт безопасно
        const desired = this.currentMarkerIconId || (CONFIG.markerDefaults && CONFIG.markerDefaults.iconId) || 'DOT';
        const has = [...this.markerIconSelect.options].some(o => o.value === desired);
        this.markerIconSelect.value = has ? desired : (this.markerIconSelect.options[0]?.value || 'DOT');
        this.currentMarkerIconId = this.markerIconSelect.value;

        this.markerIconSelect.addEventListener('change', () => {
            this.currentMarkerIconId = this.markerIconSelect.value || this.currentMarkerIconId;

            if (window.cityMap && window.cityMap.selectedObject && window.cityMap.selectedObject.type === 'marker') {
                this.updateSelectedObject();
            }
        });
    }

    getCurrentMarkerIconId() {
        return this.currentMarkerIconId;
    }

    updateMarkerIconUIByType(type) {
        if (!this.markerIconGroup) return;
        const isMarker = type === 'marker';
        this.markerIconGroup.style.display = isMarker ? 'flex' : 'none';
    }

    /* ============================================
       СОБЫТИЯ
       ============================================ */

    setupEventListeners() {
        if (this.editorModeBtn) this.editorModeBtn.addEventListener('click', () => this.showLoginForm());
        if (this.closeEditorBtn) this.closeEditorBtn.addEventListener('click', () => this.hideLoginForm());
        if (this.editorLoginForm) this.editorLoginForm.addEventListener('submit', (e) => this.handleLogin(e));
        if (this.exitEditorBtn) this.exitEditorBtn.addEventListener('click', () => this.exitEditor());

        this.toolBtns.forEach(btn => {
            btn.addEventListener('click', (e) => this.selectTool(e.currentTarget));
        });

        if (this.deleteObjectBtn) this.deleteObjectBtn.addEventListener('click', () => this.deleteSelectedObject());
        if (this.saveChangesBtn) this.saveChangesBtn.addEventListener('click', () => this.saveChanges());
        if (this.clearMapBtn) this.clearMapBtn.addEventListener('click', () => this.clearMap());

        if (this.objectNameInput) this.objectNameInput.addEventListener('change', () => this.updateSelectedObject());

        if (this.objectTypeSelect) {
            this.objectTypeSelect.addEventListener('change', () => {
                const t = this.objectTypeSelect.value || (window.cityMap && window.cityMap.selectedObject ? window.cityMap.selectedObject.type : '');
                this.updateMarkerIconUIByType(t);
                this.updateSelectedObject();
            });
        }

        if (this.objectColorInput) this.objectColorInput.addEventListener('change', () => this.updateSelectedObject());

        document.addEventListener('keydown', (e) => this.handleHotkeys(e));
    }

    /* ============================================
       АУТЕНТИФИКАЦИЯ
       ============================================ */

    showLoginForm() {
        if (!this.editorOverlay) return;
        this.editorOverlay.classList.remove('hidden');
        if (this.editorPassword) this.editorPassword.focus();
        if (this.editorError) this.editorError.classList.add('hidden');
    }

    hideLoginForm() {
        if (!this.editorOverlay) return;
        this.editorOverlay.classList.add('hidden');
        if (this.editorPassword) this.editorPassword.value = '';
    }

    handleLogin(e) {
        e.preventDefault();
        const password = this.editorPassword ? this.editorPassword.value : '';

        if (password === CONFIG.admin.password) {
            this.startAdminSession();
            this.hideLoginForm();
            this.enterEditor();
        } else {
            this.showError('Неверный пароль');
        }
    }

    startAdminSession() {
        const expiresAt = Date.now() + CONFIG.admin.sessionDuration;
        this.adminSession = {
            token: 'session_' + Math.random().toString(36).substr(2),
            startedAt: Date.now(),
            expiresAt: expiresAt
        };

        sessionStorage.setItem('adminSession', JSON.stringify(this.adminSession));
        console.log('%c[Editor] Сессия администратора начата', 'color: #e74c3c; font-weight: bold;');
    }

    checkAdminSession() {
        const stored = sessionStorage.getItem('adminSession');
        if (stored) {
            try {
                const session = JSON.parse(stored);
                if (session.expiresAt > Date.now()) {
                    this.adminSession = session;
                    console.log('[Editor] Активная сессия администратора восстановлена');
                } else {
                    sessionStorage.removeItem('adminSession');
                }
            } catch (e) {
                console.error('[Editor] Ошибка при восстановлении сессии:', e);
            }
        }
    }

    isAdminActive() {
        return this.adminSession && this.adminSession.expiresAt > Date.now();
    }

    showError(message) {
        if (!this.editorError) return;
        this.editorError.textContent = message;
        this.editorError.classList.remove('hidden');
        setTimeout(() => {
            this.editorError.classList.add('hidden');
        }, 3000);
    }

    /* ============================================
       РЕЖИМ РЕДАКТИРОВАНИЯ
       ============================================ */

    enterEditor() {
        if (!this.isAdminActive()) {
            this.showError('Сессия истекла. Пожалуйста, войдите заново');
            return;
        }

        this.isActive = true;
        if (window.cityMap) window.cityMap.isEditing = true;

        if (this.editorPanel) this.editorPanel.classList.remove('hidden');
        if (this.editorModeBtn) this.editorModeBtn.style.display = 'none';

        // Выбор первого инструмента по умолчанию
        if (this.toolBtns && this.toolBtns[0]) this.selectTool(this.toolBtns[0]);

        // ✅ после входа обновляем UI иконок
        this.updateMarkerIconUIByType(
            (this.currentTool === 'marker') ? 'marker' : (this.objectTypeSelect ? this.objectTypeSelect.value : '')
        );

        console.log('%c[Editor] Режим редактирования включен', 'color: #2ecc71; font-weight: bold;');
        this.showNotification('Режим редактирования включен', 'success');
        if (window.cityMap) window.cityMap.render();
    }

    exitEditor() {
        this.isActive = false;
        if (window.cityMap) window.cityMap.isEditing = false;

        if (this.editorPanel) this.editorPanel.classList.add('hidden');
        if (this.editorModeBtn) this.editorModeBtn.style.display = 'block';

        if (window.cityMap) {
            window.cityMap.deselectObject();
            window.cityMap.render();
        }

        // ✅ закрываем выбор иконки
        this.updateMarkerIconUIByType('');

        console.log('[Editor] Режим редактирования отключен');
        this.showNotification('Режим редактирования отключен');
    }

    /* ============================================
       ИНСТРУМЕНТЫ
       ============================================ */

    selectTool(btn) {
        if (!btn) return;

        this.toolBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');

        this.currentTool = btn.dataset.tool;
        if (window.cityMap) window.cityMap.currentTool = this.currentTool;

        const tool = CONFIG.tools[this.currentTool];
        if (tool && window.cityMap && window.cityMap.canvas) {
            window.cityMap.canvas.style.cursor = tool.cursor;
        }

        // ✅ если выбран инструмент marker — показать выбор иконки
        if (this.currentTool === 'marker') this.updateMarkerIconUIByType('marker');
        else this.updateMarkerIconUIByType(this.objectTypeSelect ? this.objectTypeSelect.value : '');

        console.log('[Editor] Выбран инструмент:', this.currentTool);
    }

    /* ============================================
       РЕДАКТИРОВАНИЕ ОБЪЕКТОВ
       ============================================ */

    updateSelectedObject() {
        if (!window.cityMap || !window.cityMap.selectedObject) return;

        const objectId = window.cityMap.selectedObject.id;
        const newType = (this.objectTypeSelect && this.objectTypeSelect.value) ? this.objectTypeSelect.value : window.cityMap.selectedObject.type;

        const updates = {
            name: this.objectNameInput ? this.objectNameInput.value : window.cityMap.selectedObject.name,
            type: newType,
            color: this.objectColorInput ? this.objectColorInput.value : window.cityMap.selectedObject.color,
        };

        if (newType === 'marker') {
            updates.iconId = this.markerIconSelect
                ? (this.markerIconSelect.value || this.currentMarkerIconId)
                : this.currentMarkerIconId;
        } else {
            updates.iconId = undefined;
        }

        window.cityMap.updateObject(objectId, updates);
        this.showNotification('Объект обновлён', 'success');
    }

    deleteSelectedObject() {
        if (!window.cityMap || !window.cityMap.selectedObject) {
            this.showError('Не выбран объект для удаления');
            return;
        }

        if (confirm('Удалить объект "' + (window.cityMap.selectedObject.name || 'Без названия') + '"?')) {
            const objectId = window.cityMap.selectedObject.id;
            window.cityMap.deleteObject(objectId);
            this.clearObjectForm();
            this.showNotification('Объект удалён', 'success');
        }
    }

    clearObjectForm() {
        if (this.objectNameInput) this.objectNameInput.value = '';
        if (this.objectTypeSelect) this.objectTypeSelect.value = '';
        if (this.objectColorInput) this.objectColorInput.value = '#3498db';
        this.updateMarkerIconUIByType('');
    }

    populateObjectForm(object) {
        if (!object) return;

        if (this.objectNameInput) this.objectNameInput.value = object.name || '';
        if (this.objectTypeSelect) this.objectTypeSelect.value = object.type || '';
        if (this.objectColorInput) this.objectColorInput.value = object.color || '#3498db';

        this.updateMarkerIconUIByType(object.type || '');

        if (object.type === 'marker' && this.markerIconSelect) {
            const iconId = object.iconId || this.currentMarkerIconId || 'DOT';
            this.markerIconSelect.value = iconId;
            this.currentMarkerIconId = iconId;
            this.updateMarkerIconUIByType('marker');
        }
    }

    /* ============================================
       СОХРАНЕНИЕ И ОЧИСТКА
       ============================================ */

    saveChanges() {
        if (!this.isActive) {
            this.showError('Редактор не активен');
            return;
        }

        const saved = window.cityMap ? window.cityMap.saveMapData() : false;
        if (saved) {
            this.showNotification('Все изменения сохранены', 'success');
            console.log('[Editor] Изменения сохранены');
        } else {
            this.showNotification('Ошибка сохранения', 'error');
        }
    }

    clearMap() {
        if (window.cityMap) window.cityMap.clearMapData();
        this.clearObjectForm();
        this.showNotification('Карта очищена', 'warning');
    }

    /* ============================================
       ГОРЯЧИЕ КЛАВИШИ
       ============================================ */

    handleHotkeys(e) {
        if (!this.isActive) return;

        if (e.ctrlKey && e.key === 's') {
            e.preventDefault();
            this.saveChanges();
        } else if (e.key === 'Delete') {
            this.deleteSelectedObject();
        } else if (e.key === 'Escape') {
            if (window.cityMap && window.cityMap.currentPath && window.cityMap.currentPath.length > 0) {
                window.cityMap.currentPath = [];
                window.cityMap.mousePos = null;
                window.cityMap.render();
                this.showNotification('Рисование отменено', 'warning');
            } else {
                if (window.cityMap) window.cityMap.deselectObject();
                this.clearObjectForm();
            }
        }
    }

    /* ============================================
       УВЕДОМЛЕНИЯ
       ============================================ */

    showNotification(message, type = 'info') {
        const notification = document.getElementById('notification');
        if (!notification) return;

        notification.textContent = message;
        notification.className =
            'notification ' +
            (type === 'success' ? 'success' : type === 'error' ? 'error' : type === 'warning' ? 'warning' : '');
        notification.classList.remove('hidden');

        setTimeout(() => {
            notification.classList.add('hidden');
        }, 3000);
    }
}

document.addEventListener('DOMContentLoaded', () => {
    console.log('%c[Editor] Инициализация редактора...', 'color: #e74c3c; font-weight: bold;');
    window.mapEditor = new MapEditor();
});
