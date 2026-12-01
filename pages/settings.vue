<!-- pages/settings.vue -->
<template>
  <v-container fluid class="settings-page">
    <v-row justify="center">
      <v-col cols="12" md="10" class="settings-col">
        <v-card class="settings-card">
          <div class="settings-layout">
            <ClientOnly>
              <div class="settings-tabs-wrap desktop-settings-tabs">
                <v-tabs
                  v-model="activeTab"
                  direction="vertical"
                  bg-color="primary"
                  color="btnActive"
                  class="settings-tabs"
                >
                  <v-tab
                    v-for="tab in tabs"
                    :key="tab.key"
                    :value="tab.key"
                    class="settings-tab"
                  >
                    {{ tab.title }}
                  </v-tab>
                </v-tabs>
              </div>
            </ClientOnly>

            <main class="settings-content" :aria-busy="isTabLoading">
              <ClientOnly>
                <div class="mobile-settings-tabs mb-3">
                  <v-tabs
                    v-model="activeTab"
                    bg-color="primary"
                    color="btnActive"
                    show-arrows
                    grow
                    class="settings-tabs"
                  >
                    <v-tab
                      v-for="tab in tabs"
                      :key="tab.key"
                      :value="tab.key"
                      class="settings-tab"
                    >
                      {{ tab.title }}
                    </v-tab>
                  </v-tabs>
                </div>
              </ClientOnly>
              <div v-if="isTabLoading" class="settings-tab-loader" role="status" aria-live="polite">
                <v-progress-linear indeterminate color="loading" :height="4" aria-label="Loading settings tab" />
                <span class="text-body-2">Loading...</span>
              </div>
              <div v-show="!isTabLoading" class="settings-tab-content">
              <section class="settings-tab-panel" v-if="visitedTabs.has('general')" v-show="displayedTab === 'general'">
                <div class="settings-panel-header mb-3"><h2 class="text-h6">General</h2></div>
                <v-alert v-if="generalLoadError" type="error" variant="tonal" density="compact" class="mb-4" role="alert"><div class="d-flex align-center flex-wrap ga-3"><span>{{ generalLoadError }}</span><v-btn variant="text" size="small" :loading="generalLoading" @click="loadGeneralSettings(true)">Retry</v-btn></div></v-alert>
                <div class="general-settings-fields">
                  <v-autocomplete :model-value="generalDraft.productionCountry" :items="PRODUCTION_COUNTRY_OPTIONS" label="Production country" autocomplete="off" variant="outlined" density="comfortable" :disabled="isSaving || generalLoading || !!generalLoadError" :menu-props="{ maxHeight: 360 }" @update:model-value="setProductionCountry">
                    <template #item="{ item, props: itemProps }"><v-divider v-if="item.raw.divider" class="my-2" role="separator" /><v-list-item v-else v-bind="itemProps" :title="item.raw.title" /></template>
                  </v-autocomplete>
                  <v-autocomplete :model-value="generalDraft.currency" :items="CURRENCY_OPTIONS" label="Currency" autocomplete="off" variant="outlined" density="comfortable" :disabled="isSaving || generalLoading || !!generalLoadError" :menu-props="{ maxHeight: 360 }" hint="Currency used throughout the app. The country selects its default; you can choose another currency." persistent-hint @update:model-value="setGeneralCurrency"><template #item="{ item, props: itemProps }"><v-divider v-if="item.raw.divider" class="my-2" role="separator" /><v-list-item v-else v-bind="itemProps" :title="item.raw.title" /></template></v-autocomplete>
                  <v-text-field v-if="generalDraft.currency !== 'AUD'" :model-value="generalDraft.audExchangeRates?.[generalDraft.currency] ?? ''" :label="`Reporting exchange rate (${generalDraft.currency} per 1 AUD)`" inputmode="decimal" variant="outlined" density="comfortable" :disabled="isSaving || generalLoading || !!generalLoadError" hint="Converts saved purchase amounts for display and downloads. Original amounts and exchange rates stay saved." persistent-hint @update:model-value="setReportingRate" />
                  <v-switch v-model="generalDraft.hideAustralianRegulatoryData" label="Hide Australian regulatory data" color="btnActive" inset hide-details :disabled="isSaving || generalLoading || !!generalLoadError" @update:model-value="generalDirty = true" />
                  <p class="text-caption text-medium-emphasis">Hides AICIS fields, columns and summaries. Choosing a production country other than Australia turns this on automatically.</p>
                </div>
              </section>
              <!-- DILUTANTS -->
              <section class="settings-tab-panel" v-if="visitedTabs.has('dilutants')" v-show="displayedTab === 'dilutants'">
                <div class="settings-panel-header d-flex align-center justify-space-between flex-wrap ga-2 mb-3">
                  <h2 class="text-h6">Dilutants</h2>
                </div>

                <div class="text-body-2 text-grey-darken-1 mb-3">
                  Match each SelectedTable dilutant option to an ingredient in <code>ingredients.json</code>.
                  This lets diluted rows include the dilutant cost.
                </div>

                <div class="settings-table-scroll">
                  <v-table density="compact">
                    <thead>
                      <tr class="settings-table-header">
                        <th class="text-left">Dilutant option</th>
                        <th class="text-left">Matched ingredient</th>
                        <th class="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(row, idx) in dilutantRows" :key="row.__rowKey" class="dilutant-settings-row">
                        <td>
                          <v-text-field
                            :ref="instance => setDilutantCodeRef(row.__rowKey, instance)"
                            v-model="row.code"
                            density="compact"
                            variant="outlined"
                            :hint="idx === dilutantRows.length - 1 ? 'Letters and numbers only' : undefined"
                            :persistent-hint="idx === dilutantRows.length - 1"
                            hide-details="auto"
                            :error-messages="dilutantRowError(row)"
                            @update:model-value="row.code = sanitizeDilutantCode($event)"
                          />
                        </td>
                        <td>
                          <v-autocomplete
                            v-model="row.ingredientKey"
                            :items="ingredientOptions"
                            item-title="title"
                            item-value="value"
                            density="compact"
                            variant="outlined"
                            hide-details
                            clearable
                            @update:modelValue="syncDilutantIngredient(row)"
                            @keydown.tab="onDilutantRowTab($event, idx)"
                          />
                        </td>
                        <td class="dilutant-delete-cell">
                          <div class="dilutant-row-actions">
                            <v-btn icon="mdi-delete" size="x-small" variant="text" color="btnDelete" :disabled="isSaving" :aria-label="'Delete ' + (row.code || 'empty dilutant row')" @click="askDeleteDilutant(row)" />
                          </div>
                        </td>
                      </tr>
                    </tbody>
                  </v-table>
                </div>
              </section>

              <!-- ALLERGENS -->
              <section class="settings-tab-panel" v-if="visitedTabs.has('allergens')" v-show="displayedTab === 'allergens'">
                <div class="settings-panel-header d-flex align-center justify-space-between flex-wrap ga-2 mb-3">
                  <h2 class="text-h6">Allergens</h2>
                  <div class="d-flex flex-wrap ga-2">
                    <v-btn size="small" color="btnImport" variant="flat" prepend-icon="mdi-upload" @click="openSettingsUpload('allergens')">Upload</v-btn>
                    <v-btn size="small" variant="outlined" prepend-icon="mdi-download" @click="openSettingsDownload('allergens')">Download</v-btn>
                    <v-btn size="small" color="btnAdd" variant="flat" @click="addAllergenRow">New Entry</v-btn>
                  </div>
                </div>

                <v-text-field
                  v-model="allergenSearch"
                  label="Search name or CAS"
                  prepend-inner-icon="mdi-magnify"
                  density="compact"
                  variant="outlined"
                  hide-details
                  clearable
                  class="settings-search mb-3"
                />

                <div class="settings-table-scroll">
                  <v-table density="compact">
                    <thead>
                      <tr class="settings-table-header">
                        <th class="text-left">Name</th>
                        <th class="text-left">INCI</th>
                        <th class="text-left">CAS</th>
                        <th class="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="row in filteredAllergenRows" :key="row.__rowKey">
                        <td><v-text-field v-model="row.name" density="compact" variant="outlined" hide-details /></td>
                        <td><v-text-field v-model="row.inci" density="compact" variant="outlined" hide-details /></td>
                        <td><v-text-field v-model="row.casText" density="compact" variant="outlined" hide-details placeholder="semicolon separated" /></td>
                        <td class="text-right">
                          <v-btn icon="mdi-delete" size="x-small" variant="text" color="btnDelete" @click="removeSettingsRow(allergenRows, row)" />
                        </td>
                      </tr>
                      <tr v-if="!filteredAllergenRows.length">
                        <td colspan="4" class="text-center text-grey py-4">No entries found.</td>
                      </tr>
                    </tbody>
                  </v-table>
                </div>
              </section>

              <!-- IFRA -->
              <section class="settings-tab-panel" v-if="visitedTabs.has('ifra')" v-show="displayedTab === 'ifra'">
                <div class="settings-panel-header d-flex align-center justify-space-between flex-wrap ga-2 mb-3">
                  <h2 class="text-h6">IFRA</h2>
                  <div class="d-flex flex-wrap ga-2">
                    <v-btn size="small" color="btnImport" variant="flat" prepend-icon="mdi-upload" @click="openSettingsUpload('ifra')">Upload</v-btn>
                    <v-btn size="small" variant="outlined" prepend-icon="mdi-download" @click="openSettingsDownload('ifra')">Download</v-btn>
                    <v-btn size="small" color="btnAdd" variant="flat" @click="openAddIfraDialog">New Entry</v-btn>
                  </div>
                </div>

                <p class="text-body-2 mb-3">
                  In the Recommendation column; 'R' refers to 'Restriction', 'S' refers to 'Specification', 'P' refers to 'Prohibition'.
                </p>

                <v-text-field
                  v-model="ifraSearch"
                  label="Search name or CAS"
                  prepend-inner-icon="mdi-magnify"
                  density="compact"
                  variant="outlined"
                  hide-details
                  clearable
                  class="settings-search mb-3"
                />

                <div class="settings-table-scroll">
                  <v-table density="compact" class="ifra-settings-table">
                    <colgroup>
                      <col class="ifra-name-col" />
                      <col class="ifra-inci-col" />
                      <col class="ifra-cas-col" />
                      <col class="ifra-limit-col" />
                      <col class="ifra-recommendation-col" />
                      <col class="ifra-actions-col" />
                    </colgroup>
                    <thead>
                      <tr class="settings-table-header">
                        <th class="text-left">Name</th>
                        <th class="text-left">INCI</th>
                        <th class="text-left">CAS</th>
                        <th class="text-right">Cat. 4 Limit</th>
                        <th class="text-left">Recommendation</th>
                        <th class="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="row in filteredIfraRows" :key="row.__rowKey">
                        <td><v-text-field v-model="row.name" density="compact" variant="outlined" hide-details /></td>
                        <td><v-text-field v-model="row.inci" density="compact" variant="outlined" hide-details /></td>
                        <td><v-text-field v-model="row.casText" density="compact" variant="outlined" hide-details placeholder="semicolon separated" /></td>
                        <td>
                          <v-text-field
                            v-model="row.categoryFour"
                            type="number"
                            density="compact"
                            variant="outlined"
                            hide-details
                            class="text-right"
                          />
                        </td>
                        <td>
                          <v-select
                            v-model="row.recommendation"
                            class="ifra-recommendation-select"
                            :items="recommendationOptions"
                            item-title="title"
                            item-value="value"
                            multiple
                            chips
                            closable-chips
                            density="compact"
                            variant="outlined"
                            hide-details
                          />
                        </td>
                        <td class="text-right">
                          <v-btn icon="mdi-delete" size="x-small" variant="text" color="btnDelete" @click="removeSettingsRow(ifraRows, row)" />
                        </td>
                      </tr>
                      <tr v-if="!filteredIfraRows.length">
                        <td colspan="6" class="text-center text-grey py-4">No entries found.</td>
                      </tr>
                    </tbody>
                  </v-table>
                </div>
              </section>

              <!-- TAGS -->
              <section class="settings-tab-panel" v-if="visitedTabs.has('tags')" v-show="displayedTab === 'tags'">
                <div class="settings-panel-header d-flex align-center justify-space-between flex-wrap ga-2 mb-3">
                  <h2 class="text-h6">Tags</h2>
                  <div class="d-flex flex-wrap ga-2">
                    <v-btn size="small" color="btnAdd" variant="flat" @click="addTagRow">Add Tag</v-btn>
                  </div>
                </div>

                <div class="settings-table-scroll">
                  <v-table density="compact">
                    <thead>
                      <tr class="settings-table-header">
                        <th class="text-left">Tag</th>
                        <th class="text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="(row, idx) in tagRows" :key="row.__rowKey">
                        <td><v-text-field v-model="row.tag" density="compact" variant="outlined" hide-details /></td>
                        <td class="text-right">
                          <v-btn icon="mdi-delete" size="x-small" variant="text" color="btnDelete" @click="tagRows.splice(idx, 1)" />
                        </td>
                      </tr>
                    </tbody>
                  </v-table>
                </div>
              </section>

              <section class="settings-tab-panel" v-if="visitedTabs.has('sds')" v-show="displayedTab === 'sds'">
                <div class="settings-panel-header d-flex align-center justify-space-between flex-wrap ga-2 mb-3">
                  <h2 class="text-h6">SDS</h2>
                  <div class="d-flex flex-wrap ga-2">
                    <v-btn size="small" color="btnImport" variant="flat" prepend-icon="mdi-upload" :disabled="isSaving" @click="openSettingsUpload('sds')">Upload</v-btn>
                    <v-btn size="small" variant="outlined" prepend-icon="mdi-download" @click="openSettingsDownload('sds')">Download</v-btn>
                  </div>
                </div>
                <p class="text-body-2 mb-3">Upload reusable supplier, emergency, transport and document defaults for review, then click Save to apply them. Download exports the values currently shown.</p>
                <div v-if="sdsLoading" class="d-flex align-center ga-2 mb-3" role="status" aria-live="polite">
                  <v-progress-linear indeterminate color="loading" :height="4" aria-label="Loading SDS defaults" />
                  <span class="text-body-2">Loading...</span>
                </div>
                <v-alert v-if="sdsLoadError" type="warning" variant="tonal" density="compact" class="mb-3">{{ sdsLoadError }}</v-alert>
                <div class="settings-table-scroll"><SdsDefaultsFields :model-value="sdsDraft" :disabled="isSaving" @update:model-value="updateSdsDraft" /></div>
              </section>
              </div>

              <footer class="settings-save-bar">
                <v-alert
                  v-if="saveStatus"
                  class="settings-save-status"
                  density="compact"
                  variant="tonal"
                  :type="saveStatusType"
                  closable
                  @click:close="clearStatus"
                  @click="clearStatus"
                >
                  {{ saveStatus }}
                </v-alert>
                <v-btn
                  color="btnSave"
                  variant="flat"
                  size="small"
                  :loading="isSaving"
                  :disabled="isSaving || isTabLoading || !canSaveCurrentTab || !isCurrentTabDirty || (activeTab === 'dilutants' && !areDilutantsValid) || (activeTab === 'general' && (generalLoading || !!generalLoadError))"
                  class="settings-save-button"
                  @click="saveActiveTab"
                >Save</v-btn>
              </footer>
            </main>
          </div>
        </v-card>
      </v-col>
    </v-row>

    <JsonUploadDialog
      v-model="settingsUploadDialog"
      :schema="settingsUploadTarget"
      :replace-only="settingsUploadTarget === 'sds'"
      :parse-records="parseSettingsImport"
      @confirm="confirmSettingsImport"
    />
    <DataDownloadDialog v-model="settingsDownloadDialog" :data="settingsDownloadData" :filename="settingsDownloadFilename" :schema="settingsDownloadTarget" />

    <v-dialog v-model="deleteDilutantDialog" max-width="420" @click:outside="cancelDeleteDilutant">
      <v-card>
        <v-card-title class="text-h6">Delete dilutant?</v-card-title>
        <v-card-text>
          Delete <strong>{{ pendingDeleteDilutant?.code || "this empty row" }}</strong>? Click Save to apply this change.
        </v-card-text>
        <v-card-actions class="modal-actions-split">
          <v-btn variant="text" @click="cancelDeleteDilutant">Cancel</v-btn>
          <v-spacer />
          <v-btn color="btnDelete" variant="flat" :disabled="isSaving" @click="confirmDeleteDilutant">Delete</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <!-- ADD IFRA MODAL -->
    <v-dialog v-model="ifraDialog" max-width="1100">
      <v-card>
        <v-card-title class="d-flex align-center justify-space-between text-h6">
          <span>Add IFRA Ingredient</span>
          <v-btn icon="mdi-close" variant="text" size="small" @click="closeIfraDialog" />
        </v-card-title>

        <v-card-text>
          <div class="settings-form d-flex flex-column ga-4">
            <section class="form-section">
              <div class="section-title">General</div>

              <div class="form-row">
                <v-text-field
                  v-model="ifraDraft.name"
                  class="field-50"
                  label="Name"
                  variant="outlined"
                  density="comfortable"
                  required
                />

                <v-text-field
                  v-model="ifraDraft.inci"
                  class="field-50"
                  label="INCI"
                  variant="outlined"
                  density="comfortable"
                />

                <v-text-field
                  v-model="ifraDraft.casText"
                  class="field-50"
                  label="CAS"
                  placeholder="semicolon separated"
                  variant="outlined"
                  density="comfortable"
                />
              </div>

              <v-combobox
                v-model="ifraDraft.synonyms"
                label="Synonyms"
                variant="outlined"
                density="comfortable"
                multiple
                chips
                closable-chips
                clearable
                :delimiters="[';']"
              />
            </section>

            <section class="form-section">
              <div class="section-title">Recommendation</div>

              <v-select
                v-model="ifraDraft.recommendation"
                :items="recommendationOptions"
                item-title="label"
                item-value="value"
                label="Recommendation"
                multiple
                chips
                closable-chips
                variant="outlined"
                density="comfortable"
              />
            </section>

            <section class="form-section">
              <div class="section-title">Category Limits</div>

              <div class="category-grid">
                <v-text-field
                  v-for="field in ifraCategoryFields"
                  :key="field.key"
                  v-model="ifraDraft[field.key]"
                  :label="field.label"
                  type="number"
                  variant="outlined"
                  density="compact"
                  hide-details
                />
              </div>
            </section>

            <section class="form-section">
              <div class="section-title">Notes</div>

              <v-textarea
                v-model="ifraDraft.flavorRequirements"
                label="Flavor Requirements"
                variant="outlined"
                density="comfortable"
                auto-grow
                rows="2"
              />

              <v-textarea
                v-model="ifraDraft.restrictionNotes"
                label="Restriction Notes"
                variant="outlined"
                density="comfortable"
                auto-grow
                rows="2"
              />

              <v-textarea
                v-model="ifraDraft.prohibitionNotes"
                label="Prohibition Notes"
                variant="outlined"
                density="comfortable"
                auto-grow
                rows="2"
              />

              <v-textarea
                v-model="ifraDraft.specificationNotes"
                label="Specification Notes"
                variant="outlined"
                density="comfortable"
                auto-grow
                rows="2"
              />
            </section>
          </div>
        </v-card-text>

        <v-card-actions class="modal-actions-split">
          <v-btn variant="text" @click="closeIfraDialog">Cancel</v-btn>
          <v-spacer />
          <v-btn color="btnSave" variant="flat" size="small" class="settings-save-button" :disabled="!canAddIfra" @click="confirmAddIfra">Save</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>
  </v-container>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue"
