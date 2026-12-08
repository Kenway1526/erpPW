'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  doc,
  getDocs,
  orderBy,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '@/lib/firebaseConfig';
import {
  downloadTemplateExcel,
  INCIDENCIA_BADGE,
  processAttendanceWorkbook,
  recalcularAcumulacionRetardos,
  REQUIRED_COLUMNS,
  TIPOS_JUSTIFICACION,
} from './attendanceEngine';
import {
  EstatusCorte,
  JustificacionAsistencia,
  RegistroAsistencia,
  ResultadoProcesamientoExcel,
  TipoIncidencia,
  TipoJustificacion,
  UsuarioActivo,
} from './types';

export default function AsistenciasPage() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [usuariosMap, setUsuariosMap] = useState<Map<string, UsuarioActivo>>(new Map());
  const [loadingUsuarios, setLoadingUsuarios] = useState(true);

  const [registrosGuardados, setRegistrosGuardados] = useState<RegistroAsistencia[]>([]);
  const [loadingRegistros, setLoadingRegistros] = useState(true);

  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState<string>('');
  const [resultado, setResultado] = useState<ResultadoProcesamientoExcel | null>(null);
  const [filtroVista, setFiltroVista] = useState<'TODAS' | 'VALIDAS' | 'INVALIDAS'>('TODAS');

  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  // Filtros de historial Firestore
  const [filtroSucursalGuardados, setFiltroSucursalGuardados] = useState<string>('TODAS');
  const [fechaInicio, setFechaInicio] = useState<string>('');
  const [fechaFin, setFechaFin] = useState<string>('');
  const [filtroTipoIncidencia, setFiltroTipoIncidencia] = useState<string>('TODAS');
  const [filtroEstatusCorte, setFiltroEstatusCorte] = useState<string>('TODOS');
  const [busquedaGuardados, setBusquedaGuardados] = useState<string>('');

  // Modal de Justificación
  const [registroAJustificar, setRegistroAJustificar] = useState<RegistroAsistencia | null>(null);
  const [tipoJustificacion, setTipoJustificacion] = useState<TipoJustificacion>(
    'Permiso con goce de sueldo'
  );
  const [motivoJustificacion, setMotivoJustificacion] = useState<string>('');
  const [guardandoJustificacion, setGuardandoJustificacion] = useState(false);

  // Modal de confirmación de Cierre de Corte para Nómina
  const [modalCorteAbierto, setModalCorteAbierto] = useState(false);
  const [aprobandoCorte, setAprobandoCorte] = useState(false);

  const [feedbackHistorial, setFeedbackHistorial] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const cargarUsuariosActivos = useCallback(async () => {
    setLoadingUsuarios(true);
    try {
      const q = query(collection(db, 'usuarios'), where('activo', '==', true));
      const snap = await getDocs(q);
      const map = new Map<string, UsuarioActivo>();
      snap.forEach((docSnap) => {
        const data = docSnap.data();
        const num = String(data.numero_colaborador ?? '').trim().toUpperCase();
        if (num) {
          map.set(num, {
            uid: data.uid || docSnap.id,
            numero_colaborador: num,
            nombre_completo: data.nombre_completo || '',
            id_sucursal: data.id_sucursal || '',
            email: data.email || '',
            rol: data.rol,
            activo: Boolean(data.activo),
          });
        }
      });
      setUsuariosMap(map);
    } catch (err) {
      console.error('Error cargando usuarios activos:', err);
      setFeedback({
        type: 'error',
        text: 'No se pudo cargar el catálogo de usuarios activos desde Firestore.',
      });
    } finally {
      setLoadingUsuarios(false);
    }
  }, []);

  const cargarRegistrosGuardados = useCallback(async () => {
    setLoadingRegistros(true);
    try {
      const q = query(collection(db, 'asistencias'), orderBy('fecha', 'desc'));
      const snap = await getDocs(q);
      const list: RegistroAsistencia[] = [];
      snap.forEach((docSnap) => {
        list.push({
          id: docSnap.id,
          ...(docSnap.data() as Omit<RegistroAsistencia, 'id'>),
        });
      });
      setRegistrosGuardados(list);
    } catch (err) {
      console.error('Error cargando asistencias guardadas:', err);
    } finally {
      setLoadingRegistros(false);
    }
  }, []);

  useEffect(() => {
    cargarUsuariosActivos();
    cargarRegistrosGuardados();
  }, [cargarUsuariosActivos, cargarRegistrosGuardados]);

  const handleFile = async (file: File) => {
    setFeedback(null);
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      setFeedback({
        type: 'error',
        text: 'Solo se admiten archivos Excel en formato .xlsx.',
      });
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const parsed = processAttendanceWorkbook(buffer, usuariosMap);
      setFileName(file.name);
      setResultado(parsed);
      setFiltroVista('TODAS');

      if (parsed.columnasFaltantes.length > 0) {
        setFeedback({
          type: 'error',
          text: `El archivo no cumple el layout. Columnas faltantes: ${parsed.columnasFaltantes.join(', ')}.`,
        });
      } else if (parsed.totalFilas === 0) {
        setFeedback({
          type: 'info',
          text: 'El archivo Excel no contiene filas de datos para procesar.',
        });
      } else if (parsed.filasInvalidas > 0) {
        setFeedback({
          type: 'error',
          text: `Se detectaron ${parsed.filasInvalidas} fila(s) con errores. Las filas inválidas están bloqueadas y no se guardarán.`,
        });
      } else {
        setFeedback({
          type: 'success',
          text: `Archivo validado correctamente: ${parsed.filasValidas} registro(s) listos para guardar en Firestore.`,
        });
      }
    } catch (err) {
      console.error('Error procesando Excel:', err);
      setFeedback({
        type: 'error',
        text: 'Ocurrió un error al leer el archivo .xlsx. Verifica que no esté dañado.',
      });
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) handleFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) handleFile(file);
  };

  const handleGuardarEnFirestore = async () => {
    if (!resultado) return;
    const validRows = resultado.filas.filter((f) => f.esValida && f.uid && f.tipo_incidencia);
    if (validRows.length === 0) {
      setFeedback({
        type: 'error',
        text: 'No hay filas válidas para guardar en Firestore.',
      });
      return;
    }

    setSaving(true);
    setFeedback(null);

    try {
      const CHUNK_SIZE = 400;
      for (let i = 0; i < validRows.length; i += CHUNK_SIZE) {
        const chunk = validRows.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);

        for (const fila of chunk) {
          const docId = `${fila.numero_colaborador}_${fila.fecha}`;
          const docRef = doc(db, 'asistencias', docId);

          batch.set(
            docRef,
            {
              uid: fila.uid,
              numero_colaborador: fila.numero_colaborador,
              nombre_completo: fila.nombre_completo,
              id_sucursal: fila.id_sucursal,
              fecha: fila.fecha,
              hora_entrada_programada: fila.hora_entrada_programada,
              hora_entrada_real: fila.hora_entrada_real,
              hora_salida_real: fila.hora_salida_real,
              tipo_incidencia: fila.tipo_incidencia,
              minutos_retardo: fila.minutos_retardo,
              descuento_prenomina: fila.descuento_prenomina,
              justificacion: null,
              justificada: false,
              estatus_corte: 'pendiente_revision' as EstatusCorte,
              fecha_carga: serverTimestamp(),
            },
            { merge: true }
          );
        }

        await batch.commit();
      }

      setFeedback({
        type: 'success',
        text: `Se guardaron/actualizaron ${validRows.length} registro(s) en la colección asistencias.${
          resultado.filasInvalidas > 0
            ? ` (${resultado.filasInvalidas} fila(s) inválida(s) fueron omitidas.)`
            : ''
        }`,
      });
      await cargarRegistrosGuardados();
    } catch (err) {
      console.error('Error guardando asistencias en Firestore:', err);
      setFeedback({
        type: 'error',
        text: 'Error al guardar los registros en Firestore. Revisa permisos o conexión.',
      });
    } finally {
      setSaving(false);
    }
  };

  // Abrir modal de justificación
  const abrirModalJustificacion = (reg: RegistroAsistencia) => {
    setRegistroAJustificar(reg);
    setTipoJustificacion(reg.justificacion?.tipo || 'Permiso con goce de sueldo');
    setMotivoJustificacion(reg.justificacion?.motivo || '');
    setFeedbackHistorial(null);
  };

  // Guardar justificación y recalcular acumulación de 3 retardos menores si aplica
  const handleGuardarJustificacion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!registroAJustificar) return;

    const motivoLimpio = motivoJustificacion.trim();
    if (!motivoLimpio) return;

    setGuardandoJustificacion(true);
    setFeedbackHistorial(null);

    try {
      const nuevaJustificacion: JustificacionAsistencia = {
        tipo: tipoJustificacion,
        motivo: motivoLimpio,
        fecha_justificacion: new Date().toISOString(),
      };

      const esSinGoce = tipoJustificacion === 'Permiso sin goce de sueldo';
      const nuevoDescuento = esSinGoce ? true : false;

      const batch = writeBatch(db);
      const targetRef = doc(db, 'asistencias', registroAJustificar.id);

      batch.update(targetRef, {
        justificacion: nuevaJustificacion,
        justificada: true,
        descuento_prenomina: nuevoDescuento,
      });

      let registrosRecalculados = 0;

      // Si es Permiso con goce de sueldo o Incapacidad, recalcular acumulación de 3 retardos menores
      if (!esSinGoce) {
        const registrosColaboradorPeriodo = registrosGuardados
          .filter((r) => {
            if (r.numero_colaborador !== registroAJustificar.numero_colaborador) return false;
            if (r.estatus_corte !== 'pendiente_revision') return false;
            if (fechaInicio && r.fecha < fechaInicio) return false;
            if (fechaFin && r.fecha > fechaFin) return false;
            return true;
          })
          .map((r) =>
            r.id === registroAJustificar.id
              ? {
                  ...r,
                  justificacion: nuevaJustificacion,
                  justificada: true,
                  descuento_prenomina: false,
                }
              : r
          );

        const cambiosAcumulacion = recalcularAcumulacionRetardos(registrosColaboradorPeriodo);
        for (const cambio of cambiosAcumulacion) {
          const ref = doc(db, 'asistencias', cambio.id);
          batch.update(ref, {
            tipo_incidencia: cambio.tipo_incidencia,
            descuento_prenomina: cambio.descuento_prenomina,
          });
          registrosRecalculados++;
        }
      }

      await batch.commit();

      setRegistroAJustificar(null);
      setMotivoJustificacion('');
      setFeedbackHistorial({
        type: 'success',
        text: `Incidencia de ${registroAJustificar.numero_colaborador} (${registroAJustificar.fecha}) justificada como "${tipoJustificacion}".${
          registrosRecalculados > 0
            ? ` Se recalculó la acumulación de retardos en ${registrosRecalculados} registro(s).`
            : ''
        }`,
      });
      await cargarRegistrosGuardados();
    } catch (err) {
      console.error('Error guardando justificación:', err);
      setFeedbackHistorial({
        type: 'error',
        text: 'No se pudo guardar la justificación en Firestore.',
      });
    } finally {
      setGuardandoJustificacion(false);
    }
  };

  const resumenIncidencias = useMemo(() => {
    if (!resultado) return null;
    let puntuales = 0;
    let retardos = 0;
    let faltas = 0;
    let omisiones = 0;

    for (const f of resultado.filas) {
      if (!f.esValida) continue;
      if (f.tipo_incidencia === 'ASISTENCIA_PUNTUAL') puntuales++;
      else if (f.tipo_incidencia === 'RETARDO_MENOR' || f.tipo_incidencia === 'RETARDO_MAYOR')
        retardos++;
      else if (
        f.tipo_incidencia === 'FALTA_INJUSTIFICADA' ||
        f.tipo_incidencia === 'FALTA_ADMINISTRATIVA'
      )
        faltas++;
      else if (f.tipo_incidencia === 'OMISION_CHECADA') omisiones++;
    }
    return { puntuales, retardos, faltas, omisiones };
  }, [resultado]);

  const filasFiltradas = useMemo(() => {
    if (!resultado) return [];
    if (filtroVista === 'VALIDAS') return resultado.filas.filter((f) => f.esValida);
    if (filtroVista === 'INVALIDAS') return resultado.filas.filter((f) => !f.esValida);
    return resultado.filas;
  }, [resultado, filtroVista]);

  // Filtrado completo de historial Firestore
  const registrosGuardadosFiltrados = useMemo(() => {
    return registrosGuardados.filter((r) => {
      if (filtroSucursalGuardados !== 'TODAS' && r.id_sucursal !== filtroSucursalGuardados) {
        return false;
      }
      if (fechaInicio && r.fecha < fechaInicio) {
        return false;
      }
      if (fechaFin && r.fecha > fechaFin) {
        return false;
      }
      if (filtroTipoIncidencia !== 'TODAS' && r.tipo_incidencia !== filtroTipoIncidencia) {
        return false;
      }
      if (filtroEstatusCorte !== 'TODOS' && r.estatus_corte !== filtroEstatusCorte) {
        return false;
      }
      if (busquedaGuardados.trim()) {
        const q = busquedaGuardados.trim().toLowerCase();
        return (
          r.numero_colaborador.toLowerCase().includes(q) ||
          r.nombre_completo.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [
    registrosGuardados,
    filtroSucursalGuardados,
    fechaInicio,
    fechaFin,
    filtroTipoIncidencia,
    filtroEstatusCorte,
    busquedaGuardados,
  ]);

  // Indicadores dinámicos del historial según filtros activos
  const indicadoresHistorial = useMemo(() => {
    let puntuales = 0;
    let retardosMenores = 0;
    let retardosMayores = 0;
    let faltas = 0;
    let omisiones = 0;

    for (const r of registrosGuardadosFiltrados) {
      if (r.tipo_incidencia === 'ASISTENCIA_PUNTUAL') puntuales++;
      else if (r.tipo_incidencia === 'RETARDO_MENOR') retardosMenores++;
      else if (r.tipo_incidencia === 'RETARDO_MAYOR') retardosMayores++;
      else if (
        r.tipo_incidencia === 'FALTA_INJUSTIFICADA' ||
        r.tipo_incidencia === 'FALTA_ADMINISTRATIVA'
      )
        faltas++;
      else if (r.tipo_incidencia === 'OMISION_CHECADA') omisiones++;
    }

    return {
      total: registrosGuardadosFiltrados.length,
      puntuales,
      retardosMenores,
      retardosMayores,
      faltas,
      omisiones,
    };
  }, [registrosGuardadosFiltrados]);

  // Registros elegibles para cierre de corte (visibles/filtrados con estatus pendiente_revision)
  const pendientesParaCorte = useMemo(
    () => registrosGuardadosFiltrados.filter((r) => r.estatus_corte === 'pendiente_revision'),
    [registrosGuardadosFiltrados]
  );

  // Aprobar Corte para Nómina en lote
  const handleAprobarCorteNomina = async () => {
    if (pendientesParaCorte.length === 0) return;

    setAprobandoCorte(true);
    setFeedbackHistorial(null);

    try {
      const CHUNK_SIZE = 400;
      for (let i = 0; i < pendientesParaCorte.length; i += CHUNK_SIZE) {
        const chunk = pendientesParaCorte.slice(i, i + CHUNK_SIZE);
        const batch = writeBatch(db);

        for (const reg of chunk) {
          const ref = doc(db, 'asistencias', reg.id);
          batch.update(ref, {
            estatus_corte: 'aprobado_nomina' as EstatusCorte,
          });
        }

        await batch.commit();
      }

      setModalCorteAbierto(false);
      setFeedbackHistorial({
        type: 'success',
        text: `Corte aprobado para Nómina: ${pendientesParaCorte.length} registro(s) actualizados a "aprobado_nomina".`,
      });
      await cargarRegistrosGuardados();
    } catch (err) {
      console.error('Error aprobando corte para nómina:', err);
      setFeedbackHistorial({
        type: 'error',
        text: 'Error al aprobar el corte para nómina en Firestore.',
      });
    } finally {
      setAprobandoCorte(false);
    }
  };

  const primerUsuarioEjemplo = useMemo(() => {
    const first = usuariosMap.values().next();
    return first.done ? undefined : first.value;
  }, [usuariosMap]);

  return (
    <div className="flex flex-col gap-6">
      {/* Encabezado del Módulo */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 bg-[#ffdcc7]/60 text-[#964900] text-[11px] font-bold rounded-full uppercase">
              Módulo 3 • Asistencias
            </span>
            <span className="text-xs text-slate-400 font-medium">
              {loadingUsuarios
                ? 'Sincronizando colaboradores...'
                : `${usuariosMap.size} colaborador(es) activo(s) en Firestore`}
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-[#0b1c30] mt-1.5">
            Motor de Asistencias e Incidencias
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Importa el layout <code className="font-mono text-[#964900]">.xlsx</code> del checador,
            valida contra el directorio activo, gestiona justificaciones y aprueba el corte para
            Nómina.
          </p>
        </div>

        <button
          type="button"
          onClick={() => downloadTemplateExcel(primerUsuarioEjemplo)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#0b1c30] hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow transition-all shrink-0"
        >
          <span className="material-symbols-outlined text-base text-[#ffdcc7]">download</span>
          <span>Descargar Plantilla Ejemplo (.xlsx)</span>
        </button>
      </div>

      {/* Zona de carga / Drag & Drop */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs flex flex-col gap-4">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`cursor-pointer rounded-2xl border-2 border-dashed p-8 text-center transition-all flex flex-col items-center justify-center gap-2.5 ${
            isDragging
              ? 'border-[#964900] bg-[#ffdcc7]/25'
              : 'border-slate-300 bg-[#f8f9ff]/60 hover:border-[#964900]/60 hover:bg-[#ffdcc7]/10'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx"
            onChange={handleInputChange}
            className="hidden"
          />
          <div className="w-12 h-12 rounded-xl bg-[#ffdcc7]/60 text-[#964900] flex items-center justify-center">
            <span className="material-symbols-outlined text-2xl">upload_file</span>
          </div>
          <div>
            <p className="text-sm font-bold text-[#0b1c30]">
              Arrastra tu archivo <span className="text-[#964900]">Layout_Asistencias.xlsx</span> o
              haz clic para seleccionar
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Columnas requeridas:{' '}
              <span className="font-mono text-[11px] text-slate-600">
                {REQUIRED_COLUMNS.join(', ')}
              </span>
            </p>
          </div>
          {fileName && (
            <span className="mt-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-[#0b1c30]">
              <span className="material-symbols-outlined text-sm text-[#964900]">description</span>
              {fileName}
            </span>
          )}
        </div>

        {/* Mensajes de retroalimentación de importación */}
        {feedback && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : feedback.type === 'error'
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-blue-50 border-blue-200 text-blue-800'
            }`}
          >
            <span className="material-symbols-outlined text-base">
              {feedback.type === 'success'
                ? 'check_circle'
                : feedback.type === 'error'
                ? 'error'
                : 'info'}
            </span>
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Vista previa y resultados del Excel */}
      {resultado && (
        <div className="flex flex-col gap-4">
          {/* Tarjetas KPI del lote */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
              <p className="text-[11px] font-semibold text-slate-500">Total Filas</p>
              <p className="text-xl font-extrabold text-[#0b1c30] mt-0.5">{resultado.totalFilas}</p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-emerald-200/80 shadow-2xs">
              <p className="text-[11px] font-semibold text-emerald-700">Válidas</p>
              <p className="text-xl font-extrabold text-emerald-700 mt-0.5">
                {resultado.filasValidas}
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-red-200/80 shadow-2xs">
              <p className="text-[11px] font-semibold text-red-600">Inválidas (Bloqueadas)</p>
              <p className="text-xl font-extrabold text-red-600 mt-0.5">
                {resultado.filasInvalidas}
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
              <p className="text-[11px] font-semibold text-slate-500">Puntuales</p>
              <p className="text-xl font-extrabold text-[#0b1c30] mt-0.5">
                {resumenIncidencias?.puntuales ?? 0}
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-amber-200/80 shadow-2xs">
              <p className="text-[11px] font-semibold text-amber-700">Retardos</p>
              <p className="text-xl font-extrabold text-amber-700 mt-0.5">
                {resumenIncidencias?.retardos ?? 0}
              </p>
            </div>
            <div className="bg-white rounded-xl p-4 border border-rose-200/80 shadow-2xs">
              <p className="text-[11px] font-semibold text-rose-700">Faltas / Desc.</p>
              <p className="text-xl font-extrabold text-rose-700 mt-0.5">
                {resumenIncidencias?.faltas ?? 0}
              </p>
            </div>
          </div>

          {/* Barra de acciones de vista previa */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
            <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-sm font-extrabold text-[#0b1c30]">
                  Vista Previa antes de Guardar
                </h2>
                <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-xs font-semibold">
                  {(['TODAS', 'VALIDAS', 'INVALIDAS'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setFiltroVista(tab)}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        filtroVista === tab
                          ? 'bg-white text-[#964900] shadow-2xs font-bold'
                          : 'text-slate-600 hover:text-[#0b1c30]'
                      }`}
                    >
                      {tab === 'TODAS'
                        ? `Todas (${resultado.totalFilas})`
                        : tab === 'VALIDAS'
                        ? `Válidas (${resultado.filasValidas})`
                        : `Inválidas (${resultado.filasInvalidas})`}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setResultado(null);
                    setFileName('');
                    setFeedback(null);
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors"
                >
                  Limpiar
                </button>
                <button
                  type="button"
                  disabled={
                    saving ||
                    resultado.filasValidas === 0 ||
                    resultado.columnasFaltantes.length > 0
                  }
                  onClick={handleGuardarEnFirestore}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#964900] hover:bg-[#723600] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow transition-all"
                >
                  <span
                    className={`material-symbols-outlined text-base ${
                      saving ? 'animate-spin' : ''
                    }`}
                  >
                    {saving ? 'sync' : 'cloud_upload'}
                  </span>
                  <span>
                    {saving
                      ? 'Guardando...'
                      : `Guardar ${resultado.filasValidas} Válida(s) en Firestore`}
                  </span>
                </button>
              </div>
            </div>

            {/* Tabla de vista previa */}
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f8f9ff] border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-3 px-3">Fila</th>
                    <th className="py-3 px-3">Colaborador</th>
                    <th className="py-3 px-3">Sucursal</th>
                    <th className="py-3 px-3">Fecha</th>
                    <th className="py-3 px-3">Prog.</th>
                    <th className="py-3 px-3">Entrada</th>
                    <th className="py-3 px-3">Salida</th>
                    <th className="py-3 px-3">Retardo</th>
                    <th className="py-3 px-3">Incidencia / Estado</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filasFiltradas.map((fila) => {
                    const badge = fila.tipo_incidencia
                      ? INCIDENCIA_BADGE[fila.tipo_incidencia]
                      : null;

                    return (
                      <tr
                        key={fila.rowNumber}
                        className={
                          fila.esValida
                            ? 'hover:bg-slate-50/70'
                            : 'bg-red-50/80 hover:bg-red-50 text-red-900'
                        }
                      >
                        <td className="py-2.5 px-3 font-mono text-slate-500">#{fila.rowNumber}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-[#0b1c30]">
                            {fila.numero_colaborador || '—'}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {fila.nombre_completo || 'Sin nombre'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold">{fila.id_sucursal || '—'}</td>
                        <td className="py-2.5 px-3 font-mono">{fila.fecha || '—'}</td>
                        <td className="py-2.5 px-3 font-mono">
                          {fila.hora_entrada_programada || '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          {fila.hora_entrada_real || <span className="text-slate-400">Vacío</span>}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          {fila.hora_salida_real || <span className="text-slate-400">Vacío</span>}
                        </td>
                        <td className="py-2.5 px-3 font-mono">
                          {fila.esValida ? `${fila.minutos_retardo} min` : '—'}
                        </td>
                        <td className="py-2.5 px-3">
                          {fila.esValida && badge ? (
                            <div className="flex flex-col gap-1 items-start">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                              {fila.descuento_prenomina && (
                                <span className="text-[10px] font-bold text-red-600">
                                  • Descuento en prenómina
                                </span>
                              )}
                              {fila.nota_regla && (
                                <span className="text-[10px] text-slate-500">{fila.nota_regla}</span>
                              )}
                            </div>
                          ) : (
                            <div className="flex flex-col gap-0.5">
                              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-700">
                                <span className="material-symbols-outlined text-sm">block</span>
                                Bloqueada
                              </span>
                              {fila.errores.map((err, i) => (
                                <span key={i} className="text-[11px] text-red-600">
                                  • {err}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SECCIÓN HISTORIAL FIRESTORE: Tarjetas de Indicadores Dinámicos */}
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-2xs">
            <p className="text-[11px] font-semibold text-slate-500">Total Registros</p>
            <p className="text-xl font-extrabold text-[#0b1c30] mt-0.5">
              {indicadoresHistorial.total}
            </p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-emerald-200/80 shadow-2xs">
            <p className="text-[11px] font-semibold text-emerald-700">Asistencias Puntuales</p>
            <p className="text-xl font-extrabold text-emerald-700 mt-0.5">
              {indicadoresHistorial.puntuales}
            </p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-amber-200/80 shadow-2xs">
            <p className="text-[11px] font-semibold text-amber-700">Retardos Menores</p>
            <p className="text-xl font-extrabold text-amber-700 mt-0.5">
              {indicadoresHistorial.retardosMenores}
            </p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-orange-200/80 shadow-2xs">
            <p className="text-[11px] font-semibold text-orange-700">Retardos Mayores</p>
            <p className="text-xl font-extrabold text-orange-700 mt-0.5">
              {indicadoresHistorial.retardosMayores}
            </p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-rose-200/80 shadow-2xs">
            <p className="text-[11px] font-semibold text-rose-700">Faltas (Inj. + Adm.)</p>
            <p className="text-xl font-extrabold text-rose-700 mt-0.5">
              {indicadoresHistorial.faltas}
            </p>
          </div>
          <div className="bg-white rounded-xl p-4 border border-indigo-200/80 shadow-2xs">
            <p className="text-[11px] font-semibold text-indigo-700">Omisiones de Checada</p>
            <p className="text-xl font-extrabold text-indigo-700 mt-0.5">
              {indicadoresHistorial.omisiones}
            </p>
          </div>
        </div>

        {/* Registros persistidos en Firestore + Filtros + Cierre de Corte */}
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-2xs overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex flex-col gap-3">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-extrabold text-[#0b1c30]">
                  Historial y Bandeja de Incidencias ({registrosGuardadosFiltrados.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Colección <code className="font-mono text-[#964900]">asistencias</code> •
                  Pendientes de revisión en vista:{' '}
                  <strong className="text-[#0b1c30]">{pendientesParaCorte.length}</strong>
                </p>
              </div>

              <button
                type="button"
                disabled={pendientesParaCorte.length === 0 || aprobandoCorte}
                onClick={() => setModalCorteAbierto(true)}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold shadow transition-all shrink-0"
              >
                <span className="material-symbols-outlined text-base">task_alt</span>
                <span>Aprobar Corte para Nómina ({pendientesParaCorte.length})</span>
              </button>
            </div>

            {/* Barra de Filtros */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5 pt-1">
              <input
                type="text"
                value={busquedaGuardados}
                onChange={(e) => setBusquedaGuardados(e.target.value)}
                placeholder="Buscar ID o nombre..."
                className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]/60 text-xs outline-none focus:border-[#964900]"
              />

              <select
                value={filtroSucursalGuardados}
                onChange={(e) => setFiltroSucursalGuardados(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]/60 text-xs font-semibold outline-none focus:border-[#964900]"
              >
                <option value="TODAS">Sucursal: Todas</option>
                <option value="SUC-CDMX">SUC-CDMX</option>
                <option value="SUC-TOL">SUC-TOL</option>
                <option value="SUC-MTY">SUC-MTY</option>
              </select>

              <input
                type="date"
                value={fechaInicio}
                onChange={(e) => setFechaInicio(e.target.value)}
                title="Fecha inicio"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]/60 text-xs outline-none focus:border-[#964900]"
              />

              <input
                type="date"
                value={fechaFin}
                onChange={(e) => setFechaFin(e.target.value)}
                title="Fecha fin"
                className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]/60 text-xs outline-none focus:border-[#964900]"
              />

              <select
                value={filtroTipoIncidencia}
                onChange={(e) => setFiltroTipoIncidencia(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]/60 text-xs font-semibold outline-none focus:border-[#964900]"
              >
                <option value="TODAS">Incidencia: Todas</option>
                {(Object.keys(INCIDENCIA_BADGE) as TipoIncidencia[]).map((tipo) => (
                  <option key={tipo} value={tipo}>
                    {INCIDENCIA_BADGE[tipo].label}
                  </option>
                ))}
              </select>

              <select
                value={filtroEstatusCorte}
                onChange={(e) => setFiltroEstatusCorte(e.target.value)}
                className="h-9 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]/60 text-xs font-semibold outline-none focus:border-[#964900]"
              >
                <option value="TODOS">Estatus: Todos</option>
                <option value="pendiente_revision">Pendiente revisión</option>
                <option value="aprobado_nomina">Aprobado nómina</option>
              </select>
            </div>

            {feedbackHistorial && (
              <div
                className={`p-3 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
                  feedbackHistorial.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : feedbackHistorial.type === 'error'
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-blue-50 border-blue-200 text-blue-800'
                }`}
              >
                <span className="material-symbols-outlined text-base">
                  {feedbackHistorial.type === 'success'
                    ? 'check_circle'
                    : feedbackHistorial.type === 'error'
                    ? 'error'
                    : 'info'}
                </span>
                <span>{feedbackHistorial.text}</span>
              </div>
            )}
          </div>

          <div className="overflow-x-auto">
            {loadingRegistros ? (
              <div className="p-8 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <span className="material-symbols-outlined text-base animate-spin text-[#964900]">
                  sync
                </span>
                Cargando asistencias...
              </div>
            ) : registrosGuardadosFiltrados.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No hay registros de asistencias que coincidan con los filtros seleccionados.
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#f8f9ff] border-b border-slate-200 text-[11px] font-bold text-slate-500 uppercase">
                    <th className="py-3 px-3">Colaborador</th>
                    <th className="py-3 px-3">Sucursal</th>
                    <th className="py-3 px-3">Fecha</th>
                    <th className="py-3 px-3">Horario</th>
                    <th className="py-3 px-3">Retardo</th>
                    <th className="py-3 px-3">Incidencia</th>
                    <th className="py-3 px-3">Estatus Corte</th>
                    <th className="py-3 px-3 text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {registrosGuardadosFiltrados.slice(0, 100).map((reg) => {
                    const badge = INCIDENCIA_BADGE[reg.tipo_incidencia];
                    const esIncidenciaJustificable =
                      reg.tipo_incidencia !== 'ASISTENCIA_PUNTUAL' &&
                      reg.estatus_corte === 'pendiente_revision';

                    return (
                      <tr key={reg.id} className="hover:bg-slate-50/70">
                        <td className="py-2.5 px-3">
                          <div className="font-bold text-[#0b1c30]">{reg.numero_colaborador}</div>
                          <div className="text-[11px] text-slate-500">{reg.nombre_completo}</div>
                        </td>
                        <td className="py-2.5 px-3 font-semibold">{reg.id_sucursal}</td>
                        <td className="py-2.5 px-3 font-mono">{reg.fecha}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px]">
                          Prog: {reg.hora_entrada_programada} • Ent:{' '}
                          {reg.hora_entrada_real || '—'} • Sal: {reg.hora_salida_real || '—'}
                        </td>
                        <td className="py-2.5 px-3 font-mono">{reg.minutos_retardo} min</td>
                        <td className="py-2.5 px-3">
                          <div className="flex flex-col gap-1 items-start">
                            {badge ? (
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md border text-[11px] font-bold ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            ) : (
                              reg.tipo_incidencia
                            )}
                            {reg.descuento_prenomina && (
                              <span className="text-[10px] font-bold text-red-600">
                                • Descuento prenómina
                              </span>
                            )}
                            {reg.justificada && reg.justificacion && (
                              <span
                                title={reg.justificacion.motivo}
                                className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-bold text-emerald-800"
                              >
                                <span className="material-symbols-outlined text-[12px]">
                                  verified
                                </span>
                                {reg.justificacion.tipo}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              reg.estatus_corte === 'aprobado_nomina'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-amber-50 text-amber-800 border border-amber-200'
                            }`}
                          >
                            {reg.estatus_corte === 'aprobado_nomina'
                              ? 'Aprobado Nómina'
                              : 'Pendiente Revisión'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {esIncidenciaJustificable ? (
                            <button
                              type="button"
                              onClick={() => abrirModalJustificacion(reg)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#ffdcc7]/60 hover:bg-[#964900] text-[#964900] hover:text-white text-[11px] font-bold transition-colors"
                            >
                              <span className="material-symbols-outlined text-[14px]">
                                edit_note
                              </span>
                              <span>{reg.justificada ? 'Editar Just.' : 'Justificar'}</span>
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* MODAL DE JUSTIFICACIÓN */}
      {registroAJustificar && (
        <div className="fixed inset-0 z-50 bg-[#0b1c30]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="px-2 py-0.5 rounded bg-[#ffdcc7]/60 text-[#964900] text-[10px] font-bold uppercase">
                  Justificación de Incidencia
                </span>
                <h3 className="text-base font-extrabold text-[#0b1c30] mt-1">
                  {registroAJustificar.numero_colaborador} • {registroAJustificar.nombre_completo}
                </h3>
                <p className="text-xs text-slate-500">
                  Fecha: <strong className="font-mono">{registroAJustificar.fecha}</strong> •{' '}
                  {INCIDENCIA_BADGE[registroAJustificar.tipo_incidencia]?.label}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRegistroAJustificar(null)}
                className="text-slate-400 hover:text-slate-600"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>

            <form onSubmit={handleGuardarJustificacion} className="flex flex-col gap-3.5">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-[#0b1c30]" htmlFor="tipo-justificacion">
                  Tipo de justificación
                </label>
                <select
                  id="tipo-justificacion"
                  value={tipoJustificacion}
                  onChange={(e) => setTipoJustificacion(e.target.value as TipoJustificacion)}
                  className="h-10 px-3 rounded-lg border border-slate-200 bg-[#f8f9ff]/60 text-xs font-semibold outline-none focus:border-[#964900]"
                >
                  {TIPOS_JUSTIFICACION.map((tipo) => (
                    <option key={tipo} value={tipo}>
                      {tipo}
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-500">
                  {tipoJustificacion === 'Permiso sin goce de sueldo'
                    ? 'Mantiene el descuento en prenómina (descuento_prenomina: true) con motivo aprobado.'
                    : 'Elimina el descuento en prenómina (descuento_prenomina: false) y recalcula la acumulación de 3 retardos menores.'}
                </p>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-bold text-[#0b1c30]" htmlFor="motivo-justificacion">
                  Motivo / Observaciones <span className="text-red-600">*</span>
                </label>
                <textarea
                  id="motivo-justificacion"
                  required
                  rows={3}
                  value={motivoJustificacion}
                  onChange={(e) => setMotivoJustificacion(e.target.value)}
                  placeholder="Describe el motivo o folio de incapacidad/permiso..."
                  className="p-3 rounded-lg border border-slate-200 bg-[#f8f9ff]/60 text-xs outline-none focus:border-[#964900] resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRegistroAJustificar(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={guardandoJustificacion || !motivoJustificacion.trim()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#964900] hover:bg-[#723600] disabled:opacity-50 text-white text-xs font-bold shadow"
                >
                  <span
                    className={`material-symbols-outlined text-base ${
                      guardandoJustificacion ? 'animate-spin' : ''
                    }`}
                  >
                    {guardandoJustificacion ? 'sync' : 'save'}
                  </span>
                  <span>{guardandoJustificacion ? 'Guardando...' : 'Guardar Justificación'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMACIÓN DE CIERRE DE CORTE PARA NÓMINA */}
      {modalCorteAbierto && (
        <div className="fixed inset-0 z-50 bg-[#0b1c30]/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 flex flex-col gap-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-xl">task_alt</span>
              </div>
              <div>
                <h3 className="text-base font-extrabold text-[#0b1c30]">
                  Confirmar Cierre de Corte para Nómina
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Se actualizarán <strong>{pendientesParaCorte.length} registro(s)</strong>{' '}
                  visibles de <code className="font-mono">pendiente_revision</code> a{' '}
                  <code className="font-mono text-emerald-700">aprobado_nomina</code>
                  {filtroSucursalGuardados !== 'TODAS'
                    ? ` para la sucursal ${filtroSucursalGuardados}`
                    : ' (todas las sucursales filtradas)'}
                  {fechaInicio || fechaFin
                    ? ` en el rango ${fechaInicio || '...'} a ${fechaFin || '...'}`
                    : ''}
                  . Una vez aprobados, ya no podrán justificarse desde esta bandeja.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={aprobandoCorte}
                onClick={() => setModalCorteAbierto(false)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={aprobandoCorte}
                onClick={handleAprobarCorteNomina}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold shadow"
              >
                <span
                  className={`material-symbols-outlined text-base ${
                    aprobandoCorte ? 'animate-spin' : ''
                  }`}
                >
                  {aprobandoCorte ? 'sync' : 'check_circle'}
                </span>
                <span>{aprobandoCorte ? 'Aprobando...' : 'Confirmar y Aprobar Corte'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
