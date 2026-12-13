import React, { createContext, useCallback, useEffect, useMemo, useState } from 'react';
import {
  authApi,
  getStoredSession,
  setStoredSession,
} from '../services/apiClient';

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [isLoading, setIsLoading] = useState(true);

  const restoreSession = useCallback(async () => {
    const session = getStoredSession();
    if (!session?.access_token) {
      setUser(null);
      setIsLoading(false);
      return;
    }

    try {
      const response = await authApi.getMe();
      setUser(response.data.user);
    } catch {
      setStoredSession(null);
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    restoreSession();
  }, [restoreSession]);

  const login = useCallback(async (email, password) => {
    const response = await authApi.login({ email, password });
    setStoredSession(response.data.session);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const bootstrapAdmin = useCallback(async (payload) => {
    const response = await authApi.bootstrapAdmin(payload);
    setStoredSession(response.data.session);
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      if (getStoredSession()?.access_token) {
        await authApi.logout();
      }
    } catch {
      // Clear local session even if token already expired
    } finally {
      setStoredSession(null);
      setUser(null);
    }
  }, []);

  const refreshProfile = useCallback(async () => {
    const response = await authApi.getMe();
    setUser(response.data.user);
    return response.data.user;
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      bootstrapAdmin,
      logout,
      refreshProfile,
      setUser,
    }),
    [user, isLoading, login, bootstrapAdmin, logout, refreshProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
