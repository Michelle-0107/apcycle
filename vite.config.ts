import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

export function resolveDataMode(raw: string | undefined): 'mock' | 'api' {
  if (raw === undefined || raw === '' || raw === 'mock') return 'mock'
  if (raw === 'api') return 'api'
  throw new Error(`Invalid VITE_DATA_MODE "${raw}". Expected "mock" or "api".`)
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, 'VITE_')
  const dataMode = resolveDataMode(process.env.VITE_DATA_MODE ?? env.VITE_DATA_MODE)

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: [
        ...(dataMode === 'api'
          ? [
              {
                find: /^(?:@\/services\/runtime|\.\.?\/(?:services\/)?runtime)$/,
                replacement: path.resolve(import.meta.dirname, './src/services/runtime.api.ts'),
              },
            ]
          : []),
        {
          find: '@',
          replacement: path.resolve(import.meta.dirname, './src'),
        },
      ],
    },
  }
})
