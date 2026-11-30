import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Image as ImageIcon,
  Upload,
  Download,
  RotateCcw,
  SlidersHorizontal,
  Contrast,
  Sparkles,
} from 'lucide-react';
import { useErp } from '../../../context/ErpContext';

const ALGORITHMS = [
  { id: 'floyd', label: 'Floyd-Steinberg (Madera / MDF)', desc: 'Mejor degradado fotográfico estándar' },
  { id: 'atkinson', label: 'Atkinson (Acrílico / Pizarra)', desc: 'Mayor contraste y limpieza en luces' },
  { id: 'threshold', label: 'Blanco / Negro Puro (Logos)', desc: 'Binarización limpia para logos JPG/PNG' },
  { id: 'grayscale', label: 'Escala de Grises (Relieve)', desc: 'Para potencia variable / 3D' },
];

const MATERIAL_PRESETS = [
  {
    id: 'wood',
    label: 'Madera / MDF',
    cfg: { algorithm: 'floyd', brightness: 8, contrast: 22, gamma: 1.15, invert: false, threshold: 128 },
  },
  {
    id: 'acrylic_black',
    label: 'Acrílico Negro / Pizarra',
    cfg: { algorithm: 'atkinson', brightness: 12, contrast: 28, gamma: 1.2, invert: true, threshold: 128 },
  },
  {
    id: 'logo',
    label: 'Logo Alto Contraste',
    cfg: { algorithm: 'threshold', brightness: 0, contrast: 35, gamma: 1.0, invert: false, threshold: 140 },
  },
];

function applyLaserProcessing(srcImg, canvas, cfg) {
  const dpi = Number(cfg.dpi) || 254;
  const targetWidthMm = Math.max(15, Number(cfg.widthMm) || 100);
  const aspect = srcImg.naturalHeight / Math.max(1, srcImg.naturalWidth);
  const targetHeightMm = targetWidthMm * aspect;

  // Limitar resolución máxima en vista previa/exportación para mantener fluidez en navegador
  const rawW = Math.round((targetWidthMm / 25.4) * dpi);
  const rawH = Math.round((targetHeightMm / 25.4) * dpi);
  const maxPx = 2200;
  const scale = Math.min(1, maxPx / Math.max(rawW, rawH));
  const w = Math.max(32, Math.round(rawW * scale));
  const h = Math.max(32, Math.round(rawH * scale));

  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(srcImg, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // 1. Convertir a luminancia con brillo, contraste, gamma e inversión
  const gray = new Float32Array(w * h);
  const bright = Number(cfg.brightness) || 0; // -100..100
  const contr = Number(cfg.contrast) || 0; // -100..100
  const contrastFactor = (259 * (contr + 255)) / (255 * (259 - contr));
  const gamma = Math.max(0.3, Math.min(2.5, Number(cfg.gamma) || 1));
  const invGamma = 1 / gamma;

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    let lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    lum = contrastFactor * (lum - 128) + 128 + bright;
    lum = Math.max(0, Math.min(255, lum));
    lum = 255 * Math.pow(lum / 255, invGamma);
    if (cfg.invert) lum = 255 - lum;
    gray[p] = lum;
  }

  // 2. Aplicar algoritmo láser
  if (cfg.algorithm === 'floyd') {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const oldVal = gray[idx];
        const newVal = oldVal < 128 ? 0 : 255;
        gray[idx] = newVal;
        const err = oldVal - newVal;
        if (x + 1 < w) gray[idx + 1] += (err * 7) / 16;
        if (y + 1 < h) {
          if (x > 0) gray[idx + w - 1] += (err * 3) / 16;
          gray[idx + w] += (err * 5) / 16;
          if (x + 1 < w) gray[idx + w + 1] += (err * 1) / 16;
        }
      }
    }
  } else if (cfg.algorithm === 'atkinson') {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const oldVal = gray[idx];
        const newVal = oldVal < 128 ? 0 : 255;
        gray[idx] = newVal;
        const err = (oldVal - newVal) / 8;
        if (x + 1 < w) gray[idx + 1] += err;
        if (x + 2 < w) gray[idx + 2] += err;
        if (y + 1 < h) {
          if (x > 0) gray[idx + w - 1] += err;
          gray[idx + w] += err;
          if (x + 1 < w) gray[idx + w + 1] += err;
        }
        if (y + 2 < h) {
          gray[idx + w * 2] += err;
        }
      }
    }
  } else if (cfg.algorithm === 'threshold') {
    const th = Number(cfg.threshold) || 128;
    for (let p = 0; p < gray.length; p++) {
      gray[p] = gray[p] < th ? 0 : 255;
    }
  }

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const v = Math.max(0, Math.min(255, Math.round(gray[p])));
    data[i] = v;
    data[i + 1] = v;
    data[i + 2] = v;
    data[i + 3] = 255;
  }

  ctx.putImageData(imgData, 0, 0);
  return {
    outW: w,
    outH: h,
    heightMm: Number(targetHeightMm.toFixed(1)),
  };
}

