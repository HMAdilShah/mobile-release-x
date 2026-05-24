import { Command } from 'commander';
import ora from 'ora';
import chalk from 'chalk';
import * as fs from 'fs-extra';
import * as path from 'path';
import { Logger } from '../../core/logger';
import { loadConfig } from '../../core/config';
import { GitEngine, categorizeCommits, CommitInfo } from '../../core/git';
import { VersionParser } from '../../core/parser';

export function registerChangelogCommands(program: Command): void {
  const changelog = program
    .command('changelog')
    .description('Auto-generate changelogs from git history');

  changelog
    .command('generate')
    .description('Generate changelog from commits since last tag')
    .option('--format <format>', 'Output format: markdown|playstore|github', 'markdown')
    .option('--since <tag>', 'Generate from a specific tag')
    .option('--output <path>', 'Output file path')
    .option('--preview', 'Preview output without writing to file')
    .action(async (opts) => {
      await generateChangelog(opts);
    });

  changelog
    .command('preview')
    .description('Preview changelog without writing to file')
    .action(async () => {
      await generateChangelog({ format: 'markdown', preview: true });
    });
}

async function generateChangelog(opts: {
  format?: string;
  since?: string;
  output?: string;
  preview?: boolean;
}): Promise<void> {
  const spinner = ora('Reading git history...').start();

  try {
    const config = await loadConfig();
    const git = new GitEngine();
    const version = await VersionParser.readPubspec(config.versioning.pubspecPath);

    // Get commits since last tag (or specific tag)
    const latestTag = opts.since || await git.getLatestTag();
    const commits = await git.getCommitsSinceTag(latestTag);

    spinner.succeed(`Found ${chalk.cyan(commits.length)} commits since ${chalk.yellow(latestTag || 'beginning')}`);

    if (commits.length === 0) {
      Logger.warning('No commits found. Nothing to generate.');
      return;
    }

    const currentVersion = version?.version || '0.0.0';
    const format = opts.format || 'markdown';

    let output: string;
    switch (format) {
      case 'playstore':
        output = generatePlayStoreNotes(commits, currentVersion);
        break;
      case 'github':
        output = generateGitHubNotes(commits, currentVersion);
        break;
      default:
        output = generateMarkdown(commits, currentVersion, latestTag);
    }

    if (opts.preview) {
      Logger.blank();
      Logger.section('Changelog Preview');
      Logger.blank();
      console.log(output);
      return;
    }

    // Write to file
    const outputPath = opts.output || config.changelog.outputPath;
    await prependChangelog(outputPath, output);

    Logger.blank();
    Logger.success(`Changelog written to ${chalk.cyan(outputPath)}`);
    Logger.dim(`Format: ${format} | Commits: ${commits.length}`);

  } catch (err: any) {
    spinner.fail(err.message);
    process.exit(1);
  }
}

function generateMarkdown(commits: CommitInfo[], version: string, prevTag: string | null): string {
  const date = new Date().toISOString().split('T')[0];
  const categorized = categorizeCommits(commits);
  
  const lines: string[] = [
    `## v${version} (${date})`,
    '',
  ];

  if (prevTag) {
    lines.push(`> Changes since \`${prevTag}\``, '');
  }

  Object.entries(categorized).forEach(([category, categoryCommits]) => {
    lines.push(`### ${category}`, '');
    categoryCommits.forEach(commit => {
      const scope = commit.scope ? `**${commit.scope}:** ` : '';
      const breaking = commit.breaking ? ' ⚠️ **BREAKING**' : '';
      const cleanMsg = cleanCommitMessage(commit.message);
      lines.push(`- ${scope}${cleanMsg}${breaking} ([${commit.shortHash}](../../commit/${commit.hash}))`);
    });
    lines.push('');
  });

  return lines.join('\n');
}

function generatePlayStoreNotes(commits: CommitInfo[], version: string): string {
  const categorized = categorizeCommits(commits);
  const lines: string[] = [`What's new in v${version}:`, ''];
  
  Object.entries(categorized).forEach(([category, categoryCommits]) => {
    if (categoryCommits.length > 0) {
      lines.push(`${category}:`);
      categoryCommits.slice(0, 5).forEach(commit => {
        const msg = cleanCommitMessage(commit.message);
        lines.push(`• ${capitalize(msg)}`);
      });
      lines.push('');
    }
  });

  // Play Store has 500 char limit
  const result = lines.join('\n');
  if (result.length > 500) {
    return result.substring(0, 497) + '...';
  }
  return result;
}

function generateGitHubNotes(commits: CommitInfo[], version: string): string {
  const categorized = categorizeCommits(commits);
  const lines: string[] = [
    `## What's Changed in v${version}`,
    '',
  ];

  Object.entries(categorized).forEach(([category, categoryCommits]) => {
    lines.push(`### ${category}`);
    categoryCommits.forEach(commit => {
      const scope = commit.scope ? `**${commit.scope}:** ` : '';
      const cleanMsg = cleanCommitMessage(commit.message);
      lines.push(`* ${scope}${cleanMsg} by @${commit.author.replace(/\s/g, '')} in \`${commit.shortHash}\``);
    });
    lines.push('');
  });

  lines.push('---');
  lines.push(`**Full Changelog**: ...compare/v${version}`);

  return lines.join('\n');
}

async function prependChangelog(filePath: string, newContent: string): Promise<void> {
  const fullPath = path.resolve(process.cwd(), filePath);
  
  let existing = '';
  if (await fs.pathExists(fullPath)) {
    existing = await fs.readFile(fullPath, 'utf-8');
  } else {
    existing = '# Changelog\n\nAll notable changes to this project will be documented in this file.\n\n';
  }

  // Insert after the header
  const headerEnd = existing.indexOf('\n\n') + 2;
  const updatedContent = existing.substring(0, headerEnd) + newContent + '\n' + existing.substring(headerEnd);
  
  await fs.writeFile(fullPath, updatedContent, 'utf-8');
}

function cleanCommitMessage(message: string): string {
  // Remove conventional commit prefix
  return message
    .replace(/^(\w+)(\([^)]+\))?!?:\s*/, '')
    .replace(/\n[\s\S]*/m, '') // First line only
    .trim();
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

export { generateMarkdown, generatePlayStoreNotes, generateGitHubNotes };
