/**
 * Config plugin for the spend-capture module.
 * The library manifest already declares the SMS receiver, notification listener and permissions (merged at build).
 * Set CAPTURE_SMS=false when building for the Play Store: SMS permissions and the receiver are stripped
 * (notification capture + CSV import keep working).
 */
const { withAndroidManifest, withGradleProperties, AndroidConfig } = require('expo/config-plugins');

/** LiteRT 2.2.0 publishes litert and litert-api with the same namespace; AGP 9 rejects that by default. */
function withLiteRtNamespace(config) {
  return withGradleProperties(config, (cfg) => {
    cfg.modResults = cfg.modResults.filter((p) => !(p.type === 'property' && p.key === 'android.uniquePackageNames'));
    cfg.modResults.push({ type: 'property', key: 'android.uniquePackageNames', value: 'false' });
    return cfg;
  });
}

module.exports = function withSpendCapture(config) {
  config = withLiteRtNamespace(config);
  return withAndroidManifest(config, (cfg) => {
    const m = cfg.modResults.manifest;
    m.$['xmlns:tools'] = m.$['xmlns:tools'] || 'http://schemas.android.com/tools';
    if (process.env.CAPTURE_SMS === 'false') {
      m['uses-permission'] = m['uses-permission'] || [];
      for (const p of ['android.permission.READ_SMS', 'android.permission.RECEIVE_SMS']) {
        m['uses-permission'].push({ $: { 'android:name': p, 'tools:node': 'remove' } });
      }
      const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
      app.receiver = app.receiver || [];
      app.receiver.push({ $: { 'android:name': 'app.dhan.spendcapture.SmsReceiver', 'tools:node': 'remove' } });
    }
    return cfg;
  });
};
