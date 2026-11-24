import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const CHROME = '/usr/bin/google-chrome';
const PORT = 9225;
const APP = 'http://127.0.0.1:5199';
const API = 'http://127.0.0.1:4100';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const loginRes = await fetch(`${API}/api/auth/login`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ usuario: 'jairo', contrasena: 'Flores2026' }),
});
const login = await loginRes.json();
if (!login.token) throw new Error('No se pudo iniciar sesión: ' + JSON.stringify(login));

const chrome = spawn(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${PORT}`,
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-gpu',
  '--hide-scrollbars',
  'about:blank',
], { stdio: 'ignore' });

async function getTarget() {
  for (let i = 0; i < 60; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === 'page');
      if (page) return page;
    } catch {}
    await sleep(200);
  }
  throw new Error('No se pudo conectar con Chrome');
}

const page = await getTarget();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let id = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    const p = pending.get(m.id);
    pending.delete(m.id);
    m.error ? p.reject(new Error(JSON.stringify(m.error))) : p.resolve(m.result);
  }
};
const send = (method, params = {}) => {
  const myId = ++id;
  ws.send(JSON.stringify({ id: myId, method, params }));
  return new Promise((resolve, reject) => pending.set(myId, { resolve, reject }));
};
const evaluate = async (expression) => {
  const r = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
    userGesture: true,
  });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result.value;
};

async function esperar(condicion, ms = 8000, etiqueta = 'condición') {
  const fin = Date.now() + ms;
  while (Date.now() < fin) {
    if (await evaluate(`Boolean(${condicion})`)) return true;
    await sleep(100);
  }
  throw new Error(`Timeout esperando: ${etiqueta}`);
}

const resultados = [];
function anotar(prueba, ok, detalle = '') {
  resultados.push({ prueba, ok, detalle });
  console.log(`${ok ? 'OK ' : 'FALLA'} | ${prueba}${detalle ? ' | ' + detalle : ''}`);
}

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: `${APP}/` });
await sleep(1200);
await evaluate(`localStorage.setItem('cee-sesion', ${JSON.stringify(JSON.stringify(login))})`);
await send('Page.navigate', { url: `${APP}/estudiantes/nuevo` });
await sleep(1800);
await esperar(`document.querySelector('form')`, 8000, 'formulario');

// --- utilidades dentro de la página ---
const QA_SOURCE = `
window.__qa = {
  campo(label) {
    const labels = [...document.querySelectorAll('.field label')];
    const l = labels.find((x) => x.textContent.trim().startsWith(label));
    if (!l) return null;
    return l.parentElement.querySelector('input, select, textarea');
  },
  set(label, valor) {
    const el = this.campo(label);
    if (!el) throw new Error('No se encontró el campo: ' + label);
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype
      : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, valor);
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  },
  campoUltimo(label) {
    const labels = [...document.querySelectorAll('.field label')].filter((x) => x.textContent.trim().startsWith(label));
    if (!labels.length) return null;
    return labels[labels.length - 1].parentElement.querySelector('input, select, textarea');
  },
  setUltimo(label, valor) {
    const el = this.campoUltimo(label);
    if (!el) throw new Error('No se encontró el campo: ' + label);
    const proto = el.tagName === 'SELECT' ? HTMLSelectElement.prototype
      : el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, valor);
    el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  },
  valorUltimo(label) {
    const el = this.campoUltimo(label);
    return el ? el.value : null;
  },
  valor(label) {
    const el = this.campo(label);
    return el ? el.value : null;
  },
  errorDe(label) {
    const el = this.campo(label);
    if (!el) return null;
    const cont = el.closest('.field');
    const e = cont && cont.querySelector('.field-error');
    return e ? e.textContent.trim() : '';
  },
  clickTexto(texto) {
    const b = [...document.querySelectorAll('button, a')].find(
      (x) => x.textContent.trim().includes(texto) && !x.disabled
    );
    if (!b) throw new Error('No se encontró botón: ' + texto);
    b.click();
  },
  clickCheck(label) {
    const l = [...document.querySelectorAll('label.chk')].find((x) => x.textContent.trim().includes(label));
    if (!l) throw new Error('No se encontró check: ' + label);
    const i = l.querySelector('input');
    if (!i.checked) l.click();
  },
  paso(n) {
    const b = document.querySelectorAll('.step-btn')[n];
    if (!b) throw new Error('No existe paso ' + n);
    b.click();
  },
  alerta() {
    const a = document.querySelector('.alert.error, .alert');
    return a ? a.textContent.trim() : '';
  },
  texto() { return document.body.innerText; },
};
`;
await evaluate(QA_SOURCE);
await send('Page.addScriptToEvaluateOnNewDocument', { source: QA_SOURCE });

const marca = Date.now();
const doc = String(marca).slice(-9);
const sie = `E2E-${marca}`;
const nombre = 'PruebaEme';
const nuevoNombre = `${nombre}Editada`;

// 1) Campos obligatorios vacíos: el navegador debe bloquear el envío.
await evaluate(`window.__qa.clickTexto('Registrar estudiante')`);
await sleep(700);
const sigueEnFormulario = await evaluate(`location.pathname.endsWith('/nuevo')`);
anotar('Formulario vacío no se envía', sigueEnFormulario);

// 2) Errores por campo en datos personales.
await evaluate(`window.__qa.set('Apellido paterno', 'Perez123')`);
await sleep(250);
let err = await evaluate(`window.__qa.errorDe('Apellido paterno')`);
anotar('Apellido con números muestra error de campo', /letras/i.test(err || ''), err || 'sin mensaje');

await evaluate(`window.__qa.set('Número de documento', 'ABC123')`);
await sleep(250);
err = await evaluate(`window.__qa.errorDe('Número de documento')`);
anotar('Documento con letras muestra error de campo', /números/i.test(err || ''), err || 'sin mensaje');

await evaluate(`window.__qa.set('Fecha de nacimiento', '2999-01-01')`);
await sleep(250);
err = await evaluate(`window.__qa.errorDe('Fecha de nacimiento')`);
anotar('Fecha futura muestra error de campo', /futura/i.test(err || ''), err || 'sin mensaje');

// 3) Llenado válido del paso 1.
const datos = {
  'Código SIE CEE': sie,
  'Apellido paterno': 'Quispe',
  'Apellido materno': 'Mamani',
  'Primer nombre': nombre,
  'Segundo nombre': 'Lucía',
  'Fecha de nacimiento': '2012-05-10',
  'País': 'Bolivia',
  'Departamento': 'La Paz',
  'Provincia': 'Murillo',
  'Localidad': 'La Paz',
  'Número de documento': doc,
  'Complemento (máx. 2 caracteres)': '1A',
  'Lugar de expedición': 'La Paz',
};
for (const [label, value] of Object.entries(datos)) {
  await evaluate(`window.__qa.set(${JSON.stringify(label)}, ${JSON.stringify(value)})`);
  await sleep(40);
}
await evaluate(`window.__qa.set('Sexo', 'Femenino')`);
await sleep(150);

const antesTema = await evaluate(`({
  sie: window.__qa.valor('Código SIE CEE'),
  apellido: window.__qa.valor('Apellido paterno'),
  nombre: window.__qa.valor('Primer nombre'),
  documento: window.__qa.valor('Número de documento'),
  fecha: window.__qa.valor('Fecha de nacimiento'),
  pais: window.__qa.valor('País'),
})`);
anotar(
  'Datos del paso 1 se mantienen antes del cambio de tema',
  antesTema.sie === sie && antesTema.documento === doc && antesTema.nombre === nombre,
  JSON.stringify(antesTema)
);

// 4) Cambio de tema a oscuro y de vuelta, sin perder nada.
await evaluate(`document.querySelector('.theme-toggle').click()`);
await sleep(500);
const despuesTema = await evaluate(`({
  oscuro: document.documentElement.dataset.theme,
  sie: window.__qa.valor('Código SIE CEE'),
  apellido: window.__qa.valor('Apellido paterno'),
  nombre: window.__qa.valor('Primer nombre'),
  documento: window.__qa.valor('Número de documento'),
  fecha: window.__qa.valor('Fecha de nacimiento'),
  pais: window.__qa.valor('País'),
})`);
anotar('Tema oscuro sin perder el formulario', despuesTema.oscuro === 'dark' && JSON.stringify(despuesTema) === JSON.stringify({ oscuro: 'dark', ...antesTema }), JSON.stringify(despuesTema));

await evaluate(`document.querySelector('.theme-toggle').click()`);
await sleep(500);
const volvioClaro = await evaluate(`({
  oscuro: document.documentElement.dataset.theme,
  nombre: window.__qa.valor('Primer nombre'),
  documento: window.__qa.valor('Número de documento'),
})`);
anotar('Volver a tema claro sin perder el formulario', volvioClaro.oscuro === 'light' && volvioClaro.nombre === nombre && volvioClaro.documento === doc, JSON.stringify(volvioClaro));

// 5) Domicilio.
await evaluate(`window.__qa.clickCheck('Registrar domicilio')`);
await sleep(300);
const dom = {
  'Departamento': 'La Paz',
  'Provincia': 'Murillo',
  'Sección / Municipio': 'Central',
  'Localidad / Comunidad': 'La Paz',
  'Zona / Barrio / Villa': 'Sopocachi',
  'Avenida / Calle': 'Av. 6 de Agosto',
  'Número de vivienda': '123',
  'Teléfono': '22334455',
  'Celular': '71234567',
};
for (const [label, value] of Object.entries(dom)) {
  await evaluate(`window.__qa.setUltimo(${JSON.stringify(label)}, ${JSON.stringify(value)})`);
  await sleep(40);
}
anotar('Domicilio completo se puede llenar', (await evaluate(`window.__qa.valorUltimo('Celular')`)) === '71234567');

// 6) Navegación entre pasos conserva datos.
await evaluate(`window.__qa.clickTexto('Siguiente')`);
await sleep(500);
await esperar(`document.body.innerText.includes('Condiciones Educativas Especiales')`, 4000, 'paso 2');
await evaluate(`window.__qa.clickCheck('Registrar datos de salud')`);
await sleep(250);
anotar('Paso 2 carga y permite marcar salud', (await evaluate(`document.body.innerText.includes('Tiene seguro de salud')`)));

await evaluate(`window.__qa.paso(0)`);
await sleep(400);
const trasVolver = await evaluate(`window.__qa.valor('Primer nombre')`);
anotar('Volver al paso 1 conserva los datos', trasVolver === nombre, trasVolver || 'vacío');

// 7) Paso 3: inscripción y gestión académica.
await evaluate(`window.__qa.paso(2)`);
await sleep(500);
await esperar(`document.body.innerText.includes('Inscripcion y nivel') || document.body.innerText.includes('Inscripción y nivel')`, 4000, 'paso 3');
await evaluate(`window.__qa.set('Gestión', '2026')`);
await evaluate(`window.__qa.set('Grado', '1')`);
await evaluate(`window.__qa.set('Paralelo', 'A')`);
await evaluate(`window.__qa.set('CI del tutor (máx. 9 dígitos)', '7654321')`);
await evaluate(`window.__qa.set('Nombre del tutor', 'Tutor Responsable')`);
await evaluate(`window.__qa.set('Fecha', '2026-02-01')`);
await sleep(300);
anotar('Gestión académica del paso 3 se llena', (await evaluate(`window.__qa.valor('Paralelo')`)) === 'A');

// 8) Paso 4: internet.
await evaluate(`window.__qa.paso(3)`);
await sleep(500);
await esperar(`document.body.innerText.includes('Servicios de apoyo al estudiante')`, 4000, 'paso 4');
await evaluate(`window.__qa.clickCheck('Registrar acceso a internet')`);
await sleep(250);
await evaluate(`window.__qa.clickCheck('En la vivienda')`);
await sleep(200);
anotar('Paso 4 permite registrar internet', (await evaluate(`document.body.innerText.includes('Frecuencia de uso')`)));

// 9) Guardar.
await evaluate(`window.__qa.clickTexto('Registrar estudiante')`);
let guardado = true;
try {
  await esperar(`/^\\/estudiantes\\/\\d+$/.test(location.pathname)`, 12000, 'guardado y detalle');
} catch (e) {
  guardado = false;
  anotar('Guardar estudiante completo', false, (await evaluate(`window.__qa.alerta()`)) || e.message);
}

if (guardado) {
  const ruta = await evaluate(`location.pathname`);
  await esperar(`document.body.innerText.includes(${JSON.stringify(doc)}) && document.body.innerText.includes('Quispe')`, 10000, 'detalle cargado');
  const texto = await evaluate(`document.body.innerText`);
  anotar('Guardar estudiante completo', texto.includes('Quispe') && texto.includes(doc), ruta);

  // 10) Editar y guardar.
  const idCreado = ruta.split('/').pop();
  await evaluate(`history.pushState({}, '', '/estudiantes/${idCreado}/editar'); window.dispatchEvent(new PopStateEvent('popstate'))`);
  await sleep(1500);
  await esperar(`document.querySelector('form') && window.__qa.valor('Primer nombre') !== null`, 8000, 'formulario de edición');
  const cargado = await evaluate(`({
    nombre: window.__qa.valor('Primer nombre'),
    apellido: window.__qa.valor('Apellido paterno'),
    documento: window.__qa.valor('Número de documento'),
    telefono: window.__qa.valorUltimo('Celular'),
  })`);
  anotar(
    'Edición carga los datos guardados',
    cargado.nombre === nombre && cargado.apellido === 'Quispe' && cargado.documento === doc && cargado.telefono === '71234567',
    JSON.stringify(cargado)
  );

  await evaluate(`window.__qa.set('Primer nombre', ${JSON.stringify(nuevoNombre)})`);
  await sleep(200);
  await evaluate(`window.__qa.clickTexto('Guardar cambios')`);
  await esperar(`/^\\/estudiantes\\/\\d+$/.test(location.pathname) && !location.pathname.endsWith('/editar')`, 12000, 'guardado de edición');
  await esperar(`document.body.innerText.includes(${JSON.stringify(nuevoNombre)})`, 10000, 'detalle editado cargado');
  const textoEditado = await evaluate(`document.body.innerText`);
  anotar('Guardar cambios de edición', textoEditado.includes(nuevoNombre), 'nombre nuevo visible');

  // 11) Documento duplicado: debe mostrar error claro y no navegar.
  await send('Page.navigate', { url: `${APP}/estudiantes/nuevo` });
  await sleep(1500);
  await esperar(`document.querySelector('form') && window.__qa.valor('Primer nombre') !== null`, 8000, 'nuevo formulario');
  const dup = {
    'Código SIE CEE': `DUP-${marca}`,
    'Apellido paterno': 'Duplicado',
    'Primer nombre': 'Copia',
    'Fecha de nacimiento': '2011-03-03',
    'País': 'Bolivia',
    'Departamento': 'La Paz',
    'Provincia': 'Murillo',
    'Localidad': 'La Paz',
    'Número de documento': doc,
    'Complemento (máx. 2 caracteres)': '1A',
  };
  for (const [label, value] of Object.entries(dup)) {
    await evaluate(`window.__qa.set(${JSON.stringify(label)}, ${JSON.stringify(value)})`);
    await sleep(40);
  }
  await evaluate(`window.__qa.set('Sexo', 'Masculino')`);
  await sleep(200);
  await evaluate(`window.__qa.clickTexto('Registrar estudiante')`);
  await sleep(1800);
  const alertaDup = await evaluate(`window.__qa.alerta()`);
  const sigueNuevo = await evaluate(`location.pathname.endsWith('/nuevo')`);
  anotar(
    'Documento duplicado muestra error claro y no guarda',
    sigueNuevo && /ya existe/i.test(alertaDup),
    alertaDup || 'sin alerta'
  );

  const shot = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync('/tmp/formulario-e2e.png', Buffer.from(shot.data, 'base64'));
}


// ===================== ESCENARIO 2: tutor, idioma y validaciones =====================
const marca2 = Date.now();
const doc2 = String(marca2).slice(-9);
const sie2 = `TUT-${marca2}`;

await send('Page.navigate', { url: `${APP}/estudiantes/nuevo` });
await sleep(1500);
await esperar(`document.querySelector('form') && window.__qa.valor('Primer nombre') !== null`, 8000, 'formulario escenario 2');

const base2 = {
  'Código SIE CEE': sie2,
  'Apellido paterno': 'Flores',
  'Primer nombre': 'TutorPrueba',
  'Fecha de nacimiento': '2013-07-15',
  'País': 'Bolivia',
  'Departamento': 'La Paz',
  'Provincia': 'Murillo',
  'Localidad': 'La Paz',
  'Número de documento': doc2,
};
for (const [label, value] of Object.entries(base2)) {
  await evaluate(`window.__qa.set(${JSON.stringify(label)}, ${JSON.stringify(value)})`);
  await sleep(40);
}
await evaluate(`window.__qa.set('Sexo', 'Masculino')`);
await sleep(200);

await evaluate(`window.__qa.clickTexto('+ Agregar tutor')`);
await sleep(300);
await evaluate(`window.__qa.set('Nombre', 'TutorPrueba')`);
await evaluate(`window.__qa.setUltimo('Apellido paterno', 'Perez')`);
await evaluate(`window.__qa.set('Carnet de identidad (máx. 9 dígitos)', '12AB')`);
await sleep(250);
let errTutor = await evaluate(`window.__qa.errorDe('Carnet de identidad (máx. 9 dígitos)')`);
anotar('Carnet de tutor con letras muestra error', /solo debe tener números/i.test(errTutor || ''), errTutor || 'sin mensaje');
await evaluate(`window.__qa.set('Carnet de identidad (máx. 9 dígitos)', '7654321')`);
await evaluate(`window.__qa.set('Parentesco', 'Madre')`);
await sleep(250);

await evaluate(`window.__qa.set('Idioma', '-1')`);
await sleep(300);
const hayOtro = await evaluate(`document.body.innerText.includes('Especifique el idioma')`);
anotar('Idioma "Otro" muestra campo para especificar', hayOtro);

await evaluate(`window.__qa.clickTexto('Registrar estudiante')`);
await sleep(1000);
const alertaIdioma = await evaluate(`window.__qa.alerta()`);
anotar('Idioma "Otro" vacío bloquea el guardado', /idioma/i.test(alertaIdioma), alertaIdioma || 'sin alerta');

await evaluate(`window.__qa.set('Especifique el idioma', 'Aymara')`);
await sleep(250);
await evaluate(`window.__qa.clickTexto('Registrar estudiante')`);
let guardado2 = true;
try {
  await esperar(`/^\\/estudiantes\\/\\d+$/.test(location.pathname)`, 12000, 'guardado escenario 2');
} catch (e) {
  guardado2 = false;
  anotar('Guardar con tutor e idioma', false, (await evaluate(`window.__qa.alerta()`)) || e.message);
}
if (guardado2) {
  const ruta2 = await evaluate(`location.pathname`);
  const id2 = ruta2.split('/').pop();
  const token = login.token;
  const detalle2 = await fetch(`${API}/api/estudiantes/${id2}`, {
    headers: { Authorization: `Bearer ${token}` },
  }).then((r) => r.json());
  const tutorOk =
    Array.isArray(detalle2.tutores) &&
    detalle2.tutores.some((t) => t.nombre === 'TutorPrueba' && t.parentesco === 'Madre');
  const idiomaOk =
    Array.isArray(detalle2.idiomas) &&
    detalle2.idiomas.some((i) => i.idioma_aprendido_ninez === 'Aymara');
  anotar('Tutor del formulario se guarda y recupera', tutorOk, JSON.stringify(detalle2.tutores?.[0] || null));
  anotar('Idioma "Otro" se guarda y recupera', idiomaOk, JSON.stringify(detalle2.idiomas?.[0] || null));
}

console.log('\nRESUMEN_JSON ' + JSON.stringify(resultados));
ws.close();
chrome.kill();
