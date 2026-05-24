import * as fs from 'fs-extra';
import * as path from 'path';
import { CommitInfo, categorizeCommits } from '../../core/git';

export type ChangelogFormat = 'keepachangelog' | 'conventional' | 'playstore' | 'github' | 'slack';

export interface ChangelogEntry {
  version: string;
  date: string;
  commits: CommitInfo[];
}

export interface ChangelogOptions {
  format: ChangelogFormat;
  entry: ChangelogEntry;
  repoUrl?: string;
  previousTag?: string;
}

export class ChangelogService {

  static generate(opts: ChangelogOptions): string {
    switch (opts.format) {
      case 'keepachangelog': return this.keepAChangelog(opts);
      case 'conventional':   return this.conventional(opts);
      case 'playstore':      return this.playStore(opts);
      case 'github':         return this.github(opts);
      case 'slack':          return this.slack(opts);
      default:               return this.keepAChangelog(opts);
    }
  }

  // ── Keep a Changelog format ─────────────────────────────────────────────

  private static keepAChangelog(opts: ChangelogOptions): string {
    const { version, date, commits } = opts.entry;
    const cats = categorizeCommits(commits);
    const lines: string[] = [];

    const tagUrl = opts.repoUrl
      ? `[${version}](${opts.repoUrl}/compare/${opts.previousTag || 'HEAD'}...v${version})`
      : version;

    lines.push(`## [${tagUrl}] — ${date}`, '');

    const catMap: Record<string, string> = {
      'Breaking Changes': '### ⚠️ Breaking Changes',
      'Features':         '### ✨ Added',
      'Bug Fixes':        '### 🐛 Fixed',
      'Performance':      '### ⚡ Performance',
      'Documentation':    '### 📚 Documentation',
      'Other':            '### 🔧 Changed',
    };

    for (const [cat, commitList] of Object.entries(cats)) {
      if (commitList.length === 0) continue;
      lines.push(catMap[cat] || `### ${cat}`, '');
      for (const c of commitList) {
        const scope = c.scope ? `**${c.scope}:** ` : '';
        const msg = this.cleanMessage(c.message);
        const ref = opts.repoUrl
          ? ` ([${c.shortHash}](${opts.repoUrl}/commit/${c.hash}))`
          : ` (${c.shortHash})`;
        lines.push(`- ${scope}${msg}${ref}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  // ── Conventional Commits format ─────────────────────────────────────────

  private static conventional(opts: ChangelogOptions): string {
    const { version, date, commits } = opts.entry;
    const lines = [`# ${version} (${date})`, ''];

    const byType: Record<string, CommitInfo[]> = {};
    for (const c of commits) {
      const type = c.type || 'other';
      if (!byType[type]) byType[type] = [];
      byType[type].push(c);
    }

    const typeLabels: Record<string, string> = {
      feat: 'Features',
      fix: 'Bug Fixes',
      perf: 'Performance Improvements',
      refactor: 'Code Refactoring',
      docs: 'Documentation',
      test: 'Tests',
      chore: 'Chores',
      ci: 'Continuous Integration',
      revert: 'Reverts',
    };

    for (const [type, list] of Object.entries(byType)) {
      const label = typeLabels[type] || type;
      lines.push(`### ${label}`, '');
      for (const c of list) {
        const scope = c.scope ? `**${c.scope}:** ` : '';
        const breaking = c.breaking ? ' ([**BREAKING**])' : '';
        lines.push(`* ${scope}${this.cleanMessage(c.message)}${breaking} (${c.shortHash})`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  // ── Play Store format (500 char limit) ─────────────────────────────────

  static playStore(opts: ChangelogOptions): string {
    const { version, commits } = opts.entry;
    const cats = categorizeCommits(commits);
    const lines: string[] = [`What's new in v${version}:`, ''];

    const catIcons: Record<string, string> = {
      'Features':       '+ ',
      'Bug Fixes':      '• ',
      'Performance':    '⚡ ',
      'Breaking Changes': '⚠ ',
      'Other':          '· ',
    };

    for (const [cat, list] of Object.entries(cats)) {
      if (list.length === 0) continue;
      const icon = catIcons[cat] || '• ';
      for (const c of list.slice(0, 4)) {
        const msg = this.cleanMessage(c.message);
        const line = `${icon}${this.capitalize(msg)}`;
        lines.push(line);
      }
    }

    let result = lines.join('\n');
    if (result.length > 500) {
      result = result.substring(0, 497) + '...';
    }
    return result;
  }

  // ── GitHub Release Notes format ─────────────────────────────────────────

  private static github(opts: ChangelogOptions): string {
    const { version, commits } = opts.entry;
    const cats = categorizeCommits(commits);
    const lines: string[] = [`## What's Changed in v${version}`, ''];

    for (const [cat, list] of Object.entries(cats)) {
      if (list.length === 0) continue;
      lines.push(`### ${cat}`);
      for (const c of list) {
        const scope = c.scope ? `**${c.scope}:** ` : '';
        const authorSlug = c.author.toLowerCase().replace(/\s+/g, '');
        const msg = this.cleanMessage(c.message);
        const ref = opts.repoUrl
          ? `[\`${c.shortHash}\`](${opts.repoUrl}/commit/${c.hash})`
          : `\`${c.shortHash}\``;
        lines.push(`* ${scope}${msg} by @${authorSlug} in ${ref}`);
      }
      lines.push('');
    }

    if (opts.repoUrl && opts.previousTag) {
      lines.push('---');
      lines.push(`**Full Changelog**: ${opts.repoUrl}/compare/${opts.previousTag}...v${version}`);
    }

    return lines.join('\n');
  }

  // ── Slack format ────────────────────────────────────────────────────────

  private static slack(opts: ChangelogOptions): string {
    const { version, commits } = opts.entry;
    const cats = categorizeCommits(commits);
    const lines: string[] = [`*🚀 Release v${version}*`, ''];

    for (const [cat, list] of Object.entries(cats)) {
      if (list.length === 0) continue;
      lines.push(`*${cat}*`);
      for (const c of list.slice(0, 5)) {
        lines.push(`  • ${this.cleanMessage(c.message)}`);
      }
      lines.push('');
    }

    return lines.join('\n');
  }

  // ── File helpers ────────────────────────────────────────────────────────

  static async prependToFile(filePath: string, content: string): Promise<void> {
    const fullPath = path.resolve(process.cwd(), filePath);
    let existing = '';

    if (await fs.pathExists(fullPath)) {
      existing = await fs.readFile(fullPath, 'utf-8');
    } else {
      existing = [
        '# Changelog',
        '',
        'All notable changes to this project will be documented in this file.',
        '',
        'The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),',
        'and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).',
        '',
      ].join('\n');
    }

    // Find insertion point after header block
    const headerEnd = existing.indexOf('\n## ');
    if (headerEnd !== -1) {
      const updated = existing.substring(0, headerEnd) + '\n' + content + '\n' + existing.substring(headerEnd);
      await fs.writeFile(fullPath, updated, 'utf-8');
    } else {
      await fs.writeFile(fullPath, existing + content + '\n', 'utf-8');
    }
  }

  static async writeReleaseNotes(filePath: string, content: string): Promise<void> {
    await fs.writeFile(path.resolve(process.cwd(), filePath), content, 'utf-8');
  }

  // ── Utilities ───────────────────────────────────────────────────────────

  private static cleanMessage(message: string): string {
    return message
      .replace(/^(\w+)(\([^)]+\))?!?:\s*/, '')
      .split('\n')[0]
      .replace(/\s*\(#\d+\)$/, '') // remove PR refs like "(#123)"
      .trim();
  }

  private static capitalize(str: string): string {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }
}
