import { useEffect, useRef, useState } from 'react';
import { api } from '../lib/api';

const SCRIPT = 'https://accounts.google.com/gsi/client';
let scriptPromise = null;

/** Loads Google's sign-in script once */
function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    s.onload = () => resolve(window.google);
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error("Couldn't load Google sign-in"));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/**
 * "Continue with Google". Shows nothing unless the server has a Google client ID set
 * (GET /auth/providers) and Google's script loads (it needs internet).
 * onCredential(credential) gets Google's ID token, which the server checks.
 */
export default function GoogleButton({ onCredential, text = 'continue_with' }) {
  const box = useRef(null);
  const cb = useRef(onCredential);
  cb.current = onCredential;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const { google: cfg } = await api.authProviders();
        if (!alive || !cfg?.clientId) return;
        const google = await loadGoogle();
        if (!alive || !box.current) return;
        google.accounts.id.initialize({ client_id: cfg.clientId, callback: (r) => r?.credential && cb.current(r.credential) });
        google.accounts.id.renderButton(box.current, {
          theme: document.documentElement.classList.contains('dark') ? 'filled_black' : 'outline',
          size: 'large',
          text,
          shape: 'rectangular',
          width: Math.min(box.current.offsetWidth || 320, 400),
        });
        setReady(true);
      } catch {
        // no Google sign-in (not set up, offline, or blocked): the email form still works
      }
    })();
    return () => {
      alive = false;
    };
  }, [text]);

  return (
    <div className={ready ? '' : 'hidden'} data-testid="google-signin">
      <div ref={box} className="flex justify-center" />
      <div className="my-4 flex items-center gap-3 text-xs text-zinc-500">
        <span className="h-px flex-1 bg-white/10" /> or <span className="h-px flex-1 bg-white/10" />
      </div>
    </div>
  );
}
