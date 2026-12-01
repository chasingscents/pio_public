<template>
  <v-text-field :model-value="displayValue" :label="label" :hint="amount ? `Amount in ${appCurrency}` : `${appCurrency} per 1 ${nativeCurrency}`" persistent-hint inputmode="decimal" variant="outlined" density="compact" :disabled="disabled || !reportingRateReady || !amount && nativeCurrency === 'AUD'" :error-messages="errorMessages" @update:model-value="change" @blur="draft = null" />
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { useGeneralSettings } from '~/composables/useGeneralSettings.js'
import { cleanDecimal, validDecimal } from '~/utils/purchases.js'
const props = defineProps({ modelValue: [String, Number], nativeCurrency: { type: String, default: 'AUD' }, amount: Boolean, disabled: Boolean, label: { type: String, default: 'Conversion Rate' }, errorMessages: { type: Array, default: () => [] } })
const emit = defineEmits(['update:modelValue'])
const { appCurrency, reportingRate, reportingRateReady } = useGeneralSettings()
const draft = ref(null)
const displayValue = computed(() => draft.value ?? (reportingRateReady.value && validDecimal(props.modelValue, true) ? Number((Number(props.modelValue) * reportingRate.value).toPrecision(12)) : props.modelValue || ''))
function change(value) {
  draft.value = cleanDecimal(value)
  emit('update:modelValue', validDecimal(draft.value, true) ? Number((Number(draft.value) / reportingRate.value).toPrecision(12)) : draft.value)
}
watch(appCurrency, () => { draft.value = null })
</script>
