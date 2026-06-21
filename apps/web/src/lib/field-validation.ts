// Mandatory per-field validation: EVERY catalogued field carries a regex, and the regex is
// COUNTRY-SPECIFIC where the real-world format differs (phone, postcode, passport no., driving-
// licence no., bank account no., vehicle reg, national IDs). The field→pattern assignment and
// the country-correct regex BOTH come from the shared catalogue in @anvaya/contracts
// (validation-patterns), which the API also uses to seed each fabric's validation_patterns
// table — so the model, the seeded table and the capture form validate identically (one source
// of truth). Select fields get an enum of their options.

import type { RegionCode } from '@anvaya/contracts';
import { patternIdForField, patternForScope, type PatternScope } from '@anvaya/contracts';
import type { RecordField } from './record-fields';

export interface FieldRegex { id: string; pattern: string; title: string }

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const scopeOf = (country?: RegionCode): PatternScope =>
  country === 'IN' || country === 'UK' || country === 'US' ? country : 'COMMON';

/** The mandatory regex for a field, resolved for the active country. Date → ISO date;
 *  select → an enum of its options; recognised kinds → their (country-specific) pattern;
 *  everything else → a safe generic pattern. */
export function fieldRegex(rf: RecordField, country?: RegionCode): FieldRegex {
  // A select is constrained to its own listed options (a per-field enum, no DB pattern needed).
  if (rf.type === 'select' && rf.options?.length) {
    return { id: `vp_enum_${rf.key}`, pattern: `^(${rf.options.map(esc).join('|')})$`, title: 'One of the listed options' };
  }
  const id = patternIdForField(rf.key, rf.type);
  const def = patternForScope(id, scopeOf(country));
  return { id: def.id, pattern: def.pattern, title: def.name };
}
