import { createVuetify } from 'vuetify'
import * as components from 'vuetify/components'
import * as directives from 'vuetify/directives'
import 'vuetify/styles'
import '@mdi/font/css/materialdesignicons.css'
import colors from 'vuetify/util/colors'

export default defineNuxtPlugin((nuxtApp) => {
  const vuetify = createVuetify({
    ssr: true,
    components,
    directives,
    theme: {
      defaultTheme: 'light',
      themes: {
       light: {
          dark: false,
          colors: {
            primary: '#f5f2eb',
            secondary: '#f5f2eb',
            disabled: colors.grey.darken2,
            body: colors.grey.lighten3,
            card: '#FFFFFF',
            footer: '#8B8C8A',
            footerLink: '#0645ad',
            save: colors.blue.darken2,
            loading: colors.blue.darken2,
            allergen: '#685ca3',
            bgAccent: colors.lime.lighten5,
            bgHeader: colors.grey.lighten2,
            tableHeader: colors.grey.lighten4,
            tableHeaderText: '#000000',
            tableRowText: '#000000',
            ifraAllergen: '#ffe5e5',
            bgPrimary: colors.lime.lighten1,
            bgSubtle: '#E0E1D2',
            btnAdd: '#7E7D73',
            btnActive: '#474A13',
            btnConfirm: '#33C0CA',
            btnDelete: colors.red.darken4,
            btnEdit: colors.grey.darken4,
            btnImportant: '#ca3d33',
            btnImport: colors.grey.lighten4,
            btnSave: '#e7fbf9',
            btnSubtle: colors.grey.lighten4,
            caution: colors.yellow.lighten4,
            incomplete: '#FFF0CC',
            'on-incomplete': '#332600',
            warning: colors.red.lighten4
          },
        },
        dark: {
          dark: true,
          colors: {
            background: '#171814',
            surface: '#24251f',
            'on-background': '#f5f2eb',
            'on-surface': '#f5f2eb',
            primary: '#292a24',
            secondary: '#292a24',
            disabled: colors.grey.darken2,
            body: '#171814',
            card: '#24251f',
            footer: '#34362f',
            footerLink: colors.blue.lighten3,
            save: colors.blue.lighten2,
            loading: colors.blue.lighten2,
            allergen: '#b8a9ef',
            bgAccent: '#2f3421',
            bgHeader: '#3c3f34',
            tableHeader: '#24251f',
            tableHeaderText: '#f5f2eb',
            tableRowText: '#f5f2eb',
            ifraAllergen: '#4a2626',
            bgPrimary: '#606a2d',
            bgSubtle: '#37392e',
            btnAdd: '#aaa998',
            btnActive: '#d4df89',
            btnConfirm: '#33C0CA',
            btnDelete: colors.red.lighten2,
            btnEdit: colors.grey.lighten2,
            btnImportant: '#e06e64',
            btnImport: colors.grey.darken3,
            btnSave: '#294f4a',
            btnSubtle: colors.grey.darken3,
            caution: '#514822',
            incomplete: '#4F4023',
            'on-incomplete': '#FFF0CC',
            warning: '#573331'
          },
        },
      }
    },
  })

  nuxtApp.vueApp.use(vuetify)
})