export default function LaserPhotoPrep() {
  const { showToast } = useErp();
  const canvasRef = useRef(null);
  const imgRef = useRef(null);

  const [sourceUrl, setSourceUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [showOriginal, setShowOriginal] = useState(false);
  const [meta, setMeta] = useState({ outW: 0, outH: 0, heightMm: 0 });

  const [cfg, setCfg] = useState({
    algorithm: 'floyd',
    widthMm: 100,
    dpi: 254,
    brightness: 8,
    contrast: 22,
    gamma: 1.15,
    threshold: 128,
    invert: false,
  });

  const renderCanvas = useCallback(() => {
    if (!imgRef.current || !canvasRef.current) return;
    const res = applyLaserProcessing(imgRef.current, canvasRef.current, cfg);
    setMeta(res);
  }, [cfg]);

  useEffect(() => {
    if (sourceUrl && imgRef.current) {
      const id = requestAnimationFrame(renderCanvas);
      return () => cancelAnimationFrame(id);
    }
  }, [sourceUrl, renderCanvas]);

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setFileName(file.name.replace(/\.[^.]+$/, ''));
      setSourceUrl(url);
      setShowOriginal(false);
      showToast(`Foto "${file.name}" lista para preparar a láser`);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast('No se pudo leer la imagen seleccionada', 'error');
    };
    img.src = url;
  };

  const handleDownloadPng = () => {
    if (!canvasRef.current || !sourceUrl) return;
    canvasRef.current.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${fileName || 'foto'}-laser-${cfg.algorithm}-${cfg.widthMm}mm-${cfg.dpi}dpi.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('PNG 1-bit listo para LightBurn / RDWorks descargado');
    }, 'image/png');
  };

  return (
    <div className="grid lg:grid-cols-[350px_1fr] gap-5 items-start">
      {/* CONTROLES */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-xs space-y-4 text-xs">
        <div className="space-y-2">
          <div className="font-bold text-slate-700 flex items-center gap-1.5">
            <ImageIcon className="w-4 h-4 text-red-600" />
            <span>1. Subir Fotografía o Logo (JPG / PNG)</span>
          </div>
          <label className="w-full px-4 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold flex items-center justify-center gap-2 cursor-pointer shadow-sm transition">
            <Upload className="w-4 h-4" />
            <span>{sourceUrl ? 'Cambiar Fotografía' : 'Elegir Foto (JPG / PNG / WebP)'}</span>
            <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
          </label>
        </div>

        {/* PRESETS POR MATERIAL */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="font-bold text-slate-700 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-red-600" />
            <span>Presets Rápidos por Material</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5">
            {MATERIAL_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setCfg((c) => ({ ...c, ...p.cfg }))}
                className="px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-red-50 border border-slate-200 hover:border-red-300 text-left font-semibold text-slate-700 hover:text-red-800 transition"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* ALGORITMO */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="font-bold text-slate-700">2. Algoritmo de Tramado Láser</div>
          <div className="space-y-1.5">
            {ALGORITHMS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setCfg((c) => ({ ...c, algorithm: a.id }))}
                className={`w-full text-left px-3 py-2 rounded-xl border transition ${
                  cfg.algorithm === a.id
                    ? 'bg-red-50 border-red-300 text-red-900'
                    : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <div className="font-bold text-xs">{a.label}</div>
                <div className="text-[10px] text-slate-500">{a.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* AJUSTES FINOS */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-red-600" />
              <span>3. Ajustes de Imagen</span>
            </span>
            <button
              type="button"
              onClick={() =>
                setCfg((c) => ({ ...c, brightness: 0, contrast: 0, gamma: 1, threshold: 128, invert: false }))
              }
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
              <span>Brillo</span>
              <span className="font-mono font-bold">{cfg.brightness}</span>
            </div>
            <input
              type="range"
              min={-80}
              max={80}
              value={cfg.brightness}
              onChange={(e) => setCfg((c) => ({ ...c, brightness: Number(e.target.value) }))}
              className="w-full accent-red-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
              <span>Contraste</span>
              <span className="font-mono font-bold">{cfg.contrast}</span>
            </div>
            <input
              type="range"
              min={-80}
              max={100}
              value={cfg.contrast}
              onChange={(e) => setCfg((c) => ({ ...c, contrast: Number(e.target.value) }))}
              className="w-full accent-red-600"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
              <span>Gamma (medios tonos)</span>
              <span className="font-mono font-bold">{cfg.gamma.toFixed(2)}</span>
            </div>
            <input
              type="range"
              min={0.4}
              max={2.2}
              step={0.05}
              value={cfg.gamma}
              onChange={(e) => setCfg((c) => ({ ...c, gamma: Number(e.target.value) }))}
              className="w-full accent-red-600"
            />
          </div>

          {cfg.algorithm === 'threshold' && (
            <div>
              <div className="flex justify-between text-[11px] text-slate-600 mb-0.5">
                <span>Umbral Blanco/Negro</span>
                <span className="font-mono font-bold">{cfg.threshold}</span>
              </div>
              <input
                type="range"
                min={20}
                max={235}
                value={cfg.threshold}
                onChange={(e) => setCfg((c) => ({ ...c, threshold: Number(e.target.value) }))}
                className="w-full accent-red-600"
              />
            </div>
          )}

          <label className="flex items-center gap-2 pt-1 font-semibold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={cfg.invert}
              onChange={(e) => setCfg((c) => ({ ...c, invert: e.target.checked }))}
              className="rounded border-slate-300 text-red-600"
            />
            <Contrast className="w-3.5 h-3.5 text-slate-500" />
            <span>Invertir (para Acrílico Negro / Pizarra / Vidrio)</span>
          </label>
        </div>

        {/* TAMAÑO FÍSICO Y DPI */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="font-bold text-slate-700">4. Tamaño Físico de Grabado</div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">Ancho (mm)</label>
              <input
                type="number"
                min={15}
                max={600}
                value={cfg.widthMm}
                onChange={(e) => setCfg((c) => ({ ...c, widthMm: Number(e.target.value) || 80 }))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 font-mono font-bold"
              />
            </div>
            <div>
              <label className="block text-[10px] text-slate-500 mb-0.5">Resolución (DPI)</label>
              <select
                value={cfg.dpi}
                onChange={(e) => setCfg((c) => ({ ...c, dpi: Number(e.target.value) }))}
                className="w-full px-2 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold"
              >
                <option value={150}>150 DPI (Rápido)</option>
                <option value={254}>254 DPI (CO2 Estándar)</option>
                <option value={300}>300 DPI (Alta Def.)</option>
              </select>
            </div>
          </div>
        </div>
      </div>

      {/* VISOR RESULTADO */}
      <div className="space-y-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {sourceUrl ? (
              <>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono font-bold text-slate-800">
                  {cfg.widthMm} × {meta.heightMm} mm
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 font-mono text-slate-600">
                  {meta.outW} × {meta.outH} px ({cfg.dpi} DPI)
                </span>
              </>
            ) : (
              <span className="text-slate-500">Sube una imagen para previsualizar el tramado láser</span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {sourceUrl && (
              <button
                type="button"
                onClick={() => setShowOriginal((v) => !v)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition"
              >
                {showOriginal ? 'Ver Tramado Láser' : 'Comparar Original'}
              </button>
            )}
            <button
              type="button"
              disabled={!sourceUrl}
              onClick={handleDownloadPng}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar PNG Láser</span>
            </button>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-xs flex items-center justify-center min-h-[440px] bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:16px_16px]">
          {!sourceUrl ? (
            <div className="text-center space-y-2 max-w-sm text-xs text-slate-500">
              <ImageIcon className="w-12 h-12 text-slate-300 mx-auto" />
              <div className="font-bold text-slate-700 text-sm">Preparador de Fotos para Grabado Láser</div>
              <p>
                Convierte fotos de clientes (retratos, mascotas, logos JPG/PNG) en imágenes 1-bit listas para grabar en madera, MDF, acrílico negro o pizarra en LightBurn / RDWorks.
              </p>
            </div>
          ) : (
            <div className="relative max-w-full flex items-center justify-center">
              <img
                src={sourceUrl}
                alt="Original"
                className={`max-w-full max-h-[460px] object-contain rounded-xl border border-slate-300 shadow-sm ${
                  showOriginal ? 'block' : 'hidden'
                }`}
              />
              <canvas
                ref={canvasRef}
                className={`max-w-full max-h-[460px] object-contain rounded-xl border border-slate-300 shadow-sm bg-white ${
                  showOriginal ? 'hidden' : 'block'
                }`}
                style={{ imageRendering: 'pixelated' }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
