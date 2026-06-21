// DI tokens kept in a leaf module (no imports) so providers can depend on them without
// creating a circular import back to core.module (which itself registers those providers).
export const APP_CONFIG = 'APP_CONFIG';
