import * as XLSX from 'xlsx';
import {
  FilaExcelProcesada,
  JustificacionAsistencia,
  RegistroAsistencia,
  ResultadoProcesamientoExcel,
  TipoIncidencia,
  TipoJustificacion,
  UsuarioActivo,
} from './types';

export const TIPOS_JUSTIFICACION: TipoJustificacion[] = [
  'Permiso con goce de sueldo',
  'Permiso sin goce de sueldo',
  'Incapacidad',
];

export const REQUIRED_COLUMNS = [
  'numero_colaborador',
  'nombre_completo',
  'id_sucursal',
  'fecha',
  'hora_entrada_programada',
  'hora_entrada_real',
  'hora_salida_real',
] as const;

export const VALID_BRANCHES = new Set(['SUC-CDMX', 'SUC-TOL', 'SUC-MTY']);

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

function isValidCalendarDate(dateStr: string): boolean {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [year, month, day] = dateStr.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function normalizeDateCell(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value)) {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (parsed && parsed.y && parsed.m && parsed.d) {
      const y = String(parsed.y).padStart(4, '0');
      const m = String(parsed.m).padStart(2, '0');
      const d = String(parsed.d).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    const y = String(value.getUTCFullYear()).padStart(4, '0');
    const m = String(value.getUTCMonth() + 1).padStart(2, '0');
    const d = String(value.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return String(value).trim();
}

function normalizeTimeCell(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value < 1) {
    const totalMinutes = Math.round(value * 24 * 60);
    const hours = Math.floor(totalMinutes / 60) % 24;
    const minutes = totalMinutes % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
  }
  const str = String(value).trim();
  if (!str) return '';
  // Normalizar "9:05" -> "09:05" o "09:05:00" -> "09:05" si viene de Excel
  const hmsMatch = str.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/);
  if (hmsMatch) {
    const hh = hmsMatch[1].padStart(2, '0');
    const mm = hmsMatch[2];
    return `${hh}:${mm}`;
  }
  return str;
}

function timeToMinutes(timeStr: string): number {
  const [hours, minutes] = timeStr.split(':').map(Number);
  return hours * 60 + minutes;
}

