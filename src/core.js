import { diffArrays } from 'diff'

export const MAX_BYTES = 128 * 1024
const MAX_EDITS = 600
const TOO_LARGE = 'Each draft can be up to 128 KiB. Try comparing one section at a time.'
const INVALID_FILE = 'Choose a UTF-8 plain text file. Copy text out of PDF or Word documents first.'
const wordSplitter = new Intl.Segmenter('en', { granularity: 'word' })

export function normalize(value) {
  if (!value.isWellFormed()) throw new Error(INVALID_FILE)
  if (value.length > MAX_BYTES || new TextEncoder().encode(value).byteLength > MAX_BYTES) {
    throw new Error(TOO_LARGE)
  }
  if (/[\0-\x08\x0b\x0e-\x1f]/.test(value)) throw new Error(INVALID_FILE)
  return value.replace(/\r\n?/g, '\n')
}

export async function readDraft(file) {
  if (file.size > MAX_BYTES) throw new Error(TOO_LARGE)
  const bytes = await file.arrayBuffer()
  let value
  try {
    value = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error(INVALID_FILE)
  }
  if (/^(%PDF-|PK\x03\x04)/.test(value)) throw new Error(INVALID_FILE)
  return normalize(value)
}

function tokens(text, mode) {
  // Keep separators attached in line mode so an extra blank line remains a real edit.
  if (mode === 'line') return text.match(/[^\n]*\n|[^\n]+$/g) || []
  // A separate edit for the hour and minute could create a time in neither draft.
  const words = []
  for (const { segment } of wordSplitter.segment(text)) {
    if (/^\d{2}$/.test(segment) && words.at(-1) === ':' && /^\d{1,2}$/.test(words.at(-2))) {
      words.pop()
      words[words.length-1] += ':' + segment
    } else words.push(segment)
  }
  return words
}

export function compare(original, revised, mode = 'word') {
  original = normalize(original)
  revised = normalize(revised)
  if (original === revised) return { pieces: [{ text: original }], count: 0 }
  const parts = diffArrays(tokens(original, mode), tokens(revised, mode), {
    maxEditLength: 3000,
    timeout: 1500,
  })
  if (!parts) throw new Error('These drafts differ too much for one comparison. Try a shorter section or compare by line.')

  let count = 0
  const pieces = []
  for (const part of parts) {
    if (!part.added && !part.removed) {
      pieces.push({ text: part.value.join('') })
      continue
    }
    // One choice for a replacement, regardless of the order of the add/remove pair.
    if (pieces.at(-1)?.id === undefined) {
      pieces.push({ id: count++, original: '', revised: '' })
    }
    pieces.at(-1)[part.added ? 'revised' : 'original'] += part.value.join('')
  }
  if (count > MAX_EDITS) throw new Error('More than 600 edits. Compare a shorter section or switch to lines.')
  return { pieces, count }
}

export function merge(pieces, selected, ending = 'lf') {
  const result = pieces.map(piece =>
    piece.text ?? (selected[piece.id] ? piece.revised : piece.original)
  ).join('')
  return ending === 'crlf' ? result.replaceAll('\n', '\r\n') : result
}

const separators = /[\s\p{Default_Ignorable_Code_Point}]/gu
const symbols = { ' ': '·', '\t': '⇥', '\n': '↵\n', '\u00a0': '⍽' }

export function describeSpaces(value) {
  return value.replace(separators, char =>
    symbols[char] ?? '⟨U+' + char.codePointAt(0).toString(16).toUpperCase().padStart(4, '0') + '⟩'
  )
}

// Make invisible edits selectable without splitting ordinary emoji sequences
// or changing the strings used for copy and download.
export function displayChange(value, other, showSpaces = false) {
  const visible = value.replace(separators, '')
  return showSpaces || !visible || visible === other.replace(separators, '')
    ? describeSpaces(value) : value
}

export class Choices {
  constructor(count) {
    this.present = Array(count).fill(true)
    this.past = []
    this.future = []
  }

  choose(index, value) {
    const next = this.present.map((current, i) => index === 'all' || i === index ? value : current)
    if (this.present.every((value, i) => value === next[i])) return
    this.past.push(this.present)
    if (this.past.length > 100) this.past.shift()
    this.present = next
    this.future = []
  }

  undo() {
    if (!this.past.length) return
    this.future.push(this.present)
    this.present = this.past.pop()
  }

  redo() {
    if (!this.future.length) return
    this.past.push(this.present)
    this.present = this.future.pop()
  }
}
