'use client';

import { useState } from 'react';
import { createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  collection,
  doc,
  getDocs,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { db, secondaryAuth } from '@/lib/firebaseConfig';
import { crearCarpetaEmpleadoDrive } from '@/lib/driveService';

const inputClass = 'h-10 px-3 border border-slate-200 rounded-lg text-sm w-full';
const labelClass = 'flex flex-col gap-1 text-xs font-semibold text-slate-600';

const estadoInicial = {
  nombre_completo: '',
  email: '',
  numero_colaborador: '',
  id_sucursal: 'SUC-CDMX',
  departamento: '',
  puesto: '',
  rol: 'COLABORADOR',
  salario_diario: '',
  clabe: '',
  password: '',
};

const generarPassword = () => {
  const caracteres = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let resultado = '';
  for (let i = 0; i < 10; i++) {
    resultado += caracteres[Math.floor(Math.random() * caracteres.length)];
  }
  return resultado;
};

const traducirError = (codigo) => {
  switch (codigo) {
    case 'numero-duplicado':
      return 'Ese número de colaborador ya está registrado.';
    case 'clabe-invalida':
      return 'La CLABE debe contener exactamente 18 dígitos numéricos.';
    case 'auth/email-already-in-use':
      return 'Ese correo ya tiene una cuenta.';
    case 'auth/invalid-email':
      return 'El correo no tiene un formato válido.';
    case 'auth/weak-password':
      return 'La contraseña es muy débil.';
    case 'auth/network-request-failed':
      return 'Sin conexión. Revisa tu internet.';
    case 'permission-denied':
      return 'No tienes permisos para dar de alta colaboradores.';
    default:
      return 'No se pudo dar de alta. Intenta de nuevo.';
  }
};

export default function FormularioAlta() {
  const [form, setForm] = useState(estadoInicial);
  const [guardando, setGuardando] = useState(false);
  const [mensaje, setMensaje] = useState(null);

  const handleChange = (e) => {
    const { name, value } = e.target;

    if (name === 'clabe') {
      const soloDigitos = value.replace(/\D/g, '').slice(0, 18);
      setForm({ ...form, clabe: soloDigitos });
      return;
    }

    if (name === 'numero_colaborador') {
      setForm({ ...form, numero_colaborador: value.toUpperCase() });
      return;
    }

    setForm({ ...form, [name]: value });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setGuardando(true);
    setMensaje(null);

    const numero = form.numero_colaborador.trim().toUpperCase();
    const email = form.email.trim().toLowerCase();
    const clabeLimpia = form.clabe.replace(/\D/g, '');

    let credencialCreada = null;

    try {
      if (clabeLimpia.length !== 18) {
        throw { code: 'clabe-invalida' };
      }

      // 1. Verificar que el número de colaborador no exista
      const existente = await getDocs(
        query(collection(db, 'usuarios'), where('numero_colaborador', '==', numero))
      );
      if (!existente.empty) {
        throw { code: 'numero-duplicado' };
      }

      // 2. Crear carpeta personal del colaborador en Google Drive
      const driveRes = await crearCarpetaEmpleadoDrive(numero, form.nombre_completo.trim());

      // 3. Crear cuenta en Firebase Auth secundario
      credencialCreada = await createUserWithEmailAndPassword(
        secondaryAuth,
        email,
        form.password
      );
      const { password, ...datos } = form;

      // 4. Guardar en Firestore de forma atómica con el enlace de Drive
      await runTransaction(db, async (transaction) => {
        const indiceRef = doc(db, 'numeros_colaborador', numero);
        const indiceSnap = await transaction.get(indiceRef);

        if (indiceSnap.exists()) {
          throw { code: 'numero-duplicado' };
        }

        const usuarioRef = doc(db, 'usuarios', credencialCreada.user.uid);

        transaction.set(indiceRef, {
          uid: credencialCreada.user.uid,
          numero_colaborador: numero,
          fecha_registro: serverTimestamp(),
        });

        transaction.set(usuarioRef, {
          ...datos,
          uid: credencialCreada.user.uid,
          email,
          numero_colaborador: numero,
          nombre_completo: form.nombre_completo.trim(),
          departamento: form.departamento.trim(),
          puesto: form.puesto.trim(),
          clabe: clabeLimpia,
          salario_diario: Number(form.salario_diario),
          drive_folder_id: driveRes?.folderId || '',
          drive_folder_url: driveRes?.folderUrl || '',
          activo: true,
          fecha_registro: serverTimestamp(),
        });
      });

      setMensaje({
        tipo: 'exito',
        texto: `Alta exitosa de ${form.nombre_completo.trim()}. Contraseña inicial: ${form.password}`,
      });
      setForm(estadoInicial);
    } catch (error) {
      if (credencialCreada?.user) {
        try {
          await credencialCreada.user.delete();
        } catch {
          // Ignorar si no se pudo revertir
        }
      }
      console.warn('Error al dar de alta:', error.code || error);
      setMensaje({ tipo: 'error', texto: traducirError(error.code) });
    } finally {
      await signOut(secondaryAuth);
      setGuardando(false);
    }
  };

  return (
    <div className="bg-white rounded-2xl p-6 border border-slate-200 flex flex-col gap-4">
      <h2 className="text-lg font-bold text-slate-900">Alta de colaborador</h2>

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

      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <label className={labelClass}>
          Nombre completo
          <input
            name="nombre_completo"
            value={form.nombre_completo}
            onChange={handleChange}
            required
            className={inputClass}
          />
        </label>

        <label className={labelClass}>
          Correo electrónico
          <input
            name="email"
            type="email"
            value={form.email}
            onChange={handleChange}
            required
            className={inputClass}
          />
        </label>

        <label className={labelClass}>
          Número de colaborador
          <input
            name="numero_colaborador"
            value={form.numero_colaborador}
            onChange={handleChange}
            required
            maxLength={8}
            pattern="EMP-[0-9]{4}"
            title="Formato: EMP-0000"
            placeholder="EMP-0000"
            className={`${inputClass} uppercase`}
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className={labelClass}>
            Sucursal
            <select name="id_sucursal" value={form.id_sucursal} onChange={handleChange} className={inputClass}>
              <option value="SUC-CDMX">Matriz CDMX</option>
              <option value="SUC-TOL">Planta Toluca</option>
              <option value="SUC-MTY">Sucursal MTY</option>
            </select>
          </label>

          <label className={labelClass}>
            Rol
            <select name="rol" value={form.rol} onChange={handleChange} className={inputClass}>
              <option value="COLABORADOR">COLABORADOR</option>
              <option value="RH">RH</option>
              <option value="ADMIN">ADMIN</option>
            </select>
          </label>

          <label className={labelClass}>
            Departamento
            <input name="departamento" value={form.departamento} onChange={handleChange} required className={inputClass} />
          </label>

          <label className={labelClass}>
            Puesto
            <input name="puesto" value={form.puesto} onChange={handleChange} required className={inputClass} />
          </label>

          <label className={labelClass}>
            Salario diario
            <input
              name="salario_diario"
              type="number"
              min="1"
              step="0.01"
              value={form.salario_diario}
              onChange={handleChange}
              required
              className={inputClass}
            />
          </label>

          <label className={labelClass}>
            <span className="flex justify-between">
              <span>CLABE</span>
              <span className="font-normal text-slate-400">{form.clabe.length}/18</span>
            </span>
            <input
              name="clabe"
              type="text"
              inputMode="numeric"
              value={form.clabe}
              maxLength={18}
              onChange={handleChange}
              required
              pattern="[0-9]{18}"
              title="La CLABE debe tener 18 dígitos"
              placeholder="18 dígitos"
              className={inputClass}
            />
          </label>
        </div>

        <div className="flex gap-2 items-end">
          <label className={`${labelClass} flex-1`}>
            Contraseña inicial
            <input name="password" value={form.password} readOnly required className={inputClass} />
          </label>
          <button
            type="button"
            onClick={() => setForm({ ...form, password: generarPassword() })}
            className="h-10 px-4 rounded-lg text-xs font-semibold border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            Generar
          </button>
        </div>

        <button
          type="submit"
          disabled={guardando}
          className="h-11 rounded-lg bg-[#964900] text-white text-sm font-bold disabled:opacity-60"
        >
          {guardando ? 'Guardando...' : 'Dar de alta'}
        </button>
      </form>
    </div>
  );
}