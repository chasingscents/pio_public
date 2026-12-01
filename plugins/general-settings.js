import { useGeneralSettings } from '~/composables/useGeneralSettings.js'

// Load before rendering so currency and AICIS visibility agree during hydration.
export default defineNuxtPlugin(async () => {
  await useGeneralSettings().loadGeneralSettings()
})
