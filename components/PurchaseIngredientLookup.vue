<template>
  <div class="purchase-lookup">
    <input
      ref="inputElement"
      :value="modelValue"
      :readonly="readonly"
      :maxlength="maxlength"
      :placeholder="placeholder"
      :aria-label="ariaLabel"
      :aria-invalid="ariaInvalid"
      :aria-expanded="menuOpen"
      :aria-controls="menuOpen ? listId : undefined"
      :aria-activedescendant="menuOpen && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined"
      :role="readonly ? undefined : 'combobox'"
      aria-autocomplete="list"
      autocomplete="off"
      @input="onInput"
      @focus="onFocus"
      @change="commitTypedValue"
      @blur="onBlur"
      @keydown="onKeydown"
    />
    <v-menu v-model="menuOpen" :target="inputElement" :open-on-click="false" :open-on-focus="false" :close-on-content-click="false" :disabled="readonly || !matches.length" location="bottom start" :max-height="320" :min-width="260" :max-width="460">
      <v-list :id="listId" role="listbox" density="compact" bg-color="card">
        <v-list-item v-for="(option, index) in matches" :id="`${listId}-${index}`" :key="option.value" role="option" :aria-selected="index === activeIndex" :active="index === activeIndex" color="btnActive" @mousedown.prevent @click="choose(option)">
          <v-list-item-title class="text-body-2">{{ option.value }}</v-list-item-title>
          <v-list-item-subtitle v-if="option.label" class="text-caption">{{ option.label }}</v-list-item-subtitle>
        </v-list-item>
      </v-list>
    </v-menu>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, useId, watch } from "vue"
import { cleanIngredientName, cleanPurchaseCas } from "~/utils/purchases.js"
import { filterPurchaseSuggestions } from "~/utils/purchaseCatalogue.js"

const props = defineProps({
  modelValue: { type: String, default: "" },
  suggestions: { type: Array, default: () => [] },
  kind: { type: String, default: "ingredient" },
  readonly: Boolean,
  maxlength: { type: Number, default: 300 },
  placeholder: { type: String, default: "" },
  ariaLabel: { type: String, default: "" },
  ariaInvalid: { type: [Boolean, String], default: false }
})
const emit = defineEmits(["update:modelValue", "commit", "blur"])
const inputElement = ref(null)
const menuOpen = ref(false)
const focused = ref(false)
const activeIndex = ref(-1)
const query = ref(props.modelValue)
const listId = `${useId()}-purchase-lookup`
let lastCommitted = props.modelValue
const matches = computed(() => filterPurchaseSuggestions(props.suggestions, query.value))
const cleanValue = value => props.kind === "cas" ? cleanPurchaseCas(value) : cleanIngredientName(value)

watch(() => props.modelValue, value => {
  query.value = value
  activeIndex.value = -1
  if (!focused.value) lastCommitted = value
})

function onInput(event) {
  if (props.readonly) return
  const value = cleanValue(event.target.value)
  event.target.value = value
  query.value = value
  activeIndex.value = -1
  emit("update:modelValue", value)
  menuOpen.value = focused.value && !!value.trim() && matches.value.length > 0
}
function onFocus() {
  if (props.readonly) return
  focused.value = true
  activeIndex.value = -1
  lastCommitted = props.modelValue
  query.value = props.modelValue
  menuOpen.value = !!query.value.trim() && matches.value.length > 0
}
function commitTypedValue(event) {
  if (props.readonly) return
  const value = cleanValue(event?.target?.value ?? query.value)
  if (value !== lastCommitted) {
    lastCommitted = value
    emit("commit", value)
  }
}
function onBlur(event) {
  commitTypedValue(event)
  focused.value = false
  menuOpen.value = false
  emit("blur")
}
function choose(option) {
  if (props.readonly || !option) return
  const value = cleanValue(option.value)
  query.value = value
  lastCommitted = value
  menuOpen.value = false
  emit("update:modelValue", value)
  emit("commit", value)
}
async function onKeydown(event) {
  if (props.readonly) return
  if ((event.key === "ArrowDown" || event.key === "ArrowUp") && matches.value.length) {
    event.preventDefault()
    event.stopPropagation()
    menuOpen.value = true
    activeIndex.value = event.key === "ArrowDown" ? (activeIndex.value + 1) % matches.value.length : activeIndex.value <= 0 ? matches.value.length - 1 : activeIndex.value - 1
    await nextTick()
    inputElement.value?.ownerDocument?.getElementById(`${listId}-${activeIndex.value}`)?.scrollIntoView({ block: "nearest" })
  } else if (event.key === "Enter" && menuOpen.value && matches.value.length) {
    event.preventDefault()
    event.stopPropagation()
    choose(matches.value[Math.min(matches.value.length - 1, Math.max(0, activeIndex.value))])
  } else if (event.key === "Escape" && menuOpen.value) {
    event.preventDefault()
    event.stopPropagation()
    menuOpen.value = false
  } else if (event.key === "Tab") {
    commitTypedValue(event)
    menuOpen.value = false
  }
}
</script>

<style scoped>
.purchase-lookup { min-width: 0; width: 100%; }
.purchase-lookup input { display: block; min-width: 0; width: 100%; height: 38px; padding: 7px 6px; border: 1px solid transparent; border-radius: 2px; color: inherit; background: transparent; outline: none; font: inherit; }
.purchase-lookup input:not(:read-only):hover { border-color: rgba(var(--v-theme-on-surface), 0.25); }
.purchase-lookup input:focus { border-color: rgb(var(--v-theme-btnConfirm)); box-shadow: 0 0 0 1px rgb(var(--v-theme-btnConfirm)); }
.purchase-lookup input[aria-invalid='true'] { border-color: rgb(var(--v-theme-error)); }
.purchase-lookup input:read-only { cursor: default; }
</style>
