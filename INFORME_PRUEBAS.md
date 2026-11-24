# Informe de pruebas y correcciones — FPJJ Seguimiento

**Fecha:** 20 de noviembre de 2026  
**Alcance:** API REST, permisos, validación de campos, concurrencia, respaldos, horarios y llenado real del formulario en navegador.  
**Base de datos de pruebas:** `fpjj_test` (creada desde `BdD_DEFINITIVA_8.sql`). La base real `bdd_definitiva` no fue modificada.  
**Resultado general:** los errores críticos encontrados fueron corregidos y todas las suites quedan en verde.

---

## 1. Resumen ejecutivo

| Suite | Casos | Aprobados | Fallidos |
|---|---:|---:|---:|
| API de seguridad y validación (`tests/seguridad.api.test.mjs`) | 57 | 57 | 0 |
| Suite original del backend (`programa/backend/tests`) | 58 | 58 | 0 |
| E2E de llenado de formulario en navegador (`tests/e2e/formulario.e2e.mjs`) | 21 | 21 | 0 |
| TypeScript del frontend (`tsc --noEmit`) | — | OK | 0 |

Se verificó el flujo completo en un navegador real (Chrome headless):

- Formulario vacío no se envía.
- Errores por campo visibles y correctos.
- Navegación entre los 4 pasos sin perder datos.
- Cambio claro/oscuro sin perder el formulario.
- Registro completo, consulta, edición y borrado.
- Duplicado de documento rechazado con mensaje claro.
- Tutor e idioma “Otro” se guardan y se recuperan.
- Domicilio, salud, gestión académica e internet se conservan.

---

## 2. Correcciones aplicadas

### Seguridad y control de acceso

