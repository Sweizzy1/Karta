/* ============================================
   APP.JS - ГЛАВНЫЙ КОНТРОЛЛЕР
   ============================================ */

class MapApplication {
    constructor() {
        this.map = null;
        this.editor = null;
        this.ui = null;

        this.initialize();
    }

    initialize() {
        console.log('%c[App] Инициализация приложения...', 'color: #f39c12; font-weight: bold;');

        this.loadTheme();

        const checkReady = setInterval(() => {
            if (window.cityMap && window.mapEditor) {
                clearInterval(checkReady);

                this.map = window.cityMap;
                this.editor = window.mapEditor;
                this.ui = new UIController();

                this.setupConnections();
                console.log('%c[App] Приложение готово!', 'color: #2ecc71; font-weight: bold;');
            }
        }, 50);
    }

    setupConnections() {
        // Показывать свойства выбранного объекта в редакторе
        const originalSelect = this.map.selectObject.bind(this.map);
        this.map.selectObject = (objectId) => {
            originalSelect(objectId);
            if (this.map.selectedObject && this.editor && this.editor.isActive) {
                this.editor.populateObjectForm(this.map.selectedObject);
            }
        };

        // Переключение слоёв
        document.querySelectorAll('.layer-toggle input').forEach(input => {
            input.addEventListener('change', (e) => {
                const layerId = e.target.dataset.layer;
                const enabled = e.target.checked;
                this.map.toggleLayer(layerId, enabled);
            });
        });

        console.log('[App] Соединения установлены');
    }

    /* ============================================
       ТЕМА
       ============================================ */

    loadTheme() {
        const savedTheme = localStorage.getItem('mapTheme') || CONFIG.defaultTheme;
        this.setTheme(savedTheme);
    }

    setTheme(theme) {
        const root = document.documentElement;
        if (theme === 'dark') root.setAttribute('data-theme', 'dark');
        else root.removeAttribute('data-theme');

        localStorage.setItem('mapTheme', theme);
        console.log('[App] Тема установлена:', theme);
    }

    toggleTheme() {
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
        const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
        this.setTheme(newTheme);
        if (this.map) this.map.render();
    }
}

/* ============================================
   UI CONTROLLER
   ============================================ */

class UIController {
    constructor() {
        this.sidebarToggle = document.getElementById('sidebarToggle');
        this.themeToggle = document.getElementById('themeToggle');
        this.sidebar = document.querySelector('.layers-panel');

        this.setupEventListeners();
        this.setupResponsive();
    }

    setupEventListeners() {
        if (this.themeToggle) {
            this.themeToggle.addEventListener('click', () => {
                if (window.app) window.app.toggleTheme();
            });
        }

        if (this.sidebarToggle) {
            this.sidebarToggle.addEventListener('click', () => {
                this.toggleSidebar();
            });
        }

        const canvas = document.getElementById('mapCanvas');
        if (canvas) {
            canvas.addEventListener('click', () => {
                if (window.innerWidth <= 768) this.closeSidebar();
            });
        }
    }

    setupResponsive() {
        window.addEventListener('resize', () => {
            if (window.cityMap) window.cityMap.resizeCanvas();
        });
    }

    toggleSidebar() {
        if (!this.sidebar) return;
        this.sidebar.style.display = this.sidebar.style.display === 'none' ? 'flex' : 'none';
    }

    closeSidebar() {
        if (!this.sidebar) return;
        if (window.innerWidth <= 768) this.sidebar.style.display = 'none';
    }

    openSidebar() {
        if (!this.sidebar) return;
        this.sidebar.style.display = 'flex';
    }
}

/* ============================================
   ИНИЦИАЛИЗАЦИЯ
   ============================================ */

document.addEventListener('DOMContentLoaded', () => {
    window.app = new MapApplication();
});

window.addEventListener('error', (e) => {
    console.error('[Global Error]', e.error);
});

window.addEventListener('unhandledrejection', (e) => {
    console.error('[Unhandled Rejection]', e.reason);
});

console.log('%c╔════════════════════════════════════╗', 'color: #3498db');
console.log('%c║  Карта города ГВЦРП - v1.0       ║', 'color: #3498db');
console.log('%c║  Система инициализирована        ║', 'color: #2ecc71');
console.log('%c╚════════════════════════════════════╝', 'color: #3498db');
