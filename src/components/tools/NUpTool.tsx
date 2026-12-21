import { useEffect, useRef, useState } from 'react'
import { Grid2X2, Loader2, X } from 'lucide-react'
import { toast } from 'sonner'
import { createNUpPdf, isValidNUpGrid } from '../../utils/nUpEngine'
import type { NUpInput, NUpOrientation, NUpRotation } from '../../utils/nUpEngine'
import { usePipeline } from '../../utils/pipelineContext'
import { addActivity } from '../../utils/recentActivity'
import { useObjectURL } from '../../utils/useObjectURL'
import { NativeToolLayout } from './shared/NativeToolLayout'
import SuccessState from './shared/SuccessState'

const rotations = [0, 90, 180, 270] as const
const selectStyle = 'rounded-xl border border-gray-200 dark:border-zinc-700 bg-gray-50 dark:bg-black dark:text-white px-3 py-2 text-sm'

export default function NUpTool() {
  const { pipelinedFile, consumePipelineFile } = usePipeline()
  const { objectUrl, createUrl, clearUrls } = useObjectURL()
  const fileInput = useRef<HTMLInputElement>(null)
  const nextId = useRef(0)
  const mounted = useRef(false)
  const [inputs, setInputs] = useState<(NUpInput & { id: number })[]>([])
  const [columnInput, setColumnInput] = useState('2')
  const [rowInput, setRowInput] = useState('1')
  const columns = Number(columnInput)
  const rows = Number(rowInput)
  const validGrid = isValidNUpGrid(columns, rows)
  const [orientation, setOrientation] = useState<NUpOrientation>('landscape')
  const [shrinkOnly, setShrinkOnly] = useState(true)
  const [isProcessing, setIsProcessing] = useState(false)
  const [resultName, setResultName] = useState('')

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    if (!pipelinedFile || isProcessing) return
    consumePipelineFile()
    if (pipelinedFile.type && pipelinedFile.type !== 'application/pdf' && !/\.pdf$/i.test(pipelinedFile.name)) {
      toast.error('Please select a PDF file.')
      return
    }
    clearUrls()
    const file = pipelinedFile.file ?? new File([new Uint8Array(pipelinedFile.buffer)], pipelinedFile.name, { type: 'application/pdf' })
    setInputs([{ file, id: nextId.current++, rotation: 0 }])
  }, [pipelinedFile, consumePipelineFile, isProcessing, clearUrls])

  const addFiles = (files: File[]) => {
    const pdfs = files.filter(file => file.type === 'application/pdf' || /\.pdf$/i.test(file.name))
    if (pdfs.length !== files.length) toast.error('Only PDF files can be added.')
    const added = pdfs.map(file => ({ file, id: nextId.current++, rotation: 0 as const }))
    setInputs(previous => [...previous, ...added])
  }

  const generate = async () => {
    if (isProcessing || !inputs.length || !validGrid) return
    setIsProcessing(true)
    try {
      const buffer = await createNUpPdf(inputs, { columns, rows, orientation, shrinkOnly })
      if (!mounted.current) return
      const base = inputs.length === 1 ? inputs[0].file.name.replace(/\.pdf$/i, '') : 'paperknife'
      const name = `${base}-${columns * rows}up.pdf`
      const url = createUrl(new Blob([buffer as Uint8Array<ArrayBuffer>], { type: 'application/pdf' }))
      setResultName(name)
      void addActivity({ name, tool: 'N-up PDF', size: buffer.byteLength, resultUrl: url, buffer }).catch(console.error)
    } catch (error) {
      if (mounted.current) toast.error(error instanceof Error ? error.message : 'Could not create the N-up PDF.')
    } finally {
      if (mounted.current) setIsProcessing(false)
    }
  }

  const actions = inputs.length > 0 && !objectUrl && (
    <button type="button" onClick={generate} disabled={isProcessing || !validGrid}
      className="w-full bg-rose-500 hover:bg-rose-600 text-white font-black py-4 rounded-2xl flex items-center justify-center gap-3 disabled:opacity-50">
      {isProcessing ? <Loader2 className="animate-spin" size={20} /> : <Grid2X2 size={20} />}
      {isProcessing ? 'Creating N-up PDF…' : 'Create N-up PDF'}
    </button>
  )

  return (
    <NativeToolLayout title="N-up PDF" description="Print multiple PDF pages on a single sheet." actions={actions}>
      {objectUrl ? (
        <div className="max-w-xl mx-auto space-y-4">
          <SuccessState message="N-up PDF created!" downloadUrl={objectUrl} fileName={resultName} chooseSaveLocation
            onStartOver={() => { clearUrls(); setInputs([]) }} />
          <button type="button" onClick={clearUrls} className="block mx-auto text-sm font-bold text-rose-500 hover:underline">
            Change layout or rotation
          </button>
        </div>
      ) : (
        <fieldset disabled={isProcessing} className="min-w-0 space-y-6 disabled:opacity-60">
          <legend className="sr-only">N-up PDF settings</legend>
          <input type="file" accept="application/pdf,.pdf" multiple ref={fileInput} className="hidden"
            onChange={event => {
              addFiles(Array.from(event.currentTarget.files ?? []))
              event.currentTarget.value = ''
            }} />
          <button type="button" onClick={() => fileInput.current?.click()}
            className="w-full flex flex-col items-center gap-3 rounded-3xl border-4 border-dashed border-gray-100 dark:border-zinc-900 p-8 font-bold dark:text-white hover:bg-rose-50 dark:hover:bg-rose-900/10">
            <Grid2X2 size={28} className="text-rose-500" />
            {inputs.length ? 'Add PDFs' : 'Select PDFs'}
          </button>

          {inputs.length > 0 && (
            <>
              <div className="rounded-3xl border border-gray-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 md:p-6 space-y-3">
                <h3 className="font-bold dark:text-white">Source PDFs</h3>
                <p className="text-sm text-gray-600 dark:text-zinc-400">Pages are placed in file order, left to right and top to bottom. Rotation applies clockwise to every page of that file.</p>
                <ol className="space-y-3">
                  {inputs.map((input, index) => (
                    <li key={input.id} className="flex flex-wrap items-center gap-3 rounded-2xl bg-gray-50 dark:bg-black p-3">
                      <span className="min-w-0 flex-1 basis-40 truncate text-sm font-bold dark:text-white" title={input.file.name}>{index + 1}. {input.file.name}</span>
                      <label className="flex items-center gap-2 text-sm text-gray-600 dark:text-zinc-400">
                        Rotate
                        <select aria-label={`Rotate ${input.file.name} (file ${index + 1})`} value={input.rotation} className={selectStyle}
                          onChange={event => {
                            const rotation = Number(event.target.value) as NUpRotation
                            setInputs(previous => previous.map(item => item.id === input.id ? { ...item, rotation } : item))
                          }}>
                          {rotations.map(rotation => <option key={rotation} value={rotation}>{rotation}°</option>)}
                        </select>
                      </label>
                      <button type="button" onClick={() => setInputs(previous => previous.filter(item => item.id !== input.id))}
                        aria-label={`Remove ${input.file.name} (file ${index + 1})`} className="p-2 text-gray-500 hover:text-rose-500">
                        <X size={20} />
                      </button>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 rounded-3xl border border-gray-100 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 md:p-6">
                <label className="flex flex-col gap-2 text-sm font-bold dark:text-white">
                  Columns
                  <input type="number" min={1} step={1} inputMode="numeric" value={columnInput}
                    onChange={event => setColumnInput(event.target.value)} className={`min-w-0 ${selectStyle}`}
                    aria-describedby="n-up-grid-summary" aria-invalid={!validGrid} />
                </label>
                <label className="flex flex-col gap-2 text-sm font-bold dark:text-white">
                  Rows
                  <input type="number" min={1} step={1} inputMode="numeric" value={rowInput}
                    onChange={event => setRowInput(event.target.value)} className={`min-w-0 ${selectStyle}`}
                    aria-describedby="n-up-grid-summary" aria-invalid={!validGrid} />
                </label>
                <label className="col-span-2 sm:col-span-1 flex flex-col gap-2 text-sm font-bold dark:text-white">
                  A4 paper orientation
                  <select value={orientation} onChange={event => setOrientation(event.target.value as NUpOrientation)} className={selectStyle}>
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </label>
                <p id="n-up-grid-summary" aria-live="polite" className={`col-span-full text-sm font-semibold ${validGrid ? 'text-gray-600 dark:text-zinc-400' : 'text-rose-700 dark:text-rose-400'}`}>
                  {validGrid ? `${columns} × ${rows} · ${columns * rows} pages per sheet` : 'Enter positive whole numbers that give at least two pages per sheet.'}
                </p>
                <label className="col-span-full flex items-start gap-3 text-sm dark:text-white">
                  <input type="checkbox" checked={shrinkOnly} onChange={event => setShrinkOnly(event.target.checked)} className="mt-0.5 h-4 w-4 shrink-0 accent-rose-500" />
                  <span><strong>Shrink only when needed</strong><span className="block text-xs text-gray-600 dark:text-zinc-400">Keep pages at their original size if they already fit in their cell.</span></span>
                </label>
                <p className="col-span-full text-xs text-gray-600 dark:text-zinc-400">Links and interactive forms are not carried over to the new sheets.</p>
              </div>
            </>
          )}
        </fieldset>
      )}
    </NativeToolLayout>
  )
}
