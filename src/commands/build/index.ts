import { Command } from 'commander';
import { Listr } from 'listr2';
import chalk from 'chalk';
import * as fs from 'fs-extra';
import * as path from 'path';
import * as glob from 'glob';
import { Logger } from '../../core/logger';
import { loadConfig } from '../../core/config';
import { Executor } from '../../core/executor';
import { VersionParser } from '../../core/parser';

export function registerBuildCommands(program: Command): void {
  const build = program
    .command('build')
    .description('Build mobile app artifacts');

  build
    .command('apk')
    .description('Build Android APK')
    .option('--flavor <flavor>', 'Build flavor', 'production')
    .option('--release', 'Build in release mode', true)
    .option('--debug', 'Build in debug mode')
    .option('--obfuscate', 'Enable code obfuscation')
    .option('--no-rename', 'Skip artifact renaming')
    .option('--dry-run', 'Simulate build without executing')
    .action(async (opts) => {
      await buildApk(opts);
    });

  build
    .command('aab')
    .description('Build Android App Bundle (for Play Store)')
    .option('--flavor <flavor>', 'Build flavor', 'production')
    .option('--release', 'Build in release mode', true)
    .option('--obfuscate', 'Enable code obfuscation')
    .option('--no-rename', 'Skip artifact renaming')
    .option('--dry-run', 'Simulate build without executing')
    .action(async (opts) => {
      await buildAab(opts);
    });

  build
    .command('ios')
    .description('Build iOS IPA (requires macOS + Xcode)')
    .option('--release', 'Build in release mode', true)
    .option('--export-method <method>', 'Export method (app-store|ad-hoc|development)', 'app-store')
    .option('--dry-run', 'Simulate build without executing')
    .action(async (opts) => {
      await buildIos(opts);
    });

  // Rename artifacts separately
  program
    .command('rename')
    .description('Rename build artifacts with version + flavor')
    .argument('<type>', 'Artifact type: apk | aab | ipa')
    .option('--flavor <flavor>', 'Flavor name', 'production')
    .option('--env <env>', 'Environment name')
    .action(async (type, opts) => {
      await renameArtifact(type, opts);
    });
}

async function buildApk(opts: {
  flavor: string;
  release?: boolean;
  debug?: boolean;
  obfuscate?: boolean;
  rename?: boolean;
  dryRun?: boolean;
}): Promise<void> {
  const config = await loadConfig();
  Executor.setDryRun(opts.dryRun || false);

  const flavor = opts.flavor;
  const mode = opts.debug ? 'debug' : 'release';

  Logger.section(`Building APK — ${chalk.cyan(flavor)} [${mode}]`);

  const flutterArgs = [
    'build', 'apk',
    `--flavor=${flavor}`,
    `--${mode}`,
    `--target=lib/main_${flavor}.dart`,
  ];

  if (opts.obfuscate || config.build.obfuscate) {
    flutterArgs.push('--obfuscate', `--split-debug-info=${config.build.splitDebugInfo}`);
  }

  const tasks = new Listr([
    {
      title: '📋 Checking Flutter installation',
      task: async () => {
        await Executor.requireTool('flutter', 'https://docs.flutter.dev/get-started/install');
      },
    },
    {
      title: '🧹 Cleaning previous build',
      task: async () => {
        await Executor.run('flutter', ['clean'], { silent: true });
      },
    },
    {
      title: '📦 Fetching dependencies',
      task: async () => {
        await Executor.run('flutter', ['pub', 'get'], { silent: true });
      },
    },
    {
      title: `🔨 Building APK (${flavor} / ${mode})`,
      task: async () => {
        await Executor.run('flutter', flutterArgs, { silent: true });
      },
    },
    {
      title: '📁 Organizing artifacts',
      task: async (_, task) => {
        if (opts.rename !== false) {
          const result = await renameArtifactInternal('apk', flavor, config.build.outputDir);
          task.title = `📁 Artifact saved: ${chalk.green(result)}`;
        }
      },
    },
  ], { concurrent: false, rendererOptions: { collapseErrors: false } });

  try {
    await tasks.run();
    Logger.blank();
    Logger.success('APK build complete!');
    await showArtifactInfo(config.build.outputDir, 'apk');
  } catch (err: any) {
    Logger.error('Build failed: ' + err.message);
    process.exit(1);
  }
}

