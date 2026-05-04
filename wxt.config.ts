import { defineConfig } from 'wxt';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Auto Tab Groups',
    description: 'Group tabs from side panel rules.',
    minimum_chrome_version: '114',
    permissions: ['sidePanel', 'tabs', 'tabGroups', 'storage'],
    action: {
      default_title: 'Auto Tab Groups',
    },
  },
});
