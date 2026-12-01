<template>
  <v-container fluid class="purchases-page">
    <v-card color="card" class="purchases-dashboard" variant="flat">
      <aside class="purchases-sidebar" aria-label="Purchases navigation">
        <v-tabs v-model="activeTab" direction="vertical" color="btnActive" class="purchases-tabs">
          <v-tab value="dashboard" class="purchase-tab">DASHBOARD</v-tab>
          <v-tab value="new" class="purchase-tab">NEW ORDER</v-tab>
          <v-tab value="past" class="purchase-tab">PAST ORDERS</v-tab>
          <v-tab value="batch" class="purchase-tab">BATCH</v-tab>
        </v-tabs>
      </aside>

      <main class="purchases-content" :aria-busy="isLoading">
        <div v-if="isLoading" class="mb-4" role="status">
          <v-progress-linear indeterminate color="loading" height="3" aria-label="Loading purchases" />
        </div>
        <v-alert v-if="loadError" type="error" variant="tonal" density="compact" class="mb-4" closable @click:close="loadError = ''">{{ loadError }}</v-alert>
        <v-alert v-if="notice" :type="noticeType" variant="tonal" density="compact" class="mb-4 purchase-notice" closable role="status" @click="clearNotice">{{ notice }}</v-alert>

        <ReportingCurrencyNotice />
        <section v-show="activeTab === 'dashboard'" aria-labelledby="purchases-dashboard-heading">
          <div class="purchase-heading"><h1 id="purchases-dashboard-heading">DASHBOARD</h1></div>
          <div class="dashboard-graph-toolbar">
            <v-btn-toggle v-model="graphYearMode" mandatory color="btnActive" variant="outlined" density="compact" class="graph-year-toggle" aria-label="Graph year basis">
              <v-btn autocomplete="off" value="financial" size="small">Financial year</v-btn>
              <v-btn autocomplete="off" value="calendar" size="small">Calendar year</v-btn>
            </v-btn-toggle>
            <div class="period-navigation" role="group" aria-label="Graph year navigation">
              <v-btn autocomplete="off" icon="mdi-chevron-left" variant="text" size="x-small" :disabled="selectedGraphPeriod.startYear <= 1000" aria-label="Previous graph year" title="Previous year" @click="moveGraphYear(-1)" />
              <v-btn autocomplete="off" icon="mdi-chevron-right" variant="text" size="x-small" :disabled="graphYearOffset >= 0" aria-label="Next graph year" title="Next year" @click="moveGraphYear(1)" />
            </div>
          </div>
          <div class="past-orders-summary" role="group" aria-label="Annual purchase totals and monthly charts">
            <div v-for="card in annualPeriodCards" :key="card.period.startYear" class="past-orders-summary-item dashboard-period-panel" :class="{ 'is-comparison': card.period.isCurrent || card.period.isPrevious, 'is-selected': card.period.startYear === selectedGraphPeriod.startYear }">
              <dl class="past-orders-summary-totals">
                <dt>{{ card.period.isPrevious ? 'Previous Year' : card.period.yearLabel }} Total ({{ appCurrency }}):</dt>
                <dd>{{ reportMoney(card.summary.totalAud) }}</dd>
                <dt class="shipping-total-label">{{ card.period.isPrevious ? 'Previous Year' : card.period.yearLabel }} Shipping Total ({{ appCurrency }}):</dt>
                <dd>{{ reportMoney(card.summary.shippingAud) }}</dd>
              </dl>
              <AnnualPurchaseChart v-if="reportingRateReady" compact :year="card.period.startYear" :start-month="card.period.startMonth" :title="card.period.title" :values="card.summary.monthlyTotals" :max-value="card.period.isCurrent || card.period.isPrevious ? annualChartMaximum : 0" />
            </div>
          </div>
          <v-card v-if="!hideAustralianRegulatoryData" color="card" variant="flat" class="aicis-summary-card" aria-labelledby="dashboard-aicis-heading">
            <div class="aicis-summary-heading">
              <v-card-title id="dashboard-aicis-heading" class="aicis-summary-title">AICIS</v-card-title>
              <div class="period-navigation" role="group" aria-label="AICIS reporting year navigation">
                <v-btn autocomplete="off" icon="mdi-chevron-left" variant="text" size="x-small" :disabled="selectedAicisPeriod.startYear <= 1000" aria-label="Previous AICIS year" title="Previous year" @click="moveAicisYear(-1)" />
                <v-btn autocomplete="off" icon="mdi-chevron-right" variant="text" size="x-small" :disabled="aicisYearOffset >= 0" aria-label="Next AICIS year" title="Next year" @click="moveAicisYear(1)" />
              </div>
            </div>
            <v-card-text>
              <v-alert v-if="aicisInventoryError" type="error" variant="tonal" density="compact" role="alert">
                <div class="d-flex align-center flex-wrap ga-3"><span>{{ aicisInventoryError }}</span><v-btn autocomplete="off" variant="text" size="small" :loading="aicisInventoryLoading" @click="loadAicisInventory">Retry</v-btn></div>
              </v-alert>
              <p v-else-if="!aicisListedCas" class="text-body-2" role="status">Checking AICIS inventory…</p>
              <div v-else class="aicis-period-grid" role="group" aria-label="AICIS reporting periods">
                <div v-for="card in aicisPeriodCards" :key="card.period.startYear" class="aicis-period-panel dashboard-period-panel" :class="{ 'is-comparison': card.period.isCurrent || card.period.isPrevious, 'is-selected': card.period.startYear === selectedAicisPeriod.startYear }" role="region" :aria-label="card.period.label">
                  <h2 class="aicis-period-title">{{ card.period.label }}</h2>
                  <div class="aicis-summary-scroll">
                    <table class="aicis-summary-table">
                      <caption class="sr-only">Purchased ingredients by AICIS category, {{ card.period.label }}</caption>
                      <thead><tr><th scope="col">AICIS category</th><th scope="col" class="aicis-summary-number">Total cost ({{ appCurrency }})</th><th scope="col" class="aicis-summary-number">Amount (g)</th></tr></thead>
                      <tbody>
                        <tr v-for="summary in card.summary" :key="summary.category">
                          <th scope="row">{{ summary.category }}</th>
                          <td class="aicis-summary-number">{{ reportMoney(summary.totalAud) }}</td>
                          <td class="aicis-summary-number">{{ decimal(summary.totalGrams) }}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
              <p v-if="aicisListedCas" class="text-caption aicis-summary-note">Inventory CAS matches count as Listed; otherwise the saved category is used. {{ appCurrency }} costs include shipping allocated by ingredient weight.</p>
            </v-card-text>
          </v-card>
          <p class="text-caption supplier-dashboard-note">Averages cover all saved orders. Spend includes shipping in {{ appCurrency }}; lead time uses delivered orders.</p>
          <div class="supplier-dashboard-grid" role="group" aria-label="Supplier purchase summaries">
            <v-card v-for="summary in supplierDashboard" :key="summary.key" color="card" variant="flat" class="supplier-dashboard-card">
              <v-card-title class="supplier-dashboard-title">{{ summary.supplier }}</v-card-title>
              <v-card-text>
                <dl class="supplier-dashboard-stats">
                  <div><dt>Average lead time</dt><dd>{{ dashboardDays(summary.averageLeadTime) }}</dd></div>
                  <div><dt>My average spend</dt><dd>{{ summary.averageSpendAud == null ? '-' : reportMoney(summary.averageSpendAud) }}</dd></div>
                  <div><dt>Total orders this year</dt><dd>{{ decimal(summary.ordersThisYear) }}</dd></div>
                  <div><dt>Days since last purchase</dt><dd>{{ dashboardDays(summary.daysSinceLastPurchase) }}</dd></div>
                </dl>
              </v-card-text>
            </v-card>
          </div>
        </section>

        <section v-show="activeTab === 'new'" aria-labelledby="new-order-heading">
          <div class="purchase-heading">
            <h1 id="new-order-heading">LOG NEW ORDER</h1>
          </div>

          <div class="supplier-fields">
            <v-text-field autocomplete="off" :model-value="displaySupplierId" label="ID" disabled variant="outlined" density="compact" hide-details class="supplier-id" />
            <v-autocomplete autocomplete="off" v-model="supplierId" :items="suppliers" item-title="supplier" item-value="id" label="Supplier" variant="outlined" density="compact" hide-details clearable auto-select-first :disabled="isLoading || supplierSaving || orderSaving" class="supplier-select" @update:model-value="selectSupplier" />
            <v-btn autocomplete="off" color="btnAdd" variant="flat" size="small" class="new-supplier-button" :disabled="isLoading || supplierSaving || orderSaving" @click="openNewSupplier">New supplier</v-btn>
            <v-autocomplete autocomplete="off" v-model="country" :items="PURCHASE_COUNTRIES" label="Country" variant="outlined" density="compact" hide-details auto-select-first :disabled="isLoading || !selectedSupplier || supplierSaving || orderSaving" class="country-select" @update:model-value="changeCountry" />
            <v-autocomplete autocomplete="off" v-model="currency" :items="supplierCurrencyChoices" label="Currency" variant="outlined" density="compact" hide-details auto-select-first :disabled="isLoading || !selectedSupplier || supplierSaving || orderSaving" class="currency-select" />
            <div v-if="supplierDirty" class="supplier-save">
              <v-btn autocomplete="off" color="btnSave" variant="flat" size="small" class="purchase-save-button" :disabled="supplierSaving || orderSaving || !canSaveSupplier" :loading="supplierSaving" @click="saveSupplier">Save</v-btn>
              <span class="text-caption">Changes detected.</span>
            </div>
          </div>

          <div class="order-fields">
            <v-text-field autocomplete="off" :model-value="shippingCost" label="Shipping Cost" :prefix="currencySymbol(currency)" inputmode="decimal" variant="outlined" density="compact" :error-messages="shippingCost !== '' && !validDecimal(shippingCost) ? ['Enter a shipping cost of 0 or more.'] : []" :disabled="orderSaving" @update:model-value="shippingCost = cleanDecimal($event)" />
            <v-text-field autocomplete="off" :model-value="purchaseDate" label="Purchase Date (DD/MM/YYYY)" inputmode="numeric" maxlength="10" placeholder="DD/MM/YYYY" variant="outlined" density="compact" :error-messages="dateTouched && !validPurchaseDate(purchaseDate) ? ['Enter a valid date as DD/MM/YYYY.'] : []" :disabled="orderSaving" @update:model-value="purchaseDate = formatPurchaseDate($event)" @blur="dateTouched = true" @keydown="handleDateKey" />
          </div>

          <div class="order-table-heading"><h2>Purchase Order</h2><span>{{ orderPayload.items.length }} {{ orderPayload.items.length === 1 ? 'ingredient' : 'ingredients' }}</span></div>
          <fieldset :disabled="orderSaving" class="order-table-fieldset">
            <PurchaseOrderTable v-model="items" :catalogue="ingredientCatalogue" :supplier="selectedSupplier?.supplier || ''" :default-aicis-category="selectedSupplier && country === 'AU' ? 'AU Supplier' : ''" :currency="currency || 'USD'" :shipping-cost="shippingCost" :conversion-rate="conversionRate" />
          </fieldset>
          <div class="purchase-order-total">
            <div class="order-total-line">
              <div class="total-label">Total Cost: <strong>{{ money(totals.totalCost, currency || 'USD') }}</strong></div>
              <div class="order-conversion-fields">
                <ReportingExchangeRate :model-value="currency === 'AUD' ? 1 : conversionRate" :native-currency="currency" class="conversion-rate-field" :disabled="orderSaving" :error-messages="currency !== 'AUD' && conversionRate !== '' && !validDecimal(conversionRate, true) ? ['Enter a rate greater than 0.'] : []" @update:model-value="conversionRate = $event" />
                <v-checkbox autocomplete="off" v-model="conversionRateEstimated" label="Estimated" density="compact" hide-details color="btnConfirm" class="conversion-estimated" :disabled="orderSaving" />
              </div>
            </div>
            <div class="text-caption total-details">Ingredients: {{ money(totals.itemCost, currency || 'USD') }} + shipping: {{ money(totals.shippingCost, currency || 'USD') }} · {{ decimal(totals.totalWeight) }} g</div>
            <div v-if="currency && reportingRateReady && (currency !== 'AUD' ? validDecimal(conversionRate, true) : appCurrency !== 'AUD')" class="text-caption">Reporting total ({{ appCurrency }}): {{ reportMoney(totals.totalAud) }}</div>
            <v-select autocomplete="off" v-model="paymentSource" :items="paymentSourceChoices" label="Payment source" variant="outlined" density="compact" hide-details class="order-payment-source" :disabled="isLoading || orderSaving || !selectedSupplier" />
          </div>
          <p v-if="!canSaveOrder" class="text-caption order-guidance">{{ orderGuidance }}</p>
          <div class="new-order-actions">
            <v-btn autocomplete="off" color="btnSave" variant="flat" size="small" class="purchase-save-button" :disabled="isLoading || orderSaving || !canSaveOrder" :loading="orderSaving" @click="saveOrder">Save order</v-btn>
          </div>
        </section>

        <section v-if="activeTab === 'past'" aria-labelledby="past-orders-heading">
          <div class="purchase-heading"><h1 id="past-orders-heading">PAST ORDERS</h1><span class="text-caption">{{ orders.length }} {{ orders.length === 1 ? 'order' : 'orders' }}</span></div>
          <div v-if="!orders.length" class="past-orders-empty">
            <v-icon icon="mdi-receipt-text-outline" size="36" class="mb-3" aria-hidden="true" />
            <p>No orders logged yet.</p>
            <v-btn autocomplete="off" color="btnAdd" variant="flat" size="small" class="mt-4" @click="activeTab = 'new'">New order</v-btn>
          </div>
          <div v-else class="past-orders-scroll">
            <table class="past-orders-table">
              <thead>
                <tr>
                  <th scope="col" aria-label="Row number">#</th>
                  <th v-for="column in pastOrderColumns" :key="column.key" scope="col" class="past-order-sort-header" :aria-sort="pastOrderSortKey === column.key ? (pastOrderSortDescending ? 'descending' : 'ascending') : undefined" @click="sortPastOrders(column.key)">
                    <button type="button" class="past-order-sort-button" :aria-label="`Sort by ${column.title} ${nextPastOrderSortDescending(column.key) ? 'descending' : 'ascending'}`">
                      <span>{{ column.title }}</span>
                      <v-icon :icon="pastOrderSortKey === column.key ? (pastOrderSortDescending ? 'mdi-arrow-down' : 'mdi-arrow-up') : 'mdi-unfold-more-horizontal'" size="14" :class="{ 'past-order-sort-idle': pastOrderSortKey !== column.key }" aria-hidden="true" />
                    </button>
                  </th>
                  <th scope="col"><span class="sr-only">View order</span></th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="(order, index) in sortedOrders" :key="order.id" :class="{ 'bg-incomplete': purchaseLeadTime(order.purchaseDate, order.deliveryDate) == null }" :title="purchaseLeadTime(order.purchaseDate, order.deliveryDate) == null ? 'Incomplete: lead time is unavailable. Check the purchase and delivery dates.' : undefined">
                  <td class="past-order-row-number" :aria-label="`Row ${index + 1}`">{{ index + 1 }}</td><td>{{ order.purchaseDate }}</td><td>{{ order.supplier }}</td><td>{{ order.items.length }}<span v-if="pastOrdersWithUnmatchedIngredients.has(order.id)" class="past-order-aicis-dot past-order-unmatched-dot" role="img" aria-label="Contains unmatched ingredients" title="Contains unmatched ingredients">U</span></td>
                  <td>{{ reportMoney(orderTotals(order).totalAud) }}<span v-if="order.conversionRateEstimated === true" class="estimated-total-marker" title="Estimated conversion rate" aria-label="Estimated conversion rate">*</span></td><td>{{ leadTimeLabel(order) }}</td>
                  <td v-if="!hideAustralianRegulatoryData" class="past-order-aicis-cell">
                    <span class="past-order-aicis-indicators" role="group" aria-label="Order AICIS categories">
                      <span v-for="indicator in pastOrderAicisIndicators.get(order.id)" :key="indicator.code" class="past-order-aicis-dot" :style="{ '--aicis-dot-color': indicator.color }" role="img" :aria-label="indicator.label" :title="indicator.label">{{ indicator.code }}</span>
                    </span>
                  </td>
                  <td><v-btn autocomplete="off" variant="text" size="small" color="btnEdit" :aria-label="`View ${order.supplier} order from ${order.purchaseDate}`" @click="openPastOrder(order)">View</v-btn></td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>
        <PurchaseBatches v-if="activeTab === 'batch' && !isLoading" :orders="orders" :catalogue="ingredientCatalogue" :browser-only="ordersLocal" />
      </main>
    </v-card>

    <v-dialog v-model="incompleteRowsDialog" max-width="560" :persistent="orderSaving">
      <v-card color="card">
        <v-card-title>Incomplete ingredient details</v-card-title>
        <v-card-text><p>{{ incompleteRowsMessage }}</p></v-card-text>
        <v-card-actions class="px-6 pb-4"><v-btn autocomplete="off" variant="text" :disabled="orderSaving" @click="incompleteRowsDialog = false">Cancel</v-btn><v-spacer /><v-btn autocomplete="off" color="btnConfirm" variant="flat" size="small" class="purchase-save-button" :disabled="isLoading || orderSaving || !canSaveOrder" :loading="orderSaving" @click="confirmSaveOrder">Continue</v-btn></v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="newSupplierDialog" max-width="680" :persistent="supplierSaving">
      <v-card color="card">
        <v-card-title class="d-flex align-center"><span>New Supplier</span><v-spacer /><v-btn autocomplete="off" icon="mdi-close" variant="text" size="small" aria-label="Close new supplier" :disabled="supplierSaving" @click="newSupplierDialog = false" /></v-card-title>
        <v-card-text>
          <v-alert v-if="newSupplierError" type="error" variant="tonal" density="compact" class="mb-4">{{ newSupplierError }}</v-alert>
          <div class="new-supplier-fields">
            <v-text-field autocomplete="off" :model-value="nextId" label="ID" disabled variant="outlined" density="compact" />
            <v-text-field autocomplete="off" v-model="newSupplier.supplier" label="Supplier" maxlength="120" variant="outlined" density="compact" autofocus :disabled="supplierSaving" />
            <v-autocomplete autocomplete="off" v-model="newSupplier.country" :items="PURCHASE_COUNTRIES" label="Country" variant="outlined" density="compact" auto-select-first :disabled="supplierSaving" @update:model-value="newSupplierCountry" />
            <v-autocomplete autocomplete="off" v-model="newSupplier.defaultCurrency" :items="PURCHASE_CURRENCIES" label="Default currency" variant="outlined" density="compact" auto-select-first :disabled="supplierSaving" @update:model-value="newSupplierCurrency" />
            <v-select autocomplete="off" v-model="newSupplier.acceptedCurrency" :items="PURCHASE_CURRENCIES" label="Accepted currencies" multiple chips variant="outlined" density="compact" :disabled="supplierSaving" />
            <v-select autocomplete="off" v-model="newSupplier.paymentMethods" :items="PURCHASE_PAYMENT_METHODS" label="Payment methods" multiple chips variant="outlined" density="compact" :disabled="supplierSaving" />
            <v-select autocomplete="off" v-model="newSupplier.defaultPayment" :items="newSupplier.paymentMethods" label="Default payment" variant="outlined" density="compact" :disabled="supplierSaving" />
          </div>
        </v-card-text>
        <v-card-actions class="px-6 pb-4"><v-btn autocomplete="off" variant="text" :disabled="supplierSaving" @click="newSupplierDialog = false">Cancel</v-btn><v-spacer /><v-btn autocomplete="off" color="btnConfirm" variant="flat" size="small" class="purchase-save-button" :loading="supplierSaving" :disabled="supplierSaving || !canCreateSupplier" @click="createSupplier">Confirm</v-btn></v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog :model-value="!!viewedOrder" :persistent="purchaseDialogBusy" max-width="1440" scrollable @update:model-value="!$event && closePastOrder()">
      <v-card v-if="viewedOrder" color="card">
        <v-card-title class="d-flex align-center"><span>Purchase Order - {{ pastFinancial.supplier }}</span><v-spacer /><v-btn autocomplete="off" icon="mdi-close" variant="text" size="small" aria-label="Close order" :disabled="purchaseDialogBusy" @click="closePastOrder" /></v-card-title>
        <v-card-text>
          <div class="past-order-financial mt-2">
            <v-autocomplete autocomplete="off" :model-value="pastSupplierId" :items="suppliers" item-title="supplier" item-value="id" label="Supplier" variant="outlined" density="compact" :disabled="purchaseDialogBusy || !ordersWritable" @update:model-value="changePastSupplier" />
            <v-autocomplete autocomplete="off" :model-value="pastFinancial.country" :items="PURCHASE_COUNTRIES" label="Country" variant="outlined" density="compact" :disabled="purchaseDialogBusy || !ordersWritable" @update:model-value="changePastCountry" />
            <v-autocomplete autocomplete="off" :model-value="pastFinancial.currency" :items="PURCHASE_CURRENCIES" label="Currency" variant="outlined" density="compact" :disabled="purchaseDialogBusy || !ordersWritable" @update:model-value="changePastCurrency" />
            <v-text-field autocomplete="off" :model-value="pastFinancial.shippingCost" label="Shipping Cost" :prefix="currencySymbol(pastFinancial.currency)" inputmode="decimal" variant="outlined" density="compact" :error-messages="pastOrderValidationErrors.shippingCost ? [pastOrderValidationErrors.shippingCost] : []" :disabled="purchaseDialogBusy || !ordersWritable" @update:model-value="pastFinancial.shippingCost = cleanDecimal($event)" />
          </div>
          <div class="past-order-date mt-2">
            <v-text-field autocomplete="off" :model-value="pastPurchaseDate" label="Purchase Date (DD/MM/YYYY)" inputmode="numeric" maxlength="10" placeholder="DD/MM/YYYY" variant="outlined" density="compact" class="purchase-date-field" :error-messages="pastPurchaseDateTouched && pastPurchaseDateValidationError ? [pastPurchaseDateValidationError] : []" :disabled="purchaseDialogBusy || !ordersWritable" @update:model-value="changePastPurchaseDate" @blur="pastPurchaseDateTouched = true" @keydown="handleDateKey($event, 'past')" />
          </div>
          <v-alert v-if="purchaseActionError" type="error" variant="tonal" density="compact" class="mb-4" closable @click:close="dismissPurchaseActionError">
            <div class="d-flex align-center flex-wrap ga-3"><span>{{ purchaseActionError }}</span><v-btn autocomplete="off" v-if="pendingPurchaseLink" color="btnConfirm" variant="flat" size="small" :loading="linkSaving" :disabled="linkSaving" @click="updatePurchaseIngredientLink">Retry</v-btn></div>
          </v-alert>
          <fieldset :disabled="purchaseDialogBusy || !ordersWritable" class="order-table-fieldset"><PurchaseOrderTable :model-value="pastOrderItems" :original-items="viewedOrder.items" :show-errors="pastOrderAttempted" :catalogue="ingredientCatalogue" :supplier="pastFinancial.supplier" :default-aicis-category="pastFinancial.country === 'AU' ? 'AU Supplier' : ''" :show-missing-ingredients="catalogueReady" :adding-ingredient="purchaseDialogBusy || !!pendingPurchaseLink" :ingredient-match-disabled="purchaseDialogBusy || !ordersWritable" :currency="pastFinancial.currency" :shipping-cost="pastFinancial.shippingCost" :conversion-rate="pastFinancial.conversionRate" :readonly="purchaseDialogBusy || !ordersWritable" editable-aicis :aicis-disabled="purchaseDialogBusy || !ordersWritable" @update:model-value="changePastOrderItems" @change-aicis-category="changePastAicisCategory" @change-ingredient-match-dismissed="changePastIngredientMatchDismissed" @add-ingredient="addPastOrderIngredient" @override-ingredient="openPurchaseOverride" /></fieldset>
          <div class="order-total-line mt-4"><p class="total-label">Total Cost: <strong>{{ money(pastTotals.totalCost, pastFinancial.currency) }}</strong></p><div class="order-conversion-fields"><ReportingExchangeRate :model-value="pastFinancial.currency === 'AUD' ? 1 : pastFinancial.conversionRate" :native-currency="pastFinancial.currency" class="conversion-rate-field" :disabled="purchaseDialogBusy || !ordersWritable" :error-messages="pastOrderValidationErrors.conversionRate ? [pastOrderValidationErrors.conversionRate] : []" @update:model-value="pastFinancial.conversionRate = $event" /><v-checkbox autocomplete="off" v-model="pastFinancial.conversionRateEstimated" label="Estimated" density="compact" hide-details class="conversion-estimated" :disabled="purchaseDialogBusy || !ordersWritable" /></div></div>
          <p v-if="pastFinancial.currency !== appCurrency || appCurrency !== 'AUD'" class="text-body-2 mt-2">Reporting total ({{ appCurrency }}): {{ reportMoney(pastTotals.totalAud) }}</p>
          <p v-if="pastOrderDirty && pastOrderValidationErrors.items" class="text-caption text-error mt-2">{{ pastOrderValidationErrors.items }}</p>
          <div class="past-order-payment mt-4">
            <v-select autocomplete="off" :model-value="pastPaymentSource || null" :items="paymentSourceChoices" label="Payment source" placeholder="Not recorded" persistent-placeholder variant="outlined" density="compact" hide-details class="payment-source-field" :disabled="purchaseDialogBusy || !ordersWritable" @update:model-value="changePastPaymentSource" />
          </div>
          <div class="past-order-shipping mt-4">
            <v-select autocomplete="off" :model-value="pastShippingCompany || null" :items="PURCHASE_SHIPPING_COMPANIES" label="Shipping company" placeholder="Not recorded" persistent-placeholder clearable variant="outlined" density="compact" hide-details class="shipping-company-field" :disabled="purchaseDialogBusy || !ordersWritable" @update:model-value="changePastShippingCompany" />
          </div>
          <div class="past-order-delivery mt-4">
            <v-text-field autocomplete="off" :model-value="deliveryDate" label="Delivery date (DD/MM/YYYY)" inputmode="numeric" maxlength="10" placeholder="DD/MM/YYYY" variant="outlined" density="compact" class="delivery-date-field" :error-messages="(deliveryDateTouched || pastOrderDirty) && deliveryValidationError ? [deliveryValidationError] : []" :disabled="purchaseDialogBusy || !ordersWritable" @update:model-value="changeDeliveryDate" @blur="deliveryDateTouched = true" @keydown="handleDateKey($event, 'delivery')" />
          </div>
        </v-card-text>
        <div v-if="pastOrderSaveError" class="purchase-order-feedback">
          <v-alert type="error" variant="tonal" density="compact" class="mb-2" role="alert">{{ pastOrderSaveError }}</v-alert>
        </div>
        <v-card-actions class="purchase-order-actions">
          <v-btn autocomplete="off" variant="text" :disabled="purchaseDialogBusy" @click="closePastOrder">Close</v-btn>
          <v-spacer />
          <span v-if="pastOrderDirty" class="text-caption text-medium-emphasis">Changes detected.</span>
          <v-btn autocomplete="off" color="btnSave" variant="flat" size="small" class="purchase-save-button" :disabled="!canSavePastOrder" :loading="pastOrderSaving" @click="savePastOrder">Save</v-btn>
        </v-card-actions>
      </v-card>
    </v-dialog>

    <v-dialog v-model="pastIncompleteRowsDialog" max-width="560" :persistent="pastOrderSaving"><v-card color="card"><v-card-title>Incomplete ingredient rows</v-card-title><v-card-text>Rows {{ pastUnnamedRows.join(', ') }} have no ingredient name. Continue to treat them as empty and leave them out of the saved order.</v-card-text><v-card-actions><v-btn autocomplete="off" variant="text" @click="pastIncompleteRowsDialog = false">Cancel</v-btn><v-spacer /><v-btn autocomplete="off" color="btnConfirm" variant="flat" :disabled="!canSavePastOrder" @click="savePastOrder({ skipUnnamed: true })">Continue</v-btn></v-card-actions></v-card></v-dialog>

    <v-dialog :model-value="!!overridePurchaseTarget" max-width="1280" scrollable @update:model-value="!$event && (overridePurchaseTarget = null)">
      <v-card color="card">
        <v-card-title class="d-flex align-center"><span>{{ isAddingPurchaseIngredient ? 'Pre-fill new ingredient' : 'Override existing ingredient' }}</span><v-spacer /><v-btn autocomplete="off" icon="mdi-close" variant="text" size="small" aria-label="Close ingredient matches" @click="overridePurchaseTarget = null" /></v-card-title>
        <v-card-text>
          <p v-if="isAddingPurchaseIngredient" class="text-body-2 mb-4">Select a matching ingredient to pre-fill its other details, or continue without a match.</p>
          <p v-else class="text-body-2 mb-4">Select an existing ingredient to update with this purchase. Review the changes in the ingredient form before saving.</p>
          <p v-if="purchaseOverrideUsesName" class="text-caption text-medium-emphasis mb-4">CAS is MIXTURE. Showing names matching any word in “{{ purchaseOverrideItem?.ingredient || purchaseOverrideItem?.name || '-' }}”.</p>
          <div v-if="purchaseOverrideItem" class="past-orders-scroll">
            <table class="past-orders-table purchase-override-table">
              <thead><tr><th>Name</th><th>CAS</th><th>Supplier</th><th>Date last purchased</th><th class="purchase-match-number">{{ purchaseOverrideCurrency }}</th><th class="purchase-match-number">(g)</th><th v-if="purchaseOverrideCurrency !== appCurrency" class="purchase-match-number">A.{{ purchaseOverrideCurrency }}</th><th class="purchase-match-number">A.{{ appCurrency }}</th><th class="purchase-match-number">{{ appCurrency }}/g</th><th><span class="sr-only">Choose ingredient</span></th></tr></thead>
              <tbody>
                <tr class="purchase-match-current-row">
                  <td><strong>{{ purchaseOverrideItem.ingredient }}</strong><span class="text-caption text-medium-emphasis d-block">This purchase</span></td><td>{{ purchaseCasValues(purchaseOverrideItem.cas).join(', ') || '-' }}</td><td>{{ purchaseOverrideOrder.supplier || '-' }}</td>
                  <td title="Purchase date for this order">{{ purchaseOverrideOrder.purchaseDate || '-' }}</td>
                  <td class="purchase-match-number">{{ purchaseMatchNumber(purchaseOverrideCosts?.cost) }}</td><td class="purchase-match-number">{{ purchaseMatchNumber(purchaseOverrideCosts?.amount, 4, 0) }}</td>
                  <td v-if="purchaseOverrideCurrency !== appCurrency" class="purchase-match-number">{{ purchaseMatchNumber(purchaseOverrideCosts?.adjustedCost) }}</td><td class="purchase-match-number">{{ purchaseMatchNumber(reportAmount(purchaseOverrideCosts?.adjustedAud)) }}</td><td class="purchase-match-number">{{ purchaseMatchNumber(reportAmount(purchaseOverrideCosts?.audPerGram), 6) }}</td><td></td>
                </tr>
                <tr v-for="match in purchaseOverrideMatchRows" :key="match.ingredient.id ?? match.ingredient.key">
                  <td>{{ match.ingredient.name || match.ingredient.names?.[0] || '-' }}</td><td>{{ purchaseCasValues(match.ingredient.cas).join(', ') || '-' }}</td><td>{{ match.ingredient.supplier || '-' }}</td>
                  <td>{{ match.dateLastPurchased }}</td>
                  <td class="purchase-match-number">-</td><td class="purchase-match-number">{{ purchaseMatchNumber(match.amount, 4, 0) }}</td><td v-if="purchaseOverrideCurrency !== appCurrency" class="purchase-match-number">-</td><td class="purchase-match-number">{{ purchaseMatchNumber(match.adjustedAud) }}</td><td class="purchase-match-number">{{ purchaseMatchNumber(match.audPerGram, 6) }}</td>
                  <td><v-btn autocomplete="off" color="btnEdit" variant="text" size="small" :aria-label="`Select ${match.ingredient.name}, CAS ${purchaseCasValues(match.ingredient.cas).join(', ')}, supplier ${match.ingredient.supplier || 'not specified'}`" @click="openPurchaseIngredientForm(match.ingredient)">Select</v-btn></td>
                </tr>
              </tbody>
            </table>
          </div>
          <p v-if="purchaseOverrideItem" class="text-caption text-medium-emphasis mt-2">This purchase includes shipping allocated by ingredient weight. Existing rows use their saved {{ appCurrency }} price and grams; “-” means the original-currency cost is unavailable.</p>
          <template v-if="!purchaseOverrideMatches.length">
            <p v-if="purchaseOverrideUsesName" class="text-body-2 mt-3">No existing ingredient names match any word in “{{ purchaseOverrideItem?.ingredient || purchaseOverrideItem?.name || '-' }}”.</p>
            <p v-else class="text-body-2 mt-3">No existing ingredients match CAS {{ purchaseCasValues(purchaseOverrideItem?.cas).join(', ') || '-' }}.</p>
          </template>
        </v-card-text>
        <v-card-actions class="px-6 pb-4"><v-btn autocomplete="off" variant="text" @click="overridePurchaseTarget = null">Cancel</v-btn><v-spacer /><v-btn autocomplete="off" v-if="isAddingPurchaseIngredient" color="btnConfirm" variant="flat" size="small" @click="openPurchaseIngredientForm()">Continue without a match</v-btn></v-card-actions>
      </v-card>
    </v-dialog>

    <IngredientsTable v-if="purchaseEditorRunning" ref="purchaseIngredientEditor" :items="ingredientCatalogue" editor-only @ingredient-save-started="onPurchasedIngredientSaveStarted" @ingredient-save-failed="onPurchasedIngredientSaveFailed" @create-ingredient="onPurchasedIngredientCreated" @update-ingredient="onPurchasedIngredientUpdated" @ingredient-editor-closed="onPurchaseIngredientEditorClosed" />
    <Transition name="purchase-save-toast">
      <v-card v-if="saveNoticeVisible" color="save" variant="flat" class="purchase-save-toast" role="status" aria-live="polite" aria-atomic="true">{{ saveNoticeMessage }}</v-card>
    </Transition>
  </v-container>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue"
