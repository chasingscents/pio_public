import { nextTick, shallowRef, watch } from "vue"
import { useNuxtApp, useState } from "#app"
import rawIngredients from "~/assets/data/ingredients.json"
import { INGREDIENT_CACHE_KEY, catalogueSignature, normaliseCatalogueIngredient } from "~/utils/purchaseCatalogue.js"

export function usePurchaseCatalogue() {
  const ingredients = useState("ingredientOrganiser.ingredients.memory.v1", () => shallowRef([]))
  const ready = useState("ingredientOrganiser.ingredients.ready.v1", () => false)
  const loading = useState("ingredientOrganiser.ingredients.loading.v1", () => false)
  const signature = useState("ingredientOrganiser.ingredients.signature.v1", () => "")
  const nuxtApp = useNuxtApp()

  async function loadCatalogue() {
    if (loading.value) await new Promise(resolve => {
      const stop = watch(loading, busy => { if (!busy) { stop(); resolve() } })
    })
    const sourceChanged = ready.value && nuxtApp._ingredientOrganiserRawIngredients !== rawIngredients
    if (ready.value && !sourceChanged) return
    loading.value = true
    ready.value = false
    try {
      await nextTick()
      signature.value = catalogueSignature(rawIngredients)
      let source = Array.isArray(rawIngredients) ? rawIngredients : []
      if (typeof window !== "undefined") {
        try {
          if (sourceChanged) window.localStorage.removeItem(INGREDIENT_CACHE_KEY)
          const cached = JSON.parse(window.localStorage.getItem(INGREDIENT_CACHE_KEY) || "null")
          if (cached?.baseSignature === signature.value && Array.isArray(cached.items)) source = cached.items
        } catch { /* The bundled catalogue remains available when browser storage is unavailable. */ }
      }
      ingredients.value = source.map(normaliseCatalogueIngredient)
      nuxtApp._ingredientOrganiserRawIngredients = rawIngredients
      ready.value = true
    } finally { loading.value = false }
  }

  function addSavedIngredient(ingredient) {
    const saved = normaliseCatalogueIngredient(ingredient)
    const id = String(saved.id ?? saved.key)
    const existing = ingredients.value.findIndex(item => String(item.id ?? item.key) === id)
    ingredients.value = existing < 0 ? [...ingredients.value, saved] : ingredients.value.map((item, i) => i === existing ? saved : item)
    if (typeof window !== "undefined") {
      try { window.localStorage.setItem(INGREDIENT_CACHE_KEY, JSON.stringify({ baseSignature: signature.value, items: ingredients.value })) }
      catch { /* The modal has already confirmed the server save. */ }
    }
  }

  return { ingredients, ready, loadCatalogue, addSavedIngredient }
}
