// DockDeck's version comes from package.json; Android's versionCode and iOS's build number
// follow from it (0.1.0 → 100, 1.2.3 → 10203), always higher than the release before.
const { version } = require('./package.json');

module.exports = ({ config }) => {
  const [major, minor, patch] = version.split('.').map((n) => parseInt(n, 10) || 0);
  const code = major * 10000 + minor * 100 + patch;
  return {
    ...config,
    version,
    ios: { ...config.ios, buildNumber: String(code) },
    android: { ...config.android, versionCode: code },
    plugins: [...(config.plugins ?? []), './plugins/withDockDeckBuild'],
  };
};
