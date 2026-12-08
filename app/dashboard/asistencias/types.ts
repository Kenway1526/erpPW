export type SucursalId = 'SUC-CDMX' | 'SUC-TOL' | 'SUC-MTY';

export type TipoIncidencia =
  | 'ASISTENCIA_PUNTUAL'
  | 'RETARDO_MENOR'
  | 'RETARDO_MAYOR'
  | 'FALTA_INJUSTIFICADA'
  | 'FALTA_ADMINISTRATIVA'
  | 'OMISION_CHECADA';

export type TipoJustificacion =
  | 'Permiso con goce de sueldo'
  | 'Permiso sin goce de sueldo'
  | 'Incapacidad';

export interface JustificacionAsistencia {
  tipo: TipoJustificacion;
  motivo: string;
  fecha_justificacion: string;
}

export type EstatusCorte = 'pendiente_revision' | 'aprobado_nomina';

export interface UsuarioActivo {
  uid: string;
  numero_colaborador: string;
  nombre_completo: string;
  id_sucursal: string;
  email?: string;
  rol?: 'ADMIN' | 'RH' | 'COLABORADOR';
  activo: boolean;
}

export interface FilaExcelProcesada {
  rowNumber: number;
  numero_colaborador: string;
  nombre_completo: string;
  id_sucursal: string;
  fecha: string;
  hora_entrada_programada: string;
  hora_entrada_real: string;
  hora_salida_real: string;
  uid: string | null;
  tipo_incidencia: TipoIncidencia | null;
  minutos_retardo: number;
  descuento_prenomina: boolean;
  nota_regla?: string;
  errores: string[];
  esValida: boolean;
}

export interface ResultadoProcesamientoExcel {
  columnasFaltantes: string[];
  filas: FilaExcelProcesada[];
  totalFilas: number;
  filasValidas: number;
  filasInvalidas: number;
}

export interface RegistroAsistencia {
  id: string;
  uid: string;
  numero_colaborador: string;
  nombre_completo: string;
  id_sucursal: string;
  fecha: string;
  hora_entrada_programada: string;
  hora_entrada_real: string;
  hora_salida_real: string;
  tipo_incidencia: TipoIncidencia;
  minutos_retardo: number;
  descuento_prenomina: boolean;
  justificacion: JustificacionAsistencia | null;
  justificada?: boolean;
  estatus_corte: EstatusCorte;
  fecha_carga?: unknown;
}
