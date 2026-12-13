const { getDefaultConfig } = require('expo/metro-config');

/** @type {import('expo/metro-config').MetroConfig} */
const config = getDefaultConfig(__dirname);

config.resolver.assetExts.push('wasm');
// Expo Go native crash workaround: 
// By pushing WASM, Native builds can crash failing to download remote asset. 
// If problems persist on native, you can use Expo's default config and not push 'wasm'.

module.exports = config;
