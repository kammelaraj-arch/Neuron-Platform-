import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { CatalogField, RevealOutcome } from '@anvaya/contracts';
import {
  fixturePersonForm,
  fixturePersonFormFields,
  fixturePersonControls,
  fixturePersonFields,
  fixtureJurisdictionIN,
  fixtureLocaleContextEnIN,
} from '@anvaya/contracts/fixtures';
import { buildFormModel } from '../resolve/build-form-model';
import type { ResolveControlInput } from '../resolve/resolve-control';
import { MetadataForm } from './MetadataForm';

const T = 1700000000000;
const denied = (): Promise<RevealOutcome> => Promise.resolve({ status: 'denied', reason: 'fixture' });

// Per-field server decisions/data (the SERVER's authority — injected, never computed
// by the renderer). This is the "no mock data in production" pattern: synthetic data
// lives only in the test, behind the quarantined fixtures entrypoint.
function makeModel(onAudit: (e: unknown) => void) {
  const reveal = (value: string) => (): Promise<RevealOutcome> =>
    Promise.resolve({ status: 'revealed', decryptedValue: value, expiresAt: Date.now() + 10_000 });

  const decisions: Record<
    string,
    {
      canView: boolean;
      canEdit: boolean;
      masking: 'none' | 'masked' | 'redacted';
      display: string;
      onRevealRequest: () => Promise<RevealOutcome>;
    }
  > = {
    full_name: { canView: true, canEdit: true, masking: 'none', display: 'Asha Rao', onRevealRequest: denied },
    mobile: { canView: true, canEdit: false, masking: 'masked', display: '•••• 4321', onRevealRequest: reveal('+91 99999 04321') },
    ssn: { canView: false, canEdit: false, masking: 'redacted', display: '••• •• ••••', onRevealRequest: denied },
  };

  const resolveInput = (field: CatalogField): ResolveControlInput => {
    const d = decisions[field.name]!;
    return {
      permissions: {
        canView: d.canView,
        canEdit: d.canEdit,
        canShare: false,
        canExport: false,
        requiresStepUp: false,
        requiredRevealMethod: d.canView && d.masking !== 'none' ? 'tap' : 'none',
      },
      value: null,
      displayValue: d.display,
      maskingState: d.masking,
      provenance: { setBy: 'fixture_actor', setAt: T, verificationState: 'unverified', assuranceLevel: 0 },
      jurisdiction: fixtureJurisdictionIN,
      localeContext: fixtureLocaleContextEnIN,
      onAudit: onAudit as ResolveControlInput['onAudit'],
      onRevealRequest: d.onRevealRequest,
    };
  };

  return buildFormModel({
    form: fixturePersonForm,
    formFields: fixturePersonFormFields,
    controls: fixturePersonControls,
    fields: fixturePersonFields,
    resolveInput,
  });
}

describe('MetadataForm (metadata-driven, permission-aware)', () => {
  it('renders the form from catalog metadata with its accessible name', () => {
    render(<MetadataForm model={makeModel(vi.fn())} circleId="c1" />);
    expect(screen.getByRole('form', { name: 'Person Details' })).toBeInTheDocument();
  });

  it('renders an editable input for a field the server says canEdit', () => {
    render(<MetadataForm model={makeModel(vi.fn())} circleId="c1" />);
    const input = screen.getByLabelText('Full Name');
    expect(input).toBeInTheDocument();
    expect(input.tagName).toBe('INPUT');
    expect(input).toHaveValue('Asha Rao');
    expect(input).not.toHaveAttribute('readonly');
  });

  it('redacts a field the server says canView=false (value never shown)', () => {
    render(<MetadataForm model={makeModel(vi.fn())} circleId="c1" />);
    expect(screen.getByText('Redacted')).toBeInTheDocument();
    expect(screen.queryByText('••• •• ••••')).not.toBeInTheDocument();
  });

  it('reveals a masked field and emits a `reveal` audit event', async () => {
    const onAudit = vi.fn();
    render(<MetadataForm model={makeModel(onAudit)} circleId="c1" />);

    expect(screen.getByText('•••• 4321')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /reveal/i }));

    await waitFor(() => expect(screen.getByText('+91 99999 04321')).toBeInTheDocument());
    expect(onAudit).toHaveBeenCalledWith(expect.objectContaining({ type: 'reveal', outcome: 'success' }));
  });
});
