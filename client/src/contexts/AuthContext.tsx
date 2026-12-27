import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { AxiosError } from 'axios';
import { authAPI } from '../services';
import type { User } from '../types';

interface AuthResult {
  success: boolean;
  error?: string;
}

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<AuthResult>;
  signup: (name: string, email: string, password: string) => Promise<AuthResult>;
  logout: () => void;
  updateUserProfile: (updatedUser: User) => void;
  isAuthenticated: boolean;
  isAdmin: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(() => {
    const token = localStorage.getItem('token');
    const savedUser = localStorage.getItem('user');
    if (token && savedUser) {
      try {
        return JSON.parse(savedUser) as User;
      } catch {
        return null;
      }
    }
    return null;
  });
  const [loading, setLoading] = useState<boolean>(() => {
    return Boolean(localStorage.getItem('token') && localStorage.getItem('user'));
  });
  const [lastActivity, setLastActivity] = useState<number>(() => Date.now());

  const logout = useCallback((): void => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    localStorage.removeItem('tokenTimestamp');
    setUser(null);
  }, []);

  useEffect(() => {
    const updateActivity = (): void => setLastActivity(Date.now());

    window.addEventListener('mousemove', updateActivity);
    window.addEventListener('keypress', updateActivity);
    window.addEventListener('click', updateActivity);
    window.addEventListener('scroll', updateActivity);

    return () => {
      window.removeEventListener('mousemove', updateActivity);
      window.removeEventListener('keypress', updateActivity);
      window.removeEventListener('click', updateActivity);
      window.removeEventListener('scroll', updateActivity);
    };
  }, []);

  useEffect(() => {
    if (!user) return;

    const checkSession = (): void => {
      const now = Date.now();
      const IDLE_TIMEOUT = 60 * 60 * 1000;
      if (now - lastActivity > IDLE_TIMEOUT) {
        logout();
      }
    };

    const interval = setInterval(checkSession, 60 * 1000);
    return () => clearInterval(interval);
  }, [user, lastActivity, logout]);

  useEffect(() => {
    const token = localStorage.getItem('token');
    if (!token) {
      return;
    }

    let cancelled = false;
    const verifyToken = async (): Promise<void> => {
      try {
        const { data } = await authAPI.getCurrentUser();
        if (!cancelled) {
          setUser(data.user);
        }
      } catch (error) {
        console.error('Token verification failed:', error);
        if (!cancelled) {
          logout();
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    void verifyToken();
    return () => {
      cancelled = true;
    };
  }, [logout]);

  const login = async (email: string, password: string): Promise<AuthResult> => {
    try {
      const { data } = await authAPI.login({ email, password });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      localStorage.setItem('tokenTimestamp', Date.now().toString());
      setUser(data.user);
      setLastActivity(Date.now());
      return { success: true };
    } catch (error) {
      const axiosErr = error as AxiosError<{ error?: string }>;
      return {
        success: false,
        error: axiosErr.response?.data?.error || 'Login failed',
      };
    }
  };

  const signup = async (name: string, email: string, password: string): Promise<AuthResult> => {
    try {
      const { data } = await authAPI.signup({ name, email, password });
      localStorage.setItem('token', data.token);
      localStorage.setItem('user', JSON.stringify(data.user));
      localStorage.setItem('tokenTimestamp', Date.now().toString());
      setUser(data.user);
      setLastActivity(Date.now());
      return { success: true };
    } catch (error) {
      const axiosErr = error as AxiosError<{ error?: string }>;
      return {
        success: false,
        error: axiosErr.response?.data?.error || 'Signup failed',
      };
    }
  };

  const updateUserProfile = (updatedUser: User): void => {
    setUser(updatedUser);
    localStorage.setItem('user', JSON.stringify(updatedUser));
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        login,
        signup,
        logout,
        updateUserProfile,
        isAuthenticated: !!user,
        isAdmin: user?.role === 'Admin',
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
