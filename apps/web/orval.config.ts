import { defineConfig } from 'orval'

export default defineConfig({
  calendar: {
    input: '../../tsp-output/@typespec/openapi3/openapi.yaml',
    output: {
      target: './src/generated/api.ts',
      client: 'fetch',
      mode: 'single',
    },
  },
})
