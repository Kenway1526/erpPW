// Punto de integración con el Módulo 3 (Asistencias), que todavía no existe.
// Debe devolver un objeto { [uid]: { diasLaborados, faltas, percepciones } } con las
// incidencias aprobadas del periodo. "diasLaborados" son los días pagables de la quincena;
// las faltas se descuentan aparte, así que no deben restarse de diasLaborados.
// Mientras no exista el Módulo 3 devuelve un objeto vacío y la captura es manual.
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- los usará el Módulo 3
export async function obtenerIncidencias(periodoId, sucursal) {
  return {};
}
