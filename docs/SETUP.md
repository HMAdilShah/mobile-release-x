# Setup Guide — MobileReleaseX

## Table of Contents

1. [Prerequisites](#prerequisites)
2. [Installation](#installation)
3. [Project Setup](#project-setup)
4. [Android Signing](#android-signing)
5. [Firebase Setup](#firebase-setup)
6. [Play Store Setup](#play-store-setup)
7. [CI/CD Setup](#cicd-setup)
8. [Troubleshooting](#troubleshooting)

---

## Prerequisites

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | 18+ | Running MobileReleaseX |
| Flutter | 3.x+ | Building mobile apps |
| Git | 2.x+ | Version management |
| Firebase CLI | Latest | App Distribution |
| Java | 17 | Android builds |

---

## Installation

```bash
# Install globally
npm install -g mobile-release-x

# Verify installation
mobile-release --version

# Short alias also available
mrx --version
```

---

## Project Setup

### 1. Initialize in your project

```bash
cd your-flutter-project
mobile-release init
```

### 2. Review `.mrx.yml`

```yaml
projectName: my-app
projectType: flutter

versioning:
  pubspecPath: pubspec.yaml
  gradlePath: android/app/build.gradle
  autoTag: true

build:
  outputDir: build/releases
  defaultFlavor: production
```

### 3. Verify setup

```bash
mobile-release status
```

---

## Android Signing

### Generate a keystore

```bash
keytool -genkey -v \
  -keystore android/app/release-keystore.jks \
  -keyalg RSA \
  -keysize 2048 \
  -validity 10000 \
  -alias release
```

### Create `android/key.properties`

```properties
storeFile=release-keystore.jks
storePassword=YOUR_KEYSTORE_PASSWORD
keyAlias=release
keyPassword=YOUR_KEY_PASSWORD
```

> ⚠️ Add `android/key.properties` and `android/app/*.jks` to `.gitignore`

### Configure `build.gradle`

```groovy
signingConfigs {
    release {
        keyAlias keystoreProperties['keyAlias']
        keyPassword keystoreProperties['keyPassword']
        storeFile file(keystoreProperties['storeFile'])
        storePassword keystoreProperties['storePassword']
    }
}
```

---

## Firebase Setup

### 1. Install Firebase CLI

```bash
npm install -g firebase-tools
firebase login
```

### 2. Get your App ID

Go to [Firebase Console](https://console.firebase.google.com) → Your Project → Project Settings → Your Apps → App ID

### 3. Add to `.mrx.yml`

```yaml
firebase:
  projectId: your-project-id
  androidAppId: "1:123456789012:android:abcdef1234567890"
  iosAppId: "1:123456789012:ios:abcdef1234567890"
  defaultGroup: testers
```

### 4. For CI — get a CI token

```bash
firebase login:ci
# Copy the token → add to CI secrets as FIREBASE_TOKEN
```

### 5. Test deployment

```bash
mobile-release build apk --flavor production
mobile-release deploy firebase --app android
```

---

## Play Store Setup

### 1. Create Service Account

1. Go to [Google Play Console](https://play.google.com/console) → Setup → API Access
2. Link to a Google Cloud project
3. Create a service account with **Release Manager** role
4. Download the JSON key file

### 2. Configure `.mrx.yml`

```yaml
playStore:
  packageName: com.yourcompany.app
  serviceAccountPath: credentials/play-store-service-account.json
  defaultTrack: internal
```

### 3. Store credentials securely

```bash
# Never commit credentials!
echo "credentials/" >> .gitignore

# For CI — base64 encode for secrets:
base64 -i credentials/play-store-service-account.json
# Paste output into: PLAY_STORE_SERVICE_ACCOUNT secret
```

### 4. Test upload

```bash
mobile-release build aab --flavor production
mobile-release deploy playstore --track internal
```

---

## CI/CD Setup

### Generate GitHub Actions workflow

```bash
mobile-release ci init \
  --provider github-actions \
  --with-firebase \
  --with-playstore
```

### Add required GitHub Secrets

| Secret | How to get it |
|--------|--------------|
| `KEYSTORE_BASE64` | `base64 -i android/app/keystore.jks` |
| `KEYSTORE_PASSWORD` | Your keystore password |
| `KEY_ALIAS` | Your key alias |
| `KEY_PASSWORD` | Your key password |
| `FIREBASE_TOKEN` | `firebase login:ci` |
| `PLAY_STORE_SERVICE_ACCOUNT` | `base64 -i credentials/service-account.json` |

### Trigger a release

```bash
# Tag push triggers the full pipeline
git tag v1.2.0
git push origin v1.2.0

# Or trigger manually via GitHub Actions UI
```

---

## Troubleshooting

### `flutter: command not found`

```bash
export PATH="$PATH:$HOME/flutter/bin"
# Add to ~/.zshrc or ~/.bashrc
```

### `firebase: command not found`

```bash
npm install -g firebase-tools
firebase login
```

### Version mismatch between pubspec and gradle

```bash
# Check status
mobile-release version:current

# Re-sync by bumping
mobile-release bump patch
```

### Build failing with "Gradle build failed"

```bash
# Clean and rebuild
flutter clean
mobile-release build apk --flavor production

# Check signing config
cat android/key.properties
```

### Play Store "Package not found"

- Ensure the app has been manually uploaded at least once via Play Console
- The service account needs **Release Manager** permissions, not just **Viewer**

---

## Getting Help

- 📖 [Full Docs](https://mobile-release-x.dev/docs)
- 🐛 [Bug Reports](https://github.com/mobile-release-x/mobile-release-x/issues)
- 💬 [Discussions](https://github.com/mobile-release-x/mobile-release-x/discussions)
- 🐦 [Twitter](https://twitter.com/mobilerelaesex)
