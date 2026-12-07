'use client';

import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { db } from '@/lib/firebaseConfig';
import { subirArchivoADrive } from '@/lib/driveService';

export interface PerfilUsuario {
  uid: string;
  nombre_completo?: string;
  numero_colaborador?: string;
  email?: string;
  id_sucursal?: string;
  rol: 'ADMIN' | 'RH' | 'COLABORADOR';
  activo?: boolean;
  drive_folder_id?: string;
  drive_folder_url?: string;
}

interface DocumentoInfo {
  fileId?: string;
  url: string;
  nombre_archivo: string;
  sha256: string;
  estatus: 'PENDIENTE' | 'APROBADO' | 'RECHAZADO';
  motivo_rechazo?: string;
  fecha_subida: string;
}

type TipoDocumentoId = 'ine' | 'curp' | 'csf' | 'domicilio';

interface DocumentoRequerido {
  id: TipoDocumentoId;
  titulo: string;
  descripcion: string;
}

interface AlertaState {
  tipo: 'exito' | 'error';
  texto: string;
}

interface CargaDocumentosProps {
  perfilActual: PerfilUsuario;
}

const DOCUMENTOS_REQUERIDOS: DocumentoRequerido[] = [
  {
    id: 'ine',
    titulo: 'Identificación Oficial (INE / Pasaporte)',
    descripcion: 'Ambos lados legibles en formato PDF o imagen.',
  },
  {
    id: 'curp',
    titulo: 'CURP Actualizada',
    descripcion: 'Formato oficial descargado de RENAPO.',
  },
  {
    id: 'csf',
    titulo: 'Constancia de Situación Fiscal (SAT)',
    descripcion: 'Emisión no mayor a 3 meses para timbrado CFDI 4.0.',
  },
  {
    id: 'domicilio',
    titulo: 'Comprobante de Domicilio',
    descripcion: 'Recibo de luz, agua o teléfono reciente.',
  },
];