import { onBeforeRouteLeave } from "vue-router"
import JsonUploadDialog from "@/components/JsonUploadDialog.vue"
import DataDownloadDialog from "@/components/DataDownloadDialog.vue"
import SdsDefaultsFields from "@/components/SdsDefaultsFields.vue"
import { useSdsSettings } from "@/composables/useSdsSettings.js"
import { useGeneralSettings } from "@/composables/useGeneralSettings.js"
import { CURRENCY_OPTIONS, PRODUCTION_COUNTRY_OPTIONS, normaliseGeneralSettings } from "@/utils/generalSettings.js"
import { defaultCurrencyForCountry } from "@/utils/internationalOptions.js"
import { normaliseSdsSettings, parseSdsSettingsData } from "@/utils/sdsSettings.js"
import rawIngredients from "@/assets/data/ingredients.json"
import rawAllergens from "@/assets/data/allergens.json"
import rawIfra51 from "@/assets/data/ifra51.json"
import rawTags from "@/assets/data/tags.json"
import { buildDilutantIngredientOptions, sanitizeDilutantCode, useDilutants } from "@/composables/useDilutants.js"

const SETTINGS_SAVE_STATUS_KEY = "ingredientOrganiser.settings.saveStatus"
const SETTINGS_SAVE_TAB_KEY = "ingredientOrganiser.settings.restoreAfterSave"

