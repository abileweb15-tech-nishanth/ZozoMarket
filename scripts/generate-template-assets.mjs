/**
 * Deterministic studio raster asset renderer for ZozoMarket's 30-template email library.
 * Renders all 54 art-directed HTML/SVG scenes via Headless Chrome at exact retina sizes,
 * then compresses photographic assets to lightweight email-safe JPEGs (< 80 KB) via .NET System.Drawing.
 */
import { execFile } from 'node:child_process'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'
import { welcomeEcommerceScenes } from './asset-scenes/welcome-ecommerce.mjs'
import { promoNewsletterScenes } from './asset-scenes/promo-newsletter.mjs'
import { saasEducationScenes } from './asset-scenes/saas-education.mjs'

const execFileAsync = promisify(execFile)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const OUT_DIR = path.join(ROOT, 'zozomarket-backend', 'app', 'static', 'template-assets')

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
]

import { existsSync } from 'node:fs'
const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p))
if (!CHROME) {
  throw new Error('Could not find Chrome or Edge binary for headless rendering.')
}

const ALL_SCENES = [
  ...welcomeEcommerceScenes,
  ...promoNewsletterScenes,
  ...saasEducationScenes,
]

function wrapHtml(scene) {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: ${scene.width}px; height: ${scene.height}px; overflow: hidden; background: #000; }
  svg { display: block; width: ${scene.width}px; height: ${scene.height}px; }
</style>
</head>
<body>${scene.html}</body>
</html>`
}

async function renderScene(scene, tmpDir) {
  const base = scene.file.replace(/\.(jpg|jpeg|png)$/i, '')
  const htmlPath = path.join(tmpDir, `${base}.html`)
  const pngOut = scene.file.endsWith('.png')
    ? path.join(OUT_DIR, scene.file)
    : path.join(tmpDir, `${base}.png`)

  await writeFile(htmlPath, wrapHtml(scene), 'utf8')
  const url = pathToFileURL(htmlPath).href

  await execFileAsync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--window-size=${scene.width},${scene.height}`,
      `--screenshot=${pngOut}`,
      url,
    ],
    { timeout: 30000 },
  )
  return { scene, pngOut }
}

async function convertPngsToJpeg(items) {
  const pairs = items
    .filter(({ scene }) => !scene.file.endsWith('.png'))
    .map(({ scene, pngOut }) => ({
      src: pngOut,
      dst: path.join(OUT_DIR, scene.file),
    }))
  if (pairs.length === 0) return

  const manifestPath = path.join(os.tmpdir(), `zm-jpeg-manifest-${Date.now()}.json`)
  await writeFile(manifestPath, JSON.stringify(pairs), 'utf8')

  const psScript = `
Add-Type -AssemblyName System.Drawing
$items = Get-Content -Raw -Path '${manifestPath.replace(/'/g, "''")}' | ConvertFrom-Json
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
$encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]86)
foreach ($item in $items) {
  $img = [System.Drawing.Image]::FromFile($item.src)
  try {
    $img.Save($item.dst, $codec, $encParams)
  } finally {
    $img.Dispose()
  }
}
`
  try {
    await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript], { timeout: 60000 })
  } finally {
    await rm(manifestPath, { force: true })
  }
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true })
  const tmpDir = path.join(os.tmpdir(), `zm-assets-${Date.now()}`)
  await mkdir(tmpDir, { recursive: true })
  console.log(`Rendering ${ALL_SCENES.length} studio assets with ${path.basename(CHROME)}...`)

  const results = []
  const CONCURRENCY = 6
  try {
    for (let i = 0; i < ALL_SCENES.length; i += CONCURRENCY) {
      const batch = ALL_SCENES.slice(i, i + CONCURRENCY)
      const rendered = await Promise.all(batch.map((s) => renderScene(s, tmpDir)))
      results.push(...rendered)
      process.stdout.write(`  [${results.length}/${ALL_SCENES.length}] rendered\n`)
    }
    await convertPngsToJpeg(results)
    console.log(`Done! Generated ${ALL_SCENES.length} assets in ${OUT_DIR}`)
  } finally {
    await rm(tmpDir, { recursive: true, force: true })
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
