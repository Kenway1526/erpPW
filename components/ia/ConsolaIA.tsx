'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebaseConfig';

interface MensajeChat {
  id: string;
  rol: 'user' | 'assistant';
  texto: string;
  hora: string;
  fuente?: string;
}

const PROMPTS_SUGERIDOS = [
  'Dame un resumen ejecutivo general de la empresa',
  'Desglosa la plantilla activa y costo quincenal por sucursal',
  '¿Qué colaboradores tienen documentos pendientes o faltantes en su expediente?',
  'Muéstrame el reporte de incidencias y retardos registrados',
];

export default function ConsolaIA() {
  const [usuarios, setUsuarios] = useState<any[]>([]);
  const [expedientes, setExpedientes] = useState<Record<string, any>>({});
  const [incidencias, setIncidencias] = useState<any[]>([]);
  const [mensajes, setMensajes] = useState<MensajeChat[]>([
    {
      id: 'bienvenida',
      rol: 'assistant',
      texto:
        'Hola. Soy **Kore AI**, conectado en tiempo real a las colecciones de Personal, Expedientes, Asistencias y Nómina. ¿Qué indicador operativo deseas consultar?',
      hora: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [input, setInput] = useState('');
  const [cargando, setCargando] = useState(false);
  const finChatRef = useRef<HTMLDivElement | null>(null);

  // Suscripción en tiempo real a Firestore para alimentar el contexto de la IA
  useEffect(() => {
    const unsubUsers = onSnapshot(
      collection(db, 'usuarios'),
      (snap) => setUsuarios(snap.docs.map((d) => ({ uid: d.id, ...d.data() }))),
      (err) => console.warn('Sin lectura en usuarios:', err.code)
    );

    const unsubExp = onSnapshot(
      collection(db, 'expedientes'),
      (snap) => {
        const mapa: Record<string, any> = {};
        snap.docs.forEach((d) => {
          mapa[d.id] = d.data();
        });
        setExpedientes(mapa);
      },
      (err) => console.warn('Sin lectura en expedientes:', err.code)
    );

    const unsubInc = onSnapshot(
      collection(db, 'incidencias'),
      (snap) => setIncidencias(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.warn('Sin lectura en incidencias:', err.code)
    );

    return () => {
      unsubUsers();
      unsubExp();
      unsubInc();
    };
  }, []);

  // Construir métricas agregadas limpias para enviar al endpoint
  const contextoERP = useMemo(() => {
    const activosList = usuarios.filter((u) => u.activo !== false);
    const bajasCount = usuarios.length - activosList.length;

    const porSucursal: Record<string, { activos: number; costoDiario: number }> = {
      'SUC-CDMX': { activos: 0, costoDiario: 0 },
      'SUC-TOL': { activos: 0, costoDiario: 0 },
      'SUC-MTY': { activos: 0, costoDiario: 0 },
    };

    const docsRequeridos = ['ine', 'curp', 'csf', 'domicilio'];
    let expedientesCompletos = 0;
    const expedientesIncompletos: Array<{ numero: string; nombre: string; faltantes: string[] }> = [];

    activosList.forEach((u) => {
      const suc = u.id_sucursal || 'SUC-CDMX';
      if (!porSucursal[suc]) porSucursal[suc] = { activos: 0, costoDiario: 0 };
      porSucursal[suc].activos += 1;
      porSucursal[suc].costoDiario += Number(u.salario_diario) || 0;

      const expDoc = expedientes[u.uid]?.documentos || {};
      const faltantes = docsRequeridos.filter((k) => expDoc[k]?.estatus !== 'APROBADO');

      if (faltantes.length === 0) {
        expedientesCompletos += 1;
      } else {
        expedientesIncompletos.push({
          numero: u.numero_colaborador || 'S/N',
          nombre: u.nombre_completo || 'Sin nombre',
          faltantes: faltantes.map((f) => f.toUpperCase()),
        });
      }
    });

    return {
      totalColaboradores: usuarios.length,
      activos: activosList.length,
      bajas: bajasCount,
      porSucursal,
      expedientesCompletos,
      expedientesIncompletos,
      totalIncidencias: incidencias.length,
      detalleIncidencias: incidencias.slice(0, 20).map((i) => ({
        numero: i.numero_colaborador || '',
        nombre: i.nombre_completo || '',
        tipo: i.tipo_incidencia || i.tipo || 'INCIDENCIA',
        fecha: i.fecha || '',
      })),
      ultimaNominaTotal: Object.values(porSucursal).reduce((a, b) => a + b.costoDiario * 15, 0),
    };
  }, [usuarios, expedientes, incidencias]);

  useEffect(() => {
    finChatRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mensajes, cargando]);

  const enviarConsulta = async (textoPregunta: string) => {
    const preguntaLimpia = textoPregunta.trim();
    if (!preguntaLimpia || cargando) return;

    const horaActual = new Date().toLocaleTimeString('es-MX', {
      hour: '2-digit',
      minute: '2-digit',
    });

    setMensajes((prev) => [
      ...prev,
      { id: `${Date.now()}_u`, rol: 'user', texto: preguntaLimpia, hora: horaActual },
    ]);
    setInput('');
    setCargando(true);

    try {
      const res = await fetch('/api/ia/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pregunta: preguntaLimpia, contexto: contextoERP }),
      });

      const data = await res.json();
      setMensajes((prev) => [
        ...prev,
        {
          id: `${Date.now()}_a`,
          rol: 'assistant',
          texto: data.respuesta || data.error || 'Sin respuesta.',
          hora: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }),
          fuente: data.fuente,
        },
      ]);
    } catch {
      setMensajes((prev) => [
        ...prev,
        {
          id: `${Date.now()}_err`,
          rol: 'assistant',
          texto: 'Error de conexión al consultar el motor analítico.',
          hora: new Date().toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setCargando(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Panel izquierdo: KPIs en vivo y prompts rápidos */}
      <div className="flex flex-col gap-4">
        <div className="bg-white rounded-2xl p-5 border border-slate-200 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-[#964900]">
              Contexto Vivo Firestore
            </span>
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="p-3 rounded-xl bg-[#f8f9ff] border border-slate-200/70">
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Activos
              </span>
              <span className="text-lg font-extrabold text-[#0b1c30]">
                {contextoERP.activos}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#f8f9ff] border border-slate-200/70">
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Exp. 100%
              </span>
              <span className="text-lg font-extrabold text-emerald-700">
                {contextoERP.expedientesCompletos}/{contextoERP.activos}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#f8f9ff] border border-slate-200/70">
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Incidencias
              </span>
              <span className="text-lg font-extrabold text-amber-700">
                {contextoERP.totalIncidencias}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#f8f9ff] border border-slate-200/70">
              <span className="block text-[10px] font-bold text-slate-400 uppercase">
                Nómina Est. 15d
              </span>
              <span className="text-sm font-extrabold text-[#0b1c30]">
                ${contextoERP.ultimaNominaTotal.toLocaleString('es-MX')}
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-slate-200 flex flex-col gap-2.5">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
            Consultas Rápidas
          </h3>
          {PROMPTS_SUGERIDOS.map((prompt, idx) => (
            <button
              key={idx}
              type="button"
              disabled={cargando}
              onClick={() => enviarConsulta(prompt)}
              className="text-left p-3 rounded-xl border border-slate-200/80 bg-[#f8f9ff]/60 hover:bg-[#ffdcc7]/30 hover:border-[#964900]/40 text-xs font-semibold text-[#0b1c30] transition-colors disabled:opacity-50"
            >
              {prompt}
            </button>
          ))}
        </div>
      </div>

      {/* Panel derecho: Consola de chat */}
      <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 flex flex-col h-[560px] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 bg-[#0b1c30] text-white flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="material-symbols-outlined text-[#ffdcc7]">smart_toy</span>
            <div>
              <h2 className="text-sm font-bold leading-tight">Asistente Analítico Kore AI</h2>
              <p className="text-[11px] text-slate-300">
                Auditoría operativa, sucursales y dispersión única
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMensajes([mensajes[0]])}
            className="text-[11px] font-semibold text-slate-300 hover:text-white px-2.5 py-1 rounded border border-white/15"
          >
            Limpiar chat
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 flex flex-col gap-4 bg-[#f8f9ff]/50">
          {mensajes.map((m) => (
            <div
              key={m.id}
              className={`flex flex-col max-w-[85%] ${
                m.rol === 'user' ? 'self-end items-end' : 'self-start items-start'
              }`}
            >
              <div
                className={`px-4 py-3 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                  m.rol === 'user'
                    ? 'bg-[#964900] text-white rounded-br-sm font-medium'
                    : 'bg-white border border-slate-200 text-slate-800 rounded-bl-sm shadow-2xs'
                }`}
              >
                {m.texto}
              </div>
              <span className="text-[10px] text-slate-400 mt-1 px-1">
                {m.hora} {m.fuente ? `• ${m.fuente}` : ''}
              </span>
            </div>
          ))}

          {cargando && (
            <div className="self-start bg-white border border-slate-200 px-4 py-2.5 rounded-2xl text-xs text-slate-500 font-semibold">
              Analizando colecciones de Firestore...
            </div>
          )}
          <div ref={finChatRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            enviarConsulta(input);
          }}
          className="p-3.5 border-t border-slate-200 bg-white flex gap-2"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ej. ¿Cuánto cuesta la nómina quincenal de SUC-CDMX?"
            className="flex-1 h-10 px-3.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:border-[#964900]"
          />
          <button
            type="submit"
            disabled={cargando || !input.trim()}
            className="h-10 px-5 rounded-xl bg-[#964900] hover:bg-[#7a3b00] text-white text-xs font-bold disabled:opacity-50 transition-colors"
          >
            Consultar
          </button>
        </form>
      </div>
    </div>
  );
}