import PurchaseOrderTable from "~/components/PurchaseOrderTable.vue"
import PurchaseBatches from "~/components/PurchaseBatches.vue"
import AnnualPurchaseChart from "~/components/AnnualPurchaseChart.vue"
import IngredientsTable from "~/components/IngredientsTable.vue"
import { usePurchaseCatalogue } from "~/composables/usePurchaseCatalogue.js"
import { applyPurchaseOrderEdits, cleanPurchaseEditItem, purchaseEditItemIdentity, purchaseEditValuesEqual, purchaseOrderEditErrors } from "~/utils/purchaseOrderEdits.js"
import { aicisYearPeriod, buildAicisPurchaseSummary, buildAnnualPurchaseSummary, buildSupplierPurchaseSummary, normaliseAicisCas, normalisePurchaseAicisCategory, purchaseDashboardDate, purchaseYearPeriod } from "~/utils/purchaseDashboard.js"
import { useGeneralSettings } from "~/composables/useGeneralSettings.js"
import ReportingCurrencyNotice from "~/components/ReportingCurrencyNotice.vue"
import ReportingExchangeRate from "~/components/ReportingExchangeRate.vue"
const { generalSettings, appCurrency, reportingRate, reportingRateReady, reportAmount, reportMoney, reportNumber, hideAustralianRegulatoryData } = useGeneralSettings()
import { buildPurchaseCatalogueIndex, buildPurchaseLastDates, capturePurchaseIngredient, findPurchaseIngredient, hasPurchaseIngredientName, linkPurchaseIngredient, purchaseCasValues, purchaseIngredientNeedsMatch, purchaseIngredientsForCas, purchaseIngredientSeed, purchaseSupplierKey, purchaseUsesNameMatching } from "~/utils/purchaseCatalogue.js"
import seedSuppliers from "~/assets/data/suppliers.json"
import { AICIS_CATEGORIES, PURCHASE_COUNTRIES, PURCHASE_CURRENCIES, PURCHASE_PAYMENT_METHODS, PURCHASE_SHIPPING_COMPANIES, calculatePurchase, cleanDecimal, currencyForCountry, currencySymbol, dateSortKey, formatPurchaseDate, nextSupplierId, normalisePaymentSource, normaliseShippingCompany, normaliseSupplier, purchaseDetailsErrors, purchaseErrors, purchaseLeadTime, supplierErrors, validDecimal, validPaymentSource, validPurchaseDate } from "~/utils/purchases.js"

