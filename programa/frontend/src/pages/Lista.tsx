import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardCheck, FileDown, Home, ListFilter, X } from 'lucide-react';
import { apiGet, apiSend } from '../api/client';
import type { EstudianteLista } from '../api/types';
import { Alert, Btn, Cargando } from '../components/ui';
import { normalizarEstado } from '../components/EstadoInscripcion';
import TablaEstudiantes from '../components/TablaEstudiantes';
import { useAuth } from '../auth/AuthContext';
import { useCambiosRemotos } from '../utils/sincronizacion';

export default function Lista() {
  const { sesion } = useAuth();
  const esDirector = sesion?.usuario.rol === 'ADMINISTRADOR';
  const [items, setItems] = useState<EstudianteLista[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [paralelo, setParalelo] = useState('');
  const [grado, setGrado] = useState('');
  const [estadoAdmision, setEstadoAdmision] = useState('');
  const [exportando, setExportando] = useState(false);

  const cargar = useCallback(async () => {
    try {
      setError('');
      const data = await apiGet<EstudianteLista[]>('/estudiantes');
      setItems(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Si otro dispositivo agrega/edita/elimina un estudiante, la lista se refresca.
  useCambiosRemotos(['estudiantes', 'datos'], () => {
    void cargar();
  });

  async function eliminar(id: number) {
    if (!window.confirm('¿Eliminar este estudiante y todos sus datos relacionados?')) return;
    try {
      await apiSend(`/estudiantes/${id}`, 'DELETE');
      await cargar();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  const grados = useMemo(() => {
    const s = new Set<number>();
    for (const it of items) if (it.grado) s.add(it.grado);
    return Array.from(s).sort((a, b) => a - b);
  }, [items]);

  // Paralelos disponibles: si hay grado elegido, solo los de ese grado.
  const paralelos = useMemo(() => {
    const m = new Map<string, number>();
    for (const it of items) {
      if (!it.paralelo) continue;
      if (grado !== '' && String(it.grado) !== grado) continue;
      m.set(it.paralelo, (m.get(it.paralelo) || 0) + 1);
    }
    return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [items, grado]);

  const filtrados = useMemo(
    () =>
      items.filter(
        (it) =>
          (paralelo === '' || it.paralelo === paralelo) &&
          (grado === '' || String(it.grado) === grado) &&
          (estadoAdmision === '' || normalizarEstado(it.estado_inscripcion) === estadoAdmision)
      ),
    [items, paralelo, grado, estadoAdmision]
  );

  const pendientes = useMemo(
    () => items.filter((it) => normalizarEstado(it.estado_inscripcion) === 'pendiente').length,
    [items]
  );

  const hayFiltro = paralelo !== '' || grado !== '' || estadoAdmision !== '';

  async function exportarPdf() {
    if (exportando || filtrados.length === 0) return;
    setError('');
    setExportando(true);
    try {
      const { exportarListadoEstudiantesPDF } = await import('../utils/pdf');
      const filtro = [grado ? `${grado}º` : '', paralelo].filter(Boolean).join(' ');
      exportarListadoEstudiantesPDF({ estudiantes: filtrados, filtro });
    } catch (e) {
      setError((e as Error).message || 'No se pudo generar el PDF.');
    } finally {
      setExportando(false);
    }
  }

  return (
    <>
      <div className="toolbar">
        <Link to="/" className="btn ghost">
          <Home size={15} aria-hidden="true" />
          Inicio
        </Link>
        <h1 style={{ margin: 0, fontSize: 20 }}>Estudiantes</h1>
        <span style={{ marginLeft: 'auto', color: 'var(--muted-foreground)', fontSize: 13 }}>
          {hayFiltro ? `${filtrados.length} de ${items.length}` : `${items.length} registrados`}
        </span>
        <Btn
          ghost
          onClick={() => void exportarPdf()}
          disabled={exportando || filtrados.length === 0}
        >
          <FileDown size={15} aria-hidden="true" />
          {exportando ? 'Generando PDF…' : 'Exportar PDF'}
        </Btn>
      </div>

      {esDirector && pendientes > 0 && (
        <div className="card aviso-admision">
          <span>
            <ClipboardCheck size={18} aria-hidden="true" />
            Hay <strong>{pendientes}</strong>{' '}
            {pendientes === 1
              ? 'inscripción pendiente'
              : 'inscripciones pendientes'}{' '}
            de aprobación del director de la unidad.
          </span>
          <Link to="/admisiones" className="btn primary">
            Revisar admisiones
          </Link>
        </div>
      )}

      <div className="card filtros-card">
        <h2>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ListFilter size={18} aria-hidden="true" />
            Filtrar por curso
          </span>
        </h2>
        <div className="filtro-paralelo">
          <label className="campo-filtro">
            <span>Grado</span>
            <select
              value={grado}
              onChange={(e) => {
                setGrado(e.target.value);
                setParalelo('');
              }}
            >
              <option value="">Todos</option>
              {grados.map((g) => (
                <option key={g} value={String(g)}>
                  {g}º
                </option>
              ))}
            </select>
          </label>
          <label className="campo-filtro">
            <span>Paralelo</span>
            <select value={paralelo} onChange={(e) => setParalelo(e.target.value)}>
              <option value="">{grado === '' ? 'Todos' : `Todos de ${grado}º`}</option>
              {paralelos.map(([p, n]) => (
                <option key={p} value={p}>
                  {grado !== '' ? `${grado}º ` : ''}
                  {p} ({n})
                </option>
              ))}
            </select>
          </label>
          <label className="campo-filtro">
            <span>Admisión</span>
            <select value={estadoAdmision} onChange={(e) => setEstadoAdmision(e.target.value)}>
              <option value="">Todas</option>
              <option value="pendiente">Pendientes</option>
              <option value="aprobado">Aprobadas</option>
              <option value="rechazado">Rechazadas</option>
            </select>
          </label>
          {hayFiltro && (
            <button
              type="button"
              className="btn ghost"
              onClick={() => {
                setParalelo('');
                setGrado('');
                setEstadoAdmision('');
              }}
            >
              <X size={15} aria-hidden="true" />
              Quitar filtro
            </button>
          )}
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      {cargando ? (
        <Cargando />
      ) : items.length === 0 ? (
        <div className="card">
          <p className="hint" style={{ margin: 0 }}>
            No hay estudiantes registrados. Use el botón “+ Nuevo estudiante” de la barra
            superior para agregar el primero.
          </p>
        </div>
      ) : filtrados.length === 0 ? (
        <div className="card">
          <p className="hint" style={{ margin: 0 }}>
            No hay estudiantes en ese paralelo.
          </p>
        </div>
      ) : (
        <TablaEstudiantes items={filtrados} onEliminar={(id) => void eliminar(id)} />
      )}
    </>
  );
}
