<template>
  <v-dialog :model-value="modelValue" max-width="1200" scrollable :persistent="isGenerating" @update:model-value="emit('update:modelValue', $event)">
    <v-card class="sds-generator">
      <v-card-title class="d-flex align-center justify-space-between">
        <span>Generate SDS draft</span>
        <v-btn icon="mdi-close" variant="text" size="small" aria-label="Cancel SDS generation" :disabled="isGenerating" @click="close" />
      </v-card-title>
      <v-card-text>
        <div v-if="isLoadingDefaults" class="d-flex align-center ga-3 pa-4" role="status"><v-progress-circular indeterminate color="loading" :size="24" />Loading SDS defaults…</div>
        <v-alert v-else-if="loadError" type="warning" variant="tonal" class="mb-3">{{ loadError }}</v-alert>
        <v-stepper v-show="!isLoadingDefaults" v-model="step" flat hide-actions>
          <v-stepper-header>
            <template v-for="(title, index) in stepTitles" :key="title">
              <v-stepper-item :title="title" :value="index + 1" :complete="step > index + 1" />
              <v-divider v-if="index < stepTitles.length - 1" />
            </template>
          </v-stepper-header>
          <v-stepper-window v-model="step">
            <v-stepper-window-item :value="1">
              <h2 class="text-h6 mb-3">Ingredient disclosure ranges</h2>
              <p class="text-body-2 mb-3">Enter disclosure ranges as % w/w of the complete formula. Ingredients without an Australian Section 3 disclosure requirement are omitted; entries with incomplete data remain for review. These ranges do not change the actual recipe or the hazard statements selected in Step 2. Manually omitted items appear below and can be restored there.</p>
              <div class="sds-table-scroll">
                <v-table density="compact">
                  <thead><tr><th>Name</th><th>CAS</th><th>Lower conc. %</th><th>Upper conc. %</th><th>Note</th><th>Action</th></tr></thead>
                  <tbody>
                    <tr v-for="row in visibleRanges" :key="row.key" :class="rowNotes.get(row.key)?.missingGhs ? 'bg-warning' : rowNotes.get(row.key)?.notes.length ? 'bg-caution' : undefined">
                      <td>{{ row.name }}<div class="text-caption text-medium-emphasis">Formula: {{ formatSdsPercent(row.actual) }}%</div></td><td>{{ row.cas }}</td>
                      <td><v-text-field v-model="row.lower" type="number" min="0" max="100" step="any" :aria-label="row.name + ' lower concentration'" variant="outlined" density="compact" hide-details="auto" class="sds-concentration" /></td>
                      <td><v-text-field v-model="row.upper" type="number" min="0" max="100" step="any" :aria-label="row.name + ' upper concentration'" variant="outlined" density="compact" hide-details="auto" class="sds-concentration" /></td>
                      <td class="sds-row-notes text-caption"><div v-for="note in rowNotes.get(row.key)?.notes || []" :key="note" class="mb-1">{{ note }}</div><span v-if="!rowNotes.get(row.key)?.notes.length">-</span></td>
                      <td class="sds-row-action"><v-checkbox v-model="manuallyOmittedKeys" :value="row.key" class="sds-omit-checkbox" label="Omit this ingredient" :aria-label="row.name + ': Omit this ingredient'" :disabled="isGenerating" density="compact" hide-details /></td>
                    </tr>
                    <tr v-if="!visibleRanges.length"><td colspan="6">No ingredients are selected for disclosure.</td></tr>
                  </tbody>
                </v-table>
              </div>
              <div v-if="globalRangeErrors.length" class="text-error text-body-2 mt-3" role="alert"><div v-for="error in globalRangeErrors" :key="error">{{ error }}</div></div>
              <details v-if="omittedRows.length" :open="manuallyOmittedKeys.length > 0" class="mt-3 text-body-2"><summary>{{ omittedRows.length }} ingredient(s) omitted from Section 3</summary><div v-for="row in omittedRows" :key="row.key" class="mt-2">{{ row.name }} ({{ formatSdsPercent(row.actual) }}%): {{ row.reason }}<div v-for="note in row.notes" :key="note" class="text-caption">{{ note }}</div><v-checkbox v-if="row.manual" v-model="manuallyOmittedKeys" :value="row.key" class="sds-omit-checkbox" label="Omit this ingredient" :aria-label="'Restore ' + row.name + ' by unchecking Omit this ingredient'" :disabled="isGenerating" density="compact" hide-details /></div></details>
              <v-alert type="info" variant="tonal" class="mt-3">Sections 4-16 will be generated as a draft. Missing physical properties, label elements, toxicology and transport data are marked for confirmation. Check all generated instructions for this product before issue.</v-alert>
            </v-stepper-window-item>

            <v-stepper-window-item :value="2">
              <h2 class="text-h6 mb-3">Confirm hazard statements</h2>
              <v-alert type="info" variant="tonal" class="mb-3">All codes from GHS Information are preselected, including below-criteria and unresolved codes. Review each selection against your supplier SDS. The app evaluates Australian GHS 7 thresholds for liquid mixtures.</v-alert>
              <div class="sds-table-scroll">
                <v-table density="compact">
                  <thead><tr><th>Include</th><th>Category</th><th>Hazard statement</th><th>Formula screen</th></tr></thead>
                  <tbody>
                    <tr v-for="row in snapshot.rows" :key="row.code">
                      <td><v-checkbox v-model="selectedCodes" :value="row.code" :label="row.code" hide-details density="compact" /></td>
                      <td>{{ row.categories?.map(value => 'Category ' + value).join('; ') || 'Confirm category' }}</td>
                      <td>{{ row.statement }}</td>
                      <td>{{ row.status === 'include' ? 'Meets evaluated criteria' : row.status === 'below' ? 'Below evaluated criteria' : 'More data / review required' }}</td>
                    </tr>
                    <tr v-if="!snapshot.rows.length"><td colspan="4">No hazard codes are available; classification completeness must be assessed independently.</td></tr>
                  </tbody>
                </v-table>
              </div>
              <v-switch v-model="autoLabelElements" label="Choose signal word, pictograms and precautionary statements automatically" color="btnImportant" hide-details class="mt-3" />
              <v-row dense class="mt-3">
                <v-col cols="12" md="4"><v-select v-model="signalWord" :items="['To be confirmed', 'Danger', 'Warning', 'None']" :disabled="autoLabelElements" label="Signal word" variant="outlined" density="compact" hide-details="auto" /></v-col>
                <v-col cols="12" md="8"><v-select v-model="pictograms" :items="SDS_PICTOGRAMS" :disabled="autoLabelElements" label="Pictograms" multiple chips closable-chips variant="outlined" density="compact" hide-details="auto" /></v-col>
                <v-col cols="12"><v-textarea v-model="precautions" :readonly="autoLabelElements" label="Applicable GHS precautionary statements" :rows="3" auto-grow variant="outlined" density="compact" hide-details="auto" /></v-col>
                <v-col cols="12"><v-textarea v-model="otherHazards" label="Other hazards / additional hazard information" :rows="2" auto-grow variant="outlined" density="compact" hide-details="auto" /></v-col>
              </v-row>
              <v-alert v-if="automaticReviewNotes.length" type="warning" variant="tonal" class="mt-3"><div v-for="note in automaticReviewNotes" :key="note">{{ note }}</div></v-alert>
              <p class="text-body-2 mt-3">Marine pollutant (full formula): <strong>{{ marineAssessment.value }}</strong>. {{ marineAssessment.reason }}<span v-if="marineAssessment.usesFallbackMFactor"> Missing M-factors use M=1.</span></p>
            </v-stepper-window-item>

            <v-stepper-window-item :value="3">
              <h2 class="text-h6 mb-3">Product and supplier details</h2>
              <v-row dense>
                <v-col cols="12" md="8"><v-text-field v-model="product.name" label="Product name *" variant="outlined" density="compact" hide-details="auto" /></v-col>
                <v-col cols="12" md="4"><v-text-field v-model="product.code" label="Product code / other identifier" variant="outlined" density="compact" hide-details="auto" /></v-col>
                <v-col cols="12" md="6"><v-text-field v-model="product.form" label="Product form *" variant="outlined" density="compact" hide-details="auto" /></v-col>
                <v-col cols="12" md="6"><v-text-field v-model="product.date" label="Preparation / revision date" type="date" variant="outlined" density="compact" hide-details="auto" /></v-col>
                <v-col cols="12" md="6"><v-textarea v-model="product.identifiedUses" label="Identified uses *" :rows="2" auto-grow variant="outlined" density="compact" hide-details="auto" /></v-col>
                <v-col cols="12" md="6"><v-textarea v-model="product.usesAdvisedAgainst" label="Uses advised against *" :rows="2" auto-grow variant="outlined" density="compact" hide-details="auto" /></v-col>
              </v-row>
              <p class="text-caption my-3">Saved SDS defaults are prefilled below. Changes here apply to this draft. Supplier name, full address, business telephone and emergency telephone number(s) are required to generate the draft.</p>
              <SdsDefaultsFields v-model="settingsDraft" :baseline-value="settingsBaseline" show-status />
              <v-alert v-if="productErrors.length" type="warning" variant="tonal" class="mt-3"><div v-for="error in productErrors" :key="error">{{ error }}</div></v-alert>
            </v-stepper-window-item>

            <v-stepper-window-item :value="4">
              <h2 class="text-h6 mb-3">Download draft</h2>
              <p class="text-body-2 mb-3">The draft includes all 16 sections. Download the self-contained HTML file, then open it and use Print / Save as PDF. It requires product-specific review before issue.</p>
              <v-btn color="btnImportant" prepend-icon="mdi-download" variant="flat" @click="downloadDraft">Download draft</v-btn>
              <p v-if="downloadStatus" role="status" class="text-caption mt-2">{{ downloadStatus }}</p>
              <v-alert v-if="reviewItems.length" type="warning" variant="tonal" class="mt-3"><details><summary>App review notes - excluded from the SDS ({{ reviewItems.length }})</summary><div v-for="note in reviewItems" :key="note" class="mt-2">{{ note }}</div></details></v-alert>
              <iframe v-if="generatedHtml" :srcdoc="previewHtml" sandbox="" title="SDS draft preview" class="sds-draft-preview mt-4" />
            </v-stepper-window-item>
          </v-stepper-window>
        </v-stepper>
        <v-alert v-if="errorMessage" type="error" variant="tonal" class="mt-3">{{ errorMessage }}</v-alert>
      </v-card-text>
      <v-card-actions class="sds-generator-actions">
        <v-btn variant="text" :disabled="isGenerating" @click="close">Cancel</v-btn>
        <v-spacer />
        <v-btn v-if="step > 1" variant="text" :disabled="isGenerating" @click="step--">Back</v-btn>
        <v-btn v-if="step < 3" color="btnImportant" variant="flat" :loading="isLoadingDefaults" :disabled="isLoadingDefaults || (step === 1 && !!rangeErrors.length)" @click="nextStep">Next</v-btn>
        <v-btn v-if="step === 3" color="btnImportant" variant="flat" :loading="isGenerating" :disabled="!!rangeErrors.length || !ranges.length" @click="generateDraft">Generate Draft</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, onBeforeUnmount, ref, shallowRef, watch } from "vue"
