<template>
  <section class="purchase-batches" aria-labelledby="batch-heading">
    <div class="batch-toolbar">
      <h1 id="batch-heading">BATCH</h1>
      <div class="d-flex ga-2">
        <v-btn color="btnAdd" variant="flat" size="small" :disabled="!ready || loading || trackingSaving || trackingDirty || stockEditing || stockSaving" @click="openLogBatch">Log Batch</v-btn>
        <v-btn variant="text" size="small" :loading="loading" :disabled="saving || trackingSaving || stockEditing || stockSaving" @click="loadData">Refresh</v-btn>
      </div>
    </div>
    <v-progress-linear v-if="loading" indeterminate color="loading" class="mb-3" aria-label="Loading batches and stock" />
    <v-alert v-if="loadError" type="error" variant="tonal" density="compact" class="mb-3" role="alert">{{ loadError }}</v-alert>
    <v-alert v-if="notice" type="success" variant="tonal" density="compact" class="mb-3" closable @click:close="notice = ''" role="status">{{ notice }}</v-alert>
    <p v-if="browserMode" class="text-caption text-medium-emphasis mb-3">Batch records are saved in this browser.</p>

    <v-card color="card" variant="flat" class="batch-section mb-4">
      <v-card-title class="batch-section-heading">Logged batches</v-card-title>
      <div class="batch-table-scroll">
        <table class="batch-table">
          <thead><tr><th>#</th><th>Batch number</th><th>Date</th><th>Accord</th><th class="number">Required (g)</th><th class="number">Used (g)</th><th class="number">Ingredients</th><th><span class="sr-only">Details</span></th></tr></thead>
          <tbody>
            <tr v-for="(batch, index) in sortedBatches" :key="batch.id">
              <td>{{ index + 1 }}</td><td>{{ batch.batchNumber || '-' }}</td><td>{{ batch.batchDate }}</td><td>{{ batch.accordName }}</td><td class="number">{{ grams(batch.amountGrams) }}</td><td class="number">{{ grams(batch.actualAmountGrams ?? batch.ingredients.reduce((sum, row) => sum + row.grams, 0)) }}</td><td class="number">{{ batch.ingredients.filter(row => row.grams > 0).length }}</td>
              <td><v-btn variant="text" size="x-small" @click="viewBatch(batch)">View</v-btn></td>
            </tr>
            <tr v-if="!sortedBatches.length"><td colspan="8" class="text-medium-emphasis text-center pa-4">No batches have been logged.</td></tr>
          </tbody>
        </table>
      </div>
    </v-card>

    <v-card color="card" variant="flat" class="batch-section">
      <div class="batch-stock-heading">
        <v-card-title class="batch-section-heading">Ingredient stock</v-card-title>
        <div class="batch-stock-controls">
          <v-switch :model-value="stockEditing" label="Edit stock" color="primary" density="compact" hide-details :disabled="!ready || loading || saving || trackingSaving || trackingDirty || stockSaving" @update:model-value="toggleStockEditing" />
          <v-text-field v-model="stockSearch" label="Search ingredients, CAS or supplier" variant="outlined" density="compact" hide-details clearable class="batch-stock-search" />
        </div>
      </div>
      <div class="batch-tracking-fields px-4 mb-3">
        <v-text-field :model-value="trackingDateDraft" label="Track purchases starting from:" placeholder="DD/MM/YYYY" persistent-placeholder inputmode="numeric" maxlength="10" clearable variant="outlined" density="compact" :disabled="!ready || loading || saving || trackingSaving || stockEditing || stockSaving" :error-messages="trackingDateError ? [trackingDateError] : []" hint="Leave blank for all history. Earlier purchases and batch usage are excluded." persistent-hint @update:model-value="trackingDateDraft = formatPurchaseDate($event)" @keydown="dateKey($event, 'tracking')" />
        <v-btn v-if="trackingDirty" color="btnSave" variant="flat" size="small" :disabled="!!trackingDateError || !ready || loading || saving || trackingSaving" :loading="trackingSaving" @click="saveTrackingStart">Save</v-btn>
      </div>
      <v-alert v-if="trackingSaveError" type="error" variant="tonal" density="compact" class="mx-4 mb-3" role="alert">{{ trackingSaveError }}</v-alert>
      <v-alert v-if="stockSaveError" type="error" variant="tonal" density="compact" class="mx-4 mb-3" role="alert">{{ stockSaveError }}</v-alert>
      <p class="text-caption text-medium-emphasis px-4 mb-3">Purchased ingredients used in saved accords are tracked by default, including nested accords and added dilutants. Other purchases are in Hidden ingredients; Unhide keeps them tracked. Available = qualifying purchase grams − actual grams used in batches + saved stock corrections. Supplier stocks stay separate.</p>
      <p v-if="stockEditing" class="text-caption px-4 mb-3">Edit available amounts or hide ingredients to stop tracking them. Save to apply your changes. Balance corrections apply to the current tracking period.</p>
      <div class="batch-table-scroll batch-stock-scroll">
        <table class="batch-table">
          <thead><tr><th>Ingredient</th><th>CAS</th><th>Supplier</th><th>Conc (%)</th><th>Solvent</th><th class="number">Purchased (g)</th><th class="number">Used (g)</th><th class="number">Available (g)</th><th v-if="stockEditing"><span class="sr-only">Tracking</span></th></tr></thead>
          <tbody>
            <tr v-for="row in filteredInventory" :key="row.identity" :class="{ 'batch-shortage': batchShortage(0, stockAvailable(row)) }">
              <td>{{ row.name }}<span v-if="row.unmatched" class="text-caption text-medium-emphasis d-block">Unmatched purchase</span></td>
              <td>{{ row.cas || '-' }}</td><td>{{ row.supplier || '-' }}</td><td>{{ row.concentration ?? '-' }}</td><td>{{ row.solvent || '-' }}</td>
              <td class="number">{{ grams(row.purchasedGrams) }}</td><td class="number">{{ grams(row.usedGrams) }}</td>
              <td class="number font-weight-medium batch-available-cell"><v-text-field v-if="stockEditing" :model-value="stockBalanceDraft[row.identity]" :aria-label="`Available grams for ${row.name} (${row.supplier || 'No supplier'})`" inputmode="decimal" density="compact" variant="outlined" hide-details="auto" :disabled="stockSaving" :error-messages="stockInputError(row.identity) ? ['Enter a valid amount.'] : []" @update:model-value="setStockAvailable(row.identity, $event)" /><span v-else>{{ grams(row.availableGrams) }}</span></td>
              <td v-if="stockEditing"><v-btn variant="text" size="x-small" prepend-icon="mdi-eye-off-outline" :aria-label="`Hide ${row.name} (${row.supplier || 'No supplier'})`" :disabled="stockSaving" @click="hideStock(row.identity)">Hide</v-btn></td>
            </tr>
            <tr v-if="!filteredInventory.length"><td :colspan="stockEditing ? 9 : 8" class="text-medium-emphasis text-center pa-4">{{ visiblePurchasedInventory.length ? 'No matching stock.' : purchasedInventory.length ? 'All ingredients are hidden. Restore them below.' : 'No past orders match the tracking period.' }}</td></tr>
          </tbody>
        </table>
      </div>
      <div v-if="stockEditing" class="batch-stock-actions">
        <v-btn variant="text" size="small" :disabled="stockSaving" @click="toggleStockEditing(false)">Discard changes</v-btn>
        <span v-if="stockDirty" class="text-caption text-medium-emphasis">Changes detected.</span><v-spacer />
        <v-btn color="btnSave" variant="flat" size="small" :loading="stockSaving" :disabled="!stockDirty || stockErrors.length > 0 || stockSaving" @click="saveStock">Save</v-btn>
      </div>
    </v-card>

    <v-card v-if="hiddenInventory.length" color="card" variant="flat" class="batch-section mt-4">
      <details class="batch-hidden-stock">
        <summary>Hidden ingredients ({{ hiddenInventory.length }})</summary>
        <p class="text-caption text-medium-emphasis px-4 mb-2">These ingredients are not tracked for availability. Batch use is retained if you restore them.</p>
        <div class="batch-table-scroll batch-stock-scroll">
          <table class="batch-table"><thead><tr><th>Ingredient</th><th>CAS</th><th>Supplier</th><th><span class="sr-only">Restore tracking</span></th></tr></thead><tbody>
            <tr v-for="row in hiddenInventory" :key="row.identity"><td>{{ row.name }}<span class="text-caption text-medium-emphasis d-block">{{ row.concentration ?? 100 }}%{{ row.solvent ? ` in ${row.solvent}` : '' }}</span><span v-if="!accordStockIdentities.has(row.identity)" class="text-caption text-medium-emphasis d-block">Not used in a saved accord</span></td><td>{{ row.cas || '-' }}</td><td>{{ row.supplier || '-' }}</td><td class="number"><v-btn variant="text" size="x-small" :aria-label="`Unhide ${row.name} (${row.supplier || 'No supplier'})`" :disabled="!ready || loading || saving || trackingSaving || trackingDirty || stockSaving" @click="unhideStock(row.identity)">Unhide</v-btn></td></tr>
          </tbody></table>
        </div>
        <p v-if="stockEditing" class="text-caption text-medium-emphasis px-4 my-2">Restored ingredients will be tracked after you save.</p>
      </details>
    </v-card>

    <v-dialog v-model="dialog" max-width="1180" :persistent="saving">
      <v-card color="card" class="batch-modal">
        <v-card-title class="d-flex align-center batch-modal-title">
          <span>{{ viewedBatch ? 'Batch Details' : 'Log Batch' }}</span><v-spacer />
          <v-btn icon="mdi-close" variant="text" size="small" aria-label="Close batch" :disabled="saving" @click="dialog = false" />
        </v-card-title>
        <v-card-text class="batch-modal-body">
          <template v-if="!viewedBatch">
            <v-alert v-if="loadError" type="error" variant="tonal" density="compact" class="mb-3" role="alert">{{ loadError }}</v-alert>
            <div class="batch-fields">
              <v-text-field v-model="batchNumber" label="Batch number" maxlength="120" variant="outlined" density="comfortable" :disabled="saving || loading" :error-messages="batchNumberError ? [batchNumberError] : []" />
              <v-autocomplete v-model="selectedAccordId" :items="accordOptions" label="Accord" variant="outlined" density="comfortable" auto-select-first clearable :disabled="saving || loading" />
              <v-text-field :model-value="amount" label="Batch amount (g)" inputmode="decimal" variant="outlined" density="comfortable" :disabled="saving || loading" @update:model-value="amount = cleanDecimal($event)" />
              <v-text-field :model-value="batchDate" label="Batch date (DD/MM/YYYY)" inputmode="numeric" maxlength="10" variant="outlined" density="comfortable" :disabled="saving || loading" @update:model-value="batchDate = formatPurchaseDate($event)" @keydown="dateKey" />
            </div>
            <p v-if="!accordOptions.length && ready" class="text-body-2">No saved accords are available. Save an accord in Ingredient Organiser first.</p>
            <div v-for="match in preview.matches" :key="match.token" class="batch-stock-match">
              <v-autocomplete :model-value="selections[match.token] || null" :items="match.options" :label="`Supplier stock for ${match.label}`" variant="outlined" density="compact" hide-details clearable :disabled="saving" @update:model-value="selectStock(match.token, $event)" />
            </div>
            <v-alert v-if="previewErrors.length" type="warning" variant="tonal" density="compact" class="mb-3" role="status"><div v-for="error in previewErrors" :key="error">{{ error }}</div></v-alert>
            <v-alert v-if="shortages.length" type="warning" variant="tonal" density="compact" class="mb-3" role="status">{{ shortages.length }} ingredient(s) exceed recorded stock. Logging this batch records their use and may leave a negative balance.</v-alert>
            <v-alert v-if="outsideTrackingPeriod" type="info" variant="tonal" density="compact" class="mb-3">This batch date is before stock tracking starts. The batch will remain in history and will not deduct from the current stock balance.</v-alert>
            <p v-if="preview.rows.length" class="text-caption text-medium-emphasis mb-3">Required: {{ grams(preview.totalGrams) }} g · Used: {{ grams(usage.totalGrams) }} g. Enter the actual amounts used, including added dilutants. Red rows exceed available stock.</p>
          </template>
          <div v-else class="batch-record-summary mb-4"><strong>{{ viewedBatch.accordName }}</strong><span>Batch number: {{ viewedBatch.batchNumber || '-' }}</span><span>{{ viewedBatch.batchDate }}</span><span>Required: {{ grams(viewedBatch.amountGrams) }} g · Used: {{ grams(viewedBatch.actualAmountGrams ?? viewedBatch.ingredients.reduce((sum, row) => sum + row.grams, 0)) }} g</span></div>
          <div class="batch-table-scroll">
            <table class="batch-table batch-usage-table">
              <thead><tr><th>Ingredient</th><th>CAS</th><th>Supplier</th><th>Conc (%)</th><th>Solvent</th><th class="number">Required (g)</th><th class="number">Available (g)</th><th class="number">Used (g)</th></tr></thead>
              <tbody>
                <tr v-for="row in displayedRows" :key="row.identity" :class="{ 'batch-shortage': row.unresolved || row.actualError || row.availableError || row.tracked !== false && batchShortage(row.grams, row.availableBefore) }">
                  <td>{{ row.name }}<span v-if="row.unresolved" class="text-caption text-error d-block">Choose supplier stock above</span></td>
                  <td>{{ row.cas || '-' }}</td><td>{{ row.supplier || '-' }}</td><td>{{ row.concentration ?? '-' }}</td><td>{{ row.solvent || '-' }}</td>
                  <td class="number">{{ grams(row.requiredGrams ?? row.grams) }}</td>
                  <td class="number batch-available-cell"><span v-if="viewedBatch || row.unresolved || row.tracked === false">{{ row.unresolved ? '-' : row.tracked === false ? 'Not tracked' : grams(row.availableBefore) }}</span><v-text-field v-else :model-value="availableInputValue(row)" :aria-label="`Available grams for ${row.name} (${row.supplier || 'no supplier'})`" inputmode="decimal" density="compact" variant="outlined" hide-details="auto" :disabled="saving || loading" :error-messages="row.availableError ? ['Enter a valid available amount.'] : []" @update:model-value="setBatchAvailable(row.identity, $event)" /></td>
                  <td class="number batch-used-cell"><span v-if="viewedBatch">{{ grams(row.grams) }}</span><v-text-field v-else :model-value="actualInputValue(row)" :aria-label="`Used grams for ${row.name}`" inputmode="decimal" density="compact" variant="outlined" hide-details="auto" :disabled="saving || loading || row.unresolved" :error-messages="row.actualError ? ['Enter 0 or more grams.'] : []" @update:model-value="setActualUsed(row.identity, $event)" /></td>
                </tr>
                <tr v-if="!displayedRows.length"><td colspan="8" class="text-medium-emphasis text-center pa-4">Choose an accord and a batch amount to preview the ingredients.</td></tr>
              </tbody>
            </table>
          </div>
          <p v-if="viewedBatch" class="text-caption text-medium-emphasis mt-3 mb-0">Available amounts are the stock balances recorded when this batch was logged. Used amounts retain the actual ingredient usage even if the accord changes later.</p>
          <p v-else class="text-caption text-medium-emphasis mt-3 mb-0">Edit Available (g) to correct stock before this batch. Corrections are saved when you log the batch; Cancel discards them. Used (g) is then deducted from stock. Unmatched purchases can be linked to ingredients in Past Orders.</p>
        </v-card-text>
        <v-card-actions class="batch-modal-actions">
          <v-alert v-if="saveError" type="error" variant="tonal" density="compact" class="batch-save-error" role="alert">{{ saveError }}</v-alert>
          <v-btn variant="text" :disabled="saving" @click="dialog = false">{{ viewedBatch ? 'Close' : 'Cancel' }}</v-btn>
          <v-btn v-if="!viewedBatch" variant="text" size="small" :disabled="saving" :loading="loading" @click="refreshPreview">Refresh preview</v-btn><v-spacer />
          <v-btn v-if="!viewedBatch" color="btnConfirm" variant="flat" :loading="saving" :disabled="!canLog" @click="saveBatch">Log Batch</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import rawAccords from '~/assets/data/accords.json'
