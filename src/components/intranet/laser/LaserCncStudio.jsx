import React, { useState } from 'react';
import { Box, Type, Image as ImageIcon, FolderOpen, Sparkles } from 'lucide-react';
import LaserBoxDesigner from './LaserBoxDesigner';
import LaserEngraveEditor from './LaserEngraveEditor';
import LaserPhotoPrep from './LaserPhotoPrep';
import LaserTemplatesLibrary from './LaserTemplatesLibrary';

const SUB_TABS = [
  {
    id: 'cajas',
    label: 'Cajas & Encastres (2D + 3D)',
    desc: '16 modelos + Boxes.py en SVG/DXF',
    icon: Box,
  },
  {
    id: 'grabados',
    label: 'Editor de Grabados & Placas',
    desc: '32 fuentes + .TTF, formas y trazado SVG',
    icon: Type,
  },
  {
    id: 'fotos',
    label: 'Fotos a Láser (Dithering)',
    desc: 'JPG/PNG a 1-bit Floyd-Steinberg / Atkinson',
    icon: ImageIcon,
  },
  {
    id: 'plantillas',
    label: 'Biblioteca de Plantillas SVG',
    desc: 'Escala en mm, trazado y ajuste de ranuras',
    icon: FolderOpen,
  },
];

export default function LaserCncStudio() {
  const [subTab, setSubTab] = useState('cajas');

  return (
    <div className="space-y-5">
      {/* CABECERA DEL ESTUDIO LÁSER & CNC */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-red-600" />
              <span>Estudio Láser &amp; Router CNC</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Módulo autocontenido 100% local (0 consumo de Supabase) para encastres, placas grabadas, fotos dithering y plantillas en milímetros reales.
            </p>
          </div>
          <span className="text-[11px] font-mono font-semibold px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-slate-600">
            LightBurn · RDWorks · Aspire · Corel
          </span>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {SUB_TABS.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`text-left p-3 rounded-xl border transition flex items-start gap-2.5 ${
                  active
                    ? 'bg-red-50 border-red-300 text-red-900 shadow-2xs'
                    : 'bg-slate-50/70 border-slate-200 text-slate-700 hover:bg-slate-100'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 mt-0.5 ${active ? 'text-red-600' : 'text-slate-400'}`} />
                <div className="min-w-0">
                  <div className="font-bold text-xs">{t.label}</div>
                  <div className="text-[11px] text-slate-500 mt-0.5">{t.desc}</div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* CONTENIDO DE LA SUB-PESTAÑA */}
      {subTab === 'cajas' && <LaserBoxDesigner />}
      {subTab === 'grabados' && <LaserEngraveEditor />}
      {subTab === 'fotos' && <LaserPhotoPrep />}
      {subTab === 'plantillas' && <LaserTemplatesLibrary />}
    </div>
  );
}
