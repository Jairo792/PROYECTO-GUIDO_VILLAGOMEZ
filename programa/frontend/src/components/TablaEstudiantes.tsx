import { Link, useNavigate } from 'react-router-dom';
import { Eye, Pencil, Trash2 } from 'lucide-react';
import type { EstudianteLista } from '../api/types';
import { Btn } from './ui';
import EstadoInscripcion from './EstadoInscripcion';
import { useAuth } from '../auth/AuthContext';

export const formatoFecha = (iso: string | null | undefined): string =>
  iso ? iso.slice(0, 10).split('-').reverse().join('/') : '—';

export default function TablaEstudiantes({
  items,
  onEliminar,
}: {
  items: EstudianteLista[];
  onEliminar: (id: number) => void;
}) {
  const navigate = useNavigate();
  const { sesion } = useAuth();
  const esTutor = sesion?.usuario.rol === 'TUTOR';
  const esDirector = sesion?.usuario.rol === 'ADMINISTRADOR';
  return (
    <div className="tabla-scroll tabla-scroll-cards">
      <table className="tabla tabla-apilada tabla-estudiantes">
      <thead>
        <tr>
          <th>Código SIE CEE</th>
          <th>Nombre completo</th>
          <th>Documento</th>
          <th>F. nacimiento</th>
          <th>Sexo</th>
          <th>Paralelo</th>
          <th>Admisión</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        {items.map((it) => (
          <tr key={it.id_estudiante}>
            <td data-label="Código SIE">{it.codigo_sie_cee}</td>
            <td data-label="Nombre">
              <Link to={`/estudiantes/${it.id_estudiante}`}>{it.nombre_completo}</Link>
            </td>
            <td data-label="Documento">
              {it.tipo_documento} {it.numero_documento}
            </td>
            <td data-label="Nacimiento">{formatoFecha(it.fecha_nacimiento)}</td>
            <td data-label="Sexo">{it.sexo}</td>
            <td data-label="Paralelo">
              {it.paralelo ? (
                <span className="badge-paralelo">
                  {it.grado ? `${it.grado}º ` : ''}
                  {it.paralelo}
                </span>
              ) : (
                '—'
              )}
            </td>
            <td data-label="Admisión">
              <EstadoInscripcion
                estado={it.estado_inscripcion}
                aprobadoPor={it.aprobado_por}
              />
            </td>
            <td className="acciones">
              <Btn ghost onClick={() => navigate(`/estudiantes/${it.id_estudiante}`)}>
                <Eye size={15} aria-hidden="true" />
                Ver
              </Btn>
              {!esTutor && (
                <>
                  <Btn ghost onClick={() => navigate(`/estudiantes/${it.id_estudiante}/editar`)}>
                    <Pencil size={15} aria-hidden="true" />
                    Editar
                  </Btn>
                  {esDirector && (
                    <Btn danger onClick={() => onEliminar(it.id_estudiante)}>
                      <Trash2 size={15} aria-hidden="true" />
                      Eliminar
                    </Btn>
                  )}
                </>
              )}
            </td>
          </tr>
        ))}
        </tbody>
      </table>
    </div>
  );
}