import { resolveIngredientReference } from "./ingredientReferences.js"

const text = value => String(value ?? "").trim()
const positive = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0
const fraction = value => value == null || text(value) === "" || !Number.isFinite(Number(value))
  ? 1 : Math.max(0, Math.min(1, Number(value) / 100))
const casText = value => (Array.isArray(value) ? value : [value]).map(text).filter(Boolean).join(", ")
const nameOf = row => text(row?.name || (Array.isArray(row?.names) ? row.names[0] : row?.names)) || "Ingredient"
const isAccord = row => [row?.kind, row?.type, ...(Array.isArray(row?.cas) ? row.cas : [row?.cas])]
  .some(value => text(value).toLowerCase() === "accord") || !!row?.accordId || !!row?.accord
export const timelineHours = Object.freeze(Array.from({ length: 11 }, (_, index) => index * 2))

function scentFamilies(value) {
  const values = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[,;]/) : []
  const families = new Map()
  for (const value of values) {
    if (typeof value !== "string") continue
    const family = value.trim().replace(/\s+/g, " ")
    const key = family.toLowerCase()
    if (key && !families.has(key)) families.set(key, { key, family })
  }
  return families.size ? [...families.values()] : [{ key: "uncategorised", family: "Uncategorised" }]
}

function rating(value) {
  if (value == null || typeof value === "boolean" || text(value) === "") return null
  const number = Number(value)
  return Number.isInteger(number) && number >= 0 && number <= 11 ? number : null
}

function hours(value) {
  if (value == null || typeof value === "boolean" || text(value) === "") return null
  const number = Number(value)
  return Number.isFinite(number) && number > 0 ? number : null
}

function colourFor(identity) {
  let hash = 0
  for (const character of identity) hash = (Math.imul(hash, 31) + character.charCodeAt(0)) | 0
  return `hsl(${((hash % 360) + 360) % 360}, 62%, 48%)`
}

/** Weighted strength index; linear tenacity decay is an optional visual estimate. */
export function buildStrengthTimeline(items, { ingredientMap = {}, accordMap = {}, estimateDecay = true } = {}) {
  const rows = Array.isArray(items) ? items : []
  const totalGrams = rows.reduce((sum, row) => sum + positive(row?.gramsAdded), 0)
  const ingredients = new Map()
  const visiting = new Set()
  const issues = new Set()

  function resolveAccord(row) {
    if (row.accord && typeof row.accord === "object") return row.accord
    const aliases = [row.accordId, row.key, row.id, row.name].map(text).filter(Boolean)
    for (const value of aliases) {
      if (value != null && accordMap[text(value)]) return accordMap[text(value)]
    }
    return Object.values(accordMap).find(accord =>
      [accord?.id, accord?.key, accord?.name].some(value => aliases.includes(text(value)))) || null
  }

  function visit(row, grams, sourceRowIndex) {
    if (!row || typeof row !== "object") return
    const baseGrams = grams * fraction(row.dilution)
    if (isAccord(row)) {
      const accord = resolveAccord(row)
      if (!accord || visiting.has(accord)) {
        issues.add(`${nameOf(row)}: ${accord ? 'circular accord reference' : 'accord composition unavailable'}.`)
        return
      }
      const children = Array.isArray(accord.items) ? accord.items : []
      const childGrams = children.reduce((sum, child) => sum + positive(child?.gramsAdded), 0)
      if (!children.length || childGrams <= 0) issues.add(`${nameOf(accord)}: no ingredient amounts in the accord.`)
      visiting.add(accord)
      for (const child of children) visit(child, childGrams > 0 ? baseGrams * positive(child?.gramsAdded) / childGrams : 0, sourceRowIndex)
      visiting.delete(accord)
      return
    }

    const stock = resolveIngredientReference(row, ingredientMap) || row
    // Odourless stock still belongs in totalGrams, but has no scent contribution.
    if (rating(stock.strength) === 0) return
    const name = nameOf(stock)
    const supplier = text(stock.supplier ?? row.supplier)
    const cas = casText(stock.cas ?? row.cas)
    const identity = text(stock.key) ? `key:${text(stock.key)}`
      : stock !== row && text(stock.id) ? `id:${text(stock.id)}`
      : JSON.stringify([name.toLowerCase(), cas, supplier.toLowerCase()])
    const entry = ingredients.get(identity) || {
      id: identity, name, supplier, cas,
      strength: rating(stock.strength), tenacity: hours(stock.tenacity), grams: 0,
      scentFamilies: scentFamilies(stock.scentFamily ?? row.scentFamily),
      sourceRowIndices: new Set(),
      colour: colourFor(identity)
    }
    const effectiveGrams = baseGrams * fraction(stock.concentration)
    entry.grams += effectiveGrams
    if (effectiveGrams > 0) entry.sourceRowIndices.add(sourceRowIndex)
    ingredients.set(identity, entry)
  }

  for (const [index, row] of rows.entries()) visit(row, positive(row?.gramsAdded), index)
  const series = [...ingredients.values()].map(ingredient => {
    const share = totalGrams > 0 ? ingredient.grams / totalGrams : 0
    const initial = ingredient.strength == null ? null : ingredient.strength * share
    const missingTenacity = ingredient.tenacity == null
    // Missing tenacity supports an initial value only; do not invent its duration.
    const times = missingTenacity ? [0] : timelineHours
    const points = initial == null ? [] : times.map(time => ({
      time,
      value: initial * (missingTenacity ? 1 : estimateDecay
        ? Math.max(0, 1 - time / ingredient.tenacity)
        : time < ingredient.tenacity ? 1 : 0)
    }))
    return { ...ingredient, sourceRowIndices: [...ingredient.sourceRowIndices], share, percent: share * 100, initial, missingTenacity, points }
  }).sort((a, b) => (b.initial ?? -1) - (a.initial ?? -1) || a.name.localeCompare(b.name, "en") || a.supplier.localeCompare(b.supplier, "en"))

  return { totalGrams, series, durationHours: 20, issues: [...issues] }
}

