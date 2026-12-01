import { purchaseErrors, calculatePurchase, normalisePaymentSource, normaliseShippingCompany } from "~~/utils/purchases.js"
import { purchaseApiError, readPurchaseData, updatePurchaseData } from "~~/server/utils/purchasesStore.js"

export default defineEventHandler(async event => {
  const body = await readBody(event)
  if (!body || typeof body !== "object" || !Array.isArray(body.items) || body.items.some(item => !item || typeof item !== "object")) throw purchaseApiError(400, "Supply an order with ingredient rows.", "VALIDATION")
  if (!/^[a-zA-Z0-9-]{8,80}$/.test(body.id || "")) throw purchaseApiError(400, "An order reference is required.", "VALIDATION")
  const errors = purchaseErrors(body)
  if (errors.length) throw purchaseApiError(400, errors.join(" "), "VALIDATION")
  const suppliers = await readPurchaseData("suppliers")
  const supplier = suppliers.find(s => Number(s.id) === Number(body.supplierId))
  if (!supplier) throw purchaseApiError(400, "Save the supplier before logging the order.", "SUPPLIER_MISSING")
  return updatePurchaseData("purchases", orders => {
    // Retrying the same request must not log a second order.
    const previous = orders.find(order => order.id === body.id)
    if (previous) return { ok: true, order: previous }
    const order = {
      id: body.id,
      supplierId: Number(supplier.id),
      supplier: supplier.supplier,
      country: body.country,
      currency: body.currency,
      shippingCost: Number(body.shippingCost),
      purchaseDate: body.purchaseDate,
      ...(body.paymentSource == null ? {} : { paymentSource: normalisePaymentSource(body.paymentSource) }),
      ...(body.shippingCompany == null ? {} : { shippingCompany: normaliseShippingCompany(body.shippingCompany) }),
      conversionRate: body.currency === "AUD" ? 1 : Number(body.conversionRate),
      conversionRateEstimated: body.conversionRateEstimated === true,
      items: body.items.map(item => ({
        ingredient: String(item.ingredient).trim(), cas: String(item.cas || "").trim(),
        ...(item.concentration == null ? {} : { concentration: Number(item.concentration) }),
        ...(item.solvent == null ? {} : { solvent: String(item.solvent).trim() }),
        cost: Number(item.cost), amount: Number(item.amount), aicisCategory: item.aicisCategory,
        supplier: supplier.supplier,
        ingredientId: item.ingredientId == null ? null : String(item.ingredientId).trim(),
        ingredientKey: item.ingredientKey == null ? null : String(item.ingredientKey).trim()
      })),
      createdAt: new Date().toISOString()
    }
    order.totals = calculatePurchase(order.items, order.shippingCost, order.conversionRate, order.currency)
    orders.push(order)
    return { ok: true, order }
  })
})