import { useSdsSettings } from "@/composables/useSdsSettings.js"
import { normaliseSdsSettings } from "@/utils/sdsSettings.js"
import { deriveSdsLabelElements, detectMarinePollutant, selectSdsComposition } from "@/utils/sdsRules.js"
import { deriveSdsPrecautions } from "@/utils/sdsPrecautions.js"
import { SDS_PICTOGRAMS, buildSdsDraft, captureSdsSnapshot, formatSdsPercent, localIsoDate, makeSdsRanges, sdsDraftHtml, sdsRangeNotes, sdsRangeValidation } from "@/utils/sdsDraft.js"
import SdsDefaultsFields from "@/components/SdsDefaultsFields.vue"

const props = defineProps({ modelValue: Boolean, summary: { type: Object, required: true } })
const emit = defineEmits(["update:modelValue"])
const { sdsSettings, loadSdsSettings, loadError } = useSdsSettings()
const stepTitles = ["Composition", "Hazards", "Product", "Download"]
const step = ref(1)
const snapshot = shallowRef({ rows: [], section3: [], materials: [], missing: [], assumptions: [] })
const product = ref({})
const settingsDraft = ref(normaliseSdsSettings())
const settingsBaseline = shallowRef(normaliseSdsSettings())
const selectedCodes = ref([])
const ranges = ref([])
const manuallyOmittedKeys = ref([])
const signalWord = ref("To be confirmed")
const pictograms = ref([])
const autoLabelElements = ref(true)
const precautions = ref("")
const otherHazards = ref("")
const productErrors = ref([])
const errorMessage = ref("")
const isGenerating = ref(false)
const isLoadingDefaults = ref(false)
const reviewItems = ref([])
let resetVersion = 0
const generatedHtml = ref("")
const downloadStatus = ref("")
const downloadUrls = new Set()
const rangeValidation = computed(() => sdsRangeValidation(ranges.value, manuallyOmittedKeys.value))
const rangeErrors = computed(() => rangeValidation.value.errors)
const rangeNotes = computed(() => sdsRangeNotes(snapshot.value, ranges.value, manuallyOmittedKeys.value))
const composition = computed(() => selectSdsComposition(snapshot.value, ranges.value))
const visibleRanges = computed(() => {
  const keys = new Set(composition.value.included.map(row => row.key))
  const omitted = new Set(manuallyOmittedKeys.value)
  return ranges.value.filter(row => keys.has(row.key) && !omitted.has(row.key))
})
const omittedRows = computed(() => {
  const omitted = new Set(manuallyOmittedKeys.value)
  return [...composition.value.included.filter(row => omitted.has(row.key))
    .map(row => ({ ...row, manual: true, reason: "Manually marked below disclosure requirement." })), ...composition.value.omitted]
})
const rowNotes = computed(() => {
  const warnings = new Map(rangeNotes.value.map(row => [row.key, row.notes]))
  return new Map(composition.value.included.map(row => {
    const errors = rangeValidation.value.rowErrors.get(row.key) || []
    const notes = [...new Set([...row.notes, ...errors, ...(!errors.length ? warnings.get(row.key) || [] : [])])]
    return [row.key, { notes, missingGhs: !!row.missingGhs }]
  }))
})
const globalRangeErrors = computed(() => {
  const visible = new Set(visibleRanges.value.map(row => row.key))
  return [...rangeValidation.value.globalErrors, ...ranges.value.filter(row => !visible.has(row.key))
    .flatMap(row => (rangeValidation.value.rowErrors.get(row.key) || []).map(note => row.name + ": " + note))]
})
const marineAssessment = computed(() => detectMarinePollutant(snapshot.value))
const selectedHazards = computed(() => snapshot.value.rows.filter(row => selectedCodes.value.includes(row.code)))
const automaticLabels = computed(() => deriveSdsLabelElements(selectedHazards.value, { incomplete: !!snapshot.value.missing.length }))
const automaticPrecautions = computed(() => deriveSdsPrecautions(selectedHazards.value, { form: product.value.form || "Liquid" }))
const automaticReviewNotes = computed(() => [...new Set([...automaticLabels.value.reviewNotes, ...automaticPrecautions.value.reviewNotes])])
watch([autoLabelElements, automaticLabels, automaticPrecautions], () => {
  if (!autoLabelElements.value) return
  signalWord.value = automaticLabels.value.signalWord
  pictograms.value = SDS_PICTOGRAMS.filter(value => automaticLabels.value.pictogramIds.includes(value.slice(0, 5)))
  precautions.value = automaticPrecautions.value.text
}, { immediate: true })
const previewHtml = computed(() => generatedHtml.value.replace(/<button class="print-button"[^>]*>.*?<\/button>/, ""))