const SUPPLIERS_KEY = "ingredientOrganiser.purchases.suppliers.v1"
const ORDERS_KEY = "ingredientOrganiser.purchases.orders.v1"
const DRAFT_KEY = "ingredientOrganiser.purchases.draft.v1"
const VIEW_KEY = "ingredientOrganiser.purchases.view.v1"
const SAVE_NOTICE_KEY = "ingredientOrganiser.purchases.saveNotice.v1"
const { ingredients: ingredientCatalogue, ready: catalogueReady, loadCatalogue, addSavedIngredient } = usePurchaseCatalogue()
const catalogueIndex = computed(() => buildPurchaseCatalogueIndex(ingredientCatalogue.value))
const activeTab = ref("dashboard")
const suppliers = ref(seedSuppliers.map(normaliseSupplier))
const orders = ref([])
const purchaseLastDates = computed(() => buildPurchaseLastDates(orders.value, catalogueIndex.value))
const dashboardToday = ref(purchaseDashboardDate())
const aicisListedCas = shallowRef(null)
const aicisInventoryLoading = ref(false)
const aicisInventoryError = ref("")
const graphYearMode = ref("calendar")
const graphYearOffset = ref(0)
const aicisYearOffset = ref(0)
const currentGraphPeriod = computed(() => purchaseYearPeriod(dashboardToday.value, graphYearMode.value))
const selectedGraphPeriod = computed(() => purchaseYearPeriod(dashboardToday.value, graphYearMode.value, currentGraphPeriod.value.startYear + graphYearOffset.value))
const currentAicisPeriod = computed(() => aicisYearPeriod(dashboardToday.value))
const selectedAicisPeriod = computed(() => aicisYearPeriod(dashboardToday.value, currentAicisPeriod.value.startYear + aicisYearOffset.value))
const annualPeriodCards = computed(() => {
  const current = currentGraphPeriod.value.startYear
  return [...new Set([Math.max(1000, current - 1), current, selectedGraphPeriod.value.startYear])].sort((a, b) => a - b).map(year => {
    const period = purchaseYearPeriod(dashboardToday.value, graphYearMode.value, year)
    return { period, summary: buildAnnualPurchaseSummary(orders.value, period) }
  })
})
const aicisPeriodCards = computed(() => {
  if (hideAustralianRegulatoryData.value) return []
  const current = currentAicisPeriod.value.startYear
  return [...new Set([Math.max(1000, current - 1), current, selectedAicisPeriod.value.startYear])].sort((a, b) => a - b).map(year => {
    const period = aicisYearPeriod(dashboardToday.value, year)
    return { period, summary: aicisListedCas.value ? buildAicisPurchaseSummary(orders.value, aicisListedCas.value, period) : [] }
  })
})
const aicisPurchaseSummary = computed(() => aicisPeriodCards.value.find(card => card.period.startYear === selectedAicisPeriod.value.startYear)?.summary || [])
const supplierDashboard = computed(() => buildSupplierPurchaseSummary(suppliers.value, orders.value, dashboardToday.value))
const annualSummaryYear = computed(() => currentGraphPeriod.value.startYear)
const annualOrderSummary = computed(() => ({
  previousYear: annualPeriodCards.value.find(card => card.period.isPrevious)?.summary || buildAnnualPurchaseSummary([], null),
  currentYear: annualPeriodCards.value.find(card => card.period.isCurrent)?.summary || buildAnnualPurchaseSummary([], null)
}))
const annualChartMaximum = computed(() => Math.max(0, ...annualOrderSummary.value.previousYear.monthlyTotals, ...annualOrderSummary.value.currentYear.monthlyTotals))
const pastOrderColumns = computed(() => [
  { key: "purchaseDate", title: "Purchase Date" },
  { key: "supplier", title: "Supplier" },
  { key: "ingredients", title: "Ingredients" },
  { key: "totalAud", title: `Total (${appCurrency.value})` },
  { key: "leadTime", title: "Lead time" },
  { key: "aicis", title: "AICIS" }
].filter(column => column.key !== 'aicis' || !hideAustralianRegulatoryData.value))
const pastOrderAicisLegend = [
  { code: "L", label: "Listed", color: "#2e7d32", categories: ["Listed"] },
  { code: "E", label: "Exempted or Exempted; NC", color: "#1565c0", categories: ["Exempted", "Exempted; NC"] },
  { code: "R", label: "Reported", color: "#7b1fa2", categories: ["Reported"] },
  { code: "U", label: "Unverified - mixture", color: "#b45309", categories: ["Unverified - mixture"] },
  { code: "A", label: "AU Supplier", color: "#00695c", categories: ["AU Supplier"] },
  { code: "?", label: "Uncategorised", color: "#546e7a", categories: ["Uncategorised"] }
]
const pastOrderAicisIndicators = computed(() => hideAustralianRegulatoryData.value ? new Map() : new Map(orders.value.map(order => [order.id, orderAicisIndicators(order)])))
const pastOrdersWithUnmatchedIngredients = computed(() => catalogueReady.value ? new Set(orders.value.filter(order =>
  (order.items || []).some(item => purchaseIngredientNeedsMatch(item, catalogueIndex.value, order.supplier))
).map(order => order.id)) : new Set())
const pastOrderSortKey = ref("purchaseDate")
const pastOrderSortDescending = ref(true)
const pastOrderTextSort = new Intl.Collator("en-AU", { numeric: true, sensitivity: "base" })
const supplierId = ref(null)
const country = ref("")
const currency = ref("")
const shippingCost = ref("0")
const purchaseDate = ref("")
const conversionRate = ref("")
const conversionRateEstimated = ref(false)
const paymentSourceChoices = PURCHASE_PAYMENT_METHODS.map(value => ({ value, title: value === "BANK" ? "Bank" : value }))
const paymentSource = ref("")
const items = ref([emptyRow()])
const orderId = ref("")
const isLoading = ref(true)
const supplierSaving = ref(false)
const orderSaving = ref(false)
const incompleteRowsDialog = ref(false)
const loadError = ref("")
const notice = ref("")
const noticeType = ref("success")
const saveNoticeVisible = ref(false)
const saveNoticeMessage = ref("")
const dateTouched = ref(false)
const newSupplierDialog = ref(false)
const newSupplierError = ref("")
const newSupplier = ref(blankSupplier())
const pendingSupplierCreate = ref(null)
const viewedOrder = ref(null)
const pastPurchaseDate = ref("")
const pastPurchaseDateTouched = ref(false)
const deliveryDate = ref("")
const deliveryDateTouched = ref(false)
const pastPaymentSource = ref("")
const pastShippingCompany = ref("")
const pastAicisCategoryEdits = ref({})
const pastIngredientMatchEdits = ref({})
const pastFinancial = ref({}), pastItemsDraft = ref([]), pastOrderAttempted = ref(false), pastIncompleteRowsDialog = ref(false)
const pastSupplierId = computed(() => pastFinancial.value.supplierId ?? suppliers.value.find(row => purchaseSupplierKey(row.supplier) === purchaseSupplierKey(pastFinancial.value.supplier))?.id ?? null)
const pastOrderItems = computed(() => pastItemsDraft.value.map((item, index) => {
  let edited = item
  if (Object.hasOwn(pastAicisCategoryEdits.value, index)) edited = { ...edited, aicisCategory: pastAicisCategoryEdits.value[index] }
  if (Object.hasOwn(pastIngredientMatchEdits.value, index)) edited = { ...edited, ingredientMatchDismissed: pastIngredientMatchEdits.value[index] }
  return edited
}))
const pastUnnamedRows = computed(() => pastOrderItems.value.flatMap((item, index) => hasPurchaseIngredientName(item) ? [] : [index + 1]))
const pastNamedItems = computed(() => pastOrderItems.value.filter(hasPurchaseIngredientName))
const pastTotals = computed(() => calculatePurchase(pastNamedItems.value, pastFinancial.value.shippingCost, pastFinancial.value.conversionRate, pastFinancial.value.currency))
const pastOrderPreview = computed(() => viewedOrder.value ? { ...viewedOrder.value, ...pastFinancial.value, purchaseDate: pastPurchaseDate.value, items: pastOrderItems.value } : null)
const pastOrderSaving = ref(false)
const pastOrderSaveError = ref("")
const overridePurchaseTarget = ref(null)
const isAddingPurchaseIngredient = computed(() => overridePurchaseTarget.value?.mode === "add")
const purchaseOverrideOrder = computed(() => viewedOrder.value?.id === overridePurchaseTarget.value?.orderId ? pastOrderPreview.value : orders.value.find(order => order.id === overridePurchaseTarget.value?.orderId) || null)
const purchaseOverrideItem = computed(() => purchaseOverrideOrder.value?.items?.[overridePurchaseTarget.value?.itemIndex] || null)
const purchaseOverrideCurrency = computed(() => purchaseOverrideOrder.value?.currency || "AUD")
const purchaseOverrideCosts = computed(() => {
  const order = purchaseOverrideOrder.value, item = purchaseOverrideItem.value
  if (!order || !item) return null
  return { cost: item.cost, amount: item.amount, ...calculatePurchase(order.items, order.shippingCost, order.conversionRate, order.currency).rows[overridePurchaseTarget.value.itemIndex] }
})
const purchaseOverrideUsesName = computed(() => purchaseUsesNameMatching(purchaseOverrideItem.value))
const purchaseOverrideMatches = computed(() => purchaseIngredientsForCas(purchaseOverrideItem.value, catalogueIndex.value))
const purchaseOverrideMatchRows = computed(() => purchaseOverrideMatches.value.map(ingredient => {
  const amount = purchaseMatchValue(ingredient.quantity)
  const adjustedAud = purchaseMatchValue(ingredient.price)
  return { ingredient, amount, adjustedAud, audPerGram: amount > 0 && adjustedAud != null ? adjustedAud / amount : null, dateLastPurchased: purchaseLastDates.value.get(ingredient) || '-' }
}))
const purchaseEditorRunning = ref(false)
const purchaseIngredientEditor = ref(null)
const editingPurchaseItem = ref(null)
const ingredientSaveIntent = ref(null)
const pendingPurchaseLink = ref(null)
const purchaseActionError = ref("")
const linkSaving = ref(false)
const purchaseDialogBusy = computed(() => !!overridePurchaseTarget.value || purchaseEditorRunning.value || linkSaving.value || pastOrderSaving.value)
const suppliersLocal = ref(false)
const ordersLocal = ref(false)
const suppliersWritable = ref(true)
const ordersWritable = ref(true)
const pastOrderChanges = computed(() => {
  const order = viewedOrder.value
  if (!order) return {}
  const changes = {}
  for (const field of ['supplierId', 'supplier', 'country', 'currency', 'shippingCost', 'conversionRate', 'conversionRateEstimated']) {
    const value = pastFinancial.value[field]
    if (value === undefined) continue
    const current = ['shippingCost', 'conversionRate'].includes(field) && validDecimal(value) ? Number(value) : value
    const original = ['shippingCost', 'conversionRate'].includes(field) && validDecimal(order[field]) ? Number(order[field]) : field === 'conversionRateEstimated' ? order[field] === true : order[field]
    if (!purchaseEditValuesEqual(current, original)) changes[field] = current
  }
  if (pastPurchaseDate.value !== order.purchaseDate) changes.purchaseDate = pastPurchaseDate.value
  if (deliveryDate.value !== (order.deliveryDate || "")) changes.deliveryDate = deliveryDate.value
  if (pastPaymentSource.value !== normalisePaymentSource(order.paymentSource)) changes.paymentSource = pastPaymentSource.value
  if (pastShippingCompany.value !== normaliseShippingCompany(order.shippingCompany)) changes.shippingCompany = pastShippingCompany.value
  if (!purchaseEditValuesEqual(pastNamedItems.value.map(item => cleanPurchaseEditItem(item)), (order.items || []).map(item => cleanPurchaseEditItem(item)))) changes.items = pastNamedItems.value.map(item => cleanPurchaseEditItem(item, true))
  return changes
})
const pastOrderDirty = computed(() => Object.keys(pastOrderChanges.value).length > 0 || pastUnnamedRows.value.length > 0)
const pastOrderValidationErrors = computed(() => viewedOrder.value ? purchaseOrderEditErrors(viewedOrder.value, pastOrderChanges.value, { requireAicis: !hideAustralianRegulatoryData.value }) : {})
const pastPurchaseDateValidationError = computed(() => pastOrderValidationErrors.value.purchaseDate ||
  (pastPurchaseDate.value !== viewedOrder.value?.purchaseDate && validPurchaseDate(deliveryDate.value) ? pastOrderValidationErrors.value.deliveryDate : "") || "")
