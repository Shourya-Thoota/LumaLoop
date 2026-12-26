/**
 * Account, session, and wallpaper-log storage.
 * Uses Postgres when DATABASE_URL is set; otherwise a JSON file in website/.data/
 * (or LUMALOOP_DATA_DIR), which lasts only if that folder is on a volume.
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA_DIR = process.env.LUMALOOP_DATA_DIR
  ? path.resolve(process.env.LUMALOOP_DATA_DIR)
  : path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.data');

export class FileStore {
  constructor(file) {
    this.file = file;
    this.data = { accounts: {}, sessions: {}, logs: {} };
    this.writeChain = Promise.resolve();
  }

  async init() {
    await mkdir(path.dirname(this.file), { recursive: true });
    try {
      const parsed = JSON.parse(await readFile(this.file, 'utf8'));
      if (parsed && typeof parsed === 'object') {
        this.data = {
          accounts: parsed.accounts && typeof parsed.accounts === 'object' ? parsed.accounts : {},
          sessions: parsed.sessions && typeof parsed.sessions === 'object' ? parsed.sessions : {},
          logs: parsed.logs && typeof parsed.logs === 'object' ? parsed.logs : {},
        };
      }
    } catch (error) {
      if (error.code !== 'ENOENT') console.warn('Could not read the data file:', error.message);
    }
  }

  persist() {
    const snapshot = JSON.stringify(this.data);
    this.writeChain = this.writeChain
      .then(async () => {
        const tmp = `${this.file}.${process.pid}.tmp`;
        await writeFile(tmp, snapshot, { mode: 0o600 });
        await rename(tmp, this.file);
      })
      .catch((error) => console.error('Could not save the data file:', error.message));
    return this.writeChain;
  }

  async upsertAccount(account) {
    this.data.accounts[account.id] = { ...account, updatedAt: Date.now() };
    await this.persist();
  }

  async getAccount(id) {
    const account = this.data.accounts[id];
    if (!account) return null;
    return { id: account.id, name: account.name || '', email: account.email || '', avatarUrl: account.avatarUrl || '', plan: account.plan || '' };
  }

  async createSession(tokenHash, accountId, expiresAt) {
    this.data.sessions[tokenHash] = { accountId, expiresAt };
    await this.persist();
  }

  async getSession(tokenHash) {
    const session = this.data.sessions[tokenHash];
    if (!session) return null;
    if (session.expiresAt <= Date.now()) {
      delete this.data.sessions[tokenHash];
      await this.persist();
      return null;
    }
    return { accountId: session.accountId, expiresAt: session.expiresAt };
  }

  async deleteSession(tokenHash) {
    if (this.data.sessions[tokenHash]) {
      delete this.data.sessions[tokenHash];
      await this.persist();
    }
  }

  async getLog(accountId) {
    const entries = this.data.logs[accountId];
    return Array.isArray(entries) ? entries : [];
  }

  async saveLog(accountId, entries) {
    this.data.logs[accountId] = entries;
    await this.persist();
  }

  async mergeLog(accountId, merge) {
    const next = await merge(await this.getLog(accountId));
    await this.saveLog(accountId, next);
    return next;
  }

  async close() {
    await this.writeChain.catch(() => undefined);
  }
}

export class PostgresStore {
  constructor(pool) {
    this.pool = pool;
  }

  async upsertAccount(account) {
    await this.pool.query(
      `insert into lumaloop_accounts (id, name, email, avatar_url, plan, updated_at)
       values ($1, $2, $3, $4, $5, now())
       on conflict (id) do update set
         name = excluded.name, email = excluded.email, avatar_url = excluded.avatar_url, plan = excluded.plan, updated_at = now()`,
      [account.id, account.name, account.email, account.avatarUrl, account.plan],
    );
  }

  async getAccount(id) {
    const result = await this.pool.query('select id, name, email, avatar_url, plan from lumaloop_accounts where id = $1', [id]);
    const row = result.rows[0];
    if (!row) return null;
    return { id: row.id, name: row.name || '', email: row.email || '', avatarUrl: row.avatar_url || '', plan: row.plan || '' };
  }

  async createSession(tokenHash, accountId, expiresAt) {
    await this.pool.query('delete from lumaloop_sessions where expires_at <= now()');
    await this.pool.query('insert into lumaloop_sessions (token_hash, account_id, expires_at) values ($1, $2, $3)', [
      tokenHash,
      accountId,
      new Date(expiresAt),
    ]);
  }

  async getSession(tokenHash) {
    const result = await this.pool.query('select account_id, expires_at from lumaloop_sessions where token_hash = $1', [tokenHash]);
    const row = result.rows[0];
    if (!row) return null;
    const expiresAt = new Date(row.expires_at).getTime();
    if (expiresAt <= Date.now()) {
      await this.deleteSession(tokenHash);
      return null;
    }
    return { accountId: row.account_id, expiresAt };
  }

  async deleteSession(tokenHash) {
    await this.pool.query('delete from lumaloop_sessions where token_hash = $1', [tokenHash]);
  }

  async getLog(accountId) {
    const result = await this.pool.query('select entries from lumaloop_wallpaper_logs where account_id = $1', [accountId]);
    const entries = result.rows[0]?.entries;
    return Array.isArray(entries) ? entries : [];
  }

  async saveLog(accountId, entries) {
    await this.pool.query(
      `insert into lumaloop_wallpaper_logs (account_id, entries, updated_at) values ($1, $2::jsonb, now())
       on conflict (account_id) do update set entries = excluded.entries, updated_at = now()`,
      [accountId, JSON.stringify(entries)],
    );
  }

  async mergeLog(accountId, merge) {
    const client = await this.pool.connect();
    try {
      await client.query('begin');
      // Serialize merges per account across app instances, so a second replica cannot drop entries.
      await client.query("select pg_advisory_xact_lock(hashtext('lumaloop-log'), hashtext($1::text))", [accountId]);
      const result = await client.query('select entries from lumaloop_wallpaper_logs where account_id = $1', [accountId]);
      const current = Array.isArray(result.rows[0]?.entries) ? result.rows[0].entries : [];
      const next = await merge(current);
      await client.query(
        `insert into lumaloop_wallpaper_logs (account_id, entries, updated_at) values ($1, $2::jsonb, now())
         on conflict (account_id) do update set entries = excluded.entries, updated_at = now()`,
        [accountId, JSON.stringify(next)],
      );
      await client.query('commit');
      return next;
    } catch (error) {
      await client.query('rollback').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  }

  async close() {
    await this.pool.end();
  }
}

function isLocalDatabaseUrl(url) {
  let hostname;
  try {
    hostname = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1' || hostname === '[::1]' || hostname.endsWith('.railway.internal');
}

export async function createStore() {
  const url = (process.env.DATABASE_URL || '').trim();
  if (!url) {
    const file = path.join(DATA_DIR, 'lumaloop.json');
    const store = new FileStore(file);
    await store.init();
    console.log(`Storage: JSON file at ${file} (set DATABASE_URL for Postgres, or point LUMALOOP_DATA_DIR at a volume).`);
    return store;
  }
  const pgModule = await import('pg');
  const Pool = pgModule.Pool || pgModule.default?.Pool;
  if (!Pool) throw new Error('The pg package is not installed. Run "npm install".');
  const local = isLocalDatabaseUrl(url);
  const ssl = process.env.DATABASE_SSL === 'false' ? false : local ? false : { rejectUnauthorized: false };
  const pool = new Pool({
    connectionString: url,
    ssl,
    max: 5,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    application_name: 'lumaloop',
  });
  // An idle connection can drop (for example during a database restart). Log it; the pool opens a new one on the next query.
  pool.on('error', (error) => console.error('Postgres connection error:', error.message));
  await pool.query(`create table if not exists lumaloop_accounts (
    id text primary key,
    name text not null default '',
    email text not null default '',
    avatar_url text not null default '',
    plan text not null default '',
    updated_at timestamptz not null default now()
  )`);
  await pool.query(`create table if not exists lumaloop_sessions (
    token_hash text primary key,
    account_id text not null references lumaloop_accounts(id) on delete cascade,
    created_at timestamptz not null default now(),
    expires_at timestamptz not null
  )`);
  await pool.query(`create table if not exists lumaloop_wallpaper_logs (
    account_id text primary key references lumaloop_accounts(id) on delete cascade,
    entries jsonb not null default '[]'::jsonb,
    updated_at timestamptz not null default now()
  )`);
  console.log('Storage: Postgres.');
  return new PostgresStore(pool);
}
