import bcrypt from 'bcryptjs';
import { pathToFileURL } from 'node:url';
import { env, validateProductionEnv } from '../src/config/env.js';
import { runMigrations } from '../src/database/migrate.js';
import { pool, withTransaction } from '../src/database/pool.js';
import { seedOfficialLhppTemplates } from './seed.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STRONG_PASSWORD_PATTERN = /^(?=.*[A-Za-z])(?=.*\d)(?=.*[^A-Za-z0-9\s]).{16,128}$/;

export async function bootstrapProductionAdmin({
  email = process.env.BOOTSTRAP_ADMIN_EMAIL,
  fullName = process.env.BOOTSTRAP_ADMIN_NAME,
  password = process.env.BOOTSTRAP_ADMIN_PASSWORD
} = {}) {
  if (!env.isProd) {
    throw new Error('Bootstrap admin hanya boleh dijalankan dengan NODE_ENV=production.');
  }

  validateProductionEnv(env, { strict: true });

  const normalizedEmail = String(email || '').trim().toLowerCase();
  const normalizedName = String(fullName || '').trim();
  if (!EMAIL_PATTERN.test(normalizedEmail)) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL harus berisi alamat email yang valid.');
  }
  if (normalizedName.length < 2 || normalizedName.length > 120) {
    throw new Error('BOOTSTRAP_ADMIN_NAME wajib berisi 2 sampai 120 karakter.');
  }
  if (!STRONG_PASSWORD_PATTERN.test(String(password || ''))) {
    throw new Error(
      'BOOTSTRAP_ADMIN_PASSWORD wajib 16 sampai 128 karakter dan memuat huruf, angka, serta simbol.'
    );
  }

  await runMigrations();

  const username = normalizedEmail.split('@')[0].replace(/[^a-z0-9._-]/g, '').slice(0, 80);
  if (username.length < 2) {
    throw new Error('Bagian nama pengguna dari email harus berisi minimal 2 karakter yang valid.');
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const admin = await withTransaction(async (db) => {
    // Serialize concurrent first-run invocations so they cannot create multiple initial admins.
    await db.query('LOCK TABLE users IN ACCESS EXCLUSIVE MODE');
    const { rows: userCountRows } = await db.query('SELECT count(*)::int AS count FROM users');
    if (userCountRows[0].count !== 0) {
      throw new Error(
        'Bootstrap dihentikan karena database sudah berisi pengguna. Gunakan alur manajemen pengguna setelah login.'
      );
    }

    const { rows } = await db.query(
      `INSERT INTO users (email, username, full_name, role, password_hash, is_active)
       VALUES ($1, $2, $3, 'ADMIN_SISTEM', $4, true)
       RETURNING id, email, full_name, role`,
      [normalizedEmail, username, normalizedName, passwordHash]
    );
    await seedOfficialLhppTemplates(db, rows[0].id);
    return rows[0];
  });

  return admin;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  bootstrapProductionAdmin()
    .then((admin) => {
      console.log(`Bootstrap awal selesai untuk ${admin.email} (${admin.role}).`);
      console.log('Database berisi satu admin awal dan template LHPP. Tidak ada akun, klien, atau SKP contoh yang dibuat.');
    })
    .catch((error) => {
      console.error(`Bootstrap production gagal: ${error.message}`);
      process.exitCode = 1;
    })
    .finally(() => pool.end());
}
