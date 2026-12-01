// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import Icons from 'unplugin-icons/vite';

// https://astro.build/config
export default defineConfig({
  site: 'https://noy4.github.io',
  base: '/learn',
  integrations: [react()],
  vite: {
    plugins: [
      tailwindcss(),
      reactSignals(),
      // unplugin-icons
      Icons({ compiler: 'jsx', jsx: 'react' }),
    ],
  },
});

function reactSignals() {
  return babel({
    plugins: ['module:@preact/signals-react-transform'],
  });
}
