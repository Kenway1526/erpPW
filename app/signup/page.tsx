'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '@/lib/firebaseConfig';

export default function SignUpPage() {
  const router = useRouter();

  const [showPassword, setShowPassword] = useState(false);
  const [nombreCompleto, setNombreCompleto] = useState('');
  const [numeroColaborador, setNumeroColaborador] = useState('');
  const [sucursal, setSucursal] = useState('SUC-CDMX');
  const [rol, setRol] = useState<'COLABORADOR' | 'RH' | 'ADMIN'>('COLABORADOR');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleSignUpSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMsg('');

    try {
      // 1. Crear usuario en Firebase Authentication
      const userCredential = await createUserWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      const user = userCredential.user;

      // 2. Actualizar nombre visible en el perfil de Auth
      await updateProfile(user, {
        displayName: nombreCompleto.trim(),
      });

      // 3. Guardar ficha operativa del usuario en Firestore
      await setDoc(doc(db, 'usuarios', user.uid), {
        uid: user.uid,
        nombre_completo: nombreCompleto.trim(),
        numero_colaborador: numeroColaborador.trim().toUpperCase(),
        email: email.trim().toLowerCase(),
        id_sucursal: sucursal,
        rol: rol,
        activo: true,
        fecha_registro: serverTimestamp(),
      });

      setIsSubmitting(false);
      setSubmitSuccess(true);

      setTimeout(() => {
        router.push('/login');
      }, 1000);
    } catch (error: any) {
      setIsSubmitting(false);
      switch (error?.code) {
        case 'auth/email-already-in-use':
          setErrorMsg('Este correo corporativo ya se encuentra registrado.');
          break;
        case 'auth/invalid-email':
          setErrorMsg('El formato del correo electrónico no es válido.');
          break;
        case 'auth/weak-password':
          setErrorMsg('La contraseña debe contener al menos 6 caracteres.');
          break;
        default:
          setErrorMsg('Error al registrar la cuenta. Verifica tu configuración de Firebase.');
      }
    }
  };

  return (
    <div className="bg-[#f8f9ff] text-[#0b1c30] min-h-screen flex flex-col justify-between font-sans">
      {/* Header Superior */}
      <header className="fixed top-0 w-full z-50 bg-[#f8f9ff]/80 backdrop-blur-xl shadow-xs border-b border-slate-200/60">
        <div className="h-16 max-w-7xl mx-auto px-6 md:px-8 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              alt="Kore HR Logo"
              className="h-8 w-8 object-contain rounded"
              src="https://lh3.googleusercontent.com/aida/AEtjO1V-yB5nRnhbMHu4KeYbCRL_cioco1StOBj8VD8da-JYJBjWn2gY6oB4thzlUSLdjAlGWLREe15FF8F6u-f7cVRtQ-ebREQ5w9tQ9mPjDPq96QtqSqavWS_pHYyrBoIQYm14IYF4gUGziAweUFXbNPjlYDTV-eis-CMH0E3-PYvtCBY0toyTgX3wpzTj_x5aksOD1Q-QsR42N2jRCXlVLd9-qOcDJ1FIdZuoYueTLeFv0Iml1TJ_nXWDOq8"
            />
            <div className="flex flex-col leading-tight">
              <span className="font-extrabold text-lg tracking-tight text-[#0b1c30]">
                Kore HR
              </span>
              <span className="text-[10px] text-[#964900] uppercase tracking-wider font-bold">
                ENTERPRISE ERP
              </span>
            </div>
          </div>
          <div className="flex items-center gap-4">
            <Link
              className="text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors"
              href="/"
            >
              Volver al Portal
            </Link>
            <div className="w-8 h-8 rounded-full bg-[#964900] flex items-center justify-center text-white shadow-sm">
              <span className="material-symbols-outlined text-[18px]">person_add</span>
            </div>
          </div>
        </div>
      </header>

      {/* Tarjeta Central de Sign Up */}
      <main className="w-full pt-24 pb-10 flex-1 flex flex-col justify-center items-center px-4 sm:px-6">
        <div className="max-w-[480px] w-full bg-white rounded-2xl p-8 sm:p-10 shadow-xl shadow-slate-200/50 flex flex-col gap-5 border border-slate-100">
          
          {/* Header de Tarjeta */}
          <div className="flex flex-col items-center text-center gap-1.5">
            <div className="w-12 h-12 rounded-xl bg-[#ffdcc7]/50 flex items-center justify-center text-[#964900] mb-1">
              <span className="material-symbols-outlined text-[26px]">person_add</span>
            </div>
            <h1 className="text-2xl font-bold text-[#0b1c30] tracking-tight">
              Crear Cuenta
            </h1>
            <p className="text-sm text-slate-500">
              Alta de Colaborador en el Portal de Nómina y RRHH
            </p>
          </div>

          {/* Alerta de Error */}
          {errorMsg && (
            <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs font-semibold flex items-center gap-2">
              <span className="material-symbols-outlined text-[16px]">error</span>
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Formulario */}
          <form className="flex flex-col gap-3.5" onSubmit={handleSignUpSubmit}>
            {/* Campo Nombre Completo */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-[#0b1c30]" htmlFor="full-name">
                Nombre completo
              </label>
              <div className="relative flex items-center">
                <span className="material-symbols-outlined absolute left-3.5 text-slate-400 text-[18px] pointer-events-none">
                  person
                </span>
                <input
                  className="w-full h-11 pl-10 pr-4 bg-[#f8f9ff]/60 focus:bg-white rounded-lg text-slate-800 text-sm outline-none transition-all border border-slate-200 focus:border-[#964900] focus:ring-1 focus:ring-[#964900]"
                  id="full-name"
                  placeholder="Ej. Carolina Méndez López"
                  required
                  type="text"
                  value={nombreCompleto}
                  onChange={(e) => setNombreCompleto(e.target.value)}
                />
              </div>
            </div>

            {/* Fila 2 Columnas: ID Empleado y Sucursal */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#0b1c30]" htmlFor="emp-id">
                  ID de empleado
                </label>
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined absolute left-3.5 text-slate-400 text-[18px] pointer-events-none">
                    badge
                  </span>
                  <input
                    className="w-full h-11 pl-10 pr-3 bg-[#f8f9ff]/60 focus:bg-white rounded-lg text-slate-800 text-sm outline-none transition-all border border-slate-200 focus:border-[#964900] focus:ring-1 focus:ring-[#964900] uppercase"
                    id="emp-id"
                    placeholder="EMP-8492"
                    required
                    type="text"
                    value={numeroColaborador}
                    onChange={(e) => setNumeroColaborador(e.target.value)}
                  />
                </div>
              </div>

              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#0b1c30]" htmlFor="sucursal">
                  Sucursal
                </label>
                <div className="relative flex items-center">
                  <span className="material-symbols-outlined absolute left-3.5 text-slate-400 text-[18px] pointer-events-none">
                    apartment
                  </span>
                  <select
                    className="w-full h-11 pl-10 pr-3 bg-[#f8f9ff]/60 focus:bg-white rounded-lg text-slate-800 text-sm outline-none transition-all border border-slate-200 focus:border-[#964900] focus:ring-1 focus:ring-[#964900]"
                    id="sucursal"
                    value={sucursal}
                    onChange={(e) => setSucursal(e.target.value)}
                  >
                    <option value="SUC-CDMX">Matriz CDMX</option>
                    <option value="SUC-TOL">Planta Toluca</option>
                    <option value="SUC-MTY">Sucursal MTY</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Campo Rol RBAC */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-[#0b1c30]" htmlFor="role">
                Rol operativo en el sistema
              </label>
              <div className="relative flex items-center">
                <span className="material-symbols-outlined absolute left-3.5 text-slate-400 text-[18px] pointer-events-none">
                  admin_panel_settings
                </span>
                <select
                  className="w-full h-11 pl-10 pr-4 bg-[#f8f9ff]/60 focus:bg-white rounded-lg text-slate-800 text-sm outline-none transition-all border border-slate-200 focus:border-[#964900] focus:ring-1 focus:ring-[#964900]"
                  id="role"
                  value={rol}
                  onChange={(e) => setRol(e.target.value as 'COLABORADOR' | 'RH' | 'ADMIN')}
                >
                  <option value="COLABORADOR">Colaborador (Portal &amp; Expediente)</option>
                  <option value="RH">Recursos Humanos (Nómina &amp; Asistencias)</option>
                  <option value="ADMIN">Administrador Global ERP</option>
                </select>
              </div>
            </div>

            {/* Campo Correo Corporativo */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-[#0b1c30]" htmlFor="email">
                Correo corporativo
              </label>
              <div className="relative flex items-center">
                <span className="material-symbols-outlined absolute left-3.5 text-slate-400 text-[18px] pointer-events-none">
                  alternate_email
                </span>
                <input
                  className="w-full h-11 pl-10 pr-4 bg-[#f8f9ff]/60 focus:bg-white rounded-lg text-slate-800 text-sm outline-none transition-all border border-slate-200 focus:border-[#964900] focus:ring-1 focus:ring-[#964900]"
                  id="email"
                  placeholder="usuario@empresa.com"
                  required
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>
            </div>

            {/* Campo Contraseña */}
            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-[#0b1c30]" htmlFor="password">
                Contraseña de acceso
              </label>
              <div className="relative flex items-center">
                <span className="material-symbols-outlined absolute left-3.5 text-slate-400 text-[18px] pointer-events-none">
                  lock
                </span>
                <input
                  className="w-full h-11 pl-10 pr-10 bg-[#f8f9ff]/60 focus:bg-white rounded-lg text-slate-800 text-sm outline-none transition-all border border-slate-200 focus:border-[#964900] focus:ring-1 focus:ring-[#964900]"
                  id="password"
                  minLength={6}
                  placeholder="Mínimo 6 caracteres"
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
                <button
                  aria-label="Alternar visibilidad"
                  className="absolute right-3 text-slate-400 hover:text-slate-600 transition-colors"
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {showPassword ? 'visibility_off' : 'visibility'}
                  </span>
                </button>
              </div>
            </div>

            {/* Botón Principal */}
            <button
              className="w-full h-11 bg-[#964900] hover:bg-[#723600] text-white rounded-lg text-sm font-bold flex items-center justify-center gap-2 shadow-md hover:shadow-lg transition-all mt-2 disabled:opacity-70"
              disabled={isSubmitting}
              type="submit"
            >
              {isSubmitting ? (
                <>
                  <span className="material-symbols-outlined text-[18px] animate-spin">
                    sync
                  </span>
                  <span>Creando Cuenta...</span>
                </>
              ) : submitSuccess ? (
                <>
                  <span className="material-symbols-outlined text-[18px]">
                    check_circle
                  </span>
                  <span>Cuenta Registrada</span>
                </>
              ) : (
                <>
                  <span>Completar Registro</span>
                  <span className="material-symbols-outlined text-[18px]">
                    arrow_forward
                  </span>
                </>
              )}
            </button>
          </form>

          {/* Enlace hacia Login */}
          <p className="text-center text-xs text-slate-500">
            ¿Ya tienes una cuenta activa?
            <Link
              className="ml-1 font-bold text-[#964900] hover:text-[#592900] transition-colors"
              href="/login"
            >
              Iniciar Sesión
            </Link>
          </p>
        </div>
      </main>

      {/* Footer Inferior */}
      <footer className="w-full bg-[#eff4ff]/60 py-4 border-t border-slate-200/50">
        <div className="max-w-7xl mx-auto px-6 md:px-8 flex flex-col md:flex-row items-center justify-between gap-3 text-xs text-slate-600">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="px-3 py-1 bg-[#dce9ff] text-slate-800 rounded-full font-semibold flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px] text-[#964900]">verified_user</span>
              CFDI 4.0 Certificado
            </span>
            <span className="px-3 py-1 bg-[#dce9ff] text-slate-800 rounded-full font-semibold flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px] text-[#626200]">gavel</span>
              NOM-151
            </span>
            <span className="px-3 py-1 bg-[#dce9ff] text-slate-800 rounded-full font-semibold flex items-center gap-1">
              <span className="material-symbols-outlined text-[14px] text-[#964900]">lock</span>
              SSL 256-Bit
            </span>
          </div>
          <div className="flex items-center gap-2 text-slate-500">
            <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
            <span>Entorno Seguro Transaccional © 2026 Kore HR Technologies. Todos los derechos reservados.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}