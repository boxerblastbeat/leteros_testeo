import React, { useState, useEffect, useCallback } from 'react';
import {
  Image as ImageIcon,
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Upload,
  X,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Instagram,
  ExternalLink,
} from 'lucide-react';
import { erpService } from '../../lib/erpService';
import { useErp } from '../../context/ErpContext';

const PORTFOLIO_CATEGORIES = [
  'Corpóreos 3D',
  'Cajones Luminosos',
  'Señaléticas Viales',
  'Gran Formato',
  'Corte Láser',
  'Rotulación y Vinilos',
  'Gráfica Corporativa',
];

const EMPTY_FORM = {
  id: null,
  title: '',
  client: '',
  category: 'Cajones Luminosos',
  image_url: '',
  storage_path: '',
  tagsText: '',
  description: '',
  material: '',
  dimensiones: '',
  tiempoProduccion: '',
  garantia: '',
  instagramUrl: '',
  sort_order: 0,
  active: true,
};

export default function PortfolioManagerPanel() {
  const { showToast, recordAudit } = useErp();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [setupMissing, setSetupMissing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [uploading, setUploading] = useState(false);
  const [lastSizeKb, setLastSizeKb] = useState(null);
  const [saving, setSaving] = useState(false);

  const fetchItems = useCallback(async () => {
    setLoading(true);
    setSetupMissing(false);
    try {
      const rows = await erpService.loadAllPortfolioItems();
      setItems(rows);
    } catch (err) {
      const msg = String(err?.message || '').toLowerCase();
      if (msg.includes('portfolio_items') || msg.includes('does not exist') || msg.includes('relation')) {
        setSetupMissing(true);
      } else {
        showToast(err?.message || 'No se pudo cargar el portafolio', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  const openNew = () => {
    setForm({ ...EMPTY_FORM, sort_order: items.length + 1 });
    setLastSizeKb(null);
    setModalOpen(true);
  };

  const openEdit = (item) => {
    const specs = item.specs || {};
    setForm({
      id: item.id,
      title: item.title || '',
      client: item.client || '',
      category: item.category || PORTFOLIO_CATEGORIES[0],
      image_url: item.image_url || item.image || '',
      storage_path: item.storage_path || '',
      tagsText: Array.isArray(item.tags) ? item.tags.join(', ') : '',
      description: item.description || '',
      material: specs.material || '',
      dimensiones: specs.dimensiones || '',
      tiempoProduccion: specs.tiempoProduccion || '',
      garantia: specs.garantia || '',
      instagramUrl: specs.instagram_url || '',
      sort_order: item.sort_order ?? 0,
      active: item.active !== false,
    });
    setLastSizeKb(null);
    setModalOpen(true);
  };

  const handleImageSelect = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading(true);
    try {
      const { url, storagePath, sizeKb } = await erpService.uploadPortfolioImage(file);
      setForm((prev) => ({
        ...prev,
        image_url: url,
        storage_path: storagePath,
      }));
      setLastSizeKb(sizeKb);
      showToast(`Imagen optimizada a WebP (${sizeKb} KB) y lista para publicar`);
    } catch (err) {
      showToast(err?.message || 'Error al subir la imagen', 'error');
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) {
      showToast('Ingresa un título para el trabajo', 'error');
      return;
    }
    if (!form.image_url.trim()) {
      showToast('Sube una foto del trabajo antes de guardar', 'error');
      return;
    }

    setSaving(true);
    try {
      const specs = {};
      if (form.material.trim()) specs.material = form.material.trim();
      if (form.dimensiones.trim()) specs.dimensiones = form.dimensiones.trim();
      if (form.tiempoProduccion.trim()) specs.tiempoProduccion = form.tiempoProduccion.trim();
      if (form.garantia.trim()) specs.garantia = form.garantia.trim();
      if (form.instagramUrl.trim()) specs.instagram_url = form.instagramUrl.trim();

      const tags = form.tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 5);

      const saved = await erpService.savePortfolioItem({
        id: form.id,
        title: form.title,
        client: form.client,
        category: form.category,
        image_url: form.image_url,
        storage_path: form.storage_path,
        tags,
        description: form.description,
        specs,
        sort_order: form.sort_order,
        active: form.active,
      });

      setItems((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        return exists ? prev.map((p) => (p.id === saved.id ? saved : p)) : [saved, ...prev];
      });

      await recordAudit?.({
        action: form.id ? 'editar' : 'crear',
        entity_type: 'portafolio',
        entity_id: saved.id,
        entity_ref: saved.title,
        summary: `${form.id ? 'Actualizó' : 'Publicó'} trabajo en Portafolio Web: ${saved.title}`,
      });

      showToast(form.id ? 'Trabajo actualizado en Portafolio Web' : 'Trabajo publicado en Portafolio Web');
      setModalOpen(false);
    } catch (err) {
      showToast(err?.message || 'No se pudo guardar el trabajo', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item) => {
    try {
      const nextActive = !item.active;
      const saved = await erpService.savePortfolioItem({ ...item, active: nextActive });
      setItems((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      showToast(nextActive ? 'Visible en la Web Pública' : 'Oculto de la Web Pública');
    } catch (err) {
      showToast(err?.message || 'Error al cambiar visibilidad', 'error');
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`¿Eliminar "${item.title}" del Portafolio Web?`)) return;
    try {
      await erpService.deletePortfolioItem(item.id, item.storage_path);
      setItems((prev) => prev.filter((p) => p.id !== item.id));
      await recordAudit?.({
        action: 'eliminar',
        entity_type: 'portafolio',
        entity_id: item.id,
        entity_ref: item.title,
        summary: `Eliminó trabajo del Portafolio Web: ${item.title}`,
      });
      showToast('Trabajo eliminado del portafolio y Storage');
    } catch (err) {
      showToast(err?.message || 'No se pudo eliminar', 'error');
    }
  };

  const visibleCount = items.filter((i) => i.active).length;

  return (
    <div className="space-y-5">
      {/* HEADER */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-lg font-bold text-slate-900 flex items-center gap-2">
            <ImageIcon className="w-5 h-5 text-red-600" />
            <span>Portafolio Web Público</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Sube trabajos reales del taller. Las fotos se comprimen automáticamente a <strong>WebP (~70 KB)</strong> para que la web cargue instantáneo en móviles.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <span className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-slate-700">
            Publicados: <strong className="text-slate-900">{visibleCount}</strong> / {items.length}
          </span>
          <button
            type="button"
            onClick={openNew}
            disabled={setupMissing}
            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition"
          >
            <Plus className="w-4 h-4" />
            <span>Subir Trabajo</span>
          </button>
        </div>
      </div>

      {/* AVISO SI AÚN NO SE EJECUTA EL SQL EN SUPABASE */}
      {setupMissing && (
        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold">Falta activar la tabla y el bucket &quot;portfolio&quot; en Supabase</div>
            <p className="text-amber-800">
              Ejecuta el <strong>Bloque 11</strong> de <code>supabase/schema.sql</code> en el SQL Editor de Supabase y recarga esta pestaña. Mientras tanto, la web pública sigue mostrando los 6 proyectos base sin interrupción.
            </p>
          </div>
        </div>
      )}

      {/* BANNER INFORMATIVO CUANDO AÚN NO HAY PROYECTOS REALES */}
      {!loading && !setupMissing && items.length === 0 && (
        <div className="p-6 rounded-2xl bg-white border border-slate-200 text-center space-y-3 shadow-xs">
          <div className="w-12 h-12 rounded-2xl bg-red-50 border border-red-200 text-red-600 flex items-center justify-center mx-auto">
            <Sparkles className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="font-heading font-bold text-slate-900 text-sm">
              Aún no hay trabajos propios cargados
            </h3>
            <p className="text-xs text-slate-500">
              Mientras esta lista esté vacía, la web pública muestra los 6 proyectos de muestra. Apenas subas tu primer trabajo real, la galería pública se actualizará automáticamente con tus fotos.
            </p>
          </div>
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition"
          >
            <Plus className="w-4 h-4" />
            <span>Subir primer trabajo real</span>
          </button>
        </div>
      )}

      {/* GRILLA DE TRABAJOS */}
      {loading ? (
        <div className="p-10 rounded-2xl bg-white border border-slate-200 text-center text-xs text-slate-500">
          Cargando galería de trabajos...
        </div>
      ) : (
        items.length > 0 && (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {items.map((item) => (
              <div
                key={item.id}
                className={`rounded-2xl bg-white border overflow-hidden shadow-xs flex flex-col transition ${
                  item.active ? 'border-slate-200' : 'border-slate-200 opacity-65'
                }`}
              >
                <div className="relative h-60 bg-slate-900 overflow-hidden flex items-center justify-center">
                  <img
                    src={item.image_url || item.image}
                    alt=""
                    aria-hidden="true"
                    loading="lazy"
                    decoding="async"
                    className="absolute inset-0 w-full h-full object-cover scale-110 blur-xl opacity-35 pointer-events-none"
                  />
                  <img
                    src={item.image_url || item.image}
                    alt={item.title}
                    loading="lazy"
                    decoding="async"
                    className="relative z-10 w-full h-full object-contain"
                  />
                  <span className="absolute top-2.5 left-2.5 z-20 px-2.5 py-0.5 rounded-full bg-slate-900/90 text-white text-[10px] font-bold">
                    {item.category}
                  </span>
                  <span
                    className={`absolute top-2.5 right-2.5 z-20 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      item.active
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-700 text-slate-200'
                    }`}
                  >
                    {item.active ? 'Visible' : 'Oculto'}
                  </span>
                  {item.specs?.instagram_url && (
                    <a
                      href={item.specs.instagram_url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={(e) => e.stopPropagation()}
                      className="absolute bottom-2.5 left-2.5 z-20 px-2 py-0.5 rounded-full bg-gradient-to-r from-pink-600 to-purple-600 text-white text-[10px] font-bold inline-flex items-center gap-1 shadow"
                      title="Abrir Reel / Post en Instagram"
                    >
                      <Instagram className="w-3 h-3" />
                      <span>{item.specs.instagram_url.includes('/reel/') ? 'Reel IG' : 'Post IG'}</span>
                      <ExternalLink className="w-2.5 h-2.5" />
                    </a>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    {item.client && (
                      <div className="text-[11px] font-mono font-semibold text-red-600">
                        {item.client}
                      </div>
                    )}
                    <h3 className="font-heading font-bold text-sm text-slate-900 mt-0.5">
                      {item.title}
                    </h3>
                    {item.description && (
                      <p className="text-xs text-slate-500 mt-1 line-clamp-2">{item.description}</p>
                    )}
                    {Array.isArray(item.tags) && item.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {item.tags.map((t) => (
                          <span
                            key={t}
                            className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-600"
                          >
                            {t}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleActive(item)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border flex items-center gap-1 transition ${
                        item.active
                          ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {item.active ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{item.active ? 'Visible' : 'Oculto'}</span>
                    </button>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        className="p-1.5 rounded-lg bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-600 transition"
                        title="Editar trabajo"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(item)}
                        className="p-1.5 rounded-lg bg-slate-50 hover:bg-red-50 border border-slate-200 hover:border-red-200 text-slate-500 hover:text-red-600 transition"
                        title="Eliminar trabajo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      )}

      {/* MODAL CREAR / EDITAR TRABAJO */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[90dvh] flex flex-col shadow-2xl overflow-hidden text-slate-900">
            <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
              <h3 className="font-heading font-bold text-base text-slate-900">
                {form.id ? 'Editar Trabajo del Portafolio' : 'Subir Nuevo Trabajo al Portafolio'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="p-5 overflow-y-auto space-y-4 text-xs">
              {/* SUBIDA DE IMAGEN */}
              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">
                  Fotografía del trabajo (auto-optimizada a WebP)
                </label>
                <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3">
                  {form.image_url ? (
                    <img
                      src={form.image_url}
                      alt="Vista previa"
                      className="w-32 h-24 rounded-xl object-cover border border-slate-200 shrink-0"
                    />
                  ) : (
                    <div className="w-32 h-24 rounded-xl bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-slate-400 shrink-0">
                      <ImageIcon className="w-6 h-6" />
                    </div>
                  )}
                  <div className="space-y-1.5">
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold cursor-pointer transition">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploading ? 'Optimizando y subiendo...' : form.image_url ? 'Cambiar foto' : 'Elegir foto'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploading}
                        onChange={handleImageSelect}
                        className="hidden"
                      />
                    </label>
                    {lastSizeKb && (
                      <div className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Comprimida a {lastSizeKb} KB (ultra liviana)</span>
                      </div>
                    )}
                    <p className="text-[11px] text-slate-400">
                      Se redimensiona a máx. 1200 px y WebP automáticamente.
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Título del proyecto *</label>
                  <input
                    type="text"
                    required
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    placeholder="Ej: Cajón Luminoso LED 4×1m"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Categoría</label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:border-red-600"
                  >
                    {PORTFOLIO_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Cliente o Sector</label>
                  <input
                    type="text"
                    value={form.client}
                    onChange={(e) => setForm((f) => ({ ...f, client: e.target.value }))}
                    placeholder="Ej: Farmacia Centro Rancagua"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-red-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Etiquetas (separadas por coma)</label>
                  <input
                    type="text"
                    value={form.tagsText}
                    onChange={(e) => setForm((f) => ({ ...f, tagsText: e.target.value }))}
                    placeholder="LED, Acrílico 5mm, Instalación"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-red-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                  <Instagram className="w-3.5 h-3.5 text-pink-600" />
                  <span>Enlace a Reel o Post de Instagram (opcional)</span>
                </label>
                <input
                  type="url"
                  value={form.instagramUrl}
                  onChange={(e) => setForm((f) => ({ ...f, instagramUrl: e.target.value }))}
                  placeholder="https://www.instagram.com/reel/... o /p/..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-pink-600 font-mono text-[11px]"
                />
                <p className="text-[11px] text-slate-400 mt-1">
                  En Instagram toca <strong>Compartir → Copiar enlace</strong> y pégalo aquí. No consume espacio en Supabase.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Descripción breve</label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  placeholder="Detalle breve de fabricación, materiales e instalación..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:border-red-600"
                />
              </div>

              {/* FICHA TÉCNICA OPCIONAL */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                <div className="font-bold text-slate-700 text-[11px] uppercase tracking-wider">
                  Ficha Técnica (opcional, se muestra al abrir el proyecto)
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={form.material}
                    onChange={(e) => setForm((f) => ({ ...f, material: e.target.value }))}
                    placeholder="Material (ej: ACM 3mm + Vinilo UV)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                  <input
                    type="text"
                    value={form.dimensiones}
                    onChange={(e) => setForm((f) => ({ ...f, dimensiones: e.target.value }))}
                    placeholder="Dimensiones (ej: 3.5m × 1.0m)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                  <input
                    type="text"
                    value={form.tiempoProduccion}
                    onChange={(e) => setForm((f) => ({ ...f, tiempoProduccion: e.target.value }))}
                    placeholder="Tiempo (ej: 4 días hábiles)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                  <input
                    type="text"
                    value={form.garantia}
                    onChange={(e) => setForm((f) => ({ ...f, garantia: e.target.value }))}
                    placeholder="Garantía (ej: 24 meses)"
                    className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold text-slate-700">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))}
                    className="rounded border-slate-300 text-red-600 focus:ring-red-600"
                  />
                  <span>Visible en Web Pública</span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 font-semibold"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={saving || uploading}
                    className="px-5 py-2 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white font-bold shadow-sm transition"
                  >
                    {saving ? 'Guardando...' : form.id ? 'Guardar Cambios' : 'Publicar en Web'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
