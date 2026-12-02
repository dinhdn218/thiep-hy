// Mật khẩu, và xoá dữ liệu triệt để (gồm cả ảnh/nhạc đã tải lên) khi xoá thiệp hoặc tài khoản.
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { q } from '../db.js';
import * as storage from './storage.js';

const scrypt = promisify(crypto.scrypt);

export async function hashPassword(pw) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(pw, salt, 64);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export async function verifyPassword(pw, stored) {
  const [saltHex, hashHex] = String(stored).split(':');
  if (!saltHex || !hashHex) return false;
  const hash = await scrypt(String(pw), Buffer.from(saltHex, 'hex'), 64);
  const expected = Buffer.from(hashHex, 'hex');
  return expected.length === hash.length && crypto.timingSafeEqual(hash, expected);
}

/** Tên các tệp /uploads/... được nhắc tới trong dữ liệu thiệp */
export function referencedUploads(text) {
  const names = new Set();
  for (const m of String(text || '').matchAll(/\/uploads\/([a-f0-9]{24}\.[a-z0-9]{2,4})/g)) names.add(m[1]);
  return names;
}

async function removeFiles(names) {
  for (const name of names) {
    try {
      await storage.remove(name);
      q.deleteUpload.run(name);
    } catch (err) {
      console.error(`[xoá tệp] ${name}:`, err.message);
    }
  }
}

/** Xoá thiệp kèm RSVP, lời chúc, ảnh khách tải lên album và các tệp chỉ thiệp này dùng. */
export async function deleteInvitationFully(inv) {
  const albumFiles = q.albumNamesOf.all(inv.id).map((r) => r.name);
  const refs = referencedUploads(inv.data);
  const stillUsed = new Set();
  for (const other of q.invitationsOfUser.all(inv.user_id)) {
    if (other.id !== inv.id) referencedUploads(other.data).forEach((n) => stillUsed.add(n));
  }
  const owned = new Set(q.uploadsOfUser.all(inv.user_id).map((r) => r.name));
  q.deleteInvitation.run(inv.id);
  await removeFiles([...refs].filter((n) => owned.has(n) && !stillUsed.has(n)).concat(albumFiles));
}

/** Xoá tài khoản cùng toàn bộ thiệp, phản hồi, lời chúc và tệp của người dùng. */
export async function deleteUserFully(userId) {
  const names = q.uploadsOfUser.all(userId).map((r) => r.name);
  q.deleteUser.run(userId); // các bảng liên quan tự xoá theo (ON DELETE CASCADE)
  await removeFiles(names);
}
