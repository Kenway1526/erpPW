'use client';

import { useEffect, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebaseConfig';

const inputClass = 'h-10 px-3 border border-slate-200 rounded-lg text-sm';

export default function TablaEmpleados() {
  // 1. ESTADOS
  const [empleados, setEmpleados] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);

  // Estados de la búsqueda y los filtros
  const [busqueda, setBusqueda] = useState('');
  const [filtroSucursal, setFiltroSucursal] = useState('TODAS');
  const [filtroEstatus, setFiltroEstatus] = useState('TODOS');

  // 2. LEER DE FIRESTORE (una vez, al abrir la página)
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'usuarios'),
      (snapshot) => {
        const lista = snapshot.docs.map((documento) => ({
          id: documento.id,
          ...documento.data(),
        }));
        setEmpleados(lista);
        setCargando(false);
      },
      (err) => {
        console.warn('Error al leer usuarios:', err.code);
        setError('No se pudo cargar el directorio.');
        setCargando(false);
      }
    );

    return () => unsubscribe();
  }, []);

  // 3. FILTRAR (se recalcula cada vez que cambia algo)
  const texto = busqueda.trim().toLowerCase();

  const empleadosFiltrados = empleados.filter((emp) => {
    // a) ¿Coincide con lo que se escribió en el buscador?
    const coincideTexto =
      texto === '' ||
      (emp.nombre_completo || '').toLowerCase().includes(texto) ||
      (emp.email || '').toLowerCase().includes(texto) ||
      (emp.numero_colaborador || '').toLowerCase().includes(texto);

    // b) ¿Coincide con la sucursal elegida?
    const coincideSucursal = filtroSucursal === 'TODAS' || emp.id_sucursal === filtroSucursal;

    // c) ¿Coincide con el estatus elegido?
    const estaActivo = emp.activo !== false;
    const coincideEstatus =
      filtroEstatus === 'TODOS' ||
      (filtroEstatus === 'ACTIVO' && estaActivo) ||
      (filtroEstatus === 'BAJA' && !estaActivo);

    // Solo pasa si cumple LAS TRES
    return coincideTexto && coincideSucursal && coincideEstatus;
  });

  // 4. MIENTRAS CARGA O SI HAY ERROR
  if (cargando) {
    return <p className="text-sm text-slate-500">Cargando directorio...</p>;
  }
  if (error) {
    return <p className="text-sm text-red-600">{error}</p>;
  }

  // 5. LO QUE SE DIBUJA
  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200 flex flex-col gap-4">
      <h2 className="text-lg font-bold text-slate-900">Directorio de personal</h2>

      {/* BUSCADOR Y FILTROS */}
      <div className="flex flex-col sm:flex-row gap-2">
        <input
          type="search"
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar por nombre, correo o EMP..."
          className={`${inputClass} flex-1`}
        />

        <select
          value={filtroSucursal}
          onChange={(e) => setFiltroSucursal(e.target.value)}
          className={inputClass}
        >
          <option value="TODAS">Todas las sucursales</option>
          <option value="SUC-CDMX">Matriz CDMX</option>
          <option value="SUC-TOL">Planta Toluca</option>
          <option value="SUC-MTY">Sucursal MTY</option>
        </select>

        <select
          value={filtroEstatus}
          onChange={(e) => setFiltroEstatus(e.target.value)}
          className={inputClass}
        >
          <option value="TODOS">Todos los estatus</option>
          <option value="ACTIVO">Activos</option>
          <option value="BAJA">Bajas</option>
        </select>
      </div>

      {/* CONTADOR */}
      <p className="text-xs text-slate-500">
        Mostrando {empleadosFiltrados.length} de {empleados.length} colaboradores
      </p>

      {/* TABLA */}
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-500 border-b border-slate-200">
              <th className="py-2 px-3">No.</th>
              <th className="py-2 px-3">Nombre</th>
              <th className="py-2 px-3">Sucursal</th>
              <th className="py-2 px-3">Puesto</th>
              <th className="py-2 px-3">Rol</th>
              <th className="py-2 px-3">Estatus</th>
            </tr>
          </thead>
          <tbody>
            {empleadosFiltrados.map((emp) => (
              <tr key={emp.id} className="border-b border-slate-100">
                <td className="py-2 px-3 font-mono text-xs">{emp.numero_colaborador || '—'}</td>
                <td className="py-2 px-3">
                  <p className="font-semibold text-slate-900">{emp.nombre_completo || '—'}</p>
                  <p className="text-xs text-slate-500">{emp.email}</p>
                </td>
                <td className="py-2 px-3">{emp.id_sucursal || '—'}</td>
                <td className="py-2 px-3">{emp.puesto || '—'}</td>
                <td className="py-2 px-3">{emp.rol || '—'}</td>
                <td className="py-2 px-3">
                  {emp.activo === false ? '🔴 Baja' : '🟢 Activo'}
                </td>
              </tr>
            ))}

            {empleadosFiltrados.length === 0 && (
              <tr>
                <td colSpan={6} className="py-6 text-center text-slate-500">
                  No hay colaboradores que coincidan con la búsqueda.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}