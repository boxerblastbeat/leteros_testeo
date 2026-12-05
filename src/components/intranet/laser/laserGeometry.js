/**
 * Motor geométrico puro para Corte Láser & Router CNC (escala 1:1 en milímetros).
 * Genera cajas paramétricas con encastres (finger joints) y compensación kerf,
 * exporta SVG y DXF reales listos para LightBurn / RDWorks / Aspire / CorelDRAW,
 * y ofrece utilidades de escalado y ajuste de ranuras para plantillas SVG subidas.
 */

const fmt = (n) => Number(n.toFixed(3));

/**
 * Genera puntos [x, y] a lo largo de un borde desde (x1, y1) hasta (x2, y2).
 * mode:
 *  - 'flat': línea recta
 *  - 'tabs': sobresale hacia afuera (+normal) en los dientes pares
 *  - 'slots': entra hacia adentro (-normal) en los dientes pares (complementario de tabs)
 */
function buildEdgePoints(x1, y1, x2, y2, { mode = 'flat', thickness = 3, kerf = 0.15, tabCount = 5 }) {
  if (mode === 'flat' || tabCount < 1) {
    return [[x2, y2]];
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < thickness * 3) return [[x2, y2]];

  // Vector unitario tangente y normal hacia afuera (borde en sentido horario -> normal a la izquierda: (dy, -dx)/len)
  const tx = dx / len;
  const ty = dy / len;
  const nx = dy / len;
  const ny = -dx / len;

  // Asegurar número impar de segmentos para simetría (esquina - diente - hueco - ... - esquina)
  const segments = Math.max(3, tabCount % 2 === 0 ? tabCount + 1 : tabCount);
  const segLen = len / segments;
  const halfKerf = kerf / 2;

  const pts = [];
  const depth = thickness;

  for (let i = 0; i < segments; i++) {
    const isFeature = i % 2 === 1; // segmentos impares llevan diente o calado
    const s0 = i * segLen;
    const s1 = (i + 1) * segLen;

    if (mode === 'tabs' && isFeature) {
      // Diente sobresale hacia afuera y se ensancha ligeramente +kerf/2 por lado
      const a0 = Math.max(0, s0 - halfKerf);
      const a1 = Math.min(len, s1 + halfKerf);
      pts.push([x1 + tx * a0, y1 + ty * a0]);
      pts.push([x1 + tx * a0 + nx * depth, y1 + ty * a0 + ny * depth]);
      pts.push([x1 + tx * a1 + nx * depth, y1 + ty * a1 + ny * depth]);
      pts.push([x1 + tx * a1, y1 + ty * a1]);
    } else if (mode === 'slots' && isFeature) {
      // Calado entra hacia adentro y se estrecha ligeramente -kerf/2 por lado
      const a0 = Math.min(len, s0 + halfKerf);
      const a1 = Math.max(0, s1 - halfKerf);
      if (a1 > a0) {
        pts.push([x1 + tx * a0, y1 + ty * a0]);
        pts.push([x1 + tx * a0 - nx * depth, y1 + ty * a0 - ny * depth]);
        pts.push([x1 + tx * a1 - nx * depth, y1 + ty * a1 - ny * depth]);
        pts.push([x1 + tx * a1, y1 + ty * a1]);
      }
    }
  }

  pts.push([x2, y2]);
  return pts;
}

/**
 * Construye el polígono cerrado de un panel rectangular de medidas interiores (w × h)
 * con modos independientes en cada uno de sus 4 lados: top, right, bottom, left.
 */
function buildPanelPolygon(w, h, edges, thickness, kerf, tabWidth) {
  const countH = Math.max(3, Math.round(w / Math.max(8, tabWidth)));
  const countV = Math.max(3, Math.round(h / Math.max(8, tabWidth)));

  const pts = [[0, 0]];
  pts.push(...buildEdgePoints(0, 0, w, 0, { mode: edges.top, thickness, kerf, tabCount: countH }));
  pts.push(...buildEdgePoints(w, 0, w, h, { mode: edges.right, thickness, kerf, tabCount: countV }));
  pts.push(...buildEdgePoints(w, h, 0, h, { mode: edges.bottom, thickness, kerf, tabCount: countH }));
  pts.push(...buildEdgePoints(0, h, 0, 0, { mode: edges.left, thickness, kerf, tabCount: countV }));

  // Normalizar para que minX = 0, minY = 0
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  pts.forEach(([x, y]) => {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  });

  const normalized = pts.map(([x, y]) => [fmt(x - minX), fmt(y - minY)]);
  return {
    points: normalized,
    outerW: fmt(maxX - minX),
    outerH: fmt(maxY - minY),
    offsetX: fmt(-minX),
    offsetY: fmt(-minY),
  };
}

/**
 * Genera todos los paneles de una caja paramétrica + cutouts internos (ranura urna, tirador, divisores)
 * y los acomoda automáticamente en una plancha 2D lista para cortar.
 */
