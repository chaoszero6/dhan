/**
 * Config plugin for the spend-capture module.
 * The library manifest already declares the SMS receiver, notification listener and permissions (merged at build).
 * Build-time switches (env vars, read at prebuild):
 *  - CAPTURE_SMS=false: strips the SMS permissions and receiver (Play Store builds; Google restricts SMS access).
 *  - CAPTURE_NOTIFICATIONS=false: strips the payment-notification listener.
 * Both false gives a build with no auto-capture. That build installs from a browser or file manager in India
 * without Play Protect's "App blocked to protect your device", which targets SMS + notification-listener apps.
 * The app reads what's present at runtime (SpendCapture.smsCaptureAvailable / notificationCaptureAvailable).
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
    if (process.env.CAPTURE_NOTIFICATIONS === 'false') {
      const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
      app.service = app.service || [];
      app.service.push({ $: { 'android:name': 'app.dhan.spendcapture.PaymentNotificationListener', 'tools:node': 'remove' } });
    }
    return cfg;
  });
};
