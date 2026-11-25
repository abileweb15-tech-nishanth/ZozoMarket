/**
 * Real-design gallery thumbnail generator for ZozoMarket's 30 premium email templates.
 *
 * Pipeline:
 * 1. Loads all 30 StarterLayout definitions directly from `zozomarket-frontend/lib/email-templates/index.ts` via `jiti`.
 * 2. Validates every block & globalStyle through the real FastAPI Pydantic `RenderRequest` schema
 *    and compiles exact table-based email HTML via `app.services.template_service.render_blocks`.
 * 3. Rewrites `/static/template-assets/...` and `/static/social-icons/...` to local `file://` URLs
 *    so Headless Chrome captures pixel-accurate `600x800` screenshots with all images & icons loaded.
 * 4. High-quality bicubic downsamples to `450x600` (exact 3:4 gallery card ratio) JPEG thumbnails
 *    in `zozomarket-frontend/public/template-thumbs/<key>.jpg`.
 */
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT = path.resolve(__dirname, '..')
const FRONTEND = path.join(ROOT, 'zozomarket-frontend')
const BACKEND = path.join(ROOT, 'zozomarket-backend')
const THUMBS_DIR = path.join(FRONTEND, 'public', 'template-thumbs')
const ASSETS_DIR = path.join(BACKEND, 'app', 'static', 'template-assets')
const ICONS_DIR = path.join(BACKEND, 'app', 'static', 'social-icons')
const PYTHON = path.join(BACKEND, '.venv', 'Scripts', 'python.exe')

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
]
const CHROME = CHROME_CANDIDATES.find((p) => existsSync(p))
if (!CHROME) {
  throw new Error('Could not find Chrome or Edge binary for thumbnail capture.')
}

const require = createRequire(import.meta.url)
const { createJiti } = require(path.join(FRONTEND, 'node_modules', 'jiti'))
const jiti = createJiti(import.meta.url, {
  alias: {
    '@': FRONTEND,
  },
})

async function compileViaBackend(payloads, tmpDir) {
  const inputPath = path.join(tmpDir, 'templates-input.json')
  const outputPath = path.join(tmpDir, 'templates-rendered.json')
  await writeFile(inputPath, JSON.stringify(payloads), 'utf8')

  const pyCode = `
import json, sys
from pathlib import Path
from app.schemas.template import RenderRequest
from app.services.template_service import SAMPLE_VARIABLES, render_blocks, render_merge_tags

items = json.loads(Path(${JSON.stringify(inputPath)}).read_text(encoding="utf-8"))
out = []
for item in items:
    req = RenderRequest.model_validate({
        "design": item["design"],
        "preheader": item["preheader"],
        "globalStyle": item["globalStyle"],
    })
    html = render_blocks(
        [b.model_dump() for b in req.design],
        req.preheader,
        global_style=req.global_style.model_dump() if req.global_style else None,
    )
    merged = {**SAMPLE_VARIABLES, "company_name": item["sampleBrand"]}
    html = render_merge_tags(html, merged)
    size_kb = round(len(html.encode("utf-8")) / 1024, 1)
    assert "unsubscribe" in html.lower(), f"Missing unsubscribe in {item['key']}"
    assert size_kb < 95.0, f"Template {item['key']} HTML too large ({size_kb} KB)"
    out.append({"key": item["key"], "html": html, "sizeKb": size_kb})

Path(${JSON.stringify(outputPath)}).write_text(json.dumps(out), encoding="utf-8")
print(f"Compiled & validated {len(out)} templates (max {max(x['sizeKb'] for x in out)} KB)")
`
  const { stdout, stderr } = await execFileAsync(PYTHON, ['-c', pyCode], {
    cwd: BACKEND,
    timeout: 60000,
  })
  if (stdout.trim()) console.log(stdout.trim())
  if (stderr.trim()) console.error(stderr.trim())

  const { readFile } = await import('node:fs/promises')
  return JSON.parse(await readFile(outputPath, 'utf8'))
}

