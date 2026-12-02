// Sao lưu cơ sở dữ liệu tự động.
// Mỗi lần sao lưu tạo một bản sao nhất quán (VACUUM INTO) trong data/backups,
// giữ lại BACKUP_KEEP bản gần nhất, và tải thêm một bản lên cloud nếu đã cấu hình lưu trữ S3.
import fs from 'node:fs';
import path from 'node:path';
import { db, DATA_DIR } from '../db.js';
import * as storage from './storage.js';

export const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const state = { running: false, lastError: null, lastRun: null };

const keep = () => Math.max(1, Number(process.env.BACKUP_KEEP) || 14);
const intervalHours = () => (process.env.BACKUP_INTERVAL_HOURS === undefined ? 24 : Number(process.env.BACKUP_INTERVAL_HOURS));

export function listBackups() {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR)
    .filter((f) => /^app-\d{8}-\d{6}\.db$/.test(f))
    .map((f) => {
      const st = fs.statSync(path.join(BACKUP_DIR, f));
      return { name: f, size: st.size, createdAt: st.mtimeMs };
    })
    .sort((a, b) => b.createdAt - a.createdAt);
}

export const backupStatus = () => ({
  ...state,
  intervalHours: intervalHours(),
  keep: keep(),
  cloud: storage.isCloud(),
});

export async function runBackup() {
  if (state.running) throw new Error('Đang sao lưu, vui lòng đợi.');
  state.running = true;
  try {
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
    let name = `app-${stamp}.db`;
    for (let i = 1; fs.existsSync(path.join(BACKUP_DIR, name)); i++) name = `app-${stamp.slice(0, -2)}${String(i).padStart(2, '0')}.db`;
    const file = path.join(BACKUP_DIR, name);
    db.exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);

    let cloud = false;
    if (storage.isCloud()) {
      await storage.put(`backups/${name}`, await fs.promises.readFile(file), 'application/vnd.sqlite3');
      cloud = true;
    }
    for (const old of listBackups().slice(keep())) fs.rmSync(path.join(BACKUP_DIR, old.name), { force: true });

    state.lastError = null;
    state.lastRun = Date.now();
    return { name, size: fs.statSync(file).size, cloud };
  } catch (err) {
    state.lastError = err.message;
    throw err;
  } finally {
    state.running = false;
  }
}

/** Lên lịch sao lưu định kỳ. BACKUP_INTERVAL_HOURS=0 để tắt. */
export function scheduleBackups() {
  const hours = intervalHours();
  if (!(hours > 0)) return;
  const ms = hours * 3600e3;
  const run = () => runBackup()
    .then((b) => console.log(`[sao lưu] Đã tạo ${b.name}${b.cloud ? ' (đã tải lên cloud)' : ''}`))
    .catch((e) => console.error('[sao lưu] Lỗi:', e.message));
  const last = listBackups()[0];
  if (!last || Date.now() - last.createdAt > ms) setTimeout(run, 15e3).unref();
  setInterval(run, ms).unref();
}
