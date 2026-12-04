import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  onIdTokenChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase';

interface AuthContextValue {
  firebaseUser: User | null;
  idToken: string | null;
  loading: boolean;
  signInWithGoogle: () => Promise<{ user: User; token: string }>;
  signOutFirebase: () => Promise<void>;
  getFreshToken: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [idToken, setIdToken] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    const unsubscribe = onIdTokenChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const token = await user.getIdToken();
          setIdToken(token);
        } catch {
          setIdToken(null);
        }
      } else {
        setIdToken(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const signInWithGoogle = useCallback(async () => {
    let timerId: number | undefined;
    try {
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        timerId = window.setTimeout(() => {
          reject(new Error('auth/timeout'));
        }, 20000);
      });
      const result = await Promise.race([
        signInWithPopup(auth, googleAuthProvider),
        timeoutPromise,
      ]);
      const token = await result.user.getIdToken();
      setFirebaseUser(result.user);
      setIdToken(token);
      return { user: result.user, token };
    } catch (err) {
      const code =
        typeof err === 'object' && err !== null && 'code' in err
          ? String((err as { code?: unknown }).code || '')
          : err instanceof Error
          ? err.message
          : '';
      if (code.includes('unauthorized-domain')) {
        throw new Error(
          'El dominio actual no está autorizado para la ventana de Google. Entra abajo con tu usuario del aula ("enrique" o "profesor").'
        );
      }
      if (code.includes('popup-blocked')) {
        throw new Error(
          'El navegador bloqueó la ventana emergente de Google. Permite ventanas emergentes o entra abajo con tu usuario ("enrique").'
        );
      }
      if (code.includes('popup-closed-by-user') || code.includes('cancelled-popup-request')) {
        throw new Error(
          'Se cerró la ventana de Google antes de completar el acceso. Puedes intentar de nuevo o entrar abajo con usuario y contraseña.'
        );
      }
      if (code.includes('operation-not-allowed')) {
        throw new Error(
          'El acceso con Google no está habilitado en este dominio. Usa tu usuario del aula ("enrique" o "profesor") justo debajo.'
        );
      }
      if (code.includes('network-request-failed') || code.includes('timeout')) {
        throw new Error(
          'No se pudo conectar con Google (puede requerir VPN o la ventana fue bloqueada). Usa tu usuario del aula ("enrique") abajo: funciona directo y sin VPN.'
        );
      }
      throw new Error(
        'No se pudo iniciar sesión con Google en este entorno. Usa tu usuario del aula ("enrique" o "profesor") debajo.'
      );
    } finally {
      if (timerId !== undefined) window.clearTimeout(timerId);
    }
  }, []);

  const signOutFirebase = useCallback(async () => {
    setIdToken(null);
    setFirebaseUser(null);
    await signOut(auth);
  }, []);

  const getFreshToken = useCallback(async (): Promise<string | null> => {
    const current = auth.currentUser;
    if (!current) return idToken;
    try {
      const token = await current.getIdToken();
      setIdToken(token);
      return token;
    } catch {
      return idToken;
    }
  }, [idToken]);

  return (
    <AuthContext.Provider
      value={{
        firebaseUser,
        idToken,
        loading,
        signInWithGoogle,
        signOutFirebase,
        getFreshToken,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider.');
  }
  return ctx;
}
