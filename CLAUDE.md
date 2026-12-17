# Working on DockDeck

Read AGENTS.md too: it has the Expo rules (SDK 58, `npx expo install`, no hand edits to `android/` or `ios/`).

## Commits

Every commit is the owner's: author and committer **bornaradusin**, unsigned, with no `Co-Authored-By`, `Claude-Session` or "Generated with" lines:

```sh
git -c commit.gpgsign=false -c user.name=bornaradusin -c user.email=43745159+bornaradusin@users.noreply.github.com commit -m "…"
```

The same goes for pull request descriptions and release notes: no line naming Claude.

## Before pushing

```sh
npx tsc --noEmit
npx expo lint
```

## Releases

Bump `version` in package.json and add `release-notes/<version>.md`; a push to main with a version not yet released builds the APK and IPA and releases them (.github/workflows/build.yml).
The Android signing key is in the repository's secrets (ANDROID_KEYSTORE_BASE64 and the three passwords); the same key must sign every release, or the app can't update.