async function reset() {
  const version = ++resetVersion
  isLoadingDefaults.value = true
  snapshot.value = captureSdsSnapshot(props.summary)
  selectedCodes.value = snapshot.value.rows.map(row => row.code)
  ranges.value = makeSdsRanges(snapshot.value)
  manuallyOmittedKeys.value = []
  autoLabelElements.value = true; precautions.value = ""; otherHazards.value = ""
  step.value = 1; productErrors.value = []; errorMessage.value = ""; generatedHtml.value = ""; downloadStatus.value = ""; reviewItems.value = []
  try {
    await loadSdsSettings()
    if (version !== resetVersion || !props.modelValue) return
    settingsDraft.value = normaliseSdsSettings(sdsSettings.value)
    settingsBaseline.value = { ...settingsDraft.value }
    product.value = { name: "", code: "", form: settingsDraft.value.productForm, date: localIsoDate(),
      identifiedUses: settingsDraft.value.identifiedUses, usesAdvisedAgainst: settingsDraft.value.usesAdvisedAgainst }
  } finally { if (version === resetVersion) isLoadingDefaults.value = false }
}
watch(() => props.modelValue, open => { if (open) reset(); else resetVersion++ }, { immediate: true })

function nextStep() {
  if (isLoadingDefaults.value) return
  if (step.value === 1 && rangeErrors.value.length) return
  if (step.value < 3) step.value++
}

