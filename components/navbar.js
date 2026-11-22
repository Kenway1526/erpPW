'use client';

import { useState, useRef, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebaseConfig'; // Ajusta esta ruta si tu archivo se llama firebaseConfig

export default function Navbar() {
  const router = useRouter();

  // Estados de menús desplegables
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const dropdownRef = useRef(null);
  const profileRef = useRef(null);

  // Estados de autenticación real con Firebase
  const [userProfile, setUserProfile] = useState(null);
  const [loadingAuth, setLoadingAuth] = useState(true);

  // Escuchar cambios de sesión en Firebase
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        try {
          const docRef = doc(db, 'usuarios', currentUser.uid);
          const docSnap = await getDoc(docRef);

          if (docSnap.exists()) {
            setUserProfile(docSnap.data());
          } else {
            setUserProfile({
              nombre_completo: currentUser.displayName || 'Colaborador',
              email: currentUser.email,
              rol: 'COLABORADOR',
              id_sucursal: 'SUC-CDMX',
            });
          }
        } catch (error) {
          console.error('Error al obtener ficha del usuario:', error);
        }
      } else {
        setUserProfile(null);
      }
      setLoadingAuth(false);
    });

    return () => unsubscribe();
  }, []);

  // Cerrar ambos desplegables al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setDropdownOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Función para cerrar sesión
  const handleLogout = async () => {
    try {
      await signOut(auth);
      setProfileMenuOpen(false);
      router.push('/login');
    } catch (error) {
      console.error('Error al cerrar sesión:', error);
    }
  };

  // Obtener iniciales del usuario (ej. "Carolina Méndez" -> "CM")
  const getInitials = (name) => {
    if (!name) return 'US';
    const parts = name.trim().split(' ');
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };

  return (
    <header className="sticky top-0 z-50 bg-[#f8f9ff]/90 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
        
        {/* LOGO DE LA MARCA */}
        <div className="flex items-center gap-3 shrink-0">
          <Link className="flex items-center gap-2 group" href="/">
            <img
              alt="Kore HR Logo"
              className="h-9 w-9 object-contain rounded border border-slate-200/60 shadow-2xs"
              src="https://lh3.googleusercontent.com/aida/AEtjO1V-yB5nRnhbMHu4KeYbCRL_cioco1StOBj8VD8da-JYJBjWn2gY6oB4thzlUSLdjAlGWLREe15FF8F6u-f7cVRtQ-ebREQ5w9tQ9mPjDPq96QtqSqavWS_pHYyrBoIQYm14IYF4gUGziAweUFXbNPjlYDTV-eis-CMH0E3-PYvtCBY0toyTgX3wpzTj_x5aksOD1Q-QsR42N2jRCXlVLd9-qOcDJ1FIdZuoYueTLeFv0Iml1TJ_nXWDOq8"
            />
            <div className="leading-tight">
              <span className="text-lg font-extrabold tracking-tight text-[#0b1c30] flex items-center">
                Kore<span className="text-[#964900] ml-0.5">HR</span>
                <span className="ml-1.5 px-1.5 py-0.5 bg-[#ffdcc7]/60 text-[#964900] text-[9px] font-bold uppercase rounded border border-[#964900]/20">
                  ERP
                </span>
              </span>
              <span className="text-[10px] text-slate-400 font-medium block">
                Portal Operativo Interno
              </span>
            </div>
          </Link>
        </div>

        {/* BARRA DE NAVEGACIÓN Y MENÚ DESPLEGABLE */}
        <nav className="flex items-center gap-1 text-xs md:text-sm font-semibold text-slate-600">
          
          {/* Módulos completos en Pantalla Grande (Desktop XL) */}
          <Link className="hidden xl:inline-block px-3 py-2 rounded-lg hover:text-[#964900] hover:bg-slate-100 transition-colors whitespace-nowrap" href="#modulos">
            Módulos Operativos
          </Link>
          <Link className="hidden xl:inline-block px-3 py-2 rounded-lg hover:text-[#964900] hover:bg-slate-100 transition-colors whitespace-nowrap" href="#tablero">
            Tablero en Vivo
          </Link>
          <Link className="hidden xl:inline-block px-3 py-2 rounded-lg hover:text-[#964900] hover:bg-slate-100 transition-colors whitespace-nowrap" href="#centros">
            Centros de Trabajo
          </Link>
          <Link className="hidden xl:flex px-3 py-2 rounded-lg text-[#964900] font-bold items-center gap-1 hover:bg-[#ffdcc7]/30 transition-colors whitespace-nowrap" href="#chatbot">
            <span className="material-symbols-outlined text-base">smart_toy</span>
            <span>Consola IA</span>
          </Link>
          <Link className="hidden xl:inline-block px-3 py-2 rounded-lg hover:text-[#964900] hover:bg-slate-100 transition-colors whitespace-nowrap" href="#auditoria">
            Auditoría &amp; NOM-151
          </Link>

          {/* BOTÓN DESPLEGABLE "NAVEGACIÓN" (Visible en pantallas medianas y chicas) */}
          <div className="relative xl:hidden" ref={dropdownRef}>
            <button
              type="button"
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="px-3 py-1.5 rounded-xl text-[#0b1c30] bg-slate-100 hover:bg-slate-200 border border-slate-200 font-bold flex items-center gap-1.5 text-xs transition-all shadow-2xs"
            >
              <span className="material-symbols-outlined text-base text-[#964900]">menu</span>
              <span>Navegación</span>
              <span className="material-symbols-outlined text-base text-slate-500">
                {dropdownOpen ? 'expand_less' : 'expand_more'}
              </span>
            </button>

            {/* MENÚ FLOTANTE */}
            {dropdownOpen && (
              <div className="absolute left-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 flex flex-col gap-0.5">
                <Link
                  onClick={() => setDropdownOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:text-[#964900] hover:bg-slate-50 transition-colors flex items-center gap-2"
                  href="#modulos"
                >
                  <span className="material-symbols-outlined text-base text-slate-400">widgets</span>
                  Módulos Operativos
                </Link>
                <Link
                  onClick={() => setDropdownOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:text-[#964900] hover:bg-slate-50 transition-colors flex items-center gap-2"
                  href="#tablero"
                >
                  <span className="material-symbols-outlined text-base text-slate-400">dashboard</span>
                  Tablero en Vivo
                </Link>
                <Link
                  onClick={() => setDropdownOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:text-[#964900] hover:bg-slate-50 transition-colors flex items-center gap-2"
                  href="#centros"
                >
                  <span className="material-symbols-outlined text-base text-slate-400">domain</span>
                  Centros de Trabajo
                </Link>
                <Link
                  onClick={() => setDropdownOpen(false)}
                  className="px-4 py-2 text-xs font-bold text-[#964900] hover:bg-[#ffdcc7]/20 transition-colors flex items-center gap-2"
                  href="#chatbot"
                >
                  <span className="material-symbols-outlined text-base">smart_toy</span>
                  Consola IA
                </Link>
                <div className="h-px bg-slate-100 my-1"></div>
                <Link
                  onClick={() => setDropdownOpen(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 hover:text-[#964900] hover:bg-slate-50 transition-colors flex items-center gap-2"
                  href="#auditoria"
                >
                  <span className="material-symbols-outlined text-base text-slate-400">verified</span>
                  Auditoría &amp; NOM-151
                </Link>
              </div>
            )}
          </div>

        </nav>

        {/* BOTÓN DE ACCIÓN / PERFIL DE USUARIO REAL */}
        <div className="flex items-center gap-2 shrink-0">
          {loadingAuth ? (
            <div className="h-8 w-28 bg-slate-200/70 animate-pulse rounded-xl"></div>
          ) : userProfile ? (
            <div className="flex items-center gap-3">
              {/* Acceso directo al Dashboard protegido para cualquier usuario autenticado */}
              <Link
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-[#964900] text-white shadow hover:bg-[#723600] transition-all whitespace-nowrap"
                href="/dashboard"
              >
                <span className="material-symbols-outlined text-sm">space_dashboard</span>
                <span>Ir al ERP</span>
              </Link>

              {/* Cápsula de Perfil con Desplegable de Cierre de Sesión */}
              <div className="relative" ref={profileRef}>
                <button
                  type="button"
                  onClick={() => setProfileMenuOpen(!profileMenuOpen)}
                  className="flex items-center gap-2 pl-2 border-l border-slate-200 hover:opacity-85 transition-opacity text-left"
                >
                  <div className="hidden md:block leading-tight text-right">
                    <p className="text-xs font-bold text-[#0b1c30]">
                      {userProfile.nombre_completo}
                    </p>
                    <p className="text-[10px] text-[#964900] font-semibold">
                      {userProfile.rol} • {userProfile.id_sucursal}
                    </p>
                  </div>
                  <div className="w-8 h-8 rounded-full bg-[#0b1c30] text-white flex items-center justify-center font-bold text-xs ring-2 ring-[#964900] shadow-xs">
                    {getInitials(userProfile.nombre_completo)}
                  </div>
                </button>

                {/* Menú Flotante de Perfil */}
                {profileMenuOpen && (
                  <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 flex flex-col">
                    <div className="px-4 py-2 border-b border-slate-100">
                      <p className="text-xs font-bold text-[#0b1c30] truncate">
                        {userProfile.nombre_completo}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {userProfile.email}
                      </p>
                      {userProfile.numero_colaborador && (
                        <span className="inline-block mt-1 px-2 py-0.5 bg-slate-100 text-slate-700 font-mono text-[10px] rounded font-semibold">
                          ID: {userProfile.numero_colaborador}
                        </span>
                      )}
                    </div>

                    <Link
                      href="/dashboard"
                      onClick={() => setProfileMenuOpen(false)}
                      className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#964900] flex items-center gap-2 transition-colors"
                    >
                      <span className="material-symbols-outlined text-base text-slate-400">dashboard</span>
                      Panel Principal ERP
                    </Link>

                    <Link
                      href="/dashboard/expediente"
                      onClick={() => setProfileMenuOpen(false)}
                      className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#964900] flex items-center gap-2 transition-colors"
                    >
                      <span className="material-symbols-outlined text-base text-slate-400">folder_shared</span>
                      Mi Expediente Digital
                    </Link>

                    <button
                      type="button"
                      onClick={handleLogout}
                      className="w-full text-left px-4 py-2 text-xs font-bold text-red-600 hover:bg-red-50 flex items-center gap-2 transition-colors mt-1 border-t border-slate-100"
                    >
                      <span className="material-symbols-outlined text-base">logout</span>
                      Cerrar Sesión
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : (
            // USUARIO SIN SESIÓN
            <Link
              href="/login"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-xl bg-white border border-[#964900]/30 text-[#964900] hover:bg-[#ffdcc7]/20 shadow-2xs transition-all whitespace-nowrap"
            >
              <span className="material-symbols-outlined text-base text-[#964900]">
                login
              </span>
              <span>Iniciar Sesión</span>
            </Link>
          )}
        </div>

      </div>
    </header>
  );
}