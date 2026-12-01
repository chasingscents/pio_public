import { AICIS_CATEGORIES, calculatePurchase, cleanIngredientName, cleanPurchaseCas, dateSortKey, validDecimal, validPurchaseDate } from "./purchases.js"

export const INGREDIENT_CACHE_KEY = "ingredientOrganiser.ingredients.v1"
const text = value => String(value ?? "").trim()
const nameKey = value => cleanIngredientName(text(value)).normalize("NFKC").toLowerCase().replace(/\s+/g, " ")
export const purchaseSupplierKey = value => text(value).normalize("NFKC").toLowerCase().replace(/\s+/g, " ")
export const purchaseCasValues = value => [...new Set((Array.isArray(value) ? value : [value]).map(value => cleanPurchaseCas(value)).filter(Boolean))]
const aliasValues = value => (Array.isArray(value) ? value : [value]).flatMap(value => text(value).split(/[;\n]/)).map(text).filter(Boolean)
const searchKey = value => text(value).normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()
export const savedPurchaseAicisCategory = value => AICIS_CATEGORIES.find(category => category.toLowerCase() === text(value).toLowerCase()) || ""

export function normaliseCatalogueIngredient(item) {
  const cas = Array.isArray(item?.cas) ? String(item.cas[0]) : String(item?.cas || "")
  const name = Array.isArray(item?.names) ? String(item.names[0] || "Unknown") : String(item?.name ?? item?.names?.[0] ?? "Unknown")
  return {
    ...item, key: String(item?.key || item?.id || `${cas}::${name}`), cas, name,
    concentration: item?.concentration ?? 100,
    allergenList: Array.isArray(item?.allergenList) ? item.allergenList : [],
    ifraList: Array.isArray(item?.ifraList) ? item.ifraList : [],
    items: Array.isArray(item?.items) ? item.items : []
  }
}

// Include catalogue fields so data-only updates replace stale browser data.
export function catalogueSignature(list) {
  const source = JSON.stringify(Array.isArray(list) ? list : [])
  let first = 0x811c9dc5
  let second = 0x9e3779b9
  for (let i = 0; i < source.length; i++) {
    const code = source.charCodeAt(i)
    first = Math.imul(first ^ code, 0x01000193)
    second = Math.imul(second ^ code, 0x85ebca6b)
  }
  return `catalogue-v2:${(first >>> 0).toString(16)}:${(second >>> 0).toString(16)}`
}

export function buildPurchaseCatalogueIndex(catalogue) {
  const byName = new Map(), byCas = new Map()
  const records = []
  const names = new Map()
  for (const ingredient of Array.isArray(catalogue) ? catalogue : []) {
    if (!ingredient || typeof ingredient !== "object") continue
    const name = text(ingredient.name || ingredient.names?.[0])
    if (!name) continue
    const aliases = [...new Set([name, ...aliasValues(ingredient.synonyms)])]
    const record = { ingredient, name, cas: purchaseCasValues(ingredient.cas), aliases }
    records.push(record)
    for (const alias of aliases) {
      const value = cleanIngredientName(text(alias)).trim()
      const key = nameKey(value)
      if (!key) continue
      if (!byName.has(key)) byName.set(key, [])
      if (!byName.get(key).includes(record)) byName.get(key).push(record)
    }
    // Show the catalogue name; aliases are searchable without hiding it behind
    // a browser-specific datalist label or creating thousands of alias options.
    const value = cleanIngredientName(name).trim()
    const canonicalKey = nameKey(value)
    if (!names.has(canonicalKey)) names.set(canonicalKey, { value, records: [] })
    names.get(canonicalKey).records.push(record)
    for (const cas of record.cas) {
      if (!byCas.has(cas)) byCas.set(cas, [])
      byCas.get(cas).push(record)
    }
  }
  return {
    byName, byCas, records,
    nameSuggestions: [...names.values()].map(({ value, records }) => ({
      value,
      label: [...new Set(records.map(record => [
        record.cas.join(", "), text(record.ingredient.supplier)
      ].filter(Boolean).join(" - ")).filter(Boolean))].join("; "),
      aliases: [...new Set(records.flatMap(record => record.aliases))]
    })).sort((a, b) => a.value.localeCompare(b.value)),
    casSuggestions: [...byCas].map(([value, records]) => ({ value, label: [...new Set(records.map(r => r.name))].join(", "), aliases: [...new Set(records.flatMap(record => record.aliases))] })).sort((a, b) => a.value.localeCompare(b.value))
  }
}

