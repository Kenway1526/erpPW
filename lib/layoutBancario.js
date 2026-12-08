// Layout de dispersión en CSV con formato GENÉRICO (CLABE, nombre, número, importe).
// No corresponde al layout oficial de ningún banco real.

const celda = (valor) => `"${String(valor ?? '').replace(/"/g, '""')}"`;

export function generarLayoutCSV(recibos) {
  const encabezado = ['clabe', 'nombre', 'numero_colaborador', 'importe_neto'];
  const lineas = recibos
    .filter((r) => r.clabe_valida)
    .map((r) => [r.clabe, r.nombre, r.numero_colaborador, Number(r.neto).toFixed(2)].map(celda).join(','));
  return [encabezado.join(','), ...lineas].join('\r\n');
}

export function descargarLayoutCSV(nomina) {
  // El BOM permite que Excel muestre bien los acentos.
  const blob = new Blob(['﻿' + generarLayoutCSV(nomina.recibos || [])], {
    type: 'text/csv;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = `dispersion_${nomina.periodo}_${nomina.sucursal}.csv`;
  document.body.appendChild(enlace);
  enlace.click();
  enlace.remove();
  URL.revokeObjectURL(url);
}