/** Keep five families by initial weighted strength; all remaining influence stays in Other. */
export function buildHourlyScentStacks(series, hiddenFamilies = new Set()) {
  const families = new Map()
  for (const ingredient of series) {
    for (const membership of ingredient.scentFamilies) {
      const family = families.get(membership.key) || { ...membership, initial: 0, hasRating: false }
      family.hasRating ||= ingredient.strength != null
      family.initial += (ingredient.initial ?? 0) / ingredient.scentFamilies.length
      families.set(family.key, family)
    }
  }
  const prominent = [...families.values()].filter(family => family.initial > 0 && family.key !== "other")
    .sort((a, b) => b.initial - a.initial || a.family.localeCompare(b.family, "en")).slice(0, 5)
  const topKeys = new Set(prominent.map(family => family.key))
  const remaining = [...families.values()].filter(family => family.initial > 0 && !topKeys.has(family.key))
  const displayFamilies = remaining.length ? [...prominent, {
    key: "other", family: "Other", hasRating: true,
    initial: remaining.reduce((sum, family) => sum + family.initial, 0),
    members: remaining.map(family => family.family).sort((a, b) => a.localeCompare(b, "en"))
  }] : prominent
  const hours = new Map(timelineHours.map(hour => [hour, new Map()]))
  for (const ingredient of series) {
    for (const point of ingredient.points) {
      if (point.value <= 0) continue
      const contributions = hours.get(point.time)
      if (!contributions) continue
      const value = point.value / ingredient.scentFamilies.length
      for (const membership of ingredient.scentFamilies) {
        const key = topKeys.has(membership.key) ? membership.key : "other"
        if (hiddenFamilies.has(key)) continue
        const family = contributions.get(key) || {
          key, family: key === "other" ? "Other" : membership.family, value: 0, ingredients: new Map()
        }
        family.value += value
        const contributor = family.ingredients.get(ingredient.id) || {
          id: ingredient.id, name: ingredient.name, supplier: ingredient.supplier,
          sourceRowIndices: ingredient.sourceRowIndices, value: 0, families: new Set()
        }
        contributor.value += value
        contributor.families.add(membership.family)
        family.ingredients.set(ingredient.id, contributor)
        contributions.set(key, family)
      }
    }
  }
  const stacks = [...hours].map(([hour, contributions]) => {
    let total = 0
    const segments = [...contributions.values()]
      .sort((a, b) => a.key === "other" ? -1 : b.key === "other" ? 1 : a.value - b.value || a.family.localeCompare(b.family, "en"))
      .map(family => {
        const bottom = total
        total += family.value
        const ingredients = [...family.ingredients.values()].map(ingredient => ({ ...ingredient, families: [...ingredient.families] }))
          .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name, "en"))
        const rowIndices = [...new Set(ingredients.flatMap(ingredient => ingredient.sourceRowIndices))]
        return { ...family, ingredients, rowIndices, bottom, top: total }
      })
    return { hour, total, segments }
  })
  return { families: displayFamilies, stacks }
}
