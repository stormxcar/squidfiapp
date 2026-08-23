const fs = require("fs");
const path = require("path");
const { withDangerousMod } = require("@expo/config-plugins");

/**
 * Keeps the tracked google-services.json free of client API keys while adding
 * the key to the native file generated for the current Android build.
 */
module.exports = function withFirebaseAndroidApiKey(config) {
  return withDangerousMod(config, ["android", async (nextConfig) => {
    const apiKey = process.env.EXPO_PUBLIC_FIREBASE_ANDROID_API_KEY;
    if (!apiKey) return nextConfig;

    const projectRoot = nextConfig.modRequest.projectRoot;
    const sourcePath = path.join(projectRoot, "google-services.json");
    const destinationPath = path.join(
      nextConfig.modRequest.platformProjectRoot,
      "app",
      "google-services.json",
    );
    if (!fs.existsSync(sourcePath)) return nextConfig;

    const manifest = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
    for (const client of manifest.client ?? []) {
      client.api_key = [{ current_key: apiKey }];
    }
    fs.mkdirSync(path.dirname(destinationPath), { recursive: true });
    fs.writeFileSync(destinationPath, `${JSON.stringify(manifest, null, 2)}\n`);
    return nextConfig;
  }]);
};
