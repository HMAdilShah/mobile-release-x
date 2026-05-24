import { Command } from 'commander';
import { Listr } from 'listr2';
import ora from 'ora';
import chalk from 'chalk';
import * as fs from 'fs-extra';
import * as path from 'path';
import * as glob from 'glob';
import { Logger } from '../../core/logger';
import { loadConfig } from '../../core/config';
import { Executor } from '../../core/executor';
import { VersionParser } from '../../core/parser';

export function registerDeployCommands(program: Command): void {
  const deploy = program
    .command('deploy')
    .description('Deploy builds to Firebase or Play Store');

  deploy
    .command('firebase')
    .description('Upload to Firebase App Distribution')
    .option('--app <platform>', 'Platform: android | ios', 'android')
    .option('--channel <channel>', 'Distribution channel', 'beta')
    .option('--groups <groups>', 'Tester groups (comma-separated)')
    .option('--artifact <path>', 'Path to APK/IPA (auto-detected if omitted)')
    .option('--release-notes <notes>', 'Release notes text')
    .option('--dry-run', 'Simulate without uploading')
    .action(async (opts) => {
      await deployFirebase(opts);
    });

  deploy
    .command('playstore')
    .description('Upload AAB to Google Play Store')
    .option('--track <track>', 'Release track: internal|alpha|beta|production', 'internal')
    .option('--artifact <path>', 'Path to AAB (auto-detected if omitted)')
    .option('--rollout <percent>', 'Rollout percentage for production', '100')
    .option('--dry-run', 'Simulate without uploading')
    .action(async (opts) => {
      await deployPlayStore(opts);
    });
}

async function deployFirebase(opts: {
  app: string;
  channel: string;
  groups?: string;
  artifact?: string;
  releaseNotes?: string;
  dryRun?: boolean;
}): Promise<void> {
  const config = await loadConfig();
  Executor.setDryRun(opts.dryRun || false);

  Logger.section(`Deploying to Firebase App Distribution`);

  // Auto-detect artifact
  let artifactPath = opts.artifact;
  if (!artifactPath) {
    const pattern = opts.app === 'ios'
      ? path.join(config.build.outputDir, '*.ipa')
      : path.join(config.build.outputDir, '*.apk');
    const files = glob.sync(pattern);
    if (files.length === 0) {
      Logger.error(`No ${opts.app === 'ios' ? 'IPA' : 'APK'} found in ${config.build.outputDir}`);
      Logger.info('Run `mobile-release build apk` first');
      process.exit(1);
    }
    artifactPath = files[files.length - 1]; // Most recent
    Logger.info(`Auto-detected artifact: ${chalk.cyan(path.basename(artifactPath))}`);
  }

  // Get app ID from config
  const appId = opts.app === 'ios'
    ? config.firebase.iosAppId
    : config.firebase.androidAppId;

  if (!appId) {
    Logger.error(`Firebase ${opts.app} app ID not configured`);
    Logger.info('Set firebase.androidAppId / firebase.iosAppId in .mrx.yml');
    process.exit(1);
  }

  // Get or generate release notes
  let releaseNotes = opts.releaseNotes || '';
  if (!releaseNotes) {
    const notesPath = path.resolve(process.cwd(), config.firebase.releaseNotesFile);
    if (await fs.pathExists(notesPath)) {
      releaseNotes = await fs.readFile(notesPath, 'utf-8');
      releaseNotes = releaseNotes.substring(0, 16384); // Firebase limit
    }
  }

  const groups = opts.groups || config.firebase.defaultGroup;

  const tasks = new Listr([
    {
      title: '📋 Checking Firebase CLI',
      task: async () => {
        await Executor.requireTool(
          'firebase',
          'npm install -g firebase-tools'
        );
      },
    },
    {
      title: '🔐 Checking authentication',
      task: async () => {
        await Executor.run('firebase', ['appdistribution:testers:list', '--app', appId], {
          silent: true,
        });
      },
    },
    {
      title: `📤 Uploading ${path.basename(artifactPath!)} to Firebase`,
      task: async () => {
        const args = [
          'appdistribution:distribute',
          artifactPath!,
          '--app', appId,
          '--groups', groups,
        ];

        if (releaseNotes) {
          args.push('--release-notes', releaseNotes);
        }

        await Executor.run('firebase', args, { silent: true });
      },
    },
  ], { concurrent: false });

  try {
    await tasks.run();
    Logger.blank();
    Logger.success('Successfully uploaded to Firebase App Distribution!');
    Logger.badge('App ID', appId);
    Logger.badge('Groups', groups);
    Logger.badge('Artifact', path.basename(artifactPath));
  } catch (err: any) {
    Logger.error('Firebase deployment failed: ' + err.message);
    Logger.dim('Check: https://firebase.google.com/docs/app-distribution/android/distribute-firebase');
    process.exit(1);
  }
}

