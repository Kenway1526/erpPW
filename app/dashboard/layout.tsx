'use client';

import React, { useEffect, useState, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db } from '@/lib/firebaseConfig'; // Ajusta si tu archivo es firebaseConfig

interface UserProfile {
  uid: string;
  nombre_completo: string;
  numero_colaborador: string;
  email: string;
  id_sucursal: string;
  rol: 'ADMIN' | 'RH' | 'COLABORADOR';
    activo?: boolean;
}

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  // Estados de menús desplegables en la Navbar superior
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  // Definición de rutas y permisos por rol
  const navItems = [
    {
      label: 'Resumen',
      href: '/dashboard',
      icon: 'dashboard',
      roles: ['ADMIN', 'RH', 'COLABORADOR'],
    },
    {
      label: 'Personal',
      href: '/dashboard/empleados',
      icon: 'groups',
      roles: ['ADMIN', 'RH'],
    },
    {
      label: 'Expediente',
      href: '/dashboard/expediente',
      icon: 'folder_shared',
      roles: ['ADMIN', 'RH', 'COLABORADOR'],
    },
    {
      label: 'Asistencias',
      href: '/dashboard/asistencias',
      icon: 'fact_check',
      roles: ['ADMIN', 'RH'],
    },
    {
      label: 'Nómina',
      href: '/dashboard/nomina',
      icon: 'payments',
      roles: ['ADMIN', 'RH'],
    },
    {
      label: 'Consola IA',
      href: '/dashboard/ia',
      icon: 'smart_toy',
      roles: ['ADMIN', 'RH'],
      isAccent: true,
    },
  ];

  // Verificar autenticación y permisos de ruta
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (!currentUser) {
        router.replace('/login');
        return;
      }

      try {
        const docSnap = await getDoc(doc(db, 'usuarios', currentUser.uid));
        const profile: UserProfile = docSnap.exists()
          ? (docSnap.data() as UserProfile)
          : {
              uid: currentUser.uid,
              nombre_completo: currentUser.displayName || 'Colaborador',
              numero_colaborador: 'EMP-0000',
              email: currentUser.email || '',
              id_sucursal: 'SUC-CDMX',
              rol: 'COLABORADOR',
            };

        if (profile.activo === false) {
          await signOut(auth);
          window.alert('Tu cuenta está dada de baja. Contacta a Recursos Humanos.');
          router.replace('/login');
          return;
        }
        
        setUserProfile(profile);
      } catch (error) {
        console.error('Error cargando perfil en dashboard:', error);
      } finally {
        setLoading(false);
      }
    });

    return () => unsubscribe();
  }, [router]);

  // Guardia de URL directa según el rol del usuario
  useEffect(() => {
    if (!loading && userProfile) {
      const currentRoute = navItems.find((item) => item.href === pathname);
      if (currentRoute && !currentRoute.roles.includes(userProfile.rol)) {
        router.replace('/dashboard');
      }
    }
  }, [pathname, userProfile, loading, router]);

  // Cerrar desplegables al hacer clic fuera
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(event.target as Node)) {
        setProfileMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleLogout = async () => {
    await signOut(auth);
    setProfileMenuOpen(false);
    router.replace('/login');
  };

  const getInitials = (name: string) => {
    if (!name) return 'US';
    const parts = name.trim().split(' ');
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[1][0]).toUpperCase();
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#f8f9ff] flex flex-col items-center justify-center gap-3 text-[#0b1c30]">
        <span className="material-symbols-outlined text-4xl text-[#964900] animate-spin">
          sync
        </span>
        <p className="text-sm font-bold tracking-tight">Cargando entorno operativo...</p>
      </div>
    );
  }

  if (!userProfile) return null;

  const allowedNavItems = navItems.filter((item) => item.roles.includes(userProfile.rol));

  return (
    <div className="min-h-screen bg-[#f8f9ff] text-[#0b1c30] flex flex-col justify-between font-sans">
      {/* NAVBAR SUPERIOR (Mismo estilo que tu portal principal) */}
      <header className="sticky top-0 z-50 bg-[#f8f9ff]/90 backdrop-blur-md border-b border-slate-200/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-2">
          
          {/* LOGO DE LA MARCA */}
          <div className="flex items-center gap-3 shrink-0">
            <Link className="flex items-center gap-2 group" href="/dashboard">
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
                  Sucursal: {userProfile.id_sucursal}
                </span>
              </div>
            </Link>
          </div>

          {/* ENLACES DE MÓDULOS EN HORIZONTAL (Escritorio XL) */}
          <nav className="flex items-center gap-1 text-xs md:text-sm font-semibold text-slate-600">
            {allowedNavItems.map((item) => {
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`hidden xl:flex items-center gap-1.5 px-3 py-2 rounded-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-[#964900] text-white font-bold shadow-2xs'
                      : item.isAccent
                      ? 'text-[#964900] font-bold hover:bg-[#ffdcc7]/30'
                      : 'hover:text-[#964900] hover:bg-slate-100'
                  }`}
                >
                  <span className="material-symbols-outlined text-[17px]">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              );
            })}

            {/* BOTÓN DESPLEGABLE "MÓDULOS" (Pantallas medianas y móviles) */}
            <div className="relative xl:hidden" ref={dropdownRef}>
              <button
                type="button"
                onClick={() => setDropdownOpen(!dropdownOpen)}
                className="px-3 py-1.5 rounded-xl text-[#0b1c30] bg-slate-100 hover:bg-slate-200 border border-slate-200 font-bold flex items-center gap-1.5 text-xs transition-all shadow-2xs"
              >
                <span className="material-symbols-outlined text-base text-[#964900]">apps</span>
                <span>Módulos</span>
                <span className="material-symbols-outlined text-base text-slate-500">
                  {dropdownOpen ? 'expand_less' : 'expand_more'}
                </span>
              </button>

              {dropdownOpen && (
                <div className="absolute left-0 mt-2 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 flex flex-col gap-0.5">
                  {allowedNavItems.map((item) => {
                    const isActive = pathname === item.href;
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        onClick={() => setDropdownOpen(false)}
                        className={`px-4 py-2 text-xs font-semibold flex items-center gap-2 transition-colors ${
                          isActive
                            ? 'bg-[#ffdcc7]/40 text-[#964900] font-bold'
                            : 'text-slate-700 hover:text-[#964900] hover:bg-slate-50'
                        }`}
                      >
                        <span className="material-symbols-outlined text-base">{item.icon}</span>
                        <span>{item.label}</span>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* PERFIL DE USUARIO Y CIERRE DE SESIÓN */}
          <div className="flex items-center gap-2 shrink-0">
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
                    {userProfile.rol} • {userProfile.numero_colaborador}
                  </p>
                </div>
                <div className="w-8 h-8 rounded-full bg-[#0b1c30] text-white flex items-center justify-center font-bold text-xs ring-2 ring-[#964900] shadow-xs">
                  {getInitials(userProfile.nombre_completo)}
                </div>
              </button>

              {profileMenuOpen && (
                <div className="absolute right-0 mt-2 w-60 bg-white rounded-2xl shadow-xl border border-slate-200 py-2 z-50 flex flex-col">
                  <div className="px-4 py-2 border-b border-slate-100">
                    <p className="text-xs font-bold text-[#0b1c30] truncate">
                      {userProfile.nombre_completo}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {userProfile.email}
                    </p>
                    <span className="inline-block mt-1 px-2 py-0.5 bg-[#ffdcc7]/60 text-[#964900] text-[10px] rounded font-bold">
                      {userProfile.rol} • {userProfile.id_sucursal}
                    </span>
                  </div>

                  <Link
                    href="/"
                    onClick={() => setProfileMenuOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#964900] flex items-center gap-2 transition-colors"
                  >
                    <span className="material-symbols-outlined text-base text-slate-400">home</span>
                    Volver a Landing Pública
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

        </div>
      </header>

      {/* CONTENIDO CENTRAL DE CADA MÓDULO */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {children}
      </main>

      {/* FOOTER CORPORATIVO */}
      <footer className="w-full bg-[#eff4ff]/60 py-4 border-t border-slate-200/50">
        <div className="max-w-7xl mx-auto px-6 md:px-8 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>Kore HR Enterprise ERP • Sesión Activa ({userProfile.rol})</span>
          <span>CFDI 4.0 • NOM-151 • SSL 256-Bit</span>
        </div>
      </footer>
    </div>
  );
}