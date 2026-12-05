import { useState, useMemo, useRef } from 'react';
import {
  Box,
  Download,
  Save,
  Trash2,
  RotateCcw,
  Layers,
  Scissors,
  Sparkles,
  ExternalLink,
  Search,
} from 'lucide-react';
import {
  generateBoxPanels,
  exportPanelsToSvg,
  exportPanelsToDxf,
  downloadTextFile,
} from './laserGeometry';
import { useErp } from '../../../context/ErpContext';

const PRESETS_STORAGE_KEY = 'olivar_laser_box_presets_v1';

const BOX_MODELS = [
  { id: 'closed', label: 'Caja Cerrada', desc: '6 caras con encastres completos' },
  { id: 'open', label: 'Caja Abierta / Bandeja', desc: '5 caras, borde superior liso' },
  { id: 'fitted_lid', label: 'Tapa Exterior Calzada', desc: 'Estilo caja de regalo / estuche (10 piezas)' },
  { id: 'sliding', label: 'Tapa Deslizante', desc: 'Frente rebajado + tapa con tirador' },
  { id: 'hinged_box', label: 'Tapa Abatible (Bisagra)', desc: 'Con perforaciones de bisagra trasera' },
  { id: 'urn', label: 'Urna con Ranura', desc: 'Caja cerrada con ranura superior' },
  { id: 'organizer', label: 'Organizador c/ Divisores', desc: 'Caja abierta + tabiques cruzados' },
  { id: 'crate', label: 'Cajón con Asas Laterales', desc: 'Ideal madera / MDF / CNC con agarres' },
  { id: 'hopper', label: 'Exhibidor Frente Bajo', desc: 'Para tarjetas, folletos y mostrador' },
  { id: 'display_stand', label: 'Porta-Menú / QR Vertical', desc: 'Panel vertical encastrado en base' },
  { id: 'napkin_holder', label: 'Porta-Servilletas / Folletos', desc: 'Base con 2 ranuras + 2 paredes' },
  { id: 'shelf', label: 'Repisa Exhibidor Multinivel', desc: 'Exhibidor vertical con repisas encastrables' },
  { id: 'wine_box', label: 'Caja Botella / Regalo Ventana', desc: 'Caja vertical con ventana frontal calada' },
  { id: 'wall_rack', label: 'Repisa de Muro (2 Hoyos)', desc: 'Placa con fijación a muro + repisa y escuadras' },
  { id: 'easel', label: 'Atril / Soporte de Placas', desc: 'Soporte 3 piezas para placas o trofeos' },
  { id: 'hex_box', label: 'Caja Hexagonal (6 Caras)', desc: 'Base y tapa hexagonal + 6 paredes' },
];

// Catálogo curado de generadores avanzados Open Source de Boxes.py (pre-llenados con tus medidas y espesor)
const BOXES_PY_CATALOG = [
  { slug: 'FlexBox', name: 'Caja Bisagra Viva (FlexBox)', cat: 'Bisagras Curvas' },
  { slug: 'FlexBox2', name: 'Estuche Curvo (FlexBox2)', cat: 'Bisagras Curvas' },
  { slug: 'RoundedBox', name: 'Caja Esquinas Redondeadas', cat: 'Bisagras Curvas' },
  { slug: 'HeartBox', name: 'Caja Forma Corazón', cat: 'Regalos' },
  { slug: 'StarBox', name: 'Caja Forma Estrella', cat: 'Regalos' },
  { slug: 'TrafficLight', name: 'Caja Semáforo / 3 Niveles', cat: 'Especiales' },
  { slug: 'CardBox', name: 'Caja para Tarjetas / Mazos', cat: 'Oficina' },
  { slug: 'DisplayShelf', name: 'Exhibidor Escalonado Tienda', cat: 'Exhibidores' },
  { slug: 'SlantedDisplay', name: 'Exhibidor Inclinado Mostrador', cat: 'Exhibidores' },
  { slug: 'MagazineFile', name: 'Archivador Revistero', cat: 'Oficina' },
  { slug: 'PaintStorage', name: 'Organizador Pinturas / Frascos', cat: 'Taller' },
  { slug: 'ElectronicsBox', name: 'Gabinete Electrónica c/ Tornillos', cat: 'Industrial' },
  { slug: 'Console2', name: 'Consola / Panel Inclinado', cat: 'Industrial' },
  { slug: 'WineRack', name: 'Botellero Modular Vino', cat: 'Madera / CNC' },
  { slug: 'TrayInsert', name: 'Bandeja Organizadora Cajón', cat: 'Organización' },
  { slug: 'UniversalBox', name: 'Caja Universal Avanzada', cat: 'Cajas' },
];

