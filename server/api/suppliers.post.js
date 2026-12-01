import { nextSupplierId, normaliseSupplier, supplierErrors } from "~~/utils/purchases.js"
import { purchaseApiError, updatePurchaseData } from "~~/server/utils/purchasesStore.js"

export default defineEventHandler(async event => {
  const body = await readBody(event)
  if (!body?.supplier || !["create", "update"].includes(body.mode)) throw purchaseApiError(400, "Supply a supplier and a create or update mode.")
  return updatePurchaseData("suppliers", suppliers => {
    const incoming = normaliseSupplier(body.supplier)
    const index = suppliers.findIndex(s => Number(s.id) === incoming.id)
    if (body.mode === "create") incoming.id = nextSupplierId(suppliers)
    else {
      if (index < 0) throw purchaseApiError(404, "This supplier no longer exists. Reload the page.", "SUPPLIER_MISSING")
      if (body.expectedSupplier && JSON.stringify(normaliseSupplier(body.expectedSupplier)) !== JSON.stringify(normaliseSupplier(suppliers[index]))) {
        throw purchaseApiError(409, "This supplier has changed since it was loaded. Reload before saving.", "SUPPLIER_CONFLICT")
      }
    }
    const errors = supplierErrors(incoming)
    if (errors.length) throw purchaseApiError(400, errors.join(" "), "VALIDATION")
    if (suppliers.some((s, i) => (body.mode === "create" || i !== index) && String(s.supplier).trim().toLowerCase() === incoming.supplier.toLowerCase())) {
      throw purchaseApiError(409, "A supplier with this name already exists.", "DUPLICATE_SUPPLIER")
    }
    if (body.mode === "create") suppliers.push(incoming)
    else suppliers[index] = { ...suppliers[index], ...incoming }
    return { ok: true, supplier: incoming, suppliers }
  })
})
