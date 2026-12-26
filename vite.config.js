import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      output: {
        manualChunks: {
          firebase: ['firebase/app', 'firebase/auth', 'firebase/firestore'],
          react: ['react', 'react-dom'],
          media: ['jsqr', 'qrcode', 'lucide-react'],
          engines: ['./src/lib/automation.js', './src/lib/aiAgent.js', './src/lib/proTools.js', './src/lib/rbac.js'],
          portal: ['./src/components/MemberPortalView.jsx', './src/components/AuthGateView.jsx']
        }
      }
    }
  },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://127.0.0.1:8080'
    }
  }
});
