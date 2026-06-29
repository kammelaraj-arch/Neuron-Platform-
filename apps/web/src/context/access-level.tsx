'use client';

// Session information-access level (L0–L3). Default L0 (Open). The user raises it on demand via a
// step-up (PIN / OTP / password by level); it AUTO-REVERTS to L0 after inactivity (walk-away
// protection) and on tab-hide, and resets on reload (re-auth each session). Lowering the level is
// free (reduces exposure). This is the client half of SEC-010; server-side grant enforcement of
// L2/L3 data endpoints is the follow-up.

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { AccessLevel } from '@/lib/info-library';
import { ACCESS_LEVELS_ENABLED } from '@/lib/feature-flags';
import { StepUpModal } from '@/components/family/StepUpModal';

interface AccessLevelCtx {
  level: AccessLevel;
  /** Raise to `target` (opens the step-up) or lower freely. */
  requestLevel: (target: AccessLevel) => void;
  timeoutMin: number;
}

const Ctx = createContext<AccessLevelCtx>({ level: 0, requestLevel: () => {}, timeoutMin: 5 });
export const useAccessLevel = () => useContext(Ctx);

const TIMEOUT_MIN = 5;

export function AccessLevelProvider({ children }: { children: ReactNode }) {
  // Levels switched off for build/testing: report max level so nothing is gated, no step-up, no
  // auto-revert. (Single point — every useAccessLevel() consumer sees L3 and shows everything.)
  if (!ACCESS_LEVELS_ENABLED) {
    return <Ctx.Provider value={{ level: 3, requestLevel: () => {}, timeoutMin: TIMEOUT_MIN }}>{children}</Ctx.Provider>;
  }
  return <AccessLevelProviderImpl>{children}</AccessLevelProviderImpl>;
}

function AccessLevelProviderImpl({ children }: { children: ReactNode }) {
  const [level, setLevel] = useState<AccessLevel>(0);
  const [pending, setPending] = useState<AccessLevel | null>(null);
  const levelRef = useRef<AccessLevel>(0);
  levelRef.current = level;
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const arm = useCallback(() => {
    if (timer.current) clearTimeout(timer.current);
    if (levelRef.current === 0) return;
    timer.current = setTimeout(() => setLevel(0), TIMEOUT_MIN * 60_000);
  }, []);

  useEffect(() => {
    if (level === 0) { if (timer.current) clearTimeout(timer.current); return; }
    arm();
    const reset = () => arm();
    const evts: (keyof WindowEventMap)[] = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    evts.forEach((e) => window.addEventListener(e, reset, { passive: true }));
    const vis = () => { if (document.visibilityState === 'hidden') setLevel(0); };
    document.addEventListener('visibilitychange', vis);
    return () => {
      evts.forEach((e) => window.removeEventListener(e, reset));
      document.removeEventListener('visibilitychange', vis);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [level, arm]);

  const requestLevel = useCallback((target: AccessLevel) => {
    if (target <= levelRef.current) { setLevel(target); return; } // lower / same: immediate
    setPending(target); // higher: step up
  }, []);

  return (
    <Ctx.Provider value={{ level, requestLevel, timeoutMin: TIMEOUT_MIN }}>
      {children}
      {pending !== null && (
        <StepUpModal
          target={pending}
          onClose={() => setPending(null)}
          onGranted={() => { setLevel(pending); setPending(null); }}
        />
      )}
    </Ctx.Provider>
  );
}
