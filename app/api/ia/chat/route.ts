import { NextRequest, NextResponse } from 'next/server';

interface ContextoERP {
  totalColaboradores: number;
  activos: number;
  bajas: number;
  porSucursal: Record<string, { activos: number; costoDiario: number }>;
  expedientesCompletos: number;
  expedientesIncompletos: Array<{ numero: string; nombre: string; faltantes: string[] }>;
  totalIncidencias: number;
  detalleIncidencias: Array<{ numero: string; nombre: string; tipo: string; fecha: string }>;
  ultimaNominaTotal: number;
}

export async function POST(req: NextRequest) {
  try {
    const { pregunta, contexto } = (await req.json()) as {
      pregunta: string;
      contexto: ContextoERP;
    };

    if (!pregunta?.trim()) {
      return NextResponse.json({ error: 'La pregunta está vacía.' }, { status: 400 });
    }

    const apiKey = process.env.GEMINI_API_KEY?.trim();

    if (apiKey) {
      const systemPrompt = `Eres Kore AI, el asistente analítico exclusivo de Recursos Humanos, Expedientes NOM-151, Asistencias y Nómina de Kore HR ERP.

REGLAS ESTRICTAS DE ALCANCE (GUARDRAILS):
1. SOLO respondes consultas relacionadas con la gestión de personal, sucursales, expedientes digitales, asistencias, incidencias, nómina o reportes ejecutivos de la empresa.
2. Si el usuario pide chistes, entretenimiento, código ajeno, temas personales o cualquier consulta fuera del ámbito de RH/ERP, rechaza la solicitud en 2 líneas de forma profesional y sugiere qué indicadores operativos sí puedes analizar.
3. Basa tus cifras exclusivamente en los DATOS EN VIVO DE FIRESTORE proporcionados abajo. No inventes datos.

DATOS EN VIVO DE FIRESTORE:
${JSON.stringify(contexto, null, 2)}`;

      const response = await fetch(
        'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': apiKey,
          },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [{ text: `${systemPrompt}\n\nConsulta del usuario: ${pregunta}` }],
              },
            ],
            generationConfig: {
              temperature: 0.2,
              maxOutputTokens: 1024,
            },
          }),
        }
      );

      if (response.ok) {
        const data = await response.json();
        const texto =
          data?.candidates?.[0]?.content?.parts?.[0]?.text ||
          'No se pudo generar respuesta del modelo.';
        return NextResponse.json({ respuesta: texto, fuente: 'gemini-api' });
      } else {
        const errDetail = await response.text();
        console.error('Error Gemini API:', response.status, errDetail);
      }
    }

    const respuestaLocal = generarAnalisisLocal(pregunta, contexto);
    return NextResponse.json({ respuesta: respuestaLocal, fuente: 'motor-local' });
  } catch (error) {
    console.error('Error en /api/ia/chat:', error);
    return NextResponse.json(
      { error: 'Error interno al procesar la consulta.' },
      { status: 500 }
    );
  }
}

function generarAnalisisLocal(pregunta: string, ctx: ContextoERP): string {
  const q = pregunta.toLowerCase();

  if (q.includes('expediente') || q.includes('documento') || q.includes('nom-151') || q.includes('faltante')) {
    if (ctx.expedientesIncompletos.length === 0) {
      return `Todos los colaboradores activos (**${ctx.activos}**) tienen sus 4 documentos oficiales aprobados bajo cumplimiento NOM-151.`;
    }
    const lista = ctx.expedientesIncompletos
      .slice(0, 10)
      .map((e) => `- **${e.numero}** (${e.nombre}): faltan/pendientes -> *${e.faltantes.join(', ')}*`)
      .join('\n');
    return `### Auditoría Documental (NOM-151)\n- **Expedientes completos (4/4):** ${ctx.expedientesCompletos}\n- **Colaboradores con pendientes:** ${ctx.expedientesIncompletos.length}\n\n**Detalle prioritario:**\n${lista}`;
  }

  if (q.includes('sucursal') || q.includes('costo') || q.includes('salario') || q.includes('plantilla') || q.includes('nomina') || q.includes('nómina')) {
    const filas = Object.entries(ctx.porSucursal)
      .map(
        ([suc, info]) =>
          `- **${suc}:** ${info.activos} activos | Costo diario: **$${info.costoDiario.toLocaleString('es-MX', { minimumFractionDigits: 2 })}** | Proyección quincenal (15d): **$${(info.costoDiario * 15).toLocaleString('es-MX', { minimumFractionDigits: 2 })}**`
      )
      .join('\n');
    return `### Distribución Operativa por Sucursal\n- **Total registrados:** ${ctx.totalColaboradores} (${ctx.activos} activos, ${ctx.bajas} bajas)\n\n${filas}`;
  }

  if (q.includes('incidencia') || q.includes('retardo') || q.includes('falta') || q.includes('asistencia')) {
    if (ctx.totalIncidencias === 0) {
      return `No se registran incidencias de asistencia (retardos o faltas) cargadas actualmente en Firestore.`;
    }
    const lista = ctx.detalleIncidencias
      .slice(0, 8)
      .map((i) => `- **${i.fecha}** | **${i.numero}** (${i.nombre}): \`${i.tipo}\``)
      .join('\n');
    return `### Reporte de Incidencias Detectadas (${ctx.totalIncidencias} total)\n${lista}`;
  }

  if (q.includes('resumen') || q.includes('general') || q.includes('empresa') || q.includes('reporte') || q.includes('estado')) {
    const costoTotalDiario = Object.values(ctx.porSucursal).reduce((acc, s) => acc + s.costoDiario, 0);
    return `### Resumen Ejecutivo — Kore HR ERP
- **Plantilla Activa:** ${ctx.activos} colaboradores (${ctx.bajas} bajas históricas).
- **Masa Salarial Diaria:** $${costoTotalDiario.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN (Proyección quincenal base: $${(costoTotalDiario * 15).toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN).
- **Cumplimiento Documental:** ${ctx.expedientesCompletos} de ${ctx.activos} expedientes validados al 100%.
- **Incidencias Registradas:** ${ctx.totalIncidencias} eventos en bitácora.`;
  }

  return `Mi alcance está limitado exclusivamente al análisis operativo de **Kore HR ERP** (plantilla activa, costos por sucursal, auditoría documental NOM-151, incidencias y dispersión de nómina). 

Por favor, realiza una consulta relacionada con los indicadores de Recursos Humanos de la empresa.`;
}