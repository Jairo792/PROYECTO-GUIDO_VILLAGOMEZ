import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, Database, Plus, UserPlus, Users } from 'lucide-react';
import { apiGet } from '../api/client';
import type { EstudianteLista } from '../api/types';
import { Alert, Cargando } from '../components/ui';
import { normalizarEstado } from '../components/EstadoInscripcion';
import { useAuth } from '../auth/AuthContext';
import { useCambiosRemotos } from '../utils/sincronizacion';

export default function Dashboard() {
  const { sesion } = useAuth();
  const esAdmin = sesion?.usuario.rol === 'ADMINISTRADOR';
  const esTutor = sesion?.usuario.rol === 'TUTOR';
  const [items, setItems] = useState<EstudianteLista[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const pendientes = useMemo(
    () => items.filter((it) => normalizarEstado(it.estado_inscripcion) === 'pendiente').length,
    [items]
  );

  const cargar = useCallback(async () => {
    try {
      const data = await apiGet<EstudianteLista[]>('/estudiantes');
      setItems(data);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // El contador se actualiza solo si otro dispositivo registra cambios.
  useCambiosRemotos(['estudiantes', 'datos'], () => {
    void cargar();
  });

  return (
    <>
      <div className="dash-hero">
        <h1>Registro de Estudiantes</h1>
        <p>Gestión de fichas estudiantiles · Educación Especial</p>
      </div>

      {error && <Alert>{error}</Alert>}

      {cargando ? (
        <Cargando texto="Cargando resumen…" />
      ) : (
        <>
          <div className="stat-card stat-total">
            <span className="stat-num">{items.length}</span>
            <span className="stat-lab">Estudiantes registrados</span>
          </div>

          <div className="dash-grid">
            {!esTutor && (
              <Link to="/estudiantes/nuevo" className="dash-act-link">
                <span className="dash-act-title">
                  <Plus size={20} aria-hidden="true" />
                  Nuevo estudiante
                </span>
                <span className="dash-act-sub">Registrar la ficha de un nuevo estudiante</span>
              </Link>
            )}

            <Link to="/estudiantes" className="dash-act-link dash-act-ghost">
              <span className="dash-act-title">
                <Users size={20} aria-hidden="true" />
                Ver estudiantes
              </span>
              <span className="dash-act-sub">Listado y búsqueda por nombre, CI o código SIE</span>
            </Link>

            {esAdmin && (
              <Link to="/admisiones" className="dash-act-link dash-act-ghost">
                <span className="dash-act-title">
                  <ClipboardCheck size={20} aria-hidden="true" />
                  Admisiones{pendientes > 0 ? ` · ${pendientes} pendiente${pendientes === 1 ? '' : 's'}` : ''}
                </span>
                <span className="dash-act-sub">
                  Aprobar o rechazar la inscripción de estudiantes a un grado/paralelo
                </span>
              </Link>
            )}

            {esAdmin && (
              <Link to="/usuarios" className="dash-act-link dash-act-ghost">
                <span className="dash-act-title">
                  <UserPlus size={20} aria-hidden="true" />
                  Nuevos tutores
                </span>
                <span className="dash-act-sub">
                  Agregar, editar y eliminar usuarios con su rol
                </span>
              </Link>
            )}

            {esAdmin && (
              <Link to="/respaldo" className="dash-act-link dash-act-ghost">
                <span className="dash-act-title">
                  <Database size={20} aria-hidden="true" />
                  Copias de seguridad
                </span>
                <span className="dash-act-sub">
                  Crear, descargar y restaurar copias cifradas de los datos
                </span>
              </Link>
            )}
          </div>
        </>
      )}
    </>
  );
}