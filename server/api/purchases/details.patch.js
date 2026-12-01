import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { applyPurchaseOrderEdits } from '~~/utils/purchaseOrderEdits.js'
import { buildPurchaseCatalogueIndex, purchaseSupplierKey } from '~~/utils/purchaseCatalogue.js'
import { purchaseApiError, readPurchaseData, updatePurchaseData } from '~~/server/utils/purchasesStore.js'

const fullFields = new Set(['supplierId', 'supplier', 'country', 'currency', 'shippingCost', 'conversionRate', 'conversionRateEstimated', 'items'])
export default defineEventHandler(async event => {
  const body = await readBody(event)
  if (!body || typeof body.orderId !== 'string' || !body.orderId.trim() || !body.changes || typeof body.changes !== 'object' || Array.isArray(body.changes)) throw purchaseApiError(400, 'Choose an order and supply its changed details.', 'VALIDATION')
  const changes = { ...body.changes }
  if (Object.keys(changes).some(key => fullFields.has(key)) && (!body.expectedOrder || typeof body.expectedOrder !== 'object' || Array.isArray(body.expectedOrder))) throw purchaseApiError(400, 'Load the order before editing its rows or costs.', 'VALIDATION')
  if ('supplierId' in changes || 'supplier' in changes) {
    if (!['number', 'string'].includes(typeof changes.supplierId) || changes.supplierId === '' || !Number.isSafeInteger(Number(changes.supplierId)) || Number(changes.supplierId) < 0) throw purchaseApiError(400, 'Select a saved supplier.', 'SUPPLIER_MISSING')
    const suppliers = await readPurchaseData('suppliers')
    const supplier = suppliers.find(row => Number(row.id) === Number(changes.supplierId))
    if (!supplier || changes.supplier !== undefined && purchaseSupplierKey(changes.supplier) !== purchaseSupplierKey(supplier.supplier)) throw purchaseApiError(400, 'Select a saved supplier.', 'SUPPLIER_MISSING')
    changes.supplierId = supplier.id; changes.supplier = supplier.supplier
  }
  let catalogueIndex
  if ('items' in changes || 'supplierId' in changes) {
    let catalogue
    try {
      catalogue = JSON.parse((await readFile(join(process.cwd(), 'assets', 'data', 'ingredients.json'), 'utf8')).replace(/^\uFEFF/, ''))
      if (!Array.isArray(catalogue)) throw new Error('Expected an ingredient array')
    } catch (error) {
      if (error.code === 'ENOENT') catalogue = []
      else throw purchaseApiError(500, 'The ingredients list could not be read. The order has not been changed.', 'INGREDIENTS_UNAVAILABLE')
    }
    catalogueIndex = buildPurchaseCatalogueIndex(catalogue)
  }
  return updatePurchaseData('purchases', orders => {
    const index = orders.findIndex(order => order.id === body.orderId.trim())
    if (index < 0) throw purchaseApiError(404, 'This order no longer exists.', 'ORDER_MISSING')
    let saved
    try { saved = applyPurchaseOrderEdits(orders[index], changes, { expectedOrder: body.expectedOrder, catalogueIndex }) }
    catch (error) { throw purchaseApiError(['ORDER_CONFLICT', 'INGREDIENT_CONFLICT'].includes(error.code) ? 409 : 400, error.message, error.code || 'VALIDATION') }
    orders[index] = saved
    return { ok: true, order: saved }
  })
})
