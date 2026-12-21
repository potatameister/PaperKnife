import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import test from 'node:test'
import { degrees, PageSizes, PDFDocument, StandardFonts } from 'pdf-lib'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { createNUpPdf } from '../src/utils/nUpEngine.ts'

const require = createRequire(import.meta.url)
const standardFontDataUrl = join(require.resolve('pdfjs-dist/package.json'), '..', 'standard_fonts') + '/'
const landscape = { columns: 2, rows: 2, orientation: 'landscape' }
const portrait = { columns: 2, rows: 1, orientation: 'portrait' }

async function makeInput(name, labels, { rotation = 0, existingRotation = 0, offsetCrop = false } = {}) {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  for (const label of labels) {
    const page = pdf.addPage([200, 340])
    if (offsetCrop) page.setCropBox(20, 30, 100, 200)
    page.setRotation(degrees(existingRotation))
    if (label) page.drawText(label, { font, x: offsetCrop ? 30 : 10, y: offsetCrop ? 50 : 20, size: 12 })
  }
  return { file: new File([await pdf.save()], name), rotation }
}

async function readSheets(t, inputs, options) {
  const data = await createNUpPdf(inputs, options)
  const loading = getDocument({ data, standardFontDataUrl, useSystemFonts: false })
  t.after(() => loading.destroy())
  const pdf = await loading.promise
  const sheets = []
  for (let index = 1; index <= pdf.numPages; index++) {
    const page = await pdf.getPage(index)
    const { width, height } = page.getViewport({ scale: 1 })
    const { items } = await page.getTextContent()
    sheets.push({ width, height, text: items.filter(item => item.str?.trim()) })
  }
  return sheets
}

test('fills A4 landscape sheets in reading order across files, including blank slots', async t => {
  const sheets = await readSheets(t, [
    await makeInput('first.pdf', ['Alpha', null, 'Gamma']),
    await makeInput('second.pdf', ['Delta', 'Epsilon'], { rotation: 180 }),
  ], landscape)

  assert.equal(sheets.length, 2)
  for (const { width, height } of sheets) assert.deepEqual([width, height], [...PageSizes.A4].reverse())
  const [{ width, height, text }, last] = sheets
  assert.deepEqual(text.map(item => item.str), ['Alpha', 'Gamma', 'Delta'])
  const [alpha, gamma, delta] = text.map(item => item.transform)
  assert.ok(alpha[4] < width / 2 && alpha[5] > height / 2, 'first slot: top left')
  assert.ok(gamma[4] < width / 2 && gamma[5] < height / 2, 'third slot: bottom left')
  assert.ok(delta[4] > width / 2 && delta[5] < height / 2, 'fourth slot: bottom right')
  assert.ok(delta[0] < 0 && delta[3] < 0, 'second file rotated 180°')
  assert.deepEqual(last.text.map(item => item.str), ['Epsilon'])
})

test('fits the offset CropBox and combines source and requested rotation independently of paper orientation', async t => {
  const expectedDirections = [[1, 0], [0, -1], [-1, 0], [0, 1]]
  for (const [index, rotation] of [270, 0, 90, 180].entries()) {
    const [sheet] = await readSheets(t, [
      await makeInput('rotated.pdf', ['Readable'], { rotation, existingRotation: 90, offsetCrop: true }),
    ], portrait)
    assert.deepEqual([sheet.width, sheet.height], PageSizes.A4)
    assert.deepEqual(sheet.text.map(item => item.str), ['Readable'])
    const [a, b, c, d, x, y] = sheet.text[0].transform
    const [directionX, directionY] = expectedDirections[index]
    const sideways = directionX === 0
    const scale = (sheet.width / 2) / (sideways ? 200 : 100)
    assert.ok(Math.abs(a - directionX * 12 * scale) < 1e-6)
    assert.ok(Math.abs(b - directionY * 12 * scale) < 1e-6)
    assert.ok(Math.abs(c + b) < 1e-6 && Math.abs(d - a) < 1e-6)
    const [localX, localY] = [[10, 20], [20, 90], [90, 180], [180, 10]][index]
    assert.ok(Math.abs(x - localX * scale) < 1e-6)
    assert.ok(Math.abs(y - ((sheet.height - (sideways ? 100 : 200) * scale) / 2 + localY * scale)) < 1e-6)
  }
})

test('supports a 1 × 3 grid in top-to-bottom order', async t => {
  const [first, last] = await readSheets(t, [await makeInput('four.pdf', ['Alpha', 'Beta', 'Gamma', 'Delta'])], { ...portrait, columns: 1, rows: 3 })
  assert.deepEqual(first.text.map(item => item.str), ['Alpha', 'Beta', 'Gamma'])
  first.text.forEach((item, index) => {
    const y = item.transform[5]
    assert.ok(y > (2 - index) * first.height / 3 && y < (3 - index) * first.height / 3)
  })
  assert.deepEqual(last.text.map(item => item.str), ['Delta'])
})

test('supports grids larger than the former presets', async t => {
  const labels = Array.from({ length: 26 }, (_, index) => `Page ${index + 1}`)
  const sheets = await readSheets(t, [await makeInput('26.pdf', labels)], { ...landscape, columns: 5, rows: 5 })
  assert.deepEqual(sheets.map(sheet => sheet.text.map(item => item.str)), [labels.slice(0, 25), labels.slice(25)])
})

test('shrink-only keeps small pages at original scale and shrinks large pages', async t => {
  const input = await makeInput('scale.pdf', ['Scale'])
  const [smallOriginal] = await readSheets(t, [input], { ...portrait, shrinkOnly: true })
  const [smallEnlarged] = await readSheets(t, [input], portrait)
  assert.equal(smallOriginal.text[0].transform[0], 12)
  assert.ok(smallEnlarged.text[0].transform[0] > 12)

  const [large] = await readSheets(t, [input], { ...portrait, columns: 4, rows: 2, shrinkOnly: true })
  const expectedScale = (large.width / 4) / 200
  assert.ok(Math.abs(large.text[0].transform[0] - expectedScale * 12) < 1e-6)
})

test('rejects missing inputs, invalid grids, and unreadable files', async () => {
  const input = { file: new File(['not a PDF'], 'bad.pdf'), rotation: 0 }
  await assert.rejects(createNUpPdf([], portrait), /Select at least one PDF/)
  for (const [columns, rows] of [[2, 0], [1, 1], [1.5, 2], [2, -3], [Number.MAX_SAFE_INTEGER, 2]]) {
    await assert.rejects(createNUpPdf([input], { ...portrait, columns, rows }), /Invalid N-up layout/)
  }
  await assert.rejects(createNUpPdf([input], portrait), /bad\.pdf/)
})
