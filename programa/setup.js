const fs = require('fs');
const os = require('os');
const path = require('path');
const readline = require('readline');
const crypto = require('crypto');
const { spawn } = require('child_process');

const ROOT = __dirname;
const BACKEND = path.join(ROOT, 'backend');
const FRONTEND = path.join(ROOT, 'frontend');
const ENV_FILE = path.join(BACKEND, '.env');
const SQL_FILE = path.join(ROOT, 'BdD_DEFINITIVA_8.sql');
const SOLO_PREPARAR = process.env.SETUP_ONLY === '1';

const AZUL = '\x1b[1;36m';
const VERDE = '\x1b[1;32m';
const AMARILLO = '\x1b[1;33m';
const ROJO = '\x1b[1;31m';
const FIN = '\x1b[0m';

function paso(msj) {
  console.log(`\n${AZUL}==>` + FIN + ' ' + msj);
}

function ok(msj) {
  console.log(`${VERDE}✔` + FIN + ' ' + msj);
}

function aviso(msj) {
  console.log(`${AMARILLO}!` + FIN + ' ' + msj);
}

function error(msj) {
  console.log(`${ROJO}✘` + FIN + ' ' + msj);
}

function preguntar(rl, pregunta) {
  return new Promise((res) => rl.question(pregunta + ' ', res));
}