| Problema | Corrección | Archivos |
|---|---|---|
| `/api/usuarios` abierto y con contraseñas en texto plano | Todo el router exige `ADMINISTRADOR`; se eliminó `contrasena`/`contrasenaVisible` de la API y de la memoria | `routes/usuarios.js`, `services/usuarios.service.js`, `api/types.ts`, `pages/Usuarios.tsx` |
| Secreto JWT por defecto predecible | `JWT_SECRET` obligatorio desde `.env`; si falta se genera uno aleatorio por ejecución. Se agregó un secreto aleatorio a `.env` y `.env.example` | `services/sesion.service.js`, `.env`, `.env.example` |
| Estudiantes legibles/creables/editables sin sesión | `GET` requiere sesión; `POST` y `PUT` requieren `ADMINISTRADOR` o `SECRETARIA`; `DELETE` sigue siendo solo del director | `routes/estudiantes.js` |
| Respaldos públicos | Todo `/api/backup` requiere `ADMINISTRADOR` | `routes/backup.js` |
| Horarios públicos | Todo `/api/horarios` requiere sesión | `routes/horarios.js` |
| Stream SSE público | `/api/eventos` exige token; el frontend lo envía por query (EventSource no admite cabeceras) | `routes/eventos.js`, `utils/sincronizacion.ts` |
| Descargas sin token desde el navegador | Descarga de respaldos y PDF de horarios ahora usan `fetch` con `Authorization` | `pages/Respaldo.tsx`, `api/horarios.ts` |
| CORS abierto a cualquier origen | Solo `localhost`, red privada y orígenes de `CORS_ORIGINS` | `app.js` |
| Sin cabeceras de seguridad | CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy` | `app.js` |
| Cuerpo JSON de 100 MB | Límite reducido a 10 MB | `app.js` |
| Login con tipos inválidos podía romper el proceso | Validación estricta de `usuario`/`contraseña` y `try/catch` | `controllers/auth.controller.js` |
| Bloqueo de login permanente y mapa sin límite | 5 intentos por IP+usuario, bloqueo temporal de 15 minutos y limpieza automática | `controllers/auth.controller.js` |

### Validación y consistencia de datos

| Problema | Corrección |
|---|---|
| Duplicados y errores de BD devolvían 500 | `responderError` traduce `23505→409`, `23514/23502/22001/22007/22008/22P02→400`; los errores no controlados devuelven 500 genérico |
| Talento extraordinario no se validaba (`talento` vs `talento_extraordinario`) | Se acepta el nombre real del formulario y se valida tipo y coeficiente |
| Internet no se guardaba (`internet` vs `acceso_internet`) | Se acepta el nombre del formulario y se guarda correctamente |
| Tipo de documento arbitrario y duplicados por mayúsculas/tildes | Catálogo cerrado y normalización (`cedula`, `CI`, `carnet de identidad` → `Cédula de Identidad`) |
| Teléfono negativo aceptado | Se rechaza explícitamente; también se corrigió la validación del frontend |
| XSS y textos largos en campos libres | Validación de longitud y caracteres para discapacidad, TEA, talento, familia, tutores, servicios, tecnología, internet, inscripción y modalidad indirecta |
| JSON malformado devolvía 500 | Ahora responde 400 con mensaje claro |
| GET de horarios creaba cursos | Un GET ya no inserta datos; el curso se crea al guardar |

### Formulario (frontend)

- Errores visibles por campo en nombres, apellido, documento y fecha de nacimiento.
- Errores visibles en teléfono y celular del domicilio.
- Edición de usuario ya no precarga la contraseña; el campo vacío conserva la actual.
- Se mantiene el resaltado del menú activo y el layout responsivo sin filas caídas.
- El cambio de tema conserva todo el formulario y la navegación entre pasos.

---

## 3. Pruebas E2E de llenado de formulario

Ejecutadas con Chrome headless contra un backend de prueba (`PGDATABASE=fpjj_test`, puerto 4100) y Vite de prueba (puerto 5199).

| # | Prueba | Resultado real | Estado |
|---:|---|---|---|
| 1 | Enviar formulario vacío | El navegador bloquea el envío y permanece en el formulario | ✅ |
| 2 | Apellido con números | Error de campo: solo letras | ✅ |
| 3 | Documento con letras | Error de campo: solo números | ✅ |
| 4 | Fecha de nacimiento futura | Error de campo: no puede ser futura | ✅ |
| 5 | Datos del paso 1 completos | Se conservan correctamente | ✅ |
| 6 | Cambio a tema oscuro | `data-theme="dark"` y todos los valores intactos | ✅ |
| 7 | Regreso a tema claro | Todos los valores intactos | ✅ |
| 8 | Domicilio completo | Departamento, provincia, calle y teléfonos se llenan | ✅ |
| 9 | Paso 2 (salud) | Carga y permite marcar datos de salud | ✅ |
| 10 | Volver al paso 1 | Los datos siguen presentes | ✅ |
| 11 | Paso 3 (gestión académica) | Gestión, grado, paralelo y tutor se llenan | ✅ |
| 12 | Paso 4 (internet) | Permite registrar acceso y frecuencia | ✅ |
| 13 | Guardar estudiante completo | Navega al detalle con nombre y documento correctos | ✅ |
| 14 | Abrir edición | Carga nombre, apellido, documento y celular guardados | ✅ |
| 15 | Guardar cambios de edición | El nombre nuevo se ve en el detalle | ✅ |
| 16 | Documento duplicado | Mensaje “Ya existe un estudiante con ese tipo y número de documento”, sin guardar | ✅ |
| 17 | Carnet de tutor con letras | Error de campo: solo números | ✅ |
| 18 | Idioma “Otro” | Muestra el campo para especificar | ✅ |
| 19 | Idioma “Otro” vacío | Bloquea el guardado con mensaje claro | ✅ |
| 20 | Tutor del formulario | Se guarda y se recupera con nombre, apellido, CI y parentesco | ✅ |
| 21 | Idioma “Otro” guardado | Se recupera como “Aymara” en la ficha | ✅ |

---

## 4. Pruebas de API (57 casos, todos en verde)

| Bloque | Casos | Qué se verificó |
|---|---:|---|
| Control de acceso | 14 | Usuarios solo admin; estudiantes con sesión; crear/editar solo director/secretaría; borrar solo director; aprobación solo director; token forjado rechazado; bloqueo temporal de login |
| Respaldos y horarios | 6 | Sin sesión → 401; guardar horario sin sesión → 401; GET no crea cursos; eventos sin token → 401 |
| CORS, cabeceras y JSON | 4 | Origen malicioso sin permiso; CSP y `X-Content-Type-Options`; JSON malformado → 400 |
| Validación de campos | 18 | Negativos, enormes, letras/números cruzados, emojis, espacios, 1001 caracteres, fechas imposibles/futuras/año 0, sexo inválido, SIE de 9 dígitos, teléfonos, tutores, complemento, gestión académica |
| Duplicados y concurrencia | 4 | Documento y SIE duplicados → 409; 100 envíos simultáneos con el mismo documento → 1 creado y 99 rechazados |
| SQLi, XSS y textos extremos | 4 | Búsqueda inmune a `' OR 1=1 --`; XSS rechazado; textos largos → 400 |
| Flujos y borrado | 5 | Ciclo completo; borrado con hijos sin huérfanos; edición y borrado simultáneos sin 500; IDs inválidos; módulos inexistentes |
| Datos del formulario | 2 | Acceso a internet se guarda; talento extraordinario inválido se rechaza |

