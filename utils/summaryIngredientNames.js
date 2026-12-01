const text = value => String(value ?? "").trim()
const casValues = value => (Array.isArray(value) ? value : [value]).map(text).filter(Boolean)

function isAccord(stock) {
  return [stock?.type, stock?.kind].some(value => text(value).toLowerCase() === "accord") ||
    casValues(stock?.cas).includes("ACCORD")
}

function sourceIdentity(source) {
  let key = source?.key
  for (let depth = 0; depth < 8 && typeof key === "string"; depth++) {
    try {
      const parts = JSON.parse(key)
      if (!Array.isArray(parts)) return ""
      if (parts.length === 4) return text(parts[1])
      key = parts[0]
    } catch { return "" }
  }
  return ""
}

/** Resolve display names without replacing selected stocks with unused same-CAS alternatives. */
export function createSummaryIngredientNameLookup(ingredientMap = {}) {
  const byAlias = new Map()
  const byCas = new Map()
  const seen = new Set()
  for (const [lookupKey, stock] of Object.entries(ingredientMap || {})) {
    if (!stock || isAccord(stock)) continue
    const cases = casValues(stock.cas)
    const aliases = [stock.key, stock.id, ...(!cases.includes(lookupKey) ? [lookupKey] : [])].map(text).filter(Boolean)
    for (const alias of aliases) byAlias.set(alias, stock)
    const identity = text(stock.key) ? "key:" + text(stock.key) : text(stock.id) ? "id:" + text(stock.id) : stock
    if (seen.has(identity)) continue
    seen.add(identity)
    for (const cas of cases) {
      if (!byCas.has(cas)) byCas.set(cas, [])
      byCas.get(cas).push(stock)
    }
  }

  return row => {
    const cases = new Set([
      ...casValues(row?.cas), ...casValues(row?.casList),
      ...(row?.breakdown || []).flatMap(component => casValues(component?.cas))
    ])
    const selectedNames = new Set()
    for (const source of row?.sources || []) {
      const stock = byAlias.get(sourceIdentity(source))
      if (stock && casValues(stock.cas).some(cas => cases.has(cas)) && text(stock.name)) selectedNames.add(text(stock.name))
    }
    if (selectedNames.size) return [...selectedNames].join("; ")

    const catalogueNames = new Set()
    for (const cas of cases) {
      const candidates = byCas.get(cas) || []
      if (candidates.length === 1 && text(candidates[0].name)) catalogueNames.add(text(candidates[0].name))
    }
    return [...catalogueNames].join("; ") || text(row?.name) || "-"
  }
}
