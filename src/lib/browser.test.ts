import { describe, expect, it } from 'vitest';
import { flagOf, guessCountry } from './browser';

describe('guessCountry', () => {
  it.each([
    ['de-DE', 'DE'],
    ['th', 'TH'],
    ['en-GB', 'GB'],
  ])('reads %s as %s', (language, country) => {
    expect(guessCountry(language)).toBe(country);
  });

  it('gives up quietly on a broken language tag', () => {
    expect(guessCountry('not a tag')).toBeUndefined();
  });
});

describe('flagOf', () => {
  it('turns a country code into its flag', () => {
    expect(flagOf('TH')).toBe('🇹🇭');
  });

  it('renders nothing for a missing or invalid code', () => {
    expect(flagOf(undefined)).toBe('');
    expect(flagOf('th')).toBe('');
  });
});
