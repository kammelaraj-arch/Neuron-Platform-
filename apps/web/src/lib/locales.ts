// Canonical locale list for the admin demo surfaces (one source of truth — the
// Library and the sample Person form both use it). Covers the 22 scheduled Indian
// languages plus English (India/UK), Scottish English and Welsh. Labels show the
// English name + autonym so the option is readable even when the device lacks the
// script font. `dir` carries writing direction (Kashmiri/Sindhi are RTL).
//
// Field labels localize from CatalogField.displayNameI18n; where a translation isn't
// present the resolver falls back (language → English), so every locale renders.

export interface LocaleOption {
  code: string;
  /** "English name · autonym" — readable even without the script font installed. */
  label: string;
  dir: 'ltr' | 'rtl';
}

export const LOCALES: LocaleOption[] = [
  { code: 'en-IN', label: 'English (India)', dir: 'ltr' },
  { code: 'en-GB', label: 'English (UK)', dir: 'ltr' },
  { code: 'en-GB-scotland', label: 'Scottish English', dir: 'ltr' },
  { code: 'cy', label: 'Welsh · Cymraeg', dir: 'ltr' },
  // 22 scheduled languages of India (Eighth Schedule), alphabetical by English name.
  { code: 'as', label: 'Assamese · অসমীয়া', dir: 'ltr' },
  { code: 'bn', label: 'Bengali · বাংলা', dir: 'ltr' },
  { code: 'brx', label: 'Bodo · बर’', dir: 'ltr' },
  { code: 'doi', label: 'Dogri · डोगरी', dir: 'ltr' },
  { code: 'gu', label: 'Gujarati · ગુજરાતી', dir: 'ltr' },
  { code: 'hi', label: 'Hindi · हिन्दी', dir: 'ltr' },
  { code: 'kn', label: 'Kannada · ಕನ್ನಡ', dir: 'ltr' },
  { code: 'ks', label: 'Kashmiri · کٲشُر', dir: 'rtl' },
  { code: 'kok', label: 'Konkani · कोंकणी', dir: 'ltr' },
  { code: 'mai', label: 'Maithili · मैथिली', dir: 'ltr' },
  { code: 'ml', label: 'Malayalam · മലയാളം', dir: 'ltr' },
  { code: 'mni', label: 'Manipuri · মৈতৈলোন্', dir: 'ltr' },
  { code: 'mr', label: 'Marathi · मराठी', dir: 'ltr' },
  { code: 'ne', label: 'Nepali · नेपाली', dir: 'ltr' },
  { code: 'or', label: 'Odia · ଓଡ଼ିଆ', dir: 'ltr' },
  { code: 'pa', label: 'Punjabi · ਪੰਜਾਬੀ', dir: 'ltr' },
  { code: 'sa', label: 'Sanskrit · संस्कृतम्', dir: 'ltr' },
  { code: 'sat', label: 'Santali · ᱥᱟᱱᱛᱟᱲᱤ', dir: 'ltr' },
  { code: 'sd', label: 'Sindhi · سنڌي', dir: 'rtl' },
  { code: 'ta', label: 'Tamil · தமிழ்', dir: 'ltr' },
  { code: 'te', label: 'Telugu · తెలుగు', dir: 'ltr' },
  { code: 'ur', label: 'Urdu · اردو', dir: 'rtl' },
];

export function localeByCode(code: string): LocaleOption {
  return LOCALES.find((l) => l.code === code) ?? LOCALES[0]!;
}

// Human language NAMES (English name + autonym) for the profile's mother-tongue and
// known-languages selectors. Derived from LOCALES so there's one source of truth, with
// English listed first. Used as plain option labels (the value stored is this label).
export const LANGUAGE_NAMES: string[] = [
  'English',
  ...LOCALES.filter((l) => !l.code.startsWith('en'))
    .map((l) => l.label)
    .sort((a, b) => a.localeCompare(b)),
];

// Fluency levels for a known language (CEFR-inspired, plain language for families).
export const FLUENCY_LEVELS: string[] = [
  'Native',
  'Fluent',
  'Advanced',
  'Intermediate',
  'Basic',
];

// Map a user's preferred-language NAME (as shown in the profile dropdown) to a locale code,
// so labels / help text / validation messages translate by the selected language — the same
// for every country fabric. Falls back to English.
const LANGUAGE_TO_LOCALE: Record<string, string> = {
  English: 'en-GB', Hindi: 'hi', Bengali: 'bn', Telugu: 'te', Tamil: 'ta',
  Gujarati: 'gu', Punjabi: 'pa', Urdu: 'ur', Marathi: 'mr', Kannada: 'kn',
  Malayalam: 'ml', Odia: 'or', Assamese: 'as', Nepali: 'ne',
};
export function localeForLanguage(name: string | undefined, fallback = 'en-GB'): string {
  return (name && LANGUAGE_TO_LOCALE[name]) || fallback;
}
