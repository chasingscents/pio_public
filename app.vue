<!-- app.vue -->
<template>
  <v-app>
    <GlobalLoader />

    <div class="app-logo-overlay" :class="{ 'app-logo-white': isDarkMode }" aria-hidden="true">
      <img :src="CSLogo" alt="" draggable="false" />
    </div>

    <v-app-bar
      app
      color="primary"
      class="app-bar"
      :class="{ 'app-chrome-hidden': chromeHidden }"
    >
      <v-toolbar-title class="app-title">Ingredient Organiser</v-toolbar-title>

      <div class="app-logo-center" :class="{ 'app-logo-white': isDarkMode }">
        <v-img
          :src="CSLogo"
          alt="CS Logo"
          height="180"
          width="180"
          contain
        />
      </div>

      <v-spacer />

      <div class="desktop-main-nav">
        <v-btn variant="text" to="/" router :color="navButtonColor('/')">Home</v-btn>
        <v-btn
          variant="text"
          to="/ingredient-organiser"
          router
          :color="navButtonColor('/ingredient-organiser')"
        >
          Ingredient Organiser
        </v-btn>
        <v-btn variant="text" to="/purchases" router :color="navButtonColor('/purchases')">
          Purchases
        </v-btn>
        <v-btn variant="text" to="/settings" router :color="navButtonColor('/settings')">
          Settings
        </v-btn>
      </div>

      <v-menu location="bottom end">
        <template #activator="{ props }">
          <v-btn
            v-bind="props"
            class="mobile-main-nav"
            icon="mdi-menu"
            variant="text"
            aria-label="Main navigation"
          />
        </template>

        <v-list density="compact">
          <v-list-item to="/" router :active="route.path === '/'" :color="navButtonColor('/')">
            <v-list-item-title>Home</v-list-item-title>
          </v-list-item>
          <v-list-item
            to="/ingredient-organiser"
            router
            :active="route.path === '/ingredient-organiser'"
            :color="navButtonColor('/ingredient-organiser')"
          >
            <v-list-item-title>Ingredient Organiser</v-list-item-title>
          </v-list-item>
          <v-list-item
            to="/purchases"
            router
            :active="route.path === '/purchases'"
            :color="navButtonColor('/purchases')"
          >
            <v-list-item-title>Purchases</v-list-item-title>
          </v-list-item>
          <v-list-item
            to="/settings"
            router
            :active="route.path === '/settings'"
            :color="navButtonColor('/settings')"
          >
            <v-list-item-title>Settings</v-list-item-title>
          </v-list-item>
        </v-list>
      </v-menu>
    </v-app-bar>

    <v-main class="bg-body">
      <NuxtPage />
    </v-main>

    <v-footer
      :key="isFooterFixed ? 'fixed-footer' : 'flow-footer'"
      :app="isFooterFixed"
      class="footer-bar"
      color="footer"
      height="auto"
    >
      <span class="footer-copyright">©2026 Chasing Scents.</span>
      <div class="footer-content">
        <span class="footer-follow">
          Follow us at <a href="https://instagram.com/chasingscents" class="footer-support-link" target="_blank" rel="noopener noreferrer">instagram.com/chasingscents</a>
        </span>
      </div>
      <div class="footer-right">
        <div class="footer-theme-controls" role="group" aria-label="Color mode">
          <button
            type="button"
            class="footer-theme-button footer-theme-button--light"
            :class="{ 'is-active': footerReady && !isDarkMode }"
            :aria-pressed="footerReady ? !isDarkMode : undefined"
            aria-label="Light mode"
            title="Light mode"
            @click="setColorMode('light')"
          ><span class="footer-theme-swatch" aria-hidden="true" /></button>
          <button
            type="button"
            class="footer-theme-button footer-theme-button--dark"
            :class="{ 'is-active': footerReady && isDarkMode }"
            :aria-pressed="footerReady ? isDarkMode : undefined"
            aria-label="Dark mode"
            title="Dark mode"
            @click="setColorMode('dark')"
          ><span class="footer-theme-swatch" aria-hidden="true" /></button>
        </div>
        <span class="footer-license">MIT Licensed.</span>
      </div>
    </v-footer>

    <ClientOnly>
      <v-dialog
        v-model="riskDialog"
        persistent
        max-width="640"
        scrim="black"
      >
        <v-card>
          <v-card-title class="text-h5 text-center">Before you continue</v-card-title>

          <v-card-text class="text-body-1">
            <p class="mb-3">
              This website and its tools are provided for convenience only. Any calculations,
              regulatory summaries, ingredient information, or other outputs may contain errors,
              omissions, or outdated information.
            </p>

            <p class="mb-0">
              You are responsible for independently checking all results, complying with any
              applicable laws, standards, and safety requirements, and deciding whether the
              information is suitable for your use. By continuing, you agree that you use this
              website at your own risk and responsibility.
            </p>
          </v-card-text>

          <v-card-actions class="risk-dialog-actions">
            <v-spacer />
            <v-btn color="btnImportant" variant="flat" @click="acceptRiskNotice" centered>
              I Agree
            </v-btn>
            <v-spacer></v-spacer>
          </v-card-actions>
        </v-card>
      </v-dialog>
    </ClientOnly>
  </v-app>
</template>