export function filterPurchaseSuggestions(suggestions, query, limit = 40) {
  const key = searchKey(query), compact = key.replace(/\s/g, ""), tokens = key.split(/\s+/).filter(Boolean)
  if (!key) return suggestions.slice(0, limit)
  const matches = []
  for (const option of suggestions) {
    const value = searchKey(option.value)
    const aliases = (option.aliases || []).map(searchKey)
    const haystack = searchKey([option.value, option.label, ...(option.aliases || [])].join(" "))
    if (!tokens.every(token => haystack.includes(token)) && !haystack.replace(/\s/g, "").includes(compact)) continue
    const score = value === key || aliases.includes(key) ? 0 : value.startsWith(key) || value.replace(/\s/g, "").startsWith(compact) ? 1 : 2
    matches.push({ option, score })
  }
  // Filter the complete catalogue before applying the display limit.
  return matches.sort((a, b) => a.score - b.score || a.option.value.localeCompare(b.option.value)).slice(0, limit).map(match => match.option)
}

export function completePurchaseCatalogueField(item, field, value, index, { supplier } = {}) {
  const result = { ...item }
  const preferSupplier = records => {
    const preferred = supplier === undefined ? [] : records.filter(record => purchaseSupplierKey(record.ingredient.supplier) === purchaseSupplierKey(supplier))
    return preferred.length ? preferred : records
  }
  let matches = []
  if (field === "ingredient") {
    const key = nameKey(value)
    const named = index.byName.get(key) || []
    const exact = named.filter(record => nameKey(record.name) === key)
    matches = preferSupplier(exact.length ? exact : named)
    const sameCas = matches.filter(record => record.cas.includes(cleanPurchaseCas(item.cas)))
    if (sameCas.length) matches = sameCas
    const cas = [...new Set(matches.flatMap(record => record.cas))]
    // A name shared by different stocks must not select an arbitrary CAS.
    if (cas.length === 1) result.cas = cas[0]
  } else if (field === "cas") {
    result.cas = cleanPurchaseCas(value)
    matches = preferSupplier(index.byCas.get(result.cas) || [])
    const sameName = new Set(index.byName.get(nameKey(item.ingredient)) || [])
    const matchingStock = matches.filter(record => sameName.has(record))
    if (matchingStock.length) matches = matchingStock
    const names = [...new Set(matches.map(record => record.name))]
    if (!text(item.ingredient) && names.length === 1) result.ingredient = cleanIngredientName(names[0]).trim()
  }
  const stockMatches = preferSupplier(matches)
  const specifications = new Map(stockMatches.map(record => {
    const concentration = record.ingredient.concentration ?? 100
    const solvent = text(record.ingredient.solvent)
    return [JSON.stringify([Number(concentration), purchaseSupplierKey(solvent)]), { concentration, solvent }]
  }))
  if (specifications.size === 1) {
    const stock = [...specifications.values()][0]
    if (validDecimal(stock.concentration) && Number(stock.concentration) <= 100) {
      result.concentration = Number(stock.concentration)
      result.solvent = stock.solvent
    }
  }
  const categories = [...new Set(stockMatches.map(record => savedPurchaseAicisCategory(record.ingredient.aicisCategory)).filter(Boolean))]
  if (categories.length === 1) result.aicisCategory = categories[0]
  return result
}

function matchesPurchaseSpecification(item, stock) {
  if (item?.concentration != null && text(item.concentration) && Number(item.concentration) !== Number(stock.concentration ?? 100)) return false
  if (Object.prototype.hasOwnProperty.call(item || {}, "solvent") && purchaseSupplierKey(item.solvent) !== purchaseSupplierKey(stock.solvent)) return false
  return true
}

