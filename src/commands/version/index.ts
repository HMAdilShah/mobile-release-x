import { Command } from 'commander';
import ora from 'ora';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { Logger } from '../../core/logger';
import { loadConfig } from '../../core/config';
import { VersionParser } from '../../core/parser';
import { GitEngine } from '../../core/git';

export function registerVersionCommands(program: Command): void {
  const version = program
    .command('bump')
    .description('Bump semantic version (patch | minor | major)');

  version
    .command('patch')
    .description('Bump patch version  1.0.0 → 1.0.1')
    .option('--no-commit', 'Skip git commit')
    .option('--no-tag', 'Skip git tag creation')
    .option('--dry-run', 'Preview changes without applying')
    .action(async (opts) => {
      await bumpVersion('patch', opts);
    });

  version
    .command('minor')
    .description('Bump minor version  1.0.0 → 1.1.0')
    .option('--no-commit', 'Skip git commit')
    .option('--no-tag', 'Skip git tag creation')
    .option('--dry-run', 'Preview changes without applying')
    .action(async (opts) => {
      await bumpVersion('minor', opts);
    });

  version
    .command('major')
    .description('Bump major version  1.0.0 → 2.0.0')
    .option('--no-commit', 'Skip git commit')
    .option('--no-tag', 'Skip git tag creation')
    .option('--dry-run', 'Preview changes without applying')
    .action(async (opts) => {
      await bumpVersion('major', opts);
    });

  // Set specific version
  program
    .command('version:set <version>')
    .description('Set an explicit version  e.g. mobile-release version:set 2.0.0')
    .option('--no-commit', 'Skip git commit')
    .option('--dry-run', 'Preview changes without applying')
    .action(async (newVersion, opts) => {
      await setVersion(newVersion, opts);
    });

  // Show current version
  program
    .command('version:current')
    .description('Display current project version')
    .action(async () => {
      await showCurrentVersion();
    });
}

async function bumpVersion(
  type: 'major' | 'minor' | 'patch',
  opts: { commit?: boolean; tag?: boolean; dryRun?: boolean }
): Promise<void> {
  const spinner = ora(`Reading current version...`).start();

  try {
    const config = await loadConfig();
    const git = new GitEngine();

    // Read current version
    const pubspecVersion = await VersionParser.readPubspec(config.versioning.pubspecPath);
    const gradleVersion = await VersionParser.readGradle(config.versioning.gradlePath);
    
    const current = pubspecVersion || gradleVersion;
    if (!current) {
      spinner.fail('Could not detect version from pubspec.yaml or build.gradle');
      return;
    }

    spinner.succeed(`Current version: ${chalk.cyan(current.full)}`);

    // Calculate new version
    const bumped = VersionParser.bump(current, type);
    
    Logger.blank();
    Logger.info(`Version bump: ${chalk.cyan(current.version)} → ${chalk.green(bumped.version)}`);
    Logger.info(`Build number: ${chalk.cyan(current.buildNumber)} → ${chalk.green(bumped.buildNumber)}`);

    if (opts.dryRun) {
      Logger.warning('Dry run — no changes applied');
      return;
    }

    // Confirm
    const { confirm } = await inquirer.prompt([{
      type: 'confirm',
      name: 'confirm',
      message: `Apply version bump to ${chalk.bold(bumped.full)}?`,
      default: true,
    }]);

    if (!confirm) {
      Logger.warning('Version bump cancelled');
      return;
    }

    // Apply version
    const applySpinner = ora('Updating version files...').start();

    if (pubspecVersion) {
      await VersionParser.writePubspec(config.versioning.pubspecPath, bumped);
    }
    if (gradleVersion) {
      await VersionParser.writeGradle(config.versioning.gradlePath, bumped);
    }

    applySpinner.succeed('Version files updated');

    // Git operations
    if (opts.commit !== false) {
      const commitSpinner = ora('Creating git commit...').start();
      await git.addAll();
      await git.commit(`chore(release): bump version to ${bumped.version}`);
      commitSpinner.succeed(`Committed version bump`);
    }

    if (opts.tag !== false && config.versioning.autoTag) {
      const tagSpinner = ora('Creating git tag...').start();
      const tagName = `${config.versioning.tagPrefix}${bumped.version}`;
      await git.createTag(tagName, `Release ${bumped.version}`);
      tagSpinner.succeed(`Created tag: ${chalk.yellow(tagName)}`);
    }

    Logger.blank();
    Logger.success(`Version bumped to ${chalk.bold.green(bumped.full)}`);

  } catch (err: any) {
    spinner.fail(err.message);
    process.exit(1);
  }
}

async function setVersion(newVersion: string, opts: { commit?: boolean; dryRun?: boolean }): Promise<void> {
  if (!VersionParser.validate(newVersion)) {
    Logger.error(`Invalid semantic version: ${newVersion}`);
    Logger.info('Examples: 1.2.3, 2.0.0-beta.1');
    process.exit(1);
  }

  const spinner = ora('Reading current version...').start();

  try {
    const config = await loadConfig();
    const pubspecVersion = await VersionParser.readPubspec(config.versioning.pubspecPath);
    const current = pubspecVersion || { version: '0.0.0', buildNumber: 0, full: '0.0.0+0', source: 'manual' as const };
    
    spinner.succeed(`Current: ${chalk.cyan(current.full)}`);

    const target = VersionParser.setVersion(current, newVersion);
    Logger.info(`Setting version to: ${chalk.green(target.full)}`);

    if (opts.dryRun) {
      Logger.warning('Dry run — no changes applied');
      return;
    }

    if (pubspecVersion) {
      await VersionParser.writePubspec(config.versioning.pubspecPath, target);
    }

    const gradleVersion = await VersionParser.readGradle(config.versioning.gradlePath);
    if (gradleVersion) {
      await VersionParser.writeGradle(config.versioning.gradlePath, target);
    }

    if (opts.commit !== false) {
      const git = new GitEngine();
      await git.addAll();
      await git.commit(`chore(release): set version to ${target.version}`);
    }

    Logger.success(`Version set to ${chalk.bold.green(target.full)}`);

  } catch (err: any) {
    spinner.fail(err.message);
    process.exit(1);
  }
}

async function showCurrentVersion(): Promise<void> {
  try {
    const config = await loadConfig();
    const pubspecVersion = await VersionParser.readPubspec(config.versioning.pubspecPath);
    const gradleVersion = await VersionParser.readGradle(config.versioning.gradlePath);
    const git = new GitEngine();
    const latestTag = await git.getLatestTag();

    Logger.section('Current Version Info');
    Logger.blank();
    Logger.table([
      { label: 'pubspec.yaml', value: pubspecVersion?.full || 'not found', status: pubspecVersion ? 'ok' : 'warn' },
      { label: 'build.gradle', value: gradleVersion?.full || 'not found', status: gradleVersion ? 'ok' : 'warn' },
      { label: 'Latest git tag', value: latestTag || 'none', status: latestTag ? 'ok' : 'warn' },
    ]);
    Logger.blank();

    if (pubspecVersion && gradleVersion) {
      if (pubspecVersion.version !== gradleVersion.version) {
        Logger.warning('Version mismatch between pubspec.yaml and build.gradle!');
        Logger.info('Run `mobile-release bump patch` to sync versions');
      } else {
        Logger.success('Versions are in sync');
      }
    }
  } catch (err: any) {
    Logger.error(err.message);
    process.exit(1);
  }
}
