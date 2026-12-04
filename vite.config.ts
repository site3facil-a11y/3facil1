import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, type PluginOption } from 'vite';

export default defineConfig(async () => {
  const plugins: PluginOption[] = [react(), tailwindcss()];

  if (process.env.ANALYZE === 'true') {
    const { visualizer } = await import('rollup-plugin-visualizer');
    plugins.push(
      visualizer({
        open: false,
        filename: 'dist/stats.html',
        gzipSize: true,
        brotliSize: true,
      }) as PluginOption
    );
  }

  return {
    plugins,
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    build: {
      chunkSizeWarningLimit: 520,
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (
              id.includes('node_modules/react/') ||
              id.includes('node_modules/react-dom/') ||
              id.includes('node_modules/scheduler/')
            ) {
              return 'vendor-react';
            }
            if (id.includes('node_modules/lucide-react/')) {
              return 'vendor-icons';
            }
            if (
              id.includes('vite/preload-helper') ||
              id.includes('commonjsHelpers') ||
              id.includes('src/context/') ||
              id.includes('src/services/') ||
              id.includes('src/utils/') ||
              id.includes('src/data/platformDefaults') ||
              id.includes('src/components/common/') ||
              id.includes('src/components/layout/')
            ) {
              return 'app-core';
            }
            if (id.includes('src/components/admin/MasterPlatformManager')) {
              return 'panel-master';
            }
            if (id.includes('src/components/admin/AdminDashboard')) {
              return 'panel-admin';
            }
            if (id.includes('src/components/admin/CRMKanban')) {
              return 'panel-crm';
            }
            if (id.includes('src/components/admin/ItemFormModal')) {
              return 'modal-item-form';
            }
            if (id.includes('src/components/admin/StoreCreatorModal')) {
              return 'modal-store-creator';
            }
            if (id.includes('src/components/admin/InstagramPostModal')) {
              return 'modal-instagram-post';
            }
            if (id.includes('src/components/public/EmailProposalModal')) {
              return 'modal-email-proposal';
            }
            if (id.includes('src/components/public/ItemDetailModal')) {
              return 'modal-item-detail';
            }
            if (id.includes('src/components/public/CartDrawer')) {
              return 'modal-cart-drawer';
            }
            if (id.includes('src/components/admin/StoreSettingsModal')) {
              return 'modal-store-settings';
            }
            if (
              id.includes('src/components/auth/LoginModal') ||
              id.includes('src/components/auth/ResetPasswordModal')
            ) {
              return 'modal-auth';
            }
            return undefined;
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
