import { useEffect, useRef } from 'react';
import { apiGet } from '../api/client';
import type { GestionAcademicaDraft, StepProps } from '../api/types';
import { Field, Section, SelectInput, TextInput } from '../components/ui';
import { useAuth } from '../auth/AuthContext';
import { errorNombre } from '../utils/validacion';

const ESTADOS = ['Pendiente', 'Aprobado', 'Rechazado'];

interface CursoInfo {
  curso: {
    id_curso: number;
    gestion: number;
    grado: number;
    paralelo: string;
  } | null;
  estudiantes_registrados: number;
}

export default function GestionAcademicaStep({ d, up }: StepProps) {
  const { sesion } = useAuth();
  const esDirector = sesion?.usuario.rol === 'ADMINISTRADOR';
  const ga = d.gestion_academica;
  const autoTutorHecho = useRef(false);

  const setCurso = (patch: Partial<GestionAcademicaDraft['curso']>) =>
    up((p) => ({
      ...p,
      gestion_academica: {
        ...p.gestion_academica,
        curso: { ...p.gestion_academica.curso, ...patch },
      },
    }));

  const setTutor = (patch: Partial<GestionAcademicaDraft['tutor']>) =>
    up((p) => ({
      ...p,
      gestion_academica: {
        ...p.gestion_academica,
        tutor: { ...p.gestion_academica.tutor, ...patch },
      },
    }));

  const setControl = (patch: Partial<GestionAcademicaDraft['control_inscripcion']>) =>
    up((p) => ({
      ...p,
      gestion_academica: {
        ...p.gestion_academica,
        control_inscripcion: { ...p.gestion_academica.control_inscripcion, ...patch },
      },
    }));

  const { gestion, grado, paralelo } = ga.curso;

  // Si en "Padre / Madre / Tutor" ya se registró un tutor, se reutiliza aquí
  // para no pedir los mismos datos dos veces.
  useEffect(() => {
    if (autoTutorHecho.current) return;
    if (ga.tutor.ci.trim() || ga.tutor.nombre.trim()) {
      autoTutorHecho.current = true;
      return;
    }
    const t = d.tutores.find(
      (x) =>
        /^\d{1,9}$/.test(x.carnet_identidad.trim()) &&
        Number(x.carnet_identidad.trim()) > 0
    );
    if (!t) return;
    autoTutorHecho.current = true;
    const nombre = [t.nombre, t.apellido_paterno, t.apellido_materno]
      .map((x) => x.trim())
      .filter(Boolean)
      .join(' ');
    setTutor({ ci: t.carnet_identidad.trim(), nombre });
  }, [d.tutores, ga.tutor.ci, ga.tutor.nombre]);

  // Consulta cuántos estudiantes hay registrados en el curso indicado.
  useEffect(() => {
    if (!gestion.trim() || !grado.trim() || !paralelo.trim()) return;
    let cancel = false;
    const timer = window.setTimeout(async () => {
      try {
        const info = await apiGet<CursoInfo>(
          `/catalogos/curso?gestion=${encodeURIComponent(gestion.trim())}` +
            `&grado=${encodeURIComponent(grado.trim())}` +
            `&paralelo=${encodeURIComponent(paralelo.trim())}`
        );
        if (cancel) return;
        const valor =
          info.estudiantes_registrados == null ? '0' : String(info.estudiantes_registrados);
        up((p) =>
          p.gestion_academica.estudiantes_registrados === valor
            ? p
            : { ...p, gestion_academica: { ...p.gestion_academica, estudiantes_registrados: valor } }
        );
      } catch {
        /* Si falla la consulta, se conserva el valor previo. */
      }
    }, 400);
    return () => {
      cancel = true;
      window.clearTimeout(timer);
    };
  }, [gestion, grado, paralelo]);

  // Los cupos disponibles siempre son: capacidad − estudiantes registrados.
  const capacidadNum = ga.cupo.capacidad.trim() === '' ? null : Number(ga.cupo.capacidad);
  const registradosNum =
    ga.estudiantes_registrados.trim() === '' ? 0 : Number(ga.estudiantes_registrados);
  const disponibleCalculado =
    capacidadNum === null || !Number.isFinite(capacidadNum)
      ? ''
      : String(Math.max(0, capacidadNum - (Number.isFinite(registradosNum) ? registradosNum : 0)));

  useEffect(() => {
    up((p) => {
      const cap = p.gestion_academica.cupo.capacidad.trim();
      const reg = p.gestion_academica.estudiantes_registrados.trim();
      const capN = cap === '' ? null : Number(cap);
      const regN = reg === '' ? 0 : Number(reg);
      const val =
        capN === null || !Number.isFinite(capN)
          ? ''
          : String(Math.max(0, capN - (Number.isFinite(regN) ? regN : 0)));
      if (val === p.gestion_academica.cupo.disponible) return p;
      return {
        ...p,
        gestion_academica: {
          ...p.gestion_academica,
          cupo: { ...p.gestion_academica.cupo, disponible: val },
        },
      };
    });
  }, [ga.cupo.capacidad, ga.estudiantes_registrados, up]);

  return (
    <Section title="Gestión académica">
      <p className="hint">
        Registre el curso, el cupo, el tutor y el control de inscripción del estudiante.
      </p>

      <div className="nested">
        <div className="nested-head">
          <strong>Curso</strong>
        </div>
        <div className="form-grid">
          <TextInput
            label="Gestión"
            type="number"
            value={ga.curso.gestion}
            onChange={(v) => setCurso({ gestion: v })}
            placeholder="Ej. 2026"
            maxLength={4}
          />
          <TextInput
            label="Grado"
            type="number"
            value={ga.curso.grado}
            onChange={(v) => setCurso({ grado: v })}
            placeholder="Ej. 1"
            maxLength={2}
          />
          <TextInput
            label="Paralelo"
            value={ga.curso.paralelo}
            onChange={(v) => setCurso({ paralelo: v })}
            placeholder="Ej. A"
            maxLength={30}
          />
        </div>
      </div>

      <div className="nested">
        <div className="nested-head">
          <strong>Cupo</strong>
        </div>
        <div className="form-grid">
          <Field label="Capacidad (máx. 35)">
            <input type="text" value={ga.cupo.capacidad || '35'} readOnly disabled />
          </Field>
          <Field label="Cupos disponibles (capacidad − registrados)">
            <input type="text" value={disponibleCalculado || '0'} readOnly disabled />
          </Field>
        </div>
        <Field label="Estudiantes registrados en ese curso">
          <input type="text" value={ga.estudiantes_registrados || '0'} readOnly disabled />
        </Field>
      </div>

      <div className="nested">
        <div className="nested-head">
          <strong>Tutor responsable de la inscripción</strong>
        </div>
        <p className="hint" style={{ marginTop: 0 }}>
          Se completa automáticamente con el primer tutor de la sección «Padre / Madre /
          Tutor». Si lo deja vacío, se usará ese mismo tutor.
        </p>
        <div className="form-grid">
          <TextInput
            label="CI del tutor (máx. 9 dígitos)"
            type="number"
            value={ga.tutor.ci}
            onChange={(v) => setTutor({ ci: v })}
            placeholder="Ej. 1234567"
            maxLength={20}
            error={
              ga.tutor.ci.trim() &&
              (!/^\d+$/.test(ga.tutor.ci.trim()) || ga.tutor.ci.trim().length > 9)
                ? 'La CI debe tener como máximo 9 dígitos (solo números).'
                : ''
            }
          />
          <TextInput
            label="Nombre del tutor"
            value={ga.tutor.nombre}
            onChange={(v) => setTutor({ nombre: v })}
            placeholder="Nombre y apellidos"
            maxLength={150}
            error={
              ga.tutor.nombre.trim()
                ? errorNombre(ga.tutor.nombre, 'El nombre del tutor', 150)
                : ''
            }
          />
        </div>
      </div>

      <div className="nested">
        <div className="nested-head">
          <strong>Control de inscripción</strong>
        </div>
        {esDirector ? (
          <div className="form-grid">
            <SelectInput
              label="Estado de admisión (director)"
              value={ga.control_inscripcion.estado}
              options={[
                { value: '', label: 'Pendiente' },
                ...ESTADOS.map((x) => ({ value: x, label: x })),
              ]}
              onChange={(v) => setControl({ estado: v })}
            />
            <TextInput
              label="Fecha"
              type="date"
              value={ga.control_inscripcion.fecha}
              onChange={(v) => setControl({ fecha: v })}
            />
          </div>
        ) : (
          <>
            <div className="form-grid">
              <Field label="Estado de admisión">
                <input
                  type="text"
                  value={ga.control_inscripcion.estado || 'Pendiente'}
                  readOnly
                  disabled
                />
              </Field>
              <TextInput
                label="Fecha"
                type="date"
                value={ga.control_inscripcion.fecha}
                onChange={(v) => setControl({ fecha: v })}
              />
            </div>
            <p className="hint" style={{ margin: '8px 0 0' }}>
              La inscripción quedará <strong>pendiente</strong> hasta que el director de la
              unidad la apruebe. Solo el director puede cambiar este estado.
            </p>
          </>
        )}
      </div>
    </Section>
  );
}
