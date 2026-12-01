// Shared by the purchase form and API. Amounts are grams; conversion is AUD per
// unit of the order currency. Keep full precision until displaying the result.
import { currencySymbol as internationalCurrencySymbol } from './internationalOptions.js'
export const PURCHASE_COUNTRIES = [
  { value: "AU", title: "AU - Australia", currency: "AUD" },
  { value: "NZ", title: "NZ - New Zealand", currency: "NZD" },
  { value: "US", title: "US - United States", currency: "USD" },
  { value: "FR", title: "FR - France", currency: "EUR" },
  { value: "TH", title: "TH - Thailand", currency: "THB" },
  { value: "CN", title: "CN - China", currency: "CNY" }
]
export const PURCHASE_CURRENCIES = ["AUD", "USD", "NZD", "EUR", "THB", "CNY"]
export const PURCHASE_PAYMENT_METHODS = ["PP", "AMEX", "CC", "BANK"]
export const PURCHASE_SHIPPING_COMPANIES = ["Fedex", "DHL", "UPS", "USPS", "Other"]
export const AICIS_CATEGORIES = ["Listed", "Exempted", "Exempted; NC", "Reported", "Unverified - mixture", "AU Supplier"]
const INGREDIENT_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N}\s\-,()\[\]'"\u2032\u2033\u2019:;]*$/u
const DECIMAL_PATTERN = /^(?:\d+(?:\.\d*)?|\.\d+)$/

