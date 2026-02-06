/* ============================================
   CONFIG.JS - КОНФИГУРАЦИЯ ПРИЛОЖЕНИЯ
   ============================================ */

const CONFIG = {
    admin: {
        password: 'admin123', // ИЗМЕНИ НА РЕАЛЬНЫЙ!
        sessionDuration: 3600000,
    },

    map: {
        width: window.innerWidth,
        height: window.innerHeight,
        zoomMin: 0.5,
        zoomMax: 5,
        zoomDefault: 1,
        panSpeed: 0.1,
        gridSize: 20,
        enableSnapping: true,
    },

    styles: {
        buildings: {
            residential: '#9b59b6',
            government: '#34495e',
            healthcare: '#e74c3c',
            police: '#2980b9',
            business: '#f39c12',
        },

        lines: {
            street: '#7f8c8d',
            border: '#95a5a6',
            selected: '#3498db',
            width: 3,
            selectedWidth: 4,
        },

        editor: {
            selection: '#3498db',
            selectionAlpha: 0.2,
            grid: '#ecf0f1',
            gridAlpha: 0.1,
            hoverAlpha: 0.3,
        },

        text: {
            primary: '#2c3e50',
            secondary: '#7f8c8d',
            light: '#ecf0f1',
            size: 12,
            fontFamily: '-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, sans-serif',
        },

        districts: {
            defaultAlpha: 0.15,
            hoverAlpha: 0.25,
            selectedAlpha: 0.35,
        },
    },

    objectTypes: {
        street: { name: 'Улица', icon: '🛣️' },
        residential: { name: 'Жилой дом', icon: '🏠' },
        government: { name: 'Государственное учреждение', icon: '🏛️' },
        healthcare: { name: 'Медицинское учреждение', icon: '🏥' },
        police: { name: 'Полиция', icon: '🚔' },
        business: { name: 'Бизнес', icon: '🏢' },
        district: { name: 'Район', icon: '📍' },
        marker: { name: 'Маркер', icon: '📌' },
    },

    // ✅ СЛОИ: ключи совпадают с object.type
    layers: {
        boundaries: { name: 'Границы', enabled: true, zIndex: 0 },

        street: { name: 'Улицы', enabled: true, zIndex: 1 },
        'street-names': { name: 'Названия улиц', enabled: false, zIndex: 2 },

        district: { name: 'Районы', enabled: false, zIndex: 0 },

        'house-numbers': { name: 'Номера домов', enabled: false, zIndex: 3 },

        residential: { name: 'Жилые дома', enabled: true, zIndex: 4 },
        government: { name: 'Государственные учреждения', enabled: true, zIndex: 4 },
        healthcare: { name: 'Медицинские учреждения', enabled: true, zIndex: 4 },
        police: { name: 'Полиция', enabled: true, zIndex: 4 },
        business: { name: 'Бизнес', enabled: true, zIndex: 4 },

        markers: { name: 'Маркеры', enabled: true, zIndex: 5 },
    },

    storage: {
        type: 'localStorage',
        key: 'kartaGVCRP_mapData',
    },

    tools: {
        pointer: { name: 'Выбор', cursor: 'pointer' },
        street: { name: 'Рисовать улицу', cursor: 'crosshair' },
        marker: { name: 'Добавить маркер', cursor: 'cell' },
        district: { name: 'Выделить район', cursor: 'crosshair' },
    },

    markers: {
        size: 40,
        strokeWidth: 2,
        selectedStrokeWidth: 3,
    },

    // ✅ ИКОНКИ МАРКЕРОВ (PNG из папки IconPack)
    markerIcons: [
        { id: 'STANDART', name: 'STANDART', src: './IconPack/STANDART.png' },
        { id: 'DOT',   name: 'DOT',   src: './IconPack/DOT.png' },
        { id: 'FIRE',  name: 'FIRE',  src: './IconPack/FIRE.png' },
        { id: 'WSP',   name: 'WSP',   src: './IconPack/WSP.png' },
        { id: 'OCSO',  name: 'OCSO',  src: './IconPack/OCSO.png' },
        { id: 'Medic', name: 'Medic', src: './IconPack/Medic.png' },
    ],

    markerDefaults: {
        iconId: 'STANDART',
    },

    animations: {
        duration: 300,
        easing: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
    },

    hotkeys: {
        save: 'Ctrl+S',
        delete: 'Delete',
        deselect: 'Escape',
        undo: 'Ctrl+Z',
        redo: 'Ctrl+Y',
    },

    defaultTheme: 'light',

    defaultMapData: {
        version: '1.0',
        objects: [],
        metadata: {
            createdAt: new Date().toISOString(),
            lastUpdated: new Date().toISOString(),
        }
    },
};

// ✅ Фон-карта (SVG)
CONFIG.background = {
    url: './ГуглКартаGVCRP.svg',
    x: 0,
    y: 0,
    scale: 1,
    alpha: 1,
    enabled: true,
    width: null,
    height: null,
    offsetX: 0,
    offsetY: 0,

    // можно добавить если хочешь авто-fit/центр:
    fitOnLoad: true,
    centerOnLoad: true,
    padding: 40,
};

console.log('%c[CONFIG] Конфигурация загружена', 'color: #2ecc71; font-weight: bold;');
