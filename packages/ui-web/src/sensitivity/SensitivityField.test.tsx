import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { axe } from 'vitest-axe';
import type { ControlContract } from '@anvaya/contracts';
import {
  fixturePublicFieldIN,
  fixturePersonalMaskedFieldIN,
  fixtureSecretRedactedFieldUS,
} from '@anvaya/contracts/fixtures';
import { SensitivityField } from './SensitivityField';

const CIRCLE = 'circle_test';

describe('SensitivityField', () => {
  it('shows the value for a standard, viewable field', () => {
    render(<SensitivityField contract={fixturePublicFieldIN} circleId={CIRCLE} />);
    expect(screen.getByText('Fixture Person')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /reveal/i })).not.toBeInTheDocument();
  });

  it('redacts a field the server says canView=false (never shows a reveal affordance)', () => {
    render(<SensitivityField contract={fixtureSecretRedactedFieldUS} circleId={CIRCLE} />);
    expect(screen.getByText('Redacted')).toBeInTheDocument();
    expect(screen.queryByText(/social security number value/i)).not.toBeInTheDocument();
  });

  it('one-tap reveal surfaces the value AND emits a `reveal` audit event', async () => {
    const onAudit = vi.fn();
    const contract: ControlContract = {
      ...fixturePersonalMaskedFieldIN,
      permissions: {
        ...fixturePersonalMaskedFieldIN.permissions,
        canView: true,
        requiresStepUp: false,
        requiredRevealMethod: 'tap',
      },
      onAudit,
      onRevealRequest: () =>
        Promise.resolve({ status: 'revealed', decryptedValue: '+91 99999 00000', expiresAt: Date.now() + 10_000 }),
    };

    render(<SensitivityField contract={contract} circleId={CIRCLE} />);

    // masked first
    expect(screen.getByText('•••• •••• 1234')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reveal/i }));

    await waitFor(() => expect(screen.getByText('+91 99999 00000')).toBeInTheDocument());
    expect(onAudit).toHaveBeenCalledWith(expect.objectContaining({ type: 'reveal', outcome: 'success' }));
  });

  it('emits a `revealDenied` audit event when the server denies a reveal', async () => {
    const onAudit = vi.fn();
    const contract: ControlContract = {
      ...fixturePersonalMaskedFieldIN,
      permissions: {
        ...fixturePersonalMaskedFieldIN.permissions,
        canView: true,
        requiresStepUp: false,
        requiredRevealMethod: 'tap',
      },
      onAudit,
      onRevealRequest: () => Promise.resolve({ status: 'denied', reason: 'not authorised' }),
    };

    render(<SensitivityField contract={contract} circleId={CIRCLE} />);
    fireEvent.click(screen.getByRole('button', { name: /reveal/i }));

    await waitFor(() =>
      expect(onAudit).toHaveBeenCalledWith(expect.objectContaining({ type: 'revealDenied', outcome: 'denied' })),
    );
  });

  it('has no a11y violations in the default (standard) state', async () => {
    const { container } = render(<SensitivityField contract={fixturePublicFieldIN} circleId={CIRCLE} />);
    // color-contrast is disabled: jsdom cannot measure rendered colours (no canvas).
    const results = await axe(container, { rules: { 'color-contrast': { enabled: false } } });
    expect(results).toHaveNoViolations();
  });
});