function validateProductDetails() {
  const required = [[product.value.name, "Product name"], [product.value.form, "Product form"],
    [product.value.identifiedUses, "Identified uses"], [product.value.usesAdvisedAgainst, "Uses advised against"],
    ...[["supplierName", "Supplier name"], ["supplierAddress", "Full street address"], ["supplierTelephone", "Business telephone"], ["emergencyNumbers", "Emergency telephone number(s)"]]
      .map(([key, label]) => [settingsDraft.value[key], label])]
  productErrors.value = required.filter(([value]) => !String(value || "").trim()).map(([, label]) => label + " is required.")
  return productErrors.value.length === 0
}

async function generateDraft() {
  if (isLoadingDefaults.value || isGenerating.value || rangeErrors.value.length || !validateProductDetails()) return
  isGenerating.value = true; errorMessage.value = ""
  try {
    await new Promise(resolve => setTimeout(resolve, 0))
    const draft = buildSdsDraft({ product: product.value, settings: settingsDraft.value, snapshot: snapshot.value,
      selectedCodes: selectedCodes.value, ranges: ranges.value, signalWord: signalWord.value,
      omittedKeys: manuallyOmittedKeys.value,
      pictograms: pictograms.value, precautions: precautions.value, otherHazards: otherHazards.value })
    generatedHtml.value = sdsDraftHtml(draft)
    reviewItems.value = [...new Set(draft.reviewItems)]
    step.value = 4
  } catch (error) { errorMessage.value = error?.message || "The SDS draft could not be generated." }
  finally { isGenerating.value = false }
}

