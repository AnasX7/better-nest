import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    exclude: [...configDefaults.exclude, 'fixed/**'],
    globals: true,
    environment: 'node',
    testTimeout: 60000,
    hookTimeout: 30000,
  },
})