const tabs = [
  { key: "general", title: "General" },
  { key: "dilutants", title: "Dilutants" },
  { key: "allergens", title: "Allergens" },
  { key: "ifra", title: "IFRA" },
  { key: "tags", title: "Tags" },
  { key: "sds", title: "SDS" }
]

const firstTabKey = tabs[0].key
const activeTab = ref(firstTabKey)
const displayedTab = ref(firstTabKey)
const visitedTabs = ref(new Set([firstTabKey]))
const isTabLoading = ref(false)
let tabLoadVersion = 0
const saveStatus = ref("")
const saveStatusType = ref("success")
let statusTimer = null
const isSaving = ref(false)
const savedTabSignatures = ref({})
const canSaveCurrentTab = computed(() => ["general", "dilutants", "allergens", "ifra", "tags", "sds"].includes(activeTab.value))
const { generalSettings, loading: generalLoading, loadError: generalLoadError, browserOnly: generalBrowserOnly, loadGeneralSettings, saveGeneralSettings } = useGeneralSettings()
const generalDraft = ref(normaliseGeneralSettings(generalSettings.value))
const generalDirty = ref(false)
watch(generalSettings, value => {
  if (!generalDirty.value) { generalDraft.value = normaliseGeneralSettings(value); savedTabSignatures.value.general = settingsSignature(generalDraft.value) }
})
function setProductionCountry(value) {
  if (typeof value !== 'string' || value === 'country-separator') return
  generalDraft.value.productionCountry = value.replace(/^preferred:/, '')
  generalDraft.value.currency = defaultCurrencyForCountry(generalDraft.value.productionCountry)
  generalDraft.value.hideAustralianRegulatoryData = generalDraft.value.productionCountry !== 'AU'
  generalDirty.value = true
}
function setGeneralCurrency(value) {
  if (typeof value !== 'string' || value === 'currency-separator') return
  generalDraft.value.currency = value.replace(/^preferred:/, '')
  generalDirty.value = true
}
function setReportingRate(value) {
  const rates = { ...(generalDraft.value.audExchangeRates || {}) }
  const number = String(value ?? '').replace(/[^\d.]/g, '').split('.')
  const text = number.shift() + (number.length ? '.' + number.join('') : '')
  if (text) rates[generalDraft.value.currency] = text
  else delete rates[generalDraft.value.currency]
  generalDraft.value.audExchangeRates = rates
  generalDirty.value = true
}
async function saveGeneralDefaults() {
  if (isSaving.value || generalLoading.value || generalLoadError.value) return
  isSaving.value = true
  const tabBeforeSave = activeTab.value
  rememberSettingsTab(tabBeforeSave)
  try {
    const saved = await saveGeneralSettings(generalDraft.value)
    generalDraft.value = normaliseGeneralSettings(saved); generalDirty.value = false
    savedTabSignatures.value.general = settingsSignature(generalDraft.value)
    showStatus(generalBrowserOnly.value ? 'General settings saved in this browser.' : 'General settings saved.')
  } catch (error) { showStatus(error?.data?.data?.message || error?.message || 'General settings could not be saved.', 'error') }
  finally { activeTab.value = tabBeforeSave; isSaving.value = false }
}
const { sdsSettings, loading: sdsLoading, loadError: sdsLoadError, saveSdsSettings } = useSdsSettings()
const sdsDraft = ref(normaliseSdsSettings(sdsSettings.value))
const sdsDirty = ref(false)
watch(sdsSettings, value => {
  if (!sdsDirty.value) {
    sdsDraft.value = normaliseSdsSettings(value)
    savedTabSignatures.value.sds = settingsSignature(sdsDraft.value)
  }
})
function updateSdsDraft(value) { sdsDirty.value = true; sdsDraft.value = value }
async function saveSdsDefaults() {
  if (isSaving.value) return
  isSaving.value = true
  const tabBeforeSave = activeTab.value
  rememberSettingsTab(tabBeforeSave)
  try {
    const saved = await saveSdsSettings(normaliseSdsSettings(sdsDraft.value))
    sdsDraft.value = normaliseSdsSettings(saved)
    sdsDirty.value = false
    savedTabSignatures.value.sds = settingsSignature(sdsDraft.value)
    showStatus("SDS defaults saved to assets/data/sds.json.")
  } catch { showStatus("SDS defaults could not be saved. Check that the server can write assets/data/sds.json.", "error") }
  finally { activeTab.value = tabBeforeSave; isSaving.value = false }
}

