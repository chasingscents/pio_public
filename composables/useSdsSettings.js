import { onMounted } from "vue"
import { useNuxtApp, useState } from "#app"
import rawSds from "@/assets/data/sds.json"
import { normaliseSdsSettings } from "@/utils/sdsSettings.js"

export function useSdsSettings() {
  const app = useNuxtApp()
  const sdsSettings = useState("ingredientOrganiser.sdsSettings", () => normaliseSdsSettings(rawSds))
  const loaded = useState("ingredientOrganiser.sdsSettings.loaded", () => false)
  const loading = useState("ingredientOrganiser.sdsSettings.loading", () => false)
  const loadError = useState("ingredientOrganiser.sdsSettings.loadError", () => "")

  async function loadSdsSettings() {
    if (typeof window === "undefined" || loaded.value) return sdsSettings.value
    if (app._sdsSettingsRequest) return app._sdsSettingsRequest
    loading.value = true
    app._sdsSettingsRequest = (async () => {
      try {
        const data = await $fetch("/api/sds-settings")
        sdsSettings.value = normaliseSdsSettings(data)
        loadError.value = ""
      } catch {
        // The bundled JSON also works when the app is served statically.
        loadError.value = "The latest SDS defaults could not be loaded. Using the bundled sds.json data."
      } finally {
        loaded.value = true
        loading.value = false
        app._sdsSettingsRequest = null
      }
      return sdsSettings.value
    })()
    return app._sdsSettingsRequest
  }

  async function saveSdsSettings(value) {
    await loadSdsSettings()
    const next = normaliseSdsSettings(value)
    const result = await $fetch("/api/settings-data", { method: "POST", body: { file: "sds", data: next } })
    if (!result?.ok) throw new Error("The server did not save SDS defaults.")
    sdsSettings.value = normaliseSdsSettings(result.data || next)
    loaded.value = true
    loadError.value = ""
    return sdsSettings.value
  }

  onMounted(loadSdsSettings)
  return { sdsSettings, loaded, loading, loadError, loadSdsSettings, saveSdsSettings }
}