const deliveryValidationError = computed(() => pastOrderValidationErrors.value.deliveryDate || "")
const canSavePastOrder = computed(() => pastOrderDirty.value && !Object.keys(pastOrderValidationErrors.value).length && ordersWritable.value && !purchaseDialogBusy.value)
let noticeTimer, draftTimer, savedNoticeTimer
let mounted = false
let disposed = false

const selectedSupplier = computed(() => supplierId.value === null ? null : suppliers.value.find(s => Number(s.id) === Number(supplierId.value)) || null)
const nextId = computed(() => nextSupplierId(suppliers.value))
const displaySupplierId = computed(() => selectedSupplier.value?.id ?? nextId.value)
const supplierCurrencyChoices = computed(() => [...new Set([...(selectedSupplier.value?.acceptedCurrency || []), ...PURCHASE_CURRENCIES])])
const editedSupplier = computed(() => selectedSupplier.value ? normaliseSupplier({ ...selectedSupplier.value, country: country.value, defaultCurrency: currency.value, acceptedCurrency: [...new Set([...selectedSupplier.value.acceptedCurrency, currency.value].filter(Boolean))] }) : null)
const supplierDirty = computed(() => !!selectedSupplier.value && (country.value !== selectedSupplier.value.country || currency.value !== selectedSupplier.value.defaultCurrency))
const canSaveSupplier = computed(() => !!editedSupplier.value && !supplierErrors(editedSupplier.value).length && suppliersWritable.value)
const canCreateSupplier = computed(() => !supplierErrors({ ...newSupplier.value, id: nextId.value }).length && !suppliers.value.some(s => s.supplier.toLowerCase() === newSupplier.value.supplier.trim().toLowerCase()) && suppliersWritable.value)
const orderDraft = computed(() => ({ id: orderId.value, supplierId: supplierId.value, supplier: selectedSupplier.value?.supplier || "", country: country.value, currency: currency.value, shippingCost: shippingCost.value, purchaseDate: purchaseDate.value, paymentSource: paymentSource.value, conversionRate: currency.value === "AUD" ? 1 : conversionRate.value, conversionRateEstimated: conversionRateEstimated.value, items: items.value }))
const namedOrderItems = computed(() => items.value.filter(hasPurchaseIngredientName))
const unnamedRowNumbers = computed(() => items.value.flatMap((item, index) => hasPurchaseIngredientName(item) ? [] : [index + 1]))
const incompleteRowsMessage = computed(() => unnamedRowNumbers.value.length === 1
  ? `Row ${unnamedRowNumbers.value[0]} has incomplete details because it has no ingredient name. If you continue, this row will be treated as empty and will not be submitted.`
  : `Rows ${unnamedRowNumbers.value.join(", ")} have incomplete details because they have no ingredient name. If you continue, these rows will be treated as empty and will not be submitted.`)
const orderPayload = computed(() => ({ ...orderDraft.value, items: namedOrderItems.value.map(item => capturePurchaseIngredient({ ...item, concentration: item.concentration ?? 100, solvent: item.solvent ?? "" }, catalogueIndex.value, selectedSupplier.value?.supplier || "")) }))
const totals = computed(() => calculatePurchase(namedOrderItems.value, shippingCost.value, conversionRate.value, currency.value))
const validationErrors = computed(() => purchaseErrors(orderPayload.value, { requireAicis: !hideAustralianRegulatoryData.value }))
const canSaveOrder = computed(() => !!selectedSupplier.value && !validationErrors.value.length && ordersWritable.value)
const orderGuidance = computed(() => !ordersWritable.value ? "Orders could not be loaded. Reload before saving to protect existing orders." : validationErrors.value[0] || "Complete the order fields to save.")
const sortedOrders = computed(() => {
  const direction = pastOrderSortDescending.value ? -1 : 1
  const rows = orders.value.map((order, index) => ({ order, index, value: pastOrderSortValue(order, pastOrderSortKey.value) }))
  return rows.sort((left, right) => {
    const leftMissing = left.value === "" || left.value == null || typeof left.value === "number" && !Number.isFinite(left.value)
    const rightMissing = right.value === "" || right.value == null || typeof right.value === "number" && !Number.isFinite(right.value)
    if (leftMissing !== rightMissing) return leftMissing ? 1 : -1
    const comparison = typeof left.value === "number" && typeof right.value === "number"
      ? left.value - right.value : pastOrderTextSort.compare(String(left.value ?? ""), String(right.value ?? ""))
    return comparison * direction || dateSortKey(right.order.purchaseDate).localeCompare(dateSortKey(left.order.purchaseDate)) ||
      (Date.parse(right.order.createdAt) || 0) - (Date.parse(left.order.createdAt) || 0) || left.index - right.index
  }).map(row => row.order)
})

