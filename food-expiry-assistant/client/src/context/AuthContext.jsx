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
      const res = await authApi.getMe();
      setUser(res.data.user);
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
    const res = await authApi.login({ email, password });
    setStoredSession(res.data.session);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const setupAccount = useCallback(async (payload) => {
    const res = await authApi.setupAccount(payload);
    setStoredSession(res.data.session);
    setUser(res.data.user);
    return res.data.user;
  }, []);

  const logout = useCallback(() => {
    setStoredSession(null);
    setUser(null);
  }, []);

  const value = useMemo(
    () => ({
      user,
      isAuthenticated: Boolean(user),
      isLoading,
      login,
      setupAccount,
      logout,
      setUser,
    }),
    [user, isLoading, login, setupAccount, logout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
