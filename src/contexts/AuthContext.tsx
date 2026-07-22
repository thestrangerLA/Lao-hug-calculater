import React, { createContext, useContext, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { toast } from 'sonner';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // We always use a local guest session now to simplify things
    let persistentId = localStorage.getItem('lth_local_guest_id');
    if (!persistentId) {
      persistentId = `guest_${Math.random().toString(36).substring(2, 15)}`;
      localStorage.setItem('lth_local_guest_id', persistentId);
    }

    setUser({
      uid: persistentId,
      displayName: 'Guest User',
      isAnonymous: true,
      email: null,
      emailVerified: false,
      metadata: {},
      providerData: [],
      refreshToken: '',
      tenantId: null,
      delete: async () => { localStorage.removeItem('lth_local_guest_id'); window.location.reload(); },
      getIdToken: async () => '',
      getIdTokenResult: async () => ({} as any),
      reload: async () => {},
      toJSON: () => ({}),
      phoneNumber: null,
      photoURL: null,
    } as any);
    
    setLoading(false);
  }, []);

  const login = async () => {
    // No-op or show a console warning
    console.warn("Login system has been removed.");
  };

  const logout = async () => {
    localStorage.removeItem('lth_local_guest_id');
    window.location.reload();
  };


  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