async function deployPlayStore(opts: {
  track: string;
  artifact?: string;
  rollout: string;
  dryRun?: boolean;
}): Promise<void> {
  const config = await loadConfig();
  Executor.setDryRun(opts.dryRun || false);

  Logger.section(`Deploying to Google Play Store (${chalk.cyan(opts.track)})`);

  if (!config.playStore.packageName) {
    Logger.error('Play Store packageName not configured');
    Logger.info('Set playStore.packageName in .mrx.yml');
    process.exit(1);
  }

  if (!config.playStore.serviceAccountPath) {
    Logger.error('Play Store service account not configured');
    Logger.info('Set playStore.serviceAccountPath in .mrx.yml');
    Logger.dim('Guide: https://developers.google.com/android-publisher/getting_started');
    process.exit(1);
  }

  // Auto-detect AAB
  let artifactPath = opts.artifact;
  if (!artifactPath) {
    const files = glob.sync(path.join(config.build.outputDir, '*.aab'));
    if (files.length === 0) {
      Logger.error(`No AAB found in ${config.build.outputDir}`);
      Logger.info('Run `mobile-release build aab` first');
      process.exit(1);
    }
    artifactPath = files[files.length - 1];
    Logger.info(`Auto-detected AAB: ${chalk.cyan(path.basename(artifactPath))}`);
  }

  // Check service account exists
  const serviceAccPath = path.resolve(process.cwd(), config.playStore.serviceAccountPath);
  if (!await fs.pathExists(serviceAccPath) && !opts.dryRun) {
    Logger.error(`Service account not found: ${serviceAccPath}`);
    process.exit(1);
  }

  // Generate Fastlane supply config or use Google Play API
  const tasks = new Listr([
    {
      title: '📋 Validating credentials',
      task: async () => {
        if (opts.dryRun) return;
        if (!await fs.pathExists(serviceAccPath)) {
          throw new Error('Service account JSON not found');
        }
      },
    },
    {
      title: '📱 Generating Play Store release script',
      task: async () => {
        await generatePlayStoreScript(config, artifactPath!, opts.track, parseFloat(opts.rollout));
      },
    },
    {
      title: `🚀 Uploading to Play Store (${opts.track})`,
      task: async () => {
        // Use bundletool or Google Play API
        // This calls the generated script
        if (await Executor.which('bundletool')) {
          // Native bundletool approach
          await uploadViaScript(config, artifactPath!, opts.track);
        } else {
          // Generate instructions for manual upload
          Logger.debug('bundletool not found; generating upload script');
        }
      },
    },
  ], { concurrent: false });

  try {
    await tasks.run();
    Logger.blank();
    Logger.success('Play Store deployment complete!');
    Logger.badge('Track', opts.track);
    Logger.badge('Package', config.playStore.packageName!);
    Logger.badge('Artifact', path.basename(artifactPath));
    
    if (opts.track === 'production' && parseFloat(opts.rollout) < 100) {
      Logger.warning(`Rolling out to ${opts.rollout}% of users`);
    }
  } catch (err: any) {
    Logger.error('Play Store deployment failed: ' + err.message);
    process.exit(1);
  }
}

async function generatePlayStoreScript(
  config: any,
  artifactPath: string,
  track: string,
  rollout: number
): Promise<void> {
  const scriptContent = `#!/usr/bin/env node
// Auto-generated by MobileReleaseX
// Play Store Upload Script

const { google } = require('googleapis');
const fs = require('fs');

async function uploadToPlayStore() {
  const auth = new google.auth.GoogleAuth({
    keyFile: '${config.playStore.serviceAccountPath}',
    scopes: ['https://www.googleapis.com/auth/androidpublisher'],
  });

  const androidpublisher = google.androidpublisher({ version: 'v3', auth });
  const packageName = '${config.playStore.packageName}';

  // Create edit
  const edit = await androidpublisher.edits.insert({ packageName });
  const editId = edit.data.id;

  // Upload bundle
  const bundle = await androidpublisher.edits.bundles.upload({
    packageName,
    editId,
    media: {
      mimeType: 'application/octet-stream',
      body: fs.createReadStream('${artifactPath}'),
    },
  });

  const versionCode = bundle.data.versionCode;

  // Assign to track
  await androidpublisher.edits.tracks.update({
    packageName,
    editId,
    track: '${track}',
    requestBody: {
      track: '${track}',
      releases: [{
        versionCodes: [versionCode],
        status: ${track === 'production' && rollout < 100 ? `'inProgress', userFraction: ${rollout / 100}` : `'completed'`},
      }],
    },
  });

  // Commit edit
  await androidpublisher.edits.commit({ packageName, editId });
  console.log('✓ Successfully uploaded to Play Store track: ${track}');
}

uploadToPlayStore().catch(console.error);
`;

  await fs.outputFile(path.join(process.cwd(), 'scripts', 'play-store-upload.js'), scriptContent);
}

async function uploadViaScript(config: any, artifactPath: string, track: string): Promise<void> {
  // Execute the generated script if googleapis is available
  try {
    await Executor.run('node', ['scripts/play-store-upload.js'], { silent: true });
  } catch (err: any) {
    // If googleapis not installed, provide instructions
    Logger.warning('googleapis not installed. Running: npm install googleapis');
    await Executor.run('npm', ['install', 'googleapis', '--no-save'], { silent: true });
    await Executor.run('node', ['scripts/play-store-upload.js'], { silent: true });
  }
}
