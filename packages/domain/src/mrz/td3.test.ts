import { describe, it, expect } from 'vitest';
import { parseTd3 } from './td3';

// ICAO 9303 TD3 specimen (Anna Maria Eriksson) — check digits are valid.
const SPECIMEN = [
  'P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<',
  'L898902C36UTO7408122F1204159ZE184226B<<<<<10',
].join('\n');

describe('parseTd3', () => {
  it('parses the ICAO specimen into structured fields', () => {
    const r = parseTd3(SPECIMEN);
    expect(r).not.toBeNull();
    expect(r!.documentType).toBe('P');
    expect(r!.issuingCountry).toBe('UTO');
    expect(r!.surname).toBe('ERIKSSON');
    expect(r!.givenNames).toBe('ANNA MARIA');
    expect(r!.passportNumber).toBe('L898902C3');
    expect(r!.nationality).toBe('UTO');
    expect(r!.dateOfBirth).toBe('1974-08-12');
    expect(r!.sex).toBe('F');
    expect(r!.dateOfExpiry).toBe('2012-04-15');
    expect(r!.valid).toBe(true);
  });

  it('accepts a single 88-char blob', () => {
    const r = parseTd3(SPECIMEN.replace('\n', ''));
    expect(r?.passportNumber).toBe('L898902C3');
  });

  it('returns null for non-TD3 text', () => {
    expect(parseTd3('not an mrz')).toBeNull();
  });

  it('still extracts fields but flags invalid when a check digit is wrong', () => {
    const bad = parseTd3('P<UTOERIKSSON<<ANNA<MARIA<<<<<<<<<<<<<<<<<<<\nL898902C30UTO7408122F1204159ZE184226B<<<<<10');
    expect(bad?.surname).toBe('ERIKSSON');
    expect(bad?.valid).toBe(false);
  });
});
