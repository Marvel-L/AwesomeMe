import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    lib: {
      entry: {
        'studio-image-paste': 'src/studio/image-paste.ts',
        'reader-timeline': 'src/visuals/timeline.ts',
      },
      formats: ['es'],
      fileName: (_format, entry) => `${entry}.js`,
    },
  },
})
