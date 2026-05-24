import { BuilderService } from '../../src/services/builder';

describe('BuilderService.buildFlutterArgs()', () => {
  const base = {
    type: 'apk' as const,
    mode: 'release' as const,
    flavor: 'production',
    outputDir: 'build/releases',
  };

  it('builds basic apk args', () => {
    const args = BuilderService.buildFlutterArgs(base);
    expect(args).toContain('build');
    expect(args).toContain('apk');
    expect(args).toContain('--release');
    expect(args).toContain('--flavor');
    expect(args).toContain('production');
  });

  it('adds default target for flavor', () => {
    const args = BuilderService.buildFlutterArgs(base);
    expect(args).toContain('--target');
    expect(args).toContain('lib/main_production.dart');
  });

  it('overrides target when specified', () => {
    const args = BuilderService.buildFlutterArgs({ ...base, target: 'lib/custom.dart' });
    expect(args).toContain('lib/custom.dart');
    expect(args).not.toContain('lib/main_production.dart');
  });

  it('adds obfuscation flags when enabled', () => {
    const args = BuilderService.buildFlutterArgs({ ...base, obfuscate: true, splitDebugInfo: 'build/sym' });
    expect(args).toContain('--obfuscate');
    expect(args).toContain('--split-debug-info=build/sym');
  });

  it('adds dart-define flags', () => {
    const args = BuilderService.buildFlutterArgs({
      ...base,
      dartDefines: { API_URL: 'https://api.example.com', FLAVOR: 'prod' },
    });
    expect(args).toContain('--dart-define=API_URL=https://api.example.com');
    expect(args).toContain('--dart-define=FLAVOR=prod');
  });

  it('builds aab args correctly', () => {
    const args = BuilderService.buildFlutterArgs({ ...base, type: 'aab' });
    expect(args).toContain('appbundle');
    expect(args).not.toContain('apk');
  });
});

describe('BuilderService.formatSize()', () => {
  it('formats bytes', () => {
    expect(BuilderService.formatSize(512)).toBe('512 B');
  });

  it('formats kilobytes', () => {
    expect(BuilderService.formatSize(2048)).toBe('2.0 KB');
  });

  it('formats megabytes', () => {
    expect(BuilderService.formatSize(15 * 1024 * 1024)).toBe('15.0 MB');
  });
});
