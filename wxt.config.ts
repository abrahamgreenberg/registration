import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

// See https://wxt.dev/api/reference/wxt/interfaces/inlineconfig.html
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'Registration Copilot',
    permissions: ['storage', 'sidePanel', 'clipboardWrite', 'offscreen'],
    action: {
      default_title: 'Open Registration Copilot',
      default_icon: {
        '16': 'icon/16.png',
        '32': 'icon/32.png',
        '48': 'icon/48.png',
        '128': 'icon/128.png',
      },
    },
    // Alt is Option on a Mac. These are suggestions; the user can rebind them
    // at chrome://extensions/shortcuts.
    commands: {
      'copy-next': {
        suggested_key: { default: 'Alt+Shift+C', mac: 'Alt+Shift+C' },
        description: 'Copy the next CRN',
      },
      'mark-registered': {
        suggested_key: { default: 'Alt+Shift+R', mac: 'Alt+Shift+R' },
        description: 'Mark the next course registered',
      },
      'mark-waitlisted': {
        suggested_key: { default: 'Alt+Shift+W', mac: 'Alt+Shift+W' },
        description: 'Mark the next course waitlisted',
      },
      'mark-full': {
        suggested_key: { default: 'Alt+Shift+F', mac: 'Alt+Shift+F' },
        description: 'Mark the next course full',
      },
    },
  },
});