function saveActiveTab() {
  if (isSaving.value || isTabLoading.value || !isCurrentTabDirty.value) return
  const save = { general: saveGeneralDefaults, dilutants: saveDilutants, allergens: saveAllergens, ifra: saveIfra, tags: saveTags, sds: saveSdsDefaults }[activeTab.value]
  return save?.()
}

onMounted(() => {
  if (typeof window === "undefined") return
  try {
    const restore = JSON.parse(window.sessionStorage.getItem(SETTINGS_SAVE_TAB_KEY) || "null")
    if (restore?.expiresAt > Date.now() && tabs.some(tab => tab.key === restore.tab)) {
      visitedTabs.value.add(restore.tab)
      displayedTab.value = restore.tab
      activeTab.value = restore.tab
    } else clearSettingsTabRestore()
  } catch { /* A normal page visit still starts on the first tab. */ }
  try {
    const status = JSON.parse(window.sessionStorage.getItem(SETTINGS_SAVE_STATUS_KEY) || "null")
    if (typeof status?.message === "string") {
      const type = status.type === "error" ? "error" : "success"
      const expiresAt = Number(status.expiresAt)
      const remaining = expiresAt - Date.now()
      if (expiresAt > 0 && remaining <= 0) clearStatus()
      else showStatus(status.message, type, expiresAt > 0 ? remaining : 2000)
    }
  } catch {
    // Keep settings usable when session storage is unavailable.
  }
})

