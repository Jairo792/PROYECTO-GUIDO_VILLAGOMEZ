import { Check, Section, SelectInput, TextInput } from '../components/ui';
import type { StepProps } from '../api/types';
import { errorFecha, errorLugar, errorNombre } from '../utils/validacion';

const TIPOS_DOC = ['Cédula de Identidad', 'Pasaporte', 'Carnet de Identidad Extranjero'];

export default function DatosPersonales({ d, up }: StepProps) {
  const e = d.estudiante;
  const set = (patch: Partial<typeof e>) =>
    up((p) => ({ ...p, estudiante: { ...p.estudiante, ...patch } }));

  const esPasaporte = e.tipo_documento.toLowerCase().includes('pasaporte');
  const doc = e.numero_documento.trim();
  const sie = e.codigo_sie_cee.trim();
  const errorSie =
    /^\d+$/.test(sie) && sie.length > 8
      ? 'El código SIE CEE debe tener como máximo 8 dígitos.'
      : '';
  const errorComplemento =
    e.complemento_documento.trim().length > 2
      ? 'El complemento debe tener como máximo 2 caracteres.'
      : '';
  const errorDocumento =
    !esPasaporte && doc && !/^\d+$/.test(doc)
      ? 'El número de documento solo debe tener números (sin letras ni símbolos).'
      : !esPasaporte && doc.length > 9
        ? 'El carnet debe tener como máximo 9 dígitos.'
        : '';
  const errorFechaNacimiento = errorFecha(e.fecha_nacimiento, 'La fecha de nacimiento', true, 1900);

  return (
    <>
      <Section title="Identificación del estudiante">
        <div className="form-grid">
          <TextInput
            label="Código SIE CEE"
            required
            value={e.codigo_sie_cee}
            onChange={(v) => set({ codigo_sie_cee: v })}
            placeholder="Ej. 80123456 (máx. 8 dígitos)"
            maxLength={50}
            error={errorSie}
          />
          <TextInput label="Apellido paterno" required value={e.apellido_paterno} onChange={(v) => set({ apellido_paterno: v })} maxLength={100} error={errorNombre(e.apellido_paterno, 'El apellido paterno', 100)} />
          <TextInput label="Apellido materno" value={e.apellido_materno} onChange={(v) => set({ apellido_materno: v })} maxLength={100} error={errorNombre(e.apellido_materno, 'El apellido materno', 100)} />
          <TextInput label="Primer nombre" required value={e.nombre1} onChange={(v) => set({ nombre1: v })} maxLength={100} error={errorNombre(e.nombre1, 'El primer nombre', 100)} />
          <TextInput label="Segundo nombre" value={e.nombre2} onChange={(v) => set({ nombre2: v })} maxLength={100} error={errorNombre(e.nombre2, 'El segundo nombre', 100)} />
          <SelectInput
            label="Sexo"
            required
            value={e.sexo}
            options={[
              { value: '', label: 'Seleccione…' },
              { value: 'Femenino', label: 'Femenino' },
              { value: 'Masculino', label: 'Masculino' },
            ]}
            onChange={(v) => set({ sexo: v })}
          />
          <TextInput
            label="Fecha de nacimiento"
            type="date"
            required
            value={e.fecha_nacimiento}
            onChange={(v) => set({ fecha_nacimiento: v })}
            error={errorFechaNacimiento}
          />
        </div>
      </Section>

      <Section title="Lugar de nacimiento">
        <div className="form-grid">
          <TextInput label="País" required value={e.pais_nacimiento} onChange={(v) => set({ pais_nacimiento: v })} maxLength={100} />
          <TextInput label="Departamento" required value={e.departamento_nacimiento} onChange={(v) => set({ departamento_nacimiento: v })} maxLength={100} />
          <TextInput label="Provincia" required value={e.provincia_nacimiento} onChange={(v) => set({ provincia_nacimiento: v })} maxLength={100} />
          <TextInput label="Localidad" required value={e.localidad_nacimiento} onChange={(v) => set({ localidad_nacimiento: v })} maxLength={100} />
        </div>
      </Section>

      <Section title="Documento de identidad">
        <div className="form-grid">
          <SelectInput
            label="Tipo de documento"
            required
            value={e.tipo_documento}
            options={TIPOS_DOC.map((t) => ({ value: t, label: t }))}
            onChange={(v) => set({ tipo_documento: v })}
          />
          <TextInput label="Número de documento" required value={e.numero_documento} onChange={(v) => set({ numero_documento: v })} maxLength={50} inputMode="numeric" error={errorDocumento} />
          <TextInput label="Complemento (máx. 2 caracteres)" value={e.complemento_documento} onChange={(v) => set({ complemento_documento: v })} placeholder="Ej. 1A" maxLength={2} error={errorComplemento} />
          <TextInput label="Lugar de expedición" value={e.lugar_expedicion_documento} onChange={(v) => set({ lugar_expedicion_documento: v })} placeholder="Ej. La Paz" maxLength={100} />
        </div>
      </Section>

      <Section title="Certificado de nacimiento">
        <Check
          label="Tiene certificado oficial de nacimiento"
          checked={e.tiene_certificado_nacimiento}
          onChange={(v) => set({ tiene_certificado_nacimiento: v })}
        />
        {e.tiene_certificado_nacimiento && (
          <div className="form-grid" style={{ marginTop: 10 }}>
            <TextInput label="Oficialía" required value={e.certificado_oficialia} onChange={(v) => set({ certificado_oficialia: v })} />
            <TextInput label="Libro" required value={e.certificado_libro} onChange={(v) => set({ certificado_libro: v })} maxLength={50} />
            <TextInput label="Partida" required value={e.certificado_partida} onChange={(v) => set({ certificado_partida: v })} maxLength={50} />
            <TextInput label="Folio" required value={e.certificado_folio} onChange={(v) => set({ certificado_folio: v })} maxLength={50} />
          </div>
        )}
      </Section>
    </>
  );
}
