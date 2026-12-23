import { spawn } from 'node:child_process';
import { existsSync, statfsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface TempPostgresHandle {
  url: string;
  isExternal: boolean;
  binDir: string | null;
  host: string;
  port: number | null;
  user: string;
  dbName: string;
  rootDir: string | null;
  close(): Promise<void>;
}

const WINDOWS_PG16_DIRS = [
  process.env.PG_BIN_DIR,
  'D:\\ORAC-Test\\PostgreSQL16\\bin',
  'C:\\Program Files\\PostgreSQL\\16\\bin'
].filter((dir): dir is string => Boolean(dir));

export function findPgBinDir(): string | null {
  const exe = process.platform === 'win32' ? '.exe' : '';
  for (const dir of WINDOWS_PG16_DIRS) {
    if (existsSync(join(dir, `initdb${exe}`)) && existsSync(join(dir, `pg_ctl${exe}`))) {
      return dir;
    }
  }
  return null;
}

export function runPgBinary(cmd: string, args: string[], timeoutMs: number): Promise<void> {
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

async function resolveTempParent(): Promise<string> {
  const configured = process.env.HOT_TEST_TEMP_PARENT;
  if (configured) {
    await mkdir(configured, { recursive: true });
    return configured;
  }
  const dRoot = 'D:\\ORAC-Test';
  if (process.platform === 'win32' && existsSync(dRoot)) {
    try {
      const stats = statfsSync('D:\\');
      const freeGb = Number(stats.bavail) * Number(stats.bsize) / (1024 ** 3);
      if (freeGb >= 2) {
        const dir = join(dRoot, '.tmp-hot-pg');
        await mkdir(dir, { recursive: true });
        return dir;
      }
    } catch {
      // Fall back to system tmpdir
    }
  }
  return tmpdir();
}

export interface TempPostgresOptions {
  pgOptions?: string;
  resumeRootDir?: string;
}

function runPgBinaryStatusOk(cmd: string, args: string[], timeoutMs: number): Promise<boolean> {
  return runPgBinary(cmd, args, timeoutMs).then(() => true, () => false);
}

export async function startTempPostgres(dbName = 'hot_test', options?: TempPostgresOptions): Promise<TempPostgresHandle | null> {
  const externalUrl = process.env.TEST_POSTGRES_URL;
  if (externalUrl) {
    const parsedBase = new URL(externalUrl);
    const rawPrefix = dbName.toLowerCase().replace(/[^a-z0-9_]/g, '_').replace(/^_+|_+$/g, '').slice(0, 32) || 'hot_ci';
    const safePrefix = /^[a-z]/.test(rawPrefix) ? rawPrefix : `t_${rawPrefix.slice(0, 30)}`;
    const isolatedDb = `${safePrefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    const { Pool } = require('pg');
    const adminPool = new Pool({ connectionString: externalUrl, max: 1 });
    try {
      for (let attempt = 0; ; attempt += 1) {
        try {
          await adminPool.query(`CREATE DATABASE "${isolatedDb}"`);
          break;
        } catch (error) {
          // Concurrent CREATE DATABASE calls contend on template1; retry briefly on SQLSTATE 55006.
          const code = (error as { code?: string })?.code;
          if (code === '55006' && attempt < 10) {
            await new Promise((resolve) => setTimeout(resolve, 40 + Math.floor(Math.random() * 80)));
            continue;
          }
          throw error;
        }
      }
    } finally {
      await adminPool.end();
    }

    const isolatedUrl = new URL(externalUrl);
    isolatedUrl.pathname = `/${isolatedDb}`;

    return {
      url: isolatedUrl.toString(),
      // Preserve local pg_dump/psql disaster-recovery coverage on the suite cluster.
      isExternal: !(parsedBase.hostname === '127.0.0.1' && parsedBase.pathname === '/hot_local_suite'
        && parsedBase.port === process.env.HOT_LOCAL_TEST_CLUSTER_PORT),
      binDir: findPgBinDir(),
      host: parsedBase.hostname || '127.0.0.1',
      port: Number(parsedBase.port || 5432),
      user: decodeURIComponent(parsedBase.username || 'hot_ci_user'),
      dbName: isolatedDb,
      rootDir: null,
      async close() {
        const dropPool = new Pool({ connectionString: externalUrl, max: 1 });
        try {
          await dropPool.query(`DROP DATABASE IF EXISTS "${isolatedDb}" WITH (FORCE)`);
        } catch {
          // Ignore cleanup errors on external CI PostgreSQL instances.
        } finally {
          await dropPool.end().catch(() => {});
        }
      }
    };
  }

  const binDir = findPgBinDir();
  if (!binDir) return null;

  const exe = process.platform === 'win32' ? '.exe' : '';
  const initdb = join(binDir, `initdb${exe}`);
  const pgCtl = join(binDir, `pg_ctl${exe}`);
  const createdb = join(binDir, `createdb${exe}`);

  const tempParent = await resolveTempParent();
  const isResuming = Boolean(options?.resumeRootDir && existsSync(join(options.resumeRootDir, 'data', 'PG_VERSION')));
  const rootDir = isResuming ? options!.resumeRootDir! : await mkdtemp(join(tempParent, 'hot-pg16-'));
  const dataDir = join(rootDir, 'data');
  const logFile = join(rootDir, 'postgres.log');
  const port = await getFreePort();
  const user = 'hot_test_user';
  // Packaged PostgreSQL on Linux may default to a privileged socket directory.
  // The disposable cluster and all of its clients use the loopback TCP port.
  const socketOpts = process.platform === 'win32' ? '' : ' -c unix_socket_directories=';
  const extraOpts = socketOpts + (options?.pgOptions ? ` ${options.pgOptions}` : '');

  let started = false;
  try {
    if (isResuming) {
      const running = await runPgBinaryStatusOk(pgCtl, ['-D', dataDir, 'status'], 10_000);
      if (!running) {
        await rm(join(dataDir, 'postmaster.pid'), { force: true }).catch(() => undefined);
      }
      await runPgBinary(
        pgCtl,
        ['-D', dataDir, '-l', logFile, '-o', `-h 127.0.0.1 -p ${port} -c max_connections=120${extraOpts}`, '-w', '-t', '600', 'start'],
        660_000
      );
      started = true;
    } else {
      await runPgBinary(
        initdb,
        ['-D', dataDir, '-U', user, '-A', 'trust', '--encoding=UTF8', '--locale=C', '--no-sync'],
        180_000
      );
      await runPgBinary(
        pgCtl,
        ['-D', dataDir, '-l', logFile, '-o', `-h 127.0.0.1 -p ${port} -F -c max_connections=120${extraOpts}`, '-w', 'start'],
        120_000
      );
      started = true;
      await runPgBinary(createdb, ['-h', '127.0.0.1', '-p', String(port), '-U', user, dbName], 60_000);
    }
  } catch (error) {
    if (!isResuming && !started) {
      const log = await readFile(logFile, 'utf8').catch(() => '');
      const fatal = log.split(/\r?\n/).find(line => /FATAL:|PANIC:/.test(line));
      if (fatal) console.error('Temporary PostgreSQL startup failure', fatal.slice(0, 300));
    }
    if (started) {
      await runPgBinary(pgCtl, ['-D', dataDir, '-m', 'immediate', 'stop'], 30_000).catch(() => undefined);
    }
    await rm(rootDir, { recursive: true, force: true }).catch(() => undefined);
    throw error;
  }

  const url = `postgresql://${user}@127.0.0.1:${port}/${dbName}`;
  return {
    url,
    isExternal: false,
    binDir,
    host: '127.0.0.1',
    port,
    user,
    dbName,
    rootDir,
    async close() {
      try {
        await runPgBinary(pgCtl, ['-D', dataDir, '-m', 'fast', '-w', 'stop'], 30_000);
      } finally {
        await rm(rootDir, { recursive: true, force: true }).catch(() => undefined);
      }
    }
  };
}
