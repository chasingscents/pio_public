import { normalisePaymentSource, validPaymentSource } from "~~/utils/purchases.js"
import { purchaseApiError, updatePurchaseData } from "~~/server/utils/purchasesStore.js"

export default defineEventHandler(async event => {
  const body = await readBody(event)
  if (!body || Array.isArray(body) || typeof body.orderId !== "string" || !body.orderId.trim() || !validPaymentSource(body.paymentSource)) {
    throw purchaseApiError(400, "Choose an order and select PP, AMEX, CC, or Bank as its payment source.", "VALIDATION")
  }
  const orderId = body.orderId.trim()
  const paymentSource = normalisePaymentSource(body.paymentSource)
  return updatePurchaseData("purchases", orders => {
    const order = orders.find(order => order.id === orderId)
    if (!order) throw purchaseApiError(404, "This order no longer exists.", "ORDER_MISSING")
    order.paymentSource = paymentSource
    return { ok: true, order }
  })
})
