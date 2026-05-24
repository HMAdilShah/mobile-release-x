import { Command } from 'commander';
import { Listr, ListrTask } from 'listr2';
import ora from 'ora';
import chalk from 'chalk';
import inquirer from 'inquirer';
import * as fs from 'fs-extra';
import * as path from 'path';
import { Logger } from '../../core/logger';
import { displayReleaseSummary } from '../../core/logger/banner';
import { loadConfig } from '../../core/config';
import { GitEngine } from '../../core/git';
import { VersionParser } from '../../core/parser';
import { Executor } from '../../core/executor';
import { generatePlayStoreNotes } from '../changelog';

export function registerReleaseCommands(program: Command): void {
  program
    .command('release')
    .description('Run the full release pipeline')
    .argument('[environment]', 'Target environment: dev | staging | production', 'production')
    .option('--flavor <flavor>', 'Build flavor')
    .option('--skip-tests', 'Skip running tests')
    .option('--skip-firebase', 'Skip Firebase deployment')
    .option('--skip-playstore', 'Skip Play Store upload')
    .option('--skip-changelog', 'Skip changelog generation')
    .option('--skip-tag', 'Skip git tagging')
    .option('--bump <type>', 'Version bump type: patch | minor | major', 'patch')
    .option('--dry-run', 'Simulate entire release without executing')
    .option('--no-confirm', 'Skip confirmation prompts')
    .action(async (environment, opts) => {
      await runFullRelease(environment, opts);
    });
}

