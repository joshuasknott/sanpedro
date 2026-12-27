import { defineConfig } from 'vite'

export default defineConfig({
  base: './',
  optimizeDeps: {
    include: [
      'three',
      'three/addons/libs/fflate.module.js',
      'three/addons/postprocessing/Pass.js',
      'three/addons/utils/BufferGeometryUtils.js',
    ],
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 650,
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'three-core', test: /three\.core\.js/ },
            { name: 'three-webgl', test: /three\.module\.js/ },
            {
              name: 'survey',
              test: /src[\\/](?:trees|estates|roads|golf|groundcover)[\\/](?:survey|fronts|canopy)\.ts/,
            },
            { name: 'vehicles', test: /src[\\/](?:car|pilot|cockpit|gloves|walker)[\\/]/ },
            {
              name: 'architecture',
              test: /src[\\/](?:landmarks|sanluis|ingenio|centro|pueblo|heritage|fabrica|villas|beachfront|litoral)[\\/]/,
            },
            { name: 'inflate', test: /fflate\.module\.js/ },
          ],
        },
      },
    },
  },
})
