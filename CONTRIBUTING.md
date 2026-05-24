# Contributing to MobileReleaseX

Thank you for considering contributing to MobileReleaseX! 🎉

## Quick Start

```bash
git clone https://github.com/mobile-release-x/mobile-release-x
cd mobile-release-x
npm install
npm run dev -- --help
```

## Project Structure

```
src/
├── commands/     ← CLI command implementations
├── core/         ← Shared infrastructure (git, config, logger)
├── services/     ← External service integrations
└── utils/        ← Utilities
```

## Adding a Command

1. Create `src/commands/<name>/index.ts`
2. Export a `register<Name>Commands(program: Command): void` function
3. Register it in `src/index.ts`
4. Write tests in `src/commands/<name>/<name>.test.ts`

```typescript
// src/commands/mycommand/index.ts
import { Command } from 'commander';
import { Logger } from '../../core/logger';

export function registerMyCommandCommands(program: Command): void {
  program
    .command('mycommand')
    .description('Does something useful')
    .action(async (opts) => {
      Logger.info('Running mycommand...');
      // implementation
      Logger.success('Done!');
    });
}
```

## Code Style

- TypeScript strict mode
- Async/await over Promises
- Always use `Logger` for output (never `console.log` directly)
- Use `Executor.run()` for shell commands (supports --dry-run)
- Handle errors with descriptive messages

## Commit Convention

```
feat: add support for TestFlight deployment
fix: resolve version mismatch in gradle parser  
docs: update Firebase setup guide
chore: upgrade dependencies
```

## Pull Request Checklist

- [ ] Tests pass (`npm test`)
- [ ] TypeScript compiles (`npm run build`)
- [ ] Lint passes (`npm run lint`)
- [ ] README updated if adding features
- [ ] Conventional commit messages

## Creating a Plugin

```typescript
// mobile-release-x-myplugin/index.ts
import { MrxPlugin } from 'mobile-release-x';

const plugin: MrxPlugin = {
  name: 'mobile-release-x-myplugin',
  version: '1.0.0',
  hooks: {
    afterRelease: async (ctx) => {
      console.log(`Released version ${ctx.version}!`);
    },
  },
};

export default plugin;
```

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
