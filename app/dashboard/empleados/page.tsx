import FormularioAlta from '@/components/empleados/FormularioAlta';



export default function EmpleadosPage() {
  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-extrabold text-[#0b1c30]">Altas y Directorio de Personal</h1>
      <FormularioAlta />
    </div>
  );
}