import { normaliseShippingCompany, validShippingCompany } from "~~/utils/purchases.js"
import { purchaseApiError, updatePurchaseData } from "~~/server/utils/purchasesStore.js"

export default defineEventHandler(async event => {
  const body = await readBody(event)
  if (!body || Array.isArray(body) || typeof body.orderId !== "string" || !body.orderId.trim() || typeof body.shippingCompany !== "string" || !validShippingCompany(body.shippingCompany)) {
    throw purchaseApiError(400, "Choose an order and select Fedex, DHL, UPS, USPS, or Other, or leave the shipping company blank.", "VALIDATION")
  }
  const orderId = body.orderId.trim()
  const shippingCompany = normaliseShippingCompany(body.shippingCompany)
  return updatePurchaseData("purchases", orders => {
    const order = orders.find(order => order.id === orderId)
    if (!order) throw purchaseApiError(404, "This order no longer exists.", "ORDER_MISSING")
    order.shippingCompany = shippingCompany
    return { ok: true, order }
  })
})
