import { EncryptedPDFError, PageSizes, PDFDocument } from 'pdf-lib'
import type { PDFPage, TransformationMatrix } from 'pdf-lib'

export type NUpRotation = 0 | 90 | 180 | 270
export type NUpOrientation = 'portrait' | 'landscape'

export interface NUpInput {
  file: File
  rotation: NUpRotation
}

export interface NUpOptions {
  columns: number
  rows: number
  orientation: NUpOrientation
  shrinkOnly?: boolean
}

export function isValidNUpGrid(columns: number, rows: number) {
  return Number.isSafeInteger(columns) && columns >= 1 && Number.isSafeInteger(rows) && rows >= 1
    && Number.isSafeInteger(columns * rows) && columns * rows >= 2
}

function getPageGeometry(page: PDFPage, rotation: NUpRotation) {
  const crop = page.getCropBox()
  const media = page.getMediaBox()
  const left = Math.max(crop.x, media.x)
  const bottom = Math.max(crop.y, media.y)
  const right = Math.min(crop.x + crop.width, media.x + media.width)
  const top = Math.min(crop.y + crop.height, media.y + media.height)
  const width = right - left
  const height = top - bottom
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new Error('Invalid page dimensions.')
  }

  // Embedding preserves the page content, but not its /Rotate entry. Apply
  // that rotation plus the user's clockwise turn, and move the result to (0, 0).
  const angle = ((page.getRotation().angle + rotation) % 360 + 360) % 360
  let matrix: TransformationMatrix
  switch (angle) {
    case 0: matrix = [1, 0, 0, 1, -left, -bottom]; break
    case 90: matrix = [0, -1, 1, 0, -bottom, right]; break
    case 180: matrix = [-1, 0, 0, -1, right, top]; break
    case 270: matrix = [0, 1, -1, 0, top, -left]; break
    default: throw new Error('Invalid page rotation.')
  }
  const sideways = angle === 90 || angle === 270
  return { box: { left, bottom, right, top }, matrix, width: sideways ? height : width, height: sideways ? width : height }
}

/** Place source pages in reading order on A4 sheets without rasterizing them. */
export async function createNUpPdf(inputs: NUpInput[], { columns, rows, orientation, shrinkOnly = false }: NUpOptions) {
  if (!inputs.length) throw new Error('Select at least one PDF.')
  if (!isValidNUpGrid(columns, rows)) {
    throw new Error('Invalid N-up layout.')
  }

  const [shortSide, longSide] = PageSizes.A4
  const [sheetWidth, sheetHeight] = orientation === 'landscape' ? [longSide, shortSide] : [shortSide, longSide]
  const cellWidth = sheetWidth / columns
  const cellHeight = sheetHeight / rows
  const slots = columns * rows
  const output = await PDFDocument.create()
  let sheet: PDFPage | undefined
  let pageIndex = 0

  for (const { file, rotation } of inputs) {
    try {
      const source = await PDFDocument.load(await file.arrayBuffer())
      const pages = source.getPages()
      if (pages.length === 0) throw new Error('The PDF has no pages.')

      // A blank page can have no content stream. It still occupies its slot.
      const nonBlank = pages.flatMap((page, index) => page.node.Contents()
        ? [{ page, index, ...getPageGeometry(page, rotation) }]
        : [])
      // Embed per source document so pdf-lib can share copied resources.
      const embedded = await output.embedPages(
        nonBlank.map(page => page.page),
        nonBlank.map(page => page.box),
        nonBlank.map(page => page.matrix)
      )

      let next = 0
      for (let index = 0; index < pages.length; index++, pageIndex++) {
        const slot = pageIndex % slots
        if (slot === 0 || !sheet) sheet = output.addPage([sheetWidth, sheetHeight])
        const content = nonBlank[next]
        if (content?.index !== index) continue

        const column = slot % columns
        const row = Math.floor(slot / columns)
        const fitScale = Math.min(cellWidth / content.width, cellHeight / content.height)
        const scale = shrinkOnly ? Math.min(1, fitScale) : fitScale
        sheet.drawPage(embedded[next++], {
          x: column * cellWidth + (cellWidth - content.width * scale) / 2,
          y: sheetHeight - (row + 1) * cellHeight + (cellHeight - content.height * scale) / 2,
          xScale: scale,
          yScale: scale,
        })
      }
    } catch (error) {
      if (error instanceof EncryptedPDFError) {
        throw new Error(`“${file.name}” is protected. Unlock it with Unlock PDF first.`)
      }
      const detail = error instanceof Error ? error.message : 'Could not read this PDF.'
      throw new Error(`“${file.name}”: ${detail}`)
    }
  }

  return output.save()
}