export function processAttendanceWorkbook(
  arrayBuffer: ArrayBuffer,
  usuariosActivos: Map<string, UsuarioActivo>
): ResultadoProcesamientoExcel {
  const workbook = XLSX.read(arrayBuffer, { type: 'array' });
  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    return {
      columnasFaltantes: [...REQUIRED_COLUMNS],
      filas: [],
      totalFilas: 0,
      filasValidas: 0,
      filasInvalidas: 0,
    };
  }

  const sheet = workbook.Sheets[firstSheetName];
  const headerRows = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    blankrows: false,
  });

  if (headerRows.length === 0) {
    return {
      columnasFaltantes: [...REQUIRED_COLUMNS],
      filas: [],
      totalFilas: 0,
      filasValidas: 0,
      filasInvalidas: 0,
    };
  }

  const rawHeaders = (headerRows[0] || []).map((h) => String(h ?? '').trim());
  const headerSet = new Set(rawHeaders);
  const columnasFaltantes = REQUIRED_COLUMNS.filter((col) => !headerSet.has(col));

  const rawRecords = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: true,
  });

  const filas: FilaExcelProcesada[] = rawRecords.map((record, index) => {
    const rowNumber = index + 2; // Fila 1 es encabezado
    const errores: string[] = [];

    if (columnasFaltantes.length > 0) {
      errores.push(`Faltan columnas requeridas: ${columnasFaltantes.join(', ')}`);
    }

    const numero_colaborador = String(record.numero_colaborador ?? '')
      .trim()
      .toUpperCase();
    const nombre_completo = String(record.nombre_completo ?? '').trim();
    const id_sucursal = String(record.id_sucursal ?? '')
      .trim()
      .toUpperCase();
    const fecha = normalizeDateCell(record.fecha);
    const hora_entrada_programada = normalizeTimeCell(record.hora_entrada_programada);
    const hora_entrada_real = normalizeTimeCell(record.hora_entrada_real);
    const hora_salida_real = normalizeTimeCell(record.hora_salida_real);

    let uid: string | null = null;
    if (!numero_colaborador) {
      errores.push('Falta numero_colaborador');
    } else {
      const usuario = usuariosActivos.get(numero_colaborador);
      if (!usuario) {
        errores.push(`Colaborador ${numero_colaborador} no existe o está inactivo en usuarios`);
      } else {
        uid = usuario.uid;
      }
    }

    if (!nombre_completo) {
      errores.push('Falta nombre_completo');
    }

    if (!VALID_BRANCHES.has(id_sucursal)) {
      errores.push(`Sucursal inválida (${id_sucursal || 'vacía'}). Usa SUC-CDMX, SUC-TOL o SUC-MTY`);
    }

    if (!isValidCalendarDate(fecha)) {
      errores.push(`Fecha inválida (${fecha || 'vacía'}). Formato requerido: AAAA-MM-DD`);
    }

    if (!TIME_REGEX.test(hora_entrada_programada)) {
      errores.push(
        `Hora programada inválida (${hora_entrada_programada || 'vacía'}). Formato: HH:MM`
      );
    }

    if (hora_entrada_real !== '' && !TIME_REGEX.test(hora_entrada_real)) {
      errores.push(`Hora entrada real inválida (${hora_entrada_real}). Formato: HH:MM o vacío`);
    }

    if (hora_salida_real !== '' && !TIME_REGEX.test(hora_salida_real)) {
      errores.push(`Hora salida real inválida (${hora_salida_real}). Formato: HH:MM o vacío`);
    }

    return {
      rowNumber,
      numero_colaborador,
      nombre_completo,
      id_sucursal,
      fecha,
      hora_entrada_programada,
      hora_entrada_real,
      hora_salida_real,
      uid,
      tipo_incidencia: null,
      minutos_retardo: 0,
      descuento_prenomina: false,
      errores,
      esValida: errores.length === 0,
    };
  });

  // Motor automático de reglas de incidencias sobre filas válidas
  // Ordenamos cronológicamente por colaborador para aplicar la acumulación de 3 retardos menores
  const validIndices = filas
    .map((f, idx) => ({ f, idx }))
    .filter(({ f }) => f.esValida)
    .sort((a, b) => {
      if (a.f.numero_colaborador !== b.f.numero_colaborador) {
        return a.f.numero_colaborador.localeCompare(b.f.numero_colaborador);
      }
      return a.f.fecha.localeCompare(b.f.fecha);
    });

  const retardosMenoresPorColaborador = new Map<string, number>();

  for (const { idx } of validIndices) {
    const fila = filas[idx];

    // 1. Falta Injustificada: hora_entrada_real vacío en día laborable
    if (!fila.hora_entrada_real) {
      fila.tipo_incidencia = 'FALTA_INJUSTIFICADA';
      fila.minutos_retardo = 0;
      fila.descuento_prenomina = true;
      continue;
    }

    const diffMin =
      timeToMinutes(fila.hora_entrada_real) - timeToMinutes(fila.hora_entrada_programada);
    fila.minutos_retardo = Math.max(0, diffMin);

    // 2. Omisión de Checada: tiene hora_entrada_real pero hora_salida_real está vacío
    if (!fila.hora_salida_real) {
      fila.tipo_incidencia = 'OMISION_CHECADA';
      fila.descuento_prenomina = false;
      fila.nota_regla = 'Sin registro de salida';
      continue;
    }

    // 3. Asistencia Puntual: tolerancia de hasta 10 minutos
    if (diffMin <= 10) {
      fila.tipo_incidencia = 'ASISTENCIA_PUNTUAL';
      fila.descuento_prenomina = false;
      continue;
    }

    // 4. Retardo Menor: entre 11 y 30 minutos (cada 3 acumulados = 1 Falta Administrativa)
    if (diffMin <= 30) {
      const acumulado = (retardosMenoresPorColaborador.get(fila.numero_colaborador) || 0) + 1;
      retardosMenoresPorColaborador.set(fila.numero_colaborador, acumulado);

      if (acumulado % 3 === 0) {
        fila.tipo_incidencia = 'FALTA_ADMINISTRATIVA';
        fila.descuento_prenomina = true;
        fila.nota_regla = `Retardo menor #${acumulado} acumulado → Falta Administrativa`;
      } else {
        fila.tipo_incidencia = 'RETARDO_MENOR';
        fila.descuento_prenomina = false;
        fila.nota_regla = `Retardo menor #${acumulado} en el periodo`;
      }
      continue;
    }

    // 5. Retardo Mayor: superior a 30 minutos
    fila.tipo_incidencia = 'RETARDO_MAYOR';
    fila.descuento_prenomina = false;
  }

  const filasValidas = filas.filter((f) => f.esValida).length;
  const filasInvalidas = filas.length - filasValidas;

  return {
    columnasFaltantes,
    filas,
    totalFilas: filas.length,
    filasValidas,
    filasInvalidas,
  };
}

