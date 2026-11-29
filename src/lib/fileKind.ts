// Detects an uploaded file's real type from its first bytes; the name and declared type are not trusted.
export type FileKind = 'csv' | 'excel' | 'xls' | 'pdf' | 'photo'

export const KIND_LABEL: Record<FileKind, string> = { csv: 'CSV', excel: 'Excel', xls: 'Excel 97-2003', pdf: 'PDF', photo: 'Photo' }

/** Returns the detected kind, or null when the file is not a supported type. */
export function sniffKind(b: Uint8Array): FileKind | null {
  const at = (i: number, s: string) => [...s].every((c, k) => b[i + k] === c.charCodeAt(0))
  if (at(0, '%PDF')) return 'pdf'
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'photo'
  if (b[0] === 0x89 && at(1, 'PNG')) return 'photo'
  if (at(0, 'RIFF') && at(8, 'WEBP')) return 'photo'
  if (at(0, 'PK\x03\x04')) return 'excel'
  if ([0xd0, 0xcf, 0x11, 0xe0].every((x, i) => b[i] === x)) return 'xls'
  if (b.length && !b.includes(0)) return 'csv'
  return null
}

export const detectFile = async (file: File) => sniffKind(new Uint8Array(await file.slice(0, 4096).arrayBuffer()))

/** Table back to CSV text, for sending a non-template spreadsheet to the AI reader. */
export const tableToCsv = (t: string[][]) => t.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n')
