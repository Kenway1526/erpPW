export default function AsistenciasPage() {
  return (
    <div className="bg-white rounded-2xl p-8 border border-slate-200/80 shadow-2xs flex flex-col items-center justify-center text-center min-h-[320px] gap-3">
      <div className="w-12 h-12 rounded-xl bg-[#ffdcc7]/50 text-[#964900] flex items-center justify-center">
        <span className="material-symbols-outlined text-2xl">fact_check</span>
      </div>
      <h1 className="text-xl font-extrabold text-[#0b1c30]">
        Este es el módulo de Asistencias (Excel)
      </h1>
      <p className="text-xs text-slate-500">
        Ruta operativa: /dashboard/asistencias
      </p>
    </div>
  );
}