watch(activeTab, async (tab) => {
  const version = ++tabLoadVersion

  if (typeof window === "undefined") {
    visitedTabs.value.add(tab)
    displayedTab.value = tab
    return
  }

  // Visited panels stay mounted, including their current editable data.
  if (visitedTabs.value.has(tab)) {
    displayedTab.value = tab
    isTabLoading.value = false
    return
  }

  isTabLoading.value = true
  try {
    await nextTick()
    // Paint the indicator only before a panel's first render.
    await new Promise(resolve => {
      window.requestAnimationFrame(() => window.requestAnimationFrame(resolve))
    })
    if (version !== tabLoadVersion) return
    visitedTabs.value.add(tab)
    displayedTab.value = tab
    await nextTick()
  } finally {
    if (version === tabLoadVersion) isTabLoading.value = false
  }
}, { flush: "sync" })

onBeforeUnmount(() => {
  tabLoadVersion++
  if (statusTimer !== null) clearTimeout(statusTimer)
})

function uid(prefix = "row") {
  return `${prefix}::${Date.now()}::${Math.random().toString(16).slice(2)}`
}

function casArray(v) {
  if (Array.isArray(v)) return v.map(x => String(x || "").trim()).filter(Boolean)
  const s = String(v || "").trim()
  return s ? [s] : []
}

function stringList(v) {
  if (Array.isArray(v)) return v.map(x => String(x || "").trim()).filter(Boolean)
  const s = String(v || "").trim()
  return s ? [s] : []
}

function casText(v) {
  return casArray(v).join("; ")
}

function splitCasText(v) {
  return String(v || "")
    .split(/[;,]/)
    .map(x => x.trim())
    .filter(Boolean)
}

function splitSemiText(v) {
  return String(v || "")
    .split(";")
    .map(x => x.trim())
    .filter(Boolean)
}

function firstNameFromIfra(entry) {
  if (Array.isArray(entry?.names)) return String(entry.names[0] || "").trim()
  if (Array.isArray(entry?.name)) return String(entry.name[0] || "").trim()
  return String(entry?.name || entry?.inci || "").trim()
}

function showStatus(message, type = "success", duration = 2000) {
  message = String(message ?? "").trim()
  const saved = message.match(/^(dilutants|allergens|ifra51|ifra|tags) saved\.?$/i)
  if (saved) {
    const title = { dilutants: "Dilutants", allergens: "Allergens", ifra51: "IFRA", ifra: "IFRA", tags: "Tags" }[saved[1].toLowerCase()]
    message = title + " saved."
  } else message = message.charAt(0).toUpperCase() + message.slice(1)
  if (statusTimer !== null) clearTimeout(statusTimer)
  statusTimer = null
  saveStatus.value = message
  saveStatusType.value = type

  if (typeof window === "undefined") return
  const lifetime = duration > 0 ? Math.min(duration, 2000) : 2000
  const expiresAt = Date.now() + lifetime
  statusTimer = setTimeout(clearStatus, lifetime)
  try {
    window.sessionStorage.setItem(SETTINGS_SAVE_STATUS_KEY, JSON.stringify({ message, type, expiresAt }))
  } catch {
    // The badge can still be dismissed when session storage is unavailable.
  }
}

function clearStatus() {
  if (statusTimer !== null) clearTimeout(statusTimer)
  statusTimer = null
  saveStatus.value = ""

  if (typeof window === "undefined") return
  try {
    window.sessionStorage.removeItem(SETTINGS_SAVE_STATUS_KEY)
  } catch {
    // Dismissing the badge must not depend on session storage.
  }
}

function rememberSettingsTab(tab) {
  if (typeof window === "undefined") return
  try {
    // JSON writes can cause a development reload after the save completes.
    window.sessionStorage.setItem(SETTINGS_SAVE_TAB_KEY, JSON.stringify({ tab, expiresAt: Date.now() + 15000 }))
  } catch { /* The current component still keeps its active tab. */ }
}

function clearSettingsTabRestore() {
  if (typeof window === "undefined") return
  try { window.sessionStorage.removeItem(SETTINGS_SAVE_TAB_KEY) } catch { /* Storage is optional. */ }
}

onBeforeRouteLeave(clearSettingsTabRestore)

async function saveDataFile(file, data) {
  if (isSaving.value) return
  isSaving.value = true
  const tabBeforeSave = activeTab.value
  const tabKey = file === "ifra51" ? "ifra" : file
  const payload = JSON.parse(JSON.stringify(data))
  rememberSettingsTab(tabBeforeSave)
  try {
    const res = await $fetch("/api/settings-data", { method: "POST", body: { file, data: payload } })
    if (res && res.ok === false) throw new Error(res?.message || "Save failed")
    savedTabSignatures.value[tabKey] = settingsSignature(payload)
    const title = tabs.find(tab => tab.key === tabKey)?.title || file
    showStatus(`${title} saved.`)
  } catch (err) {
    console.error(err)
    showStatus(`Could not save ${file}. Check server/api/settings-data.post.js, then restart Nuxt.`, "error")
  } finally {
    activeTab.value = tabBeforeSave
    isSaving.value = false
  }
}

/* ---------------- Dilutants ---------------- */
const { dilutants, replaceDilutants } = useDilutants()
const dilutantCodeRefs = new Map()

