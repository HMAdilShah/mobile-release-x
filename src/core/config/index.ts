import * as fs from 'fs-extra';
import * as path from 'path';
import * as yaml from 'yaml';
import { z } from 'zod';
import { Logger } from '../logger';

const EnvironmentSchema = z.object({
  apiUrl: z.string().url().optional(),
  firebaseAppId: z.string().optional(),
  firebaseToken: z.string().optional(),
  playStoreTrack: z.enum(['internal', 'alpha', 'beta', 'production']).default('internal'),
  buildFlavor: z.string().optional(),
  bundleId: z.string().optional(),
  appId: z.string().optional(),
});

const MrxConfigSchema = z.object({
  // Project info
  projectName: z.string(),
  projectType: z.enum(['flutter', 'android', 'ios', 'react-native']).default('flutter'),
  
  // Version management
  versioning: z.object({
    strategy: z.enum(['semver', 'date-based']).default('semver'),
    pubspecPath: z.string().default('pubspec.yaml'),
    gradlePath: z.string().default('android/app/build.gradle'),
    autoTag: z.boolean().default(true),
    tagPrefix: z.string().default('v'),
  }).default({}),

  // Build configuration
  build: z.object({
    outputDir: z.string().default('build/releases'),
    flutterPath: z.string().default('flutter'),
    gradlePath: z.string().default('./gradlew'),
    defaultFlavor: z.string().default('production'),
    defaultTarget: z.string().default('lib/main.dart'),
    obfuscate: z.boolean().default(false),
    splitDebugInfo: z.string().default('build/debug-info'),
  }).default({}),

  // Changelog config
  changelog: z.object({
    outputPath: z.string().default('CHANGELOG.md'),
    format: z.enum(['keepachangelog', 'conventional', 'custom']).default('keepachangelog'),
    commitTypes: z.record(z.string()).default({
      feat: 'Features',
      fix: 'Bug Fixes',
      perf: 'Performance',
      refactor: 'Code Refactoring',
      docs: 'Documentation',
      chore: 'Chores',
      ci: 'CI/CD',
    }),
    excludePatterns: z.array(z.string()).default(['chore(release)', 'Merge pull request']),
  }).default({}),

  // Firebase config
  firebase: z.object({
    projectId: z.string().optional(),
    androidAppId: z.string().optional(),
    iosAppId: z.string().optional(),
    defaultGroup: z.string().default('testers'),
    releaseNotesFile: z.string().default('RELEASE_NOTES.md'),
  }).default({}),

  // Play Store config
  playStore: z.object({
    packageName: z.string().optional(),
    serviceAccountPath: z.string().optional(),
    defaultTrack: z.enum(['internal', 'alpha', 'beta', 'production']).default('internal'),
    rolloutPercentage: z.number().min(0).max(100).default(100),
  }).default({}),

  // Environments
  environments: z.record(EnvironmentSchema).default({
    dev: {},
    staging: {},
    production: {},
  }),

  // Plugins
  plugins: z.array(z.string()).default([]),

  // CI/CD
  ci: z.object({
    provider: z.enum(['github-actions', 'bitrise', 'gitlab-ci', 'circleci']).default('github-actions'),
    defaultBranch: z.string().default('main'),
    runTests: z.boolean().default(true),
  }).default({}),

  // Safety
  safety: z.object({
    requireCleanGit: z.boolean().default(true),
    requireTests: z.boolean().default(false),
    confirmProduction: z.boolean().default(true),
    preReleaseChecks: z.array(z.string()).default([]),
  }).default({}),
});

export type MrxConfig = z.infer<typeof MrxConfigSchema>;
export type Environment = z.infer<typeof EnvironmentSchema>;

let _config: MrxConfig | null = null;

export async function loadConfig(configPath: string = '.mrx.yml'): Promise<MrxConfig> {
  if (_config) return _config;

  const fullPath = path.resolve(process.cwd(), configPath);
  
  if (!await fs.pathExists(fullPath)) {
    Logger.debug(`Config not found at ${fullPath}, using defaults`);
    _config = MrxConfigSchema.parse({ projectName: path.basename(process.cwd()) });
    return _config;
  }

  try {
    const raw = await fs.readFile(fullPath, 'utf-8');
    const parsed = yaml.parse(raw);
    _config = MrxConfigSchema.parse(parsed);
    Logger.debug(`Config loaded from ${fullPath}`);
    return _config;
  } catch (err: any) {
    if (err instanceof z.ZodError) {
      Logger.error('Invalid config file:');
      err.errors.forEach(e => Logger.error(`  ${e.path.join('.')}: ${e.message}`));
      throw new Error('Config validation failed');
    }
    throw new Error(`Failed to read config: ${err.message}`);
  }
}

export function getConfig(): MrxConfig {
  if (!_config) throw new Error('Config not loaded. Call loadConfig() first.');
  return _config;
}

export function resetConfig(): void {
  _config = null;
}

export function generateDefaultConfig(projectName: string, projectType: string): string {
  const config = {
    projectName,
    projectType,
    versioning: {
      strategy: 'semver',
      pubspecPath: 'pubspec.yaml',
      gradlePath: 'android/app/build.gradle',
      autoTag: true,
      tagPrefix: 'v',
    },
    build: {
      outputDir: 'build/releases',
      defaultFlavor: 'production',
      obfuscate: false,
    },
    changelog: {
      outputPath: 'CHANGELOG.md',
      format: 'keepachangelog',
    },
    firebase: {
      projectId: 'YOUR_FIREBASE_PROJECT_ID',
      androidAppId: '1:000000000000:android:0000000000000000',
      defaultGroup: 'testers',
    },
    playStore: {
      packageName: 'com.example.app',
      serviceAccountPath: 'credentials/play-store-service-account.json',
      defaultTrack: 'internal',
    },
    environments: {
      dev: {
        apiUrl: 'https://api-dev.example.com',
        buildFlavor: 'dev',
      },
      staging: {
        apiUrl: 'https://api-staging.example.com',
        buildFlavor: 'staging',
      },
      production: {
        apiUrl: 'https://api.example.com',
        buildFlavor: 'production',
        playStoreTrack: 'internal',
      },
    },
    safety: {
      requireCleanGit: true,
      requireTests: false,
      confirmProduction: true,
    },
    ci: {
      provider: 'github-actions',
      defaultBranch: 'main',
      runTests: true,
    },
  };

  return yaml.stringify(config);
}
