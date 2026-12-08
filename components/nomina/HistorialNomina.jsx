'use client';

import { useEffect, useState } from 'react';
import { collection, onSnapshot, query, where } from 'firebase/firestore';

import { db } from '@/lib/firebaseConfig';
import { formatoMoneda, periodoDesdeId } from '@/lib/nominaCalculo';

const formatoFecha = (ts) => (ts?.toDate ? ts.toDate().toLocaleString('es-MX') : '—');

export default function HistorialNomina({ sucursal, periodoId, onSeleccionar }) {
  const [lectura, setLectura] = useState({ sucursal: null, periodos: [], error: null });

  // Sin orderBy en la consulta para no requerir un índice compuesto; se ordena aquí.
  useEffect(() => {
    const q = query(collection(db, 'nominas'), where('sucursal', '==', sucursal));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const periodos = snapshot.docs
          .map((d) => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }) }))
          .sort((a, b) => b.periodo.localeCompare(a.periodo));
        setLectura({ sucursal, periodos, error: null });
      },
      (err) => {
        console.warn('Error al leer historial de nómina:', err.code);
        setLectura({ sucursal, periodos: [], error: 'No se pudo cargar el historial.' });
      }
    );
    return () => unsubscribe();
  }, [sucursal]);

  const cargando = lectura.sucursal !== sucursal;

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200 flex flex-col gap-4">
      <h2 className="text-lg font-bold text-slate-900">Historial de periodos cerrados · {sucursal}</h2>

      {cargando ? (
        <p className="text-sm text-slate-500">Cargando historial...</p>
      ) : lectura.error ? (
        <p className="text-sm text-red-600">{lectura.error}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase text-slate-500 border-b border-slate-200 whitespace-nowrap">
                <th className="py-2 px-3">Periodo</th>
                <th className="py-2 px-3">Fecha de cierre</th>
                <th className="py-2 px-3 text-right">Recibos</th>
                <th className="py-2 px-3 text-right">Total dispersado</th>
                <th className="py-2 px-3"></th>
              </tr>
            </thead>
            <tbody>
              {lectura.periodos.map((p) => {
                const actual = p.periodo === periodoId;
                return (
                  <tr
                    key={p.id}
                    className={`border-b border-slate-100 whitespace-nowrap ${actual ? 'bg-[#ffdcc7]/30' : ''}`}
                  >
                    <td className="py-2 px-3">
                      <p className="font-mono text-xs font-semibold">{p.periodo}</p>
                      <p className="text-xs text-slate-500">{periodoDesdeId(p.periodo)?.etiqueta}</p>
                    </td>
                    <td className="py-2 px-3">{formatoFecha(p.fecha_cierre)}</td>
                    <td className="py-2 px-3 text-right">{p.num_recibos}</td>
                    <td className="py-2 px-3 text-right font-semibold">{formatoMoneda(p.total)}</td>
                    <td className="py-2 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => onSeleccionar(p.periodo)}
                        disabled={actual}
                        className="px-3 h-8 rounded-lg text-xs font-semibold border bg-white border-slate-200 text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                      >
                        {actual ? 'En pantalla' : 'Ver recibos'}
                      </button>
                    </td>
                  </tr>
                );
              })}

              {lectura.periodos.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-500">
                    Aún no hay periodos cerrados en esta sucursal.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
