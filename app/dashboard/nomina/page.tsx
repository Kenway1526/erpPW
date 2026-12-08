import PanelNomina from '@/components/nomina/PanelNomina';

export default function NominaPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-extrabold text-[#0b1c30]">Nómina y Dispersión Única</h1>
        <p className="text-xs text-slate-500">
          Neto a dispersar = Sueldo base quincenal + Percepciones − Descuentos por incidencias − Retenciones (ISR / IMSS)
        </p>
      </div>
      <PanelNomina />
    </div>
  );
}
