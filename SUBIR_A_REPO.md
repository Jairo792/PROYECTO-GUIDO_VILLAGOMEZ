# Subir el proyecto a un repositorio (GitHub / GitLab)

**Sí, el proyecto se puede subir completo a un repositorio**, siempre que se
excluyan las dependencias instaladas, los secretos y las copias de seguridad.
El `.gitignore` de la raíz ya está preparado para eso.

Sube **solo la carpeta `FPJJ/`**. La carpeta padre
(`FPJJ-Seguimiento2-SW/`) contiene tres copias del proyecto y un `.zip`; no
debería ir al repositorio.

---

## 1. Qué NO se sube (ya está en `.gitignore`)

| Archivo / carpeta | Por qué |
|---|---|
| `**/node_modules/` | Dependencias; se reinstalan con `npm install` (~200 MB). |
| `programa/backend/.env` | Contraseña de PostgreSQL y secreto JWT. |
| `programa/backend/backups/` | Copias cifradas con datos reales. |
| `programa/__pycache__/` | Archivos temporales de Python. |
| `dist/`, `build/` | Compilados del frontend. |
| `*.zip`, `*.dump`, `*.sqlite`, `*.db` | Comprimidos y volcados de base de datos. |
| `.vscode/`, `.idea/` | Configuración personal del editor. |

Sí se suben:

- Todo el código (`programa/backend/src`, `programa/frontend/src`).
- Los scripts (`setup.js`, `reset.js`, `control.sh`, etc.).
- El esquema `programa/BdD_DEFINITIVA_8.sql` y los datos de ejemplo.
- `programa/backend/.env.example` (plantilla sin contraseña).
- `package.json` y `package-lock.json` de backend y frontend.
- Documentación y pruebas (`README.md`, `BASE_DE_DATOS.md`, `tests/`).

---

## 2. Crear el repositorio local y el primer commit

Abre una terminal **dentro de la carpeta `FPJJ`**:

```bash
cd FPJJ

git init
git add .
git status
```

Revisa que en `git status` **no aparezcan** `node_modules`, `.env` ni
`backend/backups`. Si aparece algo que no debe subirse, ciérralo con:

```bash
git check-ignore -v programa/backend/.env
git check-ignore -v programa/backend/node_modules
```

Después crea el commit:

```bash
git commit -m "Sistema de registro de estudiantes: código, esquema y documentación"
git branch -M main
```

---

## 3. Crear el repositorio remoto y subirlo

1. En GitHub/GitLab, crea un repositorio **vacío** (sin README ni `.gitignore`).
2. Copia la URL y ejecuta:

```bash
git remote add origin https://github.com/USUARIO/NOMBRE_REPO.git
git push -u origin main
```

Con SSH:

```bash
git remote add origin git@github.com:USUARIO/NOMBRE_REPO.git
git push -u origin main
```

Si ya tenías un remoto:

```bash
git remote -v
git remote set-url origin https://github.com/USUARIO/NOMBRE_REPO.git
```

---

## 4. Clonar y poner en marcha en otra computadora

```bash
git clone https://github.com/USUARIO/NOMBRE_REPO.git
cd NOMBRE_REPO
cd programa
node setup.js
```

El instalador crea el `.env`, la base de datos, carga el esquema e instala las
dependencias. La guía detallada está en [`BASE_DE_DATOS.md`](BASE_DE_DATOS.md).

---

## 5. Si ya habías hecho un commit con archivos indebidos

Para dejar de rastrear `node_modules`, `.env` o copias de seguridad **sin
borrarlos de tu disco**:

```bash
git rm -r --cached node_modules programa/backend/node_modules programa/frontend/node_modules
git rm --cached programa/backend/.env
git rm -r --cached programa/backend/backups
git commit -m "Quitar dependencias y secretos del repositorio"
```

> Si un `.env` con contraseñas ya llegó a un repositorio público, **cambia la
> contraseña de PostgreSQL y el `JWT_SECRET`**. Borrar el archivo en un commit
> nuevo no elimina el historial.

---

## 6. Comprobaciones antes de publicar

```bash
# Tamaño del repositorio (debe ser de pocos MB)
git count-objects -vH

# Archivos que se van a subir
git ls-files | head -50

# Confirmar que no hay secretos rastreados
git ls-files | grep -E "(^|/)\.env$|backups/|node_modules/"
# (no debe devolver nada)
```

Límites de GitHub: archivos de hasta **100 MB** por archivo y repositorio
recomendado por debajo de **1 GB**. Como `node_modules` está excluido, este
proyecto ocupa pocos MB.

---

## 7. Trabajo en ramas con varios desarrolladores

Cada persona clona el repositorio y crea su rama:

```bash
git clone https://github.com/USUARIO/NOMBRE_REPO.git
cd NOMBRE_REPO
git checkout -b mi-rama

# ... cambios ...

git add .
git commit -m "Descripción del cambio"
git push -u origin mi-rama
```

Luego abre un Pull Request hacia `main`.

### Lo que hay que tener en cuenta

- **La base de datos es local de cada uno.** La rama no incluye datos ni
  contraseñas; el `.env` está ignorado. Cada amigo ejecuta `node setup.js` en su
  Windows y obtiene el mismo esquema, con sus propios datos.
- **Antes de empezar**, actualiza tu rama:
  `git checkout main && git pull && git checkout mi-rama && git rebase main`.
- **Si una rama cambia el esquema**, actualiza `programa/BdD_DEFINITIVA_8.sql`
  (o agrega una migración) y avisa al equipo. Los demás deben recargar su base
  con `node reset.js` o aplicar la migración; cambiar de rama no actualiza
  PostgreSQL solo.
- **Los usuarios del sistema están en memoria**, no en la base. Los tres
  usuarios de prueba se recrean al arrancar, pero los creados desde la web se
  pierden al reiniciar el backend.
- **No subas** `backend/.env` ni `backend/backups/`: ya están en `.gitignore`.
- Las pruebas E2E (`tests/e2e/formulario.e2e.mjs`) usan Chrome y rutas de Linux;
  en Windows pueden requerir adaptación. Las pruebas del backend
  (`cd programa/backend && npm test`) funcionan igual.

---

## 8. Archivos que conviene mantener actualizados

- `README.md`: instrucciones generales.
- `BASE_DE_DATOS.md`: instalación de PostgreSQL y esquema.
- `programa/backend/.env.example`: variables necesarias (sin valores reales).
- `programa/BdD_DEFINITIVA_8.sql`: única fuente del esquema.
- `programa/backend/package-lock.json` y `programa/frontend/package-lock.json`:
  versiones exactas de las dependencias.
