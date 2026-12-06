'use client';
 
import { useEffect, useState } from 'react';
import { collection, onSnapshot, doc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { db, auth } from '@/lib/firebaseConfig';
 
const inputClass = 'h-10 px-3 border border-slate-200 rounded-lg text-sm';
const botonClass = 'px-3 h-8 rounded-lg text-xs font-semibold border disabled:opacity-50';
 
export default function TablaEmpleados() {
  const [empleados, setEmpleados] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(null);
 
  const [busqueda, setBusqueda] = useState('');
  const [filtroSucursal, setFiltroSucursal] = useState('TODAS');
  const [filtroEstatus, setFiltroEstatus] = useState('TODOS');
 
  const [editandoId, setEditandoId] = useState(null);
  const [edicion, setEdicion] = useState(null);
  const [procesandoId, setProcesandoId] = useState(null);
 
  // Escucha la colección en tiempo real
  useEffect(() => {
    const unsubscribe = onSnapshot(
      collection(db, 'usuarios'),
      (snapshot) => {
        setEmpleados(snapshot.docs.map((d) => ({ id: d.id, ...d.data() })));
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
 
  // Abre la fila en modo edición con los datos actuales
  const abrirEdicion = (emp) => {
    setEditandoId(emp.id);
    setEdicion({
      departamento: emp.departamento || '',
      puesto: emp.puesto || '',
      id_sucursal: emp.id_sucursal || 'SUC-CDMX',
      rol: emp.rol || 'COLABORADOR',
      salario_diario: emp.salario_diario ?? '',
    });
  };
 
  const cancelarEdicion = () => {
    setEditandoId(null);
    setEdicion(null);
  };
 
  const handleEdicionChange = (e) => {
    setEdicion({ ...edicion, [e.target.name]: e.target.value });
  };
 
  // Guarda solo los campos editados del colaborador
  const guardarEdicion = async (id) => {
    setProcesandoId(id);
    try {
      await updateDoc(doc(db, 'usuarios', id), {
        departamento: edicion.departamento.trim(),
        puesto: edicion.puesto.trim(),
        id_sucursal: edicion.id_sucursal,
        rol: edicion.rol,
        salario_diario: Number(edicion.salario_diario),
      });
      cancelarEdicion();
    } catch (err) {
      console.warn('Error al editar:', err.code);
      window.alert('No se pudieron guardar los cambios.');
    } finally {
      setProcesandoId(null);
    }
  };
 
  // Baja lógica: desactiva el acceso sin borrar el documento
  const cambiarEstatus = async (emp) => {
    const darDeBaja = emp.activo !== false;
 
    const confirmado = window.confirm(
      darDeBaja
        ? `¿Dar de baja a ${emp.nombre_completo}? Perderá el acceso, pero se conserva su historial.`
        : `¿Reactivar a ${emp.nombre_completo}?`
    );
    if (!confirmado) return;
 
    setProcesandoId(emp.id);
    try {
      await updateDoc(
        doc(db, 'usuarios', emp.id),
        darDeBaja
          ? { activo: false, fecha_baja: serverTimestamp() }
          : { activo: true, fecha_baja: null }
      );
    } catch (err) {
      console.warn('Error al cambiar estatus:', err.code);
      window.alert('No se pudo actualizar el estatus.');
    } finally {
      setProcesandoId(null);
    }
  };
 
  const texto = busqueda.trim().toLowerCase();
 
  const empleadosFiltrados = empleados.filter((emp) => {
    const coincideTexto =
      texto === '' ||
      (emp.nombre_completo || '').toLowerCase().includes(texto) ||
      (emp.email || '').toLowerCase().includes(texto) ||
      (emp.numero_colaborador || '').toLowerCase().includes(texto);
 
    const coincideSucursal = filtroSucursal === 'TODAS' || emp.id_sucursal === filtroSucursal;
 
    const estaActivo = emp.activo !== false;
    const coincideEstatus =
      filtroEstatus === 'TODOS' ||
      (filtroEstatus === 'ACTIVO' && estaActivo) ||
      (filtroEstatus === 'BAJA' && !estaActivo);
 
    return coincideTexto && coincideSucursal && coincideEstatus;
  });
 
  if (cargando) {
    return <p className="text-sm text-slate-500">Cargando directorio...</p>;
  }
  if (error) {
    return <p className="text-sm text-red-600">{error}</p>;
  }
 
  const miUid = auth.currentUser?.uid;
 
  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200 flex flex-col gap-4">
      <h2 className="text-lg font-bold text-slate-900">Directorio de personal</h2>
 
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
 
      <p className="text-xs text-slate-500">
        Mostrando {empleadosFiltrados.length} de {empleados.length} colaboradores
      </p>
 
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs uppercase text-slate-500 border-b border-slate-200">
              <th className="py-2 px-3">No.</th>
              <th className="py-2 px-3">Nombre</th>
              <th className="py-2 px-3">Sucursal</th>
              <th className="py-2 px-3">Departamento</th>
              <th className="py-2 px-3">Puesto</th>
              <th className="py-2 px-3">Rol</th>
              <th className="py-2 px-3">Salario</th>
              <th className="py-2 px-3">Estatus</th>
              <th className="py-2 px-3">Acciones</th>
            </tr>
          </thead>
 
          <tbody>
            {empleadosFiltrados.map((emp) => {
              const estaActivo = emp.activo !== false;
              const enEdicion = editandoId === emp.id;
              const ocupado = procesandoId === emp.id;
 
              if (enEdicion) {
                return (
                  <tr key={emp.id} className="border-b border-slate-100 bg-amber-50/40">
                    <td className="py-2 px-3 font-mono text-xs">{emp.numero_colaborador || '—'}</td>
                    <td className="py-2 px-3 font-semibold text-slate-900">{emp.nombre_completo}</td>
 
                    <td className="py-2 px-3">
                      <select
                        name="id_sucursal"
                        value={edicion.id_sucursal}
                        onChange={handleEdicionChange}
                        className={inputClass}
                      >
                        <option value="SUC-CDMX">SUC-CDMX</option>
                        <option value="SUC-TOL">SUC-TOL</option>
                        <option value="SUC-MTY">SUC-MTY</option>
                      </select>
                    </td>
 
                    <td className="py-2 px-3">
                      <input
                        name="departamento"
                        value={edicion.departamento}
                        onChange={handleEdicionChange}
                        className={`${inputClass} w-32`}
                      />
                    </td>
 
                    <td className="py-2 px-3">
                      <input
                        name="puesto"
                        value={edicion.puesto}
                        onChange={handleEdicionChange}
                        className={`${inputClass} w-32`}
                      />
                    </td>
 
                    <td className="py-2 px-3">
                      <select
                        name="rol"
                        value={edicion.rol}
                        onChange={handleEdicionChange}
                        className={inputClass}
                      >
                        <option value="COLABORADOR">COLABORADOR</option>
                        <option value="RH">RH</option>
                        <option value="ADMIN">ADMIN</option>
                      </select>
                    </td>
 
                    <td className="py-2 px-3">
                      <input
                        name="salario_diario"
                        type="number"
                        min="1"
                        step="0.01"
                        value={edicion.salario_diario}
                        onChange={handleEdicionChange}
                        className={`${inputClass} w-24`}
                      />
                    </td>
 
                    <td className="py-2 px-3">{estaActivo ? ' Activo' : ' Baja'}</td>
 
                    <td className="py-2 px-3">
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => guardarEdicion(emp.id)}
                          disabled={ocupado}
                          className={`${botonClass} bg-[#964900] border-[#964900] text-white`}
                        >
                          {ocupado ? 'Guardando...' : 'Guardar'}
                        </button>
                        <button
                          type="button"
                          onClick={cancelarEdicion}
                          className={`${botonClass} bg-white border-slate-200 text-slate-600`}
                        >
                          Cancelar
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }
 
              return (
                <tr
                  key={emp.id}
                  className={`border-b border-slate-100 ${estaActivo ? '' : 'opacity-60'}`}
                >
                  <td className="py-2 px-3 font-mono text-xs">{emp.numero_colaborador || '—'}</td>
                  <td className="py-2 px-3">
                    <p className="font-semibold text-slate-900">{emp.nombre_completo || '—'}</p>
                    <p className="text-xs text-slate-500">{emp.email}</p>
                  </td>
                  <td className="py-2 px-3">{emp.id_sucursal || '—'}</td>
                  <td className="py-2 px-3">{emp.departamento || '—'}</td>
                  <td className="py-2 px-3">{emp.puesto || '—'}</td>
                  <td className="py-2 px-3">{emp.rol || '—'}</td>
                  <td className="py-2 px-3">
                    {emp.salario_diario ? `$${emp.salario_diario}` : '—'}
                  </td>
                  <td className="py-2 px-3">{estaActivo ? ' Activo' : ' Baja'}</td>
 
                  <td className="py-2 px-3">
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => abrirEdicion(emp)}
                        disabled={editandoId !== null}
                        className={`${botonClass} bg-white border-slate-200 text-slate-700 hover:bg-slate-50`}
                      >
                        Editar
                      </button>
 
                      {emp.id === miUid ? (
                        <span className="text-xs text-slate-400 self-center">(tú)</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => cambiarEstatus(emp)}
                          disabled={ocupado}
                          className={
                            estaActivo
                              ? `${botonClass} bg-red-50 border-red-200 text-red-700 hover:bg-red-100`
                              : `${botonClass} bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100`
                          }
                        >
                          {ocupado ? '...' : estaActivo ? 'Dar de baja' : 'Reactivar'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
 
            {empleadosFiltrados.length === 0 && (
              <tr>
                <td colSpan={9} className="py-6 text-center text-slate-500">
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