
import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true, // This allows the server to be accessible on your local network
    port: 5173
  },
  define: {
    // This bridges the build-time environment variable to the client-side code
    'process.env.API_KEY': JSON.stringify(process.env.API_KEY)
  }
});
