import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { linkPurchaseIngredient, purchaseSupplierKey } from "~~/utils/purchaseCatalogue.js"
import { purchaseEditValuesEqual } from "~~/utils/purchaseOrderEdits.js"
import { purchaseApiError, updatePurchaseData } from "~~/server/utils/purchasesStore.js"

export default defineEventHandler(async event => {
  const body = await readBody(event)
  const orderId = String(body?.orderId || "").trim()
  const ingredientId = String(body?.ingredientId ?? "").trim()
  const ingredientKey = String(body?.ingredientKey ?? "").trim()
  const itemIndex = body?.itemIndex
  if (!orderId || !Number.isSafeInteger(itemIndex) || itemIndex < 0 || (!ingredientId && !ingredientKey)) {
    throw purchaseApiError(400, "Choose an order item and a saved ingredient.", "VALIDATION")
  }
  if (body.expectedItem !== undefined && (!body.expectedItem || typeof body.expectedItem !== "object" || Array.isArray(body.expectedItem))) {
    throw purchaseApiError(400, "Load the order item before linking its ingredient.", "VALIDATION")
  }
  let catalogue
  try {
    catalogue = JSON.parse((await readFile(join(process.cwd(), "assets", "data", "ingredients.json"), "utf8")).replace(/^\uFEFF/, ""))
    if (!Array.isArray(catalogue)) throw new Error("Expected an ingredient array")
  } catch {
    throw purchaseApiError(500, "The ingredients list could not be read. The order has not been changed.", "INGREDIENTS_UNAVAILABLE")
  }
  const matches = catalogue.filter(stock => stock && (ingredientId
    ? String(stock.id ?? "").trim() === ingredientId
    : String(stock.key ?? "").trim() === ingredientKey))
  if (matches.length !== 1) throw purchaseApiError(409, "The saved ingredient could not be uniquely identified.", "INGREDIENT_CONFLICT")
  const ingredient = matches[0]
  return updatePurchaseData("purchases", orders => {
    const order = orders.find(order => order.id === orderId)
    if (!order || !Array.isArray(order.items) || !order.items[itemIndex]) throw purchaseApiError(404, "This order item no longer exists.", "ORDER_ITEM_MISSING")
    if (purchaseSupplierKey(ingredient.supplier) !== purchaseSupplierKey(order.supplier)) {
      throw purchaseApiError(400, "The ingredient was saved for a different supplier.", "SUPPLIER_MISMATCH")
    }
    const current = order.items[itemIndex]
    if (body.expectedItem && !purchaseEditValuesEqual(current, body.expectedItem) &&
      !purchaseEditValuesEqual(current, linkPurchaseIngredient(body.expectedItem, ingredient, order.supplier))) {
      throw purchaseApiError(409, "This order item changed in another window. Reopen the order before linking its ingredient.", "ORDER_CONFLICT")
    }
    order.items[itemIndex] = linkPurchaseIngredient(current, ingredient, order.supplier)
    return { ok: true, order }
  })
})
