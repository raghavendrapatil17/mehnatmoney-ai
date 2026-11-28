// Metro sees the shared core (packages/core) and the shared Supabase helpers outside this app folder.
const path = require('path');
const { getDefaultConfig } = require('expo/metro-config');

const projectRoot = __dirname;
const repoRoot = path.resolve(projectRoot, '../..');
const config = getDefaultConfig(projectRoot);

config.watchFolders = [...new Set([...(config.watchFolders ?? []), repoRoot])];
// The app's own packages win; the core's zod and i18next come from the repo root.
config.resolver.nodeModulesPaths = [path.resolve(projectRoot, 'node_modules'), path.resolve(repoRoot, 'node_modules')];

module.exports = config;
