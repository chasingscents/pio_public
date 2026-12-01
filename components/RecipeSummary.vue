<!-- components/RecipeSummary.vue -->
<template>
  <v-card class="recipe-summary pa-3">
    <div class="d-flex align-center justify-space-between mb-2">
      <h2 class="text-h6">Recipe Summary</h2>
    </div>

    <v-table density="compact" class="recipe-summary-table">
      <tbody>
        <tr v-for="row in rows" :key="row.metric">
          <template v-if="row.kind === 'costPerAmount'">
            <td class="font-weight-medium">
              <div class="recipe-cost-controls">
                <span>Cost per</span>
                <v-text-field
                  v-model.number="costPerAmount"
                  type="number"
                  min="1"
                  step="1"
                  density="compact"
                  variant="outlined"
                  hide-details
                  class="recipe-cost-amount"
                  aria-label="Cost per amount in grams"
                  @blur="normaliseCostPerAmount"
                />
                <span>gram(s)</span>
              </div>
            </td>
            <td class="text-right">{{ row.value }}</td>
          </template>

          <template v-else>
            <td class="font-weight-medium">{{ row.metric }}</td>
            <td class="text-right">{{ row.value }}</td>
          </template>
        </tr>
      </tbody>
    </v-table>
  </v-card>
</template>

<script setup>
import { computed, ref } from "vue"
import { useDilutants } from "@/composables/useDilutants.js"
import { useGeneralSettings } from "@/composables/useGeneralSettings.js"
import { createRecipeCostCalculator } from "@/utils/recipeCostHelpers.js"
import { calculateRecipeComposition } from "@/utils/recipeTotals.js"

const props = defineProps({
  items: { type: Array, default: () => [] },

  // ingredientMap keyed by ingredient.key
  ingredientMap: { type: Object, required: true },

  // accordMap keyed by accord.id
  accordMap: { type: Object, required: true }
})

const { dilutants } = useDilutants()
const { appCurrencySymbol } = useGeneralSettings()

const costCalculator = computed(() => createRecipeCostCalculator({
  ingredientMap: props.ingredientMap,
  accordMap: props.accordMap,
  dilutants: dilutants.value
}))

function num(v, fallback = 0) {
  const n = Number(v)
  return Number.isFinite(n) ? n : fallback
}

const costPerAmount = ref(30)

function normaliseCostPerAmount() {
  const n = Math.round(num(costPerAmount.value, 30))
  costPerAmount.value = Math.max(1, n)
}

const totals = computed(() => {
  const composition = calculateRecipeComposition({
    items: props.items,
    ingredientMap: props.ingredientMap,
    accordMap: props.accordMap,
    dilutants: dilutants.value
  })
  const totalCostCurrent = costCalculator.value.totalCost(props.items)
  return {
    ...composition,
    totalCostCurrent,
    costPerGram: composition.totalGrams > 0 ? totalCostCurrent / composition.totalGrams : 0
  }
})

const rows = computed(() => {
  const t = totals.value
  return [
    { metric: "Total grams (mixture)", value: t.totalGrams.toFixed(3) },
    { metric: "Total ingredient grams (raw)", value: t.totalIngredientGrams.toFixed(5) },
    { metric: "Total concentration %", value: t.totalConcentrationPercent.toFixed(3) + "%" },
    { metric: "Total dilutants %", value: t.totalDilutantsPercent.toFixed(3) + "%" },
    { metric: "Total cost (current)", value: appCurrencySymbol.value + t.totalCostCurrent.toFixed(2) },
    { metric: "Cost per gram (mixture)", value: appCurrencySymbol.value + t.costPerGram.toFixed(4) },
    {
      kind: "costPerAmount",
      metric: "Cost per amount",
      value: appCurrencySymbol.value + (t.costPerGram * Math.max(1, Math.round(num(costPerAmount.value, 30)))).toFixed(2)
    }
  ]
})
</script>

<style scoped>
.recipe-summary {
  min-width: 0;
}

.recipe-summary-table :deep(table) {
  width: 100%;
  table-layout: fixed;
}

.recipe-summary-table :deep(td) {
  white-space: normal;
  overflow-wrap: anywhere;
}

.recipe-summary-table :deep(td:first-child) {
  width: 68%;
}

.recipe-cost-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
  padding-block: 6px;
}

.recipe-cost-controls > span {
  white-space: nowrap;
}

.recipe-cost-amount {
  flex: 0 0 112px;
  width: 112px;
  min-width: 112px;
}
</style>