function matchingPurchaseStocks(item, index, supplier = item?.supplier || "", { usePointers = true } = {}) {
  const sameSupplier = record => purchaseSupplierKey(record.ingredient.supplier) === purchaseSupplierKey(supplier)
  if (usePointers && (text(item?.ingredientId) || text(item?.ingredientKey))) {
    const id = text(item?.ingredientId), key = text(item?.ingredientKey)
    return (index.records || []).filter(record => sameSupplier(record) &&
      (id ? [record.ingredient.id, record.ingredient.key].map(text).includes(id) : text(record.ingredient.key) === key))
  }
  const name = nameKey(item?.ingredient || item?.name)
  const cas = purchaseCasValues(item?.cas)
  const candidates = name ? index.byName.get(name) || [] : []
  return [...new Set(candidates)].filter(record => sameSupplier(record) && matchesPurchaseSpecification(item, record.ingredient) &&
    (cas.length ? record.cas.some(value => cas.includes(value)) : !record.cas.length))
}

export function findPurchaseIngredient(item, index, supplier = item?.supplier || "", options) {
  const matches = matchingPurchaseStocks(item, index, supplier, options)
  return matches.length === 1 ? matches[0].ingredient : null
}

export function purchaseIngredientExists(item, index, supplier = item?.supplier || "") {
  return matchingPurchaseStocks(item, index, supplier).length > 0
}

export function purchaseIngredientNeedsMatch(item, index, supplier = item?.supplier || "") {
  if (item?.ingredientMatchDismissed === true) return false
  // An explicit empty reference records an unlinked purchase. Keep its review
  // actions available even when a name/CAS candidate is found later. Historical
  // orders without reference fields can still use the catalogue fallback.
  const hasReferenceFields = Object.hasOwn(item || {}, "ingredientId") || Object.hasOwn(item || {}, "ingredientKey")
  if (hasReferenceFields && !text(item?.ingredientId) && !text(item?.ingredientKey)) return true
  return !purchaseIngredientExists(item, index, supplier)
}

/** A reviewed purchase link uses the saved stock's identity and canonical name. */
export function linkPurchaseIngredient(item, ingredient, supplier) {
  return {
    ...item,
    ingredient: text(ingredient?.name || ingredient?.names?.[0]) || text(item?.ingredient),
    supplier: text(supplier),
    ingredientId: ingredient?.id ?? null,
    ingredientKey: text(ingredient?.key) || text(ingredient?.id) || null,
    ingredientMatchDismissed: false
  }
}

/** Index purchase dates once, with constant-time lookups for referenced stocks. */
export function buildPurchaseLastDates(orders, index) {
  const byReference = new Map(), byKey = new Map(), latest = new Map()
  const referenceKey = (reference, supplier) => JSON.stringify([purchaseSupplierKey(supplier), text(reference)])
  const add = (map, key, record) => { if (!map.has(key)) map.set(key, []); map.get(key).push(record) }
  for (const record of index.records || []) {
    const stock = record.ingredient
    for (const reference of new Set([stock.id, stock.key].map(text).filter(Boolean))) add(byReference, referenceKey(reference, stock.supplier), record)
    if (text(stock.key)) add(byKey, referenceKey(stock.key, stock.supplier), record)
  }
  for (const order of Array.isArray(orders) ? orders : []) {
    if (!validPurchaseDate(order?.purchaseDate)) continue
    const date = order.purchaseDate, sortKey = dateSortKey(date)
    for (const item of Array.isArray(order.items) ? order.items : []) {
      if (!item || typeof item !== 'object') continue
      const id = text(item.ingredientId), key = text(item.ingredientKey), supplier = item.supplier || order.supplier || ''
      let matches
      if (id) matches = byReference.get(referenceKey(id, supplier)) || []
      else if (key) matches = byKey.get(referenceKey(key, supplier)) || []
      // Explicit empty references are pending review, rather than confirmed links.
      else if (Object.hasOwn(item, 'ingredientId') || Object.hasOwn(item, 'ingredientKey')) continue
      else matches = matchingPurchaseStocks(item, index, supplier, { usePointers: false })
      if (matches.length !== 1) continue
      const stock = matches[0].ingredient, previous = latest.get(stock)
      if (!previous || sortKey > dateSortKey(previous)) latest.set(stock, date)
    }
  }
  return latest
}

