/**
 * Config plugin for the spend-capture module.
 * The library manifest already declares the SMS receiver, notification listener and permissions (merged at build).
 * Set CAPTURE_SMS=false when building for the Play Store: SMS permissions and the receiver are stripped
 * (notification capture + CSV import keep working).
 */
const { withAndroidManifest, AndroidConfig } = require('expo/config-plugins');

module.exports = function withSpendCapture(config) {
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
