<div align="center">

```
███╗   ███╗ ██████╗ ██████╗ ██╗██╗     ███████╗
████╗ ████║██╔═══██╗██╔══██╗██║██║     ██╔════╝
██╔████╔██║██║   ██║██████╔╝██║██║     █████╗  
██║╚██╔╝██║██║   ██║██╔══██╗██║██║     ██╔══╝  
██║ ╚═╝ ██║╚██████╔╝██████╔╝██║███████╗███████╗
╚═╝     ╚═╝ ╚═════╝ ╚═════╝ ╚═╝╚══════╝╚══════╝
                                     RELEASE X
```

**Ship Mobile Apps Faster. Automate Everything.**

[![npm version](https://img.shields.io/npm/v/mobile-release-x?color=00D4FF&style=flat-square)](https://www.npmjs.com/package/mobile-release-x)
[![npm downloads](https://img.shields.io/npm/dm/mobile-release-x?color=00D4FF&style=flat-square)](https://www.npmjs.com/package/mobile-release-x)
[![License: MIT](https://img.shields.io/badge/License-MIT-00D4FF?style=flat-square)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-00D4FF?style=flat-square)](https://nodejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-00D4FF?style=flat-square)](https://typescriptlang.org)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen?style=flat-square)](CONTRIBUTING.md)

[**Quick Start**](#-quick-start) · [**Commands**](#-commands) · [**Config**](#-configuration) · [**CI/CD**](#-cicd-integration) · [**Docs**](https://mobile-release-x.dev)

</div>

---

## 🤔 The Problem

You're a mobile developer. Every release looks like this:

```
1. Manually bump version in pubspec.yaml
2. Manually bump versionCode in build.gradle
3. Hope they match
4. Run flutter build apk --flavor production --release --obfuscate...
5. Rename the file from app-production-release.apk to something useful
6. Upload to Firebase App Distribution manually
7. Write release notes by hand
8. Upload AAB to Play Console. Click. Click. Click.
9. Tag the git commit. Push.
10. Update CHANGELOG.md manually
11. Repeat for every. single. release.
```

**This takes 30–60 minutes per release, is error-prone, and kills developer flow.**

## ✅ The Solution

```bash
mobile-release release production
```

That's it. One command. 8 automated steps. Done in minutes.

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 🔢 **Smart Versioning** | Semver bumping synced across `pubspec.yaml` + `build.gradle` |
| 📝 **Auto Changelog** | Generated from git commits, formatted for Markdown / Play Store / GitHub |
| 🔨 **Build Automation** | APK, AAB, IPA with flavor + obfuscation support |
| 📦 **Artifact Naming** | `app-production-v1.2.3.apk` — automatically |
| 🔥 **Firebase Deploy** | Firebase App Distribution upload with tester groups |
| ▶️ **Play Store Upload** | AAB upload to any release track via Google Play API |
| 🏷️ **Git Integration** | Auto-tag, commit, push on release |
| ⚙️ **CI/CD Generation** | GitHub Actions & GitLab CI workflows out of the box |
| 🌍 **Multi-environment** | dev / staging / production configs |
| 🍦 **Flavor Support** | Android flavors + Flutter build targets |
| 🛡️ **Safety System** | Pre-release validation, confirmation prompts, clean-git checks |
| 🔌 **Plugin System** | Extend with Sentry, Slack, Discord, and more |

---

## 🚀 Quick Start

### Install

```bash
# Install globally
npm install -g mobile-release-x

# Or use npx (no install needed)
npx mobile-release-x init
```

### Setup your project

```bash
cd your-flutter-app
mobile-release init
```

Interactive setup creates `.mrx.yml` in seconds:

```
  Welcome to MobileReleaseX!
  Let's set up your project in seconds.

✔ Project name: · my-awesome-app
✔ Project type: · Flutter (Dart)
✔ Android package name: · com.mycompany.app
✔ Configure Firebase App Distribution? · yes
✔ Firebase Android App ID: · 1:123456789:android:abcdef
✔ Configure Google Play Store? · yes

✓ .mrx.yml — Main configuration
✓ .mrxignore — Ignore patterns
✓ build/releases/ — Artifact output directory
```

### Your first release

```bash
mobile-release release production
```

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
  🚀 MobileReleaseX — Full Release Pipeline
     Environment: production
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1/8 Pre-flight checks
  ✓ Checking git repository
  ✓ Checking working tree
  ✓ Validating configuration
  ✓ Checking Flutter installation

2/8 Version management
  ℹ Version: 1.1.0 → 1.2.0
  ℹ Build:   44    → 45

⚠  You are about to release to PRODUCTION
✔ Type "1.2.0" to confirm production release: · 1.2.0

  ✓ [3/8] Changelog updated (12 commits)
  ✓ [4/8] Applying version 1.2.0+45
  ✓ [5/8] Tests passed (247 tests)
  ✓ [6/8] Build complete — app-production-v1.2.0.apk, app-production-v1.2.0.aab
  ✓ [7/8] Created tag: v1.2.0
  ✓ [8/8] Firebase deployment complete

╭─────────────────────────────────────────╮
│                                         │
│  🚀 Release Complete!                   │
│                                         │
│  Version        1.2.0+45               │
│  Environment    production              │
│  Build Type     production              │
│                                         │
│  Artifacts:                             │
│    ✓ app-production-v1.2.0.apk         │
│    ✓ app-production-v1.2.0.aab         │
│                                         │
│  Deployments:                           │
│    ✓ Git tag: v1.2.0                   │
│    ✓ Firebase App Distribution (beta)  │
│    ✓ Google Play Store (internal)      │
│                                         │
│  Duration       4m 23s                 │
│                                         │
╰─────────────────────────────────────────╯
```

---

## 📚 Commands

### `mobile-release init`
Initialize MobileReleaseX in your project.

```bash
mobile-release init          # Interactive setup
mobile-release init --yes    # Use defaults
```

---

### `mobile-release bump`
Bump semantic version across all version files.

```bash
mobile-release bump patch    # 1.0.0 → 1.0.1
mobile-release bump minor    # 1.0.0 → 1.1.0
mobile-release bump major    # 1.0.0 → 2.0.0

# Options
mobile-release bump patch --dry-run     # Preview changes
mobile-release bump patch --no-commit   # Skip git commit
mobile-release bump patch --no-tag      # Skip git tag
```

Syncs versions in:
- `pubspec.yaml` (Flutter) — `version: 1.2.0+45`
- `android/app/build.gradle` — `versionName "1.2.0"` + `versionCode 45`

---

### `mobile-release version:set`
Set a specific version.

```bash
mobile-release version:set 2.0.0
mobile-release version:set 1.5.0-beta.1
```

### `mobile-release version:current`
Show version status across all files.

```bash
mobile-release version:current

  Current Version Info

  ✓ pubspec.yaml      1.2.0+45
  ✓ build.gradle      1.2.0 (45)
  ✓ Latest git tag    v1.1.0

  ✓ Versions are in sync
```

---

### `mobile-release changelog`
Generate changelogs from git history.

```bash
mobile-release changelog generate                  # Markdown
mobile-release changelog generate --format playstore  # Play Store format
mobile-release changelog generate --format github     # GitHub release notes
mobile-release changelog generate --since v1.0.0      # From specific tag
mobile-release changelog preview                   # Preview without writing
```

**Example output:**

```markdown
## v1.2.0 (2024-01-15)

### ✨ Features
- Add biometric authentication (#142)
- Implement dark mode toggle
- Add push notification support

### 🐛 Bug Fixes
- Fix crash on Android 12 cold start
- Resolve image caching memory leak
- Fix keyboard overlap on login screen

### 🔧 Other Changes
- Update dependencies to latest versions
- Improve CI pipeline speed by 40%
```

---

### `mobile-release build`
Build mobile artifacts.

```bash
# APK (for distribution/testing)
mobile-release build apk
mobile-release build apk --flavor staging
mobile-release build apk --flavor production --obfuscate

# AAB (for Play Store)
mobile-release build aab
mobile-release build aab --flavor production

# iOS IPA (macOS only)
mobile-release build ios
mobile-release build ios --export-method app-store
```

**Artifact naming:**
```
build/releases/
├── app-production-v1.2.0.apk
├── app-production-v1.2.0.aab
└── app-staging-v1.2.0.apk
```

---

### `mobile-release deploy`
Deploy artifacts to distribution platforms.

```bash
# Firebase App Distribution
mobile-release deploy firebase
mobile-release deploy firebase --app android
mobile-release deploy firebase --app ios
mobile-release deploy firebase --groups "qa-team,dev-team"
mobile-release deploy firebase --channel beta

# Google Play Store
mobile-release deploy playstore
mobile-release deploy playstore --track internal
mobile-release deploy playstore --track beta
mobile-release deploy playstore --track production
mobile-release deploy playstore --track production --rollout 10
```

---

### `mobile-release release`
**The main event.** Full automated release pipeline.

```bash
mobile-release release production
mobile-release release staging
mobile-release release dev

# Options
mobile-release release production --bump minor        # Minor version bump
mobile-release release production --skip-tests        # Skip test step
mobile-release release production --skip-firebase     # Skip Firebase deploy
mobile-release release production --skip-playstore    # Skip Play Store upload
mobile-release release production --dry-run           # Full simulation
mobile-release release production --no-confirm        # Skip prompts (for CI)
```

**Pipeline steps:**
1. 🔍 Pre-flight checks (git, config, tools)
2. 🔢 Version bump & sync
3. 📝 Changelog generation
4. 🔨 Build APK + AAB
5. 🧪 Run tests
6. 🏷️ Git tag + commit + push
7. 🔥 Firebase App Distribution upload
8. ▶️ Play Store upload

---

### `mobile-release ci init`
Generate CI/CD workflow files.

```bash
mobile-release ci init                                  # GitHub Actions (default)
mobile-release ci init --provider gitlab-ci             # GitLab CI
mobile-release ci init --with-firebase --with-playstore # Include deployment jobs
mobile-release ci init --branch release                  # Different trigger branch
```

---

## ⚙️ Configuration

MobileReleaseX is configured via `.mrx.yml` in your project root.

```yaml
# .mrx.yml — MobileReleaseX Configuration

projectName: my-awesome-app
projectType: flutter  # flutter | android | react-native

# ─── Version Management ────────────────────────────────
versioning:
  strategy: semver
  pubspecPath: pubspec.yaml
  gradlePath: android/app/build.gradle
  autoTag: true
  tagPrefix: v

# ─── Build Configuration ──────────────────────────────
build:
  outputDir: build/releases
  defaultFlavor: production
  defaultTarget: lib/main.dart
  obfuscate: false
  splitDebugInfo: build/debug-info

# ─── Changelog ────────────────────────────────────────
changelog:
  outputPath: CHANGELOG.md
  format: keepachangelog  # keepachangelog | conventional | custom

# ─── Firebase ────────────────────────────────────────
firebase:
  projectId: my-firebase-project
  androidAppId: "1:123456789:android:abcdef"
  iosAppId: "1:123456789:ios:abcdef"
  defaultGroup: testers

# ─── Play Store ───────────────────────────────────────
playStore:
  packageName: com.mycompany.app
  serviceAccountPath: credentials/play-store-service-account.json
  defaultTrack: internal  # internal | alpha | beta | production
  rolloutPercentage: 100

# ─── Environments ─────────────────────────────────────
environments:
  dev:
    apiUrl: https://api-dev.example.com
    buildFlavor: dev
  staging:
    apiUrl: https://api-staging.example.com
    buildFlavor: staging
    playStoreTrack: internal
  production:
    apiUrl: https://api.example.com
    buildFlavor: production
    playStoreTrack: internal

# ─── Safety ──────────────────────────────────────────
safety:
  requireCleanGit: true      # Warn if uncommitted changes
  requireTests: false        # Fail if tests fail
  confirmProduction: true    # Type version to confirm prod releases

# ─── CI/CD ───────────────────────────────────────────
ci:
  provider: github-actions
  defaultBranch: main
  runTests: true
```

---

## 🔄 CI/CD Integration

### GitHub Actions (generated by `mobile-release ci init`)

```yaml
name: Mobile Release Pipeline

on:
  push:
    tags: ['v*']
  workflow_dispatch:
    inputs:
      environment: { type: choice, options: [dev, staging, production] }

jobs:
  build-android:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: subosito/flutter-action@v2
      - run: npm install -g mobile-release-x
      - run: mobile-release build apk --flavor production
      - run: mobile-release build aab --flavor production

  deploy:
    needs: build-android
    runs-on: ubuntu-latest
    steps:
      - run: mobile-release deploy firebase --app android
        env:
          FIREBASE_TOKEN: ${{ secrets.FIREBASE_TOKEN }}
```

### Required GitHub Secrets

| Secret | Description |
|--------|-------------|
| `KEYSTORE_BASE64` | Base64-encoded Android keystore |
| `KEYSTORE_PASSWORD` | Keystore password |
| `KEY_ALIAS` | Key alias |
| `KEY_PASSWORD` | Key password |
| `FIREBASE_TOKEN` | Firebase CLI token (`firebase login:ci`) |
| `PLAY_STORE_SERVICE_ACCOUNT_JSON` | Base64 Play Store service account |
| `CERTIFICATE_BASE64` | iOS certificate (if using iOS builds) |

---

## 🏗️ Architecture

MobileReleaseX is built with a modular, plugin-based architecture:

```
mobile-release-x/
├── src/
│   ├── commands/          # CLI command handlers
│   │   ├── version/       # bump, set, current
│   │   ├── build/         # apk, aab, ios
│   │   ├── deploy/        # firebase, playstore
│   │   ├── changelog/     # generate, preview
│   │   ├── release/       # full pipeline orchestration
│   │   └── ci/            # workflow generation
│   ├── core/
│   │   ├── git/           # Git engine (commits, tags, status)
│   │   ├── config/        # Config loading & validation (Zod)
│   │   ├── parser/        # pubspec.yaml + build.gradle parser
│   │   ├── logger/        # Colored output + banners
│   │   └── executor/      # Shell command execution
│   ├── services/
│   │   ├── firebase/      # Firebase App Distribution API
│   │   ├── playstore/     # Google Play API integration
│   │   └── builder/       # Flutter build orchestration
│   └── utils/
│       └── updater.ts     # npm update checks
├── templates/
│   ├── ci/                # GitHub Actions / GitLab CI templates
│   └── changelog/         # Changelog format templates
└── bin/
    └── mobile-release.js  # CLI entry point
```

### Plugin System

Extend MobileReleaseX with plugins:

```yaml
# .mrx.yml
plugins:
  - mobile-release-x-slack    # Slack notifications
  - mobile-release-x-sentry   # Sentry release creation
  - mobile-release-x-discord  # Discord alerts
```

Plugin interface:

```typescript
export interface MrxPlugin {
  name: string;
  version: string;
  hooks: {
    beforeRelease?: (ctx: ReleaseContext) => Promise<void>;
    afterRelease?: (ctx: ReleaseContext) => Promise<void>;
    afterBuild?: (ctx: BuildContext) => Promise<void>;
    afterDeploy?: (ctx: DeployContext) => Promise<void>;
  };
}
```

---

## 🔥 Real-World Workflow

### Daily development flow

```bash
# Work on features...

# Ready to release? One command:
mobile-release release staging --bump patch

# Deploy specific build to testers:
mobile-release deploy firebase --groups "beta-testers"
```

### Release to production

```bash
# Bump minor version, full pipeline
mobile-release release production --bump minor

# Play Store production rollout at 20%:
mobile-release deploy playstore --track production --rollout 20
```

### Emergency hotfix

```bash
git checkout -b hotfix/crash-fix
# ... fix the bug ...
git commit -m "fix: resolve crash on cold start"
git checkout main && git merge hotfix/crash-fix

mobile-release release production --bump patch --skip-tests
```

### Changelog for Play Store

```bash
mobile-release changelog generate --format playstore
# Outputs max 500 chars, properly formatted
# Saved to RELEASE_NOTES.md, auto-used by deploy commands
```

---

## 📦 Installation Options

```bash
# Global install (recommended)
npm install -g mobile-release-x

# In project (for consistent versions across team)
npm install --save-dev mobile-release-x

# Add to package.json scripts:
{
  "scripts": {
    "release:staging": "mobile-release release staging",
    "release:prod": "mobile-release release production"
  }
}

# npx (no install)
npx mobile-release-x release staging
```

**Aliases:**
```bash
mrx release production    # Short alias
mrx bump patch
mrx build apk
```

---

## 🆚 Comparison

| Feature | MobileReleaseX | Fastlane | Manual |
|---------|---------------|----------|--------|
| Zero config setup | ✅ | ❌ (Ruby) | N/A |
| Auto version sync | ✅ | ✅ | ❌ |
| Auto changelog | ✅ | Partial | ❌ |
| Artifact naming | ✅ | ❌ | ❌ |
| One-command release | ✅ | With Fastfile | ❌ |
| CI template gen | ✅ | ❌ | ❌ |
| Node.js based | ✅ | ❌ | N/A |
| Flutter native | ✅ | Partial | N/A |

---

## 🗺️ Roadmap

- [ ] **v1.1** — Sentry release integration plugin
- [ ] **v1.1** — Slack / Discord notification plugins
- [ ] **v1.2** — App Store Connect (iOS) support
- [ ] **v1.2** — TestFlight distribution
- [ ] **v1.3** — Release dashboard (web UI)
- [ ] **v2.0** — Team collaboration features
- [ ] **v2.0** — Release analytics
- [ ] **Cloud** — Hosted CI/CD with build minutes

---

## 🤝 Contributing

We welcome contributions! MobileReleaseX is open source and community-driven.

```bash
git clone https://github.com/mobile-release-x/mobile-release-x
cd mobile-release-x
npm install
npm run dev
```

### Development commands

```bash
npm run build       # Compile TypeScript
npm run dev         # Run with ts-node (development)
npm test            # Run test suite
npm run lint        # ESLint check
```

### Adding a new command

1. Create `src/commands/<name>/index.ts`
2. Export `register<Name>Commands(program: Command)`
3. Import and register in `src/index.ts`
4. Add tests in `src/commands/<name>/<name>.test.ts`
5. Document in README

See [CONTRIBUTING.md](CONTRIBUTING.md) for full guide.

---

## 📄 License

MIT © [MobileReleaseX Contributors](https://github.com/mobile-release-x/mobile-release-x/graphs/contributors)

---

<div align="center">

**Built with ❤️ for mobile developers who ship fast**

[⭐ Star on GitHub](https://github.com/mobile-release-x/mobile-release-x) · [🐛 Report Bug](https://github.com/mobile-release-x/mobile-release-x/issues) · [💡 Request Feature](https://github.com/mobile-release-x/mobile-release-x/issues)

</div>