import { useDilutants } from '~/composables/useDilutants.js'
import { BATCH_STORAGE_KEY, BATCH_TRACKING_STORAGE_KEY, accordIdentity, batchDateIncluded, batchShortage, batchUsageSignature, batchStockBalanceSignature, normaliseBatchStockBalances, buildBatchAccordStockIdentities, buildBatchInventory, buildBatchPreview, buildBatchUsage, createBatchRecord, mergeBatches, normaliseBatchStockSettings, stockNumbersDiffer, updateBatchStockSettings, validBatchNumber, validStockAvailable } from '~/utils/batches.js'
import { cleanDecimal, dateSortKey, formatPurchaseDate, validPurchaseDate } from '~/utils/purchases.js'
const props = defineProps({ orders: { type: Array, default: () => [] }, catalogue: { type: Array, default: () => [] }, browserOnly: Boolean })
const { dilutants } = useDilutants()
const ready = ref(false), loading = ref(true), browserMode = ref(false), loadError = ref(''), notice = ref('')
const remoteBatches = ref([]), localBatches = ref([]), accords = ref([]), remoteIngredients = ref(null), remoteOrders = ref(null)
const dialog = ref(false), viewedBatch = ref(null), saving = ref(false), saveError = ref(''), selectedAccordId = ref(null), amount = ref(''), batchDate = ref(''), batchNumber = ref(''), selections = ref({}), actualUsed = ref({}), submissionId = ref(''), stockSearch = ref('')
const batchAvailableDraft = ref({})
const trackingStartDate = ref(''), trackingDateDraft = ref(''), trackingSaving = ref(false), trackingSaveError = ref('')
const stockAdjustments = ref([]), hiddenIngredients = ref([]), trackedIngredients = ref([]), stockRevision = ref(0), lastStockEdit = ref(null)
const stockEditing = ref(false), stockSaving = ref(false), stockSaveError = ref(''), stockBalanceDraft = ref({}), stockBaseBalances = ref({}), stockHiddenDraft = ref([]), stockTrackedDraft = ref([]), stockEditId = ref(''), stockEditRevision = ref(0)
let disposed = false, loadVersion = 0
const ingredients = computed(() => browserMode.value ? props.catalogue : remoteIngredients.value ?? props.catalogue)
const batches = computed(() => mergeBatches(remoteBatches.value, localBatches.value))
const stockSettings = computed(() => ({ trackingStartDate: trackingStartDate.value, stockAdjustments: stockAdjustments.value, hiddenIngredients: hiddenIngredients.value, trackedIngredients: trackedIngredients.value, stockRevision: stockRevision.value, lastStockEdit: lastStockEdit.value }))
const accordStockIdentities = computed(() => buildBatchAccordStockIdentities(accords.value, ingredients.value, dilutants.value))
const inventory = computed(() => buildBatchInventory(browserMode.value ? props.orders : remoteOrders.value ?? props.orders, batches.value, ingredients.value, { ...stockSettings.value, accordStockIdentities: accordStockIdentities.value }))
const inventoryMap = computed(() => new Map(inventory.value.map(row => [row.identity, row])))
const purchasedInventory = computed(() => inventory.value.filter(row => row.purchasedGrams > 0))
const effectiveHiddenSet = computed(() => {
  const hidden = new Set(stockEditing.value ? stockHiddenDraft.value : hiddenIngredients.value.map(row => row.identity))
  const tracked = new Set(stockEditing.value ? stockTrackedDraft.value : trackedIngredients.value.map(row => row.identity))
  for (const row of purchasedInventory.value) if (!accordStockIdentities.value.has(row.identity) && !tracked.has(row.identity)) hidden.add(row.identity)
  return hidden
})
const visiblePurchasedInventory = computed(() => purchasedInventory.value.filter(row => !effectiveHiddenSet.value.has(row.identity)))
const hiddenInventory = computed(() => [...effectiveHiddenSet.value].map(identity => inventoryMap.value.get(identity) || hiddenIngredients.value.find(row => row.identity === identity) || { identity, name: identity }).sort((a, b) => a.name.localeCompare(b.name) || String(a.supplier || '').localeCompare(String(b.supplier || ''))))
const stockErrors = computed(() => stockEditing.value ? Object.keys(stockBaseBalances.value).filter(stockInputError) : [])
const stockChanges = computed(() => Object.entries(stockBaseBalances.value).flatMap(([identity, expectedAvailableGrams]) => validStockAvailable(stockBalanceDraft.value[identity]) && stockNumbersDiffer(Number(stockBalanceDraft.value[identity]), expectedAvailableGrams) ? [{ identity, availableGrams: Number(stockBalanceDraft.value[identity]), expectedAvailableGrams }] : []))
const stockDirty = computed(() => stockEditing.value && (stockErrors.value.length > 0 || stockChanges.value.length > 0 || JSON.stringify([...stockHiddenDraft.value].sort()) !== JSON.stringify(hiddenIngredients.value.map(row => row.identity).sort()) || JSON.stringify([...stockTrackedDraft.value].sort()) !== JSON.stringify(trackedIngredients.value.map(row => row.identity).sort())))
const accordOptions = computed(() => accords.value.map(accord => ({ value: accordIdentity(accord), title: String(accord.name || 'Accord') })).sort((a, b) => a.title.localeCompare(b.title)))
const selectedAccord = computed(() => accords.value.find(accord => accordIdentity(accord) === selectedAccordId.value) || null)
const preview = computed(() => dialog.value && !viewedBatch.value ? buildBatchPreview({ accord: selectedAccord.value, amount: amount.value, ingredients: ingredients.value, accords: accords.value, dilutants: dilutants.value, selections: selections.value }) : { rows: [], matches: [], errors: [], signature: '', totalGrams: 0 })
const actualInputs = computed(() => Object.fromEntries(preview.value.rows.filter(row => Object.hasOwn(actualUsed.value, row.identity)).map(row => [row.identity, actualUsed.value[row.identity]])))
const batchAvailableInputs = computed(() => preview.value.rows.filter(row => !row.unresolved && inventoryMap.value.get(row.identity)?.tracked !== false && Object.hasOwn(batchAvailableDraft.value, row.identity)).map(row => ({ identity: row.identity, ...batchAvailableDraft.value[row.identity] })))
const batchAvailableErrors = computed(() => batchAvailableInputs.value.filter(row => !validStockAvailable(row.availableGrams)))
const batchStockBalances = computed(() => batchAvailableInputs.value.filter(row => validStockAvailable(row.availableGrams) && stockNumbersDiffer(Number(row.availableGrams), row.expectedAvailableGrams)).map(row => ({ ...row, availableGrams: Number(row.availableGrams) })))
const usage = computed(() => buildBatchUsage(preview.value, actualInputs.value))
const batchNumberError = computed(() => validBatchNumber(batchNumber.value) ? '' : 'Enter a batch number of up to 120 characters.')
const trackingDateError = computed(() => !trackingDateDraft.value || validPurchaseDate(trackingDateDraft.value) ? '' : 'Enter a valid start date as DD/MM/YYYY.')
const trackingDirty = computed(() => trackingDateDraft.value !== trackingStartDate.value)
const outsideTrackingPeriod = computed(() => !!trackingStartDate.value && validPurchaseDate(batchDate.value) && !batchDateIncluded(batchDate.value, trackingStartDate.value))
const previewErrors = computed(() => selectedAccordId.value && amount.value !== '' ? [...preview.value.errors, ...usage.value.errors, ...(!validPurchaseDate(batchDate.value) ? ['Enter a valid batch date as DD/MM/YYYY.'] : [])] : [])
const displayedRows = computed(() => viewedBatch.value ? viewedBatch.value.ingredients : usage.value.rows.map(row => {
  const stock = inventoryMap.value.get(row.identity), tracked = stock?.tracked !== false
  const draft = batchAvailableDraft.value[row.identity], availableError = tracked && draft && !validStockAvailable(draft.availableGrams)
  const availableBefore = tracked ? draft && !availableError ? Number(draft.availableGrams) : stock?.availableGrams ?? 0 : null
  return { ...row, tracked, availableError, availableBefore, availableAfter: tracked ? availableBefore - (outsideTrackingPeriod.value ? 0 : row.grams) : null }
}))
const shortages = computed(() => displayedRows.value.filter(row => !row.unresolved && row.tracked !== false && batchShortage(row.grams, row.availableBefore)))
const canLog = computed(() => ready.value && !loading.value && !saving.value && !trackingSaving.value && !trackingDirty.value && !stockEditing.value && !stockSaving.value && !viewedBatch.value && !!selectedAccord.value && !preview.value.errors.length && !usage.value.errors.length && !batchAvailableErrors.value.length && !batchNumberError.value && !!preview.value.rows.length && validPurchaseDate(batchDate.value))
const sortedBatches = computed(() => [...batches.value].sort((a, b) => dateSortKey(b.batchDate).localeCompare(dateSortKey(a.batchDate)) || String(b.createdAt || '').localeCompare(String(a.createdAt || ''))))
const filteredInventory = computed(() => { const search = String(stockSearch.value || '').trim().toLowerCase(); return !search ? visiblePurchasedInventory.value : visiblePurchasedInventory.value.filter(row => [row.name, row.cas, row.supplier].some(value => String(value).toLowerCase().includes(search))) })
function grams(value) { const number = Number(value); return Number.isFinite(number) ? number !== 0 && Math.abs(number) < 0.000001 ? number.toExponential(2) : new Intl.NumberFormat('en-AU', { maximumFractionDigits: 6 }).format(number) : '-' }
function newId() { return globalThis.crypto?.randomUUID?.() || `batch-${Date.now()}-${Math.random().toString(36).slice(2)}` }
function today() { const date = new Date(); return `${String(date.getDate()).padStart(2, '0')}/${String(date.getMonth() + 1).padStart(2, '0')}/${date.getFullYear()}` }
function errorMessage(error) { return error?.data?.data?.message || error?.data?.message || error?.message || 'The batch could not be saved.' }
function canUseBrowser(error, allowReadonly = true) { const code = error?.data?.data?.code; return allowReadonly && ['EROFS', 'EACCES', 'EPERM'].includes(code) || !code && [404, 405, 501].includes(error?.statusCode || error?.status || error?.response?.status) }
function readBrowserBatches() { const raw = window.localStorage.getItem(BATCH_STORAGE_KEY); return raw ? mergeBatches(JSON.parse(raw)) : [] }
function readBrowserStockSettings() { const raw = window.localStorage.getItem(BATCH_TRACKING_STORAGE_KEY); const settings = raw ? JSON.parse(raw) : {}; return { ...settings, ...normaliseBatchStockSettings(settings) } }
function cacheStockSettings(settings) { window.localStorage.setItem(BATCH_TRACKING_STORAGE_KEY, JSON.stringify(settings)) }
function applyStockSettings(value) {
  const settings = normaliseBatchStockSettings(value)
  trackingStartDate.value = settings.trackingStartDate; stockAdjustments.value = settings.stockAdjustments; hiddenIngredients.value = settings.hiddenIngredients; trackedIngredients.value = settings.trackedIngredients || []
  stockRevision.value = settings.stockRevision; lastStockEdit.value = settings.lastStockEdit
}
function stockInputError(identity) { return !validStockAvailable(stockBalanceDraft.value[identity]) }
function stockAvailable(row) { return stockEditing.value && !stockInputError(row.identity) ? Number(stockBalanceDraft.value[row.identity]) : row.availableGrams }
function setStockAvailable(identity, value) { if (!stockEditing.value || stockSaving.value) return; stockBalanceDraft.value = { ...stockBalanceDraft.value, [identity]: value }; stockSaveError.value = '' }
function toggleStockEditing(value) {
  if (stockSaving.value || saving.value || loading.value || trackingSaving.value || !ready.value || value && trackingDirty.value) return
  stockSaveError.value = ''
  if (value) {
    stockBaseBalances.value = Object.fromEntries(purchasedInventory.value.map(row => [row.identity, row.availableGrams]))
    stockBalanceDraft.value = { ...stockBaseBalances.value }; stockHiddenDraft.value = hiddenIngredients.value.map(row => row.identity); stockTrackedDraft.value = trackedIngredients.value.map(row => row.identity)
    stockEditRevision.value = stockRevision.value; stockEditId.value = newId()
  } else { stockBalanceDraft.value = {}; stockBaseBalances.value = {}; stockHiddenDraft.value = []; stockTrackedDraft.value = [] }
  stockEditing.value = !!value
}
function hideStock(identity) {
  if (!stockEditing.value || stockSaving.value || !Object.hasOwn(stockBaseBalances.value, identity)) return
  if (stockInputError(identity)) stockBalanceDraft.value = { ...stockBalanceDraft.value, [identity]: stockBaseBalances.value[identity] }
  stockHiddenDraft.value = [...new Set([...stockHiddenDraft.value, identity])]; stockSaveError.value = ''
  stockTrackedDraft.value = stockTrackedDraft.value.filter(id => id !== identity)
}
async function unhideStock(identity) {
  if (!ready.value || loading.value || saving.value || trackingSaving.value || trackingDirty.value || stockSaving.value) return
  const wasEditing = stockEditing.value
  if (!wasEditing) toggleStockEditing(true)
  stockHiddenDraft.value = stockHiddenDraft.value.filter(id => id !== identity); stockSaveError.value = ''
  stockTrackedDraft.value = [...new Set([...stockTrackedDraft.value, identity])]
  if (!wasEditing) await saveStock()
}
async function saveStock() {
  if (!stockEditing.value || !ready.value || loading.value || stockSaving.value || saving.value || trackingSaving.value || !stockDirty.value || stockErrors.value.length) return
  const request = { id: stockEditId.value, trackingStartDate: trackingStartDate.value, expectedStockRevision: stockEditRevision.value, balances: stockChanges.value.map(row => ({ ...row })), hiddenIdentities: [...stockHiddenDraft.value], trackedIdentities: [...stockTrackedDraft.value] }
  stockSaving.value = true; stockSaveError.value = ''
  try {
    let local = browserMode.value, settings
    if (!local) {
      try {
        const result = await $fetch('/api/batches/stock', { method: 'PUT', body: request })
        if (result?.ok !== true || result.lastStockEdit?.id !== request.id) throw new Error('The server did not confirm the stock save. Retry to check its reference.')
        settings = normaliseBatchStockSettings(result)
      } catch (error) { if (!canUseBrowser(error)) throw error; local = true }
    }
    if (local) {
      const current = readBrowserStockSettings()
      const currentBatches = mergeBatches(remoteBatches.value, readBrowserBatches())
      const currentInventory = buildBatchInventory(browserMode.value ? props.orders : remoteOrders.value ?? props.orders, currentBatches, ingredients.value, { ...current, accordStockIdentities: accordStockIdentities.value })
      settings = updateBatchStockSettings(current, currentInventory, request)
      cacheStockSettings(settings)
    } else { try { cacheStockSettings(settings) } catch { /* Confirmed server settings are already saved. */ } }
    applyStockSettings(settings); browserMode.value = local
    stockEditing.value = false; stockBalanceDraft.value = {}; stockBaseBalances.value = {}; stockHiddenDraft.value = []; stockTrackedDraft.value = []
    notice.value = local ? 'Stock changes saved in this browser.' : 'Stock changes saved.'
  } catch (error) { stockSaveError.value = errorMessage(error) }
  finally { stockSaving.value = false }
}
async function loadData() {
  if (saving.value || trackingSaving.value || stockEditing.value || stockSaving.value) return
  const version = ++loadVersion
  const keepTrackingDraft = trackingDirty.value
  loading.value = true; ready.value = false; loadError.value = ''
  try {
    const local = readBrowserBatches()
    let context
    try {
      context = await $fetch('/api/batches')
      if (typeof context === 'string' && /^\s*(?:<!doctype\s+html|<html\b)/i.test(context)) context = null
      else if (context?.ok !== true || !Array.isArray(context.batches) || !Array.isArray(context.accords) || !Array.isArray(context.ingredients) || !Array.isArray(context.orders)) throw new Error('Invalid batch data response. Existing data has been retained.')
    } catch (error) { if (!canUseBrowser(error, false)) throw error }
    if (disposed || version !== loadVersion) return
    const remote = context ? mergeBatches(context.batches) : []
    mergeBatches(remote, local)
    const useBrowser = props.browserOnly || !context
    const settings = useBrowser ? readBrowserStockSettings() : normaliseBatchStockSettings(context)
    remoteBatches.value = remote; localBatches.value = local
    accords.value = context?.accords || (Array.isArray(rawAccords) ? rawAccords : [])
    remoteIngredients.value = context?.ingredients ?? null; remoteOrders.value = context?.orders ?? null
    browserMode.value = useBrowser
    applyStockSettings(settings)
    if (!keepTrackingDraft) trackingDateDraft.value = settings.trackingStartDate
    if (!useBrowser) { try { cacheStockSettings(settings) } catch { /* Server settings remain authoritative when browser storage is full. */ } }
    ready.value = true
  } catch (error) { if (!disposed && version === loadVersion) loadError.value = errorMessage(error) }
  finally { if (!disposed && version === loadVersion) loading.value = false }
}
async function saveTrackingStart() {
  if (!ready.value || loading.value || saving.value || trackingSaving.value || stockEditing.value || stockSaving.value || !trackingDirty.value || trackingDateError.value) return
  const date = trackingDateDraft.value
  trackingSaving.value = true; trackingSaveError.value = ''
  try {
    let local = browserMode.value, settings
    if (!local) {
      try {
        const result = await $fetch('/api/batches/settings', { method: 'PUT', body: { trackingStartDate: date } })
        if (result?.ok !== true || result.trackingStartDate !== date) throw new Error('The server did not confirm the tracking start date. Please retry.')
        settings = normaliseBatchStockSettings(result)
      } catch (error) { if (!canUseBrowser(error)) throw error; local = true }
    }
    if (local) {
      const current = readBrowserStockSettings()
      settings = { ...current, trackingStartDate: date, stockRevision: current.stockRevision + (date !== current.trackingStartDate ? 1 : 0) }
      cacheStockSettings(settings)
    } else { try { cacheStockSettings(settings) } catch { /* The confirmed server setting is still saved. */ } }
    browserMode.value = local
    applyStockSettings(settings); trackingDateDraft.value = date
    notice.value = local ? 'Tracking start date saved in this browser.' : 'Tracking start date saved.'
  } catch (error) { trackingSaveError.value = errorMessage(error) }
  finally { trackingSaving.value = false }
}
async function openLogBatch() {
  if (!ready.value || loading.value || trackingSaving.value || trackingDirty.value || stockEditing.value || stockSaving.value) return
  viewedBatch.value = null; selectedAccordId.value = null; amount.value = ''; batchDate.value = today(); batchNumber.value = ''; selections.value = {}; actualUsed.value = {}; batchAvailableDraft.value = {}; submissionId.value = newId(); saveError.value = ''; dialog.value = true
  await loadData()
}
function viewBatch(batch) { viewedBatch.value = batch; saveError.value = ''; dialog.value = true }
function selectStock(token, value) { selections.value = { ...selections.value, [token]: value } }
function actualInputValue(row) { return Object.hasOwn(actualUsed.value, row.identity) ? actualUsed.value[row.identity] : row.requiredGrams ?? row.grams }
function setActualUsed(identity, value) { actualUsed.value = { ...actualUsed.value, [identity]: cleanDecimal(value) } }
function availableInputValue(row) { return Object.hasOwn(batchAvailableDraft.value, row.identity) ? batchAvailableDraft.value[row.identity].availableGrams : row.availableBefore }
function setBatchAvailable(identity, value) {
  if (saving.value || loading.value || viewedBatch.value || !preview.value.rows.some(row => row.identity === identity && !row.unresolved) || inventoryMap.value.get(identity)?.tracked === false) return
  const expectedAvailableGrams = batchAvailableDraft.value[identity]?.expectedAvailableGrams ?? inventoryMap.value.get(identity)?.availableGrams ?? 0
  batchAvailableDraft.value = { ...batchAvailableDraft.value, [identity]: { availableGrams: value, expectedAvailableGrams } }
  saveError.value = ''
}
async function refreshPreview() {
  if (saving.value || loading.value) return
  await loadData()
  if (ready.value && !loadError.value) { batchAvailableDraft.value = {}; saveError.value = '' }
}
function dateKey(event, field = 'batch') {
  const input = event.target
  if (event.key === 'Backspace' && input.selectionStart === input.selectionEnd && input.selectionStart === input.value.length && /\/$/.test(input.value)) {
    event.preventDefault()
    if (field === 'tracking') trackingDateDraft.value = input.value.slice(0, -2)
    else batchDate.value = input.value.slice(0, -2)
  }
}
async function saveBatch() {
  if (!canLog.value) return
  const pendingPreview = JSON.parse(JSON.stringify(preview.value))
  const pendingAccord = JSON.parse(JSON.stringify(selectedAccord.value))
  const pendingIngredients = ingredients.value
  const pendingOrders = browserMode.value ? props.orders : remoteOrders.value ?? props.orders
  const pendingAccordStocks = accordStockIdentities.value
  const pendingUsage = Object.fromEntries(usage.value.rows.map(row => [row.identity, row.grams]))
  saving.value = true; saveError.value = ''
  const request = { id: submissionId.value, accordId: selectedAccordId.value, amount: amount.value, batchDate: batchDate.value, batchNumber: String(batchNumber.value ?? '').trim(), actualUsage: pendingUsage, stockBalances: batchStockBalances.value.map(row => ({ ...row })), trackingStartDate: trackingStartDate.value, stockRevision: stockRevision.value, selections: { ...selections.value }, dilutants: JSON.parse(JSON.stringify(dilutants.value)), previewSignature: preview.value.signature }
  try {
    let saved
    if (!browserMode.value) {
      try {
        const result = await $fetch('/api/batches', { method: 'POST', body: request })
        if (result?.ok !== true || !result.batch || !Array.isArray(result.batches)) throw new Error('The server did not confirm the batch save. Retry with this form to check its reference.')
        const remote = mergeBatches(result.batches)
        mergeBatches(remote, localBatches.value)
        remoteBatches.value = remote; saved = result.batch
      } catch (error) { if (!canUseBrowser(error)) throw error; browserMode.value = true }
    }
    if (!saved) {
      const current = readBrowserBatches()
      const previous = mergeBatches(remoteBatches.value, current).find(batch => batch.id === request.id)
      if (previous && (previous.signature !== request.previewSignature || previous.batchDate !== request.batchDate || String(previous.batchNumber ?? '').trim() !== request.batchNumber || batchUsageSignature(previous.ingredients) !== buildBatchUsage(pendingPreview, request.actualUsage).signature || batchStockBalanceSignature(previous.stockCorrections) !== batchStockBalanceSignature(normaliseBatchStockBalances(pendingPreview, request.stockBalances)))) throw new Error('This batch reference was already logged with different details. Close the form before starting another batch.')
      const currentSettings = readBrowserStockSettings()
      if (!previous && (currentSettings.stockRevision !== request.stockRevision || currentSettings.trackingStartDate !== request.trackingStartDate)) throw new Error('Stock tracking settings changed. Refresh the preview before logging.')
      const currentInventory = buildBatchInventory(pendingOrders, mergeBatches(remoteBatches.value, current), pendingIngredients, { ...currentSettings, accordStockIdentities: pendingAccordStocks })
      saved = previous || createBatchRecord({ id: request.id, batchDate: request.batchDate, batchNumber: request.batchNumber, accord: pendingAccord, preview: pendingPreview, inventory: currentInventory, actualUsage: request.actualUsage, stockBalances: request.stockBalances, trackingStartDate: request.trackingStartDate, stockRevision: request.stockRevision })
      const next = previous && remoteBatches.value.some(batch => batch.id === previous.id) ? current : mergeBatches(current, [saved])
      window.localStorage.setItem(BATCH_STORAGE_KEY, JSON.stringify(next))
      localBatches.value = next
    }
    notice.value = browserMode.value ? 'Batch logged in this browser. Stock balances updated.' : 'Batch logged. Stock balances updated.'
    dialog.value = false
  } catch (error) { saveError.value = errorMessage(error) }
  finally { saving.value = false }
}
watch(selectedAccordId, () => { selections.value = {}; actualUsed.value = {}; batchAvailableDraft.value = {}; saveError.value = '' })
watch(trackingDateDraft, () => { trackingSaveError.value = '' }, { flush: 'sync' })
watch(() => props.orders, value => { remoteOrders.value = value })
watch(() => props.browserOnly, value => { if (value) browserMode.value = true })
onMounted(loadData)
onBeforeUnmount(() => { disposed = true; loadVersion++ })
</script>

