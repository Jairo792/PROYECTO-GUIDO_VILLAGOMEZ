import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock3, FileDown, Pencil, Trash2, XCircle } from 'lucide-react';
import { apiGet, apiPost, apiSend } from '../api/client';
import type { EstudianteDetalle } from '../api/types';
import { Alert, Btn, Cargando } from '../components/ui';
import EstadoInscripcion, { normalizarEstado } from '../components/EstadoInscripcion';
import { useAuth } from '../auth/AuthContext';
import { construirSecciones, nombreCompleto, type Par } from '../utils/ficha';
import { useCambiosRemotos } from '../utils/sincronizacion';

const tx = (v: unknown): string => (v == null || v === '' ? '' : String(v));
const fecha = (v: unknown): string =>
  typeof v === 'string' && v ? v.slice(0, 10).split('-').reverse().join('/') : '';

function SeccionDet({ titulo, pares }: { titulo: string; pares: Par[] }) {
  const visibles = pares.filter(([, v]) => v !== '');
  if (visibles.length === 0) return null;
  return (
    <div className="card">
      <h2>{titulo}</h2>
      <dl className="det-grid">
        {visibles.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export default function Detalle() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { sesion } = useAuth();
  const esTutor = sesion?.usuario.rol === 'TUTOR';
  const esDirector = sesion?.usuario.rol === 'ADMINISTRADOR';
  const [det, setDet] = useState<EstudianteDetalle | null>(null);
  const [error, setError] = useState('');
  const [exportando, setExportando] = useState(false);
  const [resolviendo, setResolviendo] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const d = await apiGet<EstudianteDetalle>(`/estudiantes/${id}`);
      setDet(d);
      setError('');
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  // Si otro dispositivo modifica esta ficha, se recarga automáticamente.
  useCambiosRemotos(['estudiantes', 'datos'], (cambio) => {
    if (cambio.recurso === 'datos' || String(cambio.id ?? '') === String(id)) {
      void cargar();
    }
  });

  async function eliminar() {
    if (!id) return;
    if (!window.confirm('¿Eliminar este estudiante y todos sus datos relacionados?')) return;
    try {
      await apiSend(`/estudiantes/${id}`, 'DELETE');
      navigate('/');
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (error)
    return (
      <>
        <Alert>{error}</Alert>
        <Link to="/">
          <ArrowLeft size={15} aria-hidden="true" /> Volver al listado
        </Link>
      </>
    );
  if (!det) return <Cargando />;

  const e = det.estudiante ?? {};
  const secciones = construirSecciones(det);
  const nombre = nombreCompleto(e);
  const codigo = tx(e['codigo_sie_cee']);
  const ga = det.gestion_academica;
  const control = (ga?.control_inscripcion ?? null) as Record<string, unknown> | null;
  const estadoAdmision = normalizarEstado(control?.['estado'] as string | undefined);
  const cursoTxt = ga?.curso
    ? `${tx(ga.curso['grado'])}º ${tx(ga.curso['paralelo'])} · Gestión ${tx(ga.curso['gestion'])}`
    : '';

  async function resolverAdmision(estado: 'Aprobado' | 'Rechazado') {
    if (!id || resolviendo) return;
    let observacion = '';
    if (estado === 'Rechazado') {
      const motivo = window.prompt('Motivo del rechazo (opcional):', '');
      if (motivo === null) return;
      observacion = motivo;
    } else if (!window.confirm('¿Aprobar la inscripción de este estudiante al grado/paralelo?')) {
      return;
    }
    setResolviendo(true);
    setError('');
    try {
      await apiPost(`/estudiantes/${id}/aprobacion`, { estado, observacion });
      await cargar();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setResolviendo(false);
    }
  }

  async function exportar() {
    if (exportando) return;
    setExportando(true);
    try {
      const { exportarFichaPDF } = await import('../utils/pdf');
      exportarFichaPDF({
        nombre,
        codigo,
        sexo: tx(e['sexo']),
        documento: `${tx(e['tipo_documento'])} ${tx(e['numero_documento'])}`.trim(),
        fechaNacimiento: fecha(e['fecha_nacimiento']),
        secciones,
      });
    } catch (err) {
      setError((err as Error).message || 'No se pudo generar el PDF.');
    } finally {
      setExportando(false);
    }
  }

  return (
    <>
      <div className="toolbar">
        <h1>
          {nombre} <span className="badge">{codigo}</span>
        </h1>
        <div className="row-actions" style={{ margin: 0 }}>
          <Btn ghost onClick={() => navigate('/')}>
            <ArrowLeft size={15} aria-hidden="true" />
            Volver
          </Btn>
          <Btn primary onClick={() => void exportar()} disabled={exportando}>
            <FileDown size={15} aria-hidden="true" />
            {exportando ? 'Generando PDF…' : 'Exportar PDF'}
          </Btn>
          {!esTutor && (
            <Btn ghost onClick={() => navigate(`/estudiantes/${id}/editar`)}>
              <Pencil size={15} aria-hidden="true" />
              Editar
            </Btn>
          )}
          {esDirector && (
            <Btn danger onClick={() => void eliminar()}>
              <Trash2 size={15} aria-hidden="true" />
              Eliminar
            </Btn>
          )}
        </div>
      </div>

      {error && <Alert>{error}</Alert>}

      {ga && (
        <div className={`card panel-admision ${estadoAdmision ?? 'sin-curso'}`}>
          <div className="panel-admision-info">
            <span className="panel-admision-titulo">
              {estadoAdmision === 'pendiente' && <Clock3 size={18} aria-hidden="true" />}
              {estadoAdmision === 'aprobado' && <CheckCircle2 size={18} aria-hidden="true" />}
              {estadoAdmision === 'rechazado' && <XCircle size={18} aria-hidden="true" />}
              <strong>Admisión a {cursoTxt}</strong>
              <EstadoInscripcion
                estado={control?.['estado'] as string | undefined}
                aprobadoPor={control?.['aprobado_por'] as string | undefined}
              />
            </span>
            <p className="hint" style={{ margin: '6px 0 0' }}>
              {estadoAdmision === 'pendiente' &&
                'La inscripción está pendiente. Solo el director de la unidad puede aprobarla.'}
              {estadoAdmision === 'aprobado' &&
                `Aprobada por ${tx(control?.['aprobado_por']) || 'el director de la unidad'}${
                  control?.['fecha_aprobacion'] ? ` el ${fecha(control['fecha_aprobacion'])}` : ''
                }.`}
              {estadoAdmision === 'rechazado' &&
                `Rechazada por ${tx(control?.['aprobado_por']) || 'el director de la unidad'}${
                  control?.['fecha_aprobacion'] ? ` el ${fecha(control['fecha_aprobacion'])}` : ''
                }.`}
              {control?.['observacion'] ? ` Observación: ${tx(control['observacion'])}` : ''}
            </p>
          </div>
          {esDirector && (
            <div className="row-actions" style={{ margin: 0 }}>
              {estadoAdmision !== 'aprobado' && (
                <Btn primary disabled={resolviendo} onClick={() => void resolverAdmision('Aprobado')}>
                  <CheckCircle2 size={15} aria-hidden="true" />
                  {resolviendo ? 'Procesando…' : 'Aprobar inscripción'}
                </Btn>
              )}
              {estadoAdmision !== 'rechazado' && (
                <Btn danger disabled={resolviendo} onClick={() => void resolverAdmision('Rechazado')}>
                  <XCircle size={15} aria-hidden="true" />
                  Rechazar
                </Btn>
              )}
            </div>
          )}
        </div>
      )}

      {secciones.map((s) => (
        <SeccionDet key={s.titulo} titulo={s.titulo} pares={s.pares} />
      ))}
    </>
  );
}