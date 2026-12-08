import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, onSnapshot, collection, query, where } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../firebase';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [settings, setSettings] = useState(null);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [authLoaded, setAuthLoaded] = useState(false);
  const [unread, setUnread] = useState(0);
  const [offline, setOffline] = useState(false);

  // App settings (organisation name, logo, setup done)
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setSettingsLoaded(true);
      return undefined;
    }
    // If the database cannot be reached, stop waiting after a few seconds
    const timer = setTimeout(() => {
      setSettingsLoaded(true);
      setOffline(true);
    }, 8000);
    const stop = onSnapshot(
      doc(db, 'settings', 'app'),
      (snap) => {
        clearTimeout(timer);
        setSettings(snap.exists() ? snap.data() : null);
        setSettingsLoaded(true);
        setOffline(false);
      },
      () => {
        clearTimeout(timer);
        setSettingsLoaded(true);
      }
    );
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, []);

  // Logged-in user + their profile
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthLoaded(true);
      return undefined;
    }
    let stopProfile = () => {};
    const stopAuth = onAuthStateChanged(auth, (u) => {
      stopProfile();
      setUser(u);
      if (!u) {
        setProfile(null);
        setAuthLoaded(true);
        return;
      }
      stopProfile = onSnapshot(
        doc(db, 'users', u.uid),
        (snap) => {
          const data = snap.exists() ? snap.data() : null;
          if (data && data.active === false) {
            signOut(auth);
            return;
          }
          setProfile(data);
          setAuthLoaded(true);
        },
        () => setAuthLoaded(true)
      );
    });
    return () => {
      stopAuth();
      stopProfile();
    };
  }, []);

  // Unread notifications count
  useEffect(() => {
    if (!user) {
      setUnread(0);
      return undefined;
    }
    const q = query(collection(db, 'notifications'), where('userId', '==', user.uid));
    return onSnapshot(
      q,
      (snap) => setUnread(snap.docs.filter((d) => !d.data().read).length),
      () => setUnread(0)
    );
  }, [user]);

  const logout = useCallback(() => signOut(auth), []);

  const value = {
    user,
    profile,
    settings,
    unread,
    loading: !authLoaded || !settingsLoaded || (user && !profile && !authLoaded),
    setupDone: Boolean(settings?.setupDone),
    offline,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export function homePathFor(profile) {
  if (!profile) return '/login';
  if (profile.role === 'admin') return '/admin';
  if (profile.role === 'judge') return '/judge';
  return '/presenter';
}
