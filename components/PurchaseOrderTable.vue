<template>
  <div class="purchase-order-grid">
    <div class="purchase-table-scroll" tabindex="0" aria-label="Purchase order ingredients">
      <table class="purchase-table" :class="{ 'is-aud': currency === 'AUD', 'without-aicis': hideAustralianRegulatoryData }">
        <thead>
          <tr>
            <th scope="col" class="number-col">#</th>
            <th scope="col" class="ingredient-col">Ingredient</th>
            <th scope="col" class="cas-col">CAS</th>
            <th scope="col" class="concentration-col" aria-label="Concentration in percent">Conc (%)</th>
            <th scope="col" class="solvent-col">Solvent</th>
            <th scope="col" class="cost-col" :aria-label="`Cost in ${currency}`">{{ currency }}</th>
            <th scope="col" class="amount-col" aria-label="Amount in grams">(g)</th>
            <th scope="col" class="adjusted-cost-header" :aria-label="`Adjusted cost in ${currency}`">
              A.{{ currency }}
              <v-tooltip text="Adjusted costs include shipping cost allocated by ingredient weight." location="top">
                <template #activator="{ props: tipProps }"><v-icon v-bind="tipProps" icon="mdi-help-circle-outline" size="14" class="ml-1" tabindex="0" aria-label="About adjusted costs" /></template>
              </v-tooltip>
            </th>
            <th v-if="currency !== appCurrency" scope="col" class="adjusted-aud-col"  :aria-label="`Adjusted cost in ${appCurrency}`">A.{{ appCurrency }}</th>
            <th scope="col" class="unit-cost-col">{{ appCurrency }}/g</th>
            <th v-if="!hideAustralianRegulatoryData" scope="col" class="category-col" aria-label="AICIS Category">AICIS</th>
            <th v-if="!readonly" scope="col" class="action-col"><span class="sr-only">Remove row</span></th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="(item, index) in modelValue" :key="item._rowId || index">
            <td class="number-col"><input :value="index + 1" disabled :aria-label="`Row ${index + 1}`" /></td>
            <td class="ingredient-col" @keydown.shift.tab="onIngredientShiftTab($event, index)">
              <PurchaseIngredientLookup :model-value="item.ingredient" :suggestions="catalogueIndex.nameSuggestions" :readonly="readonly" :maxlength="300" :aria-label="`Ingredient, row ${index + 1}`" :aria-invalid="!!errorFor(item, index, 'ingredient')" placeholder="Ingredient name" @update:model-value="setLookupValue(index, 'ingredient', $event)" @commit="completeCatalogueField(index, 'ingredient', $event)" @blur="touch(index, 'ingredient')" />
              <div v-if="showMissingIngredients && hasPurchaseIngredientName(item) && item.ingredientMatchDismissed === true" class="missing-purchase-ingredient">
                <span class="text-medium-emphasis text-caption">Ingredient matching dismissed.</span>
                <v-btn color="btnEdit" variant="text" size="x-small" :disabled="addingIngredient || ingredientMatchDisabled" :aria-label="`Undo Do not use for ${item.ingredient}, row ${index + 1}`" @click="changeIngredientMatchDismissed(index, false)">Undo</v-btn>
              </div>
              <div v-else-if="showMissingIngredients && hasPurchaseIngredientName(item) && purchaseIngredientNeedsMatch(item, catalogueIndex, supplier)" class="missing-purchase-ingredient">
                <span class="text-error text-caption">Unmatched in ingredients.json for this supplier.</span>
                <v-btn color="btnAdd" variant="flat" size="x-small" :disabled="addingIngredient" :aria-label="`Add ${item.ingredient} from ${supplier} to ingredients`" @click="emit('add-ingredient', { item, index })">Add ingredient</v-btn>
                <v-btn color="btnEdit" variant="tonal" size="x-small" :disabled="addingIngredient" :aria-label="`Override an existing ingredient matching CAS ${item.cas}`" @click="emit('override-ingredient', { item, index })">Override existing</v-btn>
                <v-btn color="btnSubtle" variant="flat" size="x-small" :disabled="addingIngredient || ingredientMatchDisabled" :aria-label="`Do not use ${item.ingredient} for ingredient matching, row ${index + 1}`" @click="changeIngredientMatchDismissed(index, true)">Do not use</v-btn>
              </div>
              <small v-if="errorFor(item, index, 'ingredient')" class="field-error">{{ errorFor(item, index, 'ingredient') }}</small>
            </td>
            <td class="cas-col">
              <PurchaseIngredientLookup :model-value="item.cas" :suggestions="catalogueIndex.casSuggestions" kind="cas" :readonly="readonly" :maxlength="120" :aria-label="`CAS, row ${index + 1}`" :aria-invalid="!!errorFor(item, index, 'cas')" placeholder="CAS or MIXTURE" @update:model-value="setLookupValue(index, 'cas', $event)" @commit="completeCatalogueField(index, 'cas', $event)" @blur="touch(index, 'cas')" />
              <small v-if="errorFor(item, index, 'cas')" class="field-error">{{ errorFor(item, index, 'cas') }}</small>
            </td>
            <td class="concentration-col">
              <input :value="item.concentration ?? (readonly ? '' : 100)" :readonly="readonly" inputmode="decimal" :aria-label="`Concentration in percent, row ${index + 1}`" :aria-invalid="!!errorFor(item, index, 'concentration')" :placeholder="readonly ? '-' : '100'" @input="setField(index, 'concentration', $event)" @blur="touch(index, 'concentration')" />
              <small v-if="errorFor(item, index, 'concentration')" class="field-error">{{ errorFor(item, index, 'concentration') }}</small>
            </td>
            <td class="solvent-col">
              <input :value="item.solvent || ''" :readonly="readonly" maxlength="120" :aria-label="`Solvent, row ${index + 1}`" :aria-invalid="!!errorFor(item, index, 'solvent')" placeholder="-" @input="setField(index, 'solvent', $event)" @blur="touch(index, 'solvent')" />
              <small v-if="errorFor(item, index, 'solvent')" class="field-error">{{ errorFor(item, index, 'solvent') }}</small>
            </td>
            <td>
              <input :value="item.cost" :readonly="readonly" inputmode="decimal" :aria-label="`Cost in ${currency}, row ${index + 1}`" :aria-invalid="!!errorFor(item, index, 'cost')" placeholder="0.00" @input="setField(index, 'cost', $event)" @blur="touch(index, 'cost')" />
              <small v-if="errorFor(item, index, 'cost')" class="field-error">{{ errorFor(item, index, 'cost') }}</small>
            </td>
            <td class="amount-col">
              <input :value="item.amount" :readonly="readonly" inputmode="numeric" :aria-label="`Amount in grams, row ${index + 1}`" :aria-invalid="!!errorFor(item, index, 'amount')" placeholder="Grams" @input="setField(index, 'amount', $event)" @blur="touch(index, 'amount')" @keydown.tab="hideAustralianRegulatoryData && onCategoryTab($event, index)" />
              <small v-if="errorFor(item, index, 'amount')" class="field-error">{{ errorFor(item, index, 'amount') }}</small>
            </td>
            <td class="calculated"><output :aria-label="`Adjusted cost in ${currency}, row ${index + 1}`">{{ rowReady(item) ? number(totals.rows[index].adjustedCost, 4) : '-' }}</output></td>
            <td v-if="currency !== appCurrency" class="calculated"><output :aria-label="`Adjusted cost in ${appCurrency}, row ${index + 1}`">{{ rowReady(item) && rateReady ? reportNumber(totals.rows[index].adjustedAud, 4) : '-' }}</output></td>
            <td class="calculated"><output :aria-label="`${appCurrency} per gram, row ${index + 1}`">{{ rowReady(item) && rateReady ? reportNumber(totals.rows[index].audPerGram, 6) : '-' }}</output></td>
            <td v-if="!hideAustralianRegulatoryData" class="category-col">
              <span v-if="readonly && !editableAicis" class="readonly-category" :title="item.aicisCategory">{{ item.aicisCategory }}</span>
              <template v-else>
                <select :value="item.aicisCategory" :title="item.aicisCategory" :disabled="readonly && aicisDisabled" :aria-label="`AICIS category, row ${index + 1}`" :aria-invalid="!!errorFor(item, index, 'aicisCategory')" @change="setField(index, 'aicisCategory', $event)" @blur="touch(index, 'aicisCategory')" @keydown.tab="onCategoryTab($event, index)">
                  <option disabled value="">Select</option>
                  <option v-for="category in AICIS_CATEGORIES" :key="category" :value="category">{{ category }}</option>
                </select>
                <small v-if="errorFor(item, index, 'aicisCategory')" class="field-error">{{ errorFor(item, index, 'aicisCategory') }}</small>
              </template>
            </td>
            <td v-if="!readonly" class="action-col">
              <v-btn icon="mdi-trash-can-outline" size="x-small" variant="text" color="btnDelete" :aria-label="`Delete row ${index + 1}`" @click="removeRow(index)" />
            </td>
          </tr>
          <tr v-if="!modelValue.length"><td :colspan="(currency === appCurrency ? 10 : 11) + (readonly ? 0 : 1) - (hideAustralianRegulatoryData ? 1 : 0)" class="empty-row">Add an ingredient to start this order.</td></tr>
        </tbody>
      </table>
    </div>
    <div v-if="!readonly" class="purchase-grid-actions">
      <v-btn color="btnAdd" size="small" variant="flat" prepend-icon="mdi-plus" @click="addRow">Add ingredient</v-btn>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref, watch } from "vue"
import PurchaseIngredientLookup from "~/components/PurchaseIngredientLookup.vue"
import { useGeneralSettings } from "~/composables/useGeneralSettings.js"
const { appCurrency, reportNumber, hideAustralianRegulatoryData } = useGeneralSettings()
import { AICIS_CATEGORIES, calculatePurchase, cleanDecimal, cleanIngredientName, cleanPurchaseCas, purchaseItemErrors, validDecimal } from "~/utils/purchases.js"
import { buildPurchaseCatalogueIndex, completePurchaseCatalogueField, hasPurchaseIngredientName, isEmptyPurchaseRow, purchaseIngredientNeedsMatch } from "~/utils/purchaseCatalogue.js"

const props = defineProps({
  modelValue: { type: Array, default: () => [] },
  catalogue: { type: Array, default: () => [] },
  originalItems: { type: Array, default: () => [] },
  supplier: { type: String, default: "" },
  defaultAicisCategory: { type: String, default: "" },
  showMissingIngredients: Boolean,
  addingIngredient: Boolean,
  ingredientMatchDisabled: Boolean,
  currency: { type: String, default: "AUD" },
  shippingCost: { type: [String, Number], default: 0 },
  conversionRate: { type: [String, Number], default: "" },
  readonly: Boolean,
  editableAicis: Boolean,
  aicisDisabled: Boolean,
  showErrors: Boolean
})
const emit = defineEmits(["update:modelValue", "add-ingredient", "override-ingredient", "change-aicis-category", "change-ingredient-match-dismissed"])
const touched = ref(new Set())
const autofilledAicis = new Map()
const manualAicis = new Set()
const autofilledStockFields = new Map()
const catalogueIndex = computed(() => buildPurchaseCatalogueIndex(props.catalogue))
let rowSequence = 0
const totals = computed(() => calculatePurchase(
  props.modelValue.map(item => props.readonly || hasPurchaseIngredientName(item) ? item : { cost: 0, amount: 0 }),
  props.shippingCost, props.conversionRate, props.currency
))
const rateReady = computed(() => props.currency === "AUD" || validDecimal(props.conversionRate, true))
const number = (value, places) => new Intl.NumberFormat("en-AU", { minimumFractionDigits: 2, maximumFractionDigits: places }).format(value)
const rowReady = item => (props.readonly || hasPurchaseIngredientName(item)) && validDecimal(item.cost) && Number.isSafeInteger(Number(item.amount)) && Number(item.amount) > 0 && validDecimal(props.shippingCost)
const rowKey = (index, field) => `${props.modelValue[index]?._rowId || index}:${field}`
const defaultAicis = computed(() => !hideAustralianRegulatoryData.value && AICIS_CATEGORIES.includes(props.defaultAicisCategory) ? props.defaultAicisCategory : '')
function applyAicisDefault() {
  if (props.readonly || hideAustralianRegulatoryData.value) return
  const liveKeys = new Set(props.modelValue.map((_, index) => rowKey(index, 'aicisCategory')))
  for (const key of autofilledAicis.keys()) if (!liveKeys.has(key)) autofilledAicis.delete(key)
  for (const key of manualAicis) if (!liveKeys.has(key)) manualAicis.delete(key)
  let changed = false
  const rows = props.modelValue.map((item, index) => {
    const key = rowKey(index, 'aicisCategory'), automatic = autofilledAicis.get(key)
    // Defaults may replace automatic choices, never reviewed or saved categories.
    if (manualAicis.has(key) || props.originalItems?.[item._sourceIndex] && automatic === undefined ||
      item.aicisCategory && item.aicisCategory !== automatic || !defaultAicis.value && automatic !== 'AU Supplier') return item
    const category = defaultAicis.value || completePurchaseCatalogueField({ ...item, aicisCategory: '' }, 'ingredient', item.ingredient, catalogueIndex.value, { supplier: props.supplier }).aicisCategory || ''
    if (category === (item.aicisCategory || '')) return item
    changed = true
    if (category) autofilledAicis.set(key, category); else autofilledAicis.delete(key)
    return { ...item, aicisCategory: category }
  })
  if (changed) emit('update:modelValue', rows)
}
watch([() => props.defaultAicisCategory, () => props.modelValue, () => props.readonly, hideAustralianRegulatoryData], applyAicisDefault, { flush: 'post' })
onMounted(applyAicisDefault)
function touch(index, field) {
  touched.value = new Set([...touched.value, rowKey(index, field)])
}
function changeIngredientMatchDismissed(index, dismissed) {
  if (!props.showMissingIngredients || props.addingIngredient || props.ingredientMatchDisabled || !props.modelValue[index] || typeof dismissed !== "boolean") return
  emit("change-ingredient-match-dismissed", { index, dismissed })
}
function errorFor(item, index, field) {
  if (props.readonly || (!props.showErrors && !touched.value.has(rowKey(index, field)) && !String(item[field] ?? ""))) return ""
  const original = props.originalItems?.[item._sourceIndex]
  if (original && ['cas', 'aicisCategory'].includes(field) && String(item[field] ?? '').trim() === String(original[field] ?? '').trim()) return ''
  return purchaseItemErrors(item, { requireAicis: !hideAustralianRegulatoryData.value })[field] || ""
}
function setField(index, field, event) {
  if (props.readonly) {
    if (field === "aicisCategory" && props.editableAicis && !props.aicisDisabled && props.modelValue[index] && AICIS_CATEGORIES.includes(event.target.value)) {
      const key = rowKey(index, 'aicisCategory'); autofilledAicis.delete(key); manualAicis.add(key)
      emit("change-aicis-category", { index, aicisCategory: event.target.value })
    }
    return
  }
  let value = event.target.value
  if (field === "ingredient") value = cleanIngredientName(value)
  if (field === "cas") value = cleanPurchaseCas(value)
  if (field === "cost" || field === "concentration") value = cleanDecimal(value)
  if (field === "amount") value = value.replace(/\D/g, "")
  if (field === "aicisCategory") { const key = rowKey(index, "aicisCategory"); autofilledAicis.delete(key); manualAicis.add(key) }
  if (field === "concentration" || field === "solvent") {
    const automatic = autofilledStockFields.get(rowKey(index, "stock"))
    if (automatic) delete automatic[field]
  }
  event.target.value = value
  emit("update:modelValue", props.modelValue.map((item, i) => i === index ? { ...item, [field]: value } : item))
}
function setLookupValue(index, field, value) {
  setField(index, field, { target: { value } })
}
function completeCatalogueField(index, field, valueOrEvent) {
  if (props.readonly) return
  const raw = typeof valueOrEvent === "string" ? valueOrEvent : valueOrEvent.target.value
  const value = field === "ingredient" ? cleanIngredientName(raw) : cleanPurchaseCas(raw)
  const current = { ...props.modelValue[index], [field]: value }
  const key = rowKey(index, "aicisCategory")
  const automatic = autofilledAicis.has(key) && current.aicisCategory === autofilledAicis.get(key)
  const original = props.originalItems?.[current._sourceIndex]
  const sameOriginal = original && ['ingredient', 'cas', 'solvent'].every(key => String(current[key] ?? '').trim() === String(original[key] ?? '').trim()) && Number(current.concentration ?? 100) === Number(original.concentration ?? 100)
  const preserveCategory = manualAicis.has(key) || !automatic && (!!current.aicisCategory || sameOriginal)
  if (automatic) current.aicisCategory = ""
  const stockKey = rowKey(index, "stock")
  const automaticStock = autofilledStockFields.get(stockKey)
  for (const stockField of ["concentration", "solvent"]) {
    if (automaticStock?.[stockField] !== undefined && String(current[stockField] ?? "") === String(automaticStock[stockField])) current[stockField] = stockField === "concentration" ? 100 : ""
  }
  const completed = completePurchaseCatalogueField(current, field, value, catalogueIndex.value, { supplier: props.supplier })
  if (preserveCategory) completed.aicisCategory = current.aicisCategory
  else if (defaultAicis.value) completed.aicisCategory = defaultAicis.value
  const filledStock = {}
  for (const stockField of ["concentration", "solvent"]) {
    if (completed[stockField] !== current[stockField]) filledStock[stockField] = completed[stockField]
  }
  autofilledStockFields.set(stockKey, filledStock)
  if (!preserveCategory && completed.aicisCategory) autofilledAicis.set(key, completed.aicisCategory)
  else autofilledAicis.delete(key)
  emit("update:modelValue", props.modelValue.map((item, i) => i === index ? completed : item))
}
function blankRow() {
  const item = { _rowId: `row-${Date.now()}-${++rowSequence}`, cas: "", ingredient: "", concentration: 100, solvent: "", cost: "", amount: "", aicisCategory: defaultAicis.value }
  if (defaultAicis.value) autofilledAicis.set(`${item._rowId}:aicisCategory`, defaultAicis.value)
  return item
}
function addRow() {
  emit("update:modelValue", [...props.modelValue, blankRow()])
}
function removeRow(index) {
  const key = rowKey(index, 'aicisCategory')
  autofilledAicis.delete(key); manualAicis.delete(key)
  autofilledStockFields.clear()
  emit("update:modelValue", props.modelValue.filter((_, i) => i !== index))
}
async function onIngredientShiftTab(event, index) {
  if (props.readonly || !event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || !props.modelValue[index] || hasPurchaseIngredientName(props.modelValue[index])) return
  event.preventDefault()
  event.stopPropagation()
  const table = event.target.closest("table")
  const grid = event.target.closest(".purchase-order-grid")
  removeRow(index)
  await nextTick()
  const target = index > 0
    ? table?.querySelectorAll("tbody tr")[index - 1]?.querySelector(hideAustralianRegulatoryData.value ? '.amount-col input' : '.category-col select')
    : table?.querySelector("tbody .ingredient-col input")
  const focusTarget = target || grid?.querySelector(".purchase-grid-actions button")
  focusTarget?.focus()
}
async function onCategoryTab(event, index) {
  if (event.shiftKey || event.ctrlKey || event.altKey || event.metaKey || props.readonly) return
  event.preventDefault()
  const table = event.target.closest("table")
  const next = props.modelValue[index + 1]
  const automatic = next && next.aicisCategory === autofilledAicis.get(rowKey(index + 1, 'aicisCategory'))
  if (!next || !isEmptyPurchaseRow(automatic ? { ...next, aicisCategory: '' } : next)) {
    const rows = [...props.modelValue]
    rows.splice(index + 1, 0, blankRow())
    emit("update:modelValue", rows)
  }
  await nextTick()
  table?.querySelectorAll("tbody tr")[index + 1]?.querySelector(".ingredient-col input")?.focus()
}
</script>

<style scoped>
.purchase-order-grid { min-width: 0; }
.purchase-table-scroll { max-width: 100%; max-height: 52dvh; overflow: auto; border: 1px solid rgba(var(--v-theme-on-surface), 0.16); border-radius: 4px; }
.purchase-table { width: 100%; border-collapse: separate; border-spacing: 0; table-layout: fixed; min-width: 1090px; color: rgb(var(--v-theme-tableRowText)); font-size: 0.82rem; }
.purchase-table.is-aud { min-width: 1006px; }
.purchase-table.without-aicis { min-width: 962px; }
.purchase-table.is-aud.without-aicis { min-width: 878px; }
.purchase-table th { position: sticky; top: 0; z-index: 1; padding: 4px 2px; text-align: left; background: rgb(var(--v-theme-tableHeader)); color: rgb(var(--v-theme-tableHeaderText)); font-weight: 600; white-space: nowrap; }
.purchase-table th, .purchase-table td { border-right: 1px solid rgba(var(--v-theme-on-surface), 0.12); border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.12); }
.purchase-table th:last-child, .purchase-table td:last-child { border-right: 0; }
.purchase-table tbody tr:last-child td { border-bottom: 0; }
.purchase-table td { padding: 1px; vertical-align: top; }
.purchase-table input, .purchase-table select { display: block; min-width: 0; width: 100%; height: 28px; padding: 2px; border: 1px solid transparent; border-radius: 2px; color: inherit; background: transparent; outline: none; font: inherit; }
.purchase-table :deep(.purchase-lookup input) { height: 28px; padding: 2px; }
.purchase-table select option { color: rgb(var(--v-theme-tableRowText)); background: rgb(var(--v-theme-card)); }
.purchase-table input:not(:disabled):not(:read-only):hover, .purchase-table select:hover { border-color: rgba(var(--v-theme-on-surface), 0.25); }
.purchase-table input:focus, .purchase-table select:focus { border-color: rgb(var(--v-theme-btnConfirm)); box-shadow: 0 0 0 1px rgb(var(--v-theme-btnConfirm)); }
.purchase-table [aria-invalid='true'] { border-color: rgb(var(--v-theme-error)); }
.purchase-table input:disabled { opacity: 0.6; text-align: center; }
.purchase-table input:read-only { cursor: default; }
.number-col { width: 28px; }
.ingredient-col { width: 190px; }
.cas-col { width: 108px; }
.concentration-col { width: 116px; }
.solvent-col { width: 90px; }
.cost-col { width: 76px; }
.amount-col { width: 60px; }
.adjusted-cost-header, .adjusted-aud-col { width: 84px; }
.unit-cost-col { width: 84px; }
.category-col { width: 128px; }
.action-col { width: 36px; text-align: center; }
.calculated { background: rgba(var(--v-theme-on-surface), 0.035); font-variant-numeric: tabular-nums; }
.calculated output, .readonly-category { display: block; min-height: 28px; padding: 4px 2px; white-space: nowrap; }
.readonly-category { overflow: hidden; text-overflow: ellipsis; }
.field-error { display: block; color: rgb(var(--v-theme-error)); font-size: 0.68rem; line-height: 1.3; padding: 2px; }
.missing-purchase-ingredient { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; padding: 2px; }
.empty-row { padding: 10px 2px !important; text-align: center; opacity: 0.7; }
.purchase-grid-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; padding-top: 12px; }
.purchase-grid-actions span { opacity: 0.7; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
</style>