function makeDilutantRow(entry = {}) {
  return {
    __rowKey: uid("dilutant"),
    code: entry.code || "",
    ingredientKey: entry.ingredientKey || "",
    ingredientCas: entry.ingredientCas || "",
    ingredientName: entry.ingredientName || ""
  }
}

const dilutantRows = ref([...dilutants.value.map(makeDilutantRow), makeDilutantRow()])
const deleteDilutantDialog = ref(false)
const pendingDeleteDilutantKey = ref(null)
const pendingDeleteDilutant = computed(() => dilutantRows.value.find(row => row.__rowKey === pendingDeleteDilutantKey.value) || null)

function askDeleteDilutant(row) {
  pendingDeleteDilutantKey.value = row.__rowKey
  deleteDilutantDialog.value = true
}

function cancelDeleteDilutant() {
  deleteDilutantDialog.value = false
  pendingDeleteDilutantKey.value = null
}

function confirmDeleteDilutant() {
  if (isSaving.value) return
  const index = dilutantRows.value.findIndex(row => row.__rowKey === pendingDeleteDilutantKey.value)
  if (index >= 0) {
    dilutantRows.value.splice(index, 1)
    const last = dilutantRows.value.at(-1)
    if (!last || last.code || last.ingredientKey) dilutantRows.value.push(makeDilutantRow())
  }
  cancelDeleteDilutant()
}

watch(dilutants, entries => {
  const wasClean = savedTabSignatures.value.dilutants === settingsSignature(dilutantData())
  dilutantRows.value = [...entries.map(makeDilutantRow), makeDilutantRow()]
  if (wasClean && !isSaving.value) savedTabSignatures.value.dilutants = settingsSignature(dilutantData())
})
const ingredientOptions = computed(() => buildDilutantIngredientOptions(rawIngredients))

function setDilutantCodeRef(key, instance) {
  if (instance) dilutantCodeRefs.set(key, instance)
  else dilutantCodeRefs.delete(key)
}

async function onDilutantRowTab(event, index) {
  if (event.shiftKey || event.ctrlKey || event.metaKey || event.altKey || index !== dilutantRows.value.length - 1) return
  event.preventDefault()
  const row = makeDilutantRow()
  dilutantRows.value.push(row)
  await nextTick()
  const field = dilutantCodeRefs.get(row.__rowKey)
  const input = field?.$el?.querySelector?.("input")
  if (input) input.focus()
  else field?.focus?.()
}

function dilutantRowError(row) {
  const code = String(row.code || "")
  if (!code) return row.ingredientKey ? "Enter a dilutant option." : ""
  if (!/^[a-z0-9]+$/i.test(code)) return "Use letters and numbers only."
  if (code.toLowerCase() === "other") return "Other is reserved for adding a custom dilutant."
  if (dilutantRows.value.filter(entry => String(entry.code || "").toLowerCase() === code.toLowerCase()).length > 1) return "This dilutant option already exists."
  return ""
}

const areDilutantsValid = computed(() =>
  dilutantRows.value.every(row => !dilutantRowError(row))
)

function syncDilutantIngredient(row) {
  const ingredient = ingredientOptions.value.find(option => option.value === row.ingredientKey)?.raw
  row.ingredientName = ingredient?.name || ""
  row.ingredientCas = casArray(ingredient?.cas)[0] || ""
}

function dilutantData() {
  return dilutantRows.value.filter(row => row.code).map(row => ({
    code: row.code,
    label: row.code,
    ingredientKey: String(row.ingredientKey || ""),
    ingredientCas: String(row.ingredientCas || ""),
    ingredientName: String(row.ingredientName || "")
  }))
}

function saveDilutants() {
  if (!areDilutantsValid.value) return
  const data = dilutantData()
  replaceDilutants(data)
  return saveDataFile("dilutants", data)
}

/* ---------------- Allergens ---------------- */
function makeAllergenRow(entry = {}, id = 0) {
  const name = firstNameFromIfra(entry)
  return {
    __rowKey: uid("allergen"),
    id: entry.id ?? id,
    name,
    inci: String(entry.inci || name).trim(),
    casText: casText(entry.cas)
  }
}

const allergenRows = ref((Array.isArray(rawAllergens) ? rawAllergens : []).map(makeAllergenRow))
const allergenSearch = ref("")
const ifraSearch = ref("")

// Both tables use the same matching rules and retain references to editable rows.
function filterSettingsEntries(rows, query) {
  const terms = String(query || "").trim().toLowerCase().split(/\s+/).filter(Boolean)
  if (!terms.length) return rows
  return rows.filter(row => {
    const text = `${row.name || ""} ${row.casText || ""}`.toLowerCase()
    return terms.every(term => text.includes(term))
  })
}

const filteredAllergenRows = computed(() => filterSettingsEntries(allergenRows.value, allergenSearch.value))
const filteredIfraRows = computed(() => filterSettingsEntries(ifraRows.value, ifraSearch.value))

function removeSettingsRow(rows, row) {
  const index = rows.findIndex(entry => entry.__rowKey === row.__rowKey)
  if (index >= 0) rows.splice(index, 1)
}

function addAllergenRow() {
  allergenSearch.value = ""
  allergenRows.value.unshift({
    __rowKey: uid("allergen"),
    id: allergenRows.value.length ? Math.max(...allergenRows.value.map(x => Number(x.id)).filter(Number.isFinite), -1) + 1 : 0,
    name: "",
    inci: "",
    casText: ""
  })
}

function allergenData() {
  return allergenRows.value
    .map((row, idx) => ({
      id: Number.isFinite(Number(row.id)) ? Number(row.id) : idx,
      name: String(row.name || "").trim(),
      inci: String(row.inci || row.name || "").trim(),
      cas: splitCasText(row.casText)
    }))
    .filter(x => x.name || x.inci || x.cas.length)

}

function saveAllergens() {
  return saveDataFile("allergens", allergenData())
}

