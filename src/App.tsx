/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { ClinicOnboarding } from './components/ClinicOnboarding';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LandingView } from './components/LandingView';
import { WorkspaceApp } from './components/WorkspaceApp';
import { fetchOwnedClinics } from './lib/clinicService';
import { auth, googleProvider } from './lib/firebase';

function ClinicFlowRoot() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [clinicLoading, setClinicLoading] = useState(false);
  const [activeClinicId, setActiveClinicId] = useState<string | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setActiveClinicId(null);
        setClinicLoading(false);
        return;
      }

      setClinicLoading(true);
      try {
        const clinics = await fetchOwnedClinics(nextUser.uid);
        setActiveClinicId(clinics[0]?.id ?? null);
      } catch (err) {
        setAuthError(
          err instanceof Error ? err.message : 'Unable to load your clinic workspace.',
        );
      } finally {
        setClinicLoading(false);
      }
    });
    return unsub;
  }, []);

  const handleGoogleSignIn = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveClinicId(null);
  };

  if (!authReady || clinicLoading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <div className="font-display text-lg font-bold text-slate-900">ClinicFlow</div>
          <div className="text-xs text-slate-500">Connecting workspace...</div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingView
        onSignIn={handleGoogleSignIn}
        signingIn={signingIn}
        authError={authError}
      />
    );
  }

  if (!activeClinicId) {
    return (
      <ClinicOnboarding
        uid={user.uid}
        userEmail={user.email}
        onCreated={(clinicId) => setActiveClinicId(clinicId)}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <WorkspaceApp
      uid={user.uid}
      userEmail={user.email}
      clinicId={activeClinicId}
      onSignOut={handleSignOut}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClinicFlowRoot />
    </ErrorBoundary>
  );
}