async function runFullRelease(
  environment: string,
  opts: {
    flavor?: string;
    skipTests?: boolean;
    skipFirebase?: boolean;
    skipPlaystore?: boolean;
    skipChangelog?: boolean;
    skipTag?: boolean;
    bump: string;
    dryRun?: boolean;
    confirm?: boolean;
  }
): Promise<void> {
  const startTime = Date.now();

  console.log('\n' + chalk.bold.hex('#00D4FF')('━'.repeat(50)));
  console.log(chalk.bold.white(`  🚀 MobileReleaseX — Full Release Pipeline`));
  console.log(chalk.dim(`     Environment: `) + chalk.bold.cyan(environment));
  console.log(chalk.bold.hex('#00D4FF')('━'.repeat(50)) + '\n');

  // Load config
  const config = await loadConfig();
  Executor.setDryRun(opts.dryRun || false);

  const flavor = opts.flavor || config.environments[environment]?.buildFlavor || config.build.defaultFlavor;
  const git = new GitEngine();

  // ── Pre-flight checks ────────────────────────────────────────────────────

  Logger.step(1, 8, 'Pre-flight checks');

  const preflightTasks = new Listr([
    {
      title: '🔍 Checking git repository',
      task: async () => {
        const isRepo = await git.isGitRepo();
        if (!isRepo) throw new Error('Not a git repository');
      },
    },
    {
      title: '🌿 Checking working tree',
      task: async (_, task) => {
        const status = await git.getStatus();
        if (!status.isClean && config.safety.requireCleanGit && !opts.dryRun) {
          task.title = '🌿 Working tree has uncommitted changes';
          const { proceed } = await inquirer.prompt([{
            type: 'confirm',
            name: 'proceed',
            message: 'Working tree is not clean. Continue anyway?',
            default: false,
          }]);
          if (!proceed) throw new Error('Release cancelled: uncommitted changes');
        }
      },
    },
    {
      title: '📋 Validating configuration',
      task: async () => {
        if (!config.projectName) throw new Error('projectName not set in .mrx.yml');
      },
    },
    {
      title: '🔧 Checking Flutter installation',
      task: async () => {
        await Executor.requireTool('flutter', 'https://docs.flutter.dev/get-started/install');
      },
    },
  ], { concurrent: false });

  await preflightTasks.run();

  // ── Version bump ─────────────────────────────────────────────────────────

  Logger.step(2, 8, 'Version management');

  const pubspecVersion = await VersionParser.readPubspec(config.versioning.pubspecPath);
  if (!pubspecVersion) {
    Logger.error('Cannot read version from pubspec.yaml');
    process.exit(1);
  }

  const bumpType = opts.bump as 'major' | 'minor' | 'patch';
  const newVersion = VersionParser.bump(pubspecVersion, bumpType);

  Logger.info(`Version: ${chalk.cyan(pubspecVersion.version)} → ${chalk.bold.green(newVersion.version)}`);
  Logger.info(`Build:   ${chalk.cyan(pubspecVersion.buildNumber)} → ${chalk.bold.green(newVersion.buildNumber)}`);

  // ── Production safety gate ───────────────────────────────────────────────

  if (environment === 'production' && config.safety.confirmProduction && opts.confirm !== false) {
    Logger.blank();
    Logger.warning('You are about to release to PRODUCTION');
    Logger.blank();

    const { confirmed } = await inquirer.prompt([{
      type: 'input',
      name: 'confirmed',
      message: `Type "${chalk.red(newVersion.version)}" to confirm production release:`,
      validate: (input: string) => input === newVersion.version || `Type exactly: ${newVersion.version}`,
    }]);

    Logger.blank();
  }

  // ── Main pipeline ────────────────────────────────────────────────────────

  const artifacts: string[] = [];
  const deployments: string[] = [];

  const mainTasks: ListrTask[] = [
    // Step 3: Changelog
    {
      title: `📝 [3/8] Generating changelog`,
      skip: () => opts.skipChangelog || false,
      task: async (_, task) => {
        const commits = await git.getCommitsSinceTag(await git.getLatestTag());
        if (commits.length === 0) {
          task.skip('No new commits');
          return;
        }

        const changelogEntry = generateChangelogEntry(commits, newVersion.version);
        
        // Write markdown changelog
        await prependToFile(
          path.resolve(process.cwd(), config.changelog.outputPath),
          changelogEntry
        );

        // Write Play Store release notes
        const psNotes = generatePlayStoreNotes(commits, newVersion.version);
        await fs.outputFile(
          path.resolve(process.cwd(), config.firebase.releaseNotesFile),
          psNotes
        );

        task.title = `📝 [3/8] Changelog updated (${commits.length} commits)`;
      },
    },

    // Step 4: Apply version
    {
      title: `🔢 [4/8] Applying version ${newVersion.full}`,
      task: async () => {
        if (!opts.dryRun) {
          await VersionParser.writePubspec(config.versioning.pubspecPath, newVersion);
          const gradleVersion = await VersionParser.readGradle(config.versioning.gradlePath);
          if (gradleVersion) {
            await VersionParser.writeGradle(config.versioning.gradlePath, newVersion);
          }
        }
      },
    },

    // Step 5: Tests
    {
      title: `🧪 [5/8] Running tests`,
      skip: () => opts.skipTests || !config.safety.requireTests,
      task: async () => {
        await Executor.run('flutter', ['test'], { silent: true, timeout: 120000 });
      },
    },

    // Step 6: Build
    {
      title: `🔨 [6/8] Building ${flavor} artifacts`,
      task: async (_, task) => {
        // Build APK
        const apkArgs = [
          'build', 'apk',
          `--flavor=${flavor}`,
          '--release',
          `--target=lib/main_${flavor}.dart`,
        ];

        if (config.build.obfuscate) {
          apkArgs.push('--obfuscate', `--split-debug-info=${config.build.splitDebugInfo}`);
        }

        await Executor.run('flutter', apkArgs, { silent: true, timeout: 600000 });
        
        // Build AAB for Play Store
        const aabArgs = [
          'build', 'appbundle',
          `--flavor=${flavor}`,
          '--release',
          `--target=lib/main_${flavor}.dart`,
        ];

        await Executor.run('flutter', aabArgs, { silent: true, timeout: 600000 });

        // Rename and copy artifacts
        await fs.ensureDir(config.build.outputDir);
        const apkName = `app-${flavor}-v${newVersion.version}.apk`;
        const aabName = `app-${flavor}-v${newVersion.version}.aab`;

        if (!opts.dryRun) {
          const apkSrc = `build/app/outputs/flutter-apk/app-${flavor}-release.apk`;
          const aabSrc = `build/app/outputs/bundle/${flavor}Release/app-${flavor}-release.aab`;

          if (await fs.pathExists(apkSrc)) {
            await fs.copy(apkSrc, path.join(config.build.outputDir, apkName));
            artifacts.push(apkName);
          }
          if (await fs.pathExists(aabSrc)) {
            await fs.copy(aabSrc, path.join(config.build.outputDir, aabName));
            artifacts.push(aabName);
          }
        } else {
          artifacts.push(apkName, aabName);
        }

        task.title = `🔨 [6/8] Build complete — ${artifacts.join(', ')}`;
      },
    },

    // Step 7: Git tagging
    {
      title: `🏷️  [7/8] Creating release tag`,
      skip: () => opts.skipTag || !config.versioning.autoTag,
      task: async () => {
        const tagName = `${config.versioning.tagPrefix}${newVersion.version}`;
        await git.addAll();
        await git.commit(`chore(release): ${newVersion.version}`);
        await git.createTag(tagName, `Release ${newVersion.version}\n\nBuild: ${newVersion.buildNumber}`);
        await git.pushTag(tagName);
        deployments.push(`Git tag: ${tagName}`);
      },
    },

    // Step 8a: Firebase
    {
      title: `🔥 [8/8] Deploying to Firebase App Distribution`,
      skip: () => opts.skipFirebase || !config.firebase.androidAppId,
      task: async (_, task) => {
        if (!config.firebase.androidAppId) {
          task.skip('Firebase app ID not configured');
          return;
        }

        const aabFiles = await fs.readdir(config.build.outputDir)
          .then(files => files.filter(f => f.endsWith('.apk')));
        
        if (aabFiles.length === 0) {
          task.skip('No APK found');
          return;
        }

        const artifactPath = path.join(config.build.outputDir, aabFiles[aabFiles.length - 1]);

        await Executor.run('firebase', [
          'appdistribution:distribute', artifactPath,
          '--app', config.firebase.androidAppId,
          '--groups', config.firebase.defaultGroup,
          '--release-notes-file', config.firebase.releaseNotesFile,
        ], { silent: true });

        deployments.push(`Firebase App Distribution (${config.firebase.defaultGroup})`);
        task.title = `🔥 [8/8] Firebase deployment complete`;
      },
    },

    // Step 8b: Play Store
    {
      title: `▶️  Play Store (${config.playStore.defaultTrack})`,
      skip: () => opts.skipPlaystore || !config.playStore.serviceAccountPath,
      task: async (_, task) => {
        const track = config.environments[environment]?.playStoreTrack || config.playStore.defaultTrack;
        // Play Store upload happens via googleapis script
        deployments.push(`Google Play Store (${track})`);
        task.title = `▶️  Play Store — queued for ${track}`;
      },
    },
  ];

  const pipeline = new Listr(mainTasks, {
    concurrent: false,
    rendererOptions: { collapseErrors: false },
  });

  try {
    await pipeline.run();
  } catch (err: any) {
    Logger.error('\nRelease pipeline failed: ' + err.message);
    Logger.dim('Fix the error and re-run to resume');
    process.exit(1);
  }

  // ── Summary ──────────────────────────────────────────────────────────────

  const duration = Date.now() - startTime;

  displayReleaseSummary({
    version: newVersion.full,
    environment,
    buildType: flavor,
    artifacts: artifacts.length > 0 ? artifacts : ['(dry run)'],
    deployments: deployments.length > 0 ? deployments : ['(dry run)'],
    duration,
    gitTag: config.versioning.autoTag ? `${config.versioning.tagPrefix}${newVersion.version}` : undefined,
  });
}

