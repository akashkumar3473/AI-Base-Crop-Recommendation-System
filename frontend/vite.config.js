import { readFileSync, readdirSync } from 'node:fs'
import { copyFile, mkdir } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const require = createRequire(import.meta.url)

function soilCardAssets() {
  const files = new Map(['eng', 'hin'].map((language) => [
    `soil-card/ocr/${language}.traineddata.gz`,
    require.resolve(`@tesseract.js-data/${language}/4.0.0_best_int/${language}.traineddata.gz`),
  ]))
  const pdfDirectory = dirname(require.resolve('pdfjs-dist/package.json'))
  for (const directory of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
    const source = join(pdfDirectory, directory)
    for (const entry of readdirSync(source, { withFileTypes: true })) {
      if (entry.isFile() && !entry.name.toLowerCase().includes('quickjs')) {
        files.set(`soil-card/pdf/${directory}/${entry.name}`, join(source, entry.name))
      }
    }
  }

  return {
    name: 'soil-card-assets',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        const prefix = server.config.base
        const pathname = request.url?.split('?')[0] ?? ''
        const asset = pathname.startsWith(prefix) && files.get(pathname.slice(prefix.length))
        if (!asset) return next()
        response.setHeader('Content-Type', asset.endsWith('.wasm') ? 'application/wasm' : 'application/octet-stream')
        response.end(readFileSync(asset))
      })
    },
    async writeBundle({ dir }) {
      const assets = [...files].map(([fileName, source]) => ({ source, target: join(dir, fileName) }))
      const directories = new Set(assets.map(({ target }) => dirname(target)))
      for (const directory of directories) {
        await mkdir(directory, { recursive: true })
      }
      await Promise.all(assets.map(({ source, target }) => copyFile(source, target)))
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), soilCardAssets()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        secure: false,
      },
      '/predict': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        secure: false,
      }
    }
  }
})
