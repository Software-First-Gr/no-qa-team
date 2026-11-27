import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { get, post } from './api';
import type { Role, User } from './domain/orders';

interface AuthState { user: User | null; loading: boolean; signIn(userName: string, password: string): Promise<void>; signOut(): Promise<void> }
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    get<User>('/api/me').then(setUser, () => setUser(null)).finally(() => setLoading(false));
  }, []);
  const signIn = useCallback(async (userName: string, password: string) => setUser(await post<User>('/api/login', { userName, password })), []);
  const signOut = useCallback(async () => { await post('/api/logout', {}); setUser(null); }, []);
  return <AuthContext.Provider value={{ user, loading, signIn, signOut }}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth outside AuthProvider');
  return ctx;
}

/** 'signed-in' = any role. Signed out goes to /login, wrong role to /denied. */
export type Access = 'public' | 'signed-in' | Role[];

export function Guard({ access, children }: { access: Access; children: ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (access === 'public') return children;
  if (loading) return <p>Loading…</p>;
  if (!user) return <Navigate to={`/login?returnUrl=${encodeURIComponent(location.pathname)}`} replace />;
  if (access !== 'signed-in' && !access.includes(user.role)) return <Navigate to="/denied" replace />;
  return children;
}