function pastOrderSortValue(order, key) {
  if (key === "purchaseDate") return dateSortKey(order.purchaseDate)
  if (key === "ingredients") return order.items?.length || 0
  if (key === "totalAud") return orderTotals(order).totalAud
  if (key === "leadTime") return purchaseLeadTime(order.purchaseDate, order.deliveryDate)
  if (key === "aicis") return (pastOrderAicisIndicators.value.get(order.id) || []).map(indicator => indicator.code).join(" ")
  return String(order[key] ?? "").trim()
}
function orderAicisIndicators(order) {
  const codes = new Set((Array.isArray(order?.items) ? order.items : []).map(item => {
    const category = normalisePurchaseAicisCategory(item?.aicisCategory)
    return pastOrderAicisLegend.find(indicator => indicator.categories.includes(category))?.code || "?"
  }))
  if (!codes.size) codes.add("?")
  return pastOrderAicisLegend.filter(indicator => codes.has(indicator.code))
}
function nextPastOrderSortDescending(key) {
  return pastOrderSortKey.value === key ? !pastOrderSortDescending.value : key === "purchaseDate"
}
function sortPastOrders(key) {
  if (!pastOrderColumns.value.some(column => column.key === key)) return
  const descending = nextPastOrderSortDescending(key)
  pastOrderSortKey.value = key
  pastOrderSortDescending.value = descending
}

function emptyRow() { return { _rowId: `row-${Math.random().toString(36).slice(2)}`, cas: "", ingredient: "", concentration: 100, solvent: "", cost: "", amount: "", aicisCategory: "" } }
function blankSupplier() { return { id: 0, supplier: "", country: "AU", defaultCurrency: "AUD", acceptedCurrency: ["AUD"], paymentMethods: ["PP", "AMEX", "CC"], defaultPayment: "AMEX" } }
function newOrderId() { return globalThis.crypto?.randomUUID?.() || `order-${Date.now()}-${Math.random().toString(36).slice(2)}` }
function today() { const date = new Date(); return `${String(date.getDate()).padStart(2, "0")}/${String(date.getMonth() + 1).padStart(2, "0")}/${date.getFullYear()}` }
function money(value, code) { return new Intl.NumberFormat("en-AU", { style: "currency", currency: code || "AUD", currencyDisplay: "code" }).format(value) }
function decimal(value) { return new Intl.NumberFormat("en-AU", { maximumFractionDigits: 4 }).format(value) }
function purchaseMatchValue(value) {
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0 ? value : null
  return typeof value === 'string' && validDecimal(value) ? Number(value) : null
}
function purchaseMatchNumber(value, places = 4, minimum = 2) {
  const number = purchaseMatchValue(value)
  return number == null ? '-' : new Intl.NumberFormat("en-AU", { minimumFractionDigits: minimum, maximumFractionDigits: places }).format(number)
}
function refreshDashboardDate() { dashboardToday.value = purchaseDashboardDate() }
function moveGraphYear(direction) {
  if (direction !== -1 && direction !== 1) return
  graphYearOffset.value = Math.max(1000 - currentGraphPeriod.value.startYear, Math.min(0, graphYearOffset.value + direction))
}
function moveAicisYear(direction) {
  if (direction !== -1 && direction !== 1) return
  aicisYearOffset.value = Math.max(1000 - currentAicisPeriod.value.startYear, Math.min(0, aicisYearOffset.value + direction))
}
function dashboardDays(value) {
  if (value == null) return "-"
  return `${new Intl.NumberFormat("en-AU", { maximumFractionDigits: 1 }).format(value)} ${value === 1 ? "day" : "days"}`
}
function countryTitle(value) { return PURCHASE_COUNTRIES.find(c => c.value === value)?.title || value }
function orderTotals(order) { return calculatePurchase(order.items, order.shippingCost, order.conversionRate, order.currency) }
function leadTimeLabel(order) {
  const days = purchaseLeadTime(order.purchaseDate, order.deliveryDate)
  return days == null ? "-" : `${days} ${days === 1 ? "day" : "days"}`
}
function errorMessage(error) { return error?.data?.data?.message || error?.data?.message || error?.message || "The change could not be saved. Please try again." }
function canUseBrowser(error) {
  const code = error?.data?.data?.code
  if (["EROFS", "EACCES", "EPERM"].includes(code)) return true
  return !code && [404, 405, 501].includes(error?.statusCode || error?.status || error?.response?.status)
}
function isStaticDocument(value) { return typeof value === "string" && /^\s*(?:<!doctype\s+html|<html\b)/i.test(value) }
function readLocal(key) { const raw = window.localStorage.getItem(key); return raw ? JSON.parse(raw) : null }
function writeLocal(key, value) { window.localStorage.setItem(key, JSON.stringify(value)) }
function persistPurchaseView() {
  if (!mounted || typeof window === "undefined") return
  const pending = pendingPurchaseLink.value
  try {
    window.sessionStorage.setItem(VIEW_KEY, JSON.stringify({
      activeTab: activeTab.value,
      newOrderDraft: activeTab.value === 'new' ? orderDraft.value : null,
      pendingSupplierCreate: activeTab.value === 'new' ? pendingSupplierCreate.value : null,
      orderId: viewedOrder.value?.id ?? null,
      pendingLink: pending && pending.orderId === viewedOrder.value?.id ? {
        orderId: pending.orderId, itemIndex: pending.itemIndex, rowId: pending.rowId, action: pending.action,
        expectedItem: pending.expectedItem,
        ingredient: { id: pending.ingredient.id ?? null, key: pending.ingredient.key ?? null, name: pending.ingredient.name, supplier: pending.ingredient.supplier ?? null }
      } : null,
      // Ingredient writes may refresh Nuxt before the save response reaches us.
      ingredientSaveIntent: ingredientSaveIntent.value,
      pastDraft: viewedOrder.value && (pastOrderDirty.value || ingredientSaveIntent.value) ? {
        expectedOrder: viewedOrder.value, financial: pastFinancial.value, items: pastOrderItems.value,
        purchaseDate: pastPurchaseDate.value, deliveryDate: deliveryDate.value,
        paymentSource: pastPaymentSource.value, shippingCompany: pastShippingCompany.value
      } : null
    }))
  } catch { /* Keep the current view even when browser storage is unavailable. */ }
}

function restorePastOrderDraft(draft, order) {
  if (!draft || draft.expectedOrder?.id !== order.id || !Array.isArray(draft.expectedOrder.items) ||
    !Array.isArray(draft.items) || !draft.financial || typeof draft.financial !== 'object' ||
    draft.items.some(item => !item || typeof item !== 'object' || Array.isArray(item)) ||
    ['purchaseDate', 'deliveryDate', 'paymentSource', 'shippingCompany'].some(key => typeof draft[key] !== 'string')) return
  // Retain the reviewed snapshot so an external edit still gets a conflict check.
  viewedOrder.value = draft.expectedOrder
  resetPastOrderEdits(draft.expectedOrder)
  pastFinancial.value = { ...pastFinancial.value, ...draft.financial }
  pastItemsDraft.value = draft.items.map((item, index) => ({ ...item, _rowId: item._rowId || `past-${order.id}-${index}` }))
  pastPurchaseDate.value = draft.purchaseDate
  deliveryDate.value = draft.deliveryDate
  pastPaymentSource.value = draft.paymentSource
  pastShippingCompany.value = draft.shippingCompany
}

function stayInPastOrder(id, refresh = false) {
  activeTab.value = "past"
  const order = orders.value.find(order => order.id === id)
  if (order && (refresh || viewedOrder.value?.id !== id)) viewedOrder.value = order
  persistPurchaseView()
}
function showNotice(message, type = "success") { clearTimeout(noticeTimer); notice.value = message; noticeType.value = type; noticeTimer = setTimeout(clearNotice, type === "error" ? 6000 : 2000) }
function clearNotice() { clearTimeout(noticeTimer); notice.value = "" }
function showSavedNotice(message = "Order saved.", duration = 2000) {
  if (disposed) return
  clearSavedNotice()
  clearNotice()
  saveNoticeMessage.value = message
  saveNoticeVisible.value = true
  window.addEventListener("click", clearSavedNotice, true)
  savedNoticeTimer = setTimeout(clearSavedNotice, duration)
  try { window.sessionStorage.setItem(SAVE_NOTICE_KEY, JSON.stringify({ message, expiresAt: Date.now() + duration })) } catch { /* Feedback still works when storage is unavailable. */ }
}
function stopSavedNotice() {
  clearTimeout(savedNoticeTimer)
  saveNoticeVisible.value = false
  window.removeEventListener("click", clearSavedNotice, true)
}
function clearSavedNotice() {
  stopSavedNotice()
  try { window.sessionStorage.removeItem(SAVE_NOTICE_KEY) } catch { /* Storage may be disabled. */ }
}
function restoreSavedNotice() {
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(SAVE_NOTICE_KEY) || "null")
    const remaining = Number.isFinite(saved?.expiresAt) ? Math.min(2000, saved.expiresAt - Date.now()) : 0
    if (remaining > 0 && ["Order saved.", "Ingredient saved."].includes(saved.message)) { showSavedNotice(saved.message, remaining); return }
  } catch { /* A damaged message must not prevent the order from loading. */ }
  clearSavedNotice()
}
function selectSupplier(id) {
  const previousId = supplierId.value
  supplierId.value = id ?? null
  const supplier = selectedSupplier.value
  country.value = supplier?.country || ""
  currency.value = supplier?.defaultCurrency || ""
  if (supplierId.value !== previousId || !validPaymentSource(paymentSource.value)) paymentSource.value = normalisePaymentSource(supplier?.defaultPayment)
}
function changeCountry(value) { currency.value = value ? currencyForCountry(value) : "" }
function handleDateKey(event, field = "purchase") {
  // A trailing automatic slash must not trap Backspace in a formatting loop.
  const input = event.target
  const date = field === "delivery" ? deliveryDate : field === "past" ? pastPurchaseDate : purchaseDate
  if (event.key === "Backspace" && input.selectionStart === input.selectionEnd && input.selectionStart === input.value.length && date.value.endsWith("/")) {
    event.preventDefault()
    const formatted = formatPurchaseDate(date.value.replace(/\D/g, "").slice(0, -1))
    if (field === "delivery") changeDeliveryDate(formatted)
    else if (field === "past") changePastPurchaseDate(formatted)
    else date.value = formatted
  }
}
function changePastPurchaseDate(value) {
  pastPurchaseDate.value = formatPurchaseDate(value)
  clearPastOrderSaveFeedback()
}
function changeDeliveryDate(value) {
  deliveryDate.value = formatPurchaseDate(value)
  clearPastOrderSaveFeedback()
}
function changePastPaymentSource(value) {
  pastPaymentSource.value = normalisePaymentSource(value)
  clearPastOrderSaveFeedback()
}
function changePastShippingCompany(value) {
  pastShippingCompany.value = normaliseShippingCompany(value)
  clearPastOrderSaveFeedback()
}
function changePastSupplier(id) {
  if (purchaseDialogBusy.value || !ordersWritable.value) return
  const supplier = suppliers.value.find(row => Number(row.id) === Number(id))
  if (!supplier) return
  const previous = pastFinancial.value.supplier
  pastFinancial.value = { ...pastFinancial.value, supplierId: supplier.id, supplier: supplier.supplier, country: supplier.country, currency: supplier.defaultCurrency, conversionRate: supplier.defaultCurrency === 'AUD' ? 1 : pastFinancial.value.conversionRate }
  if (purchaseSupplierKey(previous) !== purchaseSupplierKey(supplier.supplier)) {
    pastItemsDraft.value = pastOrderItems.value.map(item => ({ ...item, supplier: supplier.supplier, ingredientId: null, ingredientKey: null, ingredientMatchDismissed: false, _referenceConfirmed: false }))
    pastAicisCategoryEdits.value = {}; pastIngredientMatchEdits.value = {}
  }
  clearPastOrderSaveFeedback()
}
function changePastCountry(value) { pastFinancial.value.country = value; changePastCurrency(currencyForCountry(value)) }
function changePastCurrency(value) { pastFinancial.value.currency = value; if (value === 'AUD') pastFinancial.value.conversionRate = 1; clearPastOrderSaveFeedback() }
function changePastOrderItems(rows) {
  if (purchaseDialogBusy.value || !ordersWritable.value || !Array.isArray(rows)) return
  const before = new Map(pastOrderItems.value.map(item => [item._rowId, item]))
  pastItemsDraft.value = rows.map(item => {
    const previous = before.get(item._rowId)
    return previous && purchaseEditItemIdentity(previous) !== purchaseEditItemIdentity(item) ? { ...item, ingredientId: null, ingredientKey: null, ingredientMatchDismissed: false, _referenceConfirmed: false } : item
  })
  pastAicisCategoryEdits.value = {}; pastIngredientMatchEdits.value = {}
  clearPastOrderSaveFeedback()
}
function changePastAicisCategory({ index, aicisCategory }) {
  if (purchaseDialogBusy.value || !ordersWritable.value || !Number.isSafeInteger(index) || index < 0 || !pastItemsDraft.value[index] || !AICIS_CATEGORIES.includes(aicisCategory)) return
  const edits = { ...pastAicisCategoryEdits.value }
  if (aicisCategory === pastItemsDraft.value[index].aicisCategory) delete edits[index]
  else edits[index] = aicisCategory
  pastAicisCategoryEdits.value = edits
  clearPastOrderSaveFeedback()
}
function clearPastOrderSaveFeedback() { pastOrderSaveError.value = "" }
function changePastIngredientMatchDismissed({ index, dismissed }) {
  if (purchaseDialogBusy.value || pendingPurchaseLink.value || !ordersWritable.value || !catalogueReady.value || !Number.isSafeInteger(index) || index < 0 || !pastItemsDraft.value[index] || typeof dismissed !== "boolean") return
  if (dismissed && !purchaseIngredientNeedsMatch(pastOrderItems.value[index], catalogueIndex.value, pastFinancial.value.supplier)) return
  const edits = { ...pastIngredientMatchEdits.value }
  if (dismissed === (pastItemsDraft.value[index].ingredientMatchDismissed === true)) delete edits[index]
  else edits[index] = dismissed
  pastIngredientMatchEdits.value = edits
  clearPastOrderSaveFeedback()
}
function resetPastOrderEdits(order) {
  pastFinancial.value = order ? Object.fromEntries(['supplierId', 'supplier', 'country', 'currency', 'shippingCost', 'conversionRate', 'conversionRateEstimated'].map(field => [field, field === 'conversionRateEstimated' ? order[field] === true : order[field]])) : {}
  pastItemsDraft.value = (order?.items || []).map((item, index) => ({ ...JSON.parse(JSON.stringify(item)), _sourceIndex: index, _rowId: `past-${order.id}-${index}` }))
  pastOrderAttempted.value = false; pastIncompleteRowsDialog.value = false
  pastPurchaseDate.value = order?.purchaseDate || ""
  pastPurchaseDateTouched.value = false
  deliveryDate.value = order?.deliveryDate || ""
  deliveryDateTouched.value = false
  pastPaymentSource.value = normalisePaymentSource(order?.paymentSource)
  pastShippingCompany.value = normaliseShippingCompany(order?.shippingCompany)
  pastAicisCategoryEdits.value = {}
  pastIngredientMatchEdits.value = {}
  clearPastOrderSaveFeedback()
}
function openNewSupplier() { newSupplier.value = { ...blankSupplier(), id: nextId.value }; newSupplierError.value = ""; newSupplierDialog.value = true }
function newSupplierCountry(value) { const code = currencyForCountry(value); newSupplier.value.defaultCurrency = code; newSupplierCurrency(code) }
function newSupplierCurrency(value) { if (value && !newSupplier.value.acceptedCurrency.includes(value)) newSupplier.value.acceptedCurrency = [...newSupplier.value.acceptedCurrency, value] }