/* ---------------- IFRA ---------------- */
const ifraCategoryFields = [
  { key: "categoryOne", label: "Cat. 1" },
  { key: "categoryTwo", label: "Cat. 2" },
  { key: "categoryThree", label: "Cat. 3" },
  { key: "categoryFour", label: "Cat. 4" },
  { key: "categoryFive", label: "Cat. 5" },
  { key: "categorySix", label: "Cat. 6" },
  { key: "categorySeven", label: "Cat. 7" },
  { key: "categoryEight", label: "Cat. 8" },
  { key: "categoryNine", label: "Cat. 9" },
  { key: "categoryTen", label: "Cat. 10" },
  { key: "categoryEleven", label: "Cat. 11" },
  { key: "categoryTwelve", label: "Cat. 12" },
  { key: "categoryFiveA", label: "Cat. 5A" },
  { key: "categoryFiveB", label: "Cat. 5B" },
  { key: "categoryFiveC", label: "Cat. 5C" },
  { key: "categoryFiveD", label: "Cat. 5D" },
  { key: "categorySevenA", label: "Cat. 7A" },
  { key: "categorySevenB", label: "Cat. 7B" },
  { key: "categoryTenA", label: "Cat. 10A" },
  { key: "categoryTenB", label: "Cat. 10B" },
  { key: "categoryElevenA", label: "Cat. 11A" },
  { key: "categoryElevenB", label: "Cat. 11B" }
]

const ifraCategoryKeys = ifraCategoryFields.map(x => x.key)

const ifraKnownKeys = [
  "name",
  "names",
  "inci",
  "synonyms",
  "cas",
  "recommendation",
  "flavorRequirements",
  "restrictionNotes",
  "prohibitionNotes",
  "specificationNotes",
  ...ifraCategoryKeys
]

const recommendationOptions = [
  { title: "R", label: "Restriction", value: "restriction" },
  { title: "S", label: "Specification", value: "specification" },
  { title: "P", label: "Prohibition", value: "prohibition" }
]

function numericOrNull(v) {
  if (v === "" || v == null) return null
  const n = Number(v)
  return Number.isFinite(n) ? n : null
}

function recommendationValues(v) {
  const arr = Array.isArray(v) ? v : v ? [v] : []
  return arr
    .map(x => String(x || "").trim().toLowerCase())
    .map(x => {
      if (x === "r") return "restriction"
      if (x === "s") return "specification"
      if (x === "p") return "prohibition"
      return x
    })
    .filter(x => ["restriction", "specification", "prohibition"].includes(x))
}

function makeIfraExtra(entry) {
  const extra = {}
  for (const [key, value] of Object.entries(entry || {})) {
    if (!ifraKnownKeys.includes(key)) extra[key] = value
  }
  return extra
}

function makeIfraRow(entry = {}) {
  const row = {
    __rowKey: uid("ifra"),
    __extra: makeIfraExtra(entry),
    name: firstNameFromIfra(entry),
    inci: String(entry.inci || firstNameFromIfra(entry)).trim(),
    casText: casText(entry.cas),
    synonymsText: stringList(entry.synonyms).join("; "),
    recommendation: recommendationValues(entry.recommendation),
    flavorRequirements: String(entry.flavorRequirements || ""),
    restrictionNotes: String(entry.restrictionNotes || ""),
    prohibitionNotes: String(entry.prohibitionNotes || ""),
    specificationNotes: String(entry.specificationNotes || "")
  }

  for (const key of ifraCategoryKeys) {
    row[key] = entry?.[key] ?? null
  }

  return row
}

const ifraRows = ref((Array.isArray(rawIfra51) ? rawIfra51 : []).map(makeIfraRow))

const ifraDialog = ref(false)
const ifraDraft = ref(makeIfraRow())

const canAddIfra = computed(() =>
  String(ifraDraft.value?.name || "").trim().length > 0 ||
  String(ifraDraft.value?.inci || "").trim().length > 0 ||
  splitCasText(ifraDraft.value?.casText).length > 0
)

function openAddIfraDialog() {
  ifraDraft.value = makeIfraRow()
  ifraDraft.value.__rowKey = uid("ifra-draft")
  ifraDialog.value = true
}

function closeIfraDialog() {
  ifraDialog.value = false
}

function confirmAddIfra() {
  if (!canAddIfra.value) return

  const row = makeIfraRow(buildIfraEntryFromRow(ifraDraft.value))
  row.__rowKey = uid("ifra")
  ifraSearch.value = ""
  ifraRows.value.unshift(row)
  closeIfraDialog()
}

function buildIfraEntryFromRow(row) {
  const entry = {
    ...(row.__extra || {}),
    name: String(row.name || "").trim(),
    inci: String(row.inci || row.name || "").trim(),
    synonyms: Array.isArray(row.synonyms)
      ? row.synonyms.map(x => String(x || "").trim()).filter(Boolean)
      : splitSemiText(row.synonymsText),
    cas: splitCasText(row.casText),
    recommendation: recommendationValues(row.recommendation),
    flavorRequirements: String(row.flavorRequirements || ""),
    restrictionNotes: String(row.restrictionNotes || ""),
    prohibitionNotes: String(row.prohibitionNotes || ""),
    specificationNotes: String(row.specificationNotes || "")
  }

  for (const key of ifraCategoryKeys) {
    entry[key] = numericOrNull(row[key])
  }

  return entry
}

function ifraData() {
  return ifraRows.value
    .map(buildIfraEntryFromRow)
    .filter(x => x.name || x.inci || x.cas.length)

}

function saveIfra() {
  return saveDataFile("ifra51", ifraData())
}

/* ---------------- Shared settings imports ---------------- */
const settingsUploadDialog = ref(false)
const settingsUploadTarget = ref("allergens")
const settingsDownloadDialog = ref(false)
const settingsDownloadTarget = ref('allergens')
const settingsDownloadFilename = computed(() => settingsDownloadTarget.value === 'ifra' ? 'ifra51' : settingsDownloadTarget.value)
const settingsDownloadData = computed(() => settingsDownloadTarget.value === 'sds' ? normaliseSdsSettings(sdsDraft.value) : settingsDownloadTarget.value === 'ifra' ? ifraData() : allergenData())
function openSettingsDownload(target) { settingsDownloadTarget.value = target; settingsDownloadDialog.value = true }

function openSettingsUpload(target) {
  settingsUploadTarget.value = target
  settingsUploadDialog.value = true
}

function parseSettingsImport(json) {
  if (settingsUploadTarget.value === 'sds') return [parseSdsSettingsData(json)]
  const entries = Array.isArray(json) ? json : json?.items
  if (!Array.isArray(entries) || entries.some(entry =>
    !entry || typeof entry !== "object" || Array.isArray(entry) ||
    !(firstNameFromIfra(entry) || casArray(entry.cas).length)
  )) {
    throw new Error("Expected an array of entries with a name or CAS, or an object with an items array.")
  }
  return entries
}

