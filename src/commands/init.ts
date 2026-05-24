import { Command } from 'commander';
import inquirer from 'inquirer';
import ora from 'ora';
import chalk from 'chalk';
import * as fs from 'fs-extra';
import * as path from 'path';
import { Logger } from '../core/logger';
import { generateDefaultConfig } from '../core/config';

export function initCommand(program: Command): void {
  program
    .command('init')
    .description('Initialize MobileReleaseX in your project')
    .option('--yes', 'Use defaults without prompting')
    .action(async (opts) => {
      await runInit(opts);
    });
}

async function runInit(opts: { yes?: boolean }): Promise<void> {
  Logger.blank();
  console.log(chalk.bold('  Welcome to MobileReleaseX!'));
  console.log(chalk.dim('  Let\'s set up your project in seconds.'));
  Logger.blank();

  // Check if already initialized
  if (await fs.pathExists('.mrx.yml')) {
    const { reinit } = await inquirer.prompt([{
      type: 'confirm',
      name: 'reinit',
      message: '.mrx.yml already exists. Overwrite?',
      default: false,
    }]);
    if (!reinit) {
      Logger.info('Init cancelled. Existing config preserved.');
      return;
    }
  }

  let answers: any = {
    projectName: path.basename(process.cwd()),
    projectType: 'flutter',
    packageName: 'com.example.app',
    setupFirebase: false,
    setupPlayStore: false,
  };

  if (!opts.yes) {
    answers = await inquirer.prompt([
      {
        type: 'input',
        name: 'projectName',
        message: 'Project name:',
        default: path.basename(process.cwd()),
      },
      {
        type: 'list',
        name: 'projectType',
        message: 'Project type:',
        choices: [
          { name: '🐦 Flutter (Dart)', value: 'flutter' },
          { name: '🤖 Android (Kotlin/Java)', value: 'android' },
          { name: '📱 React Native', value: 'react-native' },
        ],
        default: 'flutter',
      },
      {
        type: 'input',
        name: 'packageName',
        message: 'Android package name:',
        default: 'com.example.app',
        validate: (v: string) => /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/.test(v) || 'Invalid package name',
      },
      {
        type: 'confirm',
        name: 'setupFirebase',
        message: 'Configure Firebase App Distribution?',
        default: false,
      },
      {
        type: 'input',
        name: 'firebaseAndroidAppId',
        message: 'Firebase Android App ID:',
        when: (a: any) => a.setupFirebase,
        default: '1:000000000000:android:0000000000000000',
      },
      {
        type: 'confirm',
        name: 'setupPlayStore',
        message: 'Configure Google Play Store?',
        default: false,
      },
      {
        type: 'input',
        name: 'serviceAccountPath',
        message: 'Path to Play Store service account JSON:',
        when: (a: any) => a.setupPlayStore,
        default: 'credentials/play-store-service-account.json',
      },
    ]);
  }

  const spinner = ora('Creating configuration...').start();

  try {
    // Generate base config
    let configYaml = generateDefaultConfig(answers.projectName, answers.projectType);
    
    // Apply answers
    if (answers.packageName !== 'com.example.app') {
      configYaml = configYaml.replace('com.example.app', answers.packageName);
    }
    if (answers.firebaseAndroidAppId) {
      configYaml = configYaml.replace('1:000000000000:android:0000000000000000', answers.firebaseAndroidAppId);
    }
    if (answers.serviceAccountPath) {
      configYaml = configYaml.replace(
        'credentials/play-store-service-account.json',
        answers.serviceAccountPath
      );
    }

    // Write config
    await fs.writeFile('.mrx.yml', configYaml, 'utf-8');

    // Create .mrxignore
    await fs.writeFile('.mrxignore', [
      '# MobileReleaseX ignore file',
      'build/',
      'dist/',
      '.dart_tool/',
      'node_modules/',
    ].join('\n'), 'utf-8');

    // Create output dir
    await fs.ensureDir('build/releases');

    // Add to .gitignore if it exists
    const gitignorePath = '.gitignore';
    if (await fs.pathExists(gitignorePath)) {
      const existing = await fs.readFile(gitignorePath, 'utf-8');
      if (!existing.includes('# MobileReleaseX')) {
        await fs.appendFile(gitignorePath, '\n# MobileReleaseX\n.mrxignore\nbuild/releases/\nscripts/play-store-upload.js\n');
      }
    }

    spinner.succeed('Configuration created!');

    Logger.blank();
    Logger.section('Setup complete 🎉');
    Logger.blank();

    console.log([
      `  ${chalk.green('✓')} ${chalk.white('.mrx.yml')} — Main configuration`,
      `  ${chalk.green('✓')} ${chalk.white('.mrxignore')} — Ignore patterns`,
      `  ${chalk.green('✓')} ${chalk.white('build/releases/')} — Artifact output directory`,
    ].join('\n'));

    Logger.blank();
    Logger.section('Quick start');
    Logger.blank();

    console.log([
      `  ${chalk.cyan('mobile-release version:current')}   View current version`,
      `  ${chalk.cyan('mobile-release bump patch')}         Bump version`,
      `  ${chalk.cyan('mobile-release build apk')}          Build APK`,
      `  ${chalk.cyan('mobile-release release production')} Full release pipeline`,
    ].join('\n'));

    Logger.blank();
    Logger.dim('Docs: https://mobile-release-x.dev/docs');

  } catch (err: any) {
    spinner.fail(err.message);
    process.exit(1);
  }
}
