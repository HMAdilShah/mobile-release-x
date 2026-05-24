import { Command } from 'commander';
import chalk from 'chalk';
import Table from 'cli-table3';
import * as path from 'path';
import { Logger } from '../../core/logger';
import { loadConfig } from '../../core/config';
import { BuilderService } from '../../services/builder';

export function registerArtifactCommands(program: Command): void {
  const artifacts = program
    .command('artifacts')
    .description('List and manage build artifacts');

  artifacts
    .command('list')
    .description('List all build artifacts in the output directory')
    .option('--json', 'Output as JSON')
    .action(async (opts) => {
      await listArtifacts(opts);
    });

  artifacts
    .command('clean')
    .description('Remove all artifacts from the output directory')
    .option('--older-than <days>', 'Only remove artifacts older than N days')
    .action(async (opts) => {
      await cleanArtifacts(opts);
    });
}

async function listArtifacts(opts: { json?: boolean }): Promise<void> {
  const config = await loadConfig();
  const items = await BuilderService.listArtifacts(config.build.outputDir);

  if (items.length === 0) {
    Logger.info(`No artifacts found in ${chalk.cyan(config.build.outputDir)}`);
    Logger.dim('Run `mobile-release build apk` to create one');
    return;
  }

  if (opts.json) {
    console.log(JSON.stringify(items, null, 2));
    return;
  }

  const table = new Table({
    head: [
      chalk.bold('Name'),
      chalk.bold('Type'),
      chalk.bold('Size'),
      chalk.bold('Date'),
    ],
    style: { head: [], border: ['dim'] },
    chars: {
      'top': '─', 'top-mid': '┬', 'top-left': '╭', 'top-right': '╮',
      'bottom': '─', 'bottom-mid': '┴', 'bottom-left': '╰', 'bottom-right': '╯',
      'left': '│', 'left-mid': '├', 'mid': '─', 'mid-mid': '┼',
      'right': '│', 'right-mid': '┤', 'middle': '│',
    },
  });

  items.forEach(item => {
    const age = getRelativeTime(item.modified);
    table.push([
      chalk.cyan(item.name),
      chalk.yellow(item.type),
      chalk.white(item.size),
      chalk.dim(age),
    ]);
  });

  Logger.blank();
  Logger.section(`Artifacts — ${chalk.cyan(config.build.outputDir)}`);
  Logger.blank();
  console.log(table.toString());
  Logger.blank();
  Logger.dim(`${items.length} artifact(s) found`);
}

async function cleanArtifacts(opts: { olderThan?: string }): Promise<void> {
  const config = await loadConfig();
  const items = await BuilderService.listArtifacts(config.build.outputDir);

  if (items.length === 0) {
    Logger.info('No artifacts to clean');
    return;
  }

  let toDelete = items;

  if (opts.olderThan) {
    const days = parseInt(opts.olderThan, 10);
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);
    toDelete = items.filter(i => i.modified < cutoff);
    Logger.info(`Removing artifacts older than ${days} days (${toDelete.length} of ${items.length})`);
  }

  const { default: inquirer } = await import('inquirer');
  const { confirm } = await inquirer.prompt([{
    type: 'confirm',
    name: 'confirm',
    message: `Delete ${toDelete.length} artifact(s)?`,
    default: false,
  }]);

  if (!confirm) {
    Logger.info('Clean cancelled');
    return;
  }

  const { default: fs } = await import('fs-extra');
  for (const item of toDelete) {
    await fs.remove(item.path);
    Logger.dim(`Removed: ${item.name}`);
  }

  Logger.success(`Removed ${toDelete.length} artifact(s)`);
}

function getRelativeTime(date: Date): string {
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMins / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}
