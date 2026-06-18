'use client';

// Onboarding wizard shell — drives the 3 steps (About you · Your family · Connect) from
// the onboarding context. If no account exists yet (e.g. deep link), sends to /signup.

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useOnboarding } from '@/context/onboarding';
import { Stepper } from '@/components/family/Stepper';
import { PersonalStep } from '@/components/family/steps/PersonalStep';
import { FamilyStep } from '@/components/family/steps/FamilyStep';
import { ConnectStep } from '@/components/family/steps/ConnectStep';

export default function OnboardingPage() {
  const router = useRouter();
  const { account, step, next, back } = useOnboarding();

  useEffect(() => {
    if (!account) router.replace('/signup');
  }, [account, router]);

  if (!account) return null;

  const isLast = step === 2;
  const finish = () => router.push('/home');

  return (
    <main>
      <Stepper current={step + 1} />
      {step === 0 ? <PersonalStep /> : step === 1 ? <FamilyStep /> : <ConnectStep />}

      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, marginTop: 22 }}>
        <button type="button" className="anv-btn" onClick={back} disabled={step === 0}>Back</button>
        {isLast ? (
          <button type="button" className="anv-btn anv-btn-primary" onClick={finish} style={{ border: 'none' }}>Finish setup</button>
        ) : (
          <button type="button" className="anv-btn anv-btn-primary" onClick={next} style={{ border: 'none' }}>
            {step === 1 ? 'Continue to connections' : 'Continue'}
          </button>
        )}
      </div>
    </main>
  );
}
