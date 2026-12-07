'use client';

import React, { useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebaseConfig';
import CargaDocumentos, { PerfilUsuario } from '@/components/expediente/CargaDocumentos';
import ValidadorExpedientes from '@/components/expediente/ValidadorExpedientes';

export default function ExpedientePage() {
  const [perfil, setPerfil] = useState<PerfilUsuario | null>(null);
  const [cargando, setCargando] = useState<boolean>(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const snap = await getDoc(doc(db, 'usuarios', user.uid));
        if (snap.exists()) {
          setPerfil({ uid: user.uid, ...(snap.data() as Omit<PerfilUsuario, 'uid'>) });
        } else {
          setPerfil({
            uid: user.uid,
            nombre_completo: user.displayName || 'Colaborador',
            rol: 'COLABORADOR',
            id_sucursal: 'SUC-CDMX',
          });
        }
      }
      setCargando(false);
    });

    return () => unsub();
  }, []);

  if (cargando || !perfil) {
    return (
      <div className="p-8 text-center text-xs font-bold text-slate-500">
        Cargando expediente digital...
      </div>
    );
  }

  const esGestor = perfil.rol === 'ADMIN' || perfil.rol === 'RH';

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#0b1c30]">
          Expediente Digital y Cumplimiento NOM-151
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Resguardo documental con huella criptográfica SHA-256 y validación operativa.
        </p>
      </div>

      <CargaDocumentos perfilActual={perfil} />

      {esGestor && <ValidadorExpedientes />}
    </div>
  );
}