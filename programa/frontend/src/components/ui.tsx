import type { ReactNode } from 'react';

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="card">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

export function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="field">
      <label>
        {label}
        {required && <span className="req"> *</span>}
      </label>
      {children}
    </div>
  );
}

interface InputBaseProps {
  label: string;
  value: string;
  onChange: (v: string) => void;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  /** Mensaje de advertencia que se muestra debajo del campo. */
  error?: string;
}

export function TextInput({
  label,
  value,
  onChange,
  type = 'text',
  required,
  disabled,
  placeholder,
  min,
  max,
  maxLength,
  inputMode,
  error,
}: InputBaseProps & {
  type?: 'text' | 'date' | 'number' | 'search' | 'password';
  min?: number;
  max?: number;
  maxLength?: number;
  inputMode?: 'text' | 'numeric' | 'tel' | 'decimal' | 'email';
}) {
  return (
    <Field label={label} required={required}>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        disabled={disabled}
        maxLength={maxLength}
        inputMode={inputMode}
        min={type === 'number' ? min ?? 1 : undefined}
        max={type === 'number' ? max : undefined}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error || (type === 'number' && value.trim().startsWith('-')) ? true : undefined}
      />
      {(error || (type === 'number' && value.trim().startsWith('-'))) && (
        <span className="field-error">
          {error || 'No se permiten números negativos.'}
        </span>
      )}
    </Field>
  );
}

export function TextArea({
  label,
  value,
  onChange,
  rows = 2,
  placeholder,
}: InputBaseProps & { rows?: number }) {
  return (
    <Field label={label}>
      <textarea
        rows={rows}
        value={value}
        placeholder={placeholder}
        onChange={(e) => onChange(e.target.value)}
      />
    </Field>
  );
}

export interface Opcion {
  value: string;
  label: string;
}

export function SelectInput({
  label,
  value,
  onChange,
  options,
  required,
  disabled,
}: InputBaseProps & { options: Opcion[] }) {
  return (
    <Field label={label} required={required}>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </Field>
  );
}

export function Check({
  label,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <label className={`chk ${disabled ? 'disabled' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span>{label}</span>
    </label>
  );
}

export function Alert({ children, variant = 'error' }: { children: ReactNode; variant?: 'error' | 'exito' }) {
  return <div className={`alert ${variant}`}>{children}</div>;
}

export function Cargando({ texto = 'Cargando…' }: { texto?: string }) {
  return <p className="cargando">{texto}</p>;
}

export function Btn({
  children,
  onClick,
  primary,
  ghost,
  danger,
  submit,
  type,
  disabled,
  cargando,
  variante,
}: {
  children: ReactNode;
  onClick?: () => void;
  primary?: boolean;
  ghost?: boolean;
  danger?: boolean;
  submit?: boolean;
  type?: 'button' | 'submit';
  disabled?: boolean;
  cargando?: boolean;
  variante?: string;
}) {
  const cls = ['btn'];
  if (primary || variante==='primary') cls.push('primary');
  if (ghost || variante==='ghost') cls.push('ghost');
  if (danger || variante==='danger') cls.push('danger');
  return (
    <button
      type={submit ? 'submit' : type ?? 'button'}
      className={cls.join(' ')}
      disabled={disabled || cargando}
      onClick={onClick}
    >
      {children}
    </button>
  );
}
export function Boton(props: Parameters<typeof Btn>[0]) {
  return <Btn {...props} />;
}

export function Campo({ label, required, children }: { label: string; required?: boolean; children: ReactNode }) {
  return <Field label={label} required={required}>{children}</Field>;
}

export function Select({ value, onChange, children, disabled }: { value: string | number; onChange: (v: string) => void; children: ReactNode; disabled?: boolean }) {
  return <select className="input" value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>{children}</select>;
}
