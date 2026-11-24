import { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import { cerrarSesion, guardarSesion, obtenerSesion } from '../utils/auth';
import type { Sesion } from '../utils/auth';

interface AuthCtx {
  sesion: Sesion | null;
  entrar: (sesion: Sesion) => void;
  salir: () => void;
}

const Ctx = createContext<AuthCtx | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [sesion, setSesion] = useState<Sesion | null>(() => obtenerSesion());

  const entrar = (s: Sesion) => {
    guardarSesion(s);
    setSesion(s);
  };

  const salir = () => {
    cerrarSesion();
    setSesion(null);
  };

  return <Ctx.Provider value={{ sesion, entrar, salir }}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>');
  return ctx;
}