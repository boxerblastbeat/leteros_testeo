import { useState, useEffect, useMemo } from 'react';
import {
  Type,
  Download,
  Plus,
  Trash2,
  AlignCenterHorizontal,
  AlignCenterVertical,
  Upload,
  Save,
  Sparkles,
  ChevronDown,
  Search,
  Check,
} from 'lucide-react';
import { downloadTextFile, processSvgForLaser } from './laserGeometry';
import { useErp } from '../../../context/ErpContext';

const ENGRAVE_PRESETS_KEY = 'olivar_laser_engrave_presets_v1';

const GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Abril+Fatface&family=Alex+Brush&family=Anton&family=Barlow+Condensed:wght@600;700&family=Bebas+Neue&family=Black+Ops+One&family=Bodoni+Moda:ital,wght@0,600;1,600&family=Caveat:wght@600;700&family=Cinzel:wght@600;700&family=Cormorant+Garamond:ital,wght@0,600;1,600&family=Courier+Prime:wght@700&family=Dancing+Script:wght@600;700&family=Great+Vibes&family=Inter:wght@600;800&family=JetBrains+Mono:wght@600;700&family=Libre+Baskerville:ital,wght@0,700;1,400&family=Lobster&family=Montserrat:wght@600;800&family=Orbitron:wght@600;800&family=Oswald:wght@500;700&family=Pacifico&family=Parisienne&family=Playfair+Display:ital,wght@0,600;0,700;1,600&family=Plus+Jakarta+Sans:wght@600;800&family=Poppins:wght@600;800&family=Raleway:wght@600;800&family=Righteous&family=Roboto+Slab:wght@600;700&family=Sacramento&family=Satisfy&family=Space+Grotesk:wght@600;700&family=Teko:wght@600;700&display=swap';

const FONT_LIBRARY = [
  { name: 'Montserrat', group: 'Corporativas Sans' },
  { name: 'Poppins', group: 'Corporativas Sans' },
  { name: 'Raleway', group: 'Corporativas Sans' },
  { name: 'Inter', group: 'Corporativas Sans' },
  { name: 'Plus Jakarta Sans', group: 'Corporativas Sans' },
  { name: 'Space Grotesk', group: 'Corporativas Sans' },
  { name: 'Oswald', group: 'Impacto / Carteles' },
  { name: 'Bebas Neue', group: 'Impacto / Carteles' },
  { name: 'Anton', group: 'Impacto / Carteles' },
  { name: 'Barlow Condensed', group: 'Impacto / Carteles' },
  { name: 'Teko', group: 'Impacto / Carteles' },
  { name: 'Righteous', group: 'Impacto / Carteles' },
  { name: 'Black Ops One', group: 'Industrial / Stencil' },
  { name: 'Orbitron', group: 'Industrial / Stencil' },
  { name: 'Roboto Slab', group: 'Industrial / Stencil' },
  { name: 'JetBrains Mono', group: 'Industrial / Stencil' },
  { name: 'Courier Prime', group: 'Industrial / Stencil' },
  { name: 'Playfair Display', group: 'Elegantes / Trofeos' },
  { name: 'Cinzel', group: 'Elegantes / Trofeos' },
  { name: 'Cormorant Garamond', group: 'Elegantes / Trofeos' },
  { name: 'Bodoni Moda', group: 'Elegantes / Trofeos' },
  { name: 'Libre Baskerville', group: 'Elegantes / Trofeos' },
  { name: 'Abril Fatface', group: 'Elegantes / Trofeos' },
  { name: 'Great Vibes', group: 'Caligráficas / Regalos' },
  { name: 'Alex Brush', group: 'Caligráficas / Regalos' },
  { name: 'Parisienne', group: 'Caligráficas / Regalos' },
  { name: 'Dancing Script', group: 'Caligráficas / Regalos' },
  { name: 'Pacifico', group: 'Caligráficas / Regalos' },
  { name: 'Lobster', group: 'Caligráficas / Regalos' },
  { name: 'Satisfy', group: 'Caligráficas / Regalos' },
  { name: 'Sacramento', group: 'Caligráficas / Regalos' },
  { name: 'Caveat', group: 'Caligráficas / Regalos' },
];

const BASE_SHAPES = [
  { id: 'rect', label: 'Placa Rectangular' },
  { id: 'circle', label: 'Círculo / Medalla' },
  { id: 'oval', label: 'Óvalo' },
  { id: 'hexagon', label: 'Hexágono' },
  { id: 'keychain', label: 'Llavero c/ Argolla' },
  { id: 'shield', label: 'Escudo / Trofeo' },
];

