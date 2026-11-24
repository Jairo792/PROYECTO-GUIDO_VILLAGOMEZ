# Pruebas del sistema

Este documento resume las **reglas de negocio**, las **pruebas automáticas**
que las verifican y los **errores corregidos** durante la revisión.

---

## 1. Horarios: reglas que se validan

| # | Regla | Resultado esperado |
|---|-------|-------------------|
| 1 | Un **docente** no puede tener dos clases al mismo tiempo | Se rechaza el guardado (HTTP 409) |
| 2 | Un **aula** no puede alojar dos clases al mismo tiempo | Se rechaza el guardado (HTTP 409) |
| 3 | Un **curso** no puede tener dos clases en la misma franja | Se rechaza el guardado (HTTP 409) |
| 4 | Las clases **contiguas** (08:00-09:30 y 09:30-11:00) sí están permitidas | Se acepta (HTTP 200) |
| 5 | El mismo docente/aula en **otra gestión** no es conflicto | Se acepta (HTTP 200) |
| 6 | El docente se compara **sin importar mayúsculas, tildes ni espacios** | `" PROF.  núñez "` = `"Prof. Nunez"` |
| 7 | La hora de inicio debe ser **menor** que la de fin | Se rechaza (HTTP 400) |
| 8 | Las clases deben estar entre **06:00 y 22:00** | Se rechaza (HTTP 400) |
| 9 | Toda clase debe tener **materia** (catálogo o texto libre) | Se rechaza (HTTP 400) |
| 10 | El **día** debe ser LUNES..SÁBADO y las horas HH:MM | Se rechaza (HTTP 400) |
| 11 | Si el guardado se rechaza, **no se borra** el horario anterior | El curso conserva sus clases |

Además, la pantalla de horarios **avisa mientras se edita**: al cambiar el
docente, el aula, el día o la hora, la fila afectada se marca en rojo, aparece
el detalle del choque y el botón «Guardar horario» queda deshabilitado hasta
corregirlo. El guardado del servidor es la última barrera (nunca se acepta un
horario con choques).

### 1.1. Tipo de dato de cada campo

La app y la API rechazan valores que no corresponden al tipo del campo:

| Campo | Qué se acepta | Ejemplo rechazado |
|-------|---------------|-------------------|
| Nombres y apellidos (estudiante, tutor, docente) | Solo letras, espacios, puntos, apóstrofes y guiones | `Quispe123`, `4na`, `Ana #1` |
| Número de documento / carnet | Solo dígitos (mín. 4). En **pasaporte** se permiten letras y números | `ABC123`, `12.345.678`, `123` |
| Código SIE CEE | Letras, números, `.`, `-`, `_` | `COD 1`, `COD@1` |
| Teléfono y celular | 6 a 15 dígitos; se permiten `+`, espacios y guiones | `ABC12345`, `123` |
| Fechas | Fecha real del calendario, no futura (nacimientos), año ≥ 1900 | `2012-02-31`, `2999-01-01`, `10/05/2012` |
| Gestión, grado, capacidad, CI | Números enteros, sin letras ni decimales | `2026a`, `1.5` |
| Coeficiente intelectual | Número (admite decimales con punto o coma), 0–300 | `alto` |
| Sexo | `Femenino` o `Masculino` | `Otro` |
| Usuario de acceso | Letras, números, `.`, `-`, `_` (3–30) | `ana perez` |
| Contraseña | Mínimo 6 y máximo 72 caracteres | `123` |
| Aula | Letras, números, espacios y signos como `.`, `-`, `/`, `#` | `Aula <script>` |

Los campos de texto también tienen `maxLength` en el navegador y los campos
numéricos usan teclado numérico (`inputMode`) en dispositivos móviles. Los
mensajes indican el campo exacto y el motivo, por ejemplo:

> El apellido paterno solo puede contener letras, espacios, puntos, apóstrofes y guiones (no números ni símbolos).

---

## 2. Cómo ejecutar las pruebas

Requisitos: PostgreSQL encendido y `backend/.env` configurado (igual que para
arrancar el sistema).

```bash
cd programa/backend
npm test
```

Resultado esperado:

```text
ℹ tests 56
ℹ pass 56
ℹ fail 0
```

Las pruebas de integración usan datos temporales (gestiones **9901/9902**,
estudiantes `QA-TIPOS-*` / `QA-SSE-*` y usuarios `qa_usuario`) y **borran
todo** al terminar, por lo que no afectan los datos reales.

---

## 3. Archivos de prueba

