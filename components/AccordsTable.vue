<!-- components/AccordsTable.vue -->
<template>
  <v-card class="pa-3 h-full d-flex flex-column accords-card" color="card">
    <div class="d-flex align-center justify-space-between mb-3 accords-toolbar">
      <h2 class="text-h6">Accords [{{ displayedAccords.length }}]</h2>

      <div class="d-flex flex-wrap ga-2 accords-toolbar-actions">
        <v-btn size="small" variant="outlined" prepend-icon="mdi-eye-off-outline" :disabled="!tablePreferencesReady" @click="hiddenAccordsDialog = true">Hidden accords ({{ hiddenAccords.length }})</v-btn>
<v-btn size="small" variant="flat" prepend-icon="mdi-upload" @click="openLoadDialog" color="btnImport">
          Upload
        </v-btn>

        <ClientOnly>
          <v-btn
            size="small"
            variant="outlined"
            prepend-icon="mdi-download"
            :disabled="allDisplayedAccordRecords.length === 0"
            @click="openSaveDialog"
          >
            Download
          </v-btn>
          <template #fallback>
            <span class="accord-save-placeholder" aria-hidden="true">Download</span>
          </template>
        </ClientOnly>
      </div>
    </div>

    <v-alert v-if="tablePreferencesError" type="error" variant="tonal" density="compact" class="mb-2" role="alert">{{ tablePreferencesError }}<v-btn v-if="!tablePreferencesReady" variant="text" size="small" @click="loadTablePreferences">Retry</v-btn></v-alert>
    <span class="row-reorder-status" role="status" aria-live="polite">{{ accordReorder.message }}</span>
    <div class="accords-table-scroll">
      <table class="accords-table w-100 text-body-2">
        <thead>
          <tr class="bg-grey-lighten-3">
            <th class="accord-name-col text-left py-2">Name</th>
            <th class="accord-conc-col text-right py-2">Conc %</th>
            <th class="accord-etoh-col text-right py-2">ETOH %</th>
            <th class="accord-cost-col text-right py-2" :title="`${appCurrency} per gram`">{{ appCurrencySymbol }}/g</th>
            <th class="accord-date-col text-left py-2">Dated</th>
            <th class="accord-actions-col accord-actions-header text-right py-2">
              <span class="accord-actions-label">Actions</span>
            </th>
          </tr>
        </thead>

        <tbody>
          <tr v-for="a in displayedAccords" :key="accordIdentity(a)" :class="{ 'row-dragging': accordReorder.draggedKey === accordIdentity(a), 'row-drop-before': accordReorder.targetKey === accordIdentity(a) && !accordReorder.after, 'row-drop-after': accordReorder.targetKey === accordIdentity(a) && accordReorder.after }" @dragover="accordReorder.over($event, accordIdentity(a))" @drop="accordReorder.drop($event, accordIdentity(a))">
            <td class="accord-name-col py-1">
              <div class="d-flex flex-column">
                <div class="d-flex align-center ga-1"><button type="button" class="row-reorder-handle" :draggable="tablePreferencesReady && displayedAccords.length > 1" :disabled="!tablePreferencesReady || displayedAccords.length < 2" :aria-label="`Reorder ${a.name || 'accord'}`" title="Drag to reorder. Alt + Up/Down moves one row." @dragstart.stop="accordReorder.start($event, accordIdentity(a))" @dragend="accordReorder.end" @keydown.alt.up.prevent.stop="accordReorder.moveBy(accordIdentity(a), -1)" @keydown.alt.down.prevent.stop="accordReorder.moveBy(accordIdentity(a), 1)"><v-icon icon="mdi-drag" size="18" aria-hidden="true" /></button><span class="font-weight-medium">{{ a.name || "-" }}</span></div>
                <span class="text-caption text-grey">Items: {{ Array.isArray(a.items) ? a.items.length : 0 }}</span>

                <span class="mobile-accord-detail text-caption text-grey-darken-1">
                  Conc: {{ fmtPct(a.totalConcentrationPercent) }}
                </span>
                <span class="mobile-accord-detail text-caption text-grey-darken-1">
                  {{ appCurrencySymbol }}/g: <span v-if="isFiniteNum(a.costPerGram)">{{ Number(a.costPerGram).toFixed(4) }}</span><span v-else>-</span>
                </span>
                <span class="mobile-accord-detail text-caption text-grey">
                  Dated: {{ formatDateDdMmYyyy(a.dateSaved || a.date) }}
                </span>
              </div>
            </td>

            <td class="accord-conc-col py-1 text-right">
              {{ fmtPct(a.totalConcentrationPercent) }}
            </td>

            <td class="accord-etoh-col py-1 text-right">
              {{ fmtPct(displayEtohPercent(a)) }}
            </td>

            <td class="accord-cost-col py-1 text-right">
              <span v-if="isFiniteNum(a.costPerGram)">{{ Number(a.costPerGram).toFixed(4) }}</span>
              <span v-else>-</span>
            </td>

            <td class="accord-date-col py-1">
              {{ formatDateDdMmYyyy(a.dateSaved || a.date) }}
            </td>

            <td class="accord-actions-col py-1 text-right">
              <div class="desktop-accord-actions">
                <v-btn size="x-small" color="btnAdd" @click.stop="$emit('add-accord', a)" variant="flat">
                  Add
                </v-btn>

                <v-btn
                  size="x-small"
                  variant="outlined"
                  class="ml-1"
                  color="btnEdit"
                  @click.stop="openEditDialog(a)"
                >
                  Edit
                </v-btn>

                <v-btn
                  icon="mdi-close"
                  size="x-small"
                  variant="text"
                  color="btnDelete"
                  @click.stop="askDeleteAccord(a)"
                />
                <v-btn icon="mdi-eye-off-outline" size="x-small" variant="text" :disabled="!tablePreferencesReady" :aria-label="`Hide ${a.name || 'accord'}`" title="Hide accord" @click.stop="hideAccord(a)" />
              </div>

              <v-btn
                class="mobile-accord-actions-trigger"
                icon="mdi-dots-vertical"
                size="x-small"
                variant="tonal"
                @click.stop="openActionMenu(a)"
              />
            </td>
          </tr>

          <tr v-if="displayedAccords.length === 0">
            <td colspan="6" class="text-center py-4 text-grey">
              {{ accordSearchTerm ? "No accords match this search." : hiddenAccords.length ? "All accords are hidden. Restore them using Hidden accords." : "No accords loaded/saved yet." }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>


    <v-dialog v-model="hiddenAccordsDialog" max-width="780" aria-labelledby="hidden-accords-heading">
      <v-card color="card" class="hidden-accords-card">
        <v-card-title id="hidden-accords-heading">Hidden accords ({{ hiddenAccords.length }})</v-card-title>
        <v-card-text class="hidden-accords-body">
          <p class="text-caption mb-3">Hidden accords remain available to recipes and batches. Hiding and table order are saved in this browser.</p>
          <v-text-field v-model="hiddenAccordsSearch" label="Search hidden accords" prepend-inner-icon="mdi-magnify" variant="outlined" density="compact" hide-details clearable class="mb-3" />
          <v-alert v-if="tablePreferencesError" type="error" variant="tonal" density="compact" class="mb-3" role="alert">{{ tablePreferencesError }}</v-alert>
          <div class="hidden-accords-scroll"><table class="w-100 text-body-2" aria-label="Hidden accords"><thead><tr><th class="text-left">Name</th><th class="text-left">Dated</th><th class="text-right">Items</th><th><span class="row-reorder-status">Restore</span></th></tr></thead><tbody>
            <tr v-for="a in filteredHiddenAccords" :key="accordIdentity(a)"><td>{{ a.name || '-' }}</td><td>{{ formatDateDdMmYyyy(a.dateSaved || a.date) }}</td><td class="text-right">{{ Array.isArray(a.items) ? a.items.length : 0 }}</td><td class="text-right"><v-btn size="small" variant="text" prepend-icon="mdi-eye-outline" :disabled="!tablePreferencesReady" :aria-label="`Unhide ${a.name || 'accord'}`" @click="unhideAccord(a)">Unhide</v-btn></td></tr>
            <tr v-if="!filteredHiddenAccords.length"><td colspan="4" class="text-center pa-4">{{ hiddenAccords.length ? 'No hidden accords match this search.' : 'No hidden accords.' }}</td></tr>
          </tbody></table></div>
        </v-card-text>
        <v-card-actions><v-btn variant="text" @click="hiddenAccordsDialog = false">Close</v-btn></v-card-actions>
      </v-card>
    </v-dialog>

    <!-- MOBILE ACCORD ACTIONS DIALOG -->
    <v-dialog v-model="actionMenuDialog" max-width="360">
      <v-card>
        <v-card-title class="d-flex align-center justify-space-between text-h6">
          <span>{{ actionMenuAccord?.name || "Accord Actions" }}</span>
          <v-btn icon="mdi-close" variant="text" size="small" @click="closeActionMenu" />
        </v-card-title>

        <v-card-text>
          <div class="d-flex flex-column ga-2">
            <v-btn color="btnAdd" variant="flat" block @click="addActionMenuAccord">
              Add
            </v-btn>
            <v-btn color="btnEdit" variant="outlined" block @click="editActionMenuAccord">
              Edit
            </v-btn>
            <v-btn variant="outlined" prepend-icon="mdi-eye-off-outline" block :disabled="!tablePreferencesReady" @click="hideActionMenuAccord">Hide</v-btn>
            <v-btn color="btnDelete" variant="flat" block @click="deleteActionMenuAccord">
              Delete
            </v-btn>
          </div>
        </v-card-text>
      </v-card>
    </v-dialog>

    <!-- DELETE ACCORD CONFIRMATION DIALOG -->
    <v-dialog v-model="deleteDialog" max-width="520">
      <v-card>
        <v-card-title class="d-flex align-center justify-space-between text-h6">
          <span>Delete Accord</span>
          <v-btn icon="mdi-close" variant="text" size="small" @click="cancelDeleteAccord" />
        </v-card-title>

        <v-card-text>
          Are you sure you want to delete this accord?
          <div v-if="pendingDeleteAccord?.name" class="text-caption text-grey mt-2">
            {{ pendingDeleteAccord.name }}
          </div>
        </v-card-text>

        <v-card-actions class="modal-actions-split">
          <v-btn variant="text" @click="cancelDeleteAccord">Cancel</v-btn>
          <v-spacer />
          <v-btn color="btnDelete" variant="flat" @click="confirmDeleteAccord">Confirm</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <JsonUploadDialog
      v-model="loadDialog"
      schema="accords"
      :parse-records="parseAccordImport"
      item-label="accord(s)"
      @confirm="confirmAccordImport"
    />

    <!-- SAVE DIALOG -->
    <DataDownloadDialog v-model="saveDialog" :data="allDisplayedAccordRecords" :filename="saveFilename" schema="accords" />

    <!-- EDIT DIALOG -->
    <v-dialog v-model="editDialog" max-width="1400">
      <v-card>
        <v-card-title class="d-flex align-center justify-space-between text-h6">
          <span>Edit Accord</span>
          <v-btn icon="mdi-close" variant="text" size="small" @click="cancelEdit" />
        </v-card-title>
        <v-card-text>
          <v-form ref="editForm" v-model="editValid">
            <div class="edit-accord-name-date-row">
              <v-text-field
                v-model="editDraft.name"
                label="Name"
                :rules="[v => !!String(v || '').trim() || 'Name is required']"
                required
                density="comfortable"
              />

              <v-text-field
                v-model="editDraft.dateSaved"
                label="Date (optional)"
                placeholder="DD-MM-YYYY"
                density="comfortable"
              />
            </div>

            <v-textarea
              v-model="editDraft.notes"
              label="Notes (optional)"
              auto-grow
              rows="3"
              density="comfortable"
            />
          </v-form>

          <v-divider class="my-4" />

          <div class="d-flex align-center justify-space-between mb-2">
            <div class="text-caption text-grey align-self-center">
              Total grams (computed): <b>{{ computedEditTotalGrams.toFixed(3) }}</b> g
            </div>
            <v-btn size="small" variant="tonal" @click="addEditItem">ADD INGREDIENT</v-btn>
          </div>

          <div class="edit-items-table-wrap">
            <table class="edit-items-table w-100 text-body-2">
              <thead>
                <tr>
                  <th class="edit-item-ingredient-col text-left py-2">Ingredient</th>
                  <th class="edit-item-cas-col text-left py-2">CAS</th>
                  <th class="edit-item-grams-col text-right py-2">Grams</th>
                  <th class="edit-item-dilution-col text-right py-2">Dilution %</th>
                  <th class="edit-item-dilutant-col text-left py-2">Dilutant</th>
                  <th class="edit-item-actions-col text-center py-2">&nbsp;</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(it, idx) in editDraft.items" :key="it.__rowKey">
                  <td class="py-1">
                    <v-autocomplete
                      v-model="it.key"
                      :items="ingredientOptions"
                      item-title="title"
                      item-value="value"
                      label="Ingredient"
                      density="compact"
                      hide-details
                      clearable
                      @update:modelValue="onEditItemKeyChanged(it)"
                    />
                    <div v-if="needsSupplierChoice(it)" class="text-caption text-error mt-1">Select the ingredient and supplier.</div>
                  </td>

                  <td class="py-1 edit-item-cas-cell">
                    <div class="edit-item-cas-readonly">
                      <span class="edit-item-cas-label">CAS</span>
                      <span class="edit-item-cas-value">{{ it.cas || "-" }}</span>
                    </div>
                  </td>

                  <td class="py-1 text-right">
                    <v-text-field
                      v-model.number="it.gramsAdded"
                      label="Grams"
                      type="number"
                      density="compact"
                      hide-details
                      :min="0"
                    />
                  </td>

                  <td class="py-1 text-right">
                    <v-text-field
                      v-model.number="it.dilution"
                      label="%"
                      type="number"
                      density="compact"
                      hide-details
                      :min="0"
                      :max="100"
                    />
                  </td>

                  <td class="py-1">
                    <DilutantSelect
                      v-model="it.dilutant"
                      v-model:custom-dilutant="it.customDilutant"
                      :ingredient-map="ingredientMap"
                      label="Dilutant"
                    />
                  </td>

                  <td class="py-1 text-center">
                    <v-btn
                      icon="mdi-delete"
                      size="x-small"
                      variant="text"
                      color="error"
                      @click="removeEditItem(idx)"
                    />
                  </td>
                </tr>

                <tr v-if="!editDraft.items || editDraft.items.length === 0">
                  <td colspan="7" class="text-center py-3 text-grey">No items in this accord.</td>
                </tr>
              </tbody>
            </table>
          </div>

        </v-card-text>

        <v-card-actions class="modal-actions-split">
          <v-btn variant="text" @click="cancelEdit">Cancel</v-btn>
          <v-spacer />
          <v-btn color="btnSave" variant="flat" :disabled="!editValid" @click="saveEdit">Save</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-card>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { resolveIngredientReference, repairIngredientReferences } from "@/utils/ingredientReferences.js"
import JsonUploadDialog from "@/components/JsonUploadDialog.vue"
import DataDownloadDialog from "@/components/DataDownloadDialog.vue"
import DilutantSelect from "@/components/DilutantSelect.vue"
import { useRowReorder } from "@/composables/useRowReorder.js"
import { useGeneralSettings } from "@/composables/useGeneralSettings.js"
import bundledAccords from "@/assets/data/accords.json"

const { appCurrency, appCurrencySymbol } = useGeneralSettings()

const props = defineProps({
  accords: { type: Array, default: () => [] },
  // ingredientMap keyed by unique ingredient key (string)
  ingredientMap: { type: Object, required: true },
  searchTerm: { type: String, default: "" }
})

const emit = defineEmits(["update:accords", "add-accord"]) 

const accordsModel = computed({
  get: () => props.accords,
  set: (v) => emit("update:accords", v)
})

function isAccordRecord(x) {
  return String(x?.type || "").toUpperCase() === "ACCORD" ||
    String(x?.kind || "").toLowerCase() === "accord" ||
    String(x?.cas || "").toUpperCase() === "ACCORD"
}

function accordKeys(a) {
  return [a?.id, a?.key, a?.name]
    .map(v => String(v ?? "").trim())
    .filter(Boolean)
}

function hasAccordKey(a, key) {
  const k = String(key || "").trim()
  if (!k) return false
  return accordKeys(a).includes(k)
}

// Accord display is now sourced from accordsModel only.
// Do not pull accord records out of ingredientMap anymore, otherwise deleted legacy accords
// can reappear after refresh even after assets/data/accords.json was updated.
const allDisplayedAccordRecords = computed(() => {
  const seen = new Set()
  const out = []
  for (const a of (Array.isArray(accordsModel.value) ? accordsModel.value : [])) {
    if (!a || !isAccordRecord(a)) continue
    const id = String(a.id || a.key || a.name || "")
    if (id && seen.has(id)) continue
    if (id) seen.add(id)
    const items = repairIngredientReferences(a.items, props.ingredientMap)
    out.push(items === a.items ? a : { ...a, items })
  }
  return out
})

const ingredientsTableSearch = ref("")
const ACCORD_TABLE_STORAGE_KEY = 'ingredientOrganiser.accordTable.v1'
const tablePreferences = ref({ version: 1, hidden: [], order: [] })
const tablePreferencesReady = ref(false), tablePreferencesError = ref('')
const hiddenAccordsDialog = ref(false), hiddenAccordsSearch = ref('')
function normaliseTablePreferences(value) {
  if (!value || value.version !== 1 || !Array.isArray(value.hidden) || !Array.isArray(value.order) || [...value.hidden, ...value.order].some(key => typeof key !== 'string' || !key.trim())) throw new Error('Saved accord table settings are invalid.')
  return { version: 1, hidden: [...new Set(value.hidden)], order: [...new Set(value.order)] }
}
function loadTablePreferences() {
  try {
    const raw = window.localStorage.getItem(ACCORD_TABLE_STORAGE_KEY)
    tablePreferences.value = raw === null ? { version: 1, hidden: [], order: [] } : normaliseTablePreferences(JSON.parse(raw))
    tablePreferencesReady.value = true; tablePreferencesError.value = ''
  } catch (error) { tablePreferencesError.value = 'Could not read saved accord table settings. ' + (error.message || ''); tablePreferencesReady.value = false }
}
function saveTablePreferences(value) {
  if (!tablePreferencesReady.value) return false
  try {
    const next = normaliseTablePreferences(value)
    window.localStorage.setItem(ACCORD_TABLE_STORAGE_KEY, JSON.stringify(next))
    tablePreferences.value = next; tablePreferencesError.value = ''
    return true
  } catch (error) { tablePreferencesError.value = 'Could not save accord table settings. ' + (error.message || ''); return false }
}
const hiddenAccordKeys = computed(() => new Set(tablePreferences.value.hidden))
const orderedAccords = computed(() => {
  const positions = new Map(tablePreferences.value.order.map((key, index) => [key, index]))
  return allDisplayedAccordRecords.value.map((record, index) => ({ record, index })).sort((a, b) => (positions.get(accordIdentity(a.record)) ?? Infinity) - (positions.get(accordIdentity(b.record)) ?? Infinity) || a.index - b.index).map(entry => entry.record)
})
const hiddenAccords = computed(() => orderedAccords.value.filter(a => hiddenAccordKeys.value.has(accordIdentity(a))))
const filteredHiddenAccords = computed(() => {
  const terms = String(hiddenAccordsSearch.value || '').trim().toLowerCase().split(/\s+/).filter(Boolean)
  return hiddenAccords.value.filter(a => terms.every(term => `${a.name || ''} ${a.notes || ''} ${a.dateSaved || a.date || ''}`.toLowerCase().includes(term)))
})
function hideAccord(a) {
  const key = accordIdentity(a)
  if (!key) return false
  return saveTablePreferences({ ...tablePreferences.value, hidden: [...new Set([...tablePreferences.value.hidden, key])] })
}
function unhideAccord(a) { return saveTablePreferences({ ...tablePreferences.value, hidden: tablePreferences.value.hidden.filter(key => key !== accordIdentity(a)) }) }
function saveAccordOrder(rows) {
  const visible = new Set(displayedAccords.value.map(accordIdentity))
  let index = 0
  const order = orderedAccords.value.map(a => visible.has(accordIdentity(a)) ? accordIdentity(rows[index++]) : accordIdentity(a)).filter(Boolean)
  return saveTablePreferences({ ...tablePreferences.value, order })
}
const accordReorder = useRowReorder({ rows: () => displayedAccords.value, keyFor: accordIdentity, save: saveAccordOrder, labelFor: a => a.name || 'Accord', enabled: () => tablePreferencesReady.value })
// Default OFF: searching ingredients must not hide accords by default.
const filterAccordsTable = ref(false)

function onIngredientsTableSearch(e) {
  const detail = e?.detail || {}
  filterAccordsTable.value = detail.filterAccords === true
  ingredientsTableSearch.value = String(detail.search || "")
}


function accordIdentity(a) {
  return String(a?.id || a?.key || a?.name || "").trim()
}

function mergeAccords(existing, incoming) {
  const seen = new Set()
  const out = []

  for (const a of [...(Array.isArray(existing) ? existing : []), ...(Array.isArray(incoming) ? incoming : [])]) {
    if (!a || !isAccordRecord(a)) continue
    const id = accordIdentity(a)
    if (id && seen.has(id)) continue
    if (id) seen.add(id)
    out.push(a)
  }

  return out
}

let accordsLoadVersion = 0

async function loadAccordsJson() {
  const version = ++accordsLoadVersion
  let loaded = Array.isArray(bundledAccords) ? bundledAccords : []
  try {
    const res = await $fetch("/api/accords")
    if (!Array.isArray(res) && !Array.isArray(res?.accords)) throw new Error("Invalid accords response")
    loaded = Array.isArray(res) ? res : res.accords
  } catch (err) {
    // Static hosting has no API; use the JSON included in the app build.
    console.warn("Could not load /api/accords. Using bundled accords.json.", err)
  }
  if (version !== accordsLoadVersion) return
  if (loaded.length) {
    accordsModel.value = mergeAccords(accordsModel.value, loaded)
  }
}

onMounted(() => {
  loadTablePreferences()
  loadAccordsJson()

  if (typeof window !== "undefined") {
    window.addEventListener("ingredient-organiser-search", onIngredientsTableSearch)
    window.dispatchEvent(new CustomEvent("ingredient-organiser-search-request"))
  }
})

onBeforeUnmount(() => {
  if (typeof window !== "undefined") {
    window.removeEventListener("ingredient-organiser-search", onIngredientsTableSearch)
  }
})

const accordSearchTerm = computed(() =>
  filterAccordsTable.value
    ? ingredientsTableSearch.value.trim().toLowerCase()
    : ""
)

const displayedAccords = computed(() => {
  const list = orderedAccords.value.filter(a => !hiddenAccordKeys.value.has(accordIdentity(a)))
  const term = accordSearchTerm.value
  if (!term) return list

  return list.filter((a) => {
    const name = String(a?.name || "").toLowerCase()
    const cas = String(a?.cas || "").toLowerCase()
    const type = String(a?.type || "").toLowerCase()
    const date = String(a?.dateSaved || a?.date || "").toLowerCase()
    const itemText = Array.isArray(a?.items)
      ? a.items.map((x) => `${x?.name || ""} ${x?.cas || ""}`).join(" ").toLowerCase()
      : ""

    return (
      name.includes(term) ||
      cas.includes(term) ||
      type.includes(term) ||
      date.includes(term) ||
      itemText.includes(term)
    )
  })
})


/* ---------------- helpers ---------------- */
function num(v, fallback = 0) {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

function isFiniteNum(v) {
  return Number.isFinite(Number(v))
}

function fmtPct(v) {
  const n = Number(v)
  if (!Number.isFinite(n)) return "-"
  return n.toFixed(2) + "%"
}

function formatDateDdMmYyyy(v) {
  const s = String(v || "").trim()
  if (!s) return "-"

  const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return `${iso[3]}-${iso[2]}-${iso[1]}`

  const slash = s.match(/^(\d{1,2})[\/-](\d{1,2})[\/-](\d{4})$/)
  if (slash) {
    const dd = slash[1].padStart(2, "0")
    const mm = slash[2].padStart(2, "0")
    return `${dd}-${mm}-${slash[3]}`
  }

  return s
}

function deepClone(obj) {
  return obj ? JSON.parse(JSON.stringify(obj)) : obj
}

// dilution: null/undefined/"" => 100
function dilutionFrac(row) {
  const d = row?.dilution
  if (d == null || d === "") return 1
  const n = Number(d)
  if (!Number.isFinite(n)) return 1
  return Math.max(0, Math.min(1, n / 100))
}

// Resolve ingredient from accord item (prefer key)
function resolveIngredient(item) {
  return resolveIngredientReference(item, props.ingredientMap)
}

// Ethanol fraction inside the ingredient's own solution (if solvent is ETOH)
function ethanolFractionOfIngredientMixture(ing) {
  const solvent = String(ing?.solvent || "").toUpperCase()
  if (solvent !== "ETOH") return 0

  // ingredient concentration = % raw material; remainder is solvent
  const c = ing?.concentration != null ? num(ing.concentration, 100) : 100
  return Math.max(0, Math.min(1, (100 - c) / 100))
}

// Ethanol fraction of the selected dilutant (we only track ETOH)
function ethanolFractionOfDilutant(row) {
  const d = row?.dilutant === "Other" ? (row?.customDilutant || "") : (row?.dilutant || "")
  return String(d || "").toUpperCase() === "ETOH" ? 1 : 0
}

/**
 * Display ETOH% for accord row:
 * - If saved totalEtohPercent exists => use it
 * - Else compute from accord.items[] using current ingredientMap
 */
function displayEtohPercent(accord) {
  if (accord?.totalEtohPercent != null && accord?.totalEtohPercent !== "") {
    const saved = Number(accord.totalEtohPercent)
    if (Number.isFinite(saved)) return saved
  }

  const items = Array.isArray(accord?.items) ? accord.items : []
  if (!items.length) return NaN

  const totalGrams =
    num(accord?.totalGrams, 0) > 0
      ? num(accord.totalGrams, 0)
      : items.reduce((s, it) => s + num(it?.gramsAdded, 0), 0)

  if (totalGrams <= 0) return NaN

  let etohGrams = 0
  for (const it of items) {
    const g = num(it?.gramsAdded, 0)
    if (g <= 0) continue

    const dFrac = dilutionFrac(it) // portion that is original ingredient mixture
    const baseGrams = g * dFrac
    const dilutantGrams = g * (1 - dFrac)

    const ing = resolveIngredient(it)

    etohGrams += baseGrams * ethanolFractionOfIngredientMixture(ing)
    etohGrams += dilutantGrams * ethanolFractionOfDilutant(it)
  }

  return (etohGrams / totalGrams) * 100
}


/* ---------------- mobile action menu ---------------- */
const actionMenuDialog = ref(false)
const actionMenuAccord = ref(null)

function openActionMenu(accord) {
  actionMenuAccord.value = accord || null
  actionMenuDialog.value = true
}

function closeActionMenu() {
  actionMenuDialog.value = false
  actionMenuAccord.value = null
}

function addActionMenuAccord() {
  if (!actionMenuAccord.value) return
  emit("add-accord", actionMenuAccord.value)
  closeActionMenu()
}

function editActionMenuAccord() {
  if (!actionMenuAccord.value) return
  const accord = actionMenuAccord.value
  closeActionMenu()
  openEditDialog(accord)
}

function deleteActionMenuAccord() {
  if (!actionMenuAccord.value) return
  const accord = actionMenuAccord.value
  closeActionMenu()
  askDeleteAccord(accord)
}
function hideActionMenuAccord() {
  if (actionMenuAccord.value && hideAccord(actionMenuAccord.value)) closeActionMenu()
}

/* ---------------- delete accord modal ---------------- */
const deleteDialog = ref(false)
const pendingDeleteAccord = ref(null)

function askDeleteAccord(accord) {
  pendingDeleteAccord.value = accord || null
  deleteDialog.value = true
}

function cancelDeleteAccord() {
  deleteDialog.value = false
  pendingDeleteAccord.value = null
}

async function confirmDeleteAccord() {
  const accord = pendingDeleteAccord.value
  if (!accord) {
    cancelDeleteAccord()
    return
  }

  await removeAccord(accord)
  cancelDeleteAccord()
}

/* ---------------- actions ---------------- */
async function removeAccord(accordOrId) {
  const accord =
    accordOrId && typeof accordOrId === "object"
      ? accordOrId
      : allDisplayedAccordRecords.value.find((a) => hasAccordKey(a, accordOrId))

  if (!accord) return

  const keys = accordKeys(accord)
  const key = keys[0] || ""
  if (!key) return

  try {
    const res = await $fetch("/api/accords", {
      method: "DELETE",
      body: {
        key,
        id: accord?.id,
        name: accord?.name,
        accord
      },
      query: { key }
    })

    if (res && res.ok === false) {
      throw new Error(res?.message || "Delete failed")
    }
  } catch (err) {
    console.error("Could not delete accord from assets/data/accords.json.", err)
    alert("Could not delete this accord from accords.json. Check that server/api/accords.delete.js exists, then restart Nuxt.")
    return
  }

  accordsModel.value = (Array.isArray(accordsModel.value) ? accordsModel.value : [])
    .filter((a) => !keys.some(k => hasAccordKey(a, k)))
}

/* ---------------- import accords ---------------- */
const loadDialog = ref(false)

function openLoadDialog() {
  loadDialog.value = true
}

function parseAccordImport(json) {
  if (!Array.isArray(json) || json.some(item => !item || typeof item !== "object" || Array.isArray(item) || !isAccordRecord(item))) {
    throw new Error("Invalid accords file. Expected an array of accord records.")
  }
  return json
}

function confirmAccordImport(incoming, { replace = false } = {}) {
  if (replace) accordsLoadVersion++
  accordsModel.value = mergeAccords(replace ? [] : accordsModel.value, incoming)
}

/* ---------------- save accords ---------------- */
const saveDialog = ref(false)
const saveFilename = ref("accords.json")

function openSaveDialog() {
  if (!allDisplayedAccordRecords.value.length) return
  saveFilename.value = (saveFilename.value || "accords.json").trim() || "accords.json"
  saveDialog.value = true
}

/* ---------------- edit accord dialog ---------------- */
const editDialog = ref(false)
const editValid = ref(true)
const editForm = ref(null)
const editAccordId = ref(null)

const editDraft = ref({
  name: "",
  dateSaved: "",
  notes: "",
  items: []
})


function accordOptionIdentity(a) {
  return String(a?.id || a?.key || a?.name || "").trim()
}

function accordOptionAliases(a) {
  const out = []
  for (const v of [a?.id, a?.key, a?.name]) {
    const s = String(v ?? "").trim()
    if (s && !out.includes(s)) out.push(s)
  }
  return out
}

function optionKey(value) {
  return String(value ?? "").trim()
}

function sameIngredientRecord(left, right) {
  if (!left || !right) return false
  if (left === right) return true
  const leftId = optionKey(left.id)
  const rightId = optionKey(right.id)
  if (leftId && rightId) return leftId === rightId
  const leftKey = optionKey(left.key)
  return !!leftKey && leftKey === optionKey(right.key)
}

const ingredientOptions = computed(() => {
  const seenValues = new Set()
  const seenIngredients = new Set()
  const out = []
  const ingredients = props.ingredientMap || {}

  // The map indexes each stock by key, ID and CAS. These are lookup aliases,
  // not separate ingredients; keep one selectable value for each record.
  for (const [lookupKey, ingredient] of Object.entries(ingredients)) {
    if (!ingredient || typeof ingredient !== "object" || isAccordRecord(ingredient)) continue
    const id = optionKey(ingredient.id)
    const key = optionKey(ingredient.key)
    const identity = id ? `id:${id}` : key ? `key:${key}` : ingredient
    if (seenIngredients.has(identity)) continue

    const value = [key, id, optionKey(lookupKey)].find(candidate =>
      candidate && !seenValues.has(candidate) && sameIngredientRecord(ingredients[candidate], ingredient)
    )
    if (!value) continue
    seenIngredients.add(identity)
    seenValues.add(value)

    out.push({
      value,
      title: `${String(ingredient.name || "").trim() || value} - ${String(ingredient.supplier || "").trim() || "No supplier"}`,
      kind: "ingredient",
      ingredient
    })
  }

  for (const accord of allDisplayedAccordRecords.value || []) {
    const value = accordOptionAliases(accord).find(alias => !seenValues.has(alias))
    if (!value) continue
    seenValues.add(value)
    out.push({
      value,
      title: String(accord.name || "").trim() || value,
      kind: "accord",
      accord
    })
  }

  return out.sort((a, b) => a.title.localeCompare(b.title))
})

const computedEditTotalGrams = computed(() => {
  const items = Array.isArray(editDraft.value?.items) ? editDraft.value.items : []
  return items.reduce((s, it) => s + num(it?.gramsAdded, 0), 0)
})

function openEditDialog(accord) {
  editAccordId.value = accord?.id ?? null
  editDraft.value = deepClone(accord || {})

  if (editDraft.value.dateSaved == null) editDraft.value.dateSaved = editDraft.value.date || ""
  editDraft.value.dateSaved = formatDateDdMmYyyy(editDraft.value.dateSaved)
  if (editDraft.value.notes == null) editDraft.value.notes = ""

  if (!Array.isArray(editDraft.value.items)) editDraft.value.items = []

  // internal row keys for stable v-for rendering
  editDraft.value.items = editDraft.value.items.map((it, idx) => ({
    __rowKey: `${Date.now()}-${idx}-${Math.random().toString(16).slice(2)}`,
    id: it?.id ?? idx + 1,
    key: it?.key ?? null,
    ingredientId: it?.ingredientId ?? null,
    supplier: it?.supplier ?? null,
    cas: it?.cas ?? "",
    name: it?.name ?? "",
    gramsAdded: it?.gramsAdded ?? 0,
    dilution: it?.dilution ?? 100,
    dilutant: it?.dilutant ?? null,
    customDilutant: it?.customDilutant ?? null,
    kind: it?.kind ?? null,
    accordId: it?.accordId ?? null
  }))

  // sync name/cas from ingredientMap where possible
  for (const it of editDraft.value.items) {
    syncItemFromIngredientMap(it)
  }

  editDialog.value = true
  queueMicrotask(() => editForm.value?.resetValidation?.())
}

function cancelEdit() {
  editDialog.value = false
  editAccordId.value = null
}

function isEditItemAccord(it) {
  return String(it?.kind || "").toLowerCase() === "accord" ||
    String(it?.cas || "").toUpperCase() === "ACCORD" ||
    String(it?.accordId || "").trim() !== ""
}

function resolveAccordFromEditItem(it) {
  const candidates = [it?.accordId, it?.key, it?.id, it?.name]
    .map(v => String(v ?? "").trim())
    .filter(Boolean)

  if (!candidates.length) return null

  return (allDisplayedAccordRecords.value || []).find((a) => {
    const aliases = accordOptionAliases(a)
    return candidates.some(c => aliases.includes(c))
  }) || null
}

function syncItemFromIngredientMap(it) {
  const accord = isEditItemAccord(it) ? resolveAccordFromEditItem(it) : null
  if (accord) {
    const identity = accordOptionIdentity(accord)
    const option = ingredientOptions.value.find(candidate => candidate.kind === "accord" && candidate.accord === accord)
    it.key = option?.value || identity || it.key
    it.name = accord?.name || it.name || identity
    it.cas = "ACCORD"
    it.kind = "accord"
    it.ingredientId = null
    it.supplier = null
    it.accordId = String(accord?.id || identity || "").trim() || it.accordId
    return
  }

  const ing = resolveIngredientReference(it, props.ingredientMap)
  if (!ing) return
  const option = ingredientOptions.value.find(candidate =>
    candidate.kind === "ingredient" && sameIngredientRecord(candidate.ingredient, ing)
  )
  it.key = option?.value || it.key
  it.ingredientId = ing.id ?? null
  it.supplier = ing.supplier ?? null
  // user should not type these; keep them synced to ingredient db
  it.name = ing?.name ?? it.name
  it.cas = ing?.cas ?? it.cas
  it.kind = it.kind === "accord" ? null : it.kind
  it.accordId = null
}

function needsSupplierChoice(it) {
  return !isEditItemAccord(it) && !!(it?.name || it?.cas) && !resolveIngredientReference(it, props.ingredientMap)
}

function onEditItemKeyChanged(it) {
  if (!it?.key) {
    it.ingredientId = null
    it.supplier = null
    it.name = ""
    it.cas = ""
    it.kind = null
    it.accordId = null
    return
  }
  const selected = ingredientOptions.value.find(x => x.value === it?.key)

  if (selected?.kind === "accord") {
    const accord = selected.accord
    const identity = accordOptionIdentity(accord)
    it.key = selected.value
    it.name = accord?.name || identity || ""
    it.cas = "ACCORD"
    it.kind = "accord"
    it.ingredientId = null
    it.supplier = null
    it.accordId = String(accord?.id || identity || "").trim() || null
    return
  }

  if (selected?.kind === "ingredient") {
    if (isEditItemAccord(it)) it.kind = null
    it.accordId = null
    it.key = selected.value
    it.ingredientId = selected.ingredient.id ?? null
    it.supplier = selected.ingredient.supplier ?? null
    it.name = selected.ingredient.name ?? it.name
    it.cas = selected.ingredient.cas ?? it.cas
    return
  }
  syncItemFromIngredientMap(it)
}

function nextItemId(items) {
  const ids = (items || []).map((x) => Number(x?.id)).filter((n) => Number.isFinite(n))
  const max = ids.length ? Math.max(...ids) : 0
  return max + 1
}

function addEditItem() {
  const items = Array.isArray(editDraft.value.items) ? editDraft.value.items : (editDraft.value.items = [])
  items.push({
    __rowKey: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
    id: nextItemId(items),
    key: null,
    ingredientId: null,
    supplier: null,
    cas: "",
    name: "",
    gramsAdded: 0,
    dilution: 100,
    dilutant: null,
    customDilutant: null,
    kind: null,
    accordId: null
  })
}

function removeEditItem(idx) {
  if (!confirm("Remove this item?")) return
  editDraft.value.items.splice(idx, 1)
}

function saveEdit() {
  const id = editAccordId.value
  if (!id) {
    editDialog.value = false
    return
  }

  const updated = deepClone(editDraft.value)

  // Keep the existing "date" field in sync if your data uses it
  if (updated.dateSaved != null && updated.dateSaved !== "") updated.date = updated.dateSaved

  // Strip internal row key and enforce derived totalGrams
  if (Array.isArray(updated.items)) {
    updated.items = updated.items.map(({ __rowKey, ...rest }) => rest)
    updated.totalGrams = updated.items.reduce((s, it) => s + num(it?.gramsAdded, 0), 0)
  } else {
    updated.items = []
    updated.totalGrams = 0
  }

  accordsModel.value = accordsModel.value.map((a) => (a?.id === id ? updated : a))
  editDialog.value = false
  editAccordId.value = null
}
</script>

<style scoped>
.accords-toolbar { flex-wrap: wrap; gap: 8px; }
.accords-toolbar-actions { justify-content: flex-end; }
.hidden-accords-card { max-height: 88dvh; display: flex; flex-direction: column; }
.hidden-accords-body { overflow: auto; min-height: 0; }
.hidden-accords-scroll { overflow: auto; }
.hidden-accords-scroll table { border-collapse: collapse; }

.row-reorder-handle { display: inline-flex; align-items: center; justify-content: center; flex: 0 0 24px; width: 24px; height: 28px; padding: 0; border: 0; border-radius: 3px; color: inherit; background: transparent; opacity: .65; cursor: grab; user-select: none; }
.row-reorder-handle:active { cursor: grabbing; }
.row-reorder-handle:hover, .row-reorder-handle:focus-visible { opacity: 1; background: rgba(var(--v-theme-on-surface), .08); }
.row-reorder-handle:focus-visible { outline: 2px solid rgb(var(--v-theme-primary)); outline-offset: 1px; }
.row-reorder-handle:disabled { opacity: .3; cursor: default; }
.row-dragging { opacity: .5; }
.row-drop-before > td { box-shadow: inset 0 2px 0 rgb(var(--v-theme-primary)); }
.row-drop-after > td { box-shadow: inset 0 -2px 0 rgb(var(--v-theme-primary)); }
.row-reorder-status { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }

.accord-save-placeholder {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 28px;
  padding-inline: 12px;
  border-radius: 4px;
  font-size: 0.75rem;
  font-weight: 500;
  letter-spacing: 0.089em;
  text-transform: uppercase;
  white-space: nowrap;
  background: rgba(var(--v-theme-on-surface), 0.12);
  color: rgba(var(--v-theme-on-surface), 0.38);
}

.accords-card {
  height: 100%;
  max-height: 100%;
  overflow: hidden;
  min-height: 0;
}

.accords-toolbar {
  flex: 0 0 auto;
}

.accords-table-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
}

.accords-table-scroll thead th {
  position: sticky;
  top: 0;
  z-index: 3;
  background-color: #f5f5f5;
  color: rgba(var(--v-theme-tableHeaderText), var(--v-high-emphasis-opacity));
  background-clip: padding-box;
}

.accords-table-scroll thead tr {
  background-color: #f5f5f5;
}

table { border-collapse: collapse; }
td, th { padding: 6px 8px; border-bottom: 1px solid #e0e0e0; vertical-align: top; }
th { font-weight: 600; }


.desktop-accord-actions {
  display: inline-flex;
  align-items: center;
  justify-content: flex-end;
  gap: 4px;
  flex-wrap: nowrap;
}

.mobile-accord-detail,
.mobile-accord-actions-trigger {
  display: none;
}

.accords-table {
  table-layout: auto;
  color: rgba(var(--v-theme-tableRowText), var(--v-high-emphasis-opacity));
}

.accords-table-scroll {
  overflow-x: hidden;
}

.accords-table-scroll thead th,
.edit-items-table thead th {
  background-color: rgb(var(--v-theme-tableHeader, 245, 245, 245)) !important;
  color: rgba(var(--v-theme-tableHeaderText), var(--v-high-emphasis-opacity));
}

.accords-table-scroll thead tr,
.edit-items-table thead tr {
  background-color: rgb(var(--v-theme-tableHeader, 245, 245, 245)) !important;
}

.edit-accord-name-date-row {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 12px;
}

.edit-items-table-wrap {
  width: 100%;
  overflow-x: hidden;
}

.edit-items-table {
  table-layout: fixed;
  width: 100%;
  color: rgba(var(--v-theme-tableRowText), var(--v-high-emphasis-opacity));
}

.edit-item-cas-cell {
  vertical-align: middle;
}

.edit-item-cas-readonly {
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-height: 40px;
  padding-block: 4px;
  gap: 2px;
}

.edit-item-cas-label {
  font-size: 0.75rem;
  line-height: 1.25;
}

.edit-item-cas-value {
  line-height: 1.5;
  overflow-wrap: anywhere;
  user-select: text;
}

.edit-items-table :deep(.v-field__input),
.edit-items-table :deep(.v-select__selection-text) {
  min-width: 0;
}

.edit-item-ingredient-col { width: 28%; }
.edit-item-cas-col { width: 16%; }
.edit-item-grams-col { width: 11%; }
.edit-item-dilution-col { width: 11%; }
.edit-item-dilutant-col { width: 14%; }
.edit-item-custom-col { width: 15%; }
.edit-item-actions-col { width: 5%; }

@media (max-width: 760px) {
  .accords-table {
    table-layout: fixed;
    width: 100%;
  }

  .accord-conc-col,
  .accord-etoh-col,
  .accord-cost-col,
  .accord-date-col {
    display: none;
  }

  .accord-actions-header .accord-actions-label {
    display: none;
  }

  .accord-name-col {
    width: auto;
  }

  .accord-actions-col {
    width: 48px;
    text-align: right;
  }

  .desktop-accord-actions {
    display: none;
  }

  .mobile-accord-detail,
  .mobile-accord-actions-trigger {
    display: block;
  }

  .accords-table td,
  .accords-table th {
    padding: 6px 4px;
  }

  .accords-table-scroll {
    overflow-x: hidden;
  }
}

@media (max-width: 900px) {
  .edit-accord-name-date-row {
    grid-template-columns: 1fr;
  }

  .edit-items-table,
  .edit-items-table thead,
  .edit-items-table tbody,
  .edit-items-table tr,
  .edit-items-table th,
  .edit-items-table td {
    display: block;
    width: 100%;
  }

  .edit-items-table thead {
    display: none;
  }

  .edit-items-table tr {
    border-bottom: 1px solid #e0e0e0;
    padding: 8px 0;
  }

  .edit-items-table td {
    border-bottom: 0;
    padding: 4px 0;
  }
}

</style>