export function generateBoxPanels({
  model = 'closed',
  width = 160,
  height = 100,
  depth = 120,
  thickness = 3,
  kerf = 0.15,
  tabWidth = 18,
  slotLength = 90,
  slotWidth = 10,
  dividersX = 1,
  dividersY = 1,
}) {
  const W = Math.max(30, Number(width) || 160);
  const H = Math.max(25, Number(height) || 100);
  const D = Math.max(30, Number(depth) || 120);
  const T = Math.max(1.5, Number(thickness) || 3);
  const K = Math.max(0, Math.min(1, Number(kerf) || 0));
  const TW = Math.max(8, Number(tabWidth) || 18);

  const panels = [];

  const pushPanel = (id, label, w, h, edges, cutouts = []) => {
    const poly = buildPanelPolygon(w, h, edges, T, K, TW);
    const shiftedCutouts = cutouts.map((c) => {
      if (c.type === 'rect') {
        return {
          ...c,
          x: fmt(c.x + poly.offsetX),
          y: fmt(c.y + poly.offsetY),
        };
      }
      if (c.type === 'circle') {
        return {
          ...c,
          cx: fmt(c.cx + poly.offsetX),
          cy: fmt(c.cy + poly.offsetY),
        };
      }
      return c;
    });

    panels.push({
      id,
      label,
      innerW: w,
      innerH: h,
      outerW: poly.outerW,
      outerH: poly.outerH,
      points: poly.points,
      cutouts: shiftedCutouts,
    });
  };

  if (model === 'closed' || model === 'urn') {
    // 6 caras cerradas con encastres complementarios
    pushPanel('bottom', 'Base', W, D, { top: 'tabs', right: 'tabs', bottom: 'tabs', left: 'tabs' });
    const lidCutouts =
      model === 'urn'
        ? [
            {
              type: 'rect',
              x: (W - Math.min(W - 20, Math.max(20, Number(slotLength) || 90))) / 2,
              y: (D - Math.min(D - 20, Math.max(4, Number(slotWidth) || 10))) / 2,
              w: Math.min(W - 20, Math.max(20, Number(slotLength) || 90)),
              h: Math.min(D - 20, Math.max(4, Number(slotWidth) || 10)),
            },
          ]
        : [];
    pushPanel(
      'top',
      model === 'urn' ? 'Tapa (con ranura)' : 'Tapa',
      W,
      D,
      { top: 'tabs', right: 'tabs', bottom: 'tabs', left: 'tabs' },
      lidCutouts
    );
    pushPanel('front', 'Frente', W, H, { top: 'slots', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('back', 'Trasera', W, H, { top: 'slots', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('left', 'Lateral Izq.', D, H, { top: 'slots', right: 'slots', bottom: 'slots', left: 'slots' });
    pushPanel('right', 'Lateral Der.', D, H, { top: 'slots', right: 'slots', bottom: 'slots', left: 'slots' });
  } else if (model === 'open' || model === 'organizer') {
    // 5 caras (sin tapa, borde superior plano)
    pushPanel('bottom', 'Base', W, D, { top: 'tabs', right: 'tabs', bottom: 'tabs', left: 'tabs' });
    pushPanel('front', 'Frente', W, H, { top: 'flat', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('back', 'Trasera', W, H, { top: 'flat', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('left', 'Lateral Izq.', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'slots' });
    pushPanel('right', 'Lateral Der.', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'slots' });

    if (model === 'organizer') {
      const dx = Math.max(0, Math.min(4, parseInt(dividersX, 10) || 1));
      const dy = Math.max(0, Math.min(4, parseInt(dividersY, 10) || 1));
      const divH = fmt(H - T);
      const slotW = fmt(Math.max(1, T - K));

      // Divisores paralelos al frente (ancho W, alto divH) con ranuras superiores
      for (let i = 0; i < dy; i++) {
        const cutouts = [];
        for (let j = 1; j <= dx; j++) {
          const cx = (W / (dx + 1)) * j;
          cutouts.push({ type: 'rect', x: cx - slotW / 2, y: 0, w: slotW, h: divH / 2 });
        }
        pushPanel(`div-x-${i + 1}`, `Divisor Frontal #${i + 1}`, W - T * 0.2, divH, {
          top: 'flat',
          right: 'flat',
          bottom: 'flat',
          left: 'flat',
        }, cutouts);
      }

      // Divisores paralelos a laterales (ancho D, alto divH) con ranuras inferiores
      for (let j = 0; j < dx; j++) {
        const cutouts = [];
        for (let i = 1; i <= dy; i++) {
          const cx = (D / (dy + 1)) * i;
          cutouts.push({ type: 'rect', x: cx - slotW / 2, y: divH / 2, w: slotW, h: divH / 2 });
        }
        pushPanel(`div-y-${j + 1}`, `Divisor Lateral #${j + 1}`, D - T * 0.2, divH, {
          top: 'flat',
          right: 'flat',
          bottom: 'flat',
          left: 'flat',
        }, cutouts);
      }
    }
  } else if (model === 'sliding') {
    // Caja con tapa deslizante: frente rebajado en espesor + tapa con orificio tirador
    pushPanel('bottom', 'Base', W, D, { top: 'tabs', right: 'tabs', bottom: 'tabs', left: 'tabs' });
    pushPanel('front', 'Frente (Rebajado)', W, Math.max(20, H - T * 2), {
      top: 'flat',
      right: 'tabs',
      bottom: 'slots',
      left: 'tabs',
    });
    pushPanel('back', 'Trasera', W, H, { top: 'flat', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('left', 'Lateral Izq.', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'slots' });
    pushPanel('right', 'Lateral Der.', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'slots' });
    pushPanel(
      'lid',
      'Tapa Deslizante',
      W + T * 0.4,
      D + T,
      { top: 'flat', right: 'flat', bottom: 'flat', left: 'flat' },
      [{ type: 'circle', cx: (W + T * 0.4) / 2, cy: Math.min(22, D * 0.22), r: 8 }]
    );
  } else if (model === 'fitted_lid') {
    // Caja con tapa exterior calzada (tipo caja de regalo/estuche)
    const lidH = Math.max(20, Math.round(H * 0.32));
    const clearance = 0.6;
    const LW = fmt(W + T * 2 + clearance);
    const LD = fmt(D + T * 2 + clearance);
    // Cuerpo inferior (5 caras abiertas)
    pushPanel('bottom', 'Base Cuerpo', W, D, { top: 'tabs', right: 'tabs', bottom: 'tabs', left: 'tabs' });
    pushPanel('front', 'Frente Cuerpo', W, H, { top: 'flat', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('back', 'Trasera Cuerpo', W, H, { top: 'flat', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('left', 'Lat. Izq. Cuerpo', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'slots' });
    pushPanel('right', 'Lat. Der. Cuerpo', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'slots' });
    // Tapa exterior (5 caras invertidas que calzan por fuera)
    pushPanel('lid_top', 'Tapa Superior', LW, LD, { top: 'tabs', right: 'tabs', bottom: 'tabs', left: 'tabs' });
    pushPanel('lid_front', 'Frente Tapa', LW, lidH, { top: 'slots', right: 'tabs', bottom: 'flat', left: 'tabs' });
    pushPanel('lid_back', 'Trasera Tapa', LW, lidH, { top: 'slots', right: 'tabs', bottom: 'flat', left: 'tabs' });
    pushPanel('lid_left', 'Lat. Izq. Tapa', LD, lidH, { top: 'slots', right: 'slots', bottom: 'flat', left: 'slots' });
    pushPanel('lid_right', 'Lat. Der. Tapa', LD, lidH, { top: 'slots', right: 'slots', bottom: 'flat', left: 'slots' });
  } else if (model === 'crate') {
    // Caja / Cajón con asas laterales caladas (ideal madera/MDF/CNC)
    const handleW = Math.max(36, Math.min(D * 0.55, 90));
    const handleH = Math.max(14, Math.min(H * 0.22, 24));
    const handleCutout = [
      {
        type: 'rect',
        x: (D - handleW) / 2,
        y: Math.max(12, H * 0.16),
        w: handleW,
        h: handleH,
      },
    ];
    pushPanel('bottom', 'Base', W, D, { top: 'tabs', right: 'tabs', bottom: 'tabs', left: 'tabs' });
    pushPanel('front', 'Frente', W, H, { top: 'flat', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('back', 'Trasera', W, H, { top: 'flat', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('left', 'Lat. Izq. (c/ Asa)', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'slots' }, handleCutout);
    pushPanel('right', 'Lat. Der. (c/ Asa)', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'slots' }, handleCutout);
  } else if (model === 'hopper') {
    // Exhibidor de mostrador con frente rebajado (para tarjetas, folletos, sobres)
    const frontH = Math.max(22, Math.round(H * 0.45));
    pushPanel('bottom', 'Base', W, D, { top: 'tabs', right: 'tabs', bottom: 'tabs', left: 'tabs' });
    pushPanel('front', 'Frente Bajo', W, frontH, { top: 'flat', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('back', 'Respaldo Alto', W, H, { top: 'flat', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('left', 'Lateral Izq.', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'slots' });
    pushPanel('right', 'Lateral Der.', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'slots' });
  } else if (model === 'display_stand') {
    // Porta-Menú / Porta-QR / Exhibidor de Escritorio con base encastrada
    const slotW = fmt(Math.max(1, T - K));
    const tabLen = Math.max(20, Math.round(W * 0.35));
    const baseCutouts = [
      {
        type: 'rect',
        x: (W - tabLen) / 2,
        y: (D - slotW) / 2,
        w: tabLen,
        h: slotW,
      },
    ];
    pushPanel('base', 'Base con Ranura', W, D, { top: 'flat', right: 'flat', bottom: 'flat', left: 'flat' }, baseCutouts);
    pushPanel('panel', 'Panel Exhibidor', W, H, { top: 'flat', right: 'flat', bottom: 'tabs', left: 'flat' });
  } else if (model === 'easel') {
    // Atril / Soporte de 2 piezas encastrables para placas, trofeos o celulares
    const legW = Math.max(24, Math.round(D * 0.65));
    const slotW = fmt(Math.max(1, T - K));
    const legCutout = [{ type: 'rect', x: legW * 0.45, y: H * 0.55, w: slotW, h: H * 0.45 }];
    const crossCutouts = [
      { type: 'rect', x: W * 0.22 - slotW / 2, y: 0, w: slotW, h: Math.max(16, H * 0.22) },
      { type: 'rect', x: W * 0.78 - slotW / 2, y: 0, w: slotW, h: Math.max(16, H * 0.22) },
    ];
    pushPanel('leg_left', 'Pata Izquierda', legW, H, { top: 'flat', right: 'flat', bottom: 'flat', left: 'flat' }, legCutout);
    pushPanel('leg_right', 'Pata Derecha', legW, H, { top: 'flat', right: 'flat', bottom: 'flat', left: 'flat' }, legCutout);
    pushPanel('crossbar', 'Travesaño Soporte', W, Math.max(30, Math.round(H * 0.42)), { top: 'flat', right: 'flat', bottom: 'flat', left: 'flat' }, crossCutouts);
  } else if (model === 'hinged_box') {
    // Caja con tapa abatible (bisagra con pasador en laterales traseros)
    const pinR = Math.max(1.8, Math.min(3.5, T * 0.6));
    const sideHoles = [{ type: 'circle', cx: D - Math.max(10, T * 3), cy: Math.max(10, T * 3), r: pinR }];
    pushPanel('bottom', 'Base', W, D, { top: 'tabs', right: 'tabs', bottom: 'tabs', left: 'tabs' });
    pushPanel('front', 'Frente', W, H, { top: 'flat', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('back', 'Trasera', W, Math.max(20, H - T), { top: 'flat', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('left', 'Lat. Izq. (Bisagra)', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'slots' }, sideHoles);
    pushPanel('right', 'Lat. Der. (Bisagra)', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'slots' }, sideHoles);
    pushPanel('lid', 'Tapa Abatible', W + T * 2, D + T * 2, { top: 'flat', right: 'flat', bottom: 'flat', left: 'flat' }, [
      { type: 'circle', cx: (W + T * 2) / 2, cy: Math.min(18, D * 0.2), r: 5 },
    ]);
  } else if (model === 'shelf') {
    // Exhibidor / Repisa vertical multinivel (3 repisas encastrables)
    const levels = Math.max(2, Math.min(4, (parseInt(dividersY, 10) || 2) + 1));
    const slotW = fmt(Math.max(1, T - K));
    const tabLen = Math.max(20, Math.round(D * 0.45));
    const sideCutouts = [];
    for (let i = 1; i < levels; i++) {
      const sy = (H / levels) * i;
      sideCutouts.push({ type: 'rect', x: (D - tabLen) / 2, y: sy - slotW / 2, w: tabLen, h: slotW });
    }
    pushPanel('back', 'Respaldo', W, H, { top: 'flat', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('left', 'Lateral Izq.', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'flat' }, sideCutouts);
    pushPanel('right', 'Lateral Der.', D, H, { top: 'flat', right: 'slots', bottom: 'slots', left: 'flat' }, sideCutouts);
    pushPanel('bottom', 'Base Inferior', W, D, { top: 'tabs', right: 'tabs', bottom: 'flat', left: 'tabs' });
    for (let i = 1; i < levels; i++) {
      pushPanel(`shelf-${i}`, `Repisa #${i}`, W, D, { top: 'flat', right: 'tabs', bottom: 'flat', left: 'tabs' });
    }
  } else if (model === 'napkin_holder') {
    // Porta-Servilletas / Porta-Folletos vertical (base con 2 ranuras + 2 paredes)
    const slotW = fmt(Math.max(1, T - K));
    const gap = Math.max(18, Math.min(D * 0.45, D - T * 4));
    const y1 = (D - gap) / 2 - slotW / 2;
    const y2 = (D + gap) / 2 - slotW / 2;
    const baseCutouts = [
      { type: 'rect', x: W * 0.15, y: y1, w: W * 0.7, h: slotW },
      { type: 'rect', x: W * 0.15, y: y2, w: W * 0.7, h: slotW },
    ];
    pushPanel('base', 'Base con 2 Ranuras', W, D, { top: 'flat', right: 'flat', bottom: 'flat', left: 'flat' }, baseCutouts);
    pushPanel('wall_front', 'Pared Frontal', W, H, { top: 'flat', right: 'flat', bottom: 'tabs', left: 'flat' });
    pushPanel('wall_back', 'Pared Trasera', W, H, { top: 'flat', right: 'flat', bottom: 'tabs', left: 'flat' });
  } else if (model === 'wine_box') {
    // Caja para Botella de Vino / Regalo con ventana frontal calada
    const winW = Math.max(30, Math.round(W * 0.55));
    const winH = Math.max(50, Math.round(H * 0.52));
    const frontCutout = [{ type: 'rect', x: (W - winW) / 2, y: (H - winH) / 2, w: winW, h: winH }];
    pushPanel('bottom', 'Base', W, D, { top: 'tabs', right: 'tabs', bottom: 'tabs', left: 'tabs' });
    pushPanel('top', 'Tapa', W, D, { top: 'tabs', right: 'tabs', bottom: 'tabs', left: 'tabs' });
    pushPanel('front', 'Frente (Ventana)', W, H, { top: 'slots', right: 'tabs', bottom: 'slots', left: 'tabs' }, frontCutout);
    pushPanel('back', 'Trasera', W, H, { top: 'slots', right: 'tabs', bottom: 'slots', left: 'tabs' });
    pushPanel('left', 'Lateral Izq.', D, H, { top: 'slots', right: 'slots', bottom: 'slots', left: 'slots' });
    pushPanel('right', 'Lateral Der.', D, H, { top: 'slots', right: 'slots', bottom: 'slots', left: 'slots' });
  } else if (model === 'wall_rack') {
    // Repisa / Organizador de Muro (respaldo con 2 hoyos + repisa + 2 escuadras)
    const slotW = fmt(Math.max(1, T - K));
    const backCutouts = [
      { type: 'circle', cx: Math.max(14, W * 0.12), cy: Math.max(14, H * 0.18), r: 3.5 },
      { type: 'circle', cx: W - Math.max(14, W * 0.12), cy: Math.max(14, H * 0.18), r: 3.5 },
      { type: 'rect', x: W * 0.12, y: H * 0.52 - slotW / 2, w: W * 0.76, h: slotW },
    ];
    pushPanel('backplate', 'Placa Muro (2 Hoyos)', W, H, { top: 'flat', right: 'flat', bottom: 'flat', left: 'flat' }, backCutouts);
    pushPanel('shelf', 'Repisa Encastrada', W, D, { top: 'tabs', right: 'flat', bottom: 'flat', left: 'flat' });
    pushPanel('bracket_l', 'Escuadra Izq.', D, Math.max(25, Math.round(H * 0.42)), { top: 'flat', right: 'flat', bottom: 'flat', left: 'flat' });
    pushPanel('bracket_r', 'Escuadra Der.', D, Math.max(25, Math.round(H * 0.42)), { top: 'flat', right: 'flat', bottom: 'flat', left: 'flat' });
  } else if (model === 'hex_box') {
    // Caja Hexagonal (6 paredes iguales + base y tapa hexagonales)
    const side = fmt(Math.max(25, W / 2));
    const hexPts = Array.from({ length: 6 }, (_, i) => {
      const a = (Math.PI / 3) * i;
      return [fmt(side + side * Math.cos(a)), fmt(side * Math.sqrt(3) / 2 + side * Math.sin(a))];
    });
    hexPts.push(hexPts[0]);
    const hexW = fmt(side * 2);
    const hexH = fmt(side * Math.sqrt(3));
    panels.push({ id: 'hex_bottom', label: 'Base Hexagonal', innerW: hexW, innerH: hexH, outerW: hexW, outerH: hexH, points: hexPts, cutouts: [] });
    panels.push({ id: 'hex_top', label: 'Tapa Hexagonal', innerW: hexW, innerH: hexH, outerW: hexW, outerH: hexH, points: hexPts, cutouts: [] });
    for (let i = 1; i <= 6; i++) {
      pushPanel(`hex_wall_${i}`, `Cara #${i}`, side, H, { top: 'flat', right: 'tabs', bottom: 'flat', left: 'slots' });
    }
  }

  // Empaquetado 2D en filas con separación de 5 mm
  const GAP = 5;
  const maxRowWidth = Math.max(W * 2.4, D * 2.4, 320);
  let cursorX = GAP;
  let cursorY = GAP;
  let rowHeight = 0;
  let sheetW = 0;

  const placed = panels.map((p) => {
    if (cursorX > GAP && cursorX + p.outerW + GAP > maxRowWidth) {
      cursorX = GAP;
      cursorY += rowHeight + GAP;
      rowHeight = 0;
    }
    const item = {
      ...p,
      x: fmt(cursorX),
      y: fmt(cursorY),
    };
    cursorX += p.outerW + GAP;
    if (p.outerH > rowHeight) rowHeight = p.outerH;
    if (cursorX > sheetW) sheetW = cursorX;
    return item;
  });

  const sheetH = fmt(cursorY + rowHeight + GAP);
  sheetW = fmt(sheetW);
  const totalAreaSqm = Number(((sheetW * sheetH) / 1_000_000).toFixed(4));

  return {
    panels: placed,
    sheetW,
    sheetH,
    totalAreaSqm,
  };
}

/**
 * Exporta los paneles generados a SVG 1:1 en milímetros (Rojo #FF0000 = Corte, Azul #0000FF = Etiqueta opcional)
 */
export function exportPanelsToSvg(layout, { includeLabels = true, title = 'Caja Láser Letreros Olivar' } = {}) {
  const { panels, sheetW, sheetH } = layout;
  const parts = [];

  parts.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${sheetW}mm" height="${sheetH}mm" viewBox="0 0 ${sheetW} ${sheetH}">`
  );
  parts.push(`  <title>${title}</title>`);
  parts.push(`  <!-- Rojo (#FF0000) = Corte Láser/CNC | Azul (#0000FF) = Etiquetas de referencia -->`);

  panels.forEach((p) => {
    const d =
      p.points
        .map(([px, py], idx) => `${idx === 0 ? 'M' : 'L'}${fmt(p.x + px)} ${fmt(p.y + py)}`)
        .join(' ') + ' Z';
    parts.push(`  <g id="${p.id}">`);
    parts.push(`    <path d="${d}" fill="none" stroke="#FF0000" stroke-width="0.2" />`);
    (p.cutouts || []).forEach((c) => {
      if (c.type === 'rect') {
        parts.push(
          `    <rect x="${fmt(p.x + c.x)}" y="${fmt(p.y + c.y)}" width="${fmt(c.w)}" height="${fmt(c.h)}" fill="none" stroke="#FF0000" stroke-width="0.2" />`
        );
      } else if (c.type === 'circle') {
        parts.push(
          `    <circle cx="${fmt(p.x + c.cx)}" cy="${fmt(p.y + c.cy)}" r="${fmt(c.r)}" fill="none" stroke="#FF0000" stroke-width="0.2" />`
        );
      }
    });
    if (includeLabels) {
      parts.push(
        `    <text x="${fmt(p.x + p.outerW / 2)}" y="${fmt(p.y + p.outerH / 2)}" fill="#0000FF" font-family="sans-serif" font-size="6" text-anchor="middle" dominant-baseline="middle">${p.label}</text>`
      );
    }
    parts.push(`  </g>`);
  });

  parts.push(`</svg>`);
  return parts.join('\n');
}

/**
 * Exporta los paneles generados a DXF R12 válido en milímetros (LightBurn, RDWorks, Aspire, AutoCAD, CorelDRAW)
 * Nota: DXF usa eje Y hacia arriba, por lo que invertimos Y con (sheetH - y).
 */
export function exportPanelsToDxf(layout) {
  const { panels, sheetH } = layout;
  const lines = [
    '0', 'SECTION',
    '2', 'HEADER',
    '9', '$INSUNITS',
    '70', '4', // 4 = Milímetros
    '0', 'ENDSEC',
    '0', 'SECTION',
    '2', 'ENTITIES',
  ];

  const addLine = (x1, y1, x2, y2, layer = 'CORTE', color = 1) => {
    lines.push(
      '0', 'LINE',
      '8', layer,
      '62', String(color),
      '10', String(fmt(x1)),
      '20', String(fmt(sheetH - y1)),
      '11', String(fmt(x2)),
      '21', String(fmt(sheetH - y2))
    );
  };

  const addCircle = (cx, cy, r, layer = 'CORTE', color = 1) => {
    lines.push(
      '0', 'CIRCLE',
      '8', layer,
      '62', String(color),
      '10', String(fmt(cx)),
      '20', String(fmt(sheetH - cy)),
      '40', String(fmt(r))
    );
  };

  panels.forEach((p) => {
    for (let i = 0; i < p.points.length - 1; i++) {
      const [x1, y1] = p.points[i];
      const [x2, y2] = p.points[i + 1];
      if (x1 !== x2 || y1 !== y2) {
        addLine(p.x + x1, p.y + y1, p.x + x2, p.y + y2);
      }
    }
    (p.cutouts || []).forEach((c) => {
      if (c.type === 'rect') {
        const rx = p.x + c.x;
        const ry = p.y + c.y;
        addLine(rx, ry, rx + c.w, ry);
        addLine(rx + c.w, ry, rx + c.w, ry + c.h);
        addLine(rx + c.w, ry + c.h, rx, ry + c.h);
        addLine(rx, ry + c.h, rx, ry);
      } else if (c.type === 'circle') {
        addCircle(p.x + c.cx, p.y + c.cy, c.r);
      }
    });
  });

  lines.push('0', 'ENDSEC', '0', 'EOF');
  return lines.join('\n');
}

/**
 * Utilidad para descargar texto como archivo en el navegador
 */
export function downloadTextFile(content, filename, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Analiza dimensiones en mm de un SVG subido por el usuario
 */
export function parseSvgDimensions(svgText) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, 'image/svg+xml');
    const svg = doc.querySelector('svg');
    if (!svg) return { widthMm: 100, heightMm: 100, hasViewBox: false };

    const toMm = (raw) => {
      if (!raw) return null;
      const s = String(raw).trim().toLowerCase();
      const num = parseFloat(s);
      if (!Number.isFinite(num) || num <= 0) return null;
      if (s.endsWith('mm')) return num;
      if (s.endsWith('cm')) return num * 10;
      if (s.endsWith('in')) return num * 25.4;
      if (s.endsWith('pt')) return (num * 25.4) / 72;
      // px por defecto (96 DPI)
      return (num * 25.4) / 96;
    };

    let w = toMm(svg.getAttribute('width'));
    let h = toMm(svg.getAttribute('height'));
    const vb = svg.getAttribute('viewBox');
    let hasViewBox = false;
    if (vb) {
      const parts = vb.trim().split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        hasViewBox = true;
        if (!w) w = parts[2];
        if (!h) h = parts[3];
      }
    }
    return {
      widthMm: fmt(w || 100),
      heightMm: fmt(h || 100),
      hasViewBox,
    };
  } catch {
    return { widthMm: 100, heightMm: 100, hasViewBox: false };
  }
}

/**
 * Sanitiza un árbol DOM SVG eliminando etiquetas y atributos peligrosos (prevención XSS).
 */
export function sanitizeSvgTree(svgEl) {
  if (!svgEl || typeof svgEl.querySelectorAll !== 'function') return;
  const blockedTags = 'script, foreignObject, iframe, object, embed, link, meta, base';
  svgEl.querySelectorAll(blockedTags).forEach((node) => {
    node.remove();
  });

  const allNodes = [svgEl, ...Array.from(svgEl.querySelectorAll('*'))];
  allNodes.forEach((node) => {
    if (!node.attributes) return;
    for (const attr of Array.from(node.attributes)) {
      const name = attr.name.toLowerCase();
      const val = String(attr.value || '').trim().toLowerCase();
      if (name.startsWith('on')) {
        node.removeAttribute(attr.name);
      } else if (
        (name === 'href' || name === 'xlink:href' || name === 'src') &&
        (val.startsWith('javascript:') || val.startsWith('data:text/html'))
      ) {
        node.removeAttribute(attr.name);
      }
    }
  });
}

/**
 * Convierte el contenido interno de un SVG a un modo de trazado láser/CNC:
 * - 'original': mantiene colores originales
 * - 'fill_black': grabado relleno negro (#000000)
 * - 'trace_blue': solo contorno/trazado azul (#0000FF), sin relleno
 * - 'cut_red': solo contorno/corte rojo (#FF0000), sin relleno
 * Además sanitiza nodos peligrosos y puede eliminar rectángulos de fondo.
 */
export function processSvgForLaser(
  svgText,
  { traceMode = 'original', stripBgRect = true, strokeWidth = 0.6 } = {}
) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(svgText, 'image/svg+xml');
    const svg = doc.querySelector('svg');
    if (!svg) return { svg: '', inner: '', safeDataUrl: '', vbW: 100, vbH: 100 };

    sanitizeSvgTree(svg);

    const dims = parseSvgDimensions(svgText);
    const vbAttr = svg.getAttribute('viewBox');
    let vbW = dims.widthMm;
    let vbH = dims.heightMm;
    if (vbAttr) {
      const parts = vbAttr.trim().split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[2] > 0 && parts[3] > 0) {
        vbW = parts[2];
        vbH = parts[3];
      }
    }

    // Quitar recuadros de fondo (ya sean <rect>, <path> o <polygon>) que cubran >= 85% del lienzo o sean fondo blanco/gris claro
    if (stripBgRect) {
      const isLightBgFill = (el) => {
        const raw = (el.getAttribute('fill') || el.style?.fill || '').trim().toLowerCase();
        if (!raw || raw === 'none') return false;
        if (raw === 'white' || raw === '#fff' || raw === '#ffffff') return true;
        const hex6 = raw.match(/^#([0-9a-f]{6})$/);
        if (hex6) {
          const r = parseInt(hex6[1].slice(0, 2), 16);
          const g = parseInt(hex6[1].slice(2, 4), 16);
          const b = parseInt(hex6[1].slice(4, 6), 16);
          return r >= 230 && g >= 230 && b >= 230;
        }
        const rgb = raw.match(/^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/);
        if (rgb) {
          return Number(rgb[1]) >= 230 && Number(rgb[2]) >= 230 && Number(rgb[3]) >= 230;
        }
        return false;
      };

      const rects = Array.from(svg.querySelectorAll('rect'));
      rects.forEach((r) => {
        const wAttr = String(r.getAttribute('width') || '');
        const hAttr = String(r.getAttribute('height') || '');
        const rw = wAttr.endsWith('%') ? (parseFloat(wAttr) / 100) * vbW : parseFloat(wAttr) || 0;
        const rh = hAttr.endsWith('%') ? (parseFloat(hAttr) / 100) * vbH : parseFloat(hAttr) || 0;
        if ((rw >= vbW * 0.8 && rh >= vbH * 0.8) || isLightBgFill(r)) {
          r.remove();
        }
      });

      const pathsAndPolys = Array.from(svg.querySelectorAll('path, polygon'));
      pathsAndPolys.forEach((el) => {
        const rawStr = el.getAttribute('d') || el.getAttribute('points') || '';
        const nums = (rawStr.match(/-?\d*\.?\d+/g) || []).map(Number).filter(Number.isFinite);
        let spansCanvas = false;
        if (nums.length >= 4 && nums.length <= 14) {
          let minX = Infinity;
          let maxX = -Infinity;
          let minY = Infinity;
          let maxY = -Infinity;
          for (let i = 0; i + 1 < nums.length; i += 2) {
            if (nums[i] < minX) minX = nums[i];
            if (nums[i] > maxX) maxX = nums[i];
            if (nums[i + 1] < minY) minY = nums[i + 1];
            if (nums[i + 1] > maxY) maxY = nums[i + 1];
          }
          const spanW = maxX - minX;
          const spanH = maxY - minY;
          if (spanW >= vbW * 0.85 && spanH >= vbH * 0.85) {
            spansCanvas = true;
          }
        }
        // También detectar paths tipo "M0 0 H100 V100 H0 Z" (comandos H/V)
        const isSimpleHvBox =
          el.tagName.toLowerCase() === 'path' &&
          /^\s*m[\d.\s,-]+[hv][\d.\s,-]+[hv][\d.\s,-]+/i.test(rawStr) &&
          rawStr.length < 70;

        if (spansCanvas || isSimpleHvBox || isLightBgFill(el)) {
          el.remove();
        }
      });
    }

    if (traceMode !== 'original') {
      const shapes = svg.querySelectorAll('path, circle, rect, ellipse, polygon, polyline, line, text');
      const adaptiveStroke = Number(Math.max(strokeWidth, Math.max(vbW, vbH) * 0.004).toFixed(3));
      shapes.forEach((el) => {
        el.removeAttribute('style');
        if (traceMode === 'fill_black') {
          const tag = el.tagName.toLowerCase();
          if (tag === 'line' || tag === 'polyline') {
            el.setAttribute('fill', 'none');
            el.setAttribute('stroke', '#000000');
            el.setAttribute('stroke-width', String(adaptiveStroke));
          } else {
            el.setAttribute('fill', '#000000');
            el.setAttribute('stroke', 'none');
          }
        } else if (traceMode === 'trace_blue') {
          el.setAttribute('fill', 'none');
          el.setAttribute('stroke', '#0000FF');
          el.setAttribute('stroke-width', String(adaptiveStroke));
        } else if (traceMode === 'cut_red') {
          el.setAttribute('fill', 'none');
          el.setAttribute('stroke', '#FF0000');
          el.setAttribute('stroke-width', String(adaptiveStroke));
        }
      });
    }

    const serializer = new XMLSerializer();
    if (!svg.getAttribute('xmlns')) {
      svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    }
    if (!svg.getAttribute('viewBox')) {
      svg.setAttribute('viewBox', `0 0 ${vbW} ${vbH}`);
    }
    const serialized = serializer.serializeToString(svg);
    return {
      svg: serialized,
      inner: svg.innerHTML,
      safeDataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(serialized)}`,
      vbW,
      vbH,
    };
  } catch {
    return { svg: '', inner: '', safeDataUrl: '', vbW: 100, vbH: 100 };
  }
}

/**
 * Escala un SVG a un ancho/alto objetivo en mm y opcionalmente ajusta ranuras <rect> de un espesor origen a uno nuevo.
 */
export function transformUploadedSvg(
  svgText,
  {
    targetWidthMm,
    targetHeightMm,
    adjustSlots = false,
    fromThicknessMm = 3,
    toThicknessMm = 5,
    traceMode = 'original',
    stripBgRect = false,
  } = {}
) {
  const pre =
    traceMode !== 'original' || stripBgRect
      ? processSvgForLaser(svgText, { traceMode, stripBgRect }).svg
      : svgText;

  const parser = new DOMParser();
  const doc = parser.parseFromString(pre, 'image/svg+xml');
  const svg = doc.querySelector('svg');
  if (!svg) return { svg: pre, slotsAdjusted: 0 };

  sanitizeSvgTree(svg);

  const orig = parseSvgDimensions(svgText);
  if (!svg.getAttribute('viewBox')) {
    svg.setAttribute('viewBox', `0 0 ${orig.widthMm} ${orig.heightMm}`);
  }

  const finalW = Math.max(5, Number(targetWidthMm) || orig.widthMm);
  const finalH = Math.max(5, Number(targetHeightMm) || orig.heightMm);
  svg.setAttribute('width', `${fmt(finalW)}mm`);
  svg.setAttribute('height', `${fmt(finalH)}mm`);

  let slotsAdjusted = 0;
  if (adjustSlots && fromThicknessMm > 0 && toThicknessMm > 0 && fromThicknessMm !== toThicknessMm) {
    const vbParts = (svg.getAttribute('viewBox') || `0 0 ${orig.widthMm} ${orig.heightMm}`)
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const vbW = vbParts[2] || orig.widthMm;
    const vbH = vbParts[3] || orig.heightMm;
    const unitsPerMmX = vbW / finalW;
    const unitsPerMmY = vbH / finalH;
    const tol = 0.25; // ±0.25mm tolerancia

    const rects = svg.querySelectorAll('rect');
    rects.forEach((rect) => {
      const rw = parseFloat(rect.getAttribute('width') || '0');
      const rh = parseFloat(rect.getAttribute('height') || '0');
      const rx = parseFloat(rect.getAttribute('x') || '0');
      const ry = parseFloat(rect.getAttribute('y') || '0');
      const rwMm = rw / unitsPerMmX;
      const rhMm = rh / unitsPerMmY;

      if (Math.abs(rwMm - fromThicknessMm) <= tol && rhMm > fromThicknessMm * 1.3) {
        const newRw = toThicknessMm * unitsPerMmX;
        const delta = (newRw - rw) / 2;
        rect.setAttribute('width', String(fmt(newRw)));
        rect.setAttribute('x', String(fmt(rx - delta)));
        slotsAdjusted++;
      } else if (Math.abs(rhMm - fromThicknessMm) <= tol && rwMm > fromThicknessMm * 1.3) {
        const newRh = toThicknessMm * unitsPerMmY;
        const delta = (newRh - rh) / 2;
        rect.setAttribute('height', String(fmt(newRh)));
        rect.setAttribute('y', String(fmt(ry - delta)));
        slotsAdjusted++;
      }
    });
  }

  const serializer = new XMLSerializer();
  return { svg: serializer.serializeToString(svg), slotsAdjusted };
}
