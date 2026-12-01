import { purchaseDeliveryDateError } from "~~/utils/purchases.js"
import { purchaseApiError, updatePurchaseData } from "~~/server/utils/purchasesStore.js"

export default defineEventHandler(async event => {
  const body = await readBody(event)
  if (!body || Array.isArray(body) || typeof body.orderId !== "string" || !body.orderId.trim() || typeof body.deliveryDate !== "string") {
    throw purchaseApiError(400, "Choose an order and supply its delivery date, or leave the date blank.", "VALIDATION")
  }
  const orderId = body.orderId.trim()
  const deliveryDate = body.deliveryDate.trim()
  return updatePurchaseData("purchases", orders => {
    const order = orders.find(order => order.id === orderId)
    if (!order) throw purchaseApiError(404, "This order no longer exists.", "ORDER_MISSING")
    const error = purchaseDeliveryDateError(order.purchaseDate, deliveryDate)
    if (error) throw purchaseApiError(400, error, "VALIDATION")
    // Change only the delivery date; retain totals, ingredient links and other order details.
    order.deliveryDate = deliveryDate
    return { ok: true, order }
  })
})
