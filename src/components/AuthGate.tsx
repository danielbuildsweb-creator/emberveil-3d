import React, { useMemo, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { GoogleAuthProvider, signInWithCredential, signInWithPopup } from 'firebase/auth';
import { FirebaseAuthentication } from '@capacitor-firebase/authentication';
import { auth, getStandaloneSignInUrl, googleProvider } from '../firebase';
import { IconGoogle } from './Icons';

interface AuthGateProps {
  onSignedIn?: () => void;
}

export const AuthGate: React.FC<AuthGateProps> = ({ onSignedIn }) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showStandaloneLink, setShowStandaloneLink] = useState(
    () => typeof window !== 'undefined' && !Capacitor.isNativePlatform() && window.self !== window.top
  );

  const embers = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        id: i,
        left: `${(i * 5.7 + 4) % 94}%`,
        delay: `${(i * 0.65) % 6}s`,
        duration: `${5.5 + (i % 5) * 1.15}s`,
        size: `${3 + (i % 3)}px`,
      })),
    []
  );

  const handleGoogleSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      if (Capacitor.isNativePlatform()) {
        const result = await FirebaseAuthentication.signInWithGoogle();
        const idToken = result.credential?.idToken;
        if (!idToken) {
          throw new Error('Missing Google ID token from native sign-in.');
        }
        const credential = GoogleAuthProvider.credential(idToken);
        await signInWithCredential(auth, credential);
      } else {
        await signInWithPopup(auth, googleProvider);
      }
      onSignedIn?.();
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code ?? '';
      if (Capacitor.isNativePlatform()) {
        const msg = err instanceof Error ? err.message : String(err);
        setError(
          msg.includes('10') || msg.toLowerCase().includes('developer')
            ? 'Android Google Sign-In needs this APK signing SHA-1 fingerprint added in Firebase Console (Project Settings → Android App).'
            : 'Could not complete Google Sign-In on this device. Please try again.'
        );
      } else if (
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setShowStandaloneLink(true);
        setError(
          code === 'auth/unauthorized-domain'
            ? 'This domain is still activating for sign-in. Wait a moment and reload, or open in a standalone browser window.'
            : 'The sign-in popup was blocked or closed. Allow popups or open Emberveil in a browser tab to create your account.'
        );
      } else {
        setError('Could not complete sign-in. Please try again in a moment.');
      }
    } finally {
      setBusy(false);
    }
  };

  const standaloneUrl = getStandaloneSignInUrl();

  return (
    <main className="auth-gate">
      <img src="/assets/realm_banner.jpg" alt="Obsidian Citadel Gate" className="auth-bg" />
      <div className="auth-vignette" />
      <div className="ember-field" aria-hidden="true">
        {embers.map((e) => (
          <span
            key={e.id}
            className="ember"
            style={{
              left: e.left,
              width: e.size,
              height: e.size,
              animationDelay: e.delay,
              animationDuration: e.duration,
            }}
          />
        ))}
      </div>

      <section className="auth-panel">
        <div className="auth-kicker">Chronicles of Ash &amp; Gold</div>
        <h1 className="auth-title">EMBERVEIL</h1>
        <p className="auth-subtitle">
          Create your account to forge a hero, conquer haunted realms, collect rare relics, and rise in the Hall of Legends.
        </p>

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        <button
          id="btn-google-signin"
          type="button"
          className="google-btn"
          onClick={handleGoogleSignIn}
          disabled={busy}
        >
          <IconGoogle size={18} />
          <span>{busy ? 'Opening the Gate...' : 'Continue with Google'}</span>
        </button>

        {showStandaloneLink && (
          <a
            href={standaloneUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="standalone-link"
          >
            Open in Browser to Sign In
          </a>
        )}

        <div className="auth-features">
          <div className="auth-feature">3 Hero Classes</div>
          <div className="auth-feature">Cloud Saved</div>
          <div className="auth-feature">Boss Raids</div>
        </div>
      </section>
    </main>
  );
};
