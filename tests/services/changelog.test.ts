import { ChangelogService } from '../../src/services/changelog';
import { CommitInfo } from '../../src/core/git';

const makeCommit = (type: string, message: string, breaking = false): CommitInfo => ({
  hash: 'abcdef1234567890',
  shortHash: 'abcdef1',
  message: `${type}: ${message}`,
  author: 'Test Dev',
  date: '2024-01-15T10:00:00Z',
  type,
  breaking,
});

const entry = {
  version: '1.2.0',
  date: '2024-01-15',
  commits: [
    makeCommit('feat', 'add dark mode toggle'),
    makeCommit('feat', 'add biometric login'),
    makeCommit('fix', 'resolve crash on startup'),
    makeCommit('fix', 'fix image loading issue'),
    makeCommit('perf', 'optimize list rendering'),
    makeCommit('feat', 'breaking api change', true),
  ],
};

describe('ChangelogService.generate()', () => {
  describe('keepachangelog format', () => {
    it('produces versioned sections', () => {
      const out = ChangelogService.generate({ format: 'keepachangelog', entry });
      expect(out).toContain('## [1.2.0]');
      expect(out).toContain('### ✨ Added');
      expect(out).toContain('### 🐛 Fixed');
      expect(out).toContain('### ⚠️ Breaking Changes');
    });

    it('includes commit short hashes', () => {
      const out = ChangelogService.generate({ format: 'keepachangelog', entry });
      expect(out).toContain('abcdef1');
    });
  });

  describe('playstore format', () => {
    it('stays under 500 characters', () => {
      const out = ChangelogService.generate({ format: 'playstore', entry });
      expect(out.length).toBeLessThanOrEqual(500);
    });

    it('starts with version header', () => {
      const out = ChangelogService.generate({ format: 'playstore', entry });
      expect(out).toMatch(/What's new in v1\.2\.0/);
    });

    it('strips technical prefixes', () => {
      const out = ChangelogService.generate({ format: 'playstore', entry });
      expect(out).not.toMatch(/^feat:/m);
      expect(out).not.toMatch(/^fix:/m);
    });
  });

  describe('github format', () => {
    it('produces GitHub-style release notes', () => {
      const out = ChangelogService.generate({ format: 'github', entry });
      expect(out).toContain("## What's Changed in v1.2.0");
      expect(out).toContain('* ');
    });

    it('includes author handles', () => {
      const out = ChangelogService.generate({ format: 'github', entry });
      expect(out).toContain('@testdev');
    });
  });

  describe('slack format', () => {
    it('produces Slack-formatted text', () => {
      const out = ChangelogService.generate({ format: 'slack', entry });
      expect(out).toContain('*🚀 Release v1.2.0*');
      expect(out).toContain('  • ');
    });
  });
});
