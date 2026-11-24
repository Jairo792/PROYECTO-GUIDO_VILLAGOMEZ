# Base de datos · puesta en marcha

Guía para dejar PostgreSQL listo y verificar que el sistema funciona.
Probada con **PostgreSQL 17** y el esquema `programa/BdD_DEFINITIVA_8.sql`
(27 tablas: 25 del registro + `Materia` y `Horario`).

---

## 1. Requisitos

- **PostgreSQL 14 o superior** instalado y en ejecución.
- Usuario de PostgreSQL con permiso para crear bases de datos (por defecto
  `postgres`).
- **Node.js 18 o superior** (solo para backend/frontend y para el instalador).

Comprobar que PostgreSQL responde:

```bash
psql --version
pg_isready
```

---

## 2. Opción automática (recomendada)

Desde la carpeta `programa`:

```bash
cd programa
node setup.js
```

El instalador:

1. Pide los datos de conexión y crea `programa/backend/.env`
   (incluido un `JWT_SECRET` aleatorio).
2. Instala las dependencias del backend y del frontend.
3. Crea la base de datos si no existe.
4. Carga el esquema desde `BdD_DEFINITIVA_8.sql`.
5. Arranca backend y frontend.

Si solo quieres preparar todo **sin arrancar** los servidores:

```bash
# Linux / macOS
SETUP_ONLY=1 node setup.js

# Windows PowerShell
$env:SETUP_ONLY=1; node setup.js
```

Al terminar, el sistema queda en <http://localhost:5173> y la API en
<http://localhost:4000>.

> Si `setup.js` detecta una base con tablas incompletas, **la reinicia**
> (borra los datos). Para conservar datos, haz una copia antes.

---

## 3. Opción manual (paso a paso)

### 3.1 Crear la base de datos

```bash
createdb -U postgres bdd_definitiva
```

También se puede hacer desde pgAdmin: clic derecho en **Databases → Create →
Database…**, nombre `bdd_definitiva`.

### 3.2 Cargar el esquema

```bash
psql -U postgres -d bdd_definitiva -v ON_ERROR_STOP=1 \
  -f programa/BdD_DEFINITIVA_8.sql
```

En Windows (PowerShell), desde la carpeta del proyecto:

```powershell
psql -U postgres -d bdd_definitiva -v ON_ERROR_STOP=1 -f .\programa\BdD_DEFINITIVA_8.sql
```

El script está envuelto en `BEGIN … COMMIT`: si algo falla, no deja la base a
medias.

### 3.3 Crear `programa/backend/.env`

Copia `programa/backend/.env.example` como `programa/backend/.env` y completa:

```env
PGHOST=localhost
PGPORT=5432
PGDATABASE=bdd_definitiva
PGUSER=postgres
PGPASSWORD=tu_contraseña
PORT=4000
JWT_SECRET=un_valor_aleatorio_largo
```

Generar el secreto:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

`JWT_SECRET` es obligatorio en producción: si falta, el backend genera uno
nuevo en cada arranque y todas las sesiones se invalidan.

### 3.4 Instalar y arrancar

```bash
cd programa/backend && npm install && npm run dev
```

En otra terminal:

```bash
cd programa/frontend && npm install && npm run dev
```

### 3.5 Migraciones

Al iniciar, el backend aplica automáticamente las migraciones pendientes
(por ejemplo, las columnas de aprobación de inscripciones). No hace falta
ejecutar `aprobacion_inscripcion_migracion.sql` a mano; ese archivo queda como
respaldo para bases antiguas.

---

## 4. Datos de ejemplo (opcional)

`datos.sql.txt` contiene **5 estudiantes ficticios** con casos distintos
(discapacidad, TEA, dificultad de aprendizaje, talento extraordinario y un
caso combinado). Se cargan **después** del esquema:

```bash
psql -U postgres -d bdd_definitiva -v ON_ERROR_STOP=1 -f datos.sql.txt
```

Para dejar la base otra vez vacía: `node programa/reset.js`.

---

## 5. Verificar que todo funciona

```bash
# Tablas creadas (deben aparecer 27)
psql -U postgres -d bdd_definitiva -c "\dt"

# Conteos
psql -U postgres -d bdd_definitiva -c 'SELECT COUNT(*) FROM "Estudiante";'
psql -U postgres -d bdd_definitiva -c 'SELECT COUNT(*) FROM "Padre_Madre_Tutor";'

# API y conexión a la base
curl http://localhost:4000/api/health
# {"ok":true}
```

