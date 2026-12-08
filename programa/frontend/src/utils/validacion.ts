// Validaciones de tipo de dato en el navegador (mismas reglas que el backend).
// Devuelven un mensaje de error o '' si el valor está vacío o es válido.

const RE_NOMBRE = /^[\p{L}][\p{L}\s.'’\-]*$/u;
const RE_LUGAR = /^[\p{L}\d][\p{L}\d\s.,'’°ºª()\/#\-]*$/u;
const RE_ALFANUMERICO = /^[\p{L}\d][\p{L}\d\s.'’_#\/°ºª\-]*$/u;
const RE_CODIGO = /^[A-Za-z0-9][A-Za-z0-9._\-]*$/;

const vacio = (valor: string | null | undefined) => !valor || valor.trim() === '';
const texto = (valor: string) => valor.replace(/\s+/g, ' ').trim();

export function errorNombre(valor: string, campo = 'El nombre', max = 100): string {
  if (vacio(valor)) return '';
  const v = texto(valor);
  if (v.length > max) return `${campo} no puede superar ${max} caracteres.`;
  if (!RE_NOMBRE.test(v)) {
    return `${campo} solo puede contener letras, espacios, puntos, apóstrofes y guiones (no números ni símbolos).`;
  }
  return '';
}

export function errorLugar(valor: string, campo = 'El lugar', max = 100): string {
  if (vacio(valor)) return '';
  const v = texto(valor);
  if (v.length > max) return `${campo} no puede superar ${max} caracteres.`;
  if (!RE_LUGAR.test(v)) return `${campo} contiene caracteres no permitidos.`;
  return '';
}

export function errorAlfanumerico(valor: string, campo = 'El campo', max = 50): string {
  if (vacio(valor)) return '';
  const v = texto(valor);
  if (v.length > max) return `${campo} no puede superar ${max} caracteres.`;
  if (!RE_ALFANUMERICO.test(v)) return `${campo} solo puede contener letras, números, espacios y signos como . ' - / #.`;
  return '';
}

export function errorCodigo(valor: string, campo = 'El código', max = 50, min = 3): string {
  if (vacio(valor)) return '';
  const v = texto(valor);
  if (v.length < min) return `${campo} debe tener al menos ${min} caracteres.`;
  if (v.length > max) return `${campo} no puede superar ${max} caracteres.`;
  if (!RE_CODIGO.test(v)) return `${campo} solo puede contener letras, números, puntos, guiones y guion bajo.`;
  return '';
}

/** Código SIE CEE: numérico limitado a 8 dígitos (los códigos antiguos con letras se aceptan). */
export function errorCodigoSie(valor: string, campo = 'El código SIE CEE', max = 8): string {
  if (vacio(valor)) return '';
  const v = texto(valor);
  if (/^\d+$/.test(v)) {
    if (v.length > max) return `${campo} no puede superar ${max} dígitos.`;
    return '';
  }
  return errorCodigo(v, campo, 50, 3);
}

export function errorDocumento(valor: string, campo = 'El número de documento', tipoDocumento = '', max = 20): string {
  if (vacio(valor)) return '';
  const v = texto(valor);
  const esPasaporte = tipoDocumento.toLowerCase().includes('pasaporte');
  if (v.length > max) return `${campo} no puede superar ${max} caracteres.`;
  if (esPasaporte) {
    if (!/^[A-Za-z0-9\-]+$/.test(v)) return `${campo} de pasaporte solo puede contener letras, números y guiones.`;
    if (v.length < 4) return `${campo} de pasaporte debe tener al menos 4 caracteres.`;
    return '';
  }
  if (!/^\d+$/.test(v)) return `${campo} debe contener solo números (sin letras, espacios ni símbolos).`;
  if (v.length < 4) return `${campo} debe tener al menos 4 dígitos.`;
  if (v.length > 9) return `${campo} debe tener como máximo 9 dígitos.`;
  return '';
}

export function errorTelefono(valor: string, campo = 'El teléfono'): string {
  if (vacio(valor)) return '';
  const v = texto(valor);
  if (v.length > 30) return `${campo} no puede superar 30 caracteres.`;
  if (v.startsWith('-')) return `${campo} no puede ser negativo.`;
  const limpio = v.replace(/[\s-]/g, '');
  if (!/^\+?\d{6,15}$/.test(limpio)) {
    return `${campo} debe contener entre 6 y 15 dígitos (puede usar +, espacios o guiones).`;
  }
  return '';
}

export function errorEntero(valor: string, campo = 'El valor', min: number | null = null, max: number | null = null): string {
  if (vacio(valor)) return '';
  const v = texto(valor);
  if (!/^-?\d+$/.test(v)) return `${campo} debe ser un número entero (sin letras ni decimales).`;
  const n = Number(v);
  if (n < 0) return `${campo} no puede ser negativo.`;
  if (min !== null && n < min) return `${campo} debe ser mayor o igual a ${min}.`;
  if (max !== null && n > max) return `${campo} debe ser menor o igual a ${max}.`;
  return '';
}

export function errorDecimal(valor: string, campo = 'El valor', min: number | null = null, max: number | null = null): string {
  if (vacio(valor)) return '';
  const v = texto(valor).replace(',', '.');
  if (v.startsWith('-')) return `${campo} no puede ser negativo.`;
  if (!/^\d+(\.\d+)?$/.test(v)) return `${campo} debe ser un número (sin letras).`;
  const n = Number(v);
  if (min !== null && n < min) return `${campo} debe ser mayor o igual a ${min}.`;
  if (max !== null && n > max) return `${campo} debe ser menor o igual a ${max}.`;
  return '';
}

export function errorFecha(valor: string, campo = 'La fecha', noFutura = true, minYear = 1900): string {
  if (vacio(valor)) return '';
  const v = texto(valor).slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (!m) return `${campo} debe tener el formato AAAA-MM-DD.`;
  const [anio, mes, dia] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) {
    return `${campo} no existe en el calendario (revise día y mes).`;
  }
  if (anio < minYear) return `${campo} no puede ser anterior a ${minYear}.`;
  if (noFutura) {
    const hoy = new Date();
    const hoyUTC = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
    if (fecha.getTime() > hoyUTC) return `${campo} no puede ser futura.`;
  }
  return '';
}
