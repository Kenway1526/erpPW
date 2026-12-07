'use client';

import React, { useEffect, useState } from 'react';
import { collection, doc, onSnapshot, updateDoc } from 'firebase/firestore';
import { db } from '@/lib/firebaseConfig';

interface DocumentoRegistro {
  url: string;
  nombre_archivo: string;
  sha256: string;
  estatus: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
  motivo_rechazo?: string;
  fecha_subida: string;
}

interface ExpedienteRegistro {
  uid: string;
  nombre_completo?: string;
  numero_colaborador?: string;
  id_sucursal?: string;
  documentos?: Record<string, DocumentoRegistro>;
}

const ETIQUETAS_DOC: Record<string, string> = {
  ine: 'INE / ID',
  curp: 'CURP',
  csf: 'Constancia Fiscal',
  domicilio: 'Comprobante Domicilio',
};

export default function ValidadorExpedientes() {
  const [expedientes, setExpedientes] = useState<ExpedienteRegistro[]>([]);
  const [filtroSucursal, setFiltroSucursal] = useState<string>('TODAS');
  const [busqueda, setBusqueda] = useState<string>('');
  const [procesando, setProcesando] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'expedientes'), (snap) => {
      const lista: ExpedienteRegistro[] = snap.docs.map((d) => ({
        uid: d.id,
        ...(d.data() as Omit<ExpedienteRegistro, 'uid'>),
      }));
      setExpedientes(lista);
    });
    return () => unsub();
  }, []);

  const cambiarEstatusDoc = async (
    uid: string,
    tipoDoc: string,
    nuevoEstatus: 'APROBADO' | 'RECHAZADO'
  ) => {
    let motivo = '';
    if (nuevoEstatus === 'RECHAZADO') {
      const respuesta = window.prompt('Indica el motivo del rechazo para el colaborador:');
      if (respuesta === null) return;
      motivo = respuesta.trim() || 'Documento ilegible o desactualizado.';
    }

    setProcesando(`${uid}_${tipoDoc}`);
    try {
      const expRef = doc(db, 'expedientes', uid);
      await updateDoc(expRef, {
        [`documentos.${tipoDoc}.estatus`]: nuevoEstatus,
        [`documentos.${tipoDoc}.motivo_rechazo`]: motivo,
      });
    } catch (error) {
      console.error('Error al actualizar estatus:', error);
    } finally {
      setProcesando(null);
    }
  };

  const filtrados = expedientes.filter((exp) => {
    const coincideSucursal =
      filtroSucursal === 'TODAS' || exp.id_sucursal === filtroSucursal;
    const texto = busqueda.toLowerCase();
    const coincideTexto =
      (exp.nombre_completo || '').toLowerCase().includes(texto) ||
      (exp.numero_colaborador || '').toLowerCase().includes(texto);
    return coincideSucursal && coincideTexto;
  });

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200 flex flex-col gap-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#0b1c30]">
            Auditoría Global de Expedientes
          </h2>
          <p className="text-xs text-slate-500">
            Revisión, validación documental y control NOM-151 por colaborador.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <input
            type="text"
            placeholder="Buscar EMP o nombre..."
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            className="h-9 px-3 border border-slate-200 rounded-lg text-xs"
          />
          <select
            value={filtroSucursal}
            onChange={(e) => setFiltroSucursal(e.target.value)}
            className="h-9 px-3 border border-slate-200 rounded-lg text-xs font-semibold"
          >
            <option value="TODAS">Todas las sucursales</option>
            <option value="SUC-CDMX">SUC-CDMX</option>
            <option value="SUC-TOL">SUC-TOL</option>
            <option value="SUC-MTY">SUC-MTY</option>
          </select>
        </div>
      </div>

      {filtrados.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
          Aún no hay expedientes con documentos cargados en este filtro.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase text-slate-400">
                <th className="py-2.5 px-3">Colaborador</th>
                <th className="py-2.5 px-3">Sucursal</th>
                <th className="py-2.5 px-3">Documentos Cargados y Estatus</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filtrados.map((exp) => {
                const docs = exp.documentos || {};
                const entradas = Object.entries(docs);

                return (
                  <tr key={exp.uid} className="align-top hover:bg-slate-50/70">
                    <td className="py-3 px-3">
                      <span className="font-mono text-[11px] font-bold text-[#964900] block">
                        {exp.numero_colaborador}
                      </span>
                      <span className="font-bold text-[#0b1c30]">
                        {exp.nombre_completo}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-semibold text-slate-600">
                      {exp.id_sucursal}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex flex-col gap-2">
                        {entradas.map(([tipo, info]) => {
                          const claveCarga = `${exp.uid}_${tipo}`;
                          const estaProcesando = procesando === claveCarga;
                          const yaAprobado = info.estatus === 'APROBADO';
                          const yaRechazado = info.estatus === 'RECHAZADO';

                          return (
                            <div
                              key={tipo}
                              className="flex flex-wrap items-center justify-between gap-2 p-2 rounded-lg bg-[#f8f9ff] border border-slate-200/70"
                            >
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[#0b1c30]">
                                  {ETIQUETAS_DOC[tipo] || tipo}:
                                </span>
                                <a
                                  href={info.url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#964900] underline font-semibold"
                                >
                                  Abrir
                                </a>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    yaAprobado
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : yaRechazado
                                      ? 'bg-red-100 text-red-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {info.estatus}
                                </span>
                              </div>

                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={estaProcesando || yaAprobado}
                                  onClick={() =>
                                    cambiarEstatusDoc(exp.uid, tipo, 'APROBADO')
                                  }
                                  className="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed transition-colors"
                                >
                                  {yaAprobado ? 'Aprobado' : 'Aprobar'}
                                </button>
                                <button
                                  type="button"
                                  disabled={estaProcesando || yaRechazado}
                                  onClick={() =>
                                    cambiarEstatusDoc(exp.uid, tipo, 'RECHAZADO')
                                  }
                                  className="px-2.5 py-1 rounded bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-[11px] font-bold disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200 disabled:cursor-not-allowed transition-colors"
                                >
                                  {yaRechazado ? 'Rechazado' : 'Rechazar'}
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}