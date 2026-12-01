import { resolveIngredientReference } from "@/utils/ingredientReferences.js"
import { matchedDilutantComposition, resolveMatchedDilutantIngredient } from "@/composables/useDilutants.js"

const text = value => String(value ?? "").trim()
const normalise = value => text(value).toLowerCase()
const casValues = value => (Array.isArray(value) ? value : [value]).map(text).filter(Boolean)
const number = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback
const positive = value => Math.max(0, number(value))
const fraction = value => value == null || text(value) === "" ? 1 : Math.max(0, Math.min(1, number(value, 100) / 100))
const ethanolNames = new Set(["etoh", "ethanol", "alcohol", "alcohol denat", "alcohol denat.", "denatured alcohol", "perfume alcohol"])
const carrierCas = new Set(["64-17-5", "7732-18-5", "25265-71-8", "110-27-0", "120-51-4", "77-93-0"])
const carrierNames = new Set([...ethanolNames, "water", "aqua", "h2o", "dpg", "dipropylene glycol", "ipm", "isopropyl myristate", "bb", "benzyl benzoate", "tec", "triethyl citrate"])

function stockIdentity(stock) {
  return text(stock?.key) ? "key:" + text(stock.key) : text(stock?.id) ? "id:" + text(stock.id) : stock
}

function isAccord(row) {
  return [row?.kind, row?.type].some(value => normalise(value) === "accord") ||
    casValues(row?.cas).some(value => normalise(value) === "accord") || !!row?.accordId || !!row?.accord
}

/** Count carriers regardless of whether they are separate rows, stock solvents or inside accords. */
export function calculateRecipeComposition({ items = [], ingredientMap = {}, accordMap = {}, dilutants = [] } = {}) {
  const settings = Array.isArray(dilutants) ? dilutants : []
  const matchedCarriers = new Set()
  const unmatchedCarrierNames = new Set()
  for (const setting of settings) {
    if (normalise(setting?.code) === "other") continue
    const stock = resolveMatchedDilutantIngredient(setting?.code, ingredientMap, settings)
    if (stock) matchedCarriers.add(stockIdentity(stock))
    else for (const value of [setting?.code, setting?.label, setting?.ingredientName]) {
      if (text(value)) unmatchedCarrierNames.add(normalise(value))
    }
  }

  function isCarrier(stock, row) {
    if (text(row?.dilutantCode) || matchedCarriers.has(stockIdentity(stock))) return true
    if (casValues(stock?.cas).some(cas => carrierCas.has(cas))) return true
    return [stock?.name, row?.name, ...casValues(stock?.cas)].some(value =>
      carrierNames.has(normalise(value)) || unmatchedCarrierNames.has(normalise(value)))
  }

  // Keep the existing ethanol-stock convention. AllergenSummary separately
  // applies the stock's Alcohol Denat. / Aqua composition percentages.
  function ethanolFraction(code) {
    const matched = matchedDilutantComposition(code, ingredientMap, settings)
    return matched ? matched.ethanol : ethanolNames.has(normalise(code)) ? 1 : 0
  }

  function resolveAccord(row) {
    if (row?.accord && typeof row.accord === "object") return row.accord
    const aliases = [row?.accordId, row?.key, row?.id, row?.name].map(text).filter(Boolean)
    for (const alias of aliases) if (accordMap[alias]) return accordMap[alias]
    return Object.values(accordMap).find(accord =>
      [accord?.id, accord?.key, accord?.name].some(value => aliases.includes(text(value)))) || null
  }

  const totals = { totalGrams: 0, totalIngredientGrams: 0, totalDilutantGrams: 0, etohGrams: 0, unresolvedGrams: 0 }
  const stockCache = new Map()
  function resolveStock(row) {
    if (stockCache.has(row)) return stockCache.get(row)
    const key = text(row?.key)
    const pointed = key && ingredientMap[key]
    const stock = pointed && !isAccord(pointed) && [pointed.key, pointed.id].some(value => text(value) === key)
      ? pointed : resolveIngredientReference(row, ingredientMap) || row
    stockCache.set(row, stock)
    return stock
  }
  function accumulate(row, scale = 1, visiting = new Set()) {
    const grams = positive(row?.gramsAdded) * scale
    if (grams <= 0) return
    const baseGrams = grams * fraction(row?.dilution)
    const addedDilutantGrams = grams - baseGrams
    const code = normalise(row?.dilutant) === "other" ? row?.customDilutant : row?.dilutant
    totals.totalDilutantGrams += addedDilutantGrams
    totals.etohGrams += addedDilutantGrams * ethanolFraction(code)

    if (isAccord(row)) {
      const accord = resolveAccord(row)
      const children = Array.isArray(accord?.items) ? accord.items : []
      const childGrams = children.reduce((sum, child) => sum + positive(child?.gramsAdded), 0)
      if (!accord || visiting.has(accord) || childGrams <= 0) {
        totals.unresolvedGrams += baseGrams
        return
      }
      visiting.add(accord)
      for (const child of children) accumulate(child, baseGrams / childGrams, visiting)
      visiting.delete(accord)
      return
    }

    const stock = resolveStock(row)
    const concentration = fraction(stock?.concentration)
    const solventGrams = baseGrams * (1 - concentration)
    if (isCarrier(stock, row)) totals.totalDilutantGrams += baseGrams
    else {
      totals.totalIngredientGrams += baseGrams * concentration
      totals.totalDilutantGrams += solventGrams
    }

    const ethanolStock = casValues(stock?.cas).includes("64-17-5") ||
      ethanolNames.has(normalise(stock?.name)) || ethanolNames.has(normalise(row?.dilutantCode))
    totals.etohGrams += (ethanolStock ? baseGrams * concentration : 0) + solventGrams * ethanolFraction(stock?.solvent)
  }

  for (const row of Array.isArray(items) ? items : []) {
    totals.totalGrams += positive(row?.gramsAdded)
    accumulate(row)
  }
  const percent = grams => totals.totalGrams > 0 ? grams / totals.totalGrams * 100 : 0
  return {
    ...totals,
    totalConcentrationPercent: percent(totals.totalIngredientGrams),
    totalDilutantsPercent: percent(totals.totalDilutantGrams),
    totalEtohPercent: percent(totals.etohGrams)
  }
}
