import { Command } from 'commander';
import chalk from 'chalk';
import boxen from 'boxen';
import { Logger } from '../../core/logger';
import { loadConfig } from '../../core/config';
import { GitEngine } from '../../core/git';
import { VersionParser } from '../../core/parser';
import { BuilderService } from '../../services/builder';
import { Executor } from '../../core/executor';

export function registerStatusCommand(program: Command): void {
  program
    .command('status')
    .description('Show full project release status dashboard')
    .option('--json', 'Output as JSON')
    .action(async (opts) => {
      await showStatus(opts);
    });
}

async function showStatus(opts: { json?: boolean }): Promise<void> {
  const config = await loadConfig();
  const git = new GitEngine();

  // Gather all data concurrently
  const [
    gitStatus,
    latestTag,
    pubspecVer,
    gradleVer,
    commits,
    artifacts,
    flutterInstalled,
    firebaseInstalled,
  ] = await Promise.all([
    git.getStatus().catch(() => null),
    git.getLatestTag().catch(() => null),
    VersionParser.readPubspec(config.versioning.pubspecPath).catch(() => null),
    VersionParser.readGradle(config.versioning.gradlePath).catch(() => null),
    git.getCommitsSinceTag(await git.getLatestTag().catch(() => null)).catch(() => []),
    BuilderService.listArtifacts(config.build.outputDir).catch(() => []),
    Executor.which('flutter').catch(() => false),
    Executor.which('firebase').catch(() => false),
  ]);

  const data = {
    project: {
      name: config.projectName,
      type: config.projectType,
    },
    version: {
      pubspec: pubspecVer?.full || null,
      gradle: gradleVer?.full || null,
      latestTag,
      inSync: pubspecVer && gradleVer ? pubspecVer.version === gradleVer.version : null,
      commitsSinceTag: commits.length,
    },
    git: {
      branch: gitStatus?.branch || 'unknown',
      isClean: gitStatus?.isClean ?? null,
      modified: gitStatus?.modified.length || 0,
    },
    tools: {
      flutter: flutterInstalled,
      firebase: firebaseInstalled,
    },
    artifacts: {
      count: artifacts.length,
      latest: artifacts[0]?.name || null,
      latestSize: artifacts[0]?.size || null,
    },
    config: {
      outputDir: config.build.outputDir,
      defaultFlavor: config.build.defaultFlavor,
      firebaseConfigured: !!config.firebase.androidAppId,
      playStoreConfigured: !!config.playStore.serviceAccountPath,
    },
  };

  if (opts.json) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }

  // ── Render dashboard ─────────────────────────────────────────────────────

  const v = (val: boolean | null, yes = '✓', no = '✗') =>
    val === null ? chalk.dim('—') :
    val ? chalk.green(yes) : chalk.red(no);

  const lines = [
    chalk.bold(`${config.projectName}`) + chalk.dim(` — ${config.projectType}`),
    '',
    chalk.dim('Version'),
    `  pubspec.yaml     ${data.version.pubspec ? chalk.cyan(data.version.pubspec) : chalk.dim('not found')}`,
    `  build.gradle     ${data.version.gradle ? chalk.cyan(data.version.gradle) : chalk.dim('not found')}`,
    `  Latest tag       ${data.version.latestTag ? chalk.yellow(data.version.latestTag) : chalk.dim('none')}`,
    `  Version sync     ${v(data.version.inSync)}`,
    `  Unreleased commits  ${chalk.white(String(data.version.commitsSinceTag))}`,
    '',
    chalk.dim('Git'),
    `  Branch           ${chalk.white(data.git.branch)}`,
    `  Working tree     ${data.git.isClean ? chalk.green('clean') : chalk.yellow(`${data.git.modified} modified`)}`,
    '',
    chalk.dim('Tools'),
    `  Flutter          ${v(data.tools.flutter, 'installed', 'not found')}`,
    `  Firebase CLI     ${v(data.tools.firebase, 'installed', 'not installed')}`,
    '',
    chalk.dim('Artifacts'),
    `  Output dir       ${chalk.dim(config.build.outputDir)}`,
    `  Artifacts        ${chalk.white(String(data.artifacts.count))}`,
    data.artifacts.latest
      ? `  Latest           ${chalk.cyan(data.artifacts.latest)} ${chalk.dim(data.artifacts.latestSize || '')}`
      : `  Latest           ${chalk.dim('none')}`,
    '',
    chalk.dim('Integrations'),
    `  Firebase         ${v(data.config.firebaseConfigured, 'configured', 'not configured')}`,
    `  Play Store       ${v(data.config.playStoreConfigured, 'configured', 'not configured')}`,
  ];

  console.log(
    boxen(lines.join('\n'), {
      padding: { top: 1, bottom: 1, left: 2, right: 4 },
      margin: { top: 1, bottom: 1 },
      borderStyle: 'round',
      borderColor: 'cyan',
      title: ' MobileReleaseX Status ',
      titleAlignment: 'center',
    })
  );

  // Suggestions
  if (data.version.commitsSinceTag > 0) {
    Logger.info(`${data.version.commitsSinceTag} commits since last tag — consider: ${chalk.cyan('mobile-release release staging')}`);
  }

  if (!data.config.firebaseConfigured) {
    Logger.dim('Tip: Add firebase.androidAppId to .mrx.yml to enable Firebase deployment');
  }
}