---

## 5. Limitaciones y observaciones que no bloquean

1. **Usuarios en memoria:** las cuentas creadas se pierden al reiniciar. Persistirlas en una tabla con hash sería la siguiente mejora.
2. **Tutor ve todos los estudiantes:** la sesión es válida, pero no se filtra por tutor asignado. Si se requiere aislamiento por tutor, hay que agregar la relación y el filtro.
3. **Mismo número de documento con distinto complemento:** el esquema permite `1234567` y `1234567-1A` como registros distintos. Es una decisión del modelo de datos; si se desea bloquear, hay que cambiar el índice único.
4. **Sin auditoría persistente:** no queda historial de quién creó/editó/borró.
5. **Módulos inexistentes:** docentes, notas/correos y CRUD independiente de cursos no forman parte de esta aplicación.
6. **Rate limiting:** solo el login tiene límite; los demás endpoints no. Para producción conviene un límite general.
7. **CSP:** aplicada por el backend; el frontend en desarrollo se sirve con Vite. Al desplegar en producción conviene servir el frontend desde el mismo backend o un proxy con la misma política.

---

## 6. Cómo reproducir las pruebas

### API (base de datos de prueba)

```bash
cd FPJJ
set -a && . programa/backend/.env && set +a
export PGDATABASE=fpjj_test
node --test tests/seguridad.api.test.mjs
```

### Suite original del backend

```bash
cd FPJJ/programa/backend
PGDATABASE=fpjj_test npm test
```

### E2E del formulario

Terminal 1 (backend de prueba):

```bash
cd FPJJ/programa/backend
set -a && . ./.env && set +a
PGDATABASE=fpjj_test PORT=4100 node src/server.js
```

Terminal 2 (frontend de prueba):

```bash
cd FPJJ/programa/frontend
npx vite --config vite.e2e.config.mjs
```

Terminal 3:

```bash
node FPJJ/tests/e2e/formulario.e2e.mjs
```

La base `fpjj_test` se puede recrear con:

```bash
psql -d postgres -c 'DROP DATABASE IF EXISTS fpjj_test;'
psql -d postgres -c 'CREATE DATABASE fpjj_test;'
psql -d fpjj_test -f programa/BdD_DEFINITIVA_8.sql
```

---

## 7. Archivos modificados

**Backend**

- `programa/backend/src/app.js`
- `programa/backend/src/controllers/auth.controller.js`
- `programa/backend/src/routes/estudiantes.js`
- `programa/backend/src/routes/usuarios.js`
- `programa/backend/src/routes/horarios.js`
- `programa/backend/src/routes/backup.js`
- `programa/backend/src/routes/eventos.js`
- `programa/backend/src/services/sesion.service.js`
- `programa/backend/src/services/usuarios.service.js`
- `programa/backend/src/services/validacionCampos.js`
- `programa/backend/.env` y `.env.example` (JWT_SECRET)

**Frontend**

- `programa/frontend/src/api/types.ts`
- `programa/frontend/src/api/horarios.ts`
- `programa/frontend/src/pages/Usuarios.tsx`
- `programa/frontend/src/pages/Respaldo.tsx`
- `programa/frontend/src/steps/DatosPersonales.tsx`
- `programa/frontend/src/steps/DomicilioStep.tsx`
- `programa/frontend/src/utils/validacion.ts`
- `programa/frontend/src/utils/sincronizacion.ts`

**Pruebas**

- `tests/seguridad.api.test.mjs`
- `tests/e2e/formulario.e2e.mjs`
- `programa/frontend/vite.e2e.config.mjs`

---

## 8. Estado final

- Backend reiniciado con la configuración corregida.
- Frontend recompilado y verificado con TypeScript.
- Las pruebas ya no crean datos en la base real.
- Todas las suites de prueba y el flujo E2E del formulario terminan en verde.