async function calcularSHA256(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default function CargaDocumentos({ perfilActual }: CargaDocumentosProps) {
  const esGestor = perfilActual?.rol === 'ADMIN' || perfilActual?.rol === 'RH';

  const [colaboradores, setColaboradores] = useState<PerfilUsuario[]>([]);
  const [uidSeleccionado, setUidSeleccionado] = useState<string>(perfilActual?.uid || '');
  const [expediente, setExpediente] = useState<Partial<Record<TipoDocumentoId, DocumentoInfo>>>({});
  const [folderUrl, setFolderUrl] = useState<string>(perfilActual?.drive_folder_url || '');
  const [folderId, setFolderId] = useState<string>(perfilActual?.drive_folder_id || '');
  const [subiendoDoc, setSubiendoDoc] = useState<TipoDocumentoId | null>(null);
  const [alerta, setAlerta] = useState<AlertaState | null>(null);

  useEffect(() => {
    if (!esGestor) {
      setUidSeleccionado(perfilActual.uid);
      return;
    }

    const q = query(collection(db, 'usuarios'), where('activo', '==', true));
    const unsub = onSnapshot(q, (snap) => {
      const lista: PerfilUsuario[] = snap.docs.map((d) => ({
        uid: d.id,
        ...(d.data() as Omit<PerfilUsuario, 'uid'>),
      }));
      lista.sort((a, b) => (a.nombre_completo || '').localeCompare(b.nombre_completo || ''));
      setColaboradores(lista);
    });

    return () => unsub();
  }, [esGestor, perfilActual]);

  const colaboradorObjetivo: PerfilUsuario = esGestor
    ? colaboradores.find((c) => c.uid === uidSeleccionado) || perfilActual
    : perfilActual;

  useEffect(() => {
    if (!uidSeleccionado) return;

    const expRef = doc(db, 'expedientes', uidSeleccionado);
    const unsub = onSnapshot(expRef, (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setExpediente(data.documentos || {});
        setFolderUrl(data.drive_folder_url || colaboradorObjetivo?.drive_folder_url || '');
        setFolderId(data.drive_folder_id || colaboradorObjetivo?.drive_folder_id || '');
      } else {
        setExpediente({});
        setFolderUrl(colaboradorObjetivo?.drive_folder_url || '');
        setFolderId(colaboradorObjetivo?.drive_folder_id || '');
      }
    });

    return () => unsub();
  }, [uidSeleccionado, colaboradorObjetivo]);

  const handleSubirArchivo = async (tipoDoc: TipoDocumentoId, file: File) => {
    if (!file || !uidSeleccionado) return;
    setAlerta(null);

    const tiposPermitidos = ['application/pdf', 'image/jpeg', 'image/png'];
    if (!tiposPermitidos.includes(file.type)) {
      setAlerta({ tipo: 'error', texto: 'Solo se permiten archivos PDF, JPG o PNG.' });
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setAlerta({ tipo: 'error', texto: 'El archivo excede el límite máximo de 5 MB.' });
      return;
    }

    setSubiendoDoc(tipoDoc);

    try {
      const sha256 = await calcularSHA256(file);
      const docAnterior = expediente[tipoDoc];

      const driveRes = await subirArchivoADrive({
        file,
        numero_colaborador: colaboradorObjetivo?.numero_colaborador || 'EMP-0000',
        nombre_completo: colaboradorObjetivo?.nombre_completo || 'Colaborador',
        folderId,
        previousFileId: docAnterior?.fileId,
        tipoDoc,
      });

      if (!driveRes.ok || !driveRes.fileUrl) {
        throw new Error(driveRes.error || 'Error al subir archivo a Google Drive');
      }

      const expRef = doc(db, 'expedientes', uidSeleccionado);
      await setDoc(
        expRef,
        {
          uid: uidSeleccionado,
          nombre_completo: colaboradorObjetivo?.nombre_completo || '',
          numero_colaborador: colaboradorObjetivo?.numero_colaborador || '',
          id_sucursal: colaboradorObjetivo?.id_sucursal || 'SUC-CDMX',
          drive_folder_id: driveRes.folderId || folderId,
          drive_folder_url: driveRes.folderUrl || folderUrl,
          ultima_actualizacion: serverTimestamp(),
          documentos: {
            [tipoDoc]: {
              fileId: driveRes.fileId || '',
              url: driveRes.fileUrl,
              nombre_archivo: file.name,
              sha256,
              estatus: 'PENDIENTE',
              motivo_rechazo: '',
              fecha_subida: new Date().toISOString(),
            },
          },
        },
        { merge: true }
      );

      setAlerta({
        tipo: 'exito',
        texto: docAnterior
          ? 'Versión anterior reemplazada en Google Drive y actualizada con firma SHA-256.'
          : 'Documento guardado en Google Drive y enlazado con firma SHA-256.',
      });
    } catch (error: any) {
      console.error('Error subiendo documento a Drive:', error);
      setAlerta({
        tipo: 'error',
        texto: error.message || 'No se pudo subir el archivo a Google Drive.',
      });
    } finally {
      setSubiendoDoc(null);
    }
  };

  const totalAprobados = DOCUMENTOS_REQUERIDOS.filter(
    (d) => expediente[d.id]?.estatus === 'APROBADO'
  ).length;

  const renderBadgeEstatus = (docInfo?: DocumentoInfo) => {
    if (!docInfo) {
      return (
        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
          Sin cargar
        </span>
      );
    }
    switch (docInfo.estatus) {
      case 'APROBADO':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100 text-emerald-800">
            Aprobado
          </span>
        );
      case 'RECHAZADO':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-red-100 text-red-700">
            Rechazado
          </span>
        );
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
            En revisión
          </span>
        );
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200 flex flex-col gap-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-lg font-bold text-[#0b1c30]">
            {esGestor ? 'Gestión de Expediente en Google Drive' : 'Mi Expediente Digital'}
          </h2>
          <p className="text-xs text-slate-500">
            Carpeta sincronizada en Google Drive con enlaces de edición y sello SHA-256.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {folderUrl && (
            <a
              href={folderUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="h-10 px-3.5 rounded-xl bg-[#eff4ff] hover:bg-[#e5eeff] text-[#0b1c30] border border-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors"
            >
              <span className="material-symbols-outlined text-base text-[#964900]">
                folder_open
              </span>
              <span>Abrir carpeta Drive</span>
            </a>
          )}

          <div className="flex items-center gap-3 bg-[#f8f9ff] px-4 py-2 rounded-xl border border-slate-200/70">
            <div className="text-right">
              <span className="block text-[10px] font-bold uppercase text-slate-400">
                Cumplimiento
              </span>
              <span className="text-sm font-extrabold text-[#964900]">
                {totalAprobados} / {DOCUMENTOS_REQUERIDOS.length} Validados
              </span>
            </div>
            <div className="w-10 h-10 rounded-full bg-[#ffdcc7]/60 text-[#964900] flex items-center justify-center font-extrabold text-xs">
              {Math.round((totalAprobados / DOCUMENTOS_REQUERIDOS.length) * 100)}%
            </div>
          </div>
        </div>
      </div>

      {esGestor && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200/70">
          <label className="text-xs font-bold text-slate-700 shrink-0">
            Colaborador seleccionado:
          </label>
          <select
            value={uidSeleccionado}
            onChange={(e) => setUidSeleccionado(e.target.value)}
            className="h-9 px-3 bg-white border border-slate-200 rounded-lg text-xs font-semibold text-slate-800 flex-1"
          >
            {colaboradores.map((col) => (
              <option key={col.uid} value={col.uid}>
                {col.numero_colaborador} — {col.nombre_completo} ({col.id_sucursal})
              </option>
            ))}
          </select>
        </div>
      )}

      {alerta && (
        <div
          className={`p-3 rounded-lg text-xs font-semibold border ${
            alerta.tipo === 'exito'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {alerta.texto}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {DOCUMENTOS_REQUERIDOS.map((docItem) => {
          const info = expediente[docItem.id];
          const cargandoEste = subiendoDoc === docItem.id;

          return (
            <div
              key={docItem.id}
              className="p-4 rounded-xl border border-slate-200/90 hover:border-[#964900]/50 transition-all flex flex-col justify-between gap-3 bg-[#f8f9ff]/40"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[#0b1c30]">{docItem.titulo}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">{docItem.descripcion}</p>
                </div>
                {renderBadgeEstatus(info)}
              </div>

              {info && (
                <div className="bg-white p-2.5 rounded-lg border border-slate-200/70 text-[11px] flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-700 truncate">
                      {info.nombre_archivo}
                    </span>
                    <a
                      href={info.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[#964900] font-bold hover:underline shrink-0"
                    >
                      Editar / Ver en Drive
                    </a>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400 truncate">
                    SHA-256: {info.sha256}
                  </span>
                  {info.estatus === 'RECHAZADO' && info.motivo_rechazo && (
                    <p className="text-red-600 font-semibold mt-1">
                      Motivo: {info.motivo_rechazo}
                    </p>
                  )}
                </div>
              )}

              <div className="pt-1">
                <label className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 flex items-center justify-center gap-2 cursor-pointer transition-colors">
                  <span className="material-symbols-outlined text-base text-[#964900]">
                    {cargandoEste ? 'sync' : 'cloud_upload'}
                  </span>
                  <span>
                    {cargandoEste
                      ? 'Subiendo a Google Drive...'
                      : info
                      ? 'Subir nueva versión a Drive'
                      : 'Subir a Google Drive (PDF/IMG)'}
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    disabled={cargandoEste}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleSubirArchivo(docItem.id, file);
                      e.target.value = '';
                    }}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}