export function currencyForCountry(country) {
  return PURCHASE_COUNTRIES.find(item => item.value === country)?.currency || "AUD"
}
export function currencySymbol(currency) {
  return internationalCurrencySymbol(currency)
}
export function normaliseCurrency(value) {
  const currency = String(value || "").trim().toUpperCase()
  return currency === "EURO" ? "EUR" : currency
}
export function normalisePaymentSource(value) {
  return typeof value === "string" ? value.trim().toUpperCase() : ""
}
export function validPaymentSource(value) {
  return PURCHASE_PAYMENT_METHODS.includes(normalisePaymentSource(value))
}
export function normaliseShippingCompany(value) {
  const company = typeof value === "string" ? value.trim() : ""
  return PURCHASE_SHIPPING_COMPANIES.find(item => item.toLowerCase() === company.toLowerCase()) || company
}
export function validShippingCompany(value) {
  if (value == null) return true
  if (typeof value !== "string") return false
  const company = normaliseShippingCompany(value)
  return company === "" || PURCHASE_SHIPPING_COMPANIES.includes(company)
}
export function nextSupplierId(suppliers) {
  return Math.max(-1, ...suppliers.map(item => Number(item.id)).filter(Number.isSafeInteger)) + 1
}
export function normaliseSupplier(value) {
  value = value && typeof value === "object" ? value : {}
  const list = input => [...new Set((Array.isArray(input) ? input : [input])
    .flatMap(item => String(item || "").split(",")).map(item => item.trim().toUpperCase()).filter(Boolean))]
  return {
    id: Number(value.id),
    supplier: String(value.supplier || "").trim(),
    country: String(value.country || "").trim().toUpperCase(),
    defaultCurrency: normaliseCurrency(value.defaultCurrency),
    acceptedCurrency: [...new Set(list(value.acceptedCurrency).map(normaliseCurrency))],
    paymentMethods: list(value.paymentMethods),
    defaultPayment: String(value.defaultPayment || "").trim().toUpperCase()
  }
}
export function supplierErrors(value) {
  const s = normaliseSupplier(value)
  const errors = []
  if (!Number.isSafeInteger(s.id) || s.id < 0) errors.push("Supplier ID must be a non-negative integer.")
  if (!s.supplier || s.supplier.length > 120) errors.push("Enter a supplier name of up to 120 characters.")
  if (!PURCHASE_COUNTRIES.some(c => c.value === s.country)) errors.push("Select a country from the list.")
  if (!PURCHASE_CURRENCIES.includes(s.defaultCurrency)) errors.push("Select a default currency.")
  if (!s.acceptedCurrency.length || s.acceptedCurrency.some(c => !PURCHASE_CURRENCIES.includes(c)) || !s.acceptedCurrency.includes(s.defaultCurrency)) {
    errors.push("Accepted currencies must include the default currency.")
  }
  if (!s.paymentMethods.length || s.paymentMethods.some(p => !PURCHASE_PAYMENT_METHODS.includes(p)) || !s.paymentMethods.includes(s.defaultPayment)) {
    errors.push("Payment methods must include the default payment method.")
  }
  return errors
}
export function cleanIngredientName(value) {
  return String(value || "").replace(/[^\p{L}\p{N}\s\-,()\[\]'"\u2032\u2033\u2019:;]/gu, "").replace(/^[^\p{L}\p{N}]+/u, "")
}
export function validIngredientName(value) {
  return INGREDIENT_PATTERN.test(String(value || "").trim())
}
export function validCas(value) {
  const cas = String(value || "").trim()
  if (!/^[1-9]\d{1,6}-\d{2}-\d$/.test(cas)) return false
  const digits = cas.replace(/-/g, "")
  const check = Number(digits.slice(-1))
  return [...digits.slice(0, -1)].reverse().reduce((sum, digit, index) => sum + Number(digit) * (index + 1), 0) % 10 === check
}
// Match the ingredient editor's alphanumeric CAS labels, including MIXTURE.
export function cleanPurchaseCas(value) {
  return String(value ?? "").toUpperCase().replace(/[^A-Z0-9-]/g, "")
}
export function validPurchaseCas(value) {
  const cas = String(value ?? "").trim()
  if (!cas) return true
  if (cas.length > 120 || !/^[A-Z0-9-]+$/i.test(cas)) return false
  return /[A-Z]/i.test(cas) || validCas(cas)
}
export function formatPurchaseDate(value) {
  const digits = String(value || "").replace(/\D/g, "").slice(0, 8)
  // Append each separator as soon as its preceding group is complete.
  if (digits.length < 2) return digits
  if (digits.length < 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}
export function validPurchaseDate(value) {
  if (!/^\d{2}\/\d{2}\/\d{4}$/.test(String(value || ""))) return false
  const [day, month, year] = value.split("/").map(Number)
  if (year < 1000 || year > 9999) return false
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}
export function dateSortKey(value) {
  return validPurchaseDate(value) ? value.split("/").reverse().join("") : ""
}
export function purchaseDeliveryDateError(purchaseDate, deliveryDate) {
  if (deliveryDate == null || deliveryDate === "") return ""
  if (typeof deliveryDate !== "string" || !validPurchaseDate(deliveryDate)) return "Enter a valid delivery date as DD/MM/YYYY."
  if (!validPurchaseDate(purchaseDate)) return "The order needs a valid purchase date before a delivery date can be saved."
  if (dateSortKey(deliveryDate) < dateSortKey(purchaseDate)) return "Delivery date cannot be earlier than the purchase date."
  return ""
}
export function purchaseLeadTime(purchaseDate, deliveryDate) {
  if (!deliveryDate || !validPurchaseDate(purchaseDate) || purchaseDeliveryDateError(purchaseDate, deliveryDate)) return null
  const utcDate = value => {
    const [day, month, year] = value.split("/").map(Number)
    return Date.UTC(year, month - 1, day)
  }
  // Calendar days must not vary when local daylight-saving time changes.
  return (utcDate(deliveryDate) - utcDate(purchaseDate)) / 86400000
}
export function cleanDecimal(value, places = 8) {
  const parts = String(value ?? "").replace(/[^\d.]/g, "").split(".")
  return parts[0] + (parts.length > 1 ? "." + parts.slice(1).join("").slice(0, places) : "")
}
export function validDecimal(value, positive = false) {
  const raw = String(value ?? "").trim()
  const number = Number(raw)
  return DECIMAL_PATTERN.test(raw) && Number.isFinite(number) && (positive ? number > 0 : number >= 0)
}
export function purchaseItemErrors(item, { requireAicis = false } = {}) {
  item = item && typeof item === "object" ? item : {}
  const errors = {}
  if (!validIngredientName(item.ingredient)) errors.ingredient = "Start with a letter or number. Use letters, numbers, spaces, -, comma, parentheses, brackets, primes, : or ;."
  // Text labels are allowed; numeric CAS numbers still require a valid checksum.
  if (!validPurchaseCas(item.cas)) errors.cas = "Enter a valid CAS number or an alphanumeric label such as MIXTURE."
  if (item.concentration != null && (!validDecimal(item.concentration) || Number(item.concentration) > 100)) errors.concentration = "Enter a concentration from 0 to 100%."
  if (item.solvent != null && (typeof item.solvent !== "string" || item.solvent.length > 120)) errors.solvent = "Enter a solvent name of up to 120 characters."
  if (!validDecimal(item.cost)) errors.cost = "Enter a cost of 0 or more."
  if (!/^\d+$/.test(String(item.amount ?? "")) || !Number.isSafeInteger(Number(item.amount)) || Number(item.amount) <= 0) errors.amount = "Enter a whole number of grams greater than 0."
  // AICIS is optional outside Australia. Keep blank categories readable if the display setting changes later.
  if ((requireAicis || item.aicisCategory != null && item.aicisCategory !== '') && !AICIS_CATEGORIES.includes(item.aicisCategory)) errors.aicisCategory = "Select a category."
  return errors
}
export function purchaseDetailsErrors(order) {
  order = order && typeof order === "object" ? order : {}
  const errors = {}
  if (!validPurchaseDate(order.purchaseDate)) errors.purchaseDate = "Enter a valid purchase date as DD/MM/YYYY."
  if (order.paymentSource != null && !validPaymentSource(order.paymentSource)) errors.paymentSource = "Select a payment source."
  if (!validShippingCompany(order.shippingCompany)) errors.shippingCompany = "Select a shipping company from the list."
  const deliveryError = purchaseDeliveryDateError(order.purchaseDate, order.deliveryDate)
  if (deliveryError) errors.deliveryDate = deliveryError
  return errors
}
export function purchaseErrors(order, options = {}) {
  order = order && typeof order === "object" ? order : {}
  const errors = []
  if (order.supplierId === null || order.supplierId === "" || !Number.isSafeInteger(Number(order.supplierId)) || Number(order.supplierId) < 0) errors.push("Select a supplier.")
  if (!PURCHASE_COUNTRIES.some(c => c.value === order.country)) errors.push("Select a country.")
  if (!PURCHASE_CURRENCIES.includes(order.currency)) errors.push("Select a currency.")
  if (!validDecimal(order.shippingCost)) errors.push("Enter a shipping cost of 0 or more.")
  errors.push(...Object.values(purchaseDetailsErrors(order)))
  if (order.currency !== "AUD" && !validDecimal(order.conversionRate, true)) errors.push("Enter a conversion rate greater than 0.")
  if (order.conversionRateEstimated != null && typeof order.conversionRateEstimated !== "boolean") errors.push("Choose whether the conversion rate is estimated.")
  if (!Array.isArray(order.items) || !order.items.length) errors.push("Add at least one ingredient.")
  else order.items.forEach((item, i) => {
    if (Object.keys(purchaseItemErrors(item, options)).length) errors.push(`Check the highlighted fields in row ${i + 1}.`)
  })
  const totals = calculatePurchase(order.items || [], order.shippingCost, order.conversionRate, order.currency)
  if (![totals.totalWeight, totals.totalCost, totals.totalAud].every(Number.isFinite)) errors.push("The order totals are too large.")
  return errors
}
export function calculatePurchase(items, shippingCost, conversionRate, currency) {
  items = Array.isArray(items) ? items.map(item => item && typeof item === "object" ? item : {}) : []
  const finite = value => Number.isFinite(Number(value)) && Number(value) >= 0 ? Number(value) : 0
  const shipping = finite(shippingCost)
  const rate = currency === "AUD" ? 1 : finite(conversionRate)
  const totalWeight = items.reduce((sum, item) => sum + finite(item.amount), 0)
  const itemCost = items.reduce((sum, item) => sum + finite(item.cost), 0)
  const rows = items.map(item => {
    const amount = finite(item.amount)
    const shippingShare = totalWeight > 0 ? shipping * amount / totalWeight : 0
    const adjustedCost = finite(item.cost) + shippingShare
    const adjustedAud = adjustedCost * rate
    return { shippingShare, adjustedCost, adjustedAud, audPerGram: amount > 0 ? adjustedAud / amount : 0 }
  })
  return { rows, totalWeight, itemCost, shippingCost: shipping, totalCost: itemCost + shipping, totalAud: (itemCost + shipping) * rate }
}