export const purchaseUsesNameMatching = item => purchaseCasValues(item?.cas).includes("MIXTURE")

/** Offer matching name words for mixtures, or every stock with the same CAS. */
export function purchaseIngredientsForCas(item, index) {
  const compareStocks = (left, right) =>
    text(left.name || left.names?.[0]).localeCompare(text(right.name || right.names?.[0])) ||
    text(left.supplier).localeCompare(text(right.supplier)) || text(left.id ?? left.key).localeCompare(text(right.id ?? right.key))
  if (purchaseUsesNameMatching(item)) {
    const query = searchKey(item?.ingredient || item?.name)
    const words = [...new Set(query.split(/\s+/).filter(Boolean))]
    if (!words.length) return []
    return (index.records || []).map(record => {
      const name = searchKey(record.name)
      return { ingredient: record.ingredient, exact: name === query, score: words.filter(word => name.includes(word)).length }
    }).filter(match => match.score > 0)
      .sort((left, right) => Number(right.exact) - Number(left.exact) || right.score - left.score || compareStocks(left.ingredient, right.ingredient))
      .map(match => match.ingredient)
  }
  const records = new Set(purchaseCasValues(item?.cas).flatMap(cas => index.byCas.get(cas) || []))
  return [...records].map(record => record.ingredient).sort(compareStocks)
}

/** Capture an exact supplier stock when saving; editable rows may have changed supplier. */
export function capturePurchaseIngredient(item, index, supplier) {
  const stock = findPurchaseIngredient(item, index, supplier, { usePointers: false })
  return {
    ...item, supplier: text(supplier),
    ingredientId: stock?.id ?? null,
    ingredientKey: stock ? text(stock.key || stock.id) || null : null
  }
}

export function purchaseIngredientSeed(order, itemIndex) {
  const item = order?.items?.[itemIndex]
  if (!item) return null
  const totals = calculatePurchase(order.items, order.shippingCost, order.conversionRate, order.currency)
  return {
    name: text(item.ingredient), cas: purchaseCasValues(item.cas)[0] || "",
    supplier: text(order.supplier), quantity: Number(item.amount) || 0,
    ...(item.concentration == null ? {} : { concentration: Number(item.concentration) }),
    ...(item.solvent == null ? {} : { solvent: text(item.solvent) }),
    price: Number(totals.rows[itemIndex].adjustedAud.toFixed(6)), aicisCategory: item.aicisCategory
  }
}

export function hasPurchaseIngredientName(item) {
  return !!text(item?.ingredient)
}

export function isEmptyPurchaseRow(item) {
  return ["ingredient", "cas", "cost", "amount", "aicisCategory", "solvent"].every(field => !text(item?.[field])) &&
    (!text(item?.concentration) || Number(item.concentration) === 100)
}

export function missingPurchaseIngredients(order, catalogue) {
  const index = buildPurchaseCatalogueIndex(catalogue)
  const totals = calculatePurchase(order.items || [], order.shippingCost, order.conversionRate, order.currency)
  const missing = new Map()
  for (const [i, item] of (order.items || []).entries()) {
    if (isEmptyPurchaseRow(item) || !purchaseIngredientNeedsMatch(item, index, order.supplier)) continue
    const cas = purchaseCasValues(item.cas)[0] || ""
    const name = text(item.ingredient)
    const key = JSON.stringify([nameKey(name), cas, purchaseSupplierKey(order.supplier)])
    const entry = missing.get(key) || { key, name, cas, supplier: text(order.supplier), quantity: 0, price: 0, aicisCategory: item.aicisCategory }
    entry.quantity += Number(item.amount) || 0
    entry.price += totals.rows[i].adjustedAud
    missing.set(key, entry)
  }
  return [...missing.values()].map(entry => ({ ...entry, price: Number(entry.price.toFixed(6)) }))
}
