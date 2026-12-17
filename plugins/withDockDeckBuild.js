// DockDeck's Android build:
// - signed with its own key when the build has one (the DOCKDECK_KEYSTORE variables), so a new
//   APK installs over the old one;
// - trusts certificates the user installed on the phone (Settings › Security › Install a
//   certificate), as Portainer's own self-signed one on port 9443, and allows plain http for
//   servers on the local network.
const { withAppBuildGradle, withAndroidManifest, withDangerousMod } = require('@expo/config-plugins');
const fs = require('fs');
const path = require('path');

const NETWORK_CONFIG = `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="true">
        <trust-anchors>
            <certificates src="system" />
            <certificates src="user" />
        </trust-anchors>
    </base-config>
</network-security-config>
`;

function withSigning(config) {
  return withAppBuildGradle(config, (mod) => {
    if (mod.modResults.language !== 'groovy') {
      throw new Error('withDockDeckBuild: app/build.gradle is no longer Groovy; update this plugin');
    }
    let gradle = mod.modResults.contents;
    if (!gradle.includes('DOCKDECK_KEYSTORE')) {
      gradle = gradle.replace(
        /signingConfigs\s*\{/,
        `signingConfigs {
        release {
            if (System.getenv("DOCKDECK_KEYSTORE")) {
                storeFile file(System.getenv("DOCKDECK_KEYSTORE"))
                storePassword System.getenv("DOCKDECK_KEYSTORE_PASSWORD")
                keyAlias System.getenv("DOCKDECK_KEY_ALIAS")
                keyPassword System.getenv("DOCKDECK_KEY_PASSWORD")
            }
        }`,
      );
      const types = gradle.indexOf('buildTypes');
      const release = gradle.indexOf('release {', types);
      const signing = gradle.indexOf('signingConfig signingConfigs.debug', release);
      if (types < 0 || release < 0 || signing < 0) {
        throw new Error('withDockDeckBuild: the release build type is laid out differently; update this plugin');
      }
      gradle =
        gradle.slice(0, signing) +
        'signingConfig System.getenv("DOCKDECK_KEYSTORE") ? signingConfigs.release : signingConfigs.debug' +
        gradle.slice(signing + 'signingConfig signingConfigs.debug'.length);
    }
    mod.modResults.contents = gradle;
    return mod;
  });
}

function withNetworkConfig(config) {
  config = withDangerousMod(config, [
    'android',
    async (mod) => {
      const dir = path.join(mod.modRequest.platformProjectRoot, 'app/src/main/res/xml');
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'network_security_config.xml'), NETWORK_CONFIG);
      return mod;
    },
  ]);
  return withAndroidManifest(config, (mod) => {
    const app = mod.modResults.manifest.application?.[0];
    if (app) {
      app.$['android:networkSecurityConfig'] = '@xml/network_security_config';
      app.$['android:usesCleartextTraffic'] = 'true';
    }
    return mod;
  });
}

module.exports = function withDockDeckBuild(config) {
  return withNetworkConfig(withSigning(config));
};
