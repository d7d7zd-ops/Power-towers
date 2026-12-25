import { defineConfig } from 'vite';
// 打成一个自包含 HTML：可离线、可直接丢进 WebView
const inline = { name: 'inline', enforce: 'post', generateBundle(_, b) { const h = b['index.html']; if (!h) return; let s = h.source;
  for (const [k, f] of Object.entries(b)) { if (f.type === 'chunk') { s = s.replace(new RegExp(`<script[^>]*${k}[^>]*></script>`), ''); s = s.replace('</body>', () => `<script type="module">${f.code.replace(/<\/script/g, '<\\/script')}</script>\n</body>`); delete b[k]; } else if (k.endsWith('.css')) { s = s.replace(new RegExp(`<link[^>]*${k}[^>]*>`), () => `<style>${f.source}</style>`); delete b[k]; } } h.source = s; } };
export default defineConfig({ base: './', build: { target: 'es2020', assetsInlineLimit: 1e8, cssCodeSplit: false, modulePreload: false, chunkSizeWarningLimit: 2000 }, plugins: [inline] });
