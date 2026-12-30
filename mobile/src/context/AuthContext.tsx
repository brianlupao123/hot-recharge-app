import { productionBuild } from '../core/config/endpoints';
import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { UserProfile } from '../types';
import { AuthService } from '../data/repositories/authRepository';
import { subscribeToSession } from '../core/storage/secureSessionStore';

interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  sessionReset: number;
  sessionExpiredNotice: boolean;
  dismissSessionExpiredNotice: () => void;
  preview: () => Promise<void>;
  login: (identifier: string, pin: string) => Promise<UserProfile>;
  register: (
    name: string,
    phone: string,
    email: string,
    pin: string,
    extra?: Parameters<typeof AuthService.register>[4]
  ) => Promise<UserProfile>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [sessionReset, setSessionReset] = useState(0);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const initAuth = async () => {
    try {
      const session = await AuthService.getSession();
      if (productionBuild && session.user && (session.mode !== 'authenticated' || !session.token)) {
        await AuthService.logout();
        return;
      }
      if (session.user && !session.tokenExpired) {
        setUser(session.user);
        setToken(session.token);
      } else if (session.tokenExpired) {
        setSessionExpiredNotice(true);
      }
    } catch (err) {
      console.warn('[AuthContext] Init error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const unsubscribe = subscribeToSession(session => {
      setUser(session.tokenExpired ? null : session.user);
      setToken(session.token);
      if (session.tokenExpired) setSessionExpiredNotice(true);
      else if (session.signedOut || session.user) setSessionExpiredNotice(false);
      if (session.signedOut || session.tokenExpired) setSessionReset(previous => previous + 1);
    });
    void initAuth();
    return unsubscribe;
  }, []);

  const dismissSessionExpiredNotice = () => setSessionExpiredNotice(false);

  const preview = async () => {
    setSessionExpiredNotice(false);
    await AuthService.preview();
  };

  const login = async (identifier: string, pin: string): Promise<UserProfile> => {
    const loggedIn = await AuthService.login(identifier, pin);
    const session = await AuthService.getSession();
    setSessionExpiredNotice(false);
    setUser(loggedIn);
    setToken(session.token);
    return loggedIn;
  };

  const register = async (
    name: string,
    phone: string,
    email: string,
    pin: string,
    extra?: Parameters<typeof AuthService.register>[4]
  ): Promise<UserProfile> => {
    const registered = await AuthService.register(name, phone, email, pin, extra);
    const session = await AuthService.getSession();
    setSessionExpiredNotice(false);
    setUser(registered);
    setToken(session.token);
    return registered;
  };

  const logout = async (): Promise<void> => {
    setSessionExpiredNotice(false);
    await AuthService.logout();
    setUser(null);
    setToken(null);
  };

  const refreshUser = async (): Promise<void> => {
    const current = await AuthService.refreshProfile();
    setUser(current);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isAuthenticated: !!user,
        isLoading,
        sessionReset,
        sessionExpiredNotice,
        dismissSessionExpiredNotice,
        preview,
        login,
        register,
        logout,
        refreshUser
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
