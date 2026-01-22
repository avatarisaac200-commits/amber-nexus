
import { defineConfig } from 'vite';

export default defineConfig({
  server: {
    host: true, // This allows the server to be accessible on your local network (for phone testing)
    port: 5173
  }
});