function parseEnv(contenido) {
  const env = {};
  for (const linea of contenido.split(/\r?\n/)) {
    const limpia = linea.trim();
    if (!limpia || limpia.startsWith('#')) continue;
    const idx = limpia.indexOf('=');
    if (idx === -1) continue;
    const clave = limpia.slice(0, idx).trim();
    const valor = limpia.slice(idx + 1).trim().replace(/^["']|["']$/g, '');
    if (clave) env[clave] = valor;
  }
  return env;
}

function generarSecreto() {
  return crypto.randomBytes(48).toString('hex');
}

function asegurarSecreto(config) {
  if (config.JWT_SECRET) return;
  config.JWT_SECRET = generarSecreto();
  if (!fs.existsSync(ENV_FILE)) return;
  const actual = fs.readFileSync(ENV_FILE, 'utf8');
  const salto = actual.endsWith('\n') ? '' : os.EOL;
  fs.appendFileSync(
    ENV_FILE,
    `${salto}${os.EOL}# Secreto para firmar las sesiones (no compartir).${os.EOL}JWT_SECRET=${config.JWT_SECRET}${os.EOL}`,
    'utf8'
  );
  ok('JWT_SECRET generado y agregado a backend/.env.');
}

function escribirEnv(config) {
  const contenido = [
    `PGHOST=${config.PGHOST}`,
    `PGPORT=${config.PGPORT}`,
    `PGDATABASE=${config.PGDATABASE}`,
    `PGUSER=${config.PGUSER}`,
    `PGPASSWORD=${config.PGPASSWORD}`,
    `PORT=${config.PORT}`,
    '',
    '# Secreto para firmar las sesiones (no compartir).',
    `JWT_SECRET=${config.JWT_SECRET || generarSecreto()}`,
  ].join(os.EOL) + os.EOL;
  fs.writeFileSync(ENV_FILE, contenido, 'utf8');
}

async function obtenerConfiguracion() {
  if (fs.existsSync(ENV_FILE)) {
    const config = parseEnv(fs.readFileSync(ENV_FILE, 'utf8'));
    if (config.PGPASSWORD) {
      paso('Conexión configurada en backend/.env');
      ok(`PostgreSQL: ${config.PGHOST || 'localhost'}:${config.PGPORT || 5432}`);
      ok(`Base de datos: ${config.PGDATABASE || 'bdd_definitiva'}`);
      asegurarSecreto(config);
      return config;
    }
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  paso('Configuración inicial de PostgreSQL');

  const host = (await preguntar(rl, `Host de PostgreSQL [localhost]:`)) || 'localhost';
  const port = (await preguntar(rl, `Puerto [5432]:`)) || '5432';
  const user = (await preguntar(rl, `Usuario [postgres]:`)) || 'postgres';
  const password = await preguntar(rl, `Contraseña del usuario postgres:`);
  const db = (await preguntar(rl, `Nombre de la base de datos [bdd_definitiva]:`)) || 'bdd_definitiva';
  const backPort = (await preguntar(rl, `Puerto del backend [4000]:`)) || '4000';

  rl.close();

  if (!password) {
    error('La contraseña de PostgreSQL es obligatoria.');
    process.exit(1);
  }
  if (!/^[A-Za-z0-9_]+$/.test(db)) {
    error('El nombre de la base de datos solo puede contener letras, números y guion bajo.');
    process.exit(1);
  }

  const config = { PGHOST: host, PGPORT: port, PGDATABASE: db, PGUSER: user, PGPASSWORD: password, PORT: backPort };
  escribirEnv(config);
  ok('Archivo backend/.env creado con los datos de conexión.');
  return config;
}

async function instalarPaquete(dir, nombre) {
  const nodeModules = path.join(dir, 'node_modules');
  if (fs.existsSync(nodeModules) && fs.existsSync(path.join(dir, 'package-lock.json'))) {
    ok(`${nombre} ya tiene dependencias instaladas.`);
    return;
  }
  paso(`Instalando dependencias de ${nombre} (puede tardar un poco)...`);
  await new Promise((res, rej) => {
    const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
    // shell: true es necesario en Windows: desde los parches de seguridad de
    // Node 18.19+/20.11+/21.6+, spawn() ya no puede ejecutar .cmd/.bat
    // directamente sin pasar por una shell (si no, tira "spawn EINVAL").
    const child = spawn(npm, ['install'], { cwd: dir, stdio: 'inherit', shell: true });
    child.on('error', rej);
    child.on('exit', (code) => (code === 0 ? res() : rej(new Error(`npm install falló en ${nombre}`))));
  });
  ok(`Dependencias de ${nombre} instaladas.`);
}

async function prepararBaseDeDatos(config) {
  paso('Preparando la base de datos PostgreSQL...');
  let pg;
  try {
    pg = require(path.join(BACKEND, 'node_modules', 'pg'));
  } catch {
    pg = require('pg');
  }
  const { Client } = pg;
  const base = { host: config.PGHOST, port: Number(config.PGPORT), user: config.PGUSER, password: config.PGPASSWORD };

  const admin = new Client({ ...base, database: 'postgres' });
  await admin.connect();
  const existe = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [config.PGDATABASE]);
  if (existe.rowCount === 0) {
    await admin.query(`CREATE DATABASE "${config.PGDATABASE}"`);
    ok(`Base de datos "${config.PGDATABASE}" creada.`);
  } else {
    ok(`La base de datos "${config.PGDATABASE}" ya existe.`);
  }
  await admin.end();

  const bd = new Client({ ...base, database: config.PGDATABASE });
  await bd.connect();
  const req = await bd.query(
    `SELECT
        to_regclass('"Estudiante"') AS est,
        to_regclass('"Control_Inscripcion"') AS ctrl,
        to_regclass('"Cupo"') AS cupo,
        to_regclass('"Curso"') AS curso,
        to_regclass('"Tutor"') AS tutor,
        to_regclass('"Materia"') AS materia,
        to_regclass('"Horario"') AS horario,
        EXISTS (
          SELECT 1 FROM information_schema.columns
           WHERE table_schema='public' AND table_name='Padre_Madre_Tutor'
             AND column_name='Carnet de Identidad'
        ) AS carnet`
  );
  const r = req.rows[0];
  const nucleo = r.est && r.ctrl && r.cupo && r.curso && r.tutor && r.carnet;
  const horarios = r.horario && r.materia;
  if (nucleo && horarios) {
    ok('El esquema ya está cargado (tablas y columnas encontradas).');
  } else if (nucleo && !horarios) {
    // El esquema base ya existe: solo se agregan las tablas de horarios
    // sin borrar los datos existentes.
    const MIGRACION = path.join(ROOT, 'horarios_migracion.sql');
    if (fs.existsSync(MIGRACION)) {
      paso('Agregando tablas de horarios (Materia y Horario)...');
      await bd.query(fs.readFileSync(MIGRACION, 'utf8'));
      ok('Tablas de horarios agregadas correctamente (sin borrar datos).');
    } else {
      aviso('Faltan las tablas de horarios y no encontré horarios_migracion.sql.');
    }
  } else if (!fs.existsSync(SQL_FILE)) {
    aviso(`No encontré ${SQL_FILE}, se omite la carga del esquema.`);
  } else {
    if (r.est) {
      aviso('El esquema está desactualizado o incompleto: se reinicia la base (se borran los datos).');
    }
    paso('Cargando esquema desde BdD_DEFINITIVA_8.sql...');
    await bd.query('DROP SCHEMA IF EXISTS public CASCADE');
    await bd.query('CREATE SCHEMA public');
    const sql = fs.readFileSync(SQL_FILE, 'utf8');
    await bd.query(sql);
    ok('Esquema de la base de datos cargado correctamente (base reiniciada).');
  }
  await bd.end();
}

function arrancarServidor(dir, nombre) {
  paso(`Arrancando ${nombre}...`);
  const npm = process.platform === 'win32' ? 'npm' : 'npm';
  const child = spawn(npm, ['run', 'dev'], { cwd: dir, stdio: 'inherit', shell: true });
  child.on('error', (e) => error(`No se pudo iniciar ${nombre}: ${e.message}`));
  return child;
}

(async function main() {
  try {
    console.log('');
    console.log('==============================================');
    console.log(AZUL + '  REGISTRO DE ESTUDIANTES · EDUCACIÓN ESPECIAL' + FIN);
    console.log('==============================================');

    const config = await obtenerConfiguracion();

    await instalarPaquete(BACKEND, 'el backend');
    await instalarPaquete(FRONTEND, 'el frontend');

    try {
      await prepararBaseDeDatos(config);
    } catch (e) {
      aviso('No se pudo conectar a PostgreSQL: ' + e.message);
      aviso('El login igual funcionará, pero el sistema no mostrará estudiantes.');
      aviso('Verifica que PostgreSQL esté instalado y corriendo, y la contraseña del .env.');
    }

    if (SOLO_PREPARAR) {
      ok('Todo listo. Ahora ejecuta manualmente "npm run dev" en backend y frontend.');
      return;
    }

    paso('Iniciando el sistema...');
    arrancarServidor(BACKEND, 'el backend (http://localhost:4000)');
    arrancarServidor(FRONTEND, 'el frontend (http://localhost:5173)');

    ok('Abre http://localhost:5173 en tu navegador.');
    const ips = Object.values(os.networkInterfaces())
      .flat()
      .filter((i) => i && i.family === 'IPv4' && !i.internal)
      .map((i) => i.address);
    for (const ip of ips) {
      ok(`Desde otro dispositivo de la misma red: http://${ip}:5173`);
    }
    ok('Usuarios: jairo/Flores2026 · mauricio/Alanes2026 · rodrigo/Juaniquina2026');
    aviso('Para detener el sistema presiona Ctrl+C en esta ventana.');

    process.stdin.resume();
  } catch (e) {
    error('Error: ' + e.message);
    process.exit(1);
  }
})();