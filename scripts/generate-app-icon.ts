/**
 * Writes public/icon.png — same TfL roundel spec as the hub (see src/roundelSpec.ts).
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { PNG } from 'pngjs'
import { sampleRoundelRgb } from '../src/roundelSpec'

const SIZE = 512

const png = new PNG({ width: SIZE, height: SIZE })

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const [r, g, b] = sampleRoundelRgb(x, y, SIZE, SIZE)
    const idx = (SIZE * y + x) << 2
    png.data[idx] = r
    png.data[idx + 1] = g
    png.data[idx + 2] = b
    png.data[idx + 3] = 255
  }
}

const outDir = join(process.cwd(), 'public')
mkdirSync(outDir, { recursive: true })
const outPath = join(outDir, 'icon.png')
writeFileSync(outPath, PNG.sync.write(png))
console.log('Wrote', outPath)