export function downloadTemplateExcel(sampleColaborador?: UsuarioActivo) {
  const empId = sampleColaborador?.numero_colaborador || 'EMP-8492';
  const empName = sampleColaborador?.nombre_completo || 'Carolina Méndez López';
  const empBranch = sampleColaborador?.id_sucursal || 'SUC-CDMX';

  const sampleRows = [
    {
      numero_colaborador: empId,
      nombre_completo: empName,
      id_sucursal: empBranch,
      fecha: '2026-12-01',
      hora_entrada_programada: '09:00',
      hora_entrada_real: '09:08',
      hora_salida_real: '18:00',
    },
    {
      numero_colaborador: empId,
      nombre_completo: empName,
      id_sucursal: empBranch,
      fecha: '2026-12-02',
      hora_entrada_programada: '09:00',
      hora_entrada_real: '09:15',
      hora_salida_real: '18:02',
    },
    {
      numero_colaborador: empId,
      nombre_completo: empName,
      id_sucursal: empBranch,
      fecha: '2026-12-03',
      hora_entrada_programada: '09:00',
      hora_entrada_real: '09:20',
      hora_salida_real: '18:05',
    },
    {
      numero_colaborador: empId,
      nombre_completo: empName,
      id_sucursal: empBranch,
      fecha: '2026-12-04',
      hora_entrada_programada: '09:00',
      hora_entrada_real: '09:25',
      hora_salida_real: '18:00',
    },
    {
      numero_colaborador: empId,
      nombre_completo: empName,
      id_sucursal: empBranch,
      fecha: '2026-12-05',
      hora_entrada_programada: '09:00',
      hora_entrada_real: '09:45',
      hora_salida_real: '18:10',
    },
    {
      numero_colaborador: empId,
      nombre_completo: empName,
      id_sucursal: empBranch,
      fecha: '2026-12-06',
      hora_entrada_programada: '09:00',
      hora_entrada_real: '',
      hora_salida_real: '',
    },
    {
      numero_colaborador: empId,
      nombre_completo: empName,
      id_sucursal: empBranch,
      fecha: '2026-12-07',
      hora_entrada_programada: '09:00',
      hora_entrada_real: '09:04',
      hora_salida_real: '',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
    header: [...REQUIRED_COLUMNS],
  });
  worksheet['!cols'] = [
    { wch: 20 },
    { wch: 28 },
    { wch: 14 },
    { wch: 14 },
    { wch: 24 },
    { wch: 20 },
    { wch: 18 },
  ];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Layout_Asistencias');
  XLSX.writeFile(workbook, 'Layout_Asistencias_Ejemplo.xlsx');
}

export const INCIDENCIA_BADGE: Record<
  TipoIncidencia,
  { label: string; className: string }
> = {
  ASISTENCIA_PUNTUAL: {
    label: 'Asistencia Puntual',
    className: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  RETARDO_MENOR: {
    label: 'Retardo Menor',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  RETARDO_MAYOR: {
    label: 'Retardo Mayor',
    className: 'bg-orange-50 text-orange-800 border-orange-200',
  },
  FALTA_INJUSTIFICADA: {
    label: 'Falta Injustificada',
    className: 'bg-red-50 text-red-700 border-red-200',
  },
  FALTA_ADMINISTRATIVA: {
    label: 'Falta Administrativa',
    className: 'bg-rose-100 text-rose-800 border-rose-300',
  },
  OMISION_CHECADA: {
    label: 'Omisión de Checada',
    className: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  },
};

export function esJustificacionExentaDeDescuento(
  justificacion: JustificacionAsistencia | null | undefined,
  justificada?: boolean
): boolean {
  if (!justificada || !justificacion) return false;
  return (
    justificacion.tipo === 'Permiso con goce de sueldo' ||
    justificacion.tipo === 'Incapacidad'
  );
}

/**
 * Recalcula la regla de acumulación (3 retardos menores = 1 FALTA_ADMINISTRATIVA)
 * para los registros de un mismo colaborador en el periodo cuando se justifica una incidencia
 * con goce de sueldo o incapacidad.
 */
export function recalcularAcumulacionRetardos(
  registrosColaborador: RegistroAsistencia[]
): Array<{
  id: string;
  tipo_incidencia: TipoIncidencia;
  descuento_prenomina: boolean;
}> {
  const ordenados = [...registrosColaborador].sort((a, b) =>
    a.fecha.localeCompare(b.fecha)
  );

  const cambios: Array<{
    id: string;
    tipo_incidencia: TipoIncidencia;
    descuento_prenomina: boolean;
  }> = [];

  let contadorRetardosMenores = 0;

  for (const reg of ordenados) {
    const esCandidatoRetardoMenor =
      Boolean(reg.hora_entrada_real) &&
      Boolean(reg.hora_salida_real) &&
      reg.minutos_retardo >= 11 &&
      reg.minutos_retardo <= 30 &&
      (reg.tipo_incidencia === 'RETARDO_MENOR' ||
        reg.tipo_incidencia === 'FALTA_ADMINISTRATIVA');

    if (!esCandidatoRetardoMenor) continue;

    const exento = esJustificacionExentaDeDescuento(reg.justificacion, reg.justificada);

    let nuevoTipo: TipoIncidencia;
    let nuevoDescuento: boolean;

    if (exento) {
      nuevoTipo = 'RETARDO_MENOR';
      nuevoDescuento = false;
    } else {
      contadorRetardosMenores += 1;
      if (contadorRetardosMenores % 3 === 0) {
        nuevoTipo = 'FALTA_ADMINISTRATIVA';
        nuevoDescuento = true;
      } else {
        nuevoTipo = 'RETARDO_MENOR';
        nuevoDescuento =
          reg.justificada && reg.justificacion?.tipo === 'Permiso sin goce de sueldo'
            ? true
            : false;
      }
    }

    if (
      nuevoTipo !== reg.tipo_incidencia ||
      nuevoDescuento !== reg.descuento_prenomina
    ) {
      cambios.push({
        id: reg.id,
        tipo_incidencia: nuevoTipo,
        descuento_prenomina: nuevoDescuento,
      });
    }
  }

  return cambios;
}
