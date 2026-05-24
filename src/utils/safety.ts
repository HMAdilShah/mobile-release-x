import * as fs from 'fs-extra';
import * as path from 'path';
import chalk from 'chalk';
import { GitEngine } from '../core/git';
import { VersionParser } from '../core/parser';
import { MrxConfig } from '../core/config';
import { Logger } from '../core/logger';
import { Executor } from '../core/executor';

export interface ValidationResult {
  passed: boolean;
  warnings: string[];
  errors: string[];
  checks: { name: string; status: 'pass' | 'warn' | 'fail'; message: string }[];
}

export class SafetyValidator {

  static async validate(
    config: MrxConfig,
    environment: string,
    opts: { skipTests?: boolean; dryRun?: boolean } = {}
  ): Promise<ValidationResult> {
    const result: ValidationResult = {
      passed: true,
      warnings: [],
      errors: [],
      checks: [],
    };

    const git = new GitEngine();

    // ── Check 1: Git repository ────────────────────────────────────────────
    await this.check(result, 'Git repository', async () => {
      const isRepo = await git.isGitRepo();
      if (!isRepo) throw new Error('Not a git repository');
    });

    // ── Check 2: Clean working tree ────────────────────────────────────────
    await this.check(result, 'Working tree', async () => {
      if (!config.safety.requireCleanGit) return 'skipped (requireCleanGit: false)';
      const status = await git.getStatus();
      if (!status.isClean) {
        const count = status.modified.length + status.staged.length + status.untracked.length;
        result.warnings.push(`${count} uncommitted file(s)`);
        return `warn: ${count} uncommitted changes`;
      }
    }, 'warn');

    // ── Check 3: Flutter installation ──────────────────────────────────────
    await this.check(result, 'Flutter SDK', async () => {
      const found = await Executor.which('flutter');
      if (!found) throw new Error('flutter not found — install from https://flutter.dev');
      const ver = await Executor.run('flutter', ['--version', '--machine'], { silent: true });
      const data = JSON.parse(ver.stdout);
      return data.frameworkVersion || 'found';
    });

    // ── Check 4: pubspec.yaml ─────────────────────────────────────────────
    await this.check(result, 'pubspec.yaml version', async () => {
      const ver = await VersionParser.readPubspec(config.versioning.pubspecPath);
      if (!ver) throw new Error(`Not found at: ${config.versioning.pubspecPath}`);
      return ver.full;
    });

    // ── Check 5: build.gradle ─────────────────────────────────────────────
    await this.check(result, 'build.gradle version', async () => {
      const ver = await VersionParser.readGradle(config.versioning.gradlePath);
      if (!ver) return 'not found (OK if iOS-only)';
      return ver.full;
    }, 'warn');

    // ── Check 6: Version sync ─────────────────────────────────────────────
    await this.check(result, 'Version sync', async () => {
      const pub = await VersionParser.readPubspec(config.versioning.pubspecPath);
      const gradle = await VersionParser.readGradle(config.versioning.gradlePath);
      if (pub && gradle && pub.version !== gradle.version) {
        throw new Error(`Mismatch: pubspec=${pub.version}, gradle=${gradle.version}`);
      }
      return 'in sync';
    });

    // ── Check 7: Output directory ─────────────────────────────────────────
    await this.check(result, 'Output directory', async () => {
      await fs.ensureDir(config.build.outputDir);
      return config.build.outputDir;
    });

    // ── Check 8: Firebase config (if needed) ──────────────────────────────
    if (environment !== 'dev') {
      await this.check(result, 'Firebase config', async () => {
        if (!config.firebase.androidAppId) {
          result.warnings.push('Firebase androidAppId not configured — deploy firebase will be skipped');
          return 'not configured (deploy will be skipped)';
        }
        const firebaseFound = await Executor.which('firebase');
        if (!firebaseFound) {
          result.warnings.push('firebase CLI not installed — run: npm install -g firebase-tools');
          return 'firebase CLI not installed';
        }
        return 'ok';
      }, 'warn');
    }

    // ── Check 9: Play Store config (production only) ──────────────────────
    if (environment === 'production') {
      await this.check(result, 'Play Store config', async () => {
        if (!config.playStore.packageName) {
          result.warnings.push('playStore.packageName not configured');
          return 'not configured';
        }
        if (!config.playStore.serviceAccountPath) {
          result.warnings.push('playStore.serviceAccountPath not configured');
          return 'service account not configured';
        }
        const exists = await fs.pathExists(
          path.resolve(process.cwd(), config.playStore.serviceAccountPath)
        );
        if (!exists) {
          result.warnings.push(`Service account not found: ${config.playStore.serviceAccountPath}`);
          return 'service account file missing';
        }
        return 'ok';
      }, 'warn');
    }

    // ── Check 10: Tests (if required) ─────────────────────────────────────
    if (config.safety.requireTests && !opts.skipTests) {
      await this.check(result, 'Test suite', async () => {
        const { passed, output } = await runTests();
        if (!passed) throw new Error('Tests failed:\n' + output.substring(0, 300));
        const match = output.match(/(\d+) tests? passed/);
        return match ? `${match[1]} tests passed` : 'passed';
      });
    }

    // Final verdict
    result.passed = result.errors.length === 0;
    return result;
  }

  private static async check(
    result: ValidationResult,
    name: string,
    fn: () => Promise<string | void | undefined>,
    failMode: 'error' | 'warn' = 'error'
  ): Promise<void> {
    try {
      const msg = await fn();
      result.checks.push({
        name,
        status: 'pass',
        message: String(msg || 'ok'),
      });
    } catch (err: any) {
      const message = err.message || 'Unknown error';
      if (failMode === 'warn') {
        result.warnings.push(`${name}: ${message}`);
        result.checks.push({ name, status: 'warn', message });
      } else {
        result.errors.push(`${name}: ${message}`);
        result.checks.push({ name, status: 'fail', message });
        result.passed = false;
      }
    }
  }

  static printResults(result: ValidationResult): void {
    Logger.blank();
    Logger.table(
      result.checks.map(c => ({
        label: c.name,
        value: c.message,
        status: c.status === 'pass' ? 'ok' :
                c.status === 'warn' ? 'warn' : 'error',
      }))
    );
    Logger.blank();

    if (result.warnings.length > 0) {
      result.warnings.forEach(w => Logger.warning(w));
      Logger.blank();
    }

    if (result.errors.length > 0) {
      result.errors.forEach(e => Logger.error(e));
    }
  }
}

async function runTests(): Promise<{ passed: boolean; output: string }> {
  try {
    const result = await Executor.run('flutter', ['test', '--reporter', 'compact'], {
      silent: true,
      timeout: 300_000,
    });
    return { passed: true, output: result.stdout };
  } catch (err: any) {
    return { passed: false, output: err.message };
  }
}
