import { GitEngine, categorizeCommits, CommitInfo } from '../../src/core/git';

describe('categorizeCommits()', () => {
  const make = (type: string, breaking = false): CommitInfo => ({
    hash: 'abc1234567890',
    shortHash: 'abc1234',
    message: `${type}: test commit`,
    author: 'Dev',
    date: new Date().toISOString(),
    type,
    breaking,
  });

  it('separates features and fixes', () => {
    const commits = [make('feat'), make('fix'), make('fix')];
    const cats = categorizeCommits(commits);
    expect(cats['Features']).toHaveLength(1);
    expect(cats['Bug Fixes']).toHaveLength(2);
  });

  it('puts breaking changes in their own category', () => {
    const commits = [make('feat', true), make('feat')];
    const cats = categorizeCommits(commits);
    expect(cats['Breaking Changes']).toHaveLength(1);
    expect(cats['Features']).toHaveLength(1);
  });

  it('omits empty categories', () => {
    const commits = [make('feat')];
    const cats = categorizeCommits(commits);
    expect(cats['Bug Fixes']).toBeUndefined();
    expect(cats['Breaking Changes']).toBeUndefined();
  });

  it('puts unknown types in Other', () => {
    const commits = [make('style'), make('chore')];
    const cats = categorizeCommits(commits);
    expect(cats['Other']).toHaveLength(2);
  });
});
