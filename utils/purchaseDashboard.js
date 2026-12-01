import { AICIS_CATEGORIES, calculatePurchase, dateSortKey, purchaseLeadTime } from "./purchases.js"
import { purchaseSupplierKey } from "./purchaseCatalogue.js"

export const AICIS_REPORTING_PERIOD = Object.freeze({
  startDate: "01/09/2025",
  endDate: "31/08/2026",
  label: "1 September 2025 - 31 August 2026"
})

const shortMonths = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
function reportingPeriod(today, startMonth, requestedYear) {
  const todayKey = dateSortKey(today)
  if (!todayKey) return null
  const currentStartYear = Number(todayKey.slice(0, 4)) - (Number(todayKey.slice(4, 6)) - 1 < startMonth ? 1 : 0)
  const startYear = Math.max(1000, Math.min(currentStartYear, Number.isSafeInteger(requestedYear) ? requestedYear : currentStartYear))
  const startDate = `01/${String(startMonth + 1).padStart(2, "0")}/${startYear}`
  const lastDay = new Date(Date.UTC(startYear + 1, startMonth, 0))
  const fullEndDate = `${String(lastDay.getUTCDate()).padStart(2, "0")}/${String(lastDay.getUTCMonth() + 1).padStart(2, "0")}/${lastDay.getUTCFullYear()}`
  const isCurrent = startYear === currentStartYear
  const labelDate = value => { const [day, month, year] = value.split("/"); return `${Number(day)} ${shortMonths[Number(month) - 1]} ${year}` }
  return {
    startYear, startMonth, currentStartYear, startDate, fullEndDate,
    endDate: isCurrent ? today : fullEndDate,
    isCurrent, isPrevious: startYear === currentStartYear - 1,
    yearLabel: startMonth === 0 ? String(startYear) : `${startYear}-${startYear + 1}`,
    label: `${labelDate(startDate)} - ${isCurrent ? "Current" : labelDate(fullEndDate)}`
  }
}

export function purchaseYearPeriod(today, mode = "calendar", startYear) {
  const period = reportingPeriod(today, mode === "financial" ? 6 : 0, startYear)
  if (!period) return null
  const name = period.isCurrent ? "Current Year" : period.isPrevious ? "Previous Year" : mode === "financial" ? "Financial Year" : "Calendar Year"
  return { ...period, title: `${name} (${period.yearLabel})` }
}

export function aicisYearPeriod(today, startYear) {
  return reportingPeriod(today, 8, startYear)
}

export function buildAnnualPurchaseSummary(orders, period) {
  const summary = { totalAud: 0, shippingAud: 0, monthlyTotals: Array(12).fill(0) }
  const startKey = dateSortKey(period?.startDate), endKey = dateSortKey(period?.endDate)
  if (!startKey || !endKey || startKey > endKey) return summary
  const startMonth = Number(startKey.slice(4, 6)) - 1
  for (const order of Array.isArray(orders) ? orders : []) {
    if (!order || typeof order !== "object") continue
    const date = dateSortKey(order.purchaseDate)
    if (!date || date < startKey || date > endKey) continue
    const totalAud = calculatePurchase(order.items, order.shippingCost, order.conversionRate, order.currency).totalAud
    if (!Number.isFinite(totalAud)) continue
    const shippingAud = calculatePurchase([], order.shippingCost, order.conversionRate, order.currency).totalAud
    summary.totalAud += totalAud
    if (Number.isFinite(shippingAud)) summary.shippingAud += shippingAud
    summary.monthlyTotals[(Number(date.slice(4, 6)) - 1 - startMonth + 12) % 12] += totalAud
  }
  return summary
}

const aicisCategoryKey = value => typeof value === "string"
  ? value.trim().toLowerCase().replace(/\s+/g, " ").replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s*-\s*/g, "-").replace(/\s*;\s*/g, ";")
  : ""
const aicisCategoryNames = new Map(AICIS_CATEGORIES.map(category => [aicisCategoryKey(category), category]))

export function normalisePurchaseAicisCategory(value) {
  return aicisCategoryNames.get(aicisCategoryKey(value)) || "Uncategorised"
}

export function normaliseAicisCas(value) {
  if (typeof value !== "string") return ""
  const cas = value.trim().replace(/[\u2010-\u2015\u2212]/g, "-").replace(/\s+/g, "")
  return /^\d{2,7}-\d{2}-\d$/.test(cas) ? cas : ""
}

export function buildAicisCasIndex(inventory) {
  const chemicals = Array.isArray(inventory?.chemicals) ? inventory.chemicals : []
  return new Set(chemicals.map(chemical => normaliseAicisCas(chemical?.cas)).filter(Boolean))
}

