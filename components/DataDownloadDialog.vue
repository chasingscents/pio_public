<template>
  <v-dialog :model-value="modelValue" max-width="560" :persistent="isDownloading" @update:model-value="setOpen">
    <v-card>
      <v-card-title class="text-h6">Download</v-card-title>
      <v-card-text>
        <v-select v-model="format" autocomplete="off" :items="DATA_FILE_FORMATS" label="File format" variant="outlined" density="compact" :disabled="isDownloading" />
        <v-text-field v-model="downloadName" autocomplete="off" label="Filename" variant="outlined" density="compact" :hint="`File: ${outputName}`" persistent-hint :disabled="isDownloading" />
        <p v-if="format !== 'json'" class="text-caption mt-3">The first row contains headers. Nested lists and objects are kept as JSON inside cells so the file can be uploaded again.</p>
        <v-alert v-if="error" type="error" variant="tonal" density="compact" class="mt-3" role="alert">{{ error }}</v-alert>
      </v-card-text>
      <v-card-actions class="modal-actions-split">
        <v-btn autocomplete="off" variant="text" :disabled="isDownloading" @click="setOpen(false)">Cancel</v-btn>
        <v-spacer />
        <v-btn autocomplete="off" color="btnConfirm" variant="flat" :loading="isDownloading" :disabled="isDownloading" @click="confirmDownload">Download</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { DATA_FILE_FORMATS, dataDownloadFilename, downloadDataFile } from '~/utils/dataFiles.js'
const props = defineProps({ modelValue: Boolean, data: { type: [Array, Object], required: true }, filename: { type: String, default: 'data' }, schema: { type: String, default: '' }, defaultFormat: { type: String, default: 'json' } })
const emit = defineEmits(['update:modelValue', 'downloaded'])
const format = ref(props.defaultFormat), downloadName = ref(props.filename), error = ref(''), isDownloading = ref(false)
const outputName = computed(() => dataDownloadFilename(downloadName.value, format.value))
watch(() => props.modelValue, open => { if (open) { format.value = props.defaultFormat; downloadName.value = props.filename; error.value = '' } })
function setOpen(open) { if (!isDownloading.value) emit('update:modelValue', open) }
async function confirmDownload() {
  if (isDownloading.value) return
  isDownloading.value = true; error.value = ''
  try {
    await nextTick()
    const filename = await downloadDataFile(props.data, format.value, downloadName.value, props.schema)
    emit('downloaded', filename); emit('update:modelValue', false)
  } catch (cause) { error.value = cause?.message || 'The file could not be downloaded.' }
  finally { isDownloading.value = false }
}
</script>
