import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'

const SaveDocument = registerPlugin<{
  savePdf(options: { cacheName: string; fileName: string }): Promise<{ saved: boolean }>
}>('SaveDocument')

type PickerWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string
    types: { description: string; accept: Record<string, string[]> }[]
  }) => Promise<{ createWritable(): Promise<WritableStream<Blob>> }>
}

export const canSavePdfAs = () => Capacitor.getPlatform() === 'android'
  ? Capacitor.isPluginAvailable('SaveDocument')
  : typeof (window as PickerWindow).showSaveFilePicker === 'function'

async function fetchBlob(url: string) {
  const response = await fetch(url)
  if (!response.ok) throw new Error('Could not read the PDF.')
  return response.blob()
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not encode the PDF.'))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

export async function savePdfAs(url: string, suggestedName: string): Promise<boolean> {
  const fileName = suggestedName.replace(/[\\/]/g, '_')
  if (Capacitor.getPlatform() === 'android') {
    const cacheName = `paperknife-save-${crypto.randomUUID()}.pdf`
    const data = (await readAsDataUrl(await fetchBlob(url))).split(',')[1]
    try {
      await Filesystem.writeFile({ path: cacheName, directory: Directory.Cache, data })
      return (await SaveDocument.savePdf({ cacheName, fileName })).saved
    } finally {
      await Filesystem.deleteFile({ path: cacheName, directory: Directory.Cache }).catch(() => {})
    }
  }

  const browser = window as PickerWindow
  if (!browser.showSaveFilePicker) throw new Error('No save picker is available.')
  let handle
  try {
    // Open the picker directly from the click, before awaiting any file reads.
    handle = await browser.showSaveFilePicker({ suggestedName: fileName, types: [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }] })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return false
    throw error
  }
  const blob = await fetchBlob(url)
  const writer = (await handle.createWritable()).getWriter()
  try {
    await writer.write(blob)
    await writer.close()
  } catch (error) {
    await writer.abort().catch(() => {})
    throw error
  }
  return true
}
