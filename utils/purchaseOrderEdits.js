import { AICIS_CATEGORIES, PURCHASE_COUNTRIES, PURCHASE_CURRENCIES, calculatePurchase, normalisePaymentSource, normaliseShippingCompany, purchaseDetailsErrors, purchaseItemErrors, validDecimal } from './purchases.js'
import { capturePurchaseIngredient, findPurchaseIngredient, purchaseSupplierKey } from './purchaseCatalogue.js'

const financial = ['supplierId', 'supplier', 'country', 'currency', 'shippingCost', 'conversionRate', 'conversionRateEstimated']
const fields = new Set([...financial, 'purchaseDate', 'deliveryDate', 'paymentSource', 'shippingCompany', 'items', 'aicisCategories', 'ingredientMatches'])
const text = value => String(value ?? '').trim()
const fail = (message, code = 'VALIDATION') => { throw Object.assign(new Error(message), { code }) }
export function purchaseEditValuesEqual(a, b) {
  if (Object.is(a, b)) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const ak = Object.keys(a).sort(), bk = Object.keys(b).sort()
  return ak.length === bk.length && ak.every((key, index) => key === bk[index] && purchaseEditValuesEqual(a[key], b[key]))
}
export function purchaseEditItemIdentity(item) {
  return JSON.stringify([text(item?.ingredient).toLowerCase(), text(item?.cas).toUpperCase(), Number(item?.concentration ?? 100), purchaseSupplierKey(item?.solvent)])
}
export function cleanPurchaseEditItem(item, keepSource = false) {
  const { _rowId, _sourceIndex, _referenceConfirmed, ...row } = item
  return { ...row, ingredient: text(row.ingredient), cas: text(row.cas),
    ...(row.concentration == null ? {} : { concentration: validDecimal(row.concentration) ? Number(row.concentration) : row.concentration }),
    ...(row.solvent == null ? {} : { solvent: text(row.solvent) }),
    cost: validDecimal(row.cost) ? Number(row.cost) : row.cost,
    amount: /^\d+$/.test(String(row.amount)) ? Number(row.amount) : row.amount,
    ...(keepSource && Number.isSafeInteger(_sourceIndex) ? { _sourceIndex } : {}), ...(keepSource && _referenceConfirmed === true ? { _referenceConfirmed: true } : {}) }
}
export function purchaseOrderEditErrors(order, changes, options = {}) {
  const updated = { ...order, ...changes }, errors = purchaseDetailsErrors(updated)
  if ('supplierId' in changes && (!['string', 'number'].includes(typeof changes.supplierId) || changes.supplierId === '' || !Number.isSafeInteger(Number(changes.supplierId)) || Number(changes.supplierId) < 0)) errors.supplierId = 'Select a supplier.'
  if ('supplier' in changes && (typeof changes.supplier !== 'string' || !changes.supplier.trim() || changes.supplier.length > 120)) errors.supplier = 'Select a supplier.'
  if ('country' in changes && !PURCHASE_COUNTRIES.some(item => item.value === changes.country)) errors.country = 'Select a country.'
  if ('currency' in changes && !PURCHASE_CURRENCIES.includes(changes.currency)) errors.currency = 'Select a currency.'
  if ('shippingCost' in changes && !validDecimal(changes.shippingCost)) errors.shippingCost = 'Enter a shipping cost of 0 or more.'
  if (updated.currency !== 'AUD' && ('conversionRate' in changes || 'currency' in changes) && !validDecimal(updated.conversionRate, true)) errors.conversionRate = 'Enter a conversion rate greater than 0.'
  if ('conversionRateEstimated' in changes && typeof changes.conversionRateEstimated !== 'boolean') errors.conversionRateEstimated = 'Choose whether the conversion rate is estimated.'
  if ('items' in changes) {
    if (!Array.isArray(changes.items) || !changes.items.length || changes.items.length > 10000) errors.items = 'Add at least one ingredient (up to 10,000 rows).'
    else {
      const seen = new Set()
      for (const [index, item] of changes.items.entries()) {
        if (!item || typeof item !== 'object' || Array.isArray(item)) { errors.items = `Check the ingredient in row ${index + 1}.`; break }
        const source = Number.isSafeInteger(item._sourceIndex) ? order.items?.[item._sourceIndex] : null
        if (item._sourceIndex !== undefined && (!source || item._sourceIndex < 0 || seen.has(item._sourceIndex))) { errors.items = 'An original ingredient row is missing or repeated. Reload the order.'; break }
        if (source) seen.add(item._sourceIndex)
        const rowErrors = purchaseItemErrors(item, options)
        // Keep trusted historical CAS values/categories when they were not edited.
        if (source && text(item.cas) === text(source.cas)) delete rowErrors.cas
        if (source && item.aicisCategory === source.aicisCategory) delete rowErrors.aicisCategory
        if (Object.keys(rowErrors).length) { errors.items = `Check row ${index + 1}: ${Object.values(rowErrors).join(' ')}`; break }
        if (item.ingredientMatchDismissed !== undefined && typeof item.ingredientMatchDismissed !== 'boolean') { errors.items = 'Choose a valid ingredient matching option.'; break }
      }
    }
  }
  const totals = calculatePurchase(updated.items || [], updated.shippingCost, updated.conversionRate, updated.currency)
  if (![totals.totalCost, totals.totalWeight, totals.totalAud].every(Number.isFinite)) errors.totals = 'The order totals are too large.'
  return errors
}

