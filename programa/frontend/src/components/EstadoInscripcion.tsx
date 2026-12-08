/** Normaliza los estados que puede tener una inscripción en la base de datos. */
export function normalizarEstado(estado: string | null | undefined): 'pendiente' | 'aprobado' | 'rechazado' | null {
  const v = String(estado ?? '').trim().toLowerCase();
  if (!v) return null;
  if (v === 'aprobado' || v === 'inscrito') return 'aprobado';
  if (v === 'rechazado') return 'rechazado';
  return 'pendiente';
}

export function etiquetaEstado(estado: string | null | undefined): string {
  const n = normalizarEstado(estado);
  if (n === 'aprobado') return 'Aprobado';
  if (n === 'rechazado') return 'Rechazado';
  if (n === 'pendiente') return 'Pendiente';
  return 'Sin curso';
}

/**
 * Insignia con el estado de admisión a un grado/paralelo.
 * Una inscripción nace "Pendiente" hasta que el director de la unidad la aprueba.
 */
export default function EstadoInscripcion({
  estado,
  aprobadoPor,
}: {
  estado?: string | null;
  aprobadoPor?: string | null;
}) {
  const n = normalizarEstado(estado);
  if (!n) return <span className="estado-inscripcion sin-curso">Sin curso</span>;
  const titulo =
    n === 'aprobado' && aprobadoPor
      ? `Aprobado por ${aprobadoPor}`
      : n === 'pendiente'
        ? 'Pendiente de aprobación del director de la unidad'
        : n === 'rechazado'
          ? 'Inscripción rechazada por el director de la unidad'
          : undefined;
  return (
    <span className={`estado-inscripcion ${n}`} title={titulo}>
      {etiquetaEstado(estado)}
    </span>
  );
}