<style scoped>
.purchase-batches { min-width: 0; }
.batch-toolbar, .batch-stock-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }
.batch-toolbar h1 { font-size: 1.25rem; letter-spacing: .08em; font-weight: 600; }
.batch-section { border: 1px solid rgba(var(--v-theme-on-surface), .14); }
.batch-section-heading { font-size: 1rem; padding: 12px 16px; }
.batch-stock-heading { margin: 0; }
.batch-stock-controls { display: flex; align-items: center; flex-wrap: wrap; gap: 16px; margin: 12px 16px; flex: 1 1 450px; justify-content: flex-end; }
.batch-stock-controls > :first-child { flex: 0 0 auto; }
.batch-stock-search { min-width: 210px; max-width: 380px; flex: 1 1 260px; }
.batch-stock-actions { display: flex; align-items: center; gap: 12px; padding: 12px 16px; flex-wrap: wrap; }
.batch-available-cell:has(.v-input) { min-width: 150px; }
.batch-available-cell :deep(input) { text-align: right; }
.batch-hidden-stock summary { cursor: pointer; padding: 12px 16px; font-size: .85rem; font-weight: 600; }
.batch-table-scroll { overflow: auto; max-width: 100%; }
.batch-stock-scroll { max-height: 420px; }
.batch-table { width: 100%; border-collapse: collapse; font-size: .8rem; }
.batch-table th, .batch-table td { padding: 6px 8px; text-align: left; border-bottom: 1px solid rgba(var(--v-theme-on-surface), .12); vertical-align: middle; }
.batch-table th { white-space: nowrap; font-weight: 600; }
.batch-table .number { text-align: right; white-space: nowrap; }
.batch-stock-scroll th { position: sticky; top: 0; background: rgb(var(--v-theme-card, var(--v-theme-surface))); z-index: 1; }
.batch-shortage > td { background: rgba(var(--v-theme-error), .12); color: rgb(var(--v-theme-error)); }
.batch-modal { max-height: 94dvh; display: flex; flex-direction: column; }
.batch-modal-title, .batch-modal-actions { flex: 0 0 auto; }
.batch-modal-title { font-size: 1.15rem; }
.batch-modal-body { min-height: 0; overflow-y: auto; }
.batch-modal-actions { padding: 12px 24px 20px; flex-wrap: wrap; background: rgb(var(--v-theme-card, var(--v-theme-surface))); }
.batch-save-error { flex: 1 0 100%; margin-bottom: 8px; }
.batch-fields { display: grid; grid-template-columns: minmax(130px, 1fr) minmax(220px, 2fr) minmax(140px, 1fr) minmax(190px, 1.2fr); gap: 14px; margin-bottom: 8px; }
.batch-tracking-fields { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 12px; max-width: 600px; }
.batch-tracking-fields > :first-child { min-width: 210px; flex: 1 1 auto; }
.batch-used-cell { min-width: 140px; width: 150px; }
.batch-used-cell :deep(input) { text-align: right; }
@media (800px <= width < 1000px) { .batch-fields { grid-template-columns: 1fr 1fr; } }
.batch-stock-match { margin-bottom: 12px; }
.batch-record-summary { display: flex; gap: 20px; flex-wrap: wrap; }
.batch-usage-table { min-width: 720px; }
.sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0,0,0,0); white-space: nowrap; border: 0; }
@media (width < 800px) { .batch-fields { grid-template-columns: 1fr; gap: 4px; } .batch-stock-search { max-width: none; flex: 1 1 100%; } }
</style>
