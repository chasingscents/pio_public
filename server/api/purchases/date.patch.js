import { purchaseDeliveryDateError, validPurchaseDate } from "~~/utils/purchases.js"
import { purchaseApiError, updatePurchaseData } from "~~/server/utils/purchasesStore.js"

export default defineEventHandler(async event => {
  const body = await readBody(event)
  if (!body || Array.isArray(body) || typeof body.orderId !== "string" || !body.orderId.trim() || typeof body.purchaseDate !== "string" || !validPurchaseDate(body.purchaseDate)) {
    throw purchaseApiError(400, "Choose an order and enter a valid purchase date as DD/MM/YYYY.", "VALIDATION")
  }
  const orderId = body.orderId.trim()
  const purchaseDate = body.purchaseDate
  return updatePurchaseData("purchases", orders => {
    const order = orders.find(order => order.id === orderId)
    if (!order) throw purchaseApiError(404, "This order no longer exists.", "ORDER_MISSING")
    const error = purchaseDeliveryDateError(purchaseDate, order.deliveryDate)
    if (error) throw purchaseApiError(400, validPurchaseDate(order.deliveryDate) ? "Purchase date cannot be later than the delivery date." : error, "VALIDATION")
    order.purchaseDate = purchaseDate
    return { ok: true, order }
  })
})