async function buildAab(opts: {
  flavor: string;
  release?: boolean;
  obfuscate?: boolean;
  rename?: boolean;
  dryRun?: boolean;
}): Promise<void> {
  const config = await loadConfig();
  Executor.setDryRun(opts.dryRun || false);

  const flavor = opts.flavor;

  Logger.section(`Building AAB — ${chalk.cyan(flavor)} [release]`);

  const flutterArgs = [
    'build', 'appbundle',
    `--flavor=${flavor}`,
    '--release',
    `--target=lib/main_${flavor}.dart`,
  ];

  if (opts.obfuscate || config.build.obfuscate) {
    flutterArgs.push('--obfuscate', `--split-debug-info=${config.build.splitDebugInfo}`);
  }

  const tasks = new Listr([
    {
      title: '📋 Checking Flutter installation',
      task: async () => {
        await Executor.requireTool('flutter');
      },
    },
    {
      title: '📦 Fetching dependencies',
      task: async () => {
        await Executor.run('flutter', ['pub', 'get'], { silent: true });
      },
    },
    {
      title: `🔨 Building App Bundle (${flavor})`,
      task: async () => {
        await Executor.run('flutter', flutterArgs, { silent: true });
      },
    },
    {
      title: '📁 Organizing artifacts',
      task: async (_, task) => {
        if (opts.rename !== false) {
          const result = await renameArtifactInternal('aab', flavor, config.build.outputDir);
          task.title = `📁 Artifact saved: ${chalk.green(result)}`;
        }
      },
    },
  ], { concurrent: false });

  try {
    await tasks.run();
    Logger.blank();
    Logger.success('AAB build complete! Ready for Play Store upload.');
  } catch (err: any) {
    Logger.error('Build failed: ' + err.message);
    process.exit(1);
  }
}

async function buildIos(opts: {
  release?: boolean;
  exportMethod?: string;
  dryRun?: boolean;
}): Promise<void> {
  const config = await loadConfig();
  Executor.setDryRun(opts.dryRun || false);

  if (process.platform !== 'darwin') {
    Logger.error('iOS builds require macOS');
    process.exit(1);
  }

  Logger.section('Building iOS IPA');

  const tasks = new Listr([
    {
      title: '📋 Checking Xcode installation',
      task: async () => {
        await Executor.requireTool('xcodebuild', 'Install Xcode from the App Store');
      },
    },
    {
      title: '📦 Fetching dependencies',
      task: async () => {
        await Executor.run('flutter', ['pub', 'get'], { silent: true });
      },
    },
    {
      title: '🍎 Building IPA',
      task: async () => {
        await Executor.run('flutter', ['build', 'ipa', '--release'], { silent: true });
      },
    },
  ], { concurrent: false });

  try {
    await tasks.run();
    Logger.blank();
    Logger.success('iOS IPA build complete!');
  } catch (err: any) {
    Logger.error('iOS build failed: ' + err.message);
    process.exit(1);
  }
}

async function renameArtifactInternal(
  type: 'apk' | 'aab' | 'ipa',
  flavor: string,
  outputDir: string
): Promise<string> {
  const config = await loadConfig();
  const version = await VersionParser.readPubspec(config.versioning.pubspecPath);
  const versionStr = version?.version || '0.0.0';

  const sourcePatterns: Record<string, string> = {
    apk: `build/app/outputs/flutter-apk/app-${flavor}-release.apk`,
    aab: `build/app/outputs/bundle/${flavor}Release/app-${flavor}-release.aab`,
    ipa: `build/ios/ipa/*.ipa`,
  };

  const targetName = `app-${flavor}-v${versionStr}.${type}`;
  const targetPath = path.join(outputDir, targetName);

  await fs.ensureDir(outputDir);

  if (!Executor.dryRun) {
    const sourcePath = sourcePatterns[type];
    const files = glob.sync(sourcePath);
    if (files.length > 0) {
      await fs.copy(files[0], targetPath);
    }
  }

  return targetName;
}

async function renameArtifact(type: string, opts: { flavor: string; env?: string }): Promise<void> {
  const config = await loadConfig();
  const flavor = opts.flavor;
  Logger.info(`Renaming ${type.toUpperCase()} artifact (flavor: ${flavor})`);

  const result = await renameArtifactInternal(
    type as 'apk' | 'aab' | 'ipa',
    flavor,
    config.build.outputDir
  );
  Logger.success(`Artifact renamed: ${chalk.green(result)}`);
}

async function showArtifactInfo(outputDir: string, type: string): Promise<void> {
  try {
    const files = glob.sync(path.join(outputDir, `*.${type}`));
    if (files.length > 0) {
      const stat = await fs.stat(files[0]);
      const sizeMb = (stat.size / 1024 / 1024).toFixed(1);
      Logger.badge('Artifact', path.basename(files[0]));
      Logger.badge('Size', `${sizeMb} MB`);
      Logger.badge('Location', outputDir);
    }
  } catch {
    // Ignore
  }
}
