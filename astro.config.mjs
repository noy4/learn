// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import Icons from 'unplugin-icons/vite';

// https://astro.build/config
export default defineConfig({
  integrations: [react()],
  vite: {
    plugins: [
      tailwindcss(),
      reactSignals(),
      // unplugin-icons
      Icons({ compiler: 'jsx', jsx: 'react' }),
      Icons({ compiler: 'astro' }),
    ],
  },
});

function reactSignals() {
  return babel({
    plugins: ['module:@preact/signals-react-transform'],
  });
}