const MATERIAL_STYLES = [
  { id: 'mdf', label: 'MDF / Madera', face: 'bg-amber-200/85 border-amber-700/70', text: 'text-amber-950' },
  { id: 'acrylic_clear', label: 'Acrílico Cristal', face: 'bg-sky-100/45 border-sky-400/80', text: 'text-sky-950' },
  { id: 'acrylic_black', label: 'Acrílico Negro', face: 'bg-zinc-900/90 border-red-500/70', text: 'text-zinc-100' },
  { id: 'plywood', label: 'Terciado CNC', face: 'bg-orange-100/90 border-orange-800/60', text: 'text-orange-950' },
];

const THICKNESS_OPTIONS = [2, 3, 4, 5, 6, 9, 12, 15, 18];

const DEFAULT_CONFIG = {
  model: 'closed',
  width: 180,
  height: 110,
  depth: 130,
  thickness: 3,
  kerf: 0.15,
  tabWidth: 18,
  slotLength: 95,
  slotWidth: 10,
  dividersX: 1,
  dividersY: 1,
  includeLabels: true,
  materialStyle: 'mdf',
};

const loadPresets = () => {
  try {
    const raw = localStorage.getItem(PRESETS_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export default function LaserBoxDesigner() {
  const { showToast } = useErp();
  const [cfg, setCfg] = useState(DEFAULT_CONFIG);
  const [viewMode, setViewMode] = useState('both'); // 'both' | '3d' | '2d'
  const [rot, setRot] = useState({ x: -24, y: 36 });
  const dragRef = useRef({ active: false, x: 0, y: 0 });

  const [presets, setPresets] = useState(loadPresets);
  const [presetName, setPresetName] = useState('');
  const [modelSearch, setModelSearch] = useState('');

  const filteredModels = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return BOX_MODELS;
    return BOX_MODELS.filter(
      (m) => m.label.toLowerCase().includes(q) || m.desc.toLowerCase().includes(q)
    );
  }, [modelSearch]);

  const filteredBoxesPy = useMemo(() => {
    const q = modelSearch.trim().toLowerCase();
    if (!q) return BOXES_PY_CATALOG;
    return BOXES_PY_CATALOG.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.cat.toLowerCase().includes(q) ||
        b.slug.toLowerCase().includes(q)
    );
  }, [modelSearch]);

  const layout = useMemo(() => generateBoxPanels(cfg), [cfg]);
  const matStyle = MATERIAL_STYLES.find((m) => m.id === cfg.materialStyle) || MATERIAL_STYLES[0];

  // Escala visual 3D proporcional (máximo 160px en la dimensión mayor)
  const preview3d = useMemo(() => {
    const maxDim = Math.max(cfg.width, cfg.height, cfg.depth, 40);
    const scale = 155 / maxDim;
    return {
      w: Math.max(36, Math.round(cfg.width * scale)),
      h: Math.max(30, Math.round(cfg.height * scale)),
      d: Math.max(36, Math.round(cfg.depth * scale)),
    };
  }, [cfg.width, cfg.height, cfg.depth]);

  const handlePointerDown = (e) => {
    dragRef.current = { active: true, x: e.clientX, y: e.clientY };
  };
  const handlePointerMove = (e) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current = { active: true, x: e.clientX, y: e.clientY };
    setRot((r) => ({
      x: Math.max(-85, Math.min(85, r.x - dy * 0.55)),
      y: r.y + dx * 0.65,
    }));
  };
  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const handleDownloadSvg = () => {
    const svg = exportPanelsToSvg(layout, {
      includeLabels: cfg.includeLabels,
      title: `Caja ${cfg.model} ${cfg.width}x${cfg.depth}x${cfg.height}mm (${cfg.thickness}mm)`,
    });
    downloadTextFile(
      svg,
      `caja-${cfg.model}-${cfg.width}x${cfg.depth}x${cfg.height}mm-esp${cfg.thickness}mm.svg`,
      'image/svg+xml;charset=utf-8'
    );
    showToast('Plano SVG 1:1 en milímetros descargado');
  };

  const handleDownloadDxf = () => {
    const dxf = exportPanelsToDxf(layout);
    downloadTextFile(
      dxf,
      `caja-${cfg.model}-${cfg.width}x${cfg.depth}x${cfg.height}mm-esp${cfg.thickness}mm.dxf`,
      'application/dxf;charset=utf-8'
    );
    showToast('Archivo DXF 1:1 listo para LightBurn / RDWorks / Router');
  };

  const handleSavePreset = (e) => {
    e.preventDefault();
    const name = presetName.trim();
    if (!name) return;
    const entry = {
      id: `preset-${Date.now()}`,
      name,
      config: { ...cfg },
      createdAt: new Date().toISOString(),
    };
    const next = [entry, ...presets].slice(0, 30);
    setPresets(next);
    setPresetName('');
    try {
      localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    showToast(`Plantilla "${name}" guardada`);
  };

  const handleDeletePreset = (id) => {
    const next = presets.filter((p) => p.id !== id);
    setPresets(next);
    try {
      localStorage.setItem(PRESETS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  return (
    <div className="grid lg:grid-cols-[340px_1fr] gap-5 items-start">
      {/* PANEL DE PARÁMETROS */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4 text-xs">
        <div className="space-y-2">
          <label className="block font-bold text-slate-700">
            1. Modelo de Estructura ({filteredModels.length}/{BOX_MODELS.length})
          </label>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={modelSearch}
              onChange={(e) => setModelSearch(e.target.value)}
              placeholder="Buscar modelo (ej: urna, tapa, vino, repisa, flex)..."
              className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-slate-300 bg-white text-xs focus:outline-none focus:border-red-600"
            />
          </div>
          <div className="grid grid-cols-1 gap-1.5 max-h-56 overflow-y-auto pr-1">
            {filteredModels.length === 0 ? (
              <div className="p-3 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-center text-[11px] text-slate-400">
                Sin modelos nativos para &quot;{modelSearch}&quot; — revisa Boxes.py abajo.
              </div>
            ) : (
              filteredModels.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCfg((c) => ({ ...c, model: m.id }))}
                  className={`text-left px-3 py-2 rounded-xl border transition ${
                    cfg.model === m.id
                      ? 'bg-red-50 border-red-300 text-red-900 shadow-2xs'
                      : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <div className="font-bold text-xs">{m.label}</div>
                  <div className="text-[11px] text-slate-500">{m.desc}</div>
                </button>
              ))
            )}
          </div>
        </div>

        {/* DIMENSIONES INTERIORES */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="font-bold text-slate-700">2. Dimensiones Interiores (mm)</div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Ancho (W)</label>
              <input
                type="number"
                min={30}
                max={1200}
                value={cfg.width}
                onChange={(e) => setCfg((c) => ({ ...c, width: Number(e.target.value) || 30 }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Prof. (D)</label>
              <input
                type="number"
                min={30}
                max={1200}
                value={cfg.depth}
                onChange={(e) => setCfg((c) => ({ ...c, depth: Number(e.target.value) || 30 }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Alto (H)</label>
              <input
                type="number"
                min={25}
                max={1000}
                value={cfg.height}
                onChange={(e) => setCfg((c) => ({ ...c, height: Number(e.target.value) || 25 }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono font-bold text-slate-900"
              />
            </div>
          </div>
        </div>

        {/* ESPESOR Y KERF */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="font-bold text-slate-700">3. Espesor Material &amp; Compensación (Kerf)</div>
          <div className="flex flex-wrap gap-1">
            {THICKNESS_OPTIONS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setCfg((c) => ({ ...c, thickness: t }))}
                className={`px-2 py-1 rounded-lg font-mono text-[11px] font-bold border transition ${
                  cfg.thickness === t
                    ? 'bg-slate-900 border-slate-900 text-white'
                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                {t}mm
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Kerf Láser (mm)</label>
              <input
                type="number"
                step="0.02"
                min={0}
                max={0.6}
                value={cfg.kerf}
                onChange={(e) => setCfg((c) => ({ ...c, kerf: Number(e.target.value) || 0 }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-500 mb-1">Ancho diente (mm)</label>
              <input
                type="number"
                min={8}
                max={80}
                value={cfg.tabWidth}
                onChange={(e) => setCfg((c) => ({ ...c, tabWidth: Number(e.target.value) || 12 }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
              />
            </div>
          </div>
          <p className="text-[10px] text-slate-400">
            Sugerido: Láser Acrílico <code>0.15</code> · Láser MDF <code>0.18</code> · Router CNC <code>0.00</code>
          </p>
        </div>

        {/* OPCIONES ESPECÍFICAS POR MODELO */}
        {cfg.model === 'urn' && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="font-bold text-slate-700">Ranura Superior de Urna (mm)</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Largo ranura</label>
                <input
                  type="number"
                  min={20}
                  max={cfg.width - 20}
                  value={cfg.slotLength}
                  onChange={(e) => setCfg((c) => ({ ...c, slotLength: Number(e.target.value) || 80 }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Ancho ranura</label>
                <input
                  type="number"
                  min={4}
                  max={40}
                  value={cfg.slotWidth}
                  onChange={(e) => setCfg((c) => ({ ...c, slotWidth: Number(e.target.value) || 10 }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {cfg.model === 'organizer' && (
          <div className="pt-3 border-t border-slate-100 space-y-2">
            <div className="font-bold text-slate-700">Divisiones Internas</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Divisores X</label>
                <input
                  type="number"
                  min={0}
                  max={4}
                  value={cfg.dividersX}
                  onChange={(e) => setCfg((c) => ({ ...c, dividersX: Number(e.target.value) || 0 }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">Divisores Y</label>
                <input
                  type="number"
                  min={0}
                  max={4}
                  value={cfg.dividersY}
                  onChange={(e) => setCfg((c) => ({ ...c, dividersY: Number(e.target.value) || 0 }))}
                  className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono"
                />
              </div>
            </div>
          </div>
        )}

        {/* MATERIAL VISUAL + ETIQUETAS */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="font-bold text-slate-700">Simulación de Material</div>
          <div className="grid grid-cols-2 gap-1.5">
            {MATERIAL_STYLES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setCfg((c) => ({ ...c, materialStyle: m.id }))}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition ${
                  cfg.materialStyle === m.id
                    ? 'bg-red-50 border-red-300 text-red-800'
                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 pt-1 text-[11px] text-slate-600 cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.includeLabels}
              onChange={(e) => setCfg((c) => ({ ...c, includeLabels: e.target.checked }))}
              className="rounded border-slate-300 text-red-600"
            />
            <span>Incluir nombres de piezas en azul (capa grabado/guía)</span>
          </label>
        </div>

        {/* GUARDAR PRESET */}
        <form onSubmit={handleSavePreset} className="pt-3 border-t border-slate-100 space-y-2">
          <div className="font-bold text-slate-700 flex items-center gap-1.5">
            <Save className="w-3.5 h-3.5 text-red-600" />
            <span>Guardar Receta / Preset</span>
          </div>
          <div className="flex gap-1.5">
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder="Ej: Urna 25×30 Acrílico 3mm"
              className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
            />
            <button
              type="submit"
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold"
            >
              Guardar
            </button>
          </div>
          {presets.length > 0 && (
            <div className="space-y-1 max-h-32 overflow-y-auto pt-1">
              {presets.map((p) => (
                <div
                  key={p.id}
                  className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setCfg(p.config);
                      showToast(`Preset "${p.name}" cargado`);
                    }}
                    className="text-left font-semibold text-slate-800 hover:text-red-600 truncate flex-1"
                  >
                    {p.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeletePreset(p.id)}
                    className="text-slate-400 hover:text-red-600"
                    title="Eliminar preset"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>

      {/* VISOR 3D + PLANO DE CORTE 2D */}
      <div className="space-y-4">
        {/* BARRA SUPERIOR DE ACCIONES Y RESUMEN */}
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono font-bold text-slate-800">
              {layout.panels.length} piezas
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono text-slate-700">
              Plancha mín.: <strong>{layout.sheetW} × {layout.sheetH} mm</strong>
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 font-mono font-bold text-emerald-800">
              {layout.totalAreaSqm} m²
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-semibold">
              {[
                { id: 'both', label: '3D + 2D' },
                { id: '3d', label: 'Solo 3D' },
                { id: '2d', label: 'Solo 2D' },
              ].map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setViewMode(v.id)}
                  className={`px-2.5 py-1 rounded-lg transition ${
                    viewMode === v.id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-500'
                  }`}
                >
                  {v.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleDownloadSvg}
              className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar SVG</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadDxf}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Descargar DXF</span>
            </button>
          </div>
        </div>

        {/* VISTA 3D INTERACTIVA */}
        {(viewMode === 'both' || viewMode === '3d') && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50 flex items-center justify-between text-xs">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <Box className="w-4 h-4 text-red-600" />
                <span>Vista Previa 3D (arrastra con el mouse para rotar)</span>
              </span>
              <button
                type="button"
                onClick={() => setRot({ x: -24, y: 36 })}
                className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 flex items-center gap-1"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Centrar</span>
              </button>
            </div>
            <div
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              className="h-64 bg-gradient-to-b from-slate-100 to-slate-200/70 flex items-center justify-center cursor-grab active:cursor-grabbing select-none overflow-hidden"
              style={{ perspective: '900px' }}
            >
              <div
                style={{
                  width: preview3d.w,
                  height: preview3d.h,
                  position: 'relative',
                  transformStyle: 'preserve-3d',
                  transform: `rotateX(${rot.x}deg) rotateY(${rot.y}deg)`,
                  transition: dragRef.current.active ? 'none' : 'transform 120ms ease-out',
                }}
              >
                {/* Frente */}
                <div
                  className={`absolute inset-0 border-2 flex items-center justify-center text-[10px] font-mono font-bold ${matStyle.face} ${matStyle.text}`}
                  style={{
                    transform: `translateZ(${preview3d.d / 2}px)`,
                    height: cfg.model === 'sliding' ? preview3d.h * 0.88 : preview3d.h,
                    top: cfg.model === 'sliding' ? preview3d.h * 0.12 : 0,
                  }}
                >
                  {cfg.width}×{cfg.height}
                </div>
                {/* Atrás */}
                <div
                  className={`absolute inset-0 border-2 ${matStyle.face}`}
                  style={{ transform: `rotateY(180deg) translateZ(${preview3d.d / 2}px)` }}
                />
                {/* Izquierda */}
                <div
                  className={`absolute border-2 flex items-center justify-center text-[10px] font-mono ${matStyle.face} ${matStyle.text}`}
                  style={{
                    width: preview3d.d,
                    height: preview3d.h,
                    left: (preview3d.w - preview3d.d) / 2,
                    transform: `rotateY(-90deg) translateZ(${preview3d.w / 2}px)`,
                  }}
                >
                  {cfg.depth}
                </div>
                {/* Derecha */}
                <div
                  className={`absolute border-2 ${matStyle.face}`}
                  style={{
                    width: preview3d.d,
                    height: preview3d.h,
                    left: (preview3d.w - preview3d.d) / 2,
                    transform: `rotateY(90deg) translateZ(${preview3d.w / 2}px)`,
                  }}
                />
                {/* Base */}
                <div
                  className={`absolute border-2 ${matStyle.face}`}
                  style={{
                    width: preview3d.w,
                    height: preview3d.d,
                    top: (preview3d.h - preview3d.d) / 2,
                    transform: `rotateX(-90deg) translateZ(${preview3d.h / 2}px)`,
                  }}
                />
                {/* Tapa (si no es caja abierta/organizador) */}
                {cfg.model !== 'open' && cfg.model !== 'organizer' && (
                  <div
                    className={`absolute border-2 flex items-center justify-center ${matStyle.face}`}
                    style={{
                      width: preview3d.w,
                      height: preview3d.d,
                      top: (preview3d.h - preview3d.d) / 2,
                      transform: `rotateX(90deg) translateZ(${preview3d.h / 2}px)`,
                    }}
                  >
                    {cfg.model === 'urn' && (
                      <div className="w-1/2 h-2 bg-slate-950/80 rounded-xs" />
                    )}
                    {cfg.model === 'sliding' && (
                      <div className="w-3.5 h-3.5 rounded-full bg-slate-900/70 translate-y-4" />
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* PLANO 2D DE CORTE */}
        {(viewMode === 'both' || viewMode === '2d') && (
          <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="px-4 py-2.5 border-b border-slate-100 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-700 flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-red-600" />
                <span>Despiece 2D a Escala Real (1:1 mm)</span>
              </span>
              <span className="text-[11px] text-slate-500">
                <strong className="text-red-600">Rojo:</strong> Corte ·{' '}
                <strong className="text-blue-600">Azul:</strong> Etiqueta
              </span>
            </div>
            <div className="p-4 bg-slate-50/40 overflow-auto max-h-[480px]">
              <svg
                viewBox={`0 0 ${layout.sheetW} ${layout.sheetH}`}
                className="w-full h-auto max-h-[420px] bg-white border border-slate-200 rounded-xl shadow-2xs"
                role="img"
                aria-label={`Despiece 2D de ${layout.sheetW} por ${layout.sheetH} milímetros`}
              >
                {layout.panels.map((p) => {
                  const d =
                    p.points
                      .map(([px, py], idx) => `${idx === 0 ? 'M' : 'L'}${p.x + px} ${p.y + py}`)
                      .join(' ') + ' Z';
                  return (
                    <g key={p.id}>
                      <path
                        d={d}
                        fill="rgba(239,68,68,0.04)"
                        stroke="#dc2626"
                        strokeWidth={Math.max(0.5, layout.sheetW * 0.0022)}
                      />
                      {(p.cutouts || []).map((c, idx) =>
                        c.type === 'rect' ? (
                          <rect
                            key={idx}
                            x={p.x + c.x}
                            y={p.y + c.y}
                            width={c.w}
                            height={c.h}
                            fill="#ffffff"
                            stroke="#dc2626"
                            strokeWidth={Math.max(0.5, layout.sheetW * 0.0022)}
                          />
                        ) : (
                          <circle
                            key={idx}
                            cx={p.x + c.cx}
                            cy={p.y + c.cy}
                            r={c.r}
                            fill="#ffffff"
                            stroke="#dc2626"
                            strokeWidth={Math.max(0.5, layout.sheetW * 0.0022)}
                          />
                        )
                      )}
                      {cfg.includeLabels && (
                        <text
                          x={p.x + p.outerW / 2}
                          y={p.y + p.outerH / 2}
                          fill="#2563eb"
                          fontSize={Math.max(6, Math.min(12, Math.min(p.outerW, p.outerH) * 0.11))}
                          fontFamily="sans-serif"
                          fontWeight="600"
                          textAnchor="middle"
                          dominantBaseline="middle"
                        >
                          {p.label}
                        </text>
                      )}
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        )}

        {/* CATÁLOGO AVANZADO BOXES.PY (OPEN SOURCE) PRE-LLENADO CON TUS MEDIDAS */}
        <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-heading font-bold text-sm text-slate-900 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-red-600" />
                <span>Generadores Avanzados Boxes.py (Open Source · +100 modelos)</span>
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Abre cualquier diseño avanzado pre-cargado con tus medidas actuales (<strong>{cfg.width}×{cfg.depth}×{cfg.height} mm</strong>, espesor <strong>{cfg.thickness} mm</strong>, kerf <strong>{cfg.kerf} mm</strong>). Descarga el <code>.svg</code> y súbelo a tu <em>Biblioteca SVG</em>.
              </p>
            </div>
            <a
              href="https://boxes.hackerspace-bamberg.de/"
              target="_blank"
              rel="noreferrer"
              className="text-[11px] font-bold text-red-600 hover:underline inline-flex items-center gap-1"
            >
              <span>Ver catálogo completo</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>

          <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-2">
            {filteredBoxesPy.map((item) => {
              const url = `https://boxes.hackerspace-bamberg.de/${item.slug}?x=${cfg.width}&y=${cfg.depth}&h=${cfg.height}&thickness=${cfg.thickness}&burn=${cfg.kerf}`;
              return (
                <a
                  key={item.slug}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2.5 rounded-xl bg-slate-50 hover:bg-red-50 border border-slate-200 hover:border-red-300 transition flex flex-col justify-between gap-1 group"
                >
                  <div className="flex items-start justify-between gap-1">
                    <span className="text-[11px] font-bold text-slate-800 group-hover:text-red-700 leading-tight">
                      {item.name}
                    </span>
                    <ExternalLink className="w-3 h-3 text-slate-400 group-hover:text-red-600 shrink-0 mt-0.5" />
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">{item.cat}</span>
                </a>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
