// @ts-check
import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import babel from '@rolldown/plugin-babel';

// https://astro.build/config
export default defineConfig({
  integrations: [react()],
  vite: {
    plugins: [reactSignals()],
  },
});

function reactSignals() {
  return babel({
    plugins: ['module:@preact/signals-react-transform'],
  });
}