<script setup>
import GlobalLoader from "~/components/GlobalLoader.vue"
import { computed, onBeforeUnmount, onMounted, ref } from "vue"
import { useDisplay, useTheme } from "vuetify"
import CSLogo from "~/assets/img/CSLogo Transparent.svg?url";

const route = useRoute()
const { mdAndUp } = useDisplay()
const theme = useTheme()
const isDarkMode = computed(() => theme.global.current.value.dark)
const footerReady = ref(false)
const isFooterFixed = computed(() => footerReady.value && mdAndUp.value)
const chromeHidden = ref(false)
const riskDialog = ref(false)
const RISK_NOTICE_SESSION_KEY = "ingredientOrganiser.riskNoticeAccepted"

function setColorMode(mode) {
  theme.change(mode)
}

function navButtonColor(path) {
  return route.path === path ? "btnActive" : undefined
}

function acceptRiskNotice() {
  riskDialog.value = false

  if (typeof window === "undefined") return
  window.sessionStorage.setItem(RISK_NOTICE_SESSION_KEY, "true")
}

function checkRiskNotice() {
  if (typeof window === "undefined") return
  riskDialog.value = window.sessionStorage.getItem(RISK_NOTICE_SESSION_KEY) !== "true"
}

function onWindowScroll() {
  if (typeof window === "undefined") return
  chromeHidden.value = window.scrollY > 8
}

onMounted(() => {
  footerReady.value = true
  if (typeof window === "undefined") return
  window.addEventListener("scroll", onWindowScroll, { passive: true })
  onWindowScroll()
  checkRiskNotice()
})

onBeforeUnmount(() => {
  if (typeof window === "undefined") return
  window.removeEventListener("scroll", onWindowScroll)
})
</script>

<style scoped>
.app-logo-overlay {
  position: fixed;
  inset: 0;
  z-index: 1999;
  display: grid;
  place-items: center;
  opacity: 0.01;
  pointer-events: none;
  user-select: none;
}

.app-logo-overlay img {
  display: block;
  width: min(80vw, 1200px);
  max-height: 60dvh;
  object-fit: contain;
}

.app-logo-white :deep(img) {
  filter: brightness(0) invert(1);
}

.app-bar {
  position: relative;
  transition: transform 180ms ease, opacity 180ms ease;
}

.app-title {
  flex: 0 0 auto;
}

.app-logo-center {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  pointer-events: none;
  z-index: 2;
}

.desktop-main-nav {
  display: flex;
  align-items: center;
}

.mobile-main-nav {
  display: none;
}

.footer-bar {
  flex: 0 0 auto;
  font-size: 0.75rem;
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: 6px 16px;
  min-height: 34px;
  padding: 6px 16px;
}

.footer-content {
  min-width: 0;
  grid-column: 1;
  grid-row: 1;
  justify-self: start;
  text-align: left;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 16px;
}

.footer-follow, .footer-support-link {
  color: #fff;
}

.footer-follow { overflow-wrap: anywhere; }

.footer-support-link {
  text-decoration: underline;
}

.footer-right {
  grid-column: 3;
  grid-row: 1;
  justify-self: end;
  display: flex;
  align-items: center;
  gap: 12px;
  white-space: nowrap;
}

.footer-theme-controls {
  display: flex;
  align-items: center;
  gap: 4px;
}

.footer-theme-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 26px;
  height: 26px;
  border: 0;
  border-radius: 50%;
  padding: 0;
  background: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
}

.footer-theme-swatch {
  width: 14px;
  height: 14px;
  border: 1px solid #fff;
  border-radius: 50%;
  background: #fff;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 25%);
}

.footer-theme-button--dark .footer-theme-swatch {
  background: #000;
}

.footer-theme-button.is-active .footer-theme-swatch {
  outline: 1px solid currentColor;
  outline-offset: 3px;
}

.footer-theme-button:focus-visible {
  outline: 2px solid currentColor;
  outline-offset: 3px;
}

.footer-copyright {
  grid-column: 2;
  grid-row: 1;
  justify-self: center;
  text-align: center;
}

@media (width < 960px) {
  .footer-bar {
    position: static;
    width: 100%;
    margin-top: auto;
    grid-template-columns: minmax(0, 1fr) auto;
  }

  .footer-copyright {
    grid-column: 1 / -1;
    grid-row: 1;
  }

  .footer-content {
    grid-column: 1;
    grid-row: 2;
  }

  .footer-right {
    grid-column: 2;
    grid-row: 2;
  }

}

@media (width < 600px) {
  .footer-content {
    grid-column: 1 / -1;
  }

  .footer-right {
    grid-column: 1 / -1;
    grid-row: 3;
  }
}

@media (width < 1400px) {
  .app-title,
  .desktop-main-nav { display: none; }
  .mobile-main-nav { display: inline-flex; }
}

@media (max-width: 760px) {
  .app-bar.app-chrome-hidden {
    transform: translateY(-110%);
    opacity: 0;
    pointer-events: none;
  }
}

.risk-dialog-actions {
  padding-inline: 16px;
  padding-bottom: 16px;
}

</style>

<style>
.modal-actions-split {
  justify-content: flex-start;
  flex-shrink: 0;
  gap: 8px;
  padding: 8px 16px 14px;
}

.modal-actions-split .v-btn.v-btn--disabled {
  opacity: 0.26 !important;
}

</style>