async function persistSupplier(value, mode) {
  const incoming = normaliseSupplier(value)
  if (!suppliersWritable.value) throw new Error("Suppliers could not be loaded. Reload before saving.")
  if (!suppliersLocal.value) {
    try {
      const saved = await $fetch("/api/suppliers", { method: "POST", body: { mode, supplier: incoming, expectedSupplier: mode === "update" ? selectedSupplier.value : undefined } })
      suppliers.value = saved.suppliers.map(normaliseSupplier)
      return saved.supplier
    } catch (error) { if (!canUseBrowser(error)) throw error }
  }
  if (mode === "create") incoming.id = nextId.value
  const updated = mode === "create" ? [...suppliers.value, incoming] : suppliers.value.map(s => s.id === incoming.id ? incoming : s)
  writeLocal(SUPPLIERS_KEY, updated)
  suppliers.value = updated
  suppliersLocal.value = true
  return incoming
}
async function saveSupplier() {
  if (!supplierDirty.value || !canSaveSupplier.value || supplierSaving.value) return
  supplierSaving.value = true
  try { const saved = await persistSupplier(editedSupplier.value, "update"); selectSupplier(saved.id); showNotice(suppliersLocal.value ? "Supplier saved in this browser." : "Supplier saved.") }
  catch (error) { showNotice(errorMessage(error), "error") }
  finally { supplierSaving.value = false }
}
async function createSupplier() {
  if (!canCreateSupplier.value || supplierSaving.value) return
  activeTab.value = 'new'
  pendingSupplierCreate.value = normaliseSupplier({ ...newSupplier.value, id: nextId.value })
  persistPurchaseView()
  supplierSaving.value = true
  try {
    const saved = await persistSupplier(pendingSupplierCreate.value, "create")
    selectSupplier(saved.id)
    newSupplierDialog.value = false
    pendingSupplierCreate.value = null
    activeTab.value = 'new'
    persistPurchaseView()
    showNotice(suppliersLocal.value ? "Supplier saved in this browser." : "Supplier saved.")
  } catch (error) { pendingSupplierCreate.value = null; persistPurchaseView(); newSupplierError.value = errorMessage(error) }
  finally { supplierSaving.value = false }
}
function confirmSaveOrder() {
  if (incompleteRowsDialog.value) return saveOrder({ skipUnnamed: true })
}
async function saveOrder(options = {}) {
  if (!canSaveOrder.value || orderSaving.value) return
  if (unnamedRowNumbers.value.length && options?.skipUnnamed !== true) {
    incompleteRowsDialog.value = true
    return
  }
  incompleteRowsDialog.value = false
  orderSaving.value = true
  const payload = JSON.parse(JSON.stringify(orderPayload.value))
  let saved
  try {
    if (!ordersLocal.value && !suppliersLocal.value) {
      try { saved = (await $fetch("/api/purchases", { method: "POST", body: payload })).order }
      catch (error) { if (!canUseBrowser(error)) throw error }
    }
    if (!saved) {
      saved = { ...payload, shippingCost: Number(payload.shippingCost), conversionRate: Number(payload.conversionRate), items: payload.items.map(({ _rowId, ...item }) => ({ ...item, concentration: Number(item.concentration ?? 100), solvent: String(item.solvent ?? "").trim(), cost: Number(item.cost), amount: Number(item.amount) })), createdAt: new Date().toISOString() }
      const localOrders = readLocal(ORDERS_KEY) || []
      writeLocal(ORDERS_KEY, [...localOrders.filter(order => order.id !== saved.id), saved])
      ordersLocal.value = true
    }
    orders.value = [...orders.value.filter(order => order.id !== saved.id), saved]
    showSavedNotice()
    // Ingredient review is now an explicit action in Past Orders.
    viewedOrder.value = null
    purchaseActionError.value = ""
    pendingPurchaseLink.value = null
    items.value = [emptyRow()]
    shippingCost.value = "0"
    conversionRateEstimated.value = false
    purchaseDate.value = today()
    dateTouched.value = false
    orderId.value = newOrderId()
    activeTab.value = "past"
  } catch (error) { showNotice(errorMessage(error), "error") }
  finally { orderSaving.value = false }
}

function openPastOrder(order) {
  if (purchaseDialogBusy.value) return
  purchaseActionError.value = ""
  pendingPurchaseLink.value = null
  overridePurchaseTarget.value = null
  activeTab.value = "past"
  viewedOrder.value = order
  persistPurchaseView()
}

function closePastOrder() {
  if (purchaseDialogBusy.value) return
  viewedOrder.value = null
  pendingPurchaseLink.value = null
  purchaseActionError.value = ""
  activeTab.value = "past"
  persistPurchaseView()
}

async function savePastOrder(options = {}) {
  pastOrderAttempted.value = true
  pastPurchaseDateTouched.value = true
  deliveryDateTouched.value = true
  if (!canSavePastOrder.value) return
  if (pastUnnamedRows.value.length && options?.skipUnnamed !== true) { pastIncompleteRowsDialog.value = true; return }
  pastIncompleteRowsDialog.value = false
  const order = orders.value.find(order => order.id === viewedOrder.value?.id)
  if (!order) { pastOrderSaveError.value = "This order could not be found. Reload before saving."; return }
  const changes = { ...pastOrderChanges.value }
  if (!Object.keys(changes).length) { closePastOrder(); showSavedNotice(); return }
  const expectedOrder = JSON.parse(JSON.stringify(viewedOrder.value))
  pastOrderSaving.value = true
  clearPastOrderSaveFeedback()
  try {
    let localOrders = []
    try { localOrders = readLocal(ORDERS_KEY) || [] } catch (error) { if (ordersLocal.value) throw error }
    if (!Array.isArray(localOrders)) throw new Error("Saved order data is invalid. Existing data has been retained.")
    const localOrder = localOrders.find(item => item.id === order.id)
    let saved
    let savedLocally = false
    if (localOrder || suppliersLocal.value && 'supplierId' in changes) {
      saved = applyPastOrderChanges(localOrder || order, changes, expectedOrder)
      writeLocal(ORDERS_KEY, localOrder ? localOrders.map(item => item.id === order.id ? saved : item) : [...localOrders, saved])
      savedLocally = true
    } else {
      try {
        const expectedSaved = applyPastOrderChanges(order, changes, expectedOrder)
        const result = await $fetch("/api/purchases/details", { method: "PATCH", body: { orderId: order.id, changes, expectedOrder } })
        if (isStaticDocument(result)) throw Object.assign(new Error("Order updates are unavailable on this host."), { statusCode: 405 })
        if (result?.ok !== true || result.order?.id !== order.id || !pastOrderChangesConfirmed(result.order, expectedSaved, changes)) throw new Error("The order update was not confirmed.")
        saved = result.order
      } catch (error) {
        if (!canUseBrowser(error)) throw error
        saved = applyPastOrderChanges(order, changes, expectedOrder)
        writeLocal(ORDERS_KEY, [...localOrders, saved])
        savedLocally = true
      }
    }
    if (savedLocally) ordersLocal.value = true
    orders.value = orders.value.map(item => item.id === saved.id ? saved : item)
    viewedOrder.value = null
    pendingPurchaseLink.value = null
    purchaseActionError.value = ""
    activeTab.value = "past"
    persistPurchaseView()
    showSavedNotice()
  } catch (error) {
    pastOrderSaveError.value = errorMessage(error)
  } finally { pastOrderSaving.value = false }
}

function applyPastOrderChanges(order, changes, expectedOrder) { return applyPurchaseOrderEdits(order, changes, { expectedOrder, catalogueIndex: catalogueIndex.value }) }
function pastOrderChangesConfirmed(saved, expected, changes) {
  return Object.keys(changes).every(key => {
    if (key !== 'items') return purchaseEditValuesEqual(saved[key], expected[key])
    if (!Array.isArray(saved.items) || saved.items.length !== expected.items.length) return false
    return saved.items.every((item, index) => {
      const { ingredientId, ingredientKey, ...values } = item
      const { ingredientId: expectedId, ingredientKey: expectedKey, ...expectedValues } = expected.items[index]
      return purchaseEditValuesEqual(values, expectedValues) && (changes.items[index]._referenceConfirmed !== true || String(ingredientId ?? '') === String(expectedId ?? '') && String(ingredientKey ?? '') === String(expectedKey ?? ''))
    })
  })
}

function openPurchaseIngredientMatches({ index }, mode) {
  const order = pastOrderPreview.value
  const item = pastOrderItems.value[index]
  if (!item || !catalogueReady.value || purchaseEditorRunning.value || linkSaving.value || pastOrderSaving.value || pendingPurchaseLink.value || !purchaseIngredientNeedsMatch(item, catalogueIndex.value, order.supplier)) return
  purchaseActionError.value = ""
  overridePurchaseTarget.value = { orderId: order.id, itemIndex: index, rowId: item._rowId, deferLink: 'items' in pastOrderChanges.value || item._sourceIndex !== index || purchaseSupplierKey(order.supplier) !== purchaseSupplierKey(viewedOrder.value.supplier), mode }
}

function openPurchaseOverride(event) {
  openPurchaseIngredientMatches(event, "override")
}

function addPastOrderIngredient(event) {
  openPurchaseIngredientMatches(event, "add")
}

async function openPurchaseIngredientForm(ingredient = null) {
  const target = overridePurchaseTarget.value
  const order = purchaseOverrideOrder.value
  if (!order || viewedOrder.value?.id !== order.id || !catalogueReady.value || purchaseEditorRunning.value || linkSaving.value || pastOrderSaving.value || pendingPurchaseLink.value) return
  const adding = target.mode === "add"
  if (ingredient ? !purchaseOverrideMatches.value.includes(ingredient) : !adding) return
  const seed = purchaseIngredientSeed(order, target.itemIndex)
  if (!seed) return
  if (!reportingRateReady.value) { purchaseActionError.value = `Set the reporting exchange rate in Settings → General before adding a ${appCurrency.value} catalogue price.`; return }
  seed.price = reportAmount(seed.price)
  purchaseActionError.value = ""
  editingPurchaseItem.value = { orderId: target.orderId, itemIndex: target.itemIndex, rowId: target.rowId, deferLink: target.deferLink, action: adding ? "added" : "updated" }
  stayInPastOrder(target.orderId)
  overridePurchaseTarget.value = null
  purchaseEditorRunning.value = true
  await nextTick()
  const editor = purchaseIngredientEditor.value
  const opened = adding ? editor?.openAddIngredient(seed, ingredient) : editor?.openEditIngredient(ingredient, seed)
  if (!opened) {
    purchaseEditorRunning.value = false
    editingPurchaseItem.value = null
    purchaseActionError.value = "The ingredient form could not be opened. Please try again."
  }
}

function onPurchasedIngredientSaveStarted(ingredient) {
  const target = editingPurchaseItem.value
  if (!target || viewedOrder.value?.id !== target.orderId) return
  ingredientSaveIntent.value = JSON.parse(JSON.stringify({ target, ingredient }))
  persistPurchaseView()
}

function onPurchasedIngredientSaveFailed() {
  ingredientSaveIntent.value = null
  persistPurchaseView()
}

async function resumePurchaseIngredientSave() {
  const intent = ingredientSaveIntent.value
  if (!intent) return
  const ingredient = findPurchaseIngredient({ ingredientId: intent.ingredient?.id, ingredientKey: intent.ingredient?.key }, catalogueIndex.value, intent.ingredient?.supplier)
  if (!ingredient || !Object.keys(intent.ingredient).every(key => purchaseEditValuesEqual(ingredient[key], intent.ingredient[key]))) {
    ingredientSaveIntent.value = null
    purchaseActionError.value = "The interrupted ingredient save could not be confirmed. Your order edits have been retained; check the ingredient before trying again."
    persistPurchaseView()
    return
  }
  editingPurchaseItem.value = intent.target
  await onPurchasedIngredientCreated(ingredient)
  editingPurchaseItem.value = null
}

