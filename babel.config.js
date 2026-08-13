module.exports = function (api) {
  api.cache(true);
  return {
    // The app uses React Native StyleSheet as its single runtime styling path.
    // Keeping NativeWind's JSX interop enabled while no className is used wraps
    // every RN primitive and can corrupt native flex layout after SDK upgrades.
    presets: ["babel-preset-expo"],
  };
};
