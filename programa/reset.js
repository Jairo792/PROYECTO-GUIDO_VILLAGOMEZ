// Reinicia la base de datos: borra TODOS los datos y vuelve a cargar el
// esquema desde BdD_DEFINITIVA_8.sql (dejando la base en cero).
// Uso:  node reset.js   (o  npm run reset)
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const BACKEND = path.join(ROOT, 'backend');
const ENV_FILE = path.join(BACKEND, '.env');
const SQL_FILE = path.join(ROOT, 'BdD_DEFINITIVA_8.sql');

const VERDE = '\x1b[1;32m';
const ROJO = '\x1b[1;31m';
const FIN = '\x1b[0m';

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

(async function main() {
  try {
    if (!fs.existsSync(ENV_FILE)) {
      throw new Error('No existe backend/.env con los datos de conexión.');
    }
    if (!fs.existsSync(SQL_FILE)) {
      throw new Error(`No encontré ${SQL_FILE}`);
    }

    const config = parseEnv(fs.readFileSync(ENV_FILE, 'utf8'));

    let pg;
    try {
      pg = require(path.join(BACKEND, 'node_modules', 'pg'));
    } catch {
      pg = require('pg');
    }
    const base = {
      host: config.PGHOST || 'localhost',
      port: Number(config.PGPORT || 5432),
      user: config.PGUSER || 'postgres',
      password: config.PGPASSWORD,
    };
    const dbName = config.PGDATABASE || 'bdd_definitiva';

    const admin = new pg.Client({ ...base, database: 'postgres' });
    await admin.connect();
    const existe = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [dbName]);
    if (existe.rowCount === 0) {
      await admin.query(`CREATE DATABASE "${dbName}"`);
      console.log('Base de datos creada:', dbName);
    }
    await admin.end();

    const bd = new pg.Client({ ...base, database: dbName });
    await bd.connect();
    await bd.query('DROP SCHEMA IF EXISTS public CASCADE');
    await bd.query('CREATE SCHEMA public');
    const sql = fs.readFileSync(SQL_FILE, 'utf8');
    await bd.query(sql);

    const est = await bd.query('SELECT COUNT(*)::int AS n FROM "Estudiante"');
    const tut = await bd.query('SELECT COUNT(*)::int AS n FROM "Padre_Madre_Tutor"');
    await bd.end();

    console.log(`${VERDE}✔${FIN} Base de datos reiniciada correctamente.`);
    console.log(`  Estudiantes: ${est.rows[0].n} · Tutores: ${tut.rows[0].n}`);
  } catch (e) {
    console.log(`${ROJO}✘${FIN} Error al reiniciar: ${e.message}`);
    process.exit(1);
  }
})();
