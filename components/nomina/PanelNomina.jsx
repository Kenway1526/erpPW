'use client';

import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';

import { auth, db } from '@/lib/firebaseConfig';
import { obtenerIncidencias } from '@/lib/incidencias';
import { descargarLayoutCSV } from '@/lib/layoutBancario';
import {
  CONFIG_NOMINA,
  calcularRecibo,
  clabeValida,
  periodoActual,
  periodoDesdeId,
  redondear,
} from '@/lib/nominaCalculo';
import HistorialNomina from '@/components/nomina/HistorialNomina';
import SelectorPeriodo from '@/components/nomina/SelectorPeriodo';
import TablaNomina from '@/components/nomina/TablaNomina';

const traducirError = (codigo) => {
  switch (codigo) {
    case 'periodo-cerrado':
      return 'Este periodo ya fue cerrado; no se puede volver a cerrar.';
    case 'sin-colaboradores':
      return 'No hay colaboradores activos para cerrar el periodo.';
    case 'sin-sesion':
      return 'Tu sesión expiró. Vuelve a iniciar sesión.';
    case 'permission-denied':
      return 'No tienes permisos para esta operación de nómina.';
    case 'unavailable':
      return 'Sin conexión con la base de datos. Revisa tu internet.';
    default:
      return 'No se pudo completar la operación de nómina. Intenta de nuevo.';
  }
};

const capturaPorDefecto = {
  diasLaborados: CONFIG_NOMINA.DIAS_QUINCENA,
  faltas: 0,
  percepciones: 0,
};

const formatoFecha = (ts) => (ts?.toDate ? ts.toDate().toLocaleString('es-MX') : '—');

export default function PanelNomina() {
  const [periodo, setPeriodo] = useState(() => periodoActual());
  const [sucursal, setSucursal] = useState('SUC-CDMX');

  // Cada lectura guarda la clave a la que pertenece para saber si sigue vigente.
  const [lectura, setLectura] = useState({ sucursal: null, colaboradores: [], error: null });
  const [cierre, setCierre] = useState({ clave: null, nomina: null, error: null });
  const [capturas, setCapturas] = useState({ clave: null, valores: {} });
  const [cerrando, setCerrando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  const clave = `${periodo.id}_${sucursal}`;
  const cargando = lectura.sucursal !== sucursal || cierre.clave !== clave;
  const nominaCerrada = cierre.clave === clave ? cierre.nomina : null;

  // Colaboradores de la sucursal en tiempo real; las bajas lógicas se excluyen aquí
  // porque un filtro de Firestore sobre "activo" omitiría documentos sin ese campo.
  useEffect(() => {
    const q = query(collection(db, 'usuarios'), where('id_sucursal', '==', sucursal));
    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const activos = snapshot.docs
          .map((d) => ({ uid: d.id, ...d.data() }))
          .filter((c) => c.activo !== false)
          .sort((a, b) => (a.numero_colaborador || '').localeCompare(b.numero_colaborador || ''));
        setLectura({ sucursal, colaboradores: activos, error: null });
      },
      (err) => {
        console.warn('Error al leer colaboradores para nómina:', err.code);
        setLectura({ sucursal, colaboradores: [], error: traducirError(err.code) });
      }
    );
    return () => unsubscribe();
  }, [sucursal]);

  // Documento del periodo: si existe, el periodo está cerrado y se muestra en solo lectura.
  useEffect(() => {
    const unsubscribe = onSnapshot(
      doc(db, 'nominas', clave),
      (snap) => {
        setCierre({
          clave,
          nomina: snap.exists() ? snap.data({ serverTimestamps: 'estimate' }) : null,
          error: null,
        });
      },
      (err) => {
        console.warn('Error al leer el periodo de nómina:', err.code);
        setCierre({ clave, nomina: null, error: traducirError(err.code) });
      }
    );
    return () => unsubscribe();
  }, [clave]);

  // Precarga de incidencias del Módulo 3; lo capturado a mano tiene prioridad.
  useEffect(() => {
    let vigente = true;
    obtenerIncidencias(periodo.id, sucursal)
      .then((incidencias) => {
        if (!vigente) return;
        setCapturas((prev) => ({
          clave,
          valores: { ...incidencias, ...(prev.clave === clave ? prev.valores : {}) },
        }));
      })
      .catch((err) => console.warn('Error al obtener incidencias:', err?.code || err));
    return () => {
      vigente = false;
    };
  }, [clave, periodo.id, sucursal]);

  const valoresCaptura = capturas.clave === clave ? capturas.valores : {};

  const filasEnCaptura = lectura.colaboradores.map((c) => {
    const captura = { ...capturaPorDefecto, ...valoresCaptura[c.uid] };
    return {
      uid: c.uid,
      numero: c.numero_colaborador || '',
      nombre: c.nombre_completo || '',
      clabe: c.clabe || '',
      clabeOk: clabeValida(c.clabe),
      captura,
      recibo: calcularRecibo(c, captura),
    };
  });

  // En un periodo cerrado se muestran los recibos guardados, no los datos actuales.
  const filas = nominaCerrada
    ? (nominaCerrada.recibos || []).map((r) => ({
        uid: r.uid,
        numero: r.numero_colaborador,
        nombre: r.nombre,
        clabe: r.clabe,
        clabeOk: r.clabe_valida,
        captura: {},
        recibo: r,
      }))
    : filasEnCaptura;

  const dispersables = filas.filter((f) => f.clabeOk);
  const totales = {
    colaboradores: filas.length,
    sinClabe: filas.length - dispersables.length,
    neto: redondear(dispersables.reduce((suma, f) => suma + f.recibo.neto, 0)),
  };

  const cambiarCaptura = (uid, campo, valor) => {
    let limpio = valor;
    if (valor !== '') {
      const n = Math.max(0, Number(valor) || 0);
      limpio = campo === 'percepciones' ? n : Math.min(Math.floor(n), CONFIG_NOMINA.DIAS_QUINCENA);
    }
    setCapturas((prev) => {
      const valores = prev.clave === clave ? prev.valores : {};
      return {
        clave,
        valores: { ...valores, [uid]: { ...capturaPorDefecto, ...valores[uid], [campo]: limpio } },
      };
    });
  };

  const cambiarPeriodo = (nuevo) => {
    setMensaje(null);
    setPeriodo(nuevo);
  };

  const cambiarSucursal = (nueva) => {
    setMensaje(null);
    setSucursal(nueva);
  };

  const cerrarPeriodo = async () => {
    const confirmado = window.confirm(
      `¿Cerrar el periodo ${periodo.id} de ${sucursal}?\n\n` +
        `Se guardarán ${filas.length} recibos y no se podrá modificar después.`
    );
    if (!confirmado) return;

    setCerrando(true);
    setMensaje(null);
    try {
      const uid = auth.currentUser?.uid;
      if (!uid) throw { code: 'sin-sesion' };
      if (filas.length === 0) throw { code: 'sin-colaboradores' };

      const recibos = filas.map((f) => ({
        uid: f.uid,
        numero_colaborador: f.numero,
        nombre: f.nombre,
        clabe: f.clabe,
        clabe_valida: f.clabeOk,
        ...f.recibo,
      }));

      // La transacción garantiza que nadie más haya cerrado el mismo periodo antes.
      await runTransaction(db, async (transaction) => {
        const ref = doc(db, 'nominas', clave);
        const snap = await transaction.get(ref);
        if (snap.exists()) throw { code: 'periodo-cerrado' };

        transaction.set(ref, {
          periodo: periodo.id,
          sucursal,
          fecha_cierre: serverTimestamp(),
          cerrado_por: uid,
          total: totales.neto,
          num_recibos: recibos.length,
          estado: 'cerrado',
          recibos,
        });
      });

      setMensaje({ tipo: 'exito', texto: `Periodo ${periodo.id} cerrado correctamente.` });
    } catch (error) {
      console.warn('Error al cerrar periodo:', error.code || error);
      setMensaje({ tipo: 'error', texto: traducirError(error.code) });
    } finally {
      setCerrando(false);
    }
  };

  const errorLectura = lectura.error || cierre.error;

  return (
    <div className="flex flex-col gap-6">
      <SelectorPeriodo
        periodo={periodo}
        sucursal={sucursal}
        onPeriodoChange={cambiarPeriodo}
        onSucursalChange={cambiarSucursal}
      />

      {mensaje && (
        <div
          className={`p-3 rounded-lg text-sm border ${
            mensaje.tipo === 'exito'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
              : 'bg-red-50 border-red-200 text-red-700'
          }`}
        >
          {mensaje.texto}
        </div>
      )}

      {cargando ? (
        <p className="text-sm text-slate-500">Cargando nómina del periodo...</p>
      ) : errorLectura ? (
        <div className="p-3 rounded-lg text-sm border bg-red-50 border-red-200 text-red-700">
          {errorLectura}
        </div>
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-white border border-slate-200">
            {nominaCerrada ? (
              <p className="text-sm text-slate-700 flex items-center gap-2">
                <span className="material-symbols-outlined text-emerald-600">lock</span>
                <span>
                  <span className="font-bold">Periodo cerrado</span> el {formatoFecha(nominaCerrada.fecha_cierre)}.
                  Solo lectura.
                </span>
              </p>
            ) : (
              <p className="text-sm text-slate-700 flex items-center gap-2">
                <span className="material-symbols-outlined text-[#964900]">edit_note</span>
                <span>
                  <span className="font-bold">Periodo abierto.</span> Captura días, faltas y percepciones antes
                  de cerrar.
                </span>
              </p>
            )}

            {nominaCerrada ? (
              <button
                type="button"
                onClick={() => descargarLayoutCSV(nominaCerrada)}
                className="h-10 px-4 rounded-lg bg-[#0b1c30] text-white text-sm font-bold flex items-center gap-2"
              >
                <span className="material-symbols-outlined text-base">download</span>
                Descargar layout bancario
              </button>
            ) : (
              <button
                type="button"
                onClick={cerrarPeriodo}
                disabled={cerrando || filas.length === 0}
                className="h-10 px-4 rounded-lg bg-[#964900] text-white text-sm font-bold flex items-center gap-2 disabled:opacity-60"
              >
                <span className="material-symbols-outlined text-base">lock</span>
                {cerrando ? 'Cerrando...' : 'Cerrar periodo'}
              </button>
            )}
          </div>

          <TablaNomina
            filas={filas}
            totales={totales}
            editable={!nominaCerrada}
            onCambioCaptura={cambiarCaptura}
          />
        </>
      )}

      <HistorialNomina
        sucursal={sucursal}
        periodoId={periodo.id}
        onSeleccionar={(id) => cambiarPeriodo(periodoDesdeId(id))}
      />
    </div>
  );
}
