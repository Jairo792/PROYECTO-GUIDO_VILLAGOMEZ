// Validaciones de tipo de dato para los campos del sistema.
//
// La idea es que la API no acepte datos que no correspondan al tipo de campo:
// números donde van nombres, letras donde van documentos, fechas imposibles,
// teléfonos con letras, etc. Cada función devuelve un mensaje de error o null
// si el valor es válido (o está vacío: la obligatoriedad se valida aparte).

const RE_NOMBRE = /^[\p{L}][\p{L}\s.'’\-]*$/u;
const RE_LUGAR = /^[\p{L}\d][\p{L}\d\s.,'’°ºª()\/#\-]*$/u;
const RE_ALFANUMERICO = /^[\p{L}\d][\p{L}\d\s.'’_#\/°ºª\-]*$/u;
const RE_CODIGO = /^[A-Za-z0-9][A-Za-z0-9._\-]*$/;
const RE_DIGITOS = /^\d+$/;
const RE_DOC_ALFANUM = /^[A-Za-z0-9\-]+$/;
const RE_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

export const TIPOS_DOCUMENTO = ['Cédula de Identidad', 'Pasaporte', 'Carnet de Identidad Extranjero'];
export const SEXOS = ['Femenino', 'Masculino'];
export const ROLES = ['ADMINISTRADOR', 'SECRETARIA', 'TUTOR'];

const vacio = (valor) => valor === undefined || valor === null || String(valor).trim() === '';

function texto(valor) {
  return String(valor).replace(/\s+/g, ' ').trim();
}

export function errorNombre(valor, { campo = 'El nombre', max = 100 } = {}) {
  if (vacio(valor)) return null;
  const v = texto(valor);
  if (v.length > max) return `${campo} no puede superar ${max} caracteres.`;
  if (!RE_NOMBRE.test(v)) {
    return `${campo} solo puede contener letras, espacios, puntos, apóstrofes y guiones (no números ni símbolos).`;
  }
  return null;
}

export function errorLugar(valor, { campo = 'El lugar', max = 100 } = {}) {
  if (vacio(valor)) return null;
  const v = texto(valor);
  if (v.length > max) return `${campo} no puede superar ${max} caracteres.`;
  if (!RE_LUGAR.test(v)) return `${campo} contiene caracteres no permitidos.`;
  return null;
}

export function errorAlfanumerico(valor, { campo = 'El campo', max = 50, min = 1 } = {}) {
  if (vacio(valor)) return null;
  const v = texto(valor);
  if (v.length < min) return `${campo} debe tener al menos ${min} carácter(es).`;
  if (v.length > max) return `${campo} no puede superar ${max} caracteres.`;
  if (!RE_ALFANUMERICO.test(v)) return `${campo} solo puede contener letras, números, espacios y signos como . ' - / #.`;
  return null;
}

export function errorCodigo(valor, { campo = 'El código', max = 50, min = 3 } = {}) {
  if (vacio(valor)) return null;
  const v = texto(valor);
  if (v.length < min) return `${campo} debe tener al menos ${min} caracteres.`;
  if (v.length > max) return `${campo} no puede superar ${max} caracteres.`;
  if (!RE_CODIGO.test(v)) return `${campo} solo puede contener letras, números, puntos, guiones y guion bajo.`;
  return null;
}

/**
 * Código SIE CEE: cuando es numérico se limita a 8 dígitos. Los códigos
 * antiguos con letras (por ejemplo "CEE-2026-101") se siguen aceptando para
 * no bloquear fichas ya registradas.
 */
export function errorCodigoSie(valor, { campo = 'El código SIE CEE', max = 8 } = {}) {
  if (vacio(valor)) return null;
  const v = texto(valor);
  if (RE_DIGITOS.test(v)) {
    if (v.length > max) return `${campo} no puede superar ${max} dígitos.`;
    return null;
  }
  return errorCodigo(v, { campo, max: 50, min: 3 });
}

export function errorDocumento(valor, { campo = 'El número de documento', tipoDocumento = '', max = 20 } = {}) {
  if (vacio(valor)) return null;
  const v = texto(valor);
  const esPasaporte = String(tipoDocumento).toLowerCase().includes('pasaporte');
  if (v.length > max) return `${campo} no puede superar ${max} caracteres.`;
  if (esPasaporte) {
    if (!RE_DOC_ALFANUM.test(v)) return `${campo} de pasaporte solo puede contener letras, números y guiones.`;
    if (v.length < 4) return `${campo} de pasaporte debe tener al menos 4 caracteres.`;
    return null;
  }
  if (!RE_DIGITOS.test(v)) return `${campo} debe contener solo números (sin letras, espacios ni símbolos).`;
  if (v.length < 4) return `${campo} debe tener al menos 4 dígitos.`;
  if (v.length > 9) return `${campo} debe tener como máximo 9 dígitos.`;
  return null;
}

export function errorTelefono(valor, { campo = 'El teléfono' } = {}) {
  if (vacio(valor)) return null;
  const v = texto(valor);
  if (v.length > 30) return `${campo} no puede superar 30 caracteres.`;
  if (v.startsWith('-')) return `${campo} no puede ser negativo.`;
  const limpio = v.replace(/[\s-]/g, '');
  if (!/^\+?\d{6,15}$/.test(limpio)) {
    return `${campo} debe contener entre 6 y 15 dígitos (puede usar +, espacios o guiones).`;
  }
  return null;
}

export function errorEntero(valor, { campo = 'El valor', min = null, max = null } = {}) {
  if (vacio(valor)) return null;
  const v = texto(valor);
  if (!/^-?\d+$/.test(v)) return `${campo} debe ser un número entero (sin letras ni decimales).`;
  const n = Number(v);
  if (n < 0) return `${campo} no puede ser negativo.`;
  if (min !== null && n < min) return `${campo} debe ser mayor o igual a ${min}.`;
  if (max !== null && n > max) return `${campo} debe ser menor o igual a ${max}.`;
  return null;
}

export function errorDecimal(valor, { campo = 'El valor', min = null, max = null } = {}) {
  if (vacio(valor)) return null;
  const v = texto(valor).replace(',', '.');
  if (v.startsWith('-')) return `${campo} no puede ser negativo.`;
  if (!/^\d+(\.\d+)?$/.test(v)) return `${campo} debe ser un número (sin letras).`;
  const n = Number(v);
  if (min !== null && n < min) return `${campo} debe ser mayor o igual a ${min}.`;
  if (max !== null && n > max) return `${campo} debe ser menor o igual a ${max}.`;
  return null;
}

export function errorFecha(valor, { campo = 'La fecha', noFutura = true, minYear = 1900 } = {}) {
  if (vacio(valor)) return null;
  const v = texto(valor);
  const m = RE_FECHA.exec(v);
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
  return null;
}

export function errorEnum(valor, permitidos, campo = 'El valor') {
  if (vacio(valor)) return null;
  const v = texto(valor);
  if (!permitidos.includes(v)) return `${campo} debe ser uno de: ${permitidos.join(', ')}.`;
  return null;
}
