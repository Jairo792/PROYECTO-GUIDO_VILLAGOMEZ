import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Save, X } from 'lucide-react';
import { apiGet, apiSend } from '../api/client';
import type { Catalogos, Draft, EstudianteDetalle, StepProps } from '../api/types';
import { Alert, Btn, Cargando } from '../components/ui';
import { useAuth } from '../auth/AuthContext';
import { detailToDraft, draftToPayload, draftVacio, validar } from '../utils/drafts';
import DatosPersonales from '../steps/DatosPersonales';
import DomicilioStep from '../steps/DomicilioStep';
import IdiomasStep from '../steps/IdiomasStep';
import FamiliaStep from '../steps/FamiliaStep';
import SaludStep from '../steps/SaludStep';
import CondicionStep from '../steps/CondicionStep';
import HogarStep from '../steps/HogarStep';
import InscripcionStep from '../steps/InscripcionStep';
import ServiciosStep from '../steps/ServiciosStep';
import TutoresStep from '../steps/TutoresStep';
import GestionAcademicaStep from '../steps/GestionAcademicaStep';

export default function Formulario() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { sesion } = useAuth();
  const puedeGestionAcademica =
    sesion?.usuario.rol === 'ADMINISTRADOR' || sesion?.usuario.rol === 'SECRETARIA';
  const [catalogos, setCatalogos] = useState<Catalogos | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [paso, setPaso] = useState(0);

  useEffect(() => {
    let cancel = false;
    (async () => {
      try {
        const cats = await apiGet<Catalogos>('/catalogos');
        if (cancel) return;
        setCatalogos(cats);
        if (id) {
          const det = await apiGet<EstudianteDetalle>(`/estudiantes/${id}`);
          if (!cancel) setDraft(detailToDraft(det, cats));
        } else {
          if (!cancel) setDraft(draftVacio(cats));
        }
      } catch (e) {
        if (!cancel) setError((e as Error).message);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [id]);

  if (!catalogos && !error)
    return <Cargando texto="Preparando el formulario…" />;
  if (!draft)
    return (
      <>
        {error && <Alert>{error}</Alert>}
        <Btn ghost onClick={() => navigate('/')}>
          ← Volver al listado
        </Btn>
      </>
    );

  async function guardar() {
    if (!draft) return;
    const errores = validar(draft);
    if (errores.length > 0) {
      setError(errores.join('\n'));
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setError('');
    setGuardando(true);
    try {
      const payload = draftToPayload(draft, catalogos ?? undefined);
      if (id) {
        await apiSend(`/estudiantes/${id}`, 'PUT', payload);
        navigate(`/estudiantes/${id}`);
      } else {
        const r = await apiSend<{ id_estudiante: number }>('/estudiantes', 'POST', payload);
        navigate(`/estudiantes/${r.id_estudiante}`);
      }
    } catch (e) {
      setError((e as Error).message);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setGuardando(false);
    }
  }

  const up: StepProps['up'] = (action) =>
    setDraft((p) => (p ? (typeof action === 'function' ? action(p) : action) : p));

  const props: StepProps = { d: draft, up };

  const pasos: { titulo: string; contenido: JSX.Element }[] = [
    {
      titulo: 'Datos personales y domicilio',
      contenido: (
        <>
          <DatosPersonales {...props} />
          <DomicilioStep {...props} />
          <IdiomasStep {...props} catalogos={catalogos!} />
          <FamiliaStep {...props} />
          <TutoresStep {...props} />
        </>
      ),
    },
    {
      titulo: 'Condiciones Educativas Especiales',
      contenido: (
        <>
          <SaludStep {...props} />
          <CondicionStep {...props} />
        </>
      ),
    },
    {
      titulo: 'Inscripcion y nivel',
      contenido: (
        <>
          <InscripcionStep {...props} />
          {puedeGestionAcademica && <GestionAcademicaStep {...props} />}
        </>
      ),
    },
    {
      titulo: 'Servicios de apoyo al estudiante',
      contenido: (
        <>
          <HogarStep {...props} />
          <ServiciosStep {...props} catalogos={catalogos!} />
        </>
      ),
    },
  ];

  const pasoActual = Math.min(paso, pasos.length - 1);

  return (
    <>
      <h1 style={{ fontSize: 20, marginTop: 0 }}>
        {id ? 'Editar estudiante' : 'Nuevo estudiante'}
      </h1>

      <div className="wizard-grid">
        <aside className="card steps">
          {pasos.map((p, i) => (
            <button
              key={p.titulo}
              type="button"
              className={`step-btn ${i === pasoActual ? 'active' : ''}`}
              onClick={() => setPaso(i)}
            >
              {i + 1}. {p.titulo}
            </button>
          ))}
        </aside>

        <section>
          <form
            onSubmit={(ev) => {
              ev.preventDefault();
              void guardar();
            }}
          >
            {error && <Alert>{error}</Alert>}
            {pasos[pasoActual].contenido}
            <div className="row-actions">
              <Btn ghost disabled={pasoActual === 0} onClick={() => setPaso(Math.max(0, pasoActual - 1))}>
                <ArrowLeft size={15} aria-hidden="true" />
                Anterior
              </Btn>
              {pasoActual < pasos.length - 1 && (
                <Btn primary type="button" onClick={() => setPaso(pasoActual + 1)}>
                  Siguiente
                  <ArrowRight size={15} aria-hidden="true" />
                </Btn>
              )}
              <span className="spacer" />
              <Btn primary submit disabled={guardando}>
                <Save size={15} aria-hidden="true" />
                {guardando ? 'Guardando…' : id ? 'Guardar cambios' : 'Registrar estudiante'}
              </Btn>
              <Btn ghost onClick={() => navigate(id ? `/estudiantes/${id}` : '/')}>
                <X size={15} aria-hidden="true" />
                Cancelar
              </Btn>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
