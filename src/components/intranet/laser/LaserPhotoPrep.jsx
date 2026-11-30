import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Image as ImageIcon,
  Upload,
  Download,
  RotateCcw,
  SlidersHorizontal,
  Contrast,
  Sparkles,
  FlipHorizontal2,
  Wand2,
  ZoomIn,
  Crop,
  Undo2,
} from 'lucide-react';
import { useErp } from '../../../context/ErpContext';

const ALGORITHMS = [
  { id: 'floyd', label: 'Floyd-Steinberg (Madera / MDF)', desc: 'Degradado fotográfico con densidad ajustable' },
  { id: 'atkinson', label: 'Atkinson (Acrílico / Pizarra)', desc: 'Mayor contraste y limpieza en luces' },
  { id: 'halftone', label: 'Halftone / Semitono (Puntos)', desc: 'Grilla de puntos circulares estilo GravoLab' },
  { id: 'threshold', label: 'Blanco / Negro Puro (Logos)', desc: 'Binarización limpia para logos JPG/PNG' },
  { id: 'grayscale', label: 'Escala de Grises (Relieve)', desc: 'Para potencia variable / 3D' },
];

const MATERIAL_PRESETS = [
  {
    id: 'wood',
    label: 'Madera / MDF',
    cfg: {
      algorithm: 'floyd',
      brightness: 8,
      contrast: 22,
      gamma: 1.15,
      sharpen: 30,
      invert: false,
      mirror: false,
      threshold: 128,
    },
  },
  {
    id: 'acrylic_clear',
    label: 'Acrílico Transparente (Espejado)',
    cfg: {
      algorithm: 'atkinson',
      brightness: 5,
      contrast: 26,
      gamma: 1.1,
      sharpen: 35,
      invert: true,
      mirror: true,
      threshold: 128,
    },
  },
  {
    id: 'acrylic_black',
    label: 'Acrílico Negro / Pizarra',
    cfg: {
      algorithm: 'atkinson',
      brightness: 12,
      contrast: 28,
      gamma: 1.2,
      sharpen: 35,
      invert: true,
      mirror: false,
      threshold: 128,
    },
  },
  {
    id: 'logo',
    label: 'Logo Alto Contraste (JPG/PNG)',
    cfg: {
      algorithm: 'threshold',
      brightness: 0,
      contrast: 35,
      gamma: 1.0,
      sharpen: 40,
      invert: false,
      mirror: false,
      threshold: 140,
    },
  },
];

/**
 * Flood-fill desde los 4 bordes para detectar y eliminar fondo uniforme (retorna máscara Uint8Array: 1 = fondo)
 */
function computeEdgeBackgroundMask(data, w, h, tolerance) {
  const mask = new Uint8Array(w * h);
  if (tolerance <= 0) return mask;

  // Muestrear color promedio de las 4 esquinas
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  let refR = 0;
  let refG = 0;
  let refB = 0;
  corners.forEach((p) => {
    refR += data[p * 4];
    refG += data[p * 4 + 1];
    refB += data[p * 4 + 2];
  });
  refR /= 4;
  refG /= 4;
  refB /= 4;

  const maxDistSq = tolerance * tolerance * 3;
  const visited = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);
  let head = 0;
  let tail = 0;

  const tryPush = (x, y) => {
    const idx = y * w + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    const i = idx * 4;
    if (data[i + 3] < 20) {
      mask[idx] = 1;
      queue[tail++] = idx;
      return;
    }
    const dr = data[i] - refR;
    const dg = data[i + 1] - refG;
    const db = data[i + 2] - refB;
    if (dr * dr + dg * dg + db * db <= maxDistSq) {
      mask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    tryPush(x, 0);
    tryPush(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    tryPush(0, y);
    tryPush(w - 1, y);
  }

  while (head < tail) {
    const cur = queue[head++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    if (cx > 0) tryPush(cx - 1, cy);
    if (cx + 1 < w) tryPush(cx + 1, cy);
    if (cy > 0) tryPush(cx, cy - 1);
    if (cy + 1 < h) tryPush(cx, cy + 1);
  }

  return mask;
}

/**
 * Realce de nitidez (Unsharp Mask 3x3) para rescatar fotos comprimidas de WhatsApp antes del dithering
 */
function sharpenGrayscale(gray, w, h, amountPct) {
  if (amountPct <= 0) return gray;
  const k = (amountPct / 100) * 1.4;
  const out = new Float32Array(gray.length);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (x === 0 || y === 0 || x === w - 1 || y === h - 1) {
        out[idx] = gray[idx];
        continue;
      }
      const blur =
        (gray[idx - w - 1] +
          gray[idx - w] * 2 +
          gray[idx - w + 1] +
          gray[idx - 1] * 2 +
          gray[idx] * 4 +
          gray[idx + 1] * 2 +
          gray[idx + w - 1] +
          gray[idx + w] * 2 +
          gray[idx + w + 1]) /
        16;
      const val = gray[idx] + k * (gray[idx] - blur);
      out[idx] = Math.max(0, Math.min(255, val));
    }
  }
  return out;
}