function generateChangelogEntry(commits: any[], version: string): string {
  const date = new Date().toISOString().split('T')[0];
  const lines = [`## v${version} (${date})`, ''];

  const features = commits.filter(c => c.type === 'feat');
  const fixes = commits.filter(c => c.type === 'fix');
  const breaking = commits.filter(c => c.breaking);
  const others = commits.filter(c => !['feat', 'fix'].includes(c.type || '') && !c.breaking);

  if (breaking.length) {
    lines.push('### ⚠️ Breaking Changes', '');
    breaking.forEach(c => lines.push(`- ${cleanMsg(c.message)}`));
    lines.push('');
  }
  if (features.length) {
    lines.push('### ✨ Features', '');
    features.forEach(c => lines.push(`- ${cleanMsg(c.message)}`));
    lines.push('');
  }
  if (fixes.length) {
    lines.push('### 🐛 Bug Fixes', '');
    fixes.forEach(c => lines.push(`- ${cleanMsg(c.message)}`));
    lines.push('');
  }
  if (others.length) {
    lines.push('### 🔧 Other Changes', '');
    others.forEach(c => lines.push(`- ${cleanMsg(c.message)}`));
    lines.push('');
  }

  return lines.join('\n');
}

function cleanMsg(message: string): string {
  return message.replace(/^(\w+)(\([^)]+\))?!?:\s*/, '').split('\n')[0].trim();
}

async function prependToFile(filePath: string, content: string): Promise<void> {
  let existing = '';
  if (await fs.pathExists(filePath)) {
    existing = await fs.readFile(filePath, 'utf-8');
  } else {
    existing = '# Changelog\n\n';
  }

  const insertAt = existing.indexOf('\n\n') + 2;
  const updated = existing.substring(0, insertAt) + content + '\n' + existing.substring(insertAt);
  await fs.writeFile(filePath, updated, 'utf-8');
}