function confirmSettingsImport(entries, { replace = false } = {}) {
  if (settingsUploadTarget.value === 'sds') {
    updateSdsDraft(entries[0])
    showStatus('SDS defaults loaded. Review the fields and click Save to apply them.')
    return
  }
  const isAllergens = settingsUploadTarget.value === "allergens"
  if (isAllergens) {
    const incoming = entries.map(makeAllergenRow)
    allergenRows.value = replace ? incoming : [...allergenRows.value, ...incoming]
    allergenSearch.value = ""
  } else {
    const incoming = entries.map(makeIfraRow)
    ifraRows.value = replace ? incoming : [...ifraRows.value, ...incoming]
    ifraSearch.value = ""
  }
  const list = isAllergens ? "Allergens" : "IFRA"
  showStatus(replace
    ? `Replaced the ${list} list with ${entries.length} entries. Save to apply changes.`
    : `Added ${entries.length} entries to the ${list} list. Save to apply changes.`)
}

/* ---------------- Tags ---------------- */
const tagRows = ref((Array.isArray(rawTags) ? rawTags : []).map((tag) => ({
  __rowKey: uid("tag"),
  tag: typeof tag === "string" ? tag : String(tag?.tag || tag?.name || tag?.label || tag?.value || "")
})))

function addTagRow() {
  tagRows.value.unshift({ __rowKey: uid("tag"), tag: "" })
}

function tagData() {
  const seen = new Set()
  const data = []

  for (const row of tagRows.value) {
    const tag = String(row.tag || "").trim()
    const key = tag.toLowerCase()
    if (!tag || seen.has(key)) continue
    seen.add(key)
    data.push(tag)
  }

  return data.sort((a, b) => a.localeCompare(b))
}

function saveTags() {
  return saveDataFile("tags", tagData())
}

function settingsTabData(tab) {
  return { general: () => normaliseGeneralSettings(generalDraft.value), dilutants: dilutantData, allergens: allergenData, ifra: ifraData, tags: tagData,
    sds: () => normaliseSdsSettings(sdsDraft.value) }[tab]?.()
}

function settingsSignature(data) {
  return JSON.stringify(data)
}

for (const tab of tabs) savedTabSignatures.value[tab.key] = settingsSignature(settingsTabData(tab.key))
const isCurrentTabDirty = computed(() => settingsSignature(settingsTabData(activeTab.value)) !== savedTabSignatures.value[activeTab.value])
</script>

<style scoped>
.ifra-settings-table :deep(table) { width: 100%; min-width: 980px; table-layout: fixed; }
.ifra-settings-table .ifra-name-col { width: 38%; }
.ifra-settings-table .ifra-inci-col { width: 18%; }
.ifra-settings-table .ifra-cas-col { width: 12%; }
.ifra-settings-table .ifra-limit-col { width: 10%; }
.ifra-settings-table .ifra-recommendation-col { width: 16%; }
.ifra-settings-table .ifra-actions-col { width: 6%; }
.ifra-settings-table :deep(.v-input), .ifra-settings-table :deep(.v-field__input) { min-width: 0; }
.ifra-recommendation-select :deep(.v-select__selection), .ifra-recommendation-select :deep(.v-chip) { max-width: 100%; }
.ifra-recommendation-select :deep(.v-select__selection) { margin-inline-end: 0; }
.ifra-recommendation-select :deep(.v-chip__content) { overflow: hidden; text-overflow: ellipsis; }
.general-settings-fields { display: flex; flex-direction: column; gap: 18px; max-width: 650px; }
.dilutant-settings-row > td { vertical-align: top; padding-block: 8px; }
.dilutant-delete-cell { width: 48px; }
.dilutant-row-actions { display: flex; align-items: center; justify-content: flex-end; min-height: 40px; }

.settings-page {
  height: 100%;
}

.settings-card {
  height: calc(100dvh - var(--v-layout-top, 0px) - var(--v-layout-bottom, 0px) - 32px);
  overflow: hidden;
}

.settings-layout {
  display: flex;
  height: 100%;
  min-height: 0;
}

.settings-tabs-wrap {
  flex: 0 0 210px;
  background: rgb(var(--v-theme-primary));
}

.settings-tabs {
  width: 100%;
}

.settings-tab {
  justify-content: flex-start;
  border-radius: 0 !important;
  width: 100%;
}

.mobile-settings-tabs {
  display: none;
}

.settings-tab-loader {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 24px 0;
}

.settings-content {
  position: relative;
  display: flex;
  flex-direction: column;
  flex: 1 1 auto;
  min-width: 0;
  min-height: 0;
  padding: 18px;
}

.settings-tab-content {
  flex: 1 1 auto;
  min-height: 0;
}

.settings-tab-panel {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-height: 0;
}

.settings-tab-panel > :not(.settings-table-scroll) {
  flex-shrink: 0;
}

.settings-search {
  flex-grow: 0;
}

.settings-table-scroll {
  flex: 1 1 auto;
  min-height: 0;
  overflow: auto;
  padding-bottom: 120px;
}

.settings-save-bar {
  position: absolute;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 8;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 12px;
  padding: 12px 18px;
  border-top: 1px solid rgba(var(--v-theme-on-surface), 0.12);
  background: rgba(var(--v-theme-surface), 0.86);
  backdrop-filter: blur(4px);
}

.settings-save-status {
  flex: 0 0 auto;
  min-width: 0;
}

.settings-save-button {
  align-self: center;
  flex-shrink: 0;
  width: 128px;
  max-width: 100%;
}

.settings-save-button.v-btn--disabled {
  opacity: 0.26 !important;
}

.settings-table-header th {
  position: sticky;
  top: 0;
  z-index: 2;
  background: rgb(var(--v-theme-tableHeader, 245, 245, 245));
}

.form-section {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.section-title {
  font-size: 0.95rem;
  font-weight: 600;
  color: rgba(var(--v-theme-on-surface), 0.82);
}

.form-row {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  width: 100%;
}

.field-50 {
  flex: 1 1 calc(50% - 6px);
  min-width: 240px;
}

.category-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}


@media (max-width: 1400px) {
  .category-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (max-width: 900px) {
  .settings-col {
    flex: 0 0 100%;
    max-width: 100%;
  }

  .settings-layout {
    flex-direction: column;
  }

  .desktop-settings-tabs {
    display: none;
  }

  .mobile-settings-tabs {
    display: block;
  }

  .settings-tab {
    justify-content: center;
    width: auto;
  }

  .settings-content {
    padding: 12px;
  }

  .field-50 {
    min-width: 0;
    flex-basis: 100%;
  }

  .category-grid {
    grid-template-columns: 1fr;
  }
}
</style>