| Archivo | Tipo | Qué cubre |
|---------|------|-----------|
| `backend/tests/horarioValidacion.test.js` | Unitaria (18 casos) | Formato de horas, rangos, normalización, solapamientos, conflictos docente/aula/curso, tipos de docente/aula y auditoría |
| `backend/tests/validacionCampos.test.js` | Unitaria (12 casos) | Validadores de nombres, documentos, teléfonos, códigos, enteros, decimales, fechas y enums |
| `backend/tests/horarios.api.test.js` | Integración (14 casos) | Guardar/rechazar horarios, choques, clases contiguas, otra gestión, rollback, `/validar` y `/auditar` |
| `backend/tests/tiposDatos.api.test.js` | Integración (11 casos) | Alta de estudiantes y usuarios con datos inválidos: números en nombres, letras en documentos, teléfonos y fechas; alta válida y limpieza |
| `backend/tests/eventos.api.test.js` | Integración (1 caso) | El canal SSE `/api/eventos` avisa a otros clientes cuando se guarda un estudiante |

La lógica de negocio vive en `backend/src/services/horarioValidacion.js` y
`backend/src/services/validacionCampos.js` (sin SQL), para poder probarla de
forma aislada. El formulario repite las reglas en
`frontend/src/utils/validacion.ts` para avisar antes de enviar.

La sincronización en vivo usa `backend/src/services/eventos.js` (bus de
cambios) y `frontend/src/utils/sincronizacion.ts` (suscripción SSE). Se activa
en las pantallas de listado, búsqueda, ficha, panel, usuarios, respaldo y
horarios. Ver [`RED_LOCAL.md`](RED_LOCAL.md).

---

## 4. Endpoints nuevos

| Método | Ruta | Descripción |
|--------|------|-------------|
| `GET` | `/api/horarios/auditar?gestion=2026` | Diagnóstico: lista los conflictos ya guardados (sin `gestion` revisa todo) |
| `POST` | `/api/horarios/validar` | Valida un horario **sin guardarlo**; es el que usa la pantalla para avisar en vivo. Responde 200 con `{ ok, errores, conflictos }`. Cuerpo: `{ gestion, grado, paralelo, items }` |

Ejemplos:

```bash
curl "http://localhost:4000/api/horarios/auditar?gestion=2026"

curl -X POST http://localhost:4000/api/horarios/validar \
  -H "Content-Type: application/json" \
  -d '{"gestion":2026,"grado":1,"paralelo":"A","items":[
        {"dia_semana":"LUNES","hora_inicio":"08:00","hora_fin":"09:30",
         "id_materia":1,"docente":"Prof. Rojas","aula":"Aula 1A"}]}'
```

`PUT /api/horarios/:gestion/:grado/:paralelo` ahora responde:

- **200**: horario guardado.
- **400**: datos inválidos (horas, día, materia, etc.).
- **409**: conflictos de docente, aula o curso. El cuerpo incluye
  `conflictos: [{ tipo, mensaje, fila, curso }]`.

---

## 5. Errores encontrados y corregidos

1. **No existía ninguna validación de choques.** Se podía guardar al mismo
   docente en varios cursos a la misma hora, o el mismo aula en dos cursos.
   → Se agregó la validación completa (reglas 1 a 3) antes de borrar/insertar
   las filas, dentro de una transacción.
2. **Las filas inválidas se descartaban en silencio.** El código hacía
   `continue` cuando faltaba la materia o las horas eran incorrectas: el
   usuario creía que se había guardado todo.
   → Ahora el guardado falla con un mensaje que indica la fila y el motivo.
3. **El horario anterior se podía perder.** El `DELETE` se ejecutaba antes de
   insertar; si fallaba una fila, quedaba el horario incompleto.
   → Todo ocurre en una transacción: si hay conflicto, se revierte y el
   horario anterior queda intacto.
4. **Dos guardados simultáneos podían duplicar un docente.** Dos usuarios
   podían validar a la vez y ambos guardar el mismo docente en la misma hora.
   → Se agregó un *lock* de PostgreSQL por gestión
   (`pg_advisory_xact_lock`) que serializa los guardados.
5. **Los datos de ejemplo tenían 864 conflictos** (432 de docente y 432 de
   aula) porque repetían los mismos docentes y aulas en todos los paralelos.
   → Se corrigieron con `corregir_conflictos_horarios.sql` (ver abajo). Tras
   ejecutarlo, la auditoría devuelve **0 conflictos**.
