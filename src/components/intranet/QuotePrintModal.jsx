import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X, MessageCircle } from 'lucide-react';
import { COMPANY_INFO } from '../../data/company';
import { formatCLP, DELIVERY_LABELS } from '../../lib/formatters';
import { useModalClose } from '../../lib/useModalClose';

const getQuotePdfFileName = (quote) => {
  const currentYear = new Date().getFullYear();
  const rawClient = quote?.client_snapshot?.name || 'Cliente';
  const cleanClient = rawClient
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s-_]/g, '')
    .trim()
    .replace(/\s+/g, '_');
  const correlative = quote?.correlative || `COT-${currentYear}-0001`;
  return `Cotizacion_${currentYear}_${correlative}_${cleanClient || 'Cliente'}`;
};

const formatDateDDMMYYYY = (isoDate) => {
  if (!isoDate) {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    return `${dd}-${mm}-${now.getFullYear()}`;
  }
  const d = new Date(isoDate.length === 10 ? `${isoDate}T12:00:00` : isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${dd}-${mm}-${d.getFullYear()}`;
};

const parseItemDetails = (item) => {
  const rawDetail = String(item?.detail || '').trim();
  const segments = rawDetail
    ? rawDetail.split('|').map((s) => s.trim()).filter(Boolean)
    : [];

  const detailLines = [];
  let finishesText = '';

  for (const seg of segments) {
    if (/^acabados:/i.test(seg)) {
      finishesText = seg;
    } else {
      detailLines.push(seg);
    }
  }

  if (!finishesText) {
    const finArr = item?.selectedFinishes || item?.selectedOptions || [];
    if (Array.isArray(finArr) && finArr.length > 0) {
      finishesText = `Acabados: ${finArr.join(', ')}`;
    }
  }

  return {
    descriptionText: detailLines.join(' · '),
    finishesText,
  };
};

export default function QuotePrintModal({ quote, onClose }) {
  const { handleClose, handleBackdropClick } = useModalClose(Boolean(quote), onClose, {
    confirm: false,
  });

  useEffect(() => {
    if (!quote) return undefined;
    const prevTitle = document.title;
    document.title = getQuotePdfFileName(quote);
    return () => {
      document.title = prevTitle;
    };
  }, [quote]);

  if (!quote) return null;

  const client = quote.client_snapshot || {};
  const pdfFileName = getQuotePdfFileName(quote);
  const taxRate = Number(quote.tax_rate ?? 19);
  const validityDays = quote.validity_days || 15;

  const handlePrint = () => {
    document.title = pdfFileName;
    window.print();
  };

  const whatsappText = encodeURIComponent(
    `Hola ${client.name || ''}, te enviamos el resumen de tu cotización *${quote.correlative}* de *${COMPANY_INFO.name}*:\n` +
      `• Total Neto: ${formatCLP(quote.subtotal)}\n` +
      (taxRate > 0 ? `• IVA (${taxRate}%): ${formatCLP(quote.tax_amount)}\n` : '') +
      `• *TOTAL: ${formatCLP(quote.total)}*\n` +
      `• Plazo estimado: ${quote.manufacturing_days || '5 a 7 días hábiles'}\n\n` +
      `Quedamos atentos a tu confirmación.`
  );

  const cleanPhone = String(client.phone || '').replace(/\D/g, '');
  const whatsappUrl = cleanPhone
    ? `https://wa.me/${cleanPhone.startsWith('56') ? cleanPhone : `56${cleanPhone}`}?text=${whatsappText}`
    : `https://wa.me/?text=${whatsappText}`;

  const modalContent = (
    <div
      onClick={handleBackdropClick}
      className="print-modal-overlay fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm overflow-y-auto p-2.5 sm:p-6"
    >
      <div className="print-modal-container max-w-[210mm] mx-auto">
        {/* Action Bar (hidden on print) */}
        <div className="no-print flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 mb-3 sm:mb-4 bg-white border border-slate-200 rounded-2xl p-3 sm:p-3.5 shadow-lg">
          <div className="text-xs sm:text-sm font-bold text-slate-900 flex flex-wrap items-center gap-2 min-w-0">
            <span className="font-mono text-red-600 shrink-0">{quote.correlative}</span>
            <span className="hidden md:inline-block text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded border border-amber-200 font-mono truncate max-w-[320px]">
              PDF: {pdfFileName}.pdf
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
            <a
              href={whatsappUrl}
              target="_blank"
              rel="noreferrer"
              className="flex-1 sm:flex-initial justify-center px-3 sm:px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4 shrink-0" />
              <span>WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={handlePrint}
              className="flex-1 sm:flex-initial justify-center px-3 sm:px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold transition flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4 shrink-0" />
              <span>Imprimir / PDF</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 hover:text-slate-900 transition shrink-0"
              aria-label="Cerrar vista previa"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Letter Document */}
        <div className="print-sheet bg-white text-slate-900 text-[10.5px] leading-tight rounded-2xl p-4 sm:p-6 shadow-2xl border border-slate-200 space-y-3">
          {/* Encabezado: Logo, Datos Empresa y Correlativo */}
          <div className="flex flex-col sm:flex-row print:flex-row justify-between items-start gap-3 border-b-2 border-zinc-900 pb-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-1">
                <img
                  src="/logo.svg"
                  alt={COMPANY_INFO.name}
                  className="h-10 sm:h-11 w-auto object-contain"
                  onError={(e) => {
                    e.currentTarget.style.display = 'none';
                  }}
                />
                <span className="text-[10px] font-bold text-zinc-500 font-mono">SpA</span>
              </div>
              <p className="text-[11px] font-bold text-zinc-900 tracking-wider uppercase">
                LETREROS COMERCIALES, GRÁFICA PUBLICITARIA
              </p>
              <p className="text-[10px] text-zinc-600 mt-0.5">
                {COMPANY_INFO.address} • Tel: {COMPANY_INFO.phone}
              </p>
              <p className="text-[10px] text-zinc-600 font-mono">
                RUT: {COMPANY_INFO.rut} • {COMPANY_INFO.email} • {COMPANY_INFO.web}
              </p>
            </div>

            <div className="text-left sm:text-right print:text-right shrink-0">
              <div className="border-2 border-red-600 px-3 py-1.5 rounded-lg bg-red-50/70 inline-block text-right">
                <span className="text-[9px] font-black text-zinc-700 uppercase tracking-widest block">
                  COTIZACIÓN FORMAL
                </span>
                <span className="text-xl font-mono font-black text-red-600">
                  {quote.correlative}
                </span>
              </div>
              <p className="text-[10px] text-zinc-700 mt-1">
                <strong>Emisión:</strong> {formatDateDDMMYYYY(quote.created_at)}
              </p>
              <p className="text-[10px] text-zinc-700">
                <strong>Validez:</strong> {validityDays} días
              </p>
              {quote.oc_number && (
                <p className="text-[10px] text-zinc-700">
                  <strong>Ref. OC:</strong> {quote.oc_number}
                </p>
              )}
            </div>
          </div>

          {/* Datos del Cliente y Condiciones Comerciales */}
          <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 bg-zinc-50 p-3 rounded-lg border border-zinc-200 text-[11px]">
            <div className="space-y-0.5 min-w-0">
              <span className="text-[9px] uppercase font-bold text-red-600 tracking-wider block">
                DATOS DEL CLIENTE:
              </span>
              <strong className="text-xs text-black block mt-0.5 break-words">
                {client.name || 'Cliente'}
              </strong>
              {client.contact_name && (
                <p className="text-zinc-800 font-medium">
                  <strong>Atención:</strong> {client.contact_name}
                </p>
              )}
              {client.rut && <p className="text-zinc-700 font-mono">RUT: {client.rut}</p>}
              <p className="text-zinc-700 mt-0.5">
                Modalidad:{' '}
                <strong>
                  {DELIVERY_LABELS[quote.delivery_method] ||
                    quote.delivery_method ||
                    'Retiro en Taller (Olivar)'}
                </strong>
              </p>
              {quote.delivery_address && (
                <p className="text-zinc-700 break-words">
                  {quote.delivery_method === 'instalacion'
                    ? 'Lugar Instalación'
                    : 'Dirección Entrega'}
                  : {quote.delivery_address}
                </p>
              )}
            </div>

            <div className="space-y-0.5 min-w-0">
              <span className="text-[9px] uppercase font-bold text-zinc-600 tracking-wider block">
                CONDICIONES COMERCIALES:
              </span>
              <p className="text-zinc-800 mt-0.5">
                WhatsApp / Contacto: {client.phone || '-'}
              </p>
              <p className="text-zinc-800 break-all sm:break-normal">
                Email: {client.email || '-'}
              </p>
              <p className="text-zinc-800">
                <strong>Condición de Pago:</strong>{' '}
                {quote.payment_terms || '50% abono / 50% entrega'}
              </p>
              <p className="text-zinc-800">
                <strong>Plazo de Fabricación:</strong>{' '}
                {quote.manufacturing_days || '5 a 7 días hábiles'}
              </p>
            </div>
          </div>

          {/* Tabla de Trabajos */}
          <div className="overflow-x-auto -mx-4 px-4 sm:mx-0 sm:px-0 print:overflow-visible print:mx-0 print:px-0">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-slate-100 text-slate-900 uppercase text-[9px] font-bold tracking-wider border-y border-slate-300">
                  <th className="py-2 px-2.5">CANT. / MEDIDAS</th>
                  <th className="py-2 px-2.5">DESCRIPCIÓN Y COMPOSICIÓN DEL TRABAJO</th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap">VALOR UNITARIO</th>
                  <th className="py-2 px-2.5 text-right whitespace-nowrap">TOTAL NETO</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200">
                {(quote.items || []).map((item, idx) => {
                  const qty = Number(item.quantity) || 0;
                  const unitPrice = Number(item.unitPrice) || 0;
                  const lineTotal = Math.round(qty * unitPrice);
                  const { descriptionText, finishesText } = parseItemDetails(item);

                  return (
                    <tr key={item.id || idx} className="align-top">
                      <td className="py-2.5 px-2.5 font-mono text-zinc-800 whitespace-nowrap">
                        <span className="font-bold text-black block">{qty} ud</span>
                        {item.width && item.height ? (
                          <span className="text-[10px] text-zinc-600 block">
                            {item.width}m × {item.height}m
                          </span>
                        ) : (
                          item.unitLabel && (
                            <span className="text-[10px] text-zinc-600 block">
                              {item.unitLabel}
                            </span>
                          )
                        )}
                      </td>
                      <td className="py-2.5 px-2.5">
                        <strong className="text-black block text-xs">{item.name}</strong>
                        {descriptionText && (
                          <p className="text-[10px] text-zinc-700 italic mt-0.5 leading-tight">
                            {descriptionText}
                          </p>
                        )}
                        {finishesText && (
                          <span className="text-[10px] text-red-600 block mt-0.5">
                            {finishesText}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono whitespace-nowrap">
                        <div className="font-bold text-black text-xs">
                          {formatCLP(unitPrice)} c/u
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-mono font-black text-black text-xs whitespace-nowrap">
                        {formatCLP(lineTotal)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Datos Bancarios y Resumen Financiero */}
          <div className="flex flex-col sm:flex-row print:flex-row justify-between items-start gap-4 pt-2 border-t border-zinc-200 print-avoid-break">
            <div className="flex-1 w-full space-y-2">
              {quote.notes && (
                <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[10px] text-zinc-800">
                  <strong className="block text-[9px] uppercase text-amber-800 mb-0.5">
                    Observaciones:
                  </strong>
                  {quote.notes}
                </div>
              )}

              <div className="bg-zinc-50 p-2.5 rounded-lg border border-zinc-200 text-[10px] leading-relaxed text-zinc-700">
                <strong className="text-red-600 block uppercase font-bold tracking-wider mb-0.5 text-[9px]">
                  DATOS BANCARIOS PARA TRANSFERENCIA
                </strong>
                <p>
                  <strong>Razón Social:</strong> {COMPANY_INFO.bank.titular} •{' '}
                  <strong>RUT:</strong> {COMPANY_INFO.bank.rut}
                </p>
                <p>
                  <strong>Banco:</strong> {COMPANY_INFO.bank.banco} •{' '}
                  <strong>Cuenta:</strong> {COMPANY_INFO.bank.tipo} N°{' '}
                  {COMPANY_INFO.bank.cuenta}
                </p>
                <p>
                  <strong>Envío de Comprobante:</strong> {COMPANY_INFO.bank.email}
                </p>
              </div>
            </div>

            <div className="w-full sm:w-64 print:w-64 space-y-1 text-xs text-zinc-800 bg-zinc-50 p-2.5 rounded-lg border border-zinc-200 shrink-0">
              {Number(quote.installation_fee) > 0 && (
                <div className="flex justify-between py-0.5 text-zinc-700">
                  <span>Instalación en Terreno:</span>
                  <span className="font-mono font-semibold">
                    +{formatCLP(quote.installation_fee)}
                  </span>
                </div>
              )}
              {Number(quote.freight_fee) > 0 && (
                <div className="flex justify-between py-0.5 text-zinc-700">
                  <span>Flete / Traslado:</span>
                  <span className="font-mono font-semibold">
                    +{formatCLP(quote.freight_fee)}
                  </span>
                </div>
              )}
              {Number(quote.discount_amount) > 0 && (
                <div className="flex justify-between py-0.5 text-red-600">
                  <span>Descuento Especial:</span>
                  <span className="font-mono">-{formatCLP(quote.discount_amount)}</span>
                </div>
              )}
              <div className="flex justify-between py-0.5">
                <span>Subtotal Neto:</span>
                <span className="font-mono font-semibold">{formatCLP(quote.subtotal)}</span>
              </div>
              {taxRate > 0 && (
                <div className="flex justify-between py-0.5">
                  <span>IVA ({taxRate}%):</span>
                  <span className="font-mono">{formatCLP(quote.tax_amount)}</span>
                </div>
              )}
              <div className="flex justify-between items-baseline py-1.5 mt-1 border-t-2 border-red-600 text-sm font-black text-black">
                <span>TOTAL A PAGAR:</span>
                <span className="font-mono text-base text-red-600">
                  {formatCLP(quote.total)}
                </span>
              </div>
            </div>
          </div>

          {/* Términos de Fabricación y Firma Autorizada */}
          <div className="pt-2 border-t border-zinc-200 grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-6 text-[10px] text-zinc-600 print-avoid-break">
            <div className="space-y-0.5">
              <strong className="text-black block font-bold text-[10px]">
                Términos de Fabricación:
              </strong>
              <p>
                • Plazo de fabricación: {quote.manufacturing_days || '5 a 7 días hábiles'}.
              </p>
              <p>
                • Archivos digitales aportados por cliente vectorizados a curvas (.AI, .PDF o
                .EPS).
              </p>
              <p>
                • Trabajos garantizados y respaldo técnico directo en taller matriz Olivar.
              </p>
            </div>
            <div className="flex flex-col justify-end items-center text-center pt-4">
              <div className="w-48 border-b-2 border-zinc-900 mb-1.5" />
              <span className="font-bold text-black uppercase text-[10px]">
                FIRMA Y TIMBRE AUTORIZADO
              </span>
              <span className="text-[9px] text-zinc-500 font-bold">
                {COMPANY_INFO.name}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
