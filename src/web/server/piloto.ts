import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { PoolClient } from 'pg';
import type { Cuarto } from '../src/types';
import { pool } from './db';
import { guardarCuartoDb, hashPassword } from './cuartos';

/**
 * Agrega los 17 cuartos del piloto (13 al 17/11/2026) como datos de prueba, sin borrar los demás.
 * Vuelve a cargarlos si ya existían. Los cuartos están anonimizados (C01 a C17) y ubicados
 * en el punto medio de su calle o en un punto cercano, no en la casa exacta.
 */
const archivo = path.join(import.meta.dirname, '..', 'src', 'data', 'piloto.json');
const PROPIETARIO = { id: 'u-prop-piloto', nombre: 'Piloto CasaScore', correo: 'piloto@casascore.pe' };

async function cargar(db: PoolClient): Promise<number> {
  const cuartos: Cuarto[] = JSON.parse(await readFile(archivo, 'utf8'));
  await db.query('begin');
  try {
    await db.query(
      `insert into usuario (id, nombre, correo, rol, telefono, password_hash) values ($1,$2,$3,'propietario',null,$4)
       on conflict (id) do nothing`,
      [PROPIETARIO.id, PROPIETARIO.nombre, PROPIETARIO.correo, await hashPassword('demo123')],
    );
    await db.query(`delete from cuarto where id like 'piloto-%'`);
    for (const c of cuartos) await guardarCuartoDb(db, { ...c, propietarioId: PROPIETARIO.id });
    await db.query('commit');
    return cuartos.length;
  } catch (e) {
    await db.query('rollback');
    throw e;
  }
}

try {
  const db = await pool.connect();
  try {
    const n = await cargar(db);
    console.log(`Listo: ${n} cuartos del piloto cargados (propietario ${PROPIETARIO.correo}, contraseña demo123).`);
  } finally {
    db.release();
  }
} catch (e) {
  console.error('No se pudieron cargar los cuartos del piloto. Revisa que PostgreSQL esté encendido y que ya ejecutaste npm run db:init.');
  console.error((e as Error).message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
