'use client';

import { CONFIG_NOMINA, formatoMoneda } from '@/lib/nominaCalculo';

const inputClass = 'h-8 px-2 border border-slate-200 rounded-lg text-sm w-20 text-right';

// filas: [{ uid, numero, nombre, clabeOk, captura, recibo }]
export default function TablaNomina({ filas, totales, editable = true, onCambioCaptura }) {
  const campoCaptura = (fila, campo, max) =>
    editable ? (
      <input
        type="number"
        min="0"
        max={max}
        step={campo === 'percepciones' ? '0.01' : '1'}
        value={fila.captura[campo]}
        onChange={(e) => onCambioCaptura(fila.uid, campo, e.target.value)}
        className={inputClass}
        aria-label={`${campo} de ${fila.nombre}`}
      />
    ) : campo === 'percepciones' ? (
      formatoMoneda(fila.recibo.percepciones)
    ) : (
      fila.recibo[campo === 'diasLaborados' ? 'dias_laborados' : 'faltas']
    );

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200 flex flex-col gap-4">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-500 border-b border-slate-200 whitespace-nowrap">
              <th className="py-2 px-3">No.</th>
              <th className="py-2 px-3">Nombre</th>
              <th className="py-2 px-3 text-right">Salario diario</th>
              <th className="py-2 px-3 text-right">Días</th>
              <th className="py-2 px-3 text-right">Faltas</th>
              <th className="py-2 px-3 text-right">Percepciones</th>
              <th className="py-2 px-3 text-right">Sueldo base</th>
              <th className="py-2 px-3 text-right">Descuentos</th>
              <th className="py-2 px-3 text-right">ISR</th>
              <th className="py-2 px-3 text-right">IMSS</th>
              <th className="py-2 px-3 text-right">Neto</th>
            </tr>
          </thead>

          <tbody>
            {filas.map((fila) => (
              <tr
                key={fila.uid}
                className={`border-b border-slate-100 whitespace-nowrap ${fila.clabeOk ? '' : 'bg-red-50'}`}
              >
                <td className="py-2 px-3 font-mono text-xs">{fila.numero || '—'}</td>
                <td className="py-2 px-3">
                  <p className="font-semibold text-slate-900">{fila.nombre || '—'}</p>
                  {!fila.clabeOk && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700">
                      <span className="material-symbols-outlined text-sm">error</span>
                      Sin CLABE válida: no entra a la dispersión
                    </span>
                  )}
                </td>
                <td className="py-2 px-3 text-right">{formatoMoneda(fila.recibo.salario_diario)}</td>
                <td className="py-2 px-3 text-right">
                  {campoCaptura(fila, 'diasLaborados', CONFIG_NOMINA.DIAS_QUINCENA)}
                </td>
                <td className="py-2 px-3 text-right">
                  {campoCaptura(fila, 'faltas', CONFIG_NOMINA.DIAS_QUINCENA)}
                </td>
                <td className="py-2 px-3 text-right">{campoCaptura(fila, 'percepciones')}</td>
                <td className="py-2 px-3 text-right">{formatoMoneda(fila.recibo.sueldo_base)}</td>
                <td className="py-2 px-3 text-right text-red-700">{formatoMoneda(fila.recibo.descuentos)}</td>
                <td className="py-2 px-3 text-right">{formatoMoneda(fila.recibo.isr)}</td>
                <td className="py-2 px-3 text-right">{formatoMoneda(fila.recibo.imss)}</td>
                <td className="py-2 px-3 text-right font-bold text-[#0b1c30]">
                  {formatoMoneda(fila.recibo.neto)}
                </td>
              </tr>
            ))}

            {filas.length === 0 && (
              <tr>
                <td colSpan={11} className="py-6 text-center text-slate-500">
                  No hay colaboradores activos en esta sucursal.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-4 rounded-xl bg-[#ffdcc7]/30 border border-[#964900]/20">
        <div className="text-sm text-slate-700">
          <p>
            <span className="font-bold text-[#0b1c30]">{totales.colaboradores}</span> colaboradores
          </p>
          {totales.sinClabe > 0 && (
            <p className="text-xs font-semibold text-red-700">
              {totales.sinClabe} sin CLABE válida (excluidos del total a dispersar)
            </p>
          )}
        </div>
        <p className="text-sm text-slate-700">
          Neto a dispersar:{' '}
          <span className="text-lg font-extrabold text-[#964900]">{formatoMoneda(totales.neto)}</span>
        </p>
      </div>
    </div>
  );
}
