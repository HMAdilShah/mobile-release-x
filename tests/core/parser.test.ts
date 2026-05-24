import { VersionParser } from '../../src/core/parser';

describe('VersionParser', () => {
  describe('bump()', () => {
    const base = { version: '1.2.3', buildNumber: 10, full: '1.2.3+10', source: 'pubspec' as const };

    it('bumps patch version', () => {
      const result = VersionParser.bump(base, 'patch');
      expect(result.version).toBe('1.2.4');
      expect(result.buildNumber).toBe(11);
      expect(result.full).toBe('1.2.4+11');
    });

    it('bumps minor version', () => {
      const result = VersionParser.bump(base, 'minor');
      expect(result.version).toBe('1.3.0');
      expect(result.buildNumber).toBe(11);
    });

    it('bumps major version', () => {
      const result = VersionParser.bump(base, 'major');
      expect(result.version).toBe('2.0.0');
      expect(result.buildNumber).toBe(11);
    });

    it('always increments buildNumber by 1', () => {
      const result = VersionParser.bump(base, 'patch');
      expect(result.buildNumber).toBe(base.buildNumber + 1);
    });
  });

  describe('setVersion()', () => {
    const base = { version: '1.0.0', buildNumber: 5, full: '1.0.0+5', source: 'pubspec' as const };

    it('sets exact version', () => {
      const result = VersionParser.setVersion(base, '3.0.0');
      expect(result.version).toBe('3.0.0');
      expect(result.buildNumber).toBe(6);
    });

    it('throws on invalid semver', () => {
      expect(() => VersionParser.setVersion(base, 'not-a-version')).toThrow('Invalid semver version');
    });
  });

  describe('validate()', () => {
    it('validates correct semver', () => {
      expect(VersionParser.validate('1.0.0')).toBe(true);
      expect(VersionParser.validate('2.5.1')).toBe(true);
      expect(VersionParser.validate('1.0.0-beta.1')).toBe(true);
    });

    it('rejects invalid versions', () => {
      expect(VersionParser.validate('1.0')).toBe(false);
      expect(VersionParser.validate('abc')).toBe(false);
      expect(VersionParser.validate('')).toBe(false);
    });
  });
});