const VECTOR_ICONS = [
  {
    id: 'none',
    label: 'Sin ícono',
    path: '',
  },
  {
    id: 'star',
    label: 'Estrella',
    path: 'M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z',
  },
  {
    id: 'crown',
    label: 'Corona',
    path: 'M3 18h18v2H3v-2zm0-2L5 7l4.5 4L12 5l2.5 6L19 7l2 9H3z',
  },
  {
    id: 'heart',
    label: 'Corazón',
    path: 'M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z',
  },
  {
    id: 'warning',
    label: 'Advertencia',
    path: 'M12 2L1 21h22L12 2zm1 15h-2v-2h2v2zm0-4h-2v-4h2v4z',
  },
  {
    id: 'arrow',
    label: 'Flecha Derecha',
    path: 'M4 11h12.17l-5.59-5.59L12 4l8 8-8 8-1.41-1.41L16.17 13H4v-2z',
  },
  {
    id: 'trophy',
    label: 'Copa / Premio',
    path: 'M19 5h-2V3H7v2H5c-1.1 0-2 .9-2 2v1c0 2.55 1.92 4.63 4.39 4.94A5.01 5.01 0 0 0 11 15.9V19H7v2h10v-2h-4v-3.1a5.01 5.01 0 0 0 3.61-2.96C19.08 12.63 21 10.55 21 8V7c0-1.1-.9-2-2-2z',
  },
];

const LAYER_MODES = [
  { id: 'fill', label: 'Grabado Relleno (Negro)', color: '#000000' },
  { id: 'line', label: 'Marcado Línea (Azul)', color: '#0000FF' },
  { id: 'cut', label: 'Corte (Rojo)', color: '#FF0000' },
];

const buildShapeSvg = ({ shape, width, height, cornerRadius, holes, holeDia, holeMargin }) => {
  const W = Math.max(20, Number(width) || 150);
  const H = Math.max(20, Number(height) || 80);
  const R = Math.max(0, Math.min(Math.min(W, H) / 2, Number(cornerRadius) || 0));
  const hd = Math.max(2, Number(holeDia) || 5);
  const hm = Math.max(hd, Number(holeMargin) || 10);

  let outline = '';
  let outlineShape = null;
  if (shape === 'rect') {
    outline = `<rect x="0" y="0" width="${W}" height="${H}" rx="${R}" ry="${R}" fill="none" stroke="#FF0000" stroke-width="0.25" />`;
    outlineShape = { tag: 'rect', props: { x: 0, y: 0, width: W, height: H, rx: R, ry: R } };
  } else if (shape === 'circle') {
    const r = Math.min(W, H) / 2;
    outline = `<circle cx="${W / 2}" cy="${H / 2}" r="${r}" fill="none" stroke="#FF0000" stroke-width="0.25" />`;
    outlineShape = { tag: 'circle', props: { cx: W / 2, cy: H / 2, r } };
  } else if (shape === 'oval') {
    outline = `<ellipse cx="${W / 2}" cy="${H / 2}" rx="${W / 2}" ry="${H / 2}" fill="none" stroke="#FF0000" stroke-width="0.25" />`;
    outlineShape = { tag: 'ellipse', props: { cx: W / 2, cy: H / 2, rx: W / 2, ry: H / 2 } };
  } else if (shape === 'hexagon') {
    const pts = Array.from({ length: 6 }, (_, i) => {
      const angle = (Math.PI / 3) * i - Math.PI / 6;
      const x = W / 2 + (W / 2) * Math.cos(angle);
      const y = H / 2 + (H / 2) * Math.sin(angle);
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    }).join(' ');
    outline = `<polygon points="${pts}" fill="none" stroke="#FF0000" stroke-width="0.25" />`;
    outlineShape = { tag: 'polygon', props: { points: pts } };
  } else if (shape === 'keychain') {
    const kr = Math.min(W, H) * 0.25;
    outline = `<rect x="0" y="0" width="${W}" height="${H}" rx="${kr}" ry="${kr}" fill="none" stroke="#FF0000" stroke-width="0.25" />`;
    outlineShape = { tag: 'rect', props: { x: 0, y: 0, width: W, height: H, rx: kr, ry: kr } };
  } else if (shape === 'shield') {
    const d = `M ${W * 0.1} 0 L ${W * 0.9} 0 Q ${W} 0 ${W} ${H * 0.12} L ${W} ${H * 0.56} Q ${W} ${H * 0.85} ${W / 2} ${H} Q 0 ${H * 0.85} 0 ${H * 0.56} L 0 ${H * 0.12} Q 0 0 ${W * 0.1} 0 Z`;
    outline = `<path d="${d}" fill="none" stroke="#FF0000" stroke-width="0.25" />`;
    outlineShape = { tag: 'path', props: { d } };
  }

  const holeCircles = [];
  if (shape === 'keychain') {
    holeCircles.push({ cx: Math.max(8, Math.min(W * 0.16, 12)), cy: H / 2, r: hd / 2 });
  } else if (holes === '2') {
    holeCircles.push({ cx: hm, cy: H / 2, r: hd / 2 });
    holeCircles.push({ cx: W - hm, cy: H / 2, r: hd / 2 });
  } else if (holes === '4') {
    holeCircles.push({ cx: hm, cy: hm, r: hd / 2 });
    holeCircles.push({ cx: W - hm, cy: hm, r: hd / 2 });
    holeCircles.push({ cx: hm, cy: H - hm, r: hd / 2 });
    holeCircles.push({ cx: W - hm, cy: H - hm, r: hd / 2 });
  } else if (holes === '1_top') {
    holeCircles.push({ cx: W / 2, cy: hm, r: hd / 2 });
  }

  return { outline, outlineShape, holeCircles, W, H };
};

