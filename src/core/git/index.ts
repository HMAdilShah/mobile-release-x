import simpleGit, { SimpleGit, LogResult } from 'simple-git';
import { Logger } from '../logger';

export interface CommitInfo {
  hash: string;
  shortHash: string;
  message: string;
  author: string;
  date: string;
  type?: string;
  scope?: string;
  breaking?: boolean;
}

export interface GitStatus {
  isClean: boolean;
  branch: string;
  ahead: number;
  behind: number;
  modified: string[];
  staged: string[];
  untracked: string[];
}

export class GitEngine {
  private git: SimpleGit;

  constructor(repoPath: string = process.cwd()) {
    this.git = simpleGit(repoPath);
  }

  async isGitRepo(): Promise<boolean> {
    try {
      await this.git.status();
      return true;
    } catch {
      return false;
    }
  }

  async getStatus(): Promise<GitStatus> {
    const status = await this.git.status();
    return {
      isClean: status.isClean(),
      branch: status.current || 'unknown',
      ahead: status.ahead,
      behind: status.behind,
      modified: status.modified,
      staged: status.staged,
      untracked: status.not_added,
    };
  }

  async getCurrentBranch(): Promise<string> {
    const status = await this.git.status();
    return status.current || 'unknown';
  }

  async getLatestTag(): Promise<string | null> {
    try {
      const tags = await this.git.tags(['--sort=-version:refname']);
      return tags.latest || null;
    } catch {
      return null;
    }
  }

  async getAllTags(): Promise<string[]> {
    try {
      const tags = await this.git.tags(['--sort=-version:refname']);
      return tags.all;
    } catch {
      return [];
    }
  }

  async getCommitsSinceTag(tag: string | null): Promise<CommitInfo[]> {
    try {
      const range = tag ? `${tag}..HEAD` : 'HEAD';
      const log = await this.git.log([range, '--no-merges']);
      
      return log.all.map(commit => {
        const parsed = parseConventionalCommit(commit.message);
        return {
          hash: commit.hash,
          shortHash: commit.hash.substring(0, 7),
          message: commit.message,
          author: commit.author_name,
          date: commit.date,
          ...parsed,
        };
      });
    } catch {
      return [];
    }
  }

  async getCommitCount(since?: string): Promise<number> {
    try {
      const range = since ? `${since}..HEAD` : 'HEAD';
      const log = await this.git.log([range]);
      return log.total;
    } catch {
      return 0;
    }
  }

  async createTag(tag: string, message: string): Promise<void> {
    await this.git.addAnnotatedTag(tag, message);
    Logger.success(`Created git tag: ${tag}`);
  }

  async pushTag(tag: string): Promise<void> {
    await this.git.pushTags('origin');
    Logger.success(`Pushed tag: ${tag}`);
  }

  async addAll(): Promise<void> {
    await this.git.add('.');
  }

  async commit(message: string): Promise<void> {
    await this.git.commit(message);
  }

  async push(): Promise<void> {
    const branch = await this.getCurrentBranch();
    await this.git.push('origin', branch);
  }

  async detectBumpType(commits: CommitInfo[]): Promise<'major' | 'minor' | 'patch'> {
    const hasBreaking = commits.some(c => c.breaking);
    const hasFeature = commits.some(c => c.type === 'feat');
    
    if (hasBreaking) return 'major';
    if (hasFeature) return 'minor';
    return 'patch';
  }

  async getRepoInfo(): Promise<{ remote: string; owner: string; repo: string } | null> {
    try {
      const remotes = await this.git.getRemotes(true);
      const origin = remotes.find(r => r.name === 'origin');
      if (!origin?.refs?.fetch) return null;
      
      const url = origin.refs.fetch;
      const match = url.match(/github\.com[:/]([^/]+)\/([^.]+)/);
      if (!match) return null;
      
      return { remote: url, owner: match[1], repo: match[2] };
    } catch {
      return null;
    }
  }
}

function parseConventionalCommit(message: string): {
  type?: string;
  scope?: string;
  breaking?: boolean;
} {
  // Conventional commits: type(scope)!: description
  const match = message.match(/^(\w+)(\(([^)]+)\))?(!)?:\s/);
  if (!match) return {};

  return {
    type: match[1],
    scope: match[3],
    breaking: !!match[4] || message.includes('BREAKING CHANGE'),
  };
}

export function categorizeCommits(commits: CommitInfo[]): Record<string, CommitInfo[]> {
  const categories: Record<string, CommitInfo[]> = {
    'Breaking Changes': [],
    'Features': [],
    'Bug Fixes': [],
    'Performance': [],
    'Documentation': [],
    'Other': [],
  };

  const typeMap: Record<string, string> = {
    feat: 'Features',
    fix: 'Bug Fixes',
    perf: 'Performance',
    docs: 'Documentation',
    refactor: 'Other',
    style: 'Other',
    test: 'Other',
    chore: 'Other',
    ci: 'Other',
  };

  commits.forEach(commit => {
    if (commit.breaking) {
      categories['Breaking Changes'].push(commit);
    } else {
      const category = (commit.type && typeMap[commit.type]) || 'Other';
      categories[category].push(commit);
    }
  });

  // Remove empty categories
  return Object.fromEntries(
    Object.entries(categories).filter(([, v]) => v.length > 0)
  );
}