export function buildAicisPurchaseSummary(orders, listedCas = new Set(), period = AICIS_REPORTING_PERIOD) {
  const rows = AICIS_CATEGORIES.map(category => ({ category, totalAud: 0, totalGrams: 0 }))
  const byCategory = new Map(rows.map(row => [row.category, row]))
  const startKey = dateSortKey(period?.startDate)
  const endKey = dateSortKey(period?.endDate)
  if (!startKey || !endKey || startKey > endKey) return rows
  let uncategorised
  for (const order of Array.isArray(orders) ? orders : []) {
    if (!order || typeof order !== "object") continue
    const dateKey = dateSortKey(order.purchaseDate)
    if (!dateKey || dateKey < startKey || dateKey > endKey) continue
    const items = Array.isArray(order.items) ? order.items : []
    const totals = calculatePurchase(items, order.shippingCost, order.conversionRate, order.currency)
    items.forEach((item, index) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return
      const grams = Number(item.amount)
      const aud = totals.rows[index].adjustedAud
      if (!Number.isFinite(grams) || grams <= 0 || !Number.isFinite(aud)) return
      const casValues = Array.isArray(item.cas) ? item.cas : [item.cas]
      const isListed = casValues.some(value => {
        const cas = normaliseAicisCas(value)
        return cas && listedCas.has(cas)
      })
      // Inventory matches add Listed detection; a missing match does not erase
      // a category already saved on the purchase, including Listed mixtures.
      const category = isListed ? "Listed" : normalisePurchaseAicisCategory(item.aicisCategory)
      let row = byCategory.get(category)
      if (!row) {
        // Keep older orders with missing or unrecognised categories visible.
        if (!uncategorised) {
          uncategorised = { category: "Uncategorised", totalAud: 0, totalGrams: 0 }
          rows.push(uncategorised)
        }
        row = uncategorised
      }
      row.totalAud += aud
      row.totalGrams += grams
    })
  }
  return rows
}

const supplierSort = new Intl.Collator("en-AU", { numeric: true, sensitivity: "base" })
const supplierId = value => {
  if (value == null || !["string", "number"].includes(typeof value) || String(value).trim() === "") return null
  const id = Number(value)
  return Number.isSafeInteger(id) && id >= 0 ? id : null
}

export function purchaseDashboardDate(now = new Date()) {
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Australia/Sydney" }).format(now)
}

export function buildSupplierPurchaseSummary(suppliers, orders, today) {
  const groups = new Map(), byId = new Map(), byName = new Map()
  const todayKey = dateSortKey(today)
  const currentYear = todayKey.slice(0, 4)
  function addGroup(name, id) {
    const nameKey = purchaseSupplierKey(name)
    const key = id == null ? `name-${nameKey}` : `id-${id}`
    if (groups.has(key)) return groups.get(key)
    const group = { key, supplier: name || "Unknown supplier", leadTotal: 0, leadCount: 0, spendTotal: 0, spendCount: 0, ordersThisYear: 0, lastDate: "", lastKey: "" }
    groups.set(key, group)
    if (id != null) byId.set(id, group)
    if (nameKey && !byName.has(nameKey)) byName.set(nameKey, group)
    return group
  }
  for (const supplier of Array.isArray(suppliers) ? suppliers : []) {
    if (!supplier || typeof supplier !== "object") continue
    const name = String(supplier.supplier || "").trim()
    if (name) addGroup(name, supplierId(supplier.id))
  }
  for (const order of Array.isArray(orders) ? orders : []) {
    if (!order || typeof order !== "object") continue
    const id = supplierId(order.supplierId)
    const name = String(order.supplier || "").trim()
    const group = (id == null ? null : byId.get(id)) || byName.get(purchaseSupplierKey(name)) || addGroup(name, id)
    const dateKey = dateSortKey(order.purchaseDate)
    if (currentYear && dateKey.slice(0, 4) === currentYear) group.ordersThisYear++
    if (dateKey && todayKey && dateKey <= todayKey && dateKey > group.lastKey) {
      group.lastDate = order.purchaseDate
      group.lastKey = dateKey
    }
    const lead = purchaseLeadTime(order.purchaseDate, order.deliveryDate)
    if (lead != null) { group.leadTotal += lead; group.leadCount++ }
    const spend = calculatePurchase(order.items, order.shippingCost, order.conversionRate, order.currency).totalAud
    if (Number.isFinite(spend)) { group.spendTotal += spend; group.spendCount++ }
  }
  return [...groups.values()].map(group => ({
    key: group.key,
    supplier: group.supplier,
    averageLeadTime: group.leadCount ? group.leadTotal / group.leadCount : null,
    averageSpendAud: group.spendCount ? group.spendTotal / group.spendCount : null,
    ordersThisYear: group.ordersThisYear,
    daysSinceLastPurchase: group.lastDate ? purchaseLeadTime(group.lastDate, today) : null
  })).sort((a, b) => supplierSort.compare(a.supplier, b.supplier))
}
