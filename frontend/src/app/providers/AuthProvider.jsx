import { clearInspectionCache } from '../../lib/utils/inspection-offline-cache.js';
import { clearOfflineUserData } from '../../lib/utils/offline-sync.js';
import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, setAccessToken, setOnUnauthorized, performRefresh } from '../../lib/api/axios.js';

const AuthContext = createContext(null);
const AUTH_USER_KEY = 'urd_auth_user';

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    try {
      const stored = localStorage.getItem(AUTH_USER_KEY);
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });
  const [loading, setLoading] = useState(true);

  const clearSession = useCallback(() => {
    clearInspectionCache();
    setAccessToken(null);
    setUser(null);
    try {
      localStorage.removeItem(AUTH_USER_KEY);
    } catch {
      // Sesi tetap dibersihkan di memori jika penyimpanan browser tidak tersedia.
    }
  }, []);

  useEffect(() => {
    clearInspectionCache({ legacyOnly: true });
    setOnUnauthorized(clearSession);
    let mounted = true;

    async function bootstrap() {
      const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (offlineNow) {
        if (mounted) setLoading(false);
        return;
      }
      try {
        const data = await performRefresh();
        if (mounted && data?.user) {
          setUser(data.user);
          try {
            localStorage.setItem(AUTH_USER_KEY, JSON.stringify(data.user));
          } catch {
            // Autentikasi aktif di memori meski cache lokal tidak dapat ditulis.
          }
        }
      } catch (err) {
        const isNetworkFailure =
          !err?.response ||
          err?.code === 'ERR_NETWORK' ||
          (typeof navigator !== 'undefined' && navigator.onLine === false);
        // Jangan logout paksa saat perangkat sedang offline / kehilangan sinyal di lapangan.
        if (mounted && !isNetworkFailure) {
          clearSession();
        }
      } finally {
        if (mounted) setLoading(false);
      }
    }

    const handleBackOnline = () => {
      performRefresh()
        .then((data) => {
          if (mounted && data?.user) {
            setUser(data.user);
            try {
              localStorage.setItem(AUTH_USER_KEY, JSON.stringify(data.user));
            } catch {
              // ignore
            }
          }
        })
        .catch(() => {
          // Biarkan interceptor menangani jika sesi benar-benar kedaluwarsa saat request API berikutnya.
        });
    };

    bootstrap();
    window.addEventListener('online', handleBackOnline);
    return () => {
      mounted = false;
      window.removeEventListener('online', handleBackOnline);
    };
  }, [clearSession]);

  const login = async (username, password) => {
    const { data } = await api.post('/auth/login', { username, password });
    setAccessToken(data.accessToken);
    setUser(data.user);
    try {
      localStorage.setItem(AUTH_USER_KEY, JSON.stringify(data.user));
    } catch {
      // Login berhasil di memori; cache sesi lokal bersifat opsional.
    }
    return data.user;
  };

  const logout = async () => {
    try {
      await api.post('/auth/logout');
    } catch {
      // Tetap bersihkan sesi lokal meski server sedang tidak dapat dijangkau.
    }
    clearSession();
    await clearOfflineUserData();
  };

  const updateUser = useCallback((updatedUserData) => {
    setUser((prev) => {
      const merged = { ...prev, ...updatedUserData };
      try {
        localStorage.setItem(AUTH_USER_KEY, JSON.stringify(merged));
      } catch {
        // Perubahan profil tetap berlaku pada sesi aktif.
      }
      return merged;
    });
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, logout, updateUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth harus dipanggil di dalam AuthProvider');
  return ctx;
}

export function useOptionalAuth() {
  return useContext(AuthContext);
}