export default function LaserEngraveEditor() {
  const { showToast } = useErp();

  // Cargar Google Fonts bajo demanda solo al abrir este editor
  useEffect(() => {
    const linkId = 'olivar-laser-google-fonts';
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = GOOGLE_FONTS_URL;
      document.head.appendChild(link);
    }
  }, []);

  const [plate, setPlate] = useState({
    shape: 'rect',
    width: 180,
    height: 90,
    cornerRadius: 8,
    holes: '4', // '0' | '1_top' | '2' | '4'
    holeDia: 5,
    holeMargin: 10,
    borderStyle: 'single', // 'none' | 'single' | 'double'
    iconId: 'none',
    iconSize: 16,
    iconY: 16,
  });

  const [texts, setTexts] = useState([
    {
      id: 'txt-1',
      content: 'LETREROS OLIVAR',
      font: 'Montserrat',
      size: 14,
      x: 90,
      y: 42,
      mode: 'fill',
      bold: true,
      italic: false,
      letterSpacing: 1,
    },
    {
      id: 'txt-2',
      content: 'Reconocimiento · Región de O’Higgins',
      font: 'Playfair Display',
      size: 7.5,
      x: 90,
      y: 62,
      mode: 'fill',
      bold: false,
      italic: true,
      letterSpacing: 0.4,
    },
  ]);
  const [selectedTextId, setSelectedTextId] = useState('txt-1');
  const [customSvgOverlay, setCustomSvgOverlay] = useState(null);
  const [customFonts, setCustomFonts] = useState([]); // [{ name }]
  const [fontMenuOpen, setFontMenuOpen] = useState(false);
  const [fontSearch, setFontSearch] = useState('');

  const handleUploadCustomFont = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const cleanName = file.name.replace(/\.(ttf|otf|woff2?|TTF|OTF|WOFF2?)$/, '').replace(/[^a-zA-Z0-9 _-]/g, '').trim() || `Fuente_${Date.now()}`;
      const buf = await file.arrayBuffer();
      const face = new FontFace(cleanName, buf);
      await face.load();
      document.fonts.add(face);
      setCustomFonts((prev) => (prev.some((f) => f.name === cleanName) ? prev : [{ name: cleanName }, ...prev]));
      updateSelectedText({ font: cleanName });
      showToast(`Tipografía "${cleanName}" cargada y aplicada`);
    } catch {
      showToast('No se pudo cargar la fuente (usa .ttf, .otf, .woff o .woff2)', 'error');
    }
  };
  const [presets, setPresets] = useState(() => {
    try {
      const raw = localStorage.getItem(ENGRAVE_PRESETS_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [presetName, setPresetName] = useState('');

  const selectedText = texts.find((t) => t.id === selectedTextId) || texts[0] || null;
  const geom = useMemo(() => buildShapeSvg(plate), [plate]);
  const iconObj = VECTOR_ICONS.find((i) => i.id === plate.iconId) || VECTOR_ICONS[0];

  const updateSelectedText = (patch) => {
    if (!selectedText) return;
    setTexts((prev) => prev.map((t) => (t.id === selectedText.id ? { ...t, ...patch } : t)));
  };

  const addTextLayer = () => {
    const id = `txt-${Date.now()}`;
    const next = {
      id,
      content: 'Nuevo Texto',
      font: 'Montserrat',
      size: 10,
      x: Math.round(plate.width / 2),
      y: Math.round(plate.height / 2),
      mode: 'fill',
      bold: false,
      italic: false,
      letterSpacing: 0,
    };
    setTexts((prev) => [...prev, next]);
    setSelectedTextId(id);
  };

  const removeTextLayer = (id) => {
    setTexts((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (selectedTextId === id) setSelectedTextId(next[0]?.id || null);
      return next;
    });
  };

  const handleUploadLogoSvg = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      if (!text.includes('<svg')) throw new Error('SVG inválido');
      const processed = processSvgForLaser(text, { traceMode: 'fill_black', stripBgRect: true });
      setCustomSvgOverlay({
        name: file.name,
        rawSvg: text,
        traceMode: 'fill_black',
        stripBgRect: true,
        rotate: 0,
        inner: processed.inner,
        safeDataUrl: processed.safeDataUrl,
        vbW: processed.vbW,
        vbH: processed.vbH,
        x: Math.round(plate.width / 2),
        y: Math.round(plate.height * 0.25),
        size: Math.round(Math.min(plate.width, plate.height) * 0.35),
      });
      showToast(`Logo SVG "${file.name}" montado y convertido a trazado láser`);
    } catch {
      showToast('El archivo debe ser un SVG vectorial válido', 'error');
    }
  };

  const updateLogoOverlay = (patch) => {
    setCustomSvgOverlay((prev) => {
      if (!prev) return null;
      const next = { ...prev, ...patch };
      if (patch.traceMode !== undefined || patch.stripBgRect !== undefined) {
        const processed = processSvgForLaser(next.rawSvg, {
          traceMode: next.traceMode,
          stripBgRect: next.stripBgRect,
        });
        next.inner = processed.inner;
        next.safeDataUrl = processed.safeDataUrl;
        next.vbW = processed.vbW;
        next.vbH = processed.vbH;
      }
      return next;
    });
  };

  const buildFullSvgString = () => {
    const { outline, holeCircles, W, H } = geom;
    const lines = [];
    lines.push(`<?xml version="1.0" encoding="UTF-8"?>`);
    lines.push(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${W}mm" height="${H}mm" viewBox="0 0 ${W} ${H}">`
    );
    lines.push(`  <!-- Rojo (#FF0000) = Corte | Negro (#000000) = Grabado Fill | Azul (#0000FF) = Marcado Line -->`);
    lines.push(`  <g id="corte-exterior">`);
    lines.push(`    ${outline}`);
    holeCircles.forEach((h) => {
      lines.push(
        `    <circle cx="${h.cx}" cy="${h.cy}" r="${h.r}" fill="none" stroke="#FF0000" stroke-width="0.25" />`
      );
    });
    lines.push(`  </g>`);

    if (plate.shape === 'rect' && plate.borderStyle !== 'none') {
      const inset = 5;
      const r1 = Math.max(0, (Number(plate.cornerRadius) || 0) - 2);
      lines.push(`  <g id="marco-grabado">`);
      lines.push(
        `    <rect x="${inset}" y="${inset}" width="${Math.max(5, W - inset * 2)}" height="${Math.max(5, H - inset * 2)}" rx="${r1}" ry="${r1}" fill="none" stroke="#0000FF" stroke-width="0.3" />`
      );
      if (plate.borderStyle === 'double') {
        const inset2 = 8;
        lines.push(
          `    <rect x="${inset2}" y="${inset2}" width="${Math.max(5, W - inset2 * 2)}" height="${Math.max(5, H - inset2 * 2)}" rx="${Math.max(0, r1 - 1)}" ry="${Math.max(0, r1 - 1)}" fill="none" stroke="#0000FF" stroke-width="0.25" />`
        );
      }
      lines.push(`  </g>`);
    }

    if (iconObj.path) {
      const s = plate.iconSize / 24;
      const ix = W / 2 - plate.iconSize / 2;
      const iy = plate.iconY - plate.iconSize / 2;
      lines.push(
        `  <g id="icono" transform="translate(${ix.toFixed(2)}, ${iy.toFixed(2)}) scale(${s.toFixed(4)})"><path d="${iconObj.path}" fill="#000000" /></g>`
      );
    }

    if (customSvgOverlay) {
      const scale = customSvgOverlay.size / Math.max(customSvgOverlay.vbW, customSvgOverlay.vbH);
      const rot = Number(customSvgOverlay.rotate) || 0;
      const halfW = (customSvgOverlay.vbW * scale) / 2;
      const halfH = (customSvgOverlay.vbH * scale) / 2;
      lines.push(
        `  <g id="logo-cliente" transform="translate(${customSvgOverlay.x}, ${customSvgOverlay.y}) rotate(${rot}) translate(${(-halfW).toFixed(2)}, ${(-halfH).toFixed(2)}) scale(${scale.toFixed(4)})">${customSvgOverlay.inner}</g>`
      );
    }

    lines.push(`  <g id="textos">`);
    texts.forEach((t) => {
      const fill = t.mode === 'fill' ? '#000000' : 'none';
      const stroke = t.mode === 'line' ? '#0000FF' : t.mode === 'cut' ? '#FF0000' : 'none';
      const sw = t.mode === 'fill' ? '0' : '0.25';
      const escaped = String(t.content || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      lines.push(
        `    <text x="${t.x}" y="${t.y}" font-family="${t.font}, sans-serif" font-size="${t.size}" font-weight="${t.bold ? '700' : '400'}" font-style="${t.italic ? 'italic' : 'normal'}" letter-spacing="${t.letterSpacing}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" text-anchor="middle" dominant-baseline="middle">${escaped}</text>`
      );
    });
    lines.push(`  </g>`);
    lines.push(`</svg>`);
    return lines.join('\n');
  };

  const handleDownloadSvg = () => {
    const svg = buildFullSvgString();
    downloadTextFile(
      svg,
      `grabado-${plate.shape}-${plate.width}x${plate.height}mm.svg`,
      'image/svg+xml;charset=utf-8'
    );
    showToast('Diseño SVG 1:1 mm descargado con capas por color');
  };

  const handleSavePreset = (e) => {
    e.preventDefault();
    if (!presetName.trim()) return;
    const entry = {
      id: `eng-${Date.now()}`,
      name: presetName.trim(),
      plate,
      texts,
    };
    const next = [entry, ...presets].slice(0, 30);
    setPresets(next);
    setPresetName('');
    try {
      localStorage.setItem(ENGRAVE_PRESETS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast(`Diseño "${entry.name}" guardado`);
  };

  const fontGroups = useMemo(() => {
    const map = {};
    FONT_LIBRARY.forEach((f) => {
      if (!map[f.group]) map[f.group] = [];
      map[f.group].push(f);
    });
    return Object.entries(map);
  }, []);

  return (
    <div className="grid lg:grid-cols-[360px_1fr] gap-5 items-start">
      {/* CONTROLES */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4 text-xs">
        {/* 1. FORMA Y MEDIDAS */}
        <div className="space-y-2.5">
          <div className="font-bold text-slate-700">1. Forma Base &amp; Medidas (mm)</div>
          <div className="grid grid-cols-2 gap-1.5">
            {BASE_SHAPES.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setPlate((p) => ({ ...p, shape: s.id }))}
                className={`px-2.5 py-1.5 rounded-lg font-semibold border text-[11px] transition ${
                  plate.shape === s.id
                    ? 'bg-red-50 border-red-300 text-red-800'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Ancho (mm)</label>
              <input
                type="number"
                min={20}
                max={1200}
                value={plate.width}
                onChange={(e) => setPlate((p) => ({ ...p, width: Number(e.target.value) || 40 }))}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Alto (mm)</label>
              <input
                type="number"
                min={20}
                max={1000}
                value={plate.height}
                onChange={(e) => setPlate((p) => ({ ...p, height: Number(e.target.value) || 40 }))}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Radio esq.</label>
              <input
                type="number"
                min={0}
                max={80}
                value={plate.cornerRadius}
                onChange={(e) => setPlate((p) => ({ ...p, cornerRadius: Number(e.target.value) || 0 }))}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Perforaciones</label>
              <select
                value={plate.holes}
                onChange={(e) => setPlate((p) => ({ ...p, holes: e.target.value }))}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="0">Sin hoyos</option>
                <option value="1_top">1 arriba</option>
                <option value="2">2 laterales</option>
                <option value="4">4 esquinas</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Ø Hoyo (mm)</label>
              <input
                type="number"
                step="0.5"
                min={2}
                max={20}
                value={plate.holeDia}
                onChange={(e) => setPlate((p) => ({ ...p, holeDia: Number(e.target.value) || 4 }))}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Marco</label>
              <select
                value={plate.borderStyle}
                onChange={(e) => setPlate((p) => ({ ...p, borderStyle: e.target.value }))}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white"
              >
                <option value="none">Sin marco</option>
                <option value="single">Simple</option>
                <option value="double">Doble</option>
              </select>
            </div>
          </div>
        </div>

        {/* 2. TEXTOS Y TIPOGRAFÍAS */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <Type className="w-3.5 h-3.5 text-red-600" />
              <span>2. Capas de Texto ({texts.length})</span>
            </span>
            <button
              type="button"
              onClick={addTextLayer}
              className="px-2.5 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold flex items-center gap-1"
            >
              <Plus className="w-3 h-3" />
              <span>Texto</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-1">
            {texts.map((t, idx) => (
              <div
                key={t.id}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[11px] font-semibold ${
                  selectedText?.id === t.id
                    ? 'bg-red-50 border-red-300 text-red-800'
                    : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                <button type="button" onClick={() => setSelectedTextId(t.id)} className="max-w-[110px] truncate">
                  {t.content || `Texto ${idx + 1}`}
                </button>
                {texts.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeTextLayer(t.id)}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {selectedText && (
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
              <input
                type="text"
                value={selectedText.content}
                onChange={(e) => updateSelectedText({ content: e.target.value })}
                placeholder="Escribe el texto..."
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
              />

              <div className="relative">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-bold text-slate-500">
                    Tipografía ({FONT_LIBRARY.length + customFonts.length} fuentes)
                  </label>
                  <label className="text-[10px] font-bold text-red-600 hover:underline cursor-pointer inline-flex items-center gap-1">
                    <Upload className="w-3 h-3" />
                    <span>Subir .TTF / .OTF</span>
                    <input
                      type="file"
                      accept=".ttf,.otf,.woff,.woff2"
                      onChange={handleUploadCustomFont}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Botón selector con vista previa real de la fuente */}
                <button
                  type="button"
                  onClick={() => setFontMenuOpen((o) => !o)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white hover:border-red-400 flex items-center justify-between gap-2 text-left transition"
                >
                  <span
                    className="text-sm text-slate-900 truncate"
                    style={{ fontFamily: `"${selectedText.font}", sans-serif` }}
                  >
                    {selectedText.font}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-slate-400 shrink-0 transition ${fontMenuOpen ? 'rotate-180' : ''}`}
                  />
                </button>

                {/* Desplegable visual con preview real de cada tipografía */}
                {fontMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-30"
                      onClick={() => setFontMenuOpen(false)}
                    />
                    <div className="absolute left-0 right-0 mt-1.5 z-40 bg-white border border-slate-200 rounded-xl shadow-2xl overflow-hidden">
                      <div className="p-2 border-b border-slate-100 bg-slate-50 relative">
                        <Search className="w-3.5 h-3.5 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          autoFocus
                          value={fontSearch}
                          onChange={(e) => setFontSearch(e.target.value)}
                          placeholder="Buscar tipografía..."
                          className="w-full pl-7 pr-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs focus:outline-none focus:border-red-500"
                        />
                      </div>
                      <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                        {customFonts.length > 0 && (
                          <div className="p-1.5">
                            <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-red-600">
                              Mis Fuentes Subidas
                            </div>
                            {customFonts
                              .filter((f) => f.name.toLowerCase().includes(fontSearch.trim().toLowerCase()))
                              .map((f) => {
                                const isSel = selectedText.font === f.name;
                                return (
                                  <button
                                    key={f.name}
                                    type="button"
                                    onClick={() => {
                                      updateSelectedText({ font: f.name });
                                      setFontMenuOpen(false);
                                    }}
                                    className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 transition ${
                                      isSel ? 'bg-red-50 text-red-900' : 'hover:bg-slate-100 text-slate-900'
                                    }`}
                                  >
                                    <span
                                      className="text-base leading-tight truncate"
                                      style={{ fontFamily: `"${f.name}", sans-serif` }}
                                    >
                                      {f.name}
                                    </span>
                                    {isSel && <Check className="w-3.5 h-3.5 text-red-600 shrink-0" />}
                                  </button>
                                );
                              })}
                          </div>
                        )}

                        {fontGroups.map(([group, fonts]) => {
                          const q = fontSearch.trim().toLowerCase();
                          const matched = q
                            ? fonts.filter(
                                (f) =>
                                  f.name.toLowerCase().includes(q) || group.toLowerCase().includes(q)
                              )
                            : fonts;
                          if (matched.length === 0) return null;
                          return (
                            <div key={group} className="p-1.5">
                              <div className="px-2 py-1 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                                {group}
                              </div>
                              {matched.map((f) => {
                                const isSel = selectedText.font === f.name;
                                return (
                                  <button
                                    key={f.name}
                                    type="button"
                                    onClick={() => {
                                      updateSelectedText({ font: f.name });
                                      setFontMenuOpen(false);
                                    }}
                                    className={`w-full text-left px-2.5 py-2 rounded-lg flex items-center justify-between gap-2 transition ${
                                      isSel ? 'bg-red-50 text-red-900' : 'hover:bg-slate-100 text-slate-900'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <div
                                        className="text-base leading-tight truncate"
                                        style={{ fontFamily: `"${f.name}", sans-serif` }}
                                      >
                                        {selectedText.content?.trim() || f.name}
                                      </div>
                                      <div className="text-[10px] text-slate-400 font-sans mt-0.5">
                                        {f.name}
                                      </div>
                                    </div>
                                    {isSel && <Check className="w-3.5 h-3.5 text-red-600 shrink-0" />}
                                  </button>
                                );
                              })}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">Tamaño (mm)</label>
                  <input
                    type="number"
                    step="0.5"
                    min={3}
                    max={120}
                    value={selectedText.size}
                    onChange={(e) => updateSelectedText({ size: Number(e.target.value) || 8 })}
                    className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">Pos X (mm)</label>
                  <input
                    type="number"
                    value={selectedText.x}
                    onChange={(e) => updateSelectedText({ x: Number(e.target.value) || 0 })}
                    className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[10px] text-slate-500 mb-0.5">Pos Y (mm)</label>
                  <input
                    type="number"
                    value={selectedText.y}
                    onChange={(e) => updateSelectedText({ y: Number(e.target.value) || 0 })}
                    className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-mono"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => updateSelectedText({ bold: !selectedText.bold })}
                  className={`px-2 py-1 rounded-lg border font-bold ${
                    selectedText.bold ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200'
                  }`}
                >
                  B
                </button>
                <button
                  type="button"
                  onClick={() => updateSelectedText({ italic: !selectedText.italic })}
                  className={`px-2 py-1 rounded-lg border italic ${
                    selectedText.italic ? 'bg-slate-900 text-white border-slate-900' : 'bg-white border-slate-200'
                  }`}
                >
                  I
                </button>
                <button
                  type="button"
                  onClick={() => updateSelectedText({ x: Math.round(plate.width / 2) })}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center gap-1"
                  title="Centrar horizontalmente"
                >
                  <AlignCenterHorizontal className="w-3.5 h-3.5" />
                  <span>Centrar X</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateSelectedText({ y: Math.round(plate.height / 2) })}
                  className="px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center gap-1"
                  title="Centrar verticalmente"
                >
                  <AlignCenterVertical className="w-3.5 h-3.5" />
                  <span>Centrar Y</span>
                </button>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">Modo de Capa Láser</label>
                <select
                  value={selectedText.mode}
                  onChange={(e) => updateSelectedText({ mode: e.target.value })}
                  className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white"
                >
                  {LAYER_MODES.map((lm) => (
                    <option key={lm.id} value={lm.id}>
                      {lm.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* 3. ÍCONO VECTORIAL O LOGO SVG DEL CLIENTE */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="font-bold text-slate-700 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-red-600" />
            <span>3. Ícono Vectorial o Logo SVG</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <select
              value={plate.iconId}
              onChange={(e) => setPlate((p) => ({ ...p, iconId: e.target.value }))}
              className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
            >
              {VECTOR_ICONS.map((ic) => (
                <option key={ic.id} value={ic.id}>
                  {ic.label}
                </option>
              ))}
            </select>
            <label className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-300 font-semibold text-slate-700 flex items-center justify-center gap-1.5 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              <span>Montar Logo SVG</span>
              <input type="file" accept=".svg,image/svg+xml" onChange={handleUploadLogoSvg} className="hidden" />
            </label>
          </div>
          {plate.iconId !== 'none' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[10px] text-slate-500">Tamaño ícono (mm)</label>
                <input
                  type="number"
                  min={5}
                  max={80}
                  value={plate.iconSize}
                  onChange={(e) => setPlate((p) => ({ ...p, iconSize: Number(e.target.value) || 14 }))}
                  className="w-full px-2 py-1 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block text-[10px] text-slate-500">Pos Y ícono (mm)</label>
                <input
                  type="number"
                  value={plate.iconY}
                  onChange={(e) => setPlate((p) => ({ ...p, iconY: Number(e.target.value) || 15 }))}
                  className="w-full px-2 py-1 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </div>
          )}
          {customSvgOverlay && (
            <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-700 truncate">{customSvgOverlay.name}</span>
                <button
                  type="button"
                  onClick={() => setCustomSvgOverlay(null)}
                  className="text-red-600 font-semibold"
                >
                  Quitar
                </button>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-500 mb-1">
                  Modo de trazado láser del SVG
                </label>
                <select
                  value={customSvgOverlay.traceMode || 'fill_black'}
                  onChange={(e) => updateLogoOverlay({ traceMode: e.target.value })}
                  className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white text-[11px]"
                >
                  <option value="fill_black">Grabado Relleno (Negro)</option>
                  <option value="trace_blue">Solo Trazado / Contorno (Azul)</option>
                  <option value="cut_red">Solo Corte / Calado (Rojo)</option>
                  <option value="original">Colores Originales</option>
                </select>
              </div>
              <label className="flex items-center gap-1.5 text-[10px] text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customSvgOverlay.stripBgRect !== false}
                  onChange={(e) => updateLogoOverlay({ stripBgRect: e.target.checked })}
                  className="rounded border-slate-300 text-red-600"
                />
                <span>Quitar recuadro de fondo automáticamente</span>
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                <div>
                  <label className="block text-[9px] text-slate-400">Tam</label>
                  <input
                    type="number"
                    value={customSvgOverlay.size}
                    onChange={(e) => updateLogoOverlay({ size: Number(e.target.value) || 20 })}
                    className="w-full px-1.5 py-1 rounded border border-slate-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-slate-400">X</label>
                  <input
                    type="number"
                    value={customSvgOverlay.x}
                    onChange={(e) => updateLogoOverlay({ x: Number(e.target.value) || 0 })}
                    className="w-full px-1.5 py-1 rounded border border-slate-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-slate-400">Y</label>
                  <input
                    type="number"
                    value={customSvgOverlay.y}
                    onChange={(e) => updateLogoOverlay({ y: Number(e.target.value) || 0 })}
                    className="w-full px-1.5 py-1 rounded border border-slate-300 bg-white font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[9px] text-slate-400">Rot°</label>
                  <input
                    type="number"
                    step="15"
                    value={customSvgOverlay.rotate || 0}
                    onChange={(e) => updateLogoOverlay({ rotate: Number(e.target.value) || 0 })}
                    className="w-full px-1.5 py-1 rounded border border-slate-300 bg-white font-mono"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* GUARDAR PRESET */}
        <form onSubmit={handleSavePreset} className="pt-3 border-t border-slate-100 space-y-2">
          <div className="font-bold text-slate-700 flex items-center gap-1.5">
            <Save className="w-3.5 h-3.5 text-red-600" />
            <span>Guardar Diseño Base</span>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Ej: Placa Acrílico 20×10"
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300"
            />
            <button type="submit" className="px-3 py-1.5 rounded-lg bg-slate-900 text-white font-bold">
              Guardar
            </button>
          </div>
          {presets.length > 0 && (
            <div className="space-y-1 max-h-28 overflow-y-auto">
              {presets.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setPlate(p.plate);
                      setTexts(p.texts);
                      setSelectedTextId(p.texts[0]?.id || null);
                      showToast(`Diseño "${p.name}" cargado`);
                    }}
                    className="font-semibold text-slate-800 hover:text-red-600 truncate"
                  >
                    {p.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = presets.filter((x) => x.id !== p.id);
                      setPresets(next);
                      localStorage.setItem(ENGRAVE_PRESETS_KEY, JSON.stringify(next));
                    }}
                    className="text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>

      {/* LIENZO DE VISTA PREVIA 1:1 MM */}
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono font-bold text-slate-800">
              {plate.width} × {plate.height} mm
            </span>
            <span className="text-[11px] text-slate-500">
              <strong className="text-red-600">Rojo:</strong> Corte ·{' '}
              <strong className="text-slate-900">Negro:</strong> Grabado ·{' '}
              <strong className="text-blue-600">Azul:</strong> Marcado
            </span>
          </div>
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Exportar SVG (1:1 mm)</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex items-center justify-center min-h-[420px] bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:16px_16px]">
          <div className="w-full max-w-[680px]">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox={`0 0 ${geom.W} ${geom.H}`}
              className="w-full h-auto max-h-[400px] drop-shadow-sm bg-white/90 rounded-lg"
              role="img"
              aria-label={`Vista previa de placa ${plate.width} por ${plate.height} milímetros`}
            >
              <g id="preview-corte-exterior">
                {geom.outlineShape?.tag === 'rect' && (
                  <rect {...geom.outlineShape.props} fill="none" stroke="#FF0000" strokeWidth="0.25" />
                )}
                {geom.outlineShape?.tag === 'circle' && (
                  <circle {...geom.outlineShape.props} fill="none" stroke="#FF0000" strokeWidth="0.25" />
                )}
                {geom.outlineShape?.tag === 'ellipse' && (
                  <ellipse {...geom.outlineShape.props} fill="none" stroke="#FF0000" strokeWidth="0.25" />
                )}
                {geom.outlineShape?.tag === 'polygon' && (
                  <polygon {...geom.outlineShape.props} fill="none" stroke="#FF0000" strokeWidth="0.25" />
                )}
                {geom.outlineShape?.tag === 'path' && (
                  <path {...geom.outlineShape.props} fill="none" stroke="#FF0000" strokeWidth="0.25" />
                )}
                {geom.holeCircles.map((h) => (
                  <circle
                    key={`hole-${h.cx}-${h.cy}`}
                    cx={h.cx}
                    cy={h.cy}
                    r={h.r}
                    fill="none"
                    stroke="#FF0000"
                    strokeWidth="0.25"
                  />
                ))}
              </g>

              {plate.shape === 'rect' && plate.borderStyle !== 'none' && (
                <g id="preview-marco-grabado">
                  <rect
                    x={5}
                    y={5}
                    width={Math.max(5, geom.W - 10)}
                    height={Math.max(5, geom.H - 10)}
                    rx={Math.max(0, (Number(plate.cornerRadius) || 0) - 2)}
                    ry={Math.max(0, (Number(plate.cornerRadius) || 0) - 2)}
                    fill="none"
                    stroke="#0000FF"
                    strokeWidth="0.3"
                  />
                  {plate.borderStyle === 'double' && (
                    <rect
                      x={8}
                      y={8}
                      width={Math.max(5, geom.W - 16)}
                      height={Math.max(5, geom.H - 16)}
                      rx={Math.max(0, Math.max(0, (Number(plate.cornerRadius) || 0) - 2) - 1)}
                      ry={Math.max(0, Math.max(0, (Number(plate.cornerRadius) || 0) - 2) - 1)}
                      fill="none"
                      stroke="#0000FF"
                      strokeWidth="0.25"
                    />
                  )}
                </g>
              )}

              {iconObj.path && (
                <g
                  id="preview-icono"
                  transform={`translate(${(geom.W / 2 - plate.iconSize / 2).toFixed(2)}, ${(plate.iconY - plate.iconSize / 2).toFixed(2)}) scale(${(plate.iconSize / 24).toFixed(4)})`}
                >
                  <path d={iconObj.path} fill="#000000" />
                </g>
              )}

              {customSvgOverlay?.safeDataUrl && (() => {
                const scale =
                  customSvgOverlay.size / Math.max(customSvgOverlay.vbW, customSvgOverlay.vbH);
                const rot = Number(customSvgOverlay.rotate) || 0;
                const halfW = (customSvgOverlay.vbW * scale) / 2;
                const halfH = (customSvgOverlay.vbH * scale) / 2;
                return (
                  <g
                    id="preview-logo-cliente"
                    transform={`translate(${customSvgOverlay.x}, ${customSvgOverlay.y}) rotate(${rot}) translate(${(-halfW).toFixed(2)}, ${(-halfH).toFixed(2)}) scale(${scale.toFixed(4)})`}
                  >
                    <image
                      href={customSvgOverlay.safeDataUrl}
                      x={0}
                      y={0}
                      width={customSvgOverlay.vbW}
                      height={customSvgOverlay.vbH}
                    />
                  </g>
                );
              })()}

              <g id="preview-textos">
                {texts.map((t) => {
                  const fill = t.mode === 'fill' ? '#000000' : 'none';
                  const stroke =
                    t.mode === 'line' ? '#0000FF' : t.mode === 'cut' ? '#FF0000' : 'none';
                  const sw = t.mode === 'fill' ? 0 : 0.25;
                  return (
                    <text
                      key={t.id}
                      x={t.x}
                      y={t.y}
                      fontFamily={`${t.font}, sans-serif`}
                      fontSize={t.size}
                      fontWeight={t.bold ? '700' : '400'}
                      fontStyle={t.italic ? 'italic' : 'normal'}
                      letterSpacing={t.letterSpacing}
                      fill={fill}
                      stroke={stroke}
                      strokeWidth={sw}
                      textAnchor="middle"
                      dominantBaseline="middle"
                    >
                      {t.content}
                    </text>
                  );
                })}
              </g>
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
}
