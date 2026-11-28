'use client';
import { createContext, useContext } from 'react';
import type { User } from './types';

type Ctx = { user: User; refresh: () => Promise<void>; logout: () => Promise<void> };
export const AuthContext = createContext<Ctx | null>(null);
export const useAuth = () => {
  const c = useContext(AuthContext);
  if (!c) throw new Error('useAuth must be used inside the app layout');
  return c;
};
