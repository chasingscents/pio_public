import { resolveIngredientReference } from './ingredientReferences.js'
import { buildPurchaseCatalogueIndex, findPurchaseIngredient } from './purchaseCatalogue.js'
import { dateSortKey, validDecimal, validPurchaseDate } from './purchases.js'

const text = value => String(value ?? '').trim()
const norm = value => text(value).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ')
const casList = value => [...new Set((Array.isArray(value) ? value : [value]).map(text).filter(Boolean))]
const positive = value => Number.isFinite(Number(value)) ? Math.max(0, Number(value)) : 0
const isAccord = row => [row?.kind, row?.type, ...casList(row?.cas)].some(value => norm(value) === 'accord') || !!row?.accordId || !!row?.accord
export const BATCH_STORAGE_KEY = 'ingredientOrganiser.purchases.batches.v1'
export const BATCH_TRACKING_STORAGE_KEY = 'ingredientOrganiser.purchases.batchTracking.v1'
export const validBatchNumber = value => value == null || typeof value === 'string' && value.trim().length <= 120 && !/[\u0000-\u001f\u007f]/.test(value)
export const batchDateIncluded = (date, start) => !start || validPurchaseDate(date) && dateSortKey(date) >= dateSortKey(start)
export const batchUsageSignature = rows => JSON.stringify(rows.map(row => [row.identity, row.grams]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
export const batchStockBalanceSignature = (rows = []) => JSON.stringify(rows.map(row => [row.identity, Number(row.availableGrams), Number(row.expectedAvailableGrams)]).sort((a, b) => a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
export const accordIdentity = accord => text(accord?.id ?? accord?.key) || text(accord?.name)
export const stockIdentity = stock => text(stock?.id) ? `id:${text(stock.id)}` : text(stock?.key) ? `key:${text(stock.key)}`
  : `spec:${JSON.stringify([norm(stock?.name ?? stock?.ingredient), casList(stock?.cas).map(norm).sort(), norm(stock?.supplier), Number(stock?.concentration ?? 100), norm(stock?.solvent)])}`
export function batchStockSnapshot(stock) {
  return { identity: stockIdentity(stock), ingredientId: stock.id ?? null, ingredientKey: stock.key ?? null,
    name: text(stock.name ?? stock.ingredient) || 'Ingredient', cas: casList(stock.cas).join(', '), supplier: text(stock.supplier),
    concentration: Number(stock.concentration ?? 100), solvent: text(stock.solvent) }
}
export function mergeBatches(...lists) {
  const found = new Map()
  for (const batch of lists.flat()) {
    if (!batch || typeof batch !== 'object' || !text(batch.id) || !Array.isArray(batch.ingredients) ||
      batch.ingredients.some(row => !text(row?.identity) || !Number.isFinite(row.grams) || row.grams < 0)) throw new Error('Saved batch data is invalid. Existing data has been retained.')
    if (batch.stockCorrections !== undefined) {
      const seen = new Set()
      if (!Array.isArray(batch.stockCorrections) || batch.stockCorrections.some(row => {
        const invalid = !text(row?.identity) || seen.has(row.identity) || !batch.ingredients.some(item => item.identity === row.identity) ||
          !Number.isFinite(row.availableGrams) || !Number.isFinite(row.expectedAvailableGrams) || !Number.isFinite(row.adjustmentGrams) ||
          stockNumbersDiffer(row.availableGrams - row.expectedAvailableGrams, row.adjustmentGrams)
        seen.add(row?.identity)
        return invalid
      })) throw new Error('Saved batch stock corrections are invalid. Existing data has been retained.')
    }
    const previous = found.get(batch.id)
    if (previous && (previous.signature !== batch.signature || previous.batchDate !== batch.batchDate || text(previous.batchNumber) !== text(batch.batchNumber) || batchUsageSignature(previous.ingredients) !== batchUsageSignature(batch.ingredients) || batchStockBalanceSignature(previous.stockCorrections) !== batchStockBalanceSignature(batch.stockCorrections))) throw new Error('Conflicting batch references were found. Existing data has been retained.')
    if (!previous) found.set(batch.id, batch)
  }
  return [...found.values()]
}
export function batchShortage(required, available) {
  return required - available > Math.max(1, Math.abs(required), Math.abs(available)) * 1e-9
}
export const validStockAvailable = value => typeof value === 'number' ? Number.isFinite(value) : typeof value === 'string' && /^-?(?:\d+(?:\.\d*)?|\.\d+)$/.test(value.trim()) && Number.isFinite(Number(value))
export const stockNumbersDiffer = (left, right) => Math.abs(left - right) > Math.max(1, Math.abs(left), Math.abs(right)) * 1e-9
/** Only stock explicitly changed in this formula is calibrated when the batch is saved. */
export function normaliseBatchStockBalances(preview, balances = []) {
  const invalid = () => { throw Object.assign(new Error('Enter a valid available amount for each edited ingredient in this batch.'), { code: 'VALIDATION' }) }
  if (!Array.isArray(balances)) invalid()
  const rows = new Map(preview.rows.map(row => [row.identity, row])), seen = new Set()
  return balances.map(change => {
    const row = rows.get(change?.identity)
    if (!row || row.unresolved || seen.has(change.identity) || !validStockAvailable(change.availableGrams) || !validStockAvailable(change.expectedAvailableGrams)) invalid()
    seen.add(change.identity)
    return { identity: change.identity, availableGrams: Number(change.availableGrams), expectedAvailableGrams: Number(change.expectedAvailableGrams) }
  }).filter(row => stockNumbersDiffer(row.availableGrams, row.expectedAvailableGrams))
}
export function normaliseBatchStockSettings(value = {}) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Saved stock settings are invalid. Existing data has been retained.')
  const trackingStartDate = value.trackingStartDate ?? ''
  if (typeof trackingStartDate !== 'string' || trackingStartDate && !validPurchaseDate(trackingStartDate)) throw new Error('Enter a valid tracking start date as DD/MM/YYYY.')
  const stockAdjustments = value.stockAdjustments ?? [], hiddenIngredients = value.hiddenIngredients ?? [], trackedIngredients = value.trackedIngredients ?? [], stockRevision = value.stockRevision ?? 0
  if (!Array.isArray(stockAdjustments) || !Array.isArray(hiddenIngredients) || !Array.isArray(trackedIngredients) || !Number.isSafeInteger(stockRevision) || stockRevision < 0) throw new Error('Saved stock settings are invalid. Existing data has been retained.')
  const adjustmentKeys = new Set(), hiddenKeys = new Set(), trackedKeys = new Set()
  for (const row of stockAdjustments) {
    const key = JSON.stringify([text(row?.identity), row?.trackingStartDate])
    if (!text(row?.identity) || typeof row.adjustmentGrams !== 'number' || !Number.isFinite(row.adjustmentGrams) || typeof row.trackingStartDate !== 'string' || row.trackingStartDate && !validPurchaseDate(row.trackingStartDate) || adjustmentKeys.has(key)) throw new Error('Saved stock adjustments are invalid. Existing data has been retained.')
    adjustmentKeys.add(key)
  }
  for (const row of hiddenIngredients) {
    if (!text(row?.identity) || hiddenKeys.has(text(row.identity))) throw new Error('Saved hidden ingredients are invalid. Existing data has been retained.')
    hiddenKeys.add(text(row.identity))
  }
  for (const row of trackedIngredients) {
    if (!text(row?.identity) || trackedKeys.has(text(row.identity)) || hiddenKeys.has(text(row.identity))) throw new Error('Saved tracked ingredients are invalid. Existing data has been retained.')
    trackedKeys.add(text(row.identity))
  }
  const lastStockEdit = value.lastStockEdit ?? null
  if (lastStockEdit !== null && (typeof lastStockEdit !== 'object' || Array.isArray(lastStockEdit) || !/^[a-zA-Z0-9-]{8,80}$/.test(lastStockEdit.id || '') || typeof lastStockEdit.signature !== 'string')) throw new Error('Saved stock edit information is invalid. Existing data has been retained.')
  return { trackingStartDate, stockAdjustments: stockAdjustments.map(row => ({ ...row, ...inventoryStockSnapshot(row) })), hiddenIngredients: hiddenIngredients.map(row => ({ ...row, ...inventoryStockSnapshot(row) })), ...(value.trackedIngredients !== undefined ? { trackedIngredients: trackedIngredients.map(row => ({ ...row, ...inventoryStockSnapshot(row) })) } : {}), stockRevision, lastStockEdit }
}
function inventoryStockSnapshot(row) {
  return { identity: text(row.identity), ingredientId: row.ingredientId ?? null, ingredientKey: row.ingredientKey ?? null, name: text(row.name) || text(row.identity),
    cas: text(row.cas), supplier: text(row.supplier), concentration: row.concentration ?? 100, solvent: text(row.solvent) }
}
/** Calibrate the current balance using an additive correction; later purchases and usage still change it. */
export function updateBatchStockSettings(settings, inventory, request) {
  const current = normaliseBatchStockSettings(settings)
  const invalid = message => { throw Object.assign(new Error(message), { code: 'VALIDATION' }) }
  const conflict = (message, code = 'STALE_STOCK_SETTINGS') => { throw Object.assign(new Error(message), { code }) }
  if (!request || !/^[a-zA-Z0-9-]{8,80}$/.test(request.id || '') || !Array.isArray(request.balances) || !Array.isArray(request.hiddenIdentities) || !Number.isSafeInteger(request.expectedStockRevision) || request.expectedStockRevision < 0) invalid('Supply valid stock changes and an edit reference.')
  const seen = new Set()
  for (const row of request.balances) {
    if (!text(row?.identity) || seen.has(row.identity) || !validStockAvailable(row.availableGrams) || !validStockAvailable(row.expectedAvailableGrams)) invalid('Enter a valid available amount for each edited ingredient.')
    seen.add(row.identity)
  }
  if (request.hiddenIdentities.some(id => typeof id !== 'string' || !id.trim()) || new Set(request.hiddenIdentities).size !== request.hiddenIdentities.length) invalid('Supply valid hidden ingredient references.')
  if (request.trackedIdentities !== undefined && (!Array.isArray(request.trackedIdentities) || request.trackedIdentities.some(id => typeof id !== 'string' || !id.trim() || request.hiddenIdentities.includes(id)) || new Set(request.trackedIdentities).size !== request.trackedIdentities.length)) invalid('Supply valid tracked ingredient references.')
  const signatureValues = [request.trackingStartDate, request.balances.map(row => [row.identity, Number(row.availableGrams), Number(row.expectedAvailableGrams)]).sort((a, b) => a[0].localeCompare(b[0])), [...request.hiddenIdentities].sort()]
  if (request.trackedIdentities !== undefined) signatureValues.push([...request.trackedIdentities].sort())
  const signature = JSON.stringify(signatureValues)
  if (current.lastStockEdit?.id === request.id) {
    if (current.lastStockEdit.signature !== signature) conflict('This stock edit was already saved with different details. Discard these edits and refresh.', 'STOCK_REFERENCE_USED')
    return { ...settings, ...current }
  }
  if (request.trackingStartDate !== current.trackingStartDate || request.expectedStockRevision !== current.stockRevision) conflict('Stock settings changed while you were editing. Discard these edits and refresh before saving.')
  const rows = new Map(inventory.map(row => [row.identity, row]))
  const existingHidden = new Map(current.hiddenIngredients.map(row => [row.identity, row]))
  const existingTracked = new Map((current.trackedIngredients || []).map(row => [row.identity, row]))
  const adjustments = current.stockAdjustments.map(row => ({ ...row }))
  for (const change of request.balances) {
    const row = rows.get(change.identity)
    if (!row || !(row.purchasedGrams > 0)) invalid('Only ingredients from qualifying past orders can have their stock edited.')
    if (stockNumbersDiffer(row.availableGrams, Number(change.expectedAvailableGrams))) conflict('Stock balances changed while you were editing. Discard these edits and refresh before saving.', 'STALE_STOCK_BALANCE')
    if (!stockNumbersDiffer(Number(change.availableGrams), row.availableGrams)) continue
    const index = adjustments.findIndex(item => item.identity === row.identity && item.trackingStartDate === current.trackingStartDate)
    const adjustmentGrams = (index >= 0 ? adjustments[index].adjustmentGrams : 0) + Number(change.availableGrams) - row.availableGrams
    if (!Number.isFinite(adjustmentGrams)) invalid('The available amount is too large.')
    const updated = { ...inventoryStockSnapshot(row), trackingStartDate: current.trackingStartDate, adjustmentGrams, updatedAt: new Date().toISOString() }
    if (index < 0) adjustments.push(updated)
    else adjustments[index] = updated
  }
  const hiddenIngredients = request.hiddenIdentities.map(identity => {
    if (existingHidden.has(identity)) return existingHidden.get(identity)
    const row = rows.get(identity)
    if (!row || !(row.purchasedGrams > 0)) invalid('Only purchased ingredients can be hidden.')
    return inventoryStockSnapshot(row)
  })
  const trackedIdentities = request.trackedIdentities ?? [...existingTracked.keys()].filter(identity => !request.hiddenIdentities.includes(identity))
  const trackedIngredients = trackedIdentities.map(identity => {
    if (existingTracked.has(identity)) return existingTracked.get(identity)
    const row = rows.get(identity) || existingHidden.get(identity)
    if (!row || !(row.purchasedGrams > 0) && !existingHidden.has(identity)) invalid('Only purchased ingredients can be tracked.')
    return inventoryStockSnapshot(row)
  })
  return { ...settings, ...current, stockAdjustments: adjustments, hiddenIngredients, ...(request.trackedIdentities !== undefined || current.trackedIngredients !== undefined ? { trackedIngredients } : {}), stockRevision: current.stockRevision + 1, lastStockEdit: { id: request.id, signature } }
}
export function buildBatchInventory(orders, batches, ingredients, options = {}) {
  const settings = normaliseBatchStockSettings(options)
  const { trackingStartDate } = settings
  const { stockAdjustments, hiddenIngredients } = settings
  const stocks = Array.isArray(ingredients) ? ingredients : []
  const index = buildPurchaseCatalogueIndex(stocks)
  const entries = new Map()
  function entry(snapshot) {
    if (!entries.has(snapshot.identity)) entries.set(snapshot.identity, { ...snapshot, purchasedGrams: 0, usedGrams: 0, adjustmentGrams: 0, availableGrams: 0 })
    return entries.get(snapshot.identity)
  }
  const seenOrders = new Set()
  for (const order of Array.isArray(orders) ? orders : []) {
    if (!batchDateIncluded(order?.purchaseDate, trackingStartDate)) continue
    if (text(order?.id) && seenOrders.has(text(order.id))) continue
    if (text(order?.id)) seenOrders.add(text(order.id))
    for (const item of Array.isArray(order?.items) ? order.items : []) {
      const stock = findPurchaseIngredient(item, index, item.supplier || order.supplier || '')
      const snapshot = stock ? batchStockSnapshot(stock) : {
        ...batchStockSnapshot({ ...item, name: item.ingredient, supplier: item.supplier || order.supplier || '', id: item.ingredientId, key: item.ingredientKey }),
        unmatched: true
      }
      entry(snapshot).purchasedGrams += positive(item.amount)
    }
  }
  for (const batch of mergeBatches(Array.isArray(batches) ? batches : [])) {
    if (batchDateIncluded(batch.batchDate, trackingStartDate)) for (const item of batch.ingredients) entry(item).usedGrams += positive(item.grams)
    // Corrections calibrate the stock tracking period, even when the batch itself is backdated.
    if ((batch.trackingStartDate ?? '') === trackingStartDate) for (const correction of batch.stockCorrections || []) entry(correction).adjustmentGrams += correction.adjustmentGrams
  }
  for (const adjustment of stockAdjustments) if (adjustment.trackingStartDate === trackingStartDate) entry(adjustment).adjustmentGrams += adjustment.adjustmentGrams
  for (const hidden of hiddenIngredients) entry(hidden)
  const hiddenKeys = new Set(hiddenIngredients.map(row => row.identity))
  const trackedKeys = new Set((settings.trackedIngredients || []).map(row => row.identity))
  const accordStocks = options.accordStockIdentities ?? (Array.isArray(options.accords) ? buildBatchAccordStockIdentities(options.accords, stocks, options.dilutants) : null)
  for (const row of entries.values()) {
    row.availableGrams = row.purchasedGrams - row.usedGrams + row.adjustmentGrams
    row.tracked = !hiddenKeys.has(row.identity) && (!accordStocks || accordStocks.has(row.identity) || trackedKeys.has(row.identity))
  }
  return [...entries.values()].sort((a, b) => a.name.localeCompare(b.name, 'en') || a.supplier.localeCompare(b.supplier, 'en') || a.identity.localeCompare(b.identity))
}

const carrierCas = { etoh: ['64-17-5'], ethanol: ['64-17-5'], alcohol: ['64-17-5'], water: ['7732-18-5'], aqua: ['7732-18-5'], dpg: ['25265-71-8'], ipm: ['110-27-0'], bb: ['120-51-4'], tec: ['77-93-0'] }
function batchCarrierStock(row, stocks, dilutants) {
  const code = text(norm(row.dilutant) === 'other' ? row.customDilutant : row.dilutant)
  const setting = dilutants.find(setting => norm(setting.code) === norm(code))
  let selected = null
  for (const alias of [setting?.ingredientKey, setting?.ingredientCas, setting?.ingredientName].map(text).filter(Boolean)) {
    const found = stocks.filter(stock => [stock.key, stock.id, stock.name, ...casList(stock.cas)].some(value => norm(value) === norm(alias)))
    if (found.length === 1) { selected = found[0]; break }
  }
  const candidates = selected ? [selected] : stocks.filter(stock => (carrierCas[norm(code)] || []).some(value => casList(stock.cas).includes(value)) || norm(stock.name) === norm(code))
  if (!selected && candidates.length === 1) selected = candidates[0]
  return { code, selected, candidates }
}
/** Resolve physical stock used anywhere in saved accords, including nested formulas and added carriers. */
export function buildBatchAccordStockIdentities(accords = [], ingredients = [], dilutants = []) {
  const stocks = (Array.isArray(ingredients) ? ingredients : []).filter(row => row && !isAccord(row))
  const formulas = Array.isArray(accords) ? accords : []
  const carriers = Array.isArray(dilutants) ? dilutants : []
  const ingredientMap = Object.fromEntries(stocks.flatMap(stock => [stock.id, stock.key, stockIdentity(stock)].map(text).filter(Boolean).map(key => [key, stock])))
  const accordMap = new Map(), visited = new Set(), used = new Set(), carrierMatches = new Map()
  for (const accord of formulas) for (const key of [accord?.id, accord?.key, accord?.name].map(text).filter(Boolean)) {
    if (!accordMap.has(key)) accordMap.set(key, accord)
  }
  function visit(accord) {
    if (!accord || visited.has(accord)) return
    visited.add(accord)
    for (const row of Array.isArray(accord.items) ? accord.items : []) {
      if (!row || !(positive(row.gramsAdded) > 0)) continue
      const dilution = row.dilution == null || text(row.dilution) === '' ? 100 : Number(row.dilution)
      if (!Number.isFinite(dilution) || dilution < 0 || dilution > 100) continue
      if (dilution < 100) {
        const code = text(norm(row.dilutant) === 'other' ? row.customDilutant : row.dilutant)
        if (code) {
          const key = norm(code)
          if (!carrierMatches.has(key)) carrierMatches.set(key, batchCarrierStock(row, stocks, carriers).selected)
          const stock = carrierMatches.get(key)
          if (stock) used.add(stockIdentity(stock))
        }
      }
      if (dilution === 0) continue
      if (isAccord(row)) {
        const nested = row.accord && typeof row.accord === 'object' ? row.accord : accordMap.get(text(row.accordId ?? row.key ?? row.name))
        visit(nested)
      } else {
        const stock = resolveIngredientReference(row, ingredientMap)
        if (stock) used.add(stockIdentity(stock))
      }
    }
  }
  for (const accord of formulas) visit(accord)
  return used
}
/** Expand physical stock draws. Stock concentration belongs to the supplied stock; only additional row dilution creates a separate carrier draw. */
export function buildBatchPreview({ accord, amount, ingredients = [], accords = [], dilutants = [], selections = {} } = {}) {
  const errors = new Set(), matches = new Map(), output = new Map(), visiting = new Set()
  const stocks = (Array.isArray(ingredients) ? ingredients : []).filter(row => row && !isAccord(row))
  const ingredientMap = Object.fromEntries(stocks.flatMap(stock => [stock.id, stock.key].map(text).filter(Boolean).map(key => [key, stock])))
  const byIdentity = new Map(stocks.map(stock => [stockIdentity(stock), stock]))
  const target = Number(amount)
  const validAmount = typeof amount !== 'boolean' && text(amount) !== '' && Number.isFinite(target) && target > 0
  if (!validAmount) errors.add('Enter a batch amount greater than 0 grams.')
  if (!accord || !Array.isArray(accord.items) || !accord.items.length) errors.add('Select an accord containing ingredients.')
  function add(stock, grams, token, label, candidates) {
    if (!(grams > 0)) return
    let selected = stock
    if (!selected) {
      const chosen = byIdentity.get(text(selections[token]))
      if (chosen && candidates.some(candidate => stockIdentity(candidate) === stockIdentity(chosen))) selected = chosen
      matches.set(token, { token, label, selected: selected ? stockIdentity(selected) : null,
        options: candidates.map(candidate => ({ value: stockIdentity(candidate), title: `${text(candidate.name)} - ${casList(candidate.cas).join(', ') || 'CAS unavailable'} - ${text(candidate.supplier) || 'No supplier'} · ${Number(candidate.concentration ?? 100)}%${candidate.solvent ? ' in ' + candidate.solvent : ''}` })) })
    }
    const snapshot = selected ? batchStockSnapshot(selected) : { identity: `unmatched:${token}`, name: label, cas: '', supplier: '', concentration: null, solvent: '', unresolved: true }
    const row = output.get(snapshot.identity) || { ...snapshot, grams: 0 }
    row.grams += grams
    output.set(snapshot.identity, row)
  }
  function candidateStocks(row) {
    const cas = casList(row.cas).map(norm)
    return stocks.filter(stock => (!cas.length || cas.includes('unknown') ? norm(stock.name) === norm(row.name) : casList(stock.cas).some(value => cas.includes(norm(value)))) &&
      (!text(row.supplier) || norm(row.supplier) === norm(stock.supplier)) &&
      (row.concentration == null || Number(row.concentration) === Number(stock.concentration ?? 100)) &&
      (row.solvent == null || norm(row.solvent) === norm(stock.solvent)))
  }
  function carrier(row, grams) {
    if (!(grams > 0)) return
    const { code, selected, candidates } = batchCarrierStock(row, stocks, dilutants)
    if (!code) { errors.add(`${text(row.name) || 'An ingredient'} has a dilution but no dilutant. Choose its dilutant in the accord before logging.`); return }
    add(selected, grams, `carrier:${norm(code)}`, code, candidates.length ? candidates : stocks)
  }
  function expand(formula, grams, path) {
    if (visiting.has(formula)) { errors.add(`Circular accord reference in ${text(formula.name) || 'the accord'}.`); return }
    if (visiting.size >= 40) { errors.add('The accord contains too many nested accords.'); return }
    const rows = Array.isArray(formula.items) ? formula.items : []
    if (rows.some(row => !row || !Number.isFinite(Number(row.gramsAdded ?? 0)) || Number(row.gramsAdded ?? 0) < 0)) { errors.add(`${text(formula.name) || 'The accord'} has invalid ingredient amounts.`); return }
    const sum = rows.reduce((total, row) => total + positive(row.gramsAdded), 0)
    if (!(sum > 0) || !Number.isFinite(sum)) { errors.add(`${text(formula.name) || 'The accord'} has no usable ingredient amounts.`); return }
    visiting.add(formula)
    rows.forEach((row, index) => {
      const rowGrams = grams * positive(row.gramsAdded) / sum
      if (!(rowGrams > 0)) return
      const dilution = row.dilution == null || text(row.dilution) === '' ? 100 : Number(row.dilution)
      if (!Number.isFinite(dilution) || dilution < 0 || dilution > 100) { errors.add(`${text(row.name) || 'An ingredient'} has an invalid dilution.`); return }
      const base = rowGrams * dilution / 100
      carrier(row, rowGrams - base)
      if (!(base > 0)) return
      if (isAccord(row)) {
        const nested = row.accord && typeof row.accord === 'object' ? row.accord : accords.find(value => [value.id, value.key, value.name].map(text).includes(text(row.accordId ?? row.key ?? row.name)))
        if (!nested) errors.add(`${text(row.name) || 'A nested accord'} could not be found in accords.json.`)
        else expand(nested, base, `${path}.${index}`)
      } else add(resolveIngredientReference(row, ingredientMap), base, `ingredient:${path}.${index}`, text(row.name) || casList(row.cas).join(', ') || 'Ingredient', candidateStocks(row))
    })
    visiting.delete(formula)
  }
  if (validAmount && accord?.items?.length) expand(accord, target, 'root')
  const rows = [...output.values()].sort((a, b) => a.name.localeCompare(b.name, 'en') || a.supplier.localeCompare(b.supplier, 'en') || a.identity.localeCompare(b.identity))
  if (rows.some(row => row.unresolved)) errors.add('Match each unresolved ingredient or dilutant to its supplier stock before logging.')
  const total = rows.reduce((sum, row) => sum + row.grams, 0)
  if (validAmount && (!Number.isFinite(total) || Math.abs(total - target) > Math.max(1, target) * 1e-8)) errors.add('The ingredient amounts do not account for the full batch. Check the accord and dilutants.')
  const signature = JSON.stringify([accordIdentity(accord), target, rows.map(row => [row.identity, row.grams, row.concentration, row.solvent])])
  return { rows, matches: [...matches.values()], errors: [...errors], signature, totalGrams: total, amount: validAmount ? target : 0 }
}
/** Actual draws stay separate from the scaled formula's required quantities. */
export function buildBatchUsage(preview, actualUsage) {
  const errors = []
  const supplied = actualUsage == null ? {} : actualUsage
  if (!supplied || typeof supplied !== 'object' || Array.isArray(supplied)) return { rows: [], errors: ['Supply the actual used amounts by ingredient.'], totalGrams: 0, signature: '' }
  const identities = new Set(preview.rows.map(row => row.identity))
  if (Object.keys(supplied).some(identity => !identities.has(identity))) errors.push('Actual usage contains an ingredient outside this batch formula.')
  const rows = preview.rows.map(row => {
    const value = Object.hasOwn(supplied, row.identity) ? supplied[row.identity] : row.grams
    const valid = typeof value === 'number' ? Number.isFinite(value) && value >= 0 : typeof value === 'string' && validDecimal(value)
    const actualError = valid ? '' : `${row.name}: enter a used amount of 0 or more grams.`
    if (actualError) errors.push(actualError)
    return { ...row, requiredGrams: row.grams, grams: valid ? Number(value) : 0, ...(actualError ? { actualError } : {}) }
  })
  const totalGrams = rows.reduce((sum, row) => sum + row.grams, 0)
  if (rows.length && !(totalGrams > 0)) errors.push('Enter a used amount greater than 0 for at least one ingredient.')
  if (!Number.isFinite(totalGrams)) errors.push('The used amounts are too large.')
  return { rows, errors, totalGrams, signature: batchUsageSignature(rows) }
}
export function createBatchRecord({ id, batchDate, batchNumber = '', accord, preview, inventory, actualUsage, stockBalances, trackingStartDate = '', stockRevision = 0, createdAt = new Date().toISOString() }) {
  const usage = buildBatchUsage(preview, actualUsage)
  if (usage.errors.length) throw new Error(usage.errors.join(' '))
  const includedInStock = batchDateIncluded(batchDate, trackingStartDate)
  const available = new Map(inventory.map(row => [row.identity, row]))
  const formula = new Map(usage.rows.map(row => [row.identity, row]))
  const stockCorrections = normaliseBatchStockBalances(preview, stockBalances).map(change => {
    const stock = available.get(change.identity)
    if (stock?.tracked === false) throw Object.assign(new Error('Unhide this ingredient in Ingredient Stock before changing its available amount.'), { code: 'VALIDATION' })
    if (stockNumbersDiffer(stock?.availableGrams ?? 0, change.expectedAvailableGrams)) throw Object.assign(new Error('Available stock changed while this batch was open. Refresh the preview and review your stock corrections before logging.'), { code: 'STALE_STOCK_BALANCE' })
    const adjustmentGrams = change.availableGrams - change.expectedAvailableGrams
    if (!Number.isFinite(adjustmentGrams)) throw Object.assign(new Error('The available amount is too large.'), { code: 'VALIDATION' })
    return { ...inventoryStockSnapshot(stock || formula.get(change.identity)), ...change, adjustmentGrams }
  })
  const corrected = new Map(stockCorrections.map(row => [row.identity, row.availableGrams]))
  return { id, batchDate, batchNumber: text(batchNumber), accordId: accordIdentity(accord), accordName: text(accord.name), amountGrams: preview.amount,
    actualAmountGrams: usage.totalGrams, usageSignature: usage.signature, trackingStartDate, includedInStock, stockRevision,
    createdAt, signature: preview.signature, ...(stockCorrections.length ? { stockCorrections } : {}),
    ingredients: usage.rows.map(row => { const stock = available.get(row.identity); const tracked = stock?.tracked !== false; const before = corrected.get(row.identity) ?? stock?.availableGrams ?? 0; return { ...row, tracked, availableBefore: tracked ? before : null, availableAfter: tracked ? before - (includedInStock ? row.grams : 0) : null } }) }
}
