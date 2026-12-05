'use client';

import { useState } from 'react';

import { createUserWithEmailAndPassword, signOut } from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { db, secondaryAuth } from '@/lib/firebaseConfig';

const inputClass = 'h-11 px-4 border border-slate-200 rounded-lg text-sm';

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

function generarPassword() {
  const caracteres = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let password = '';

  for (let i = 0; i < 10; i++) {
    const posicion = Math.floor(Math.random() * caracteres.length);
    password += caracteres[posicion];
  }

  return password;
}
// Traduce los códigos de error de Firebase a español
function traducirError(codigo) {
  switch (codigo) {
    case 'auth/email-already-in-use':
      return 'Ese correo ya está registrado. Usa otro.';
    case 'auth/invalid-email':
      return 'El formato del correo no es válido.';
    case 'auth/weak-password':
      return 'La contraseña debe tener al menos 6 caracteres.';
    case 'permission-denied':
      return 'Firestore rechazó el guardado (revisar reglas de seguridad).';
    case 'auth/network-request-failed':
      return 'Sin conexión a internet. Intenta de nuevo.';
    default:
      return 'No se pudo dar de alta. Intenta de nuevo.';
  }
}

export default function FormularioAlta() {

  // 1. ESTADO: un objeto que guarda lo que se escribe en el formulario
  const [form, setForm] = useState({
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

  });

   const [guardando, setGuardando] = useState(false); 
  const [mensaje, setMensaje] = useState(null);      

  // 2. CUANDO ESCRIBES: actualiza solo el campo que cambió
  const handleChange = (e) => {
    setForm({ ...form, [e.target.name]: e.target.value });
  };

   const handleGenerarPassword = () => {
    setForm({ ...form, password: generarPassword() });
  };

  // 3. CUANDO ENVÍAS: por ahora solo lo mostramos en la consola
  // 3. CUANDO ENVÍAS: crear la cuenta y guardar la ficha
  const handleSubmit = async (e) => {
    e.preventDefault();
    setGuardando(true);
    setMensaje(null);

    try {
      // ① CREAR LA CUENTA (en la ventana de incógnito)
      const email = form.email.trim().toLowerCase();
      const credencial = await createUserWithEmailAndPassword(secondaryAuth, email, form.password);
      const uid = credencial.user.uid;

      // ② GUARDAR LA FICHA en Firestore (sin la contraseña)
      const { password, ...datos } = form;

      await setDoc(doc(db, 'usuarios', uid), {
        ...datos,
        uid: uid,
        email: email,
        nombre_completo: form.nombre_completo.trim(),
        numero_colaborador: form.numero_colaborador.trim().toUpperCase(),
        departamento: form.departamento.trim(),
        puesto: form.puesto.trim(),
        salario_diario: Number(form.salario_diario),
        activo: true,
        fecha_registro: serverTimestamp(),
      });

      // ④ ÉXITO: avisar y vaciar el formulario
      setMensaje({
        tipo: 'exito',
        texto: `Alta exitosa de ${form.nombre_completo.trim()}. Contraseña inicial: ${form.password}`,
      });
      setForm(estadoInicial);
    } catch (error) {
      // SI ALGO FALLA
      console.error('Error al dar de alta:', error);
      setMensaje({ tipo: 'error', texto: traducirError(error.code) });
    } finally {
      // ③ PASE LO QUE PASE: cerrar la ventana y reactivar el botón
      await signOut(secondaryAuth);
      setGuardando(false);
    }
  };

  // 4. LO QUE SE DIBUJA
  return (
    <form onSubmit={handleSubmit} className="bg-white rounded-2xl p-6 border border-slate-200 flex flex-col gap-4 max-w-xl">
      <h2 className="text-lg font-bold text-slate-900">Alta de colaborador</h2>

      <input
        name="nombre_completo"
        value={form.nombre_completo}
        onChange={handleChange}
        placeholder="Nombre completo"
        required
        className="h-11 px-4 border border-slate-200 rounded-lg text-sm"
      />

      <input
        name="email"
        type="email"
        value={form.email}
        onChange={handleChange}
        placeholder="correo@empresa.com"
        required
        className="h-11 px-4 border border-slate-200 rounded-lg text-sm"
      />

      <input
        name="numero_colaborador"
        value={form.numero_colaborador}
        onChange={handleChange}
        placeholder="EMP-0000"
        pattern="EMP-[0-9]{4}"
        title="Formato: EMP- seguido de 4 números (ej. EMP-8492)"
        required
        className="h-11 px-4 border border-slate-200 rounded-lg text-sm uppercase"
      />

       {/* 4. SUCURSAL (lista) */}
      <select
        name="id_sucursal"
        value={form.id_sucursal}
        onChange={handleChange}
        className={inputClass}
      >
        <option value="SUC-CDMX">Matriz CDMX</option>
        <option value="SUC-TOL">Planta Toluca</option>
        <option value="SUC-MTY">Sucursal MTY</option>
      </select>

      {/* 5. DEPARTAMENTO */}
      <input
        name="departamento"
        value={form.departamento}
        onChange={handleChange}
        placeholder="Departamento (ej. Almacén)"
        required
        className={inputClass}
      />

      {/* 6. PUESTO */}
      <input
        name="puesto"
        value={form.puesto}
        onChange={handleChange}
        placeholder="Puesto (ej. Montacarguista)"
        required
        className={inputClass}
      />

      {/* 7. ROL (lista) */}
      <select
        name="rol"
        value={form.rol}
        onChange={handleChange}
        className={inputClass}
      >
        <option value="COLABORADOR">Colaborador</option>
        <option value="RH">Recursos Humanos</option>
        <option value="ADMIN">Administrador</option>
      </select>

      {/* 8. SALARIO DIARIO */}
      <input
        name="salario_diario"
        type="number"
        min="1"
        step="10.00"
        value={form.salario_diario}
        onChange={handleChange}
        placeholder="Salario diario (MXN)"
        required
        className={inputClass}
      />

      {/* 9. CUENTA CLABE */}
      <input
        name="clabe"
        inputMode="numeric"
        maxLength={18}
        pattern="[0-9]{18}"
        title="La CLABE debe tener exactamente 18 dígitos"
        value={form.clabe}
        onChange={handleChange}
        placeholder="Cuenta CLABE (18 dígitos)"
        required
        className={inputClass}
      />
       {/*  10. CONTRASEÑA INICIAL + botón Generar */}
      <div className="flex gap-2">
        <input
          name="password"
          type="text"
          minLength={6}
          value={form.password}
          onChange={handleChange}
          placeholder="Contraseña inicial (mín. 6)"
          required
          className={`${inputClass} flex-1`}
        />
        <button
          type="button"
          onClick={handleGenerarPassword}

          className="px-4 h-11 bg-slate-100 border border-slate-200 rounded-lg text-xs font-semibold"
        >
          Generar
        </button>
      </div>

      <button type="submit" className="h-11 bg-[#964900] text-white rounded-lg text-sm font-bold">
        Dar de alta
      </button>
    </form>
  );
}