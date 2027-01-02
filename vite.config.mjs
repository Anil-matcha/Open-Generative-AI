// Builds the website's React interface for the Electron app.
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const from = (path) => fileURLToPath(new URL(path, import.meta.url));
const nextShim = (name) => ({ find: new RegExp(`^next/${name}(\\.js)?$`), replacement: from(`./src/desktop/next/${name === 'navigation' ? 'router.js' : `${name}.jsx`}`) });

// The packages ship prebuilt Tailwind stylesheets. In one bundle their plain
// utilities (.flex-col) would override the app's responsive ones (lg:flex-row),
// so put them in a cascade layer, which always loses to the app's own rules.
const layerPackageStyles = {
    name: 'layer-package-styles',
    enforce: 'pre',
    transform(code, id) {
        if (!/[\\/]packages[\\/].+[\\/]dist[\\/]tailwind\.css($|\?)/.test(id)) return null;
        return { code: `@layer vendor {\n${code}\n}`, map: null };
    },
};

export default defineConfig({
    base: '/',
    // The web components keep JSX in .js files.
    plugins: [layerPackageStyles, react({ include: /\.(js|jsx)$/ })],
    esbuild: { loader: 'jsx', include: /\.jsx?$/, exclude: [], jsx: 'automatic' },
    optimizeDeps: { esbuildOptions: { loader: { '.js': 'jsx' } } },
    resolve: {
        alias: [
            nextShim('navigation'),
            nextShim('link'),
            nextShim('image'),
            nextShim('dynamic'),
            { find: /^@\//, replacement: from('./') },
            // Same source aliases as jsconfig.json, which the web build follows.
            { find: /^ai-agent$/, replacement: from('./packages/Open-Poe-AI/packages/agents/src/index.js') },
            { find: /^workflow-builder$/, replacement: from('./packages/Vibe-Workflow/packages/workflow-builder/src/index.js') },
            { find: /^design-agent$/, replacement: from('./packages/Open-AI-Design-Agent/packages/design-agent/src/index.js') },
        ],
        dedupe: ['react', 'react-dom', 'axios'],
    },
    define: { 'process.env': {} },
    server: {
        proxy: {
            '/api': { target: 'https://api.muapi.ai', changeOrigin: true },
        },
    },
});
