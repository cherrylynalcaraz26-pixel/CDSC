'use client'

import { useRef, useState } from 'react'
import { Camera, Loader2, Trash2, Image as ImageIcon } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { uploadImageToDrive } from '@/lib/upload-image'
import { getErrorMessage } from '@/lib/error-message'

/** Photo of the signed / scanned document, picked inside the Add / Edit form.
 *  The image is uploaded to Drive right away; the URL is stored with the record
 *  when the form is saved. */
export function AttachmentPhotoField({
  label = 'Attachment Photo',
  value,
  onChange,
  displayName,
  folder,
}: {
  label?: string
  value: string | null
  onChange: (url: string | null) => void
  /** File name on Drive, e.g. "SI-1234". */
  displayName: string
  /** Drive subfolder, e.g. "CSI Attachments". */
  folder: string
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  async function pick(file: File) {
    setUploading(true)
    try {
      const url = await uploadImageToDrive(file, { displayName, folder })
      onChange(url)
    } catch (err: unknown) {
      toast.error(getErrorMessage(err, 'Failed to upload image'))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => !uploading && inputRef.current?.click()}
          className="h-16 w-16 shrink-0 rounded-lg border border-dashed overflow-hidden flex items-center justify-center bg-muted/40 hover:border-blue-400 transition-colors"
          title={value ? 'Change photo' : 'Upload photo'}
        >
          {uploading
            ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            : value
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={value} alt="Attachment" className="h-full w-full object-cover" />
              : <ImageIcon className="h-6 w-6 text-muted-foreground" />}
        </button>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => inputRef.current?.click()}>
            <Camera className="h-3.5 w-3.5 mr-1" />
            {uploading ? 'Uploading…' : value ? 'Change photo' : 'Upload photo'}
          </Button>
          {value && !uploading && (
            <Button type="button" variant="outline" size="sm" className="text-red-600 hover:text-red-700" onClick={() => onChange(null)}>
              <Trash2 className="h-3.5 w-3.5 mr-1" />Remove
            </Button>
          )}
        </div>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={e => {
            const f = e.target.files?.[0]
            if (f) pick(f)
            e.target.value = ''
          }}
        />
      </div>
      <p className="text-[11px] text-muted-foreground">Optional. Saved with the record when you click Save / Update.</p>
    </div>
  )
}
