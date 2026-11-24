import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    // Escucha en todas las interfaces para poder abrir el sistema desde otros
    // dispositivos de la misma red (celular, tablet, otra PC).
    host: true,
    port: 5173,
    strictPort: true,
    proxy: {
      '/api': 'http://127.0.0.1:4000',
    },
  },
});
