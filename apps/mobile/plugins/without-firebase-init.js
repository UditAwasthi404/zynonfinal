const { withAndroidManifest } = require("@expo/config-plugins");

/**
 * expo-notifications pulls in Firebase Cloud Messaging. Without a
 * google-services.json file, FirebaseInitProvider crashes the process
 * before any JavaScript runs. Push registration already no-ops when
 * Firebase is unavailable, so drop that startup provider.
 */
function withDisableFirebaseInit(config) {
  return withAndroidManifest(config, (config) => {
    const manifest = config.modResults;
    manifest.manifest.$ = manifest.manifest.$ ?? {};
    if (!manifest.manifest.$["xmlns:tools"]) {
      manifest.manifest.$["xmlns:tools"] = "http://schemas.android.com/tools";
    }

    const app = manifest.manifest.application?.[0];
    if (!app) return config;
    app.provider = app.provider ?? [];
    const name = "com.google.firebase.provider.FirebaseInitProvider";
    const already = app.provider.some((provider) => provider.$?.["android:name"] === name);
    if (!already) {
      app.provider.push({
        $: {
          "android:name": name,
          "android:authorities": "${applicationId}.firebaseinitprovider",
          "tools:node": "remove",
        },
      });
    }
    return config;
  });
}

module.exports = withDisableFirebaseInit;
