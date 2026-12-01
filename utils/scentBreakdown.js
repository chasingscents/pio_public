import { resolveIngredientReference } from "./ingredientReferences.js"

const text = value => String(value ?? "").trim()
const positive = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0
const fraction = value => value == null || text(value) === "" || !Number.isFinite(Number(value))
  ? 1 : Math.max(0, Math.min(1, Number(value) / 100))
const isOdourless = value => value != null && typeof value !== "boolean" && text(value) !== "" && Number(value) === 0

function isAccord(row) {
  return [row?.kind, row?.type, ...(Array.isArray(row?.cas) ? row.cas : [row?.cas])]
    .some(value => text(value).toLowerCase() === "accord") || !!row?.accordId || !!row?.accord
}

/** Count each occurrence per family; optionally sum effective grams, including nested accords. */
export function buildScentBreakdown(items, { ingredientMap = {}, accordMap = {}, includeRowIndices = false, includeGrams = false } = {}) {
  const counts = new Map()
  const path = new Set()

  function countFamilies(source, rowIndex, grams) {
    const value = source?.scentFamily
    const families = Array.isArray(value) ? value : typeof value === "string" ? value.split(/[,;]/) : []
    const seen = new Set()
    for (const value of families) {
      if (typeof value !== "string") continue
      const family = value.trim().replace(/\s+/g, " ")
      const key = family.toLowerCase()
      if (!key || seen.has(key)) continue
      seen.add(key)
      const entry = counts.get(key) || { family, count: 0 }
      entry.count++
      if (includeGrams) entry.grams = (entry.grams || 0) + grams
      if (includeRowIndices) {
        entry.rowIndices ||= new Set()
        entry.rowIndices.add(rowIndex)
      }
      counts.set(key, entry)
    }
  }

  function visit(rows, sourceRowIndex = null, allocatedGrams = null) {
    const entries = Array.isArray(rows) ? rows : []
    const total = includeGrams && allocatedGrams != null
      ? entries.reduce((sum, row) => sum + positive(row?.gramsAdded), 0) : 0
    for (const [index, row] of entries.entries()) {
      const rowIndex = sourceRowIndex ?? index
      if (!row || typeof row !== "object") continue
      const grams = includeGrams ? (allocatedGrams == null ? positive(row.gramsAdded)
        : total > 0 ? allocatedGrams * positive(row.gramsAdded) / total : 0) * fraction(row.dilution) : 0
      if (isAccord(row)) {
        const accord = row.accord && typeof row.accord === "object"
          ? row.accord
          : accordMap[text(row.accordId)] || row
        if (path.has(accord)) continue
        if (Array.isArray(accord.items) && accord.items.length) {
          path.add(accord)
          visit(accord.items, rowIndex, grams)
          path.delete(accord)
        } else if (!isOdourless(accord.strength ?? row.strength)) {
          countFamilies(accord.scentFamily != null ? accord : row, rowIndex, includeGrams ? grams * fraction(accord.concentration) : 0)
        }
      } else {
        const ingredient = resolveIngredientReference(row, ingredientMap)
        if (isOdourless((ingredient || row).strength)) continue
        countFamilies(ingredient?.scentFamily != null ? ingredient : row, rowIndex, includeGrams ? grams * fraction(ingredient?.concentration ?? row.concentration) : 0)
      }
    }
  }

  visit(items)
  return [...counts.values()].map(row => includeRowIndices ? { ...row, rowIndices: [...row.rowIndices] } : row)
    .sort((a, b) => (includeGrams ? b.grams - a.grams : 0) || b.count - a.count || a.family.localeCompare(b.family, "en"))
}
