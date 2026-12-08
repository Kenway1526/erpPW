'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebaseConfig';
import ConsolaIA from '@/components/ia/ConsolaIA';

export default function ConsolaIAPage() {
  const router = useRouter();
  const [autorizado, setAutorizado] = useState<boolean>(false);
  const [cargando, setCargando] = useState<boolean>(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (!user) {
        router.replace('/login');
        return;
      }

      const snap = await getDoc(doc(db, 'usuarios', user.uid));
      const rol = snap.exists() ? snap.data().rol : 'COLABORADOR';

      if (rol !== 'ADMIN' && rol !== 'RH') {
        router.replace('/dashboard/expediente');
        return;
      }

      setAutorizado(true);
      setCargando(false);
    });

    return () => unsub();
  }, [router]);

  if (cargando || !autorizado) {
    return (
      <div className="p-8 text-center text-xs font-bold text-slate-500">
        Verificando permisos de Consola Analítica IA...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0b1c30]">
          Consola IA de Reportes Ejecutivos
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Consultas en lenguaje natural sobre plantilla, cumplimiento NOM-151, incidencias y nómina.
        </p>
      </div>

      <ConsolaIA />
    </div>
  );
}