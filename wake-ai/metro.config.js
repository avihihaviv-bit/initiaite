const { getDefaultConfig } = require('expo/metro-config');
const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('wasm'); // expo-sqlite, browser preview only
module.exports = config;
