import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function buildPoolConfig() {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (connectionString && !process.env.SQL_HOST?.trim()) {
    let parsedHost = '';
    try {
      parsedHost = new URL(connectionString).hostname.toLowerCase();
    } catch {
      parsedHost = '';
    }
    const requiresSslParam =
      connectionString.includes('sslmode=require') ||
      connectionString.includes('sslmode=verify-full');
    const isLocalOrInternal =
      connectionString.includes('sslmode=disable') ||
      parsedHost === 'localhost' ||
      parsedHost === '127.0.0.1' ||
      parsedHost.endsWith('.internal') ||
      (Boolean(parsedHost) && !parsedHost.includes('.'));
    const forceDisableSsl = process.env.SQL_SSL === 'false';
    const forceEnableSsl = process.env.SQL_SSL === 'true';
    const useSsl =
      forceEnableSsl ||
      (!forceDisableSsl && (requiresSslParam || !isLocalOrInternal));

    return {
      connectionString,
      ...(useSsl ? { ssl: { rejectUnauthorized: false } } : {}),
      max: 10,
      connectionTimeoutMillis: 15000,
    };
  }

  return {
    host: process.env.SQL_HOST,
    port: process.env.SQL_PORT ? Number(process.env.SQL_PORT) : undefined,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    ...(process.env.SQL_SSL === 'true' ? { ssl: { rejectUnauthorized: false } } : {}),
    max: 10,
    connectionTimeoutMillis: 15000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

export const pool = createPool();

export const db = drizzle(pool, { schema });
