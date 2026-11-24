import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ClipboardCheck, Home, XCircle } from 'lucide-react';
import { apiGet, apiPost } from '../api/client';
import type { EstudianteLista } from '../api/types';
import { Alert, Btn, Cargando } from '../components/ui';
import EstadoInscripcion, { normalizarEstado } from '../components/EstadoInscripcion';
import { useCambiosRemotos } from '../utils/sincronizacion';

/**
 * Admisiones pendientes: el director de la unidad (ADMINISTRADOR) aprueba o
 * rechaza la inscripción de cada estudiante a su grado/paralelo.
 */
export default function Admisiones() {
  const [items, setItems] = useState<EstudianteLista[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [procesando, setProcesando] = useState<number | null>(null);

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

  useCambiosRemotos(['estudiantes', 'datos'], () => {
    void cargar();
  });

  const pendientes = useMemo(
    () => items.filter((it) => normalizarEstado(it.estado_inscripcion) === 'pendiente'),
    [items]
  );

  async function resolver(it: EstudianteLista, estado: 'Aprobado' | 'Rechazado') {
    if (procesando !== null) return;
    let observacion = '';
    if (estado === 'Rechazado') {
      const motivo = window.prompt('Motivo del rechazo (opcional):', '');
      if (motivo === null) return;
      observacion = motivo;
    } else if (
      !window.confirm(
        `¿Aprobar la inscripción de ${it.nombre_completo} a ${it.grado ?? ''}º ${it.paralelo ?? ''}?`
      )
    ) {
      return;
    }
    setProcesando(it.id_estudiante);
    setError('');
    try {
      await apiPost(`/estudiantes/${it.id_estudiante}/aprobacion`, { estado, observacion });
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProcesando(null);
    }
  }

  return (
    <>
      <div className="toolbar">
        <Link to="/" className="btn ghost">
          <Home size={15} aria-hidden="true" />
          Inicio
        </Link>
        <h1 style={{ margin: 0, fontSize: 20 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ClipboardCheck size={20} aria-hidden="true" />
            Admisiones
          </span>
        </h1>
        <span style={{ marginLeft: 'auto', color: 'var(--muted-foreground)', fontSize: 13 }}>
          {pendientes.length} pendiente{pendientes.length === 1 ? '' : 's'}
        </span>
      </div>

      {error && <Alert>{error}</Alert>}

      {cargando ? (
        <Cargando />
      ) : pendientes.length === 0 ? (
        <div className="card">
          <p className="hint" style={{ margin: 0 }}>
            No hay inscripciones pendientes de aprobación. Cuando la secretaría registre un
            estudiante en un grado/paralelo, la solicitud aparecerá aquí.
          </p>
        </div>
      ) : (
        <div className="tabla-scroll tabla-scroll-cards">
          <table className="tabla tabla-apilada tabla-estudiantes">
            <thead>
              <tr>
                <th>Código SIE CEE</th>
                <th>Nombre completo</th>
                <th>Curso solicitado</th>
                <th>Admisión</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {pendientes.map((it) => (
                <tr key={it.id_estudiante}>
                  <td data-label="Código SIE">{it.codigo_sie_cee}</td>
                  <td data-label="Nombre">
                    <Link to={`/estudiantes/${it.id_estudiante}`}>{it.nombre_completo}</Link>
                  </td>
                  <td data-label="Curso">
                    {it.paralelo ? (
                      <span className="badge-paralelo">
                        {it.grado ? `${it.grado}º ` : ''}
                        {it.paralelo}
                        {it.gestion ? ` · ${it.gestion}` : ''}
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td data-label="Admisión">
                    <EstadoInscripcion estado={it.estado_inscripcion} />
                  </td>
                  <td className="acciones">
                    <Btn
                      primary
                      disabled={procesando !== null}
                      onClick={() => void resolver(it, 'Aprobado')}
                    >
                      <CheckCircle2 size={15} aria-hidden="true" />
                      {procesando === it.id_estudiante ? 'Procesando…' : 'Aprobar'}
                    </Btn>
                    <Btn
                      danger
                      disabled={procesando !== null}
                      onClick={() => void resolver(it, 'Rechazado')}
                    >
                      <XCircle size={15} aria-hidden="true" />
                      Rechazar
                    </Btn>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