function rewriteStaticUrlsToFile(html) {
  const assetsFileBase = pathToFileURL(ASSETS_DIR).href.replace(/\/+$/, '')
  const iconsFileBase = pathToFileURL(ICONS_DIR).href.replace(/\/+$/, '')
  return html
    .replace(/https?:\/\/[^"']+\/static\/template-assets\//gi, `${assetsFileBase}/`)
    .replace(/https?:\/\/[^"']+\/static\/social-icons\//gi, `${iconsFileBase}/`)
}

async function captureThumb(item, tmpDir) {
  const htmlPath = path.join(tmpDir, `${item.key}.html`)
  const rawPng = path.join(tmpDir, `${item.key}.png`)
  await writeFile(htmlPath, rewriteStaticUrlsToFile(item.html), 'utf8')
  const url = pathToFileURL(htmlPath).href

  await execFileAsync(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      '--window-size=640,854',
      `--screenshot=${rawPng}`,
      url,
    ],
    { timeout: 30000 },
  )
  return { key: item.key, rawPng }
}

async function downsampleToGalleryJpegs(items, tmpDir) {
  const pairs = items.map(({ key, rawPng }) => ({
    src: rawPng,
    dst: path.join(THUMBS_DIR, `${key}.jpg`),
  }))
  const manifestPath = path.join(tmpDir, 'thumb-manifest.json')
  await writeFile(manifestPath, JSON.stringify(pairs), 'utf8')

  const psScript = `
Add-Type -AssemblyName System.Drawing
$items = Get-Content -Raw -Path '${manifestPath.replace(/'/g, "''")}' | ConvertFrom-Json
$codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' } | Select-Object -First 1
$encParams = New-Object System.Drawing.Imaging.EncoderParameters(1)
$encParams.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality, [long]88)
foreach ($item in $items) {
  $src = [System.Drawing.Image]::FromFile($item.src)
  $bmp = New-Object System.Drawing.Bitmap(450, 600)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  try {
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.CompositingQuality = [System.Drawing.Drawing2D.CompositingQuality]::HighQuality
    $g.DrawImage($src, 0, 0, 450, 600)
    $bmp.Save($item.dst, $codec, $encParams)
  } finally {
    $g.Dispose()
    $bmp.Dispose()
    $src.Dispose()
  }
}
`
  await execFileAsync('powershell.exe', ['-NoProfile', '-Command', psScript], { timeout: 60000 })
}

async function main() {
  const mod = await jiti.import(path.join(FRONTEND, 'lib', 'email-templates', 'index.ts'))
  const templates = mod.PREMIUM_TEMPLATES
  if (!Array.isArray(templates) || templates.length !== 30) {
    throw new Error(`Expected 30 PREMIUM_TEMPLATES, got ${templates?.length}`)
  }

  await mkdir(THUMBS_DIR, { recursive: true })
  const tmpDir = path.join(os.tmpdir(), `zm-thumbs-${Date.now()}`)
  await mkdir(tmpDir, { recursive: true })

  try {
    const payloads = templates.map((tpl) => ({
      key: tpl.key,
      preheader: tpl.preheader,
      sampleBrand: 'ZozoMarket',
      globalStyle: tpl.globalStyle(),
      design: tpl.design(),
    }))

    const compiled = await compileViaBackend(payloads, tmpDir)
    console.log(`Capturing ${compiled.length} real-design thumbnails with ${path.basename(CHROME)}...`)

    const captured = []
    const CONCURRENCY = 6
    for (let i = 0; i < compiled.length; i += CONCURRENCY) {
      const batch = compiled.slice(i, i + CONCURRENCY)
      const done = await Promise.all(batch.map((item) => captureThumb(item, tmpDir)))
      captured.push(...done)
      process.stdout.write(`  [${captured.length}/${compiled.length}] captured\n`)
    }

    await downsampleToGalleryJpegs(captured, tmpDir)
    console.log(`Done! Saved ${captured.length} crisp 450x600 gallery thumbnails to ${THUMBS_DIR}`)
  } finally {
    await rm(tmpDir, { recursive: true, force: true })
  }
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
