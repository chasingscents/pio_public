<template>
  <v-expansion-panels v-model="expanded" multiple variant="accordion" class="sds-default-fields">
    <v-expansion-panel v-for="group in SDS_FIELD_GROUPS" :key="group.key" :value="group.key">
      <v-expansion-panel-title>
        <span class="sds-section-heading">
          <span>{{ group.title }}</span>
          <span v-if="showStatus" class="sds-section-status">
            <span v-if="groupStatuses[group.key].modified" class="text-medium-emphasis">modified</span>
            <span v-if="groupStatuses[group.key].hasEmptyFields" class="text-medium-emphasis">empty fields detected</span>
            <v-icon v-else icon="mdi-check" color="success" :size="16" role="img" aria-label="No empty fields detected" title="No empty fields detected" />
          </span>
        </span>
      </v-expansion-panel-title>
      <v-expansion-panel-text>
        <p v-if="group.description" class="text-caption mb-3">{{ group.description }}</p>
        <v-row dense>
          <v-col v-for="field in group.fields" :key="field.key" cols="12" :md="field.multiline ? 12 : 6">
            <v-select v-if="field.options" :items="field.options"
              :model-value="modelValue[field.key]" :label="field.label"
              :disabled="disabled"
              density="compact" variant="outlined" hide-details="auto"
              @update:model-value="updateField(field.key, $event)"
            />
            <v-textarea v-else-if="field.multiline"
              :model-value="modelValue[field.key]"
              :disabled="disabled"
              :label="field.label" :rows="2" auto-grow
              density="compact" variant="outlined" hide-details="auto"
              @update:model-value="updateField(field.key, $event)"
            />
            <v-text-field v-else
              :model-value="modelValue[field.key]" :label="field.label"
              :disabled="disabled"
              density="compact" variant="outlined" hide-details="auto"
              @update:model-value="updateField(field.key, $event)"
            />
          </v-col>
        </v-row>
      </v-expansion-panel-text>
    </v-expansion-panel>
  </v-expansion-panels>
</template>

<script setup>
import { computed, ref } from "vue"
import { SDS_FIELD_GROUPS } from "@/utils/sdsSettings.js"
const props = defineProps({ modelValue: { type: Object, required: true }, disabled: Boolean,
  showStatus: Boolean, baselineValue: { type: Object, default: null } })
const emit = defineEmits(["update:modelValue"])
const expanded = ref(["supplier"])
const initialValue = { ...props.modelValue }
const valueText = value => String(value ?? "")
const groupStatuses = computed(() => Object.fromEntries(SDS_FIELD_GROUPS.map(group => [group.key, {
  modified: group.fields.some(({ key }) => valueText(props.modelValue[key]) !== valueText((props.baselineValue || initialValue)[key])),
  hasEmptyFields: group.fields.some(({ key }) => !valueText(props.modelValue[key]).trim())
}])))
function updateField(key, value) { emit("update:modelValue", { ...props.modelValue, [key]: String(value ?? "") }) }
</script>

<style scoped>
.sds-section-heading { display: flex; align-items: center; flex-wrap: wrap; gap: 0.5rem; }
.sds-section-status { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 0.5rem; font-size: 0.7rem; font-weight: 400; line-height: 1.2; letter-spacing: normal; }
</style>