async function onPurchasedIngredientCreated(ingredient) {
  const target = editingPurchaseItem.value || ingredientSaveIntent.value?.target
  addSavedIngredient(ingredient)
  if (!target) return
  ingredientSaveIntent.value = null
  if (viewedOrder.value?.id !== target.orderId || !pastOrderItems.value.some(item => item._rowId === target.rowId)) {
    purchaseActionError.value = "Ingredient saved, but its order row could not be found. Reopen the order to review the ingredient match."
    persistPurchaseView()
    return
  }
  if (purchaseSupplierKey(ingredient.supplier) !== purchaseSupplierKey(pastFinancial.value.supplier)) {
    purchaseActionError.value = "Ingredient saved for a different supplier. This order still needs its own supplier's ingredient."
    persistPurchaseView()
    return
  }
  // Copy the saved name and stable reference immediately, including prefilled adds.
  // The order's purchase price, quantity and other row edits stay in the draft.
  pastItemsDraft.value = pastOrderItems.value.map(item => item._rowId === target.rowId
    ? { ...linkPurchaseIngredient(item, ingredient, pastFinancial.value.supplier), _referenceConfirmed: true } : item)
  pastAicisCategoryEdits.value = {}; pastIngredientMatchEdits.value = {}
  if (target.deferLink) {
    stayInPastOrder(target.orderId)
    showSavedNotice('Ingredient saved.')
    return
  }
  pendingPurchaseLink.value = { ...target, ingredient, expectedItem: JSON.parse(JSON.stringify(viewedOrder.value.items[target.itemIndex])) }
  stayInPastOrder(target.orderId)
  await updatePurchaseIngredientLink()
}

async function onPurchasedIngredientUpdated({ updated }) {
  await onPurchasedIngredientCreated(updated)
}

function onPurchaseIngredientEditorClosed() {
  const orderId = editingPurchaseItem.value?.orderId
  purchaseEditorRunning.value = false
  editingPurchaseItem.value = null
  if (orderId) stayInPastOrder(orderId)
}

function dismissPurchaseActionError() {
  if (linkSaving.value) return
  purchaseActionError.value = ""
  pendingPurchaseLink.value = null
}

async function updatePurchaseIngredientLink() {
  const pending = pendingPurchaseLink.value
  if (!pending || linkSaving.value || pastOrderSaving.value) return
  const action = pending.action === "updated" ? "updated" : "added"
  const order = orders.value.find(order => order.id === pending.orderId)
  if (!order?.items?.[pending.itemIndex]) {
    purchaseActionError.value = `Ingredient ${action}, but the order item could not be found.`
    return
  }
  if (purchaseSupplierKey(pending.ingredient.supplier) !== purchaseSupplierKey(order.supplier)) {
    pendingPurchaseLink.value = null
    purchaseActionError.value = "This ingredient was saved for a different supplier. This order still needs its own supplier's ingredient."
    return
  }
  const stock = findPurchaseIngredient({ ingredientId: pending.ingredient.id, ingredientKey: pending.ingredient.key }, catalogueIndex.value, order.supplier)
  const ingredient = { ...stock, ...pending.ingredient, name: pending.ingredient.name || stock?.name }
  const updated = {
    ...order,
    items: order.items.map((item, index) => index === pending.itemIndex ? linkPurchaseIngredient(item, ingredient, order.supplier) : item)
  }
  linkSaving.value = true
  try {
    let localOrders = []
    try { localOrders = readLocal(ORDERS_KEY) || [] } catch (error) { if (ordersLocal.value) throw error }
    if (!Array.isArray(localOrders)) throw new Error("Saved order data is invalid. Existing data has been retained.")
    let saved
    if (localOrders.some(item => item.id === order.id)) {
      const latest = localOrders.find(item => item.id === order.id)
      const current = latest.items?.[pending.itemIndex]
      if (purchaseSupplierKey(latest.supplier) !== purchaseSupplierKey(ingredient.supplier)) throw new Error("The order supplier changed in another window. Reopen the order before linking its ingredient.")
      if (!current || pending.expectedItem && !purchaseEditValuesEqual(current, pending.expectedItem) &&
        !purchaseEditValuesEqual(current, linkPurchaseIngredient(pending.expectedItem, ingredient, latest.supplier))) {
        throw new Error("This order item changed in another window. Reopen the order before linking its ingredient.")
      }
      saved = { ...latest, items: latest.items.map((item, index) => index === pending.itemIndex ? linkPurchaseIngredient(item, ingredient, latest.supplier) : item) }
      writeLocal(ORDERS_KEY, localOrders.map(item => item.id === order.id ? saved : item))
    } else {
      try {
        const result = await $fetch("/api/purchases/ingredient", { method: "PATCH", body: {
          orderId: order.id, itemIndex: pending.itemIndex,
          ingredientId: pending.ingredient.id ?? null, ingredientKey: pending.ingredient.key ?? null,
          expectedItem: pending.expectedItem
        } })
        if (isStaticDocument(result)) throw Object.assign(new Error("Order updates are unavailable on this host."), { statusCode: 405 })
        const row = result?.order?.items?.[pending.itemIndex]
        const expected = updated.items[pending.itemIndex]
        if (result?.ok !== true || result.order?.id !== order.id || !row ||
          String(row.ingredientId ?? '') !== String(expected.ingredientId ?? '') ||
          String(row.ingredientKey ?? '') !== String(expected.ingredientKey ?? '') ||
          ingredient.name && row.ingredient !== expected.ingredient || row.ingredientMatchDismissed === true) throw new Error("The order update was not confirmed.")
        saved = result.order
      } catch (error) {
        if (!canUseBrowser(error)) throw error
        writeLocal(ORDERS_KEY, [...localOrders, updated])
        ordersLocal.value = true
        saved = updated
      }
    }
    orders.value = orders.value.map(item => item.id === saved.id ? saved : item)
    const savedItem = saved.items[pending.itemIndex]
    pastItemsDraft.value = pastOrderItems.value.map(item => (pending.rowId ? item._rowId === pending.rowId : item._sourceIndex === pending.itemIndex)
      ? { ...item, ingredient: savedItem.ingredient, supplier: savedItem.supplier, ingredientId: savedItem.ingredientId, ingredientKey: savedItem.ingredientKey, ingredientMatchDismissed: false, _referenceConfirmed: true } : item)
    stayInPastOrder(saved.id, true)
    pendingPurchaseLink.value = null
    purchaseActionError.value = ""
    showSavedNotice("Ingredient saved.")
  } catch (error) {
    purchaseActionError.value = `Ingredient ${action}, but the order could not be updated. ` + errorMessage(error)
  } finally { linkSaving.value = false }
}

async function loadAicisInventory() {
  if (hideAustralianRegulatoryData.value || aicisListedCas.value || aicisInventoryLoading.value) return
  aicisInventoryLoading.value = true
  aicisInventoryError.value = ""
  try {
    const result = await $fetch("/api/aicis-cas")
    if (disposed) return
    if (!Array.isArray(result?.casNumbers) || result.casNumbers.some(cas => !cas || normaliseAicisCas(cas) !== cas)) throw new Error("Invalid AICIS inventory response.")
    aicisListedCas.value = new Set(result.casNumbers)
  } catch {
    if (!disposed) aicisInventoryError.value = "The AICIS inventory could not be loaded. Retry to calculate this summary."
  } finally {
    if (!disposed) aicisInventoryLoading.value = false
  }
}

onMounted(async () => {
  let savedView
  try { savedView = JSON.parse(window.sessionStorage.getItem(VIEW_KEY) || "null") } catch { /* A damaged view preference must not prevent loading orders. */ }
  refreshDashboardDate()
  void loadAicisInventory()
  try { await loadCatalogue() } catch (error) { loadError.value = "The ingredients list could not be loaded. " + errorMessage(error) }
  if (disposed) return
  orderId.value = newOrderId()
  purchaseDate.value = today()
  let localSuppliers, localOrders, draft
  try {
    localSuppliers = readLocal(SUPPLIERS_KEY)
    if (localSuppliers && (!Array.isArray(localSuppliers) || localSuppliers.some(s => !s || supplierErrors(s).length))) throw new Error("Saved supplier data is invalid.")
  } catch (error) { localSuppliers = null; loadError.value = `${errorMessage(error)} Existing browser data has been retained.`; suppliersWritable.value = false }
  try {
    localOrders = readLocal(ORDERS_KEY)
    if (localOrders && (!Array.isArray(localOrders) || localOrders.some(o => !o || purchaseErrors(o).length))) throw new Error("Saved order data is invalid.")
  } catch (error) { localOrders = null; loadError.value = `${errorMessage(error)} Existing browser data has been retained.`; ordersWritable.value = false }
  try { draft = readLocal(DRAFT_KEY) } catch { /* A damaged draft must not prevent loading saved orders. */ }
  if (savedView?.activeTab === 'new' && Array.isArray(savedView.newOrderDraft?.items)) draft = savedView.newOrderDraft
  const results = await Promise.allSettled([$fetch("/api/suppliers"), $fetch("/api/purchases")])
  if (disposed) return
  const [supplierResult, orderResult] = results
  if (localSuppliers) { suppliers.value = localSuppliers.map(normaliseSupplier); suppliersLocal.value = true }
  else if (supplierResult.status === "fulfilled" && Array.isArray(supplierResult.value.suppliers) && !supplierResult.value.suppliers.some(s => supplierErrors(s).length)) suppliers.value = supplierResult.value.suppliers.map(normaliseSupplier)
  else if (supplierResult.status === "fulfilled" && isStaticDocument(supplierResult.value)) suppliersLocal.value = true
  else if (supplierResult.status === "rejected" && canUseBrowser(supplierResult.reason)) suppliersLocal.value = true
  else { suppliersWritable.value = false; loadError.value = supplierResult.status === "rejected" ? errorMessage(supplierResult.reason) : "Suppliers could not be loaded." }
  if (orderResult.status === "fulfilled" && Array.isArray(orderResult.value.orders) && !orderResult.value.orders.some(o => purchaseErrors(o).length)) orders.value = orderResult.value.orders
  else if (orderResult.status === "fulfilled" && isStaticDocument(orderResult.value)) ordersLocal.value = true
  else if (orderResult.status === "rejected" && canUseBrowser(orderResult.reason)) ordersLocal.value = true
  else { ordersWritable.value = false; loadError.value = orderResult.status === "rejected" ? errorMessage(orderResult.reason) : "Orders could not be loaded." }
  if (localOrders) { orders.value = [...new Map([...orders.value, ...localOrders].map(order => [order.id, order])).values()]; ordersLocal.value = true }
  if (draft && typeof draft === "object" && Array.isArray(draft.items)) {
    if (draft.supplierId !== null && draft.supplierId !== undefined && suppliers.value.some(s => Number(s.id) === Number(draft.supplierId))) selectSupplier(draft.supplierId)
    country.value = PURCHASE_COUNTRIES.some(c => c.value === draft.country) ? draft.country : country.value
    currency.value = PURCHASE_CURRENCIES.includes(draft.currency) ? draft.currency : currency.value
    shippingCost.value = draft.shippingCost ?? "0"
    purchaseDate.value = draft.purchaseDate || today()
    conversionRate.value = draft.conversionRate ?? ""
    conversionRateEstimated.value = draft.conversionRateEstimated === true
    if (validPaymentSource(draft.paymentSource)) paymentSource.value = normalisePaymentSource(draft.paymentSource)
    items.value = draft.items.filter(item => item && typeof item === "object")
    orderId.value = /^[a-zA-Z0-9-]{8,80}$/.test(draft.id || "") ? draft.id : newOrderId()
  }
  if (savedView?.activeTab === 'new') {
    activeTab.value = 'new'
    const pending = savedView.pendingSupplierCreate
    if (pending && typeof pending === 'object' && !Array.isArray(pending) && !supplierErrors(pending).length) {
      const { id, ...expected } = normaliseSupplier(pending)
      const matches = suppliers.value.filter(supplier => {
        const { id, ...values } = normaliseSupplier(supplier)
        return purchaseEditValuesEqual(values, expected)
      })
      if (matches.length === 1) selectSupplier(matches[0].id)
    }
  }
  if (savedView?.activeTab === "past") {
    // Ingredient writes can reload the page after their link has been saved.
    // Restore the working view independently of whether any link needs retrying.
    activeTab.value = "past"
    const resumeOrder = orders.value.find(order => order.id === savedView.orderId) || null
    viewedOrder.value = resumeOrder
    if (resumeOrder) restorePastOrderDraft(savedView.pastDraft, resumeOrder)
    const intent = savedView.ingredientSaveIntent
    if (resumeOrder && intent?.target?.orderId === resumeOrder.id && Number.isSafeInteger(intent.target.itemIndex) && intent.target.itemIndex >= 0 &&
      typeof intent.target.rowId === 'string' && pastOrderItems.value.some(item => item._rowId === intent.target.rowId) &&
      intent.ingredient && typeof intent.ingredient === 'object' && (intent.ingredient.id != null || intent.ingredient.key)) {
      ingredientSaveIntent.value = intent
    }
    const pending = savedView.pendingLink
    if (resumeOrder && pending?.orderId === resumeOrder.id && Number.isSafeInteger(pending.itemIndex) && pending.itemIndex >= 0 && resumeOrder.items[pending.itemIndex] && pending.ingredient && (pending.ingredient.id != null || pending.ingredient.key)) {
      pendingPurchaseLink.value = pending
    }
  }
  mounted = true
  isLoading.value = false
  persistPurchaseView()
  window.addEventListener("pagehide", persistPurchaseView)
  window.addEventListener("focus", refreshDashboardDate)
  try { window.sessionStorage.removeItem("ingredientOrganiser.purchases.newIngredients.v1") } catch { /* Retired automatic prompts are no longer used. */ }
  restoreSavedNotice()
  if (pendingPurchaseLink.value) await updatePurchaseIngredientLink()
  else if (ingredientSaveIntent.value) await resumePurchaseIngredientSave()
})
watch([activeTab, () => viewedOrder.value?.id, pendingPurchaseLink], persistPurchaseView, { flush: "sync" })
watch(activeTab, tab => { if (tab === "dashboard") refreshDashboardDate() })
watch(hideAustralianRegulatoryData, hidden => {
  if (hidden && pastOrderSortKey.value === 'aicis') { pastOrderSortKey.value = 'purchaseDate'; pastOrderSortDescending.value = true }
  if (!hidden) void loadAicisInventory()
})
watch([graphYearMode, () => currentGraphPeriod.value.startYear], () => { graphYearOffset.value = 0 }, { flush: "sync" })
watch(() => currentAicisPeriod.value.startYear, () => { aicisYearOffset.value = 0 }, { flush: "sync" })
watch(() => viewedOrder.value?.id, () => resetPastOrderEdits(viewedOrder.value), { flush: "sync" })
watch(orderDraft, () => {
  if (!mounted || isLoading.value) return
  clearTimeout(draftTimer)
  draftTimer = setTimeout(() => { try { writeLocal(DRAFT_KEY, orderDraft.value) } catch { /* The explicit Save action reports storage errors. */ } }, 300)
}, { deep: true })
onBeforeUnmount(() => {
  persistPurchaseView()
  window.removeEventListener("pagehide", persistPurchaseView)
  window.removeEventListener("focus", refreshDashboardDate)
  clearTimeout(noticeTimer)
  clearTimeout(draftTimer)
  stopSavedNotice()
  if (mounted) { try { writeLocal(DRAFT_KEY, orderDraft.value) } catch { /* Storage may be disabled. */ } }
  mounted = false
  disposed = true
})
</script>

