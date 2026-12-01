import { readPurchaseData } from "~~/server/utils/purchasesStore.js"

export default defineEventHandler(async () => ({ orders: await readPurchaseData("purchases") }))
