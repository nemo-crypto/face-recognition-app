// Keep HTTP limited to the local Go demo. No arbitrary LAN hosts.
const {
  withAndroidManifest,
  withDangerousMod,
} = require('expo/config-plugins');
const fs = require('node:fs/promises');
const path = require('node:path');
module.exports = function (config) {
  config = withAndroidManifest(config, (c) => {
    c.modResults.manifest.application[0].$['android:networkSecurityConfig'] =
      '@xml/studio_network';
    return c;
  });
  return withDangerousMod(config, [
    'android',
    async (c) => {
      const dir = path.join(
        c.modRequest.platformProjectRoot,
        'app/src/main/res/xml',
      );
      await fs.mkdir(dir, { recursive: true });
      const network = (hosts) =>
        `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
<base-config cleartextTrafficPermitted="false"/>
<domain-config cleartextTrafficPermitted="true">${hosts.map((h) => `<domain includeSubdomains="false">${h}</domain>`).join('')}</domain-config>
</network-security-config>`;
      const debug = path.join(
        c.modRequest.platformProjectRoot,
        'app/src/debug/res/xml',
      );
      await fs.mkdir(debug, { recursive: true });
      await fs.writeFile(
        path.join(dir, 'studio_network.xml'),
        network(['127.0.0.1', 'localhost']),
      );
      await fs.writeFile(
        path.join(debug, 'studio_network.xml'),
        network(['127.0.0.1', 'localhost', '10.0.2.2']),
      );
      return c;
    },
  ]);
};
