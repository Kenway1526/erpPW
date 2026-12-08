// Cálculo de nómina quincenal (Módulo 4). Funciones puras, sin Firebase.

// Tasas SIMPLIFICADAS para fines escolares: NO son las tablas oficiales
// del SAT (ISR) ni las cuotas reales del IMSS. Se aplican como porcentaje fijo.
export const CONFIG_NOMINA = {
  DIAS_QUINCENA: 15,
  TASA_ISR: 0.1,
  TASA_IMSS: 0.025,
};

const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export const redondear = (valor) => Math.round((valor + Number.EPSILON) * 100) / 100;

// Convierte cualquier captura a un número válido y no negativo.
const aNumero = (valor) => {
  const n = Number(valor);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// Periodo a partir de año, mes (1-12) y quincena (1 o 2). Id: "2026-12-Q1".
export function crearPeriodo(anio, mes, quincena) {
  const ultimoDia = new Date(anio, mes, 0).getDate();
  const diaInicio = quincena === 1 ? 1 : 16;
  const diaFin = quincena === 1 ? 15 : ultimoDia;
  const mm = String(mes).padStart(2, '0');

  return {
    id: `${anio}-${mm}-Q${quincena}`,
    anio,
    mes,
    quincena,
    diaInicio,
    diaFin,
    etiqueta: `${quincena === 1 ? '1ª' : '2ª'} quincena de ${MESES[mes - 1]} ${anio} (${diaInicio}–${diaFin})`,
  };
}

export function periodoDesdeId(id) {
  const coincidencia = /^(\d{4})-(\d{2})-Q([12])$/.exec(id || '');
  if (!coincidencia) return null;
  return crearPeriodo(Number(coincidencia[1]), Number(coincidencia[2]), Number(coincidencia[3]));
}

export function periodoActual(fecha = new Date()) {
  const quincena = fecha.getDate() <= 15 ? 1 : 2;
  return crearPeriodo(fecha.getFullYear(), fecha.getMonth() + 1, quincena);
}

export function sueldoBaseQuincenal(salarioDiario, diasLaborados = CONFIG_NOMINA.DIAS_QUINCENA) {
  return aNumero(salarioDiario) * aNumero(diasLaborados);
}

export function descuentoIncidencias(salarioDiario, faltas) {
  return aNumero(salarioDiario) * aNumero(faltas);
}

export function retenciones(baseGravable) {
  const base = aNumero(baseGravable);
  return {
    isr: base * CONFIG_NOMINA.TASA_ISR,
    imss: base * CONFIG_NOMINA.TASA_IMSS,
  };
}

// Neto = Sueldo base + Percepciones − Descuentos por incidencias − Retenciones (ISR / IMSS)
export function calcularRecibo(colaborador, captura = {}) {
  const salarioDiario = aNumero(colaborador?.salario_diario);
  const diasLaborados = aNumero(captura.diasLaborados ?? CONFIG_NOMINA.DIAS_QUINCENA);
  const faltas = aNumero(captura.faltas);
  const percepciones = aNumero(captura.percepciones);

  const sueldoBase = sueldoBaseQuincenal(salarioDiario, diasLaborados);
  const descuentos = descuentoIncidencias(salarioDiario, faltas);
  const { isr, imss } = retenciones(sueldoBase + percepciones - descuentos);
  const neto = Math.max(0, sueldoBase + percepciones - descuentos - isr - imss);

  return {
    salario_diario: redondear(salarioDiario),
    dias_laborados: diasLaborados,
    faltas,
    sueldo_base: redondear(sueldoBase),
    percepciones: redondear(percepciones),
    descuentos: redondear(descuentos),
    isr: redondear(isr),
    imss: redondear(imss),
    neto: redondear(neto),
  };
}

export const clabeValida = (clabe) => /^\d{18}$/.test(String(clabe ?? ''));

const formatoMXN = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' });
export const formatoMoneda = (valor) => formatoMXN.format(Number(valor) || 0);