Credenciales de prueba (se crean en memoria al arrancar el backend):

| Usuario | Contraseña | Rol |
|---|---|---|
| `jairo` | `Flores2026` | ADMINISTRADOR |
| `mauricio` | `Alanes2026` | SECRETARIA |
| `rodrigo` | `Juaniquina2026` | TUTOR |

> **Importante:** los usuarios se guardan **en memoria**, no en PostgreSQL.
> Los usuarios creados desde la pantalla *Nuevos tutores* se pierden al
> reiniciar el backend. Los tres usuarios de la tabla se recrean siempre.

---

## 6. Reiniciar la base de datos

```bash
cd programa
node reset.js
```

Borra el esquema `public` y vuelve a cargar `BdD_DEFINITIVA_8.sql`.
**Elimina todos los datos.**

---

## 7. Copias de seguridad

Desde la web: menú **Copias de seguridad** (solo ADMINISTRADOR). Se guardan
cifradas en `programa/backend/backups/` (esa carpeta está excluida de Git).

Por consola:

```bash
cd programa/backend
node scripts/backup.js --clave=MI_CLAVE
node scripts/restore.js backup-20260101-120000.json --si --clave=MI_CLAVE
```

---

## 8. Problemas frecuentes

| Síntoma | Solución |
|---|---|
| `password authentication failed` | Revisa `PGPASSWORD` en `programa/backend/.env`. |
| `database "bdd_definitiva" does not exist` | Créala con `createdb` o vuelve a ejecutar `node setup.js`. |
| `ECONNREFUSED 127.0.0.1:5432` | PostgreSQL no está arrancado (`sudo systemctl start postgresql`). |
| `permission denied to create database` | Usa el usuario `postgres` o concede `CREATEDB` a tu usuario. |
| El frontend no carga datos | Comprueba `curl http://localhost:4000/api/health`. |
| El login se cierra solo tras reiniciar | Falta `JWT_SECRET` fijo en `.env`. |
| `psql` no se reconoce en Windows | Agrega `C:\Program Files\PostgreSQL\<versión>\bin` al `PATH`. |

---

## 9. Windows y trabajo en equipo

### Cada desarrollador tiene su propia base

El repositorio guarda **el esquema**, no los datos ni las contraseñas. Al
clonar el proyecto, cada persona ejecuta `node setup.js` en su computadora y
obtiene una base `bdd_definitiva` **local, con las mismas 27 tablas**, pero con
sus propios datos.

- Funciona igual en Windows, Linux y macOS.
- No hace falta tener `psql` en el `PATH`: `setup.js` usa el driver `pg` de
  Node, no el cliente de PostgreSQL.
- `programa/control.sh`, `programa/alternar.sh` y `programa/fpjj_tray.py` son
  utilidades de Linux/GNOME. En Windows se ignoran; se arranca con
  `node setup.js` o con `npm run dev` en backend y frontend.

### Si necesitan compartir los mismos datos

Hay tres opciones:

1. **Base local por persona (recomendada para programar).** Cada uno prueba sin
   pisar los datos de los demás. Para tener datos de ejemplo:
   `psql -d bdd_definitiva -f datos.sql.txt`.
2. **Una sola computadora como servidor.** Esa máquina ejecuta PostgreSQL,
   backend y frontend. Los demás solo abren `http://IP:5173` en el navegador
   (ver `programa/RED_LOCAL.md`). Todos ven los mismos datos, pero no ejecutan
   su propio backend.
3. **PostgreSQL remoto compartido.** Todos configuran en su `.env` el host, el
   puerto y el usuario del servidor común. Sirve para pruebas de equipo, pero
   requiere abrir el puerto 5432, crear un usuario con contraseña y **no subir
   ese `.env`**. Para producción se recomienda TLS y una base por entorno.

> Si una rama cambia el esquema, hay que actualizar
> `programa/BdD_DEFINITIVA_8.sql` (o agregar una migración) y avisar al equipo.
> Cambiar de rama **no cambia la base de datos automáticamente**: hay que
> recargarla con `node reset.js` (borra datos) o aplicar la migración.

