export default defineNuxtConfig({
  srcDir: '.',
  compatibilityDate: '2026-11-30',
  devtools: { enabled: false },
  css: ['vuetify/styles', '@mdi/font/css/materialdesignicons.css'],
  build: { transpile: ['vuetify'] },
  vite: { ssr: { noExternal: ['vuetify'] } }
})
