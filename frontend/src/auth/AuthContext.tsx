import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import * as authApi from '../api/auth';
import type { User } from '../api/auth';
import { setSessionExpiredHandler } from '../api/client';
import { useUserStore } from './userStore';

type AuthContextValue = {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  signup: (name: string, email: string, password: string) => Promise<void>;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
  updateProfile: (data: Partial<Pick<User, 'name' | 'email'>>) => Promise<void>;
  updateProfileImage: (file: File) => Promise<void>;
  deleteProfileImage: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const user = useUserStore((state) => state.user);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    authApi
      .fetchMe()
      .then((currentUser) => {
        if (!cancelled) useUserStore.getState().setUser(currentUser);
      })
      .catch(() => {
        if (!cancelled) useUserStore.getState().setUser(null);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setSessionExpiredHandler(() => useUserStore.getState().setUser(null));
    return () => setSessionExpiredHandler(null);
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    await useUserStore.getState().login(email, password);
  }, []);

  const signup = useCallback(async (name: string, email: string, password: string) => {
    await useUserStore.getState().signup(name, email, password);
  }, []);

  const refreshUser = useCallback(async () => {
    await useUserStore.getState().refreshUser();
  }, []);

  const logout = useCallback(async () => {
    try {
      await authApi.logout();
    } finally {
      useUserStore.getState().setUser(null);
    }
  }, []);

  const updateProfile = useCallback(async (data: Partial<Pick<User, 'name' | 'email'>>) => {
    await useUserStore.getState().updateProfile(data);
  }, []);

  const updateProfileImage = useCallback(async (file: File) => {
    await useUserStore.getState().updateProfileImage(file);
  }, []);

  const deleteProfileImage = useCallback(async () => {
    await useUserStore.getState().deleteProfileImage();
  }, []);

  const value = useMemo(
    () => ({
      user,
      loading,
      login,
      signup,
      refreshUser,
      logout,
      updateProfile,
      updateProfileImage,
      deleteProfileImage,
    }),
    [user, loading, login, signup, refreshUser, logout, updateProfile, updateProfileImage, deleteProfileImage],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
