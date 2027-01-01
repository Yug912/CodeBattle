import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler, tokenStore } from '../lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => tokenStore.get());
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(!!tokenStore.get());

  const logout = useCallback(() => {
    tokenStore.set(null);
    setToken(null);
    setUser(null);
  }, []);

  // Braces matter: returning the handler would make React call logout() as a cleanup
  useEffect(() => {
    setUnauthorizedHandler(logout);
  }, [logout]);

  // Restore the session on load
  useEffect(() => {
    if (!token) return setLoading(false);
    let cancelled = false;
    api
      .me()
      .then(({ user }) => !cancelled && setUser(user))
      .catch((err) => !cancelled && err.status === 401 && logout())
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
    // only on first mount: login/register set the user directly
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleAuth = useCallback(({ token, user }) => {
    tokenStore.set(token);
    setToken(token);
    setUser(user);
    return user;
  }, []);

  const value = useMemo(
    () => ({
      token,
      user,
      loading,
      login: (email, password) => api.login({ email, password }).then(handleAuth),
      register: (username, email, password) => api.register({ username, email, password }).then(handleAuth),
      // a new Google user gets { needsUsername, suggestedUsername } back instead of being logged in
      loginWithGoogle: (credential, username, password) =>
        api.googleLogin(credential, username, password).then((r) => (r.needsUsername ? r : handleAuth(r))),
      resetPassword: (email, code, password) => api.resetPassword({ email, code, password }).then(handleAuth),
      refreshUser: () => api.me().then(({ user }) => setUser(user)),
      // new username → new token (the token carries the username)
      updateUsername: (username) => api.updateMe({ username }).then(handleAuth),
      // set a first password (Google accounts) or change it (needs the current one)
      setPassword: (newPassword, currentPassword) =>
        api.updateMe({ newPassword, ...(currentPassword && { currentPassword }) }).then(handleAuth),
      logout,
    }),
    [token, user, loading, handleAuth, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
