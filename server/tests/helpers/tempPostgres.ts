import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface TempPostgresHandle {
  url: string;
  isExternal: boolean;
  close(): Promise<void>;
}

const WINDOWS_PG16_DIRS = [
  process.env.PG_BIN_DIR,
  'D:\\ORAC-Test\\PostgreSQL16\\bin',
  'C:\\Program Files\\PostgreSQL\\16\\bin'
].filter((dir): dir is string => Boolean(dir));

function findPgBinDir(): string | null {
  const exe = process.platform === 'win32' ? '.exe' : '';
  for (const dir of WINDOWS_PG16_DIRS) {
    if (existsSync(join(dir, `initdb${exe}`)) && existsSync(join(dir, `pg_ctl${exe}`))) {
      return dir;
    }
  }
  return null;
}

function runCommand(cmd: string, args: string[], timeoutMs: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { stdio: 'ignore', windowsHide: true });
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`${cmd} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    child.once('error', error => {
      clearTimeout(timer);
      reject(error);
    });
    child.once('close', code => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited with code ${code}`));
    });
  });
}

async function getFreePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') {
        server.close(() => reject(new Error('Could not determine ephemeral port.')));
        return;
      }
      const port = addr.port;
      server.close(() => resolve(port));
    });
  });
}

export async function startTempPostgres(dbName = 'hot_test'): Promise<TempPostgresHandle | null> {
  if (process.env.TEST_POSTGRES_URL) {
    return {
      url: process.env.TEST_POSTGRES_URL,
      isExternal: true,
      async close() {}
    };
  }

  const binDir = findPgBinDir();
  if (!binDir) return null;

  const exe = process.platform === 'win32' ? '.exe' : '';
  const initdb = join(binDir, `initdb${exe}`);
  const pgCtl = join(binDir, `pg_ctl${exe}`);
  const createdb = join(binDir, `createdb${exe}`);

  const rootDir = await mkdtemp(join(tmpdir(), 'hot-pg16-'));
  const dataDir = join(rootDir, 'data');
  const logFile = join(rootDir, 'postgres.log');
  const port = await getFreePort();
  const user = 'hot_test_user';

  let started = false;
  try {
    await runCommand(
      initdb,
      ['-D', dataDir, '-U', user, '-A', 'trust', '--encoding=UTF8', '--locale=C', '--no-sync'],
      180_000
    );
    await runCommand(
      pgCtl,
      ['-D', dataDir, '-l', logFile, '-o', `-h 127.0.0.1 -p ${port} -F -c max_connections=100`, '-w', 'start'],
      120_000
    );
    started = true;
    await runCommand(createdb, ['-h', '127.0.0.1', '-p', String(port), '-U', user, dbName], 60_000);
  } catch (error) {
    if (started) {
      await runCommand(pgCtl, ['-D', dataDir, '-m', 'immediate', 'stop'], 30_000).catch(() => undefined);
    }
    await rm(rootDir, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }

  const url = `postgresql://${user}@127.0.0.1:${port}/${dbName}`;
  return {
    url,
    isExternal: false,
    async close() {
      try {
        await runCommand(pgCtl, ['-D', dataDir, '-m', 'fast', '-w', 'stop'], 30_000);
      } finally {
        await rm(rootDir, { recursive: true, force: true }).catch(() => undefined);
      }
    }
  };
}
