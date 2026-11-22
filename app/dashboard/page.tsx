'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebaseConfig';

export default function DashboardHomePage() {
  const [userData, setUserData] = useState<any>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const snap = await getDoc(doc(db, 'usuarios', user.uid));
        if (snap.exists()) setUserData(snap.data());
      }
    });
    return () => unsub();
  }, []);

  const cards = [
    {
      title: 'Directorio de Personal',
      desc: 'Altas, bajas, sucursales, puestos y cuentas CLABE de dispersión.',
      href: '/dashboard/empleados',
      icon: 'groups',
      badge: 'Módulo 1',
      adminOnly: true,
    },
    {
      title: 'Expediente Digital',
      desc: 'Carga de documentos oficiales (INE, CURP, CSF) y validación SHA-256.',
      href: '/dashboard/expediente',
      icon: 'folder_shared',
      badge: 'Módulo 2',
      adminOnly: false,
    },
    {
      title: 'Motor de Asistencias',
      desc: 'Importación de layouts Excel del checador y cálculo de retardos.',
      href: '/dashboard/asistencias',
      icon: 'fact_check',
      badge: 'Módulo 3',
      adminOnly: true,
    },
    {
      title: 'Gestión de Nómina',
      desc: 'Cálculo quincenal, dispersión dividida (Trad + Mc) y deducciones.',
      href: '/dashboard/nomina',
      icon: 'payments',
      badge: 'Módulo 4',
      adminOnly: true,
    },
  ];

  const visibleCards = cards.filter(
    (c) => !c.adminOnly || userData?.rol === 'ADMIN' || userData?.rol === 'RH'
  );

  return (
    <div className="flex flex-col gap-6">
      {/* Encabezado */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <span className="px-2.5 py-1 bg-[#ffdcc7]/60 text-[#964900] text-[11px] font-bold rounded-full uppercase">
            Entorno Operativo Activo
          </span>
          <h1 className="text-2xl font-extrabold text-[#0b1c30] mt-2">
            Bienvenido, {userData?.nombre_completo || 'Cargando...'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Sucursal asignada: <strong className="text-slate-700">{userData?.id_sucursal}</strong> • Perfil:{' '}
            <strong className="text-[#964900]">{userData?.rol}</strong>
          </p>
        </div>

        {(userData?.rol === 'ADMIN' || userData?.rol === 'RH') && (
          <Link
            href="/dashboard/ia"
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#0b1c30] hover:bg-slate-800 text-white text-xs font-bold rounded-xl shadow transition-all self-start sm:self-center"
          >
            <span className="material-symbols-outlined text-base text-[#ffdcc7]">smart_toy</span>
            <span>Abrir Consola IA</span>
          </Link>
        )}
      </div>

      {/* Accesos Directos a los Módulos */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visibleCards.map((card) => (
          <Link
            key={card.href}
            href={card.href}
            className="group bg-white p-6 rounded-2xl border border-slate-200/80 hover:border-[#964900] shadow-2xs hover:shadow-md transition-all flex flex-col justify-between gap-4"
          >
            <div className="flex items-start justify-between">
              <div className="w-11 h-11 rounded-xl bg-[#ffdcc7]/50 text-[#964900] flex items-center justify-center group-hover:bg-[#964900] group-hover:text-white transition-colors">
                <span className="material-symbols-outlined text-2xl">{card.icon}</span>
              </div>
              <span className="px-2.5 py-0.5 bg-slate-100 text-slate-600 text-[11px] font-bold rounded-md">
                {card.badge}
              </span>
            </div>
            <div>
              <h2 className="text-base font-bold text-[#0b1c30] group-hover:text-[#964900] transition-colors">
                {card.title}
              </h2>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">{card.desc}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}