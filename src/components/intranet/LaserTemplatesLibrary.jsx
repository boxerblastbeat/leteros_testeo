import React, { useState } from 'react';
import {
  FolderOpen,
  Upload,
  Download,
  Trash2,
  Maximize2,
  SlidersHorizontal,
  Link2,
  Unlink2,
} from 'lucide-react';
import {
  parseSvgDimensions,
  transformUploadedSvg,
  downloadTextFile,
} from '../../lib/laserGeometry';
import { useErp } from '../../context/ErpContext';

const TEMPLATES_STORAGE_KEY = 'olivar_laser_svg_templates_v1';
const TEMPLATE_CATS = ['Cajas', 'Trofeos / Placas', 'Exhibidores', 'Llaveros', 'Señalética', 'Otros'];

const loadTemplates = () => {
  try {
    const raw = localStorage.getItem(TEMPLATES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
};

export default function LaserTemplatesLibrary() {
  const { showToast } = useErp();
  const [templates, setTemplates] = useState(loadTemplates);
  const [selectedId, setSelectedId] = useState(() => loadTemplates()[0]?.id || null);
  const [uploadCat, setUploadCat] = useState('Cajas');

  // Parámetros de modificación del SVG seleccionado
  const selected = templates.find((t) => t.id === selectedId) || null;
  const [targetW, setTargetW] = useState(selected?.widthMm || 100);
  const [targetH, setTargetH] = useState(selected?.heightMm || 100);
  const [lockRatio, setLockRatio] = useState(true);
  const [adjustSlots, setAdjustSlots] = useState(false);
  const [fromThickness, setFromThickness] = useState(3);
  const [toThickness, setToThickness] = useState(5);
  const [traceMode, setTraceMode] = useState('original');
  const [stripBgRect, setStripBgRect] = useState(true);

  const selectTemplate = (tpl) => {
    setSelectedId(tpl.id);
    setTargetW(tpl.widthMm);
    setTargetH(tpl.heightMm);
    setAdjustSlots(false);
  };

  const handleUploadSvg = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const svgText = await file.text();
      if (!svgText.includes('<svg')) {
        throw new Error('El archivo no parece ser un SVG válido');
      }
      const dims = parseSvgDimensions(svgText);
      const entry = {
        id: `tpl-${Date.now()}`,
        name: file.name.replace(/\.svg$/i, ''),
        category: uploadCat,
        svg: svgText,
        widthMm: dims.widthMm,
        heightMm: dims.heightMm,
        createdAt: new Date().toISOString(),
      };
      const next = [entry, ...templates].slice(0, 40);
      setTemplates(next);
      try {
        localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        showToast('Memoria local llena: elimina plantillas antiguas para guardar nuevas', 'error');
        return;
      }
      selectTemplate(entry);
      showToast(`Plantilla "${entry.name}" guardada (${dims.widthMm} × ${dims.heightMm} mm)`);
    } catch (err) {
      showToast(err?.message || 'Error al leer el archivo SVG', 'error');
    }
  };

  const handleDelete = (id) => {
    if (!window.confirm('¿Eliminar esta plantilla de la biblioteca?')) return;
    const next = templates.filter((t) => t.id !== id);
    setTemplates(next);
    try {
      localStorage.setItem(TEMPLATES_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
    if (selectedId === id) {
      if (next[0]) selectTemplate(next[0]);
      else setSelectedId(null);
    }
    showToast('Plantilla eliminada');
  };

  const handleWidthChange = (val) => {
    const num = Math.max(5, Number(val) || 5);
    setTargetW(num);
    if (lockRatio && selected && selected.widthMm > 0) {
      setTargetH(Number(((num * selected.heightMm) / selected.widthMm).toFixed(2)));
    }
  };

  const handleHeightChange = (val) => {
    const num = Math.max(5, Number(val) || 5);
    setTargetH(num);
    if (lockRatio && selected && selected.heightMm > 0) {
      setTargetW(Number(((num * selected.widthMm) / selected.heightMm).toFixed(2)));
    }
  };

  const handleExportModified = () => {
    if (!selected) return;
    const { svg, slotsAdjusted } = transformUploadedSvg(selected.svg, {
      targetWidthMm: targetW,
      targetHeightMm: targetH,
      adjustSlots,
      fromThicknessMm: fromThickness,
      toThicknessMm: toThickness,
      traceMode,
      stripBgRect,
    });
    downloadTextFile(
      svg,
      `${selected.name}-${Math.round(targetW)}x${Math.round(targetH)}mm.svg`,
      'image/svg+xml;charset=utf-8'
    );
    showToast(
      adjustSlots
        ? `SVG exportado (${slotsAdjusted} ranuras ajustadas de ${fromThickness}mm → ${toThickness}mm)`
        : `SVG (${targetW} × ${targetH} mm) descargado`
    );
  };

  const livePreviewSvg = selected
    ? transformUploadedSvg(selected.svg, {
        targetWidthMm: targetW,
        targetHeightMm: targetH,
        adjustSlots,
        fromThicknessMm: fromThickness,
        toThicknessMm: toThickness,
        traceMode,
        stripBgRect,
      }).svg
    : '';

  return (
    <div className="grid lg:grid-cols-[340px_1fr] gap-5 items-start">
      {/* SUBIDA + LISTA DE PLANTILLAS */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4 text-xs">
        <div className="space-y-2.5">
          <div className="font-bold text-slate-700 flex items-center gap-1.5">
            <FolderOpen className="w-4 h-4 text-red-600" />
            <span>Subir Plantilla Vectorial (.SVG)</span>
          </div>
          <p className="text-[11px] text-slate-500 leading-relaxed">
            Sube archivos <code>.svg</code> descargados (Boxes.py, Makercase, Etsy, Corel) para guardarlos, escalarlos en mm y ajustar ranuras simples de espesor.
          </p>
          <div className="flex gap-2">
            <select
              value={uploadCat}
              onChange={(e) => setUploadCat(e.target.value)}
              className="px-2.5 py-2 rounded-xl border border-slate-300 bg-white font-semibold"
            >
              {TEMPLATE_CATS.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <label className="flex-1 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer shadow-sm transition">
              <Upload className="w-3.5 h-3.5" />
              <span>Subir .SVG</span>
              <input type="file" accept=".svg,image/svg+xml" onChange={handleUploadSvg} className="hidden" />
            </label>
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="font-bold text-slate-700">
            Plantillas Guardadas ({templates.length})
          </div>
          {templates.length === 0 ? (
            <div className="p-5 rounded-xl bg-slate-50 border border-dashed border-slate-300 text-center text-[11px] text-slate-400">
              Aún no has subido archivos .SVG. Sube tu primera plantilla arriba.
            </div>
          ) : (
            <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
              {templates.map((tpl) => (
                <div
                  key={tpl.id}
                  onClick={() => selectTemplate(tpl)}
                  className={`p-2.5 rounded-xl border cursor-pointer transition flex items-center justify-between gap-2 ${
                    selectedId === tpl.id
                      ? 'bg-red-50 border-red-300 text-red-900'
                      : 'bg-slate-50/70 border-slate-200 hover:bg-slate-100 text-slate-700'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="font-bold truncate">{tpl.name}</div>
                    <div className="text-[10px] text-slate-500 font-mono">
                      {tpl.category} · {tpl.widthMm} × {tpl.heightMm} mm
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(tpl.id);
                    }}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-white"
                    title="Eliminar"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* INSPECTOR + TRANSFORMADOR */}
      <div className="space-y-4">
        {!selected ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-2 text-xs text-slate-500 shadow-xs">
            <FolderOpen className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="font-bold text-slate-700 text-sm">Selecciona o sube una plantilla .SVG</div>
            <p className="max-w-md mx-auto">
              Aquí podrás ver su vista previa vectorial, escalar el diseño a medidas exactas en milímetros y re-exportarlo listo para tu cortadora láser o router CNC.
            </p>
          </div>
        ) : (
          <>
            <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-heading font-bold text-base text-slate-900">{selected.name}</h3>
                  <div className="text-[11px] text-slate-500 font-mono">
                    Original: {selected.widthMm} × {selected.heightMm} mm · Categoría: {selected.category}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleExportModified}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center gap-1.5 shadow-sm transition"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar SVG Modificado</span>
                </button>
              </div>

              <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                {/* Escalado */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-slate-700 flex items-center gap-1.5">
                      <Maximize2 className="w-3.5 h-3.5 text-red-600" />
                      <span>Escalar Medidas (mm)</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setLockRatio((v) => !v)}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border flex items-center gap-1 ${
                        lockRatio
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-600 border-slate-300'
                      }`}
                    >
                      {lockRatio ? <Link2 className="w-3 h-3" /> : <Unlink2 className="w-3 h-3" />}
                      <span>{lockRatio ? 'Proporcional' : 'Libre'}</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Ancho (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={targetW}
                        onChange={(e) => handleWidthChange(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Alto (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        value={targetH}
                        onChange={(e) => handleHeightChange(e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold"
                      />
                    </div>
                  </div>
                </div>

                {/* Ajuste asistido de ranuras */}
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                  <label className="flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={adjustSlots}
                      onChange={(e) => setAdjustSlots(e.target.checked)}
                      className="rounded border-slate-300 text-red-600"
                    />
                    <SlidersHorizontal className="w-3.5 h-3.5 text-red-600" />
                    <span>Ajustar ranuras rectangulares de espesor</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Espesor actual (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        disabled={!adjustSlots}
                        value={fromThickness}
                        onChange={(e) => setFromThickness(Number(e.target.value) || 3)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-50 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">Nuevo espesor (mm)</label>
                      <input
                        type="number"
                        step="0.5"
                        disabled={!adjustSlots}
                        value={toThickness}
                        onChange={(e) => setToThickness(Number(e.target.value) || 5)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white disabled:opacity-50 font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Conversión de trazado láser */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-700">Trazado Láser:</span>
                  <select
                    value={traceMode}
                    onChange={(e) => setTraceMode(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                  >
                    <option value="original">Colores Originales</option>
                    <option value="cut_red">Solo Corte / Contorno (Rojo)</option>
                    <option value="trace_blue">Solo Marcado / Línea (Azul)</option>
                    <option value="fill_black">Grabado Relleno (Negro)</option>
                  </select>
                </div>
                <label className="flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={stripBgRect}
                    onChange={(e) => setStripBgRect(e.target.checked)}
                    className="rounded border-slate-300 text-red-600"
                  />
                  <span>Quitar recuadro de fondo</span>
                </label>
              </div>
            </div>

            {/* VISTA PREVIA VECTORIAL EN VIVO */}
            <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex items-center justify-center min-h-[360px] bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:16px_16px]">
              <img
                src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(livePreviewSvg)}`}
                alt={selected.name}
                className="max-w-full max-h-[400px] object-contain bg-white/95 p-3 rounded-xl border border-slate-200 shadow-2xs"
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
