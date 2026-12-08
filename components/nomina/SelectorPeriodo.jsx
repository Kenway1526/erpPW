'use client';

import { crearPeriodo } from '@/lib/nominaCalculo';

export const SUCURSALES = [
  { id: 'SUC-CDMX', nombre: 'Matriz CDMX' },
  { id: 'SUC-TOL', nombre: 'Planta Toluca' },
  { id: 'SUC-MTY', nombre: 'Sucursal MTY' },
];

const inputClass = 'h-10 px-3 border border-slate-200 rounded-lg text-sm w-full bg-white';
const labelClass = 'flex flex-col gap-1 text-xs font-semibold text-slate-600';

export default function SelectorPeriodo({ periodo, sucursal, onPeriodoChange, onSucursalChange }) {
  const valorMes = `${periodo.anio}-${String(periodo.mes).padStart(2, '0')}`;

  const cambiarMes = (e) => {
    const [anio, mes] = e.target.value.split('-').map(Number);
    if (!anio || !mes) return;
    onPeriodoChange(crearPeriodo(anio, mes, periodo.quincena));
  };

  const cambiarQuincena = (e) => {
    onPeriodoChange(crearPeriodo(periodo.anio, periodo.mes, Number(e.target.value)));
  };

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200 flex flex-col gap-3">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className={labelClass}>
          Mes
          <input type="month" value={valorMes} onChange={cambiarMes} required className={inputClass} />
        </label>

        <label className={labelClass}>
          Quincena
          <select value={periodo.quincena} onChange={cambiarQuincena} className={inputClass}>
            <option value={1}>1ª quincena (1–15)</option>
            <option value={2}>2ª quincena (16–fin de mes)</option>
          </select>
        </label>

        <label className={labelClass}>
          Sucursal
          <select value={sucursal} onChange={(e) => onSucursalChange(e.target.value)} className={inputClass}>
            {SUCURSALES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.nombre} ({s.id})
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="text-xs text-slate-500">
        Periodo <span className="font-mono font-semibold text-[#964900]">{periodo.id}</span> · {periodo.etiqueta}
      </p>
    </div>
  );
}