function applyLaserProcessing(srcImg, canvas, cfg) {
  const dpi = Number(cfg.dpi) || 254;
  const targetWidthMm = Math.max(15, Number(cfg.widthMm) || 100);

  // Recorte por porcentajes aplicado sobre la imagen fuente (siempre dejando al menos 15% útil)
  const rawL = Math.max(0, Math.min(75, Number(cfg.cropLeft) || 0));
  const rawR = Math.max(0, Math.min(75, Number(cfg.cropRight) || 0));
  const rawT = Math.max(0, Math.min(75, Number(cfg.cropTop) || 0));
  const rawB = Math.max(0, Math.min(75, Number(cfg.cropBottom) || 0));
  const cL = (rawL + rawR > 85 ? rawL * (85 / (rawL + rawR)) : rawL) / 100;
  const cR = (rawL + rawR > 85 ? rawR * (85 / (rawL + rawR)) : rawR) / 100;
  const cT = (rawT + rawB > 85 ? rawT * (85 / (rawT + rawB)) : rawT) / 100;
  const cB = (rawT + rawB > 85 ? rawB * (85 / (rawT + rawB)) : rawB) / 100;

  const sx = Math.round(srcImg.naturalWidth * cL);
  const sy = Math.round(srcImg.naturalHeight * cT);
  const sw = Math.max(16, Math.round(srcImg.naturalWidth * Math.max(0.1, 1 - cL - cR)));
  const sh = Math.max(16, Math.round(srcImg.naturalHeight * Math.max(0.1, 1 - cT - cB)));

  const aspect = sh / Math.max(1, sw);
  const targetHeightMm = targetWidthMm * aspect;

  // Upscale HD + Densidad de puntos (como GravoLab: menor densidad = puntos más separados, evita sobre-quemar)
  const upscaleMult = cfg.upscale2x ? 1.5 : 1;
  const densityScale =
    cfg.algorithm === 'floyd' || cfg.algorithm === 'atkinson'
      ? Math.max(0.25, Math.min(1, Number(cfg.density) || 0.7))
      : 1;
  const rawW = Math.round((targetWidthMm / 25.4) * dpi * upscaleMult * densityScale);
  const rawH = Math.round((targetHeightMm / 25.4) * dpi * upscaleMult * densityScale);
  const maxPx = 2200;
  const scale = Math.min(1, maxPx / Math.max(rawW, rawH));
  const w = Math.max(32, Math.round(rawW * scale));
  const h = Math.max(32, Math.round(rawH * scale));

  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.clearRect(0, 0, w, h);

  ctx.save();
  if (cfg.mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(srcImg, sx, sy, sw, sh, 0, 0, w, h);
  ctx.restore();

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;

  // 1. Detección opcional de fondo desde bordes (flood-fill)
  const bgMask = cfg.removeBg ? computeEdgeBackgroundMask(data, w, h, Number(cfg.bgTolerance) || 35) : null;

  // 2. Luminancia + brillo + contraste + gamma + inversión
  let gray = new Float32Array(w * h);
  const bright = Number(cfg.brightness) || 0;
  const contr = Number(cfg.contrast) || 0;
  const contrastFactor = (259 * (contr + 255)) / (255 * (259 - contr));
  const gamma = Math.max(0.3, Math.min(2.5, Number(cfg.gamma) || 1));
  const invGamma = 1 / gamma;

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const alpha = data[i + 3] / 255;
    const isTransparent = alpha < 0.22 || (bgMask && bgMask[p] === 1);
    if (isTransparent) {
      // Fondo removido = SIEMPRE blanco (255 = el láser NO dispara) incluso si Invertir está activo
      gray[p] = 255;
      continue;
    }
    let lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    lum = contrastFactor * (lum - 128) + 128 + bright;
    lum = Math.max(0, Math.min(255, lum));
    lum = 255 * Math.pow(lum / 255, invGamma);
    if (cfg.invert) lum = 255 - lum;
    // Difuminar suavemente bordes semitransparentes del recorte IA hacia blanco (sin manchas oscuras sueltas)
    gray[p] = lum * alpha + 255 * (1 - alpha);
  }

  // 3. Realce de nitidez (Unsharp Mask)
  if (Number(cfg.sharpen) > 0) {
    gray = sharpenGrayscale(gray, w, h, Number(cfg.sharpen));
  }

  // 4. Viñeta suave radial (funde los bordes a blanco = láser no dispara, ideal acrílico cristal)
  const vignetteStrength = Number(cfg.vignette) || 0; // 0..100
  if (vignetteStrength > 0) {
    const cx = w / 2;
    const cy = h / 2;
    const innerR = Math.max(0.25, 0.95 - (vignetteStrength / 100) * 0.6);
    for (let y = 0; y < h; y++) {
      const dy = (y - cy) / cy;
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / cx;
        const dist = Math.hypot(dx, dy);
        if (dist > innerR) {
          const t = Math.min(1, (dist - innerR) / Math.max(0.05, 1.0 - innerR));
          const smooth = t * t * (3 - 2 * t);
          const idx = y * w + x;
          gray[idx] = gray[idx] + (255 - gray[idx]) * smooth;
        }
      }
    }
  }

  // Re-asegurar fondo removido en 255 puro antes del dithering
  if (bgMask) {
    for (let p = 0; p < gray.length; p++) {
      if (bgMask[p] === 1) gray[p] = 255;
    }
  }

  // 5. Algoritmo de tramado láser
  if (cfg.algorithm === 'floyd') {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (bgMask && bgMask[idx] === 1) {
          gray[idx] = 255;
          continue;
        }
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
        if (bgMask && bgMask[idx] === 1) {
          gray[idx] = 255;
          continue;
        }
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
  } else if (cfg.algorithm === 'halftone') {
    // Semitono (Halftone) por grilla de círculos estilo GravoLab
    const cell = Math.max(4, Math.min(20, parseInt(cfg.halftoneCell, 10) || 8));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#000000';
    for (let cy = Math.floor(cell / 2); cy < h; cy += cell) {
      for (let cx = Math.floor(cell / 2); cx < w; cx += cell) {
        let sum = 0;
        let cnt = 0;
        const y0 = Math.max(0, cy - Math.floor(cell / 2));
        const y1 = Math.min(h, cy + Math.ceil(cell / 2));
        const x0 = Math.max(0, cx - Math.floor(cell / 2));
        const x1 = Math.min(w, cx + Math.ceil(cell / 2));
        for (let yy = y0; yy < y1; yy++) {
          for (let xx = x0; xx < x1; xx++) {
            sum += gray[yy * w + xx];
            cnt++;
          }
        }
        const avg = cnt > 0 ? sum / cnt : 255;
        const darkness = 1 - avg / 255; // 0 = blanco, 1 = negro
        const radius = darkness * (cell * 0.56);
        if (radius > 0.35) {
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    return {
      outW: w,
      outH: h,
      heightMm: Number(targetHeightMm.toFixed(1)),
    };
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

/**
 * Genera un archivo .BMP 1-bit monocromático puro con DPI físico real en el encabezado
 * (formato nativo ideal para RDWorks v8: entra 1:1 en mm sin re-tramado).
 */
function canvasTo1BitBmpBlob(canvas, dpi = 254) {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const { data } = ctx.getImageData(0, 0, w, h);

  const rowBytes = Math.ceil(w / 32) * 4; // filas alineadas a 4 bytes
  const pixelArraySize = rowBytes * h;
  const headerSize = 14 + 40 + 8; // BITMAPFILEHEADER + BITMAPINFOHEADER + paleta 2 colores (negro/blanco)
  const fileSize = headerSize + pixelArraySize;

  const buf = new ArrayBuffer(fileSize);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  // BITMAPFILEHEADER (14 bytes)
  view.setUint8(0, 0x42); // 'B'
  view.setUint8(1, 0x4d); // 'M'
  view.setUint32(2, fileSize, true);
  view.setUint32(6, 0, true);
  view.setUint32(10, headerSize, true);

  // BITMAPINFOHEADER (40 bytes)
  const ppm = Math.round((dpi / 25.4) * 1000); // píxeles por metro para escala 1:1 mm en RDWorks
  view.setUint32(14, 40, true);
  view.setInt32(18, w, true);
  view.setInt32(22, h, true); // positivo = bottom-up estándar BMP
  view.setUint16(26, 1, true); // planes
  view.setUint16(28, 1, true); // 1 bit por píxel (monocromo)
  view.setUint32(30, 0, true); // BI_RGB sin compresión
  view.setUint32(34, pixelArraySize, true);
  view.setInt32(38, ppm, true); // X pixels per meter
  view.setInt32(42, ppm, true); // Y pixels per meter
  view.setUint32(46, 2, true); // 2 colores
  view.setUint32(50, 2, true);

  // Paleta (8 bytes): índice 0 = negro (0,0,0), índice 1 = blanco (255,255,255)
  view.setUint32(54, 0x00000000, true);
  view.setUint32(58, 0x00ffffff, true);

  // Datos de píxeles (bottom-up)
  for (let y = 0; y < h; y++) {
    const srcY = h - 1 - y;
    const rowOffset = headerSize + y * rowBytes;
    for (let x = 0; x < w; x++) {
      const i = (srcY * w + x) * 4;
      const isWhite = data[i] >= 128;
      if (isWhite) {
        bytes[rowOffset + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }

  return new Blob([buf], { type: 'image/bmp' });
}

const INITIAL_PHOTO_CFG = {
  algorithm: 'floyd',
  widthMm: 100,
  dpi: 254,
  density: 0.7,
  halftoneCell: 9,
  brightness: 8,
  contrast: 22,
  gamma: 1.15,
  sharpen: 30,
  threshold: 128,
  invert: false,
  mirror: false,
  removeBg: false,
  bgTolerance: 38,
  vignette: 0,
  upscale2x: false,
  cropLeft: 0,
  cropRight: 0,
  cropTop: 0,
  cropBottom: 0,
};

export default function LaserPhotoPrep() {
  const { showToast } = useErp();
  const canvasRef = useRef(null);
  const imgRef = useRef(null);

  const [sourceUrl, setSourceUrl] = useState('');
  const [originalUrl, setOriginalUrl] = useState('');
  const [aiCutoutUrl, setAiCutoutUrl] = useState('');
  const [fileName, setFileName] = useState('');
  const [showOriginal, setShowOriginal] = useState(false);
  const [acrylicSim, setAcrylicSim] = useState(false);
  const [aiRemoving, setAiRemoving] = useState(false);
  const [aiStatus, setAiStatus] = useState('');
  const [aiApplied, setAiApplied] = useState(false);
  const [meta, setMeta] = useState({ outW: 0, outH: 0, heightMm: 0 });

  const [cfg, setCfgState] = useState(INITIAL_PHOTO_CFG);
  const [history, setHistory] = useState([]);
  const lastSnapTimeRef = useRef(0);

  // Wrapper de setCfg que guarda historial paso a paso (agrupa arrastres rápidos de slider en 450ms)
  const setCfg = useCallback(
    (updater, { skipHistory = false } = {}) => {
      setCfgState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (!skipHistory && sourceUrl) {
          const now = Date.now();
          const shouldPush = now - lastSnapTimeRef.current > 450;
          lastSnapTimeRef.current = now;
          if (shouldPush) {
            setHistory((h) => [...h.slice(-24), { cfg: prev, aiApplied }]);
          }
        }
        return next;
      });
    },
    [sourceUrl, aiApplied]
  );

  const loadImageUrlIntoRef = useCallback((url, onDone) => {
    if (!url) return;
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setSourceUrl(url);
      onDone?.();
    };
    img.src = url;
  }, []);

  const handleUndoStep = () => {
    if (history.length === 0) return;
    const prevSnap = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setCfgState(prevSnap.cfg);
    if (prevSnap.aiApplied !== aiApplied) {
      const targetUrl = prevSnap.aiApplied && aiCutoutUrl ? aiCutoutUrl : originalUrl;
      setAiApplied(prevSnap.aiApplied);
      loadImageUrlIntoRef(targetUrl);
    }
    showToast('Paso anterior restaurado', 'info');
  };

  const handleResetToStart = () => {
    if (!originalUrl) return;
    setHistory([]);
    setCfgState(INITIAL_PHOTO_CFG);
    setAiApplied(false);
    setAcrylicSim(false);
    setShowOriginal(false);
    loadImageUrlIntoRef(originalUrl, () => {
      showToast('Proceso reiniciado a la foto original');
    });
  };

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
      setOriginalUrl(url);
      setAiCutoutUrl('');
      setHistory([]);
      setAiApplied(false);
      setAiStatus('');
      setShowOriginal(false);
      setCfgState((c) => ({ ...c, cropLeft: 0, cropRight: 0, cropTop: 0, cropBottom: 0 }));
      showToast(`Foto "${file.name}" lista (${img.naturalWidth}×${img.naturalHeight} px)`);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      showToast('No se pudo leer la imagen seleccionada', 'error');
    };
    img.src = url;
  };

  const handleRemoveBgAI = async () => {
    if (!originalUrl || aiRemoving) return;
    setAiRemoving(true);
    setAiStatus('Cargando motor IA (primera vez ~40 MB, luego queda en caché)...');
    try {
      const { removeBackground } = await import('@imgly/background-removal');
      const resultBlob = await removeBackground(originalUrl, {
        model: 'isnet_quint8', // versión cuantizada rápida y liviana ideal para navegador
        progress: (key, current, total) => {
          if (total > 0) {
            const pct = Math.min(100, Math.round((current / total) * 100));
            setAiStatus(
              String(key).includes('fetch')
                ? `Descargando modelo IA... ${pct}%`
                : `Recortando sujeto con IA... ${pct}%`
            );
          }
        },
      });
      const cutoutUrl = URL.createObjectURL(resultBlob);
      const img = new Image();
      img.onload = () => {
        setHistory((h) => [...h.slice(-24), { cfg, aiApplied }]);
        imgRef.current = img;
        setAiCutoutUrl(cutoutUrl);
        setSourceUrl(cutoutUrl);
        setAiApplied(true);
        setAiStatus('');
        setCfgState((c) => ({ ...c, removeBg: false }));
        showToast('¡Fondo removido con IA! El fondo queda 100% limpio para el láser');
      };
      img.onerror = () => {
        URL.revokeObjectURL(cutoutUrl);
        showToast('No se pudo aplicar el recorte IA', 'error');
      };
      img.src = cutoutUrl;
    } catch (err) {
      console.warn('AI BG removal error:', err);
      showToast(err?.message || 'Error al ejecutar la IA de remoción de fondo', 'error');
      setAiStatus('');
    } finally {
      setAiRemoving(false);
    }
  };

  const handleAutoCrop = () => {
    const canvas = canvasRef.current;
    if (!canvas || !imgRef.current) return;

    // Analizar directamente los puntos REALES donde dispara el láser (píxeles negros en el canvas)
    const cw = canvas.width;
    const ch = canvas.height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const { data } = ctx.getImageData(0, 0, cw, ch);

    const colHits = new Uint32Array(cw);
    const rowHits = new Uint32Array(ch);
    const step = Math.max(1, Math.floor(Math.max(cw, ch) / 400));

    for (let y = 0; y < ch; y += step) {
      for (let x = 0; x < cw; x += step) {
        const i = (y * cw + x) * 4;
        if (data[i] < 128) {
          colHits[x]++;
          rowHits[y]++;
        }
      }
    }

    const sampledRows = Math.ceil(ch / step);
    const sampledCols = Math.ceil(cw / step);
    const minColDots = Math.max(2, Math.round(sampledRows * 0.01));
    const minRowDots = Math.max(2, Math.round(sampledCols * 0.01));

    let minX = 0;
    while (minX < cw && colHits[minX] < minColDots) minX += step;
    let maxX = cw - 1;
    while (maxX > minX && colHits[maxX] < minColDots) maxX -= step;

    let minY = 0;
    while (minY < ch && rowHits[minY] < minRowDots) minY += step;
    let maxY = ch - 1;
    while (maxY > minY && rowHits[maxY] < minRowDots) maxY -= step;

    if (maxX <= minX || maxY <= minY) {
      showToast('No se detectaron puntos de grabado para recortar', 'info');
      return;
    }

    // Convertir el recorte detectado en el canvas visible a porcentajes de la imagen original
    const pad = 2;
    const visLeftPct = Math.max(0, (minX / cw) * 100 - pad);
    const visRightPct = Math.max(0, ((cw - 1 - maxX) / cw) * 100 - pad);
    const visTopPct = Math.max(0, (minY / ch) * 100 - pad);
    const visBottomPct = Math.max(0, ((ch - 1 - maxY) / ch) * 100 - pad);

    const curL = Number(cfg.cropLeft) || 0;
    const curR = Number(cfg.cropRight) || 0;
    const curT = Number(cfg.cropTop) || 0;
    const curB = Number(cfg.cropBottom) || 0;
    const spanX = Math.max(10, 100 - curL - curR);
    const spanY = Math.max(10, 100 - curT - curB);

    // Si está espejado, izquierda visible corresponde a derecha en la imagen fuente
    const addSrcLeft = ((cfg.mirror ? visRightPct : visLeftPct) / 100) * spanX;
    const addSrcRight = ((cfg.mirror ? visLeftPct : visRightPct) / 100) * spanX;
    const addSrcTop = (visTopPct / 100) * spanY;
    const addSrcBottom = (visBottomPct / 100) * spanY;

    const nextL = Math.max(0, Math.min(70, Math.round(curL + addSrcLeft)));
    const nextR = Math.max(0, Math.min(70, Math.round(curR + addSrcRight)));
    const nextT = Math.max(0, Math.min(70, Math.round(curT + addSrcTop)));
    const nextB = Math.max(0, Math.min(70, Math.round(curB + addSrcBottom)));

    setCfg((c) => ({ ...c, cropLeft: nextL, cropRight: nextR, cropTop: nextT, cropBottom: nextB }));
    showToast(`Encuadrado a los puntos láser: Izq ${nextL}% · Der ${nextR}% · Arr ${nextT}% · Abj ${nextB}%`);
  };

  const handleRestoreOriginalBg = () => {
    if (!originalUrl) return;
    const img = new Image();
    img.onload = () => {
      imgRef.current = img;
      setSourceUrl(originalUrl);
      setAiApplied(false);
      showToast('Foto original restaurada');
    };
    img.src = originalUrl;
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
      showToast('PNG descargado');
    }, 'image/png');
  };

  const handleDownloadBmpRdworks = () => {
    if (!canvasRef.current || !sourceUrl) return;
    const effectiveDpi = Math.round((canvasRef.current.width / Math.max(1, Number(cfg.widthMm) || 100)) * 25.4);
    const blob = canvasTo1BitBmpBlob(canvasRef.current, effectiveDpi);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileName || 'foto'}-RDWorks-${cfg.widthMm}mm-${cfg.dpi}dpi.bmp`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(`BMP 1-bit (${cfg.widthMm} mm) listo para importar directo en RDWorks`);
  };

  return (
    <div className="grid lg:grid-cols-[360px_1fr] gap-5 items-start">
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
          <div className="grid grid-cols-2 gap-1.5">
            {MATERIAL_PRESETS.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setCfg((c) => ({ ...c, ...p.cfg }))}
                className="px-2.5 py-1.5 rounded-lg bg-slate-50 hover:bg-red-50 border border-slate-200 hover:border-red-300 text-left font-semibold text-[11px] text-slate-700 hover:text-red-800 transition"
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* LIMPIEZA DE FONDO, VIÑETA Y UPSCALE */}
        <div className="pt-3 border-t border-slate-100 space-y-2.5">
          <div className="font-bold text-slate-700 flex items-center gap-1.5">
            <Wand2 className="w-3.5 h-3.5 text-red-600" />
            <span>2. Fondo, Viñeta y Upscale</span>
          </div>

          <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
            {/* BOTÓN DE REMOCIÓN DE FONDO CON IA (CARGA BAJO DEMANDA) */}
            <div className="space-y-1.5 pb-2 border-b border-slate-200">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={!sourceUrl || aiRemoving}
                  onClick={handleRemoveBgAI}
                  className="flex-1 px-3 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 disabled:opacity-45 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 shadow-xs transition"
                >
                  <Sparkles className={`w-3.5 h-3.5 ${aiRemoving ? 'animate-spin' : ''}`} />
                  <span>
                    {aiRemoving
                      ? 'Procesando IA...'
                      : aiApplied
                        ? 'Re-recortar con IA'
                        : 'Quitar Fondo con IA (Fotos complejas)'}
                  </span>
                </button>
                {aiApplied && !aiRemoving && (
                  <button
                    type="button"
                    onClick={handleRestoreOriginalBg}
                    className="px-2.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[11px] font-semibold text-slate-700"
                    title="Volver a la foto con fondo"
                  >
                    Deshacer
                  </button>
                )}
              </div>
              {aiStatus && (
                <div className="text-[10px] font-semibold text-violet-700 animate-pulse">
                  {aiStatus}
                </div>
              )}
              {aiApplied && !aiStatus && (
                <div className="text-[10px] font-semibold text-emerald-700">
                  ✓ Sujeto recortado con IA — el fondo transparente no dispara el láser.
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 font-semibold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={cfg.removeBg}
                onChange={(e) => setCfg((c) => ({ ...c, removeBg: e.target.checked }))}
                className="rounded border-slate-300 text-red-600"
              />
              <span>Remover fondo desde bordes (Varita)</span>
            </label>
            {cfg.removeBg && (
              <div>
                <div className="flex justify-between text-[10px] text-slate-500">
                  <span>Tolerancia de color de fondo</span>
                  <span className="font-mono font-bold">{cfg.bgTolerance}</span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={110}
                  value={cfg.bgTolerance}
                  onChange={(e) => setCfg((c) => ({ ...c, bgTolerance: Number(e.target.value) }))}
                  className="w-full accent-red-600"
                />
              </div>
            )}

            <div>
              <div className="flex justify-between text-[10px] text-slate-600">
                <span>Viñeta suave (fundir bordes en acrílico)</span>
                <span className="font-mono font-bold">{cfg.vignette}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={cfg.vignette}
                onChange={(e) => setCfg((c) => ({ ...c, vignette: Number(e.target.value) }))}
                className="w-full accent-red-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.upscale2x}
                  onChange={(e) => setCfg((c) => ({ ...c, upscale2x: e.target.checked }))}
                  className="rounded border-slate-300 text-red-600"
                />
                <ZoomIn className="w-3.5 h-3.5 text-slate-500" />
                <span>Upscale HD</span>
              </label>
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cfg.mirror}
                  onChange={(e) => setCfg((c) => ({ ...c, mirror: e.target.checked }))}
                  className="rounded border-slate-300 text-red-600"
                />
                <FlipHorizontal2 className="w-3.5 h-3.5 text-slate-500" />
                <span>Espejar</span>
              </label>
            </div>
          </div>
        </div>

        {/* RECORTE (AUTO-CROP + MANUAL) */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <Crop className="w-3.5 h-3.5 text-red-600" />
              <span>Recortar Imagen (Quitar Sobrantes)</span>
            </span>
            {(cfg.cropLeft > 0 || cfg.cropRight > 0 || cfg.cropTop > 0 || cfg.cropBottom > 0) && (
              <button
                type="button"
                onClick={() => setCfg((c) => ({ ...c, cropLeft: 0, cropRight: 0, cropTop: 0, cropBottom: 0 }))}
                className="text-[10px] font-semibold text-slate-500 hover:text-red-600"
              >
                Restaurar
              </button>
            )}
          </div>
          <button
            type="button"
            disabled={!sourceUrl}
            onClick={handleAutoCrop}
            className="w-full px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white font-bold text-[11px] flex items-center justify-center gap-1.5 transition"
          >
            <Crop className="w-3.5 h-3.5" />
            <span>Auto-Recortar Sujeto (quitar espacios vacíos)</span>
          </button>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
            <div>
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>Izquierda</span>
                <span className="font-mono font-bold">{cfg.cropLeft}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={70}
                value={cfg.cropLeft}
                onChange={(e) => setCfg((c) => ({ ...c, cropLeft: Number(e.target.value) }))}
                className="w-full accent-red-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>Derecha</span>
                <span className="font-mono font-bold">{cfg.cropRight}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={70}
                value={cfg.cropRight}
                onChange={(e) => setCfg((c) => ({ ...c, cropRight: Number(e.target.value) }))}
                className="w-full accent-red-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>Arriba</span>
                <span className="font-mono font-bold">{cfg.cropTop}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={70}
                value={cfg.cropTop}
                onChange={(e) => setCfg((c) => ({ ...c, cropTop: Number(e.target.value) }))}
                className="w-full accent-red-600"
              />
            </div>
            <div>
              <div className="flex justify-between text-[10px] text-slate-500">
                <span>Abajo</span>
                <span className="font-mono font-bold">{cfg.cropBottom}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={70}
                value={cfg.cropBottom}
                onChange={(e) => setCfg((c) => ({ ...c, cropBottom: Number(e.target.value) }))}
                className="w-full accent-red-600"
              />
            </div>
          </div>
        </div>

        {/* ALGORITMO */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="font-bold text-slate-700">3. Algoritmo de Tramado Láser</div>
          <div className="space-y-1.5">
            {ALGORITHMS.map((a) => (
              <button
                key={a.id}
                type="button"
                onClick={() => setCfg((c) => ({ ...c, algorithm: a.id }))}
                className={`w-full text-left px-3 py-1.5 rounded-xl border transition ${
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
          {(cfg.algorithm === 'floyd' || cfg.algorithm === 'atkinson') && (
            <div className="pt-1">
              <div className="flex justify-between text-[10px] text-slate-600">
                <span>Densidad de puntos (evita sobre-quemar)</span>
                <span className="font-mono font-bold">{Math.round(cfg.density * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.25}
                max={1}
                step={0.05}
                value={cfg.density}
                onChange={(e) => setCfg((c) => ({ ...c, density: Number(e.target.value) }))}
                className="w-full accent-red-600"
              />
            </div>
          )}

          {cfg.algorithm === 'halftone' && (
            <div className="pt-1">
              <div className="flex justify-between text-[10px] text-slate-600">
                <span>Tamaño de celda Halftone (px)</span>
                <span className="font-mono font-bold">{cfg.halftoneCell} px</span>
              </div>
              <input
                type="range"
                min={4}
                max={20}
                step={1}
                value={cfg.halftoneCell}
                onChange={(e) => setCfg((c) => ({ ...c, halftoneCell: Number(e.target.value) }))}
                className="w-full accent-red-600"
              />
            </div>
          )}
        </div>

        {/* AJUSTES FINOS */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 flex items-center gap-1.5">
              <SlidersHorizontal className="w-3.5 h-3.5 text-red-600" />
              <span>4. Brillo, Contraste y Nitidez</span>
            </span>
            <button
              type="button"
              onClick={() =>
                setCfg((c) => ({
                  ...c,
                  brightness: 0,
                  contrast: 0,
                  gamma: 1,
                  sharpen: 0,
                  threshold: 128,
                  invert: false,
                  vignette: 0,
                  removeBg: false,
                }))
              }
              className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 inline-flex items-center gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            <div>
              <div className="flex justify-between text-[10px] text-slate-600">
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
              <div className="flex justify-between text-[10px] text-slate-600">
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
              <div className="flex justify-between text-[10px] text-slate-600">
                <span>Gamma</span>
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
            <div>
              <div className="flex justify-between text-[10px] text-slate-600">
                <span>Nitidez (Sharpen)</span>
                <span className="font-mono font-bold">{cfg.sharpen}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={cfg.sharpen}
                onChange={(e) => setCfg((c) => ({ ...c, sharpen: Number(e.target.value) }))}
                className="w-full accent-red-600"
              />
            </div>
          </div>

          {cfg.algorithm === 'threshold' && (
            <div>
              <div className="flex justify-between text-[10px] text-slate-600">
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
            <span>Invertir (Acrílico Transparente / Negro / Pizarra)</span>
          </label>
        </div>

        {/* TAMAÑO FÍSICO Y DPI */}
        <div className="pt-3 border-t border-slate-100 space-y-2">
          <div className="font-bold text-slate-700">5. Tamaño Físico de Grabado</div>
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
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-mono font-bold"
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
                {cfg.mirror && (
                  <span className="px-2 py-0.5 rounded-full bg-violet-50 border border-violet-200 text-violet-700 text-[10px] font-bold">
                    Espejado
                  </span>
                )}
              </>
            ) : (
              <span className="text-slate-500">Sube una imagen para previsualizar el tramado láser</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sourceUrl && (
              <>
                <button
                  type="button"
                  disabled={history.length === 0}
                  onClick={handleUndoStep}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 disabled:opacity-40 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition"
                  title="Deshacer el último ajuste paso a paso"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  <span>Deshacer{history.length > 0 ? ` (${history.length})` : ''}</span>
                </button>
                <button
                  type="button"
                  onClick={handleResetToStart}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-xs font-semibold text-slate-600 hover:text-red-700 inline-flex items-center gap-1.5 transition"
                  title="Volver a la foto original y reiniciar todos los parámetros"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Reset</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAcrylicSim((v) => !v)}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold transition ${
                    acrylicSim
                      ? 'bg-slate-900 border-slate-900 text-sky-300'
                      : 'border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700'
                  }`}
                  title="Simula cómo brillarán los puntos grabados sobre acrílico cristal/LED o pizarra oscura"
                >
                  {acrylicSim ? 'Vista Acrílico LED ✓' : 'Simular Acrílico LED'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowOriginal((v) => !v)}
                  className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 transition"
                >
                  {showOriginal ? 'Ver Tramado Láser' : 'Comparar Original'}
                </button>
              </>
            )}
            <button
              type="button"
              disabled={!sourceUrl}
              onClick={handleDownloadBmpRdworks}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
              title="BMP monocromático 1-bit con escala real en mm para importar directo en RDWorks"
            >
              <Download className="w-3.5 h-3.5" />
              <span>BMP 1-bit (RDWorks)</span>
            </button>
            <button
              type="button"
              disabled={!sourceUrl}
              onClick={handleDownloadPng}
              className="px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PNG</span>
            </button>
          </div>
        </div>

        <div
          className={`border border-slate-200 rounded-2xl p-6 shadow-xs flex items-center justify-center min-h-[440px] transition ${
            acrylicSim && !showOriginal
              ? 'bg-zinc-950'
              : 'bg-white bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] [background-size:16px_16px]'
          }`}
        >
          {!sourceUrl ? (
            <div className="text-center space-y-2 max-w-sm text-xs text-slate-500">
              <ImageIcon className="w-12 h-12 text-slate-300 mx-auto" />
              <div className="font-bold text-slate-700 text-sm">Preparador de Fotos para Grabado Láser</div>
              <p>
                Convierte fotos de clientes en imágenes 1-bit con remoción de fondo, viñeta suave para acrílico transparente, Halftone, densidad de puntos, nitidez y espejado listo para LightBurn (<em>Pass-Through</em>).
              </p>
            </div>
          ) : (
            <div className="relative max-w-full flex items-center justify-center">
              <img
                src={originalUrl || sourceUrl}
                alt="Original"
                className={`max-w-full max-h-[460px] object-contain rounded-xl border border-slate-300 shadow-sm ${
                  showOriginal ? 'block' : 'hidden'
                }`}
              />
              <canvas
                ref={canvasRef}
                className={`max-w-full max-h-[460px] object-contain rounded-xl border shadow-sm ${
                  acrylicSim ? 'border-sky-500/40 bg-black' : 'border-slate-300 bg-white'
                } ${showOriginal ? 'hidden' : 'block'}`}
                style={{
                  imageRendering: 'pixelated',
                  filter: acrylicSim ? 'invert(1) drop-shadow(0 0 8px rgba(56,189,248,0.45))' : 'none',
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
