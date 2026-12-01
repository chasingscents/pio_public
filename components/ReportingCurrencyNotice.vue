<template>
  <v-alert v-if="!reportingRateReady" type="info" variant="tonal" density="compact" class="mb-4" role="status">Choose a reporting exchange rate in <NuxtLink to="/settings">Settings → General</NuxtLink> to display saved amounts in {{ appCurrency }}. Amounts awaiting conversion show “-”.</v-alert>
</template>
<script setup>
import { useGeneralSettings } from '~/composables/useGeneralSettings.js'
const { appCurrency, reportingRateReady } = useGeneralSettings()
</script>
