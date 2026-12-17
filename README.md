# DockDeck

Your [Portainer](https://www.portainer.io) servers on your phone: a fast, modern app for Android and iPhone that does what you'd open Portainer's web page for.

## What it does

- **Home:** running, stopped and unhealthy containers at a glance, stacks, images, the host's CPU, memory and disk use, and every environment's state.
- **Containers:** search, filter and group by stack. Start, stop, restart, pause, kill, remove, rename, and recreate with the newest image. Live logs (search, timestamps, copy and share), live CPU, memory and network graphs, running processes, environment, mounts, networks and labels.
- **Stacks:** start, stop and delete. Edit the compose file (line numbers, YAML checked as you type) and the variables, then redeploy, pulling new images. Git stacks pull and redeploy. New stacks from a compose file, a Git repository or one of Portainer's app templates.
- **Images, volumes and networks:** pull images, see their layers and who uses them, remove and clean up unused ones. Create volumes and networks, connect and disconnect containers.
- **Events, system and clean up:** Docker's recent events, the host's details, disk use by kind, and cleaning up safely or completely.
- **Alerts:** a notification when a container stops or turns unhealthy.
- **Several servers** and every Docker or Swarm environment on each, switched from the top of every tab.
- **Lock** with Face ID, Touch ID or a fingerprint. Dark and light themes.

## Install

Download the newest release from [Releases](https://github.com/bornaradusin/DockDeck/releases):

- **Android:** `DockDeck-<version>.apk`. Open it on the phone and allow installing from your browser or file manager when asked.
- **iPhone and iPad:** `DockDeck-<version>.ipa`, installed with [AltStore](https://altstore.io), [SideStore](https://sidestore.io) or [Sideloadly](https://sideloadly.io).

## Connecting to Portainer

1. In DockDeck, tap **Add your Portainer server** and enter Portainer's address as you open it in a browser, for example `https://192.168.1.10:9443`.
2. Log in with either:
   - an **API key** (recommended): in Portainer, click your username at the top right, then **My account › Access tokens › Add access token**; or
   - your **username and password**.

Your login stays on the phone, in its secure storage (Keychain on iPhone, Keystore on Android).

### A self-signed certificate (Portainer's own on port 9443)

Phones don't trust a certificate they don't know, so either:

- **install Portainer's certificate on the phone:**
  - Android: **Settings › Security › More › Install a certificate › CA certificate**;
  - iPhone: open the certificate to install it as a profile, then turn it on in **Settings › General › About › Certificate Trust Settings**;
- or use Portainer's **http** address (port 9000) on your own network.

## Building it yourself

DockDeck is an [Expo](https://expo.dev) (SDK 58) app in TypeScript, with Expo Router.

```sh
npm install
npx expo run:android   # or: npx expo run:ios on a Mac
npx tsc --noEmit && npx expo lint
```

GitHub Actions (`.github/workflows/build.yml`) builds the APK and IPA and releases them when package.json's version changes.

## License

MIT. DockDeck isn't made by or affiliated with Portainer; Portainer is a trademark of Portainer.io.
