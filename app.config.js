// Keep test installations and their app data separate from release installs.
module.exports = ({ config }) => {
  const variant = process.env.SPENDLY_VARIANT;
  if (variant !== 'preview' && variant !== 'development') return config;
  const id = 'com.shoaib.spendly.' + variant;
  return {
    ...config,
    name: variant === 'preview' ? 'Spendivity Preview' : 'Spendivity Dev',
    scheme: 'spendly-' + variant,
    android: { ...config.android, package: id },
    ios: { ...config.ios, bundleIdentifier: id },
  };
};
