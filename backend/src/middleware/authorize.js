import { AppError } from '../utils/http.js';

// Pemetaan peran kanonik & backward compatibility
const ROLE_ALIASES = {
  // Marketing and Admin Kantor are separate duties. Keep both legacy values
  // accepted only when a route explicitly lists both roles.
  MARKETING: ['MARKETING'],
  ADMIN_KANTOR: ['ADMIN_KANTOR'],
  INSPECTOR: ['INSPECTOR', 'AHLI_K3'],
  AHLI_K3: ['INSPECTOR', 'AHLI_K3'],
  PIMPINAN: ['PIMPINAN', 'MANAGER'],
  MANAGER: ['PIMPINAN', 'MANAGER'],
  ADMIN_SISTEM: ['ADMIN_SISTEM']
};

function expandRoles(allowedRoles) {
  const expandedAllowedRoles = new Set();
  for (const role of allowedRoles) {
    expandedAllowedRoles.add(role);
    const aliases = ROLE_ALIASES[role] || [];
    for (const a of aliases) expandedAllowedRoles.add(a);
  }
  return expandedAllowedRoles;
}

function buildAuthorizer(allowedRoles, { allowManagerMutation = false } = {}) {
  const expandedAllowedRoles = expandRoles(allowedRoles);

  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'UNAUTHENTICATED', 'Autentikasi diperlukan.'));
    }

    const userRole = req.user.role;

    // PIMPINAN / MANAGER secara default hanya memiliki hak akses MONITORING.
    // Pengecualian eksplisit hanya untuk pengesahan/pengembalian LHPP sebagai
    // Ahli K3 Spesialis (lihat authorizeAk3Approval), di mana handler wajib
    // memvalidasi kompetensi aktif sesuai bidang & penugasan specialist_ak3_id.
    const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
    if (!allowManagerMutation && ['PIMPINAN', 'MANAGER'].includes(userRole) && isMutation) {
      return next(
        new AppError(
          403,
          'MANAGER_READ_ONLY',
          'Pimpinan/Manager hanya memiliki kewenangan monitoring (read-only) dan tidak diizinkan mengubah data operasional atau dokumen.'
        )
      );
    }

    if (!expandedAllowedRoles.has(userRole)) {
      return next(
        new AppError(403, 'FORBIDDEN', 'Anda tidak memiliki hak akses untuk operasi ini.')
      );
    }
    return next();
  };
}

export function authorize(...allowedRoles) {
  return buildAuthorizer(allowedRoles);
}

// Khusus endpoint pengesahan/pengembalian LHPP oleh pemegang kompetensi AK3 Spesialis.
// Berlaku untuk akun INSPECTOR/AHLI_K3 maupun MANAGER/PIMPINAN; handler wajib
// memvalidasi akun aktif, kompetensi AK3 aktif/belum kedaluwarsa sesuai kategori alat,
// status lolos QC Admin, dan penugasan eksplisit (specialist_ak3_id === req.user.id).
export function authorizeAk3Approval() {
  return buildAuthorizer(['INSPECTOR', 'AHLI_K3', 'PIMPINAN', 'MANAGER'], {
    allowManagerMutation: true
  });
}
