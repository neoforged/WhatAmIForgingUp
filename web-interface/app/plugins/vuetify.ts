import '@mdi/font/css/materialdesignicons.css'

import 'vuetify/styles'
import { createVuetify } from 'vuetify'

export default defineNuxtPlugin((app) => {
  const vuetify = createVuetify({
    theme: {
      defaultTheme: 'dark',
      themes: {
        dark: {
          dark: true,
          colors: {
            background: '#0f1113',
            surface: '#17191c',
            primary: '#8bc34a'
          }
        }
      }
    }
  })
  app.vueApp.use(vuetify)
})
