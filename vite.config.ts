import { defineConfig } from 'vite';

export default defineConfig(({ command }) => ({
  // GitHub Pages proje sitesi /velespitlegends2/ altında duruyor.
  // Göreli base, hem bu alt yol hem yerel preview için asset yollarını doğru çözer.
  base: command === 'build' ? './' : '/',
  server: {
    host: true,
    port: 5173
  }
}));