<style scoped>
.past-order-financial { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
@media (max-width: 959px) { .past-order-financial { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 599px) { .past-order-financial { grid-template-columns: 1fr; } }

.purchases-page { padding: 16px; }
.purchases-dashboard { display: flex; min-height: calc(100dvh - var(--v-layout-top, 64px) - var(--v-layout-bottom, 48px) - 32px); overflow: hidden; border: 1px solid rgba(var(--v-theme-on-surface), 0.1); }
.purchases-sidebar { flex: 0 0 156px; padding-top: 18px; background: rgb(var(--v-theme-primary)); border-right: 1px solid rgba(var(--v-theme-on-surface), 0.1); }
.purchases-tabs { width: 100%; }
.purchase-tab { width: 100%; justify-content: flex-end; padding-inline: 20px; font-size: 0.78rem; letter-spacing: 0.055em; border-radius: 0; }
.purchases-content { flex: 1 1 auto; min-width: 0; padding: 24px; }
.purchase-heading { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 12px; margin-bottom: 24px; }
.purchase-heading h1 { font-size: 1.2rem; font-weight: 600; letter-spacing: 0.07em; }
.supplier-fields { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-start; padding-bottom: 24px; border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.12); }
.supplier-id { flex: 0 0 68px; }
.supplier-select { flex: 1 1 175px; min-width: 170px; }
.country-select { flex: 1 1 200px; min-width: 185px; }
.currency-select { flex: 0 1 145px; min-width: 130px; }
.new-supplier-button { align-self: flex-start; min-height: 40px; }
.supplier-save { display: flex; flex-direction: column; align-items: flex-start; gap: 3px; }
.supplier-save span { opacity: 0.7; white-space: nowrap; }
.order-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; margin: 24px 0 18px; max-width: 600px; }
.order-table-heading { display: flex; align-items: baseline; gap: 12px; margin-bottom: 12px; }
.order-table-heading h2 { font-size: 0.95rem; font-weight: 600; }
.order-table-heading span { font-size: 0.75rem; opacity: 0.65; }
.order-table-fieldset { border: 0; min-width: 0; padding: 0; }
.purchase-order-total { padding-top: 22px; }
.order-total-line { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 12px 24px; }
.order-total-line > .total-label { padding-top: 8px; }
.order-conversion-fields { display: flex; align-items: flex-start; gap: 8px; min-width: 0; }
.conversion-rate-field { flex: 0 0 170px; width: 170px; }
.conversion-estimated :deep(.v-label) { font-size: 0.75rem; }
.conversion-estimated :deep(.v-selection-control) { min-height: 40px; }
.new-order-actions { display: flex; justify-content: flex-start; margin-top: 20px; }
.total-label { font-size: 1rem; }
.total-label strong { margin-left: 6px; font-variant-numeric: tabular-nums; }
.total-details { margin-top: 5px; opacity: 0.7; }
.order-payment-source { width: 260px; max-width: 100%; margin-top: 16px; }
.order-guidance { margin-top: 14px; opacity: 0.7; }
.purchase-save-button.v-btn--disabled { opacity: 0.26; }
.purchase-save-button.v-btn--disabled :deep(.v-btn__overlay) { opacity: 0; }
.purchase-notice { cursor: pointer; }
.purchase-save-toast { position: fixed; top: 50%; left: 50%; transform: translate(-50%, -50%); z-index: 3000; max-width: calc(100vw - 32px); padding: 12px 20px; border-radius: 6px; font-size: .875rem; text-align: center; box-shadow: 0 4px 20px #0003; pointer-events: none; }
.purchase-save-toast-enter-active, .purchase-save-toast-leave-active { transition: opacity .2s ease; }
.purchase-save-toast-enter-from, .purchase-save-toast-leave-to { opacity: 0; }
.new-supplier-fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 16px; }
.aicis-summary-card { width: 100%; min-width: 0; margin-bottom: 20px; border: 1px solid rgba(var(--v-theme-on-surface), 0.12); border-radius: 4px; }
.aicis-summary-title { padding: 14px 16px 8px; font-size: 1rem; font-weight: 600; }
.dashboard-graph-toolbar { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; margin-bottom: 12px; }
.graph-year-toggle :deep(.v-btn) { text-transform: none; letter-spacing: normal; }
.period-navigation { display: none; align-items: center; gap: 2px; }
.dashboard-graph-toolbar .period-navigation { margin-left: auto; }
.aicis-summary-heading { display: flex; justify-content: space-between; align-items: center; padding-right: 12px; }
.aicis-period-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
.aicis-period-panel { min-width: 0; }
.aicis-period-title { margin: 0 0 12px; font-size: 0.85rem; font-weight: 600; }
.aicis-period-grid > .dashboard-period-panel, .past-orders-summary > .dashboard-period-panel { display: none; }
.aicis-period-grid > .dashboard-period-panel.is-comparison { display: block; }
.past-orders-summary > .dashboard-period-panel.is-comparison { display: grid; }
.aicis-summary-scroll { overflow-x: auto; }
.aicis-summary-table { width: 100%; min-width: 360px; border-collapse: collapse; font-size: 0.83rem; color: rgb(var(--v-theme-tableRowText)); }
.aicis-summary-table th, .aicis-summary-table td { padding: 8px 10px; border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.12); text-align: left; }
.aicis-summary-table thead th { background: rgb(var(--v-theme-tableHeader)); color: rgb(var(--v-theme-tableHeaderText)); font-weight: 600; }
.aicis-summary-table tbody th { font-weight: 400; }
.aicis-summary-table .aicis-summary-number { text-align: right; white-space: nowrap; font-variant-numeric: tabular-nums; }
.aicis-summary-note { margin-top: 12px; opacity: 0.7; }
.supplier-dashboard-note { margin: 4px 0 16px; opacity: 0.7; }
.supplier-dashboard-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 260px), 1fr)); gap: 12px; }
.supplier-dashboard-card { min-width: 0; border: 1px solid rgba(var(--v-theme-on-surface), 0.12); border-radius: 4px; }
.supplier-dashboard-title { padding: 14px 16px 8px; font-size: 1rem; font-weight: 600; white-space: normal; overflow-wrap: anywhere; }
.supplier-dashboard-stats { display: grid; gap: 14px; }
.supplier-dashboard-stats > div { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 4px 12px; }
.supplier-dashboard-stats dt { font-size: 0.8rem; opacity: 0.75; }
.supplier-dashboard-stats dd { margin: 0; font-size: 0.9rem; font-weight: 600; font-variant-numeric: tabular-nums; }
.past-orders-summary { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 12px; margin: 0 0 20px; }
.past-orders-summary-item { display: grid; grid-template-columns: minmax(0, 1fr) minmax(220px, 280px); align-items: center; gap: 16px; min-width: 0; padding: 12px; border: 1px solid rgba(var(--v-theme-on-surface), 0.12); border-radius: 4px; background: rgba(var(--v-theme-on-surface), 0.025); }
.past-orders-summary-totals { min-width: 0; }
.past-orders-summary dt { font-size: 0.78rem; opacity: 0.75; }
.past-orders-summary dd { margin: 5px 0 0; font-size: 1.05rem; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
.past-orders-summary .shipping-total-label { margin-top: 12px; }
.past-orders-empty { padding: 80px 20px; text-align: center; opacity: 0.75; }
.past-orders-scroll { overflow-x: auto; }
.past-orders-table { width: 100%; border-collapse: collapse; font-size: 0.83rem; color: rgb(var(--v-theme-tableRowText)); }
.past-orders-table th { background: rgb(var(--v-theme-tableHeader)); color: rgb(var(--v-theme-tableHeaderText)); text-align: left; font-weight: 600; }
.past-orders-table th, .past-orders-table td { padding: 12px; border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.12); white-space: nowrap; }
.past-order-sort-header { cursor: pointer; }
.past-order-sort-button { display: inline-flex; align-items: center; justify-content: flex-start; gap: 6px; width: 100%; min-height: 24px; padding: 0; border: 0; background: transparent; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.past-order-sort-button:focus-visible { outline: 2px solid rgb(var(--v-theme-btnConfirm)); outline-offset: 3px; border-radius: 2px; }
.past-order-sort-idle { opacity: 0.45; }
.past-order-row-number { font-variant-numeric: tabular-nums; }
.past-order-aicis-indicators { display: inline-flex; align-items: center; gap: 5px; vertical-align: middle; }
.past-order-aicis-dot { display: inline-grid; place-items: center; flex: 0 0 18px; width: 18px; height: 18px; border-radius: 50%; background: var(--aicis-dot-color); color: #fff; font-size: 0.65rem; line-height: 1; font-weight: 700; cursor: help; }
.past-order-unmatched-dot { margin-left: 6px; background: #000; vertical-align: middle; }
.purchase-override-table { min-width: 1050px; }
.purchase-override-table th, .purchase-override-table td { padding: 6px 8px; }
.purchase-override-table td:first-child, .purchase-override-table td:nth-child(3) { white-space: normal; overflow-wrap: anywhere; }
.purchase-override-table .purchase-match-number { text-align: right; font-variant-numeric: tabular-nums; }
.purchase-match-current-row { background: rgba(var(--v-theme-save), .08); }
.order-view-details { display: flex; flex-wrap: wrap; gap: 12px 24px; margin: 4px 0 20px; }
.past-order-date, .past-order-delivery, .past-order-payment, .past-order-shipping { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 12px; max-width: 440px; }
.purchase-date-field, .delivery-date-field, .payment-source-field, .shipping-company-field { flex: 1 1 260px; min-width: 0; }
.purchase-order-actions { flex: 0 0 auto; display: flex; flex-wrap: nowrap; align-items: center; padding: 12px 24px 16px; }
.purchase-order-feedback { flex: 0 0 auto; padding: 0 24px; }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (max-width: 1199px) {
  .past-orders-summary, .aicis-period-grid { grid-template-columns: 1fr; }
  .period-navigation { display: flex; }
  .aicis-period-grid > .dashboard-period-panel.is-comparison, .past-orders-summary > .dashboard-period-panel.is-comparison { display: none; }
  .aicis-period-grid > .dashboard-period-panel.is-selected { display: block; }
  .past-orders-summary > .dashboard-period-panel.is-selected { display: grid; }
}
@media (max-width: 959px) {
  .purchases-page { padding: 12px; }
  .purchases-sidebar { flex-basis: 130px; }
  .purchase-tab { padding-inline: 12px; font-size: 0.72rem; }
  .purchases-content { padding: 20px 16px; }
}
@media (max-width: 599px) {
  .purchases-page { padding: 8px; }
  .purchases-dashboard { flex-direction: column; }
  .purchases-sidebar { flex: none; padding: 0; border-right: 0; border-bottom: 1px solid rgba(var(--v-theme-on-surface), 0.1); }
  .purchases-tabs :deep(.v-slide-group__content) { flex-direction: row; }
  .purchase-tab { width: auto; flex: 1; justify-content: flex-end; }
  .purchases-content { padding: 20px 12px; }
  .purchase-heading { margin-bottom: 20px; }
  .order-fields { grid-template-columns: 1fr; gap: 0; margin-top: 20px; }
  .new-supplier-fields { grid-template-columns: 1fr; }
  .past-orders-summary { grid-template-columns: 1fr; }
  .past-orders-summary-item { grid-template-columns: 1fr; }
  .past-orders-summary-item > :deep(.annual-purchase-chart) { width: 100%; max-width: 280px; }
}
</style>