function downloadDraft() {
  if (!generatedHtml.value) return
  try {
    const url = URL.createObjectURL(new Blob([generatedHtml.value], { type: "text/html;charset=utf-8" }))
    downloadUrls.add(url)
    const link = document.createElement("a")
    link.href = url
    link.download = (String(product.value.name || "product").replace(/[^a-z0-9_-]+/gi, "_").slice(0, 90) || "product") + "-SDS-DRAFT.html"
    document.body.appendChild(link); link.click(); link.remove()
    downloadStatus.value = "Draft download started."
  } catch { downloadStatus.value = "Download failed. Please try again." }
}
function close() { if (!isGenerating.value) emit("update:modelValue", false) }
onBeforeUnmount(() => { resetVersion++; for (const url of downloadUrls) URL.revokeObjectURL(url) })
</script>

<style scoped>
.sds-generator { max-height: 92dvh; }
.sds-generator > .v-card-title, .sds-generator-actions { flex-shrink: 0; }
.sds-generator-actions { position: sticky; bottom: 0; z-index: 2; background: rgba(var(--v-theme-surface), 0.94); }
.sds-table-scroll { overflow-x: auto; }
.sds-concentration { min-width: 130px; }
.sds-row-notes { min-width: 250px; max-width: 440px; white-space: normal; vertical-align: top; }
.sds-row-action { min-width: 210px; vertical-align: top; }
.sds-omit-checkbox :deep(.v-label) { font-size: 0.75rem; }
.sds-draft-preview { display: block; width: 100%; height: 55vh; background: white; border: 1px solid #ccc; }
</style>
