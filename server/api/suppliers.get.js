import { readPurchaseData } from "~~/server/utils/purchasesStore.js"

export default defineEventHandler(async () => ({ suppliers: await readPurchaseData("suppliers") }))