/** Apply and validate one atomic update. Financial/row changes use the reviewed snapshot. */
export function applyPurchaseOrderEdits(order, changes, { expectedOrder, catalogueIndex } = {}) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes) || !Object.keys(changes).length || Object.keys(changes).some(key => !fields.has(key))) fail('Supply valid changed order details.')
  if (Object.keys(changes).some(key => !['items', 'aicisCategories', 'ingredientMatches', 'supplierId', 'shippingCost', 'conversionRate', 'conversionRateEstimated'].includes(key) && typeof changes[key] !== 'string')) fail('Enter valid text for the order details.')
  changes = { ...changes }
  if (changes.supplier !== undefined && purchaseSupplierKey(changes.supplier) !== purchaseSupplierKey(order.supplier) && !('items' in changes)) changes.items = (order.items || []).map((item, index) => ({ ...item, _sourceIndex: index }))
  if (expectedOrder && expectedOrder.id !== order.id) fail('Reload this order before saving.', 'ORDER_CONFLICT')
  if (expectedOrder) for (const key of Object.keys(changes)) {
    const field = key === 'aicisCategories' || key === 'ingredientMatches' ? 'items' : key
    if (!purchaseEditValuesEqual(order[field], expectedOrder[field])) fail('This order changed in another window. Close it and reopen the latest order before saving.', 'ORDER_CONFLICT')
  }
  if ('items' in changes && ('aicisCategories' in changes || 'ingredientMatches' in changes)) fail('Save ingredient rows and their categories together.')
  const validation = purchaseOrderEditErrors(order, changes)
  if (Object.keys(validation).length) fail(Object.values(validation).join(' '))
  const saved = { ...order }
  for (const key of Object.keys(changes)) if (!['items', 'aicisCategories', 'ingredientMatches'].includes(key)) {
    const value = changes[key]
    saved[key] = ['supplierId', 'shippingCost', 'conversionRate'].includes(key) ? Number(value)
      : key === 'paymentSource' ? normalisePaymentSource(value) : key === 'shippingCompany' ? normaliseShippingCompany(value)
      : typeof value === 'string' ? value.trim() : value
  }
  if (saved.currency === 'AUD' && ('currency' in changes || 'conversionRate' in changes)) saved.conversionRate = 1
  if ('items' in changes) saved.items = changes.items.map(item => {
    const source = Number.isSafeInteger(item._sourceIndex) ? order.items[item._sourceIndex] : null
    let row = cleanPurchaseEditItem({ ...source, ...item })
    const identityChanged = !source || purchaseEditItemIdentity(row) !== purchaseEditItemIdentity(source) || purchaseSupplierKey(saved.supplier) !== purchaseSupplierKey(order.supplier)
    const samePointers = source && text(row.ingredientId) === text(source.ingredientId) && text(row.ingredientKey) === text(source.ingredientKey)
    if (identityChanged && samePointers && item._referenceConfirmed !== true) row = { ...row, ingredientId: null, ingredientKey: null }
    if (catalogueIndex && (identityChanged || !samePointers)) {
      if (item._referenceConfirmed === true) {
        const matched = findPurchaseIngredient(row, catalogueIndex, saved.supplier)
        if (!matched) fail('The chosen ingredient is no longer available for this supplier. Review the ingredient match before saving.', 'INGREDIENT_CONFLICT')
        row = { ...row, ingredientId: matched?.id ?? null, ingredientKey: matched ? text(matched.key ?? matched.id) || null : null }
      } else row = capturePurchaseIngredient(row, catalogueIndex, saved.supplier)
    }
    return { ...row, supplier: saved.supplier }
  })
  for (const [field, valueField] of [['aicisCategories', 'aicisCategory'], ['ingredientMatches', 'dismissed']]) if (field in changes) {
    const edits = changes[field], seen = new Set()
    if (!Array.isArray(edits) || !edits.length || edits.some(edit => !edit || Object.keys(edit).some(key => !['itemIndex', valueField].includes(key)) || !Number.isSafeInteger(edit.itemIndex) || edit.itemIndex < 0 || !order.items?.[edit.itemIndex] || seen.has(edit.itemIndex) || (seen.add(edit.itemIndex), field === 'aicisCategories' ? !AICIS_CATEGORIES.includes(edit[valueField]) : typeof edit[valueField] !== 'boolean'))) fail('Check the ingredient category or matching changes.')
    const byIndex = new Map(edits.map(edit => [edit.itemIndex, edit[valueField]]))
    saved.items = saved.items.map((item, index) => byIndex.has(index) ? { ...item, [field === 'aicisCategories' ? 'aicisCategory' : 'ingredientMatchDismissed']: byIndex.get(index) } : item)
  }
  if (['items', 'shippingCost', 'currency', 'conversionRate'].some(key => key in changes)) saved.totals = calculatePurchase(saved.items, saved.shippingCost, saved.conversionRate, saved.currency)
  return saved
}