6. **El mensaje «Horario guardado correctamente» nunca se veía** (se borraba
   al recargar el horario) y además se mostraba con estilo de error.
   → Se corrigió el orden y se agregó el estilo de alerta exitosa.
7. **En el editor, al escribir una materia manual se seguía enviando la
   materia del catálogo** seleccionada antes. → Ahora se limpia el campo que
   no corresponde.
8. **`setup.js` no cargaba la base** por una variable mal escrita (`completo`
   en lugar de `nucleo`). → Corregido.
9. **No había aviso al editar.** El usuario solo se enteraba del choque al
   guardar. → Ahora se valida mientras se escribe (con un pequeño retardo),
   se marca la fila y el campo en rojo, se listan los choques y se bloquea el
   botón de guardar. Al guardar se vuelve a validar contra la base.
10. **El docente se comparaba con tildes distintas.** «Prof. Núñez» y «Prof.
    Nunez» se consideraban docentes diferentes. → La comparación ignora
    tildes, mayúsculas y espacios repetidos.
11. **La API aceptaba cualquier carácter en cualquier campo.** Se podía guardar
    `Quispe123` como apellido, `ABC123` como cédula, `abc` como teléfono o
    `2012-02-31` como fecha (PostgreSQL la rechazaba o la guardaba mal).
    → Se agregaron validadores de tipo en el backend
    (`validacionCampos.js`), con mensajes por campo, y las mismas reglas en el
    formulario antes de enviar.
12. **La fecha se validaba solo con el formato.** `2012-02-31` pasaba el filtro
    `AAAA-MM-DD` y la base la redondeaba a marzo. → Ahora se comprueba que la
    fecha exista en el calendario, no sea futura y no sea anterior a 1900.
13. **Editar un estudiante sin gestión académica era imposible.** El formulario
    traía la capacidad con valor 35 por defecto y eso hacía que la validación
    exigiera llenar curso, cupo, tutor y control. → La capacidad por defecto ya
    no cuenta como «datos cargados»; los 137 estudiantes existentes se pueden
    editar y guardar sin tocar la gestión académica.
14. **Los tipos de documento estaban escritos de tres formas distintas**
    (`Cedula`, `Cédula`, `Carnet`). → El formulario unifica las variantes y el
    selector siempre muestra una opción válida.
15. **El nombre de usuario y la contraseña no tenían reglas.** Se podían crear
    usuarios con espacios o contraseñas de un carácter. → Usuario alfanumérico
    (3–30) y contraseña de 6 a 72 caracteres.

---

## 6. Pruebas manuales en el navegador

Además de las pruebas automáticas, se verificó con Chrome (modo headless) el
flujo completo:

1. **Alta de estudiante con datos incorrectos**: apellido `Quispe123`, nombre
   `4na`, documento `ABC123`, tutor `Tutor 1` con carnet `12AB67`.
   → La app muestra los cinco errores, no guarda y se queda en el formulario.
2. **Corrección y guardado**: con los datos corregidos, el estudiante se
   registra correctamente y aparece su ficha.
3. **Horario con docente numérico** (`Prof. 123`): la fila se marca en rojo, se
   muestra el error y el botón de guardar queda deshabilitado.
4. **Edición de estudiantes existentes** (108, 1, 80 y 137): guardan sin
   cambios y sin errores, comprobando que las nuevas reglas no rompen los datos
   ya cargados.
5. **Dos "dispositivos" a la vez** (navegador + API, entrando por la IP de la
   red `http://192.168.1.22:5173`): al crear un estudiante desde uno, el listado
   del otro pasa de 137 a 138 sin recargar; al eliminarlo vuelve a 137.
6. **Horarios en vivo**: al cambiar el docente desde la API, la vista del
   navegador se actualiza sola; en modo **Editar** en cambio muestra el aviso
   «Otro dispositivo guardó cambios en este horario» para no pisar lo que se
   está escribiendo.
7. **Responsive**: se probó la app en un celular (390 px y 360 px) y en una
   tablet (768 px), verificando que no haya desborde horizontal, que el menú
   se abra/cierre, que los formularios queden en una columna y que los
   listados se vean como tarjetas en lugar de tablas cortadas.

---

## 7. Corrección de los datos de ejemplo

El script `corregir_conflictos_horarios.sql` asigna a cada curso un docente
propio y un aula propia, sin borrar ni mover clases:

```bash
psql -h localhost -U postgres -d bdd_definitiva \
     -f programa/corregir_conflictos_horarios.sql
```

Es idempotente y termina mostrando `conflictos_restantes = 0`.
