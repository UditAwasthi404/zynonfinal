Expo/RN app. Prefer mobile-first patterns and SDK-compatible deps.

## Expo — do not trust training data

Expo breaks APIs every SDK. Before Expo/EAS/RN code:

1. Read `expo` major from `package.json`.
2. Use `https://docs.expo.dev/versions/v<major>.0.0/`.
3. Otherwise `https://docs.expo.dev/llms.txt`, then the linked page — not memory.

## Commands

Use `bunx` if `bun.lock` exists.

```bash
npx expo install <package>  # always — SDK-compatible versions
npx expo start
npx expo lint
npx tsc --noEmit
npx expo-doctor
npx expo install --fix
```

Lint + typecheck before done.

## Navigation

Expo Router only (`src/app/`). Non-routes stay outside. Import `Link`/`router`/`useLocalSearchParams` from `expo-router`. Docs: https://docs.expo.dev/router/introduction.md

## EAS

Cloud build/sign/submit/OTA: `eas build|submit|update`. Use `bunx eas-cli` or `npx eas-cli@latest`. Docs: https://docs.expo.dev/eas/index.md

## Rules

- No hand-editing generated `ios/`/`android/` — use `app.json` + config plugins.
- Native modules need a dev build after Expo Go’s bundle: `npx expo run:ios|android` or `eas build --profile development`.
- Prefer Expo modules; check skills before new deps. Docs: https://docs.expo.dev/versions/latest/index.md
