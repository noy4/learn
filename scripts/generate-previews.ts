import { spawn } from 'node:child_process'
import { access, mkdir, readdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium } from 'playwright'
import sharp from 'sharp'

const port = 4322
const baseUrl = `http://127.0.0.1:${port}/learn`
const outputDir = new URL('../public/previews/', import.meta.url)
const pagesDir = new URL('../src/pages/', import.meta.url)
const entries = await readdir(pagesDir, { withFileTypes: true })
const force = process.argv.includes('--force')
const pages = (
  await Promise.all(
    entries.map(async (entry) => {
      if (!entry.isDirectory()) return null
      try {
        await access(new URL(`${entry.name}/index.astro`, pagesDir))
        return entry.name
      } catch {
        return null
      }
    }),
  )
).filter((page): page is string => page !== null).sort()

await mkdir(outputDir, { recursive: true })

const targets = [] as string[]
for (const slug of pages) {
  if (force) {
    targets.push(slug)
    continue
  }
  try {
    await access(new URL(`${slug}.webp`, outputDir))
    console.log(`skipped: ${slug}.webp`)
  } catch {
    targets.push(slug)
  }
}

if (targets.length === 0) process.exit(0)

const server = spawn('npx', ['astro', 'dev', '--ignore-lock', '--host', '127.0.0.1', '--port', String(port)], {
  stdio: ['ignore', 'pipe', 'inherit'],
})
server.stdout.on('data', (chunk) => process.stdout.write(chunk))

try {
  await waitForServer(`${baseUrl}/`)
  const browser = await chromium.launch({ headless: true })

  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } })
    for (const slug of targets) {
      const outputPath = new URL(`${slug}.webp`, outputDir)
      await page.goto(`${baseUrl}/${slug}`, { waitUntil: 'networkidle' })
      await page.reload({ waitUntil: 'networkidle' })
      await page.locator('canvas').waitFor({ state: 'visible' })
      await page.waitForTimeout(1500)
      const png = await page.screenshot({ type: 'png' })
      await sharp(png)
        .webp({ quality: 80 })
        .toFile(fileURLToPath(outputPath))
      console.log(`generated: ${slug}.webp`)
    }
  } finally {
    await browser.close()
  }
} finally {
  server.kill('SIGTERM')
}

async function waitForServer(url: string) {
  for (let attempt = 0; attempt < 100; attempt += 1) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch { }
    await sleep(100)
  }
  throw new Error(`Astro server did not start: ${url}`)
}
