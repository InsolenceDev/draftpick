import {
  createElement, LockKeyhole, CodeXml, Pencil, Plus, ChevronUp, ChevronDown, Undo2,
  Redo2, CheckCheck, Copy, Download, Info, X, FileUp, ArrowRightLeft
} from 'lucide'
import { Choices, compare, describeSpaces, displayChange, merge, normalize, readDraft } from './core.js'
import * as example from './example.js'

const icons = { LockKeyhole, CodeXml, Pencil, Plus, ChevronUp, ChevronDown, Undo2,
  Redo2, CheckCheck, Copy, Download, Info, X, FileUp, ArrowRightLeft }
for (const icon of document.querySelectorAll('[data-icon]')) {
  icon.replaceWith(createElement(icons[icon.dataset.icon], { 'aria-hidden': true, width: 18, height:18 }))
}

const el = id => document.getElementById(id)
const dialog = el('dialog')
const paper = el('paper')
const output = el('output')
const manualCopy = el('manual-copy')
let drafts, pieces, choices, edits, passages, active, result
let worker, timer, reading

function setReview(input, comparison) {
  drafts = input
  pieces = comparison.pieces
  choices = new Choices(comparison.count)
  active = -1
  el('example').hidden = input.original !== example.original || input.revised !== example.revised
  el('hint').textContent = comparison.count
    ? 'Select an edit to switch versions. Crossed-out text stays out of the result.'
    : 'These drafts match after line endings are normalized.'
  el('changes-title').textContent = comparison.count + (comparison.count === 1 ? ' edit' : ' edits')
  for (const id of ['prev', 'next', 'all', 'none']) el(id).disabled = comparison.count === 0
  renderPaper()
  renderOutput()
  refresh()
  paper.scrollTop = output.scrollTop = 0
}

function display(value) {
  return el('spaces').checked ? describeSpaces(value) : value
}

function mark(value, other, name) {
  const span = document.createElement('span')
  span.className = name
  span.textContent = displayChange(value, other, el('spaces').checked)
  return span
}

function renderPaper() {
  edits = []
  const fragment = document.createDocumentFragment()
  for (const piece of pieces) {
    if (piece.text !== undefined) {
      fragment.append(display(piece.text))
      continue
    }
    const { original, revised, id } = piece
    const kind = !original ? 'Insertion' : !revised ? 'Deletion' : 'Replacement'
    // A native button is an atomic inline box. A button role with explicit
    // keyboard handling lets long replacements wrap with the surrounding prose.
    const edit = document.createElement('span')
    edit.className = 'edit'
    edit.tabIndex = 0
    edit.setAttribute('role','button')
    // Let the visible words be the accessible name for voice control.
    edit.setAttribute('aria-description',kind + ' ' + (id + 1) + ' of ' + choices.present.length + '. Pressed means the revised wording is kept.')
    if (original) edit.append(mark(original, revised, 'before'))
    if (original && revised) edit.append(' → ')
    if (revised) edit.append(mark(revised, original, 'after'))
    edit.onfocus = () => { active = id; revealPassage() }
    edit.onclick = () => {
      active = id
      choices.choose(id, !choices.present[id])
      refresh()
    }
    edit.onkeydown = event => {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault()
        if (!event.repeat) edit.click()
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault()
        jump(event.key === 'ArrowLeft' ? -1 : 1)
      }
    }
    edits.push(edit)
    fragment.append(edit)
  }
  paper.replaceChildren(fragment)
}

// Keep the preview as selectable text. Even an empty edit gets a location
// so moving between edits can follow a deletion in a long document.
function renderOutput() {
  passages = []
  const fragment = document.createDocumentFragment()
  for (const piece of pieces) {
    if (piece.text !== undefined) {
      fragment.append(piece.text)
    } else {
      const span = document.createElement('span')
      passages.push({ piece, span })
      fragment.append(span)
    }
  }
  output.replaceChildren(fragment)
}

function revealPassage() {
  if (active < 0) return
  const { span } = passages[active]
  output.querySelector('.current')?.classList.remove('current')
  span.classList.add('current')
  // Scroll this pane alone so that the stacked mobile layout stays put.
  const viewport = output.getBoundingClientRect()
  const passage = span.getBoundingClientRect()
  if (passage.top < viewport.top || passage.bottom > viewport.bottom) {
    output.scrollTop += passage.top - viewport.top - viewport.height / 3
  }
}

function jump(step) {
  if (!edits.length) return
  const start = active < 0 && step < 0 ? 0 : active
  const index = (start + step + edits.length) % edits.length
  edits[index].focus({preventScroll: true})
  edits[index].scrollIntoView({block:'nearest'})
}

function refresh() {
  const count = choices.present.filter(Boolean).length
  const total = choices.present.length
  edits.forEach((edit, index) => {
    edit.setAttribute('aria-pressed',String(choices.present[index]))
    edit.title = choices.present[index] ? 'Restore original wording' : 'Use revised wording'
  })
  el('summary').textContent = total ? count + ' of ' + total + (total === 1 ? ' edit kept' : ' edits kept') : 'No differences'
  el('all').setAttribute('aria-pressed',String(!!total && count === total))
  el('none').setAttribute('aria-pressed',String(!!total && !count))
  el('undo').disabled = !choices.past.length
  el('redo').disabled = !choices.future.length
  const scroll = output.scrollTop
  for (const {piece, span} of passages) {
    const text = choices.present[piece.id] ? piece.revised : piece.original
    if (span.textContent !== text) span.textContent = text
  }
  result = output.textContent
  output.classList.toggle('empty', !result)
  output.scrollTop = scroll
  revealPassage()
  const chars = Array.from(result).length
  el('count').textContent = chars.toLocaleString('en') + (chars === 1 ? ' character' : ' characters')
  clearCopy()
}

el('next').onclick = () => jump(1)
el('prev').onclick = () => jump(-1)
el('all').onclick = () => { choices.choose('all', true); refresh() }
el('none').onclick = () => { choices.choose('all', false); refresh() }
el('undo').onclick = () => { choices.undo(); refresh() }
el('redo').onclick = () => { choices.redo(); refresh() }
el('spaces').onchange = () => {
  renderPaper()
  refresh()
}
document.addEventListener('keydown', event => {
  if (dialog.open || !(event.ctrlKey || event.metaKey) || event.altKey) return
  if (event.key.toLowerCase() === 'z') {
    event.preventDefault()
    el(event.shiftKey ? 'redo' : 'undo').click()
  }
})

function clearCopy() {
  manualCopy.hidden = true
  manualCopy.value = ''
  el('notice').textContent = ''
}
el('copy').onclick = async () => {
  const snapshot = result
  clearCopy()
  try {
    await navigator.clipboard.writeText(snapshot)
    if (snapshot === result) el('notice').textContent = 'Merged text copied.'
  } catch {
    if (snapshot !== result || dialog.open) return
    // A DOM range over the preview can lose a final newline on copy.
    // A textarea selects literal text, including any trailing line breaks.
    el('notice').textContent = 'Clipboard access is blocked. Copy the selected text manually or save a file.'
    manualCopy.value = snapshot
    manualCopy.hidden = false
    manualCopy.focus()
    manualCopy.select()
  }
}
el('save').onclick = () => {
  const text = merge(pieces, choices.present, el('ending').value)
  const url = URL.createObjectURL(new Blob([text], {type:'text/plain;charset=utf-8'}))
  const link = document.createElement('a')
  link.href = url
  link.download = 'merged.txt'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}

function clearIssue() {
  el('issue').textContent = ''
}
function stop() {
  worker?.terminate()
  clearTimeout(timer)
  worker = null
  reading = null
  for (const control of el('inputs').elements) control.disabled = false
  el('compare').textContent = 'Compare'
}
function busy(message) {
  for (const control of el('inputs').elements) {
    if (!['close', 'cancel'].includes(control.id)) control.disabled = true
  }
  el('compare').textContent = message
}
function open(input) {
  stop()
  clearIssue()
  el('original').value = input?.original || ''
  el('revised').value = input?.revised || ''
  el('mode').value = input?.mode || 'word'
  el('title').textContent = input ? 'Edit drafts' : 'New comparison'
  dialog.showModal()
}
el('edit').onclick = () => open(drafts)
el('new').onclick = () => open()
el('cancel').onclick = el('close').onclick = () => dialog.close()
dialog.addEventListener('close',stop)
el('inputs').oninput = clearIssue
el('swap').onclick = () => {
  const older = el('original'), newer = el('revised')
  ;[older.value, newer.value] = [newer.value, older.value]
}

for (const side of ['original','revised']) {
  const fileInput = el('file-' + side)
  const openButton = el('open-' + side)
  openButton.setAttribute('aria-label','Open file for ' + side + ' draft')
  openButton.onclick = () => fileInput.click()
  fileInput.onchange = async () => {
    const file = fileInput.files[0]
    if (!file) return
    fileInput.value = ''
    clearIssue()
    reading = file
    busy('Reading…')
    try {
      const text = await readDraft(file)
      if (reading === file) el(side).value = text
    } catch (error) {
      if (reading === file) el('issue').textContent = error instanceof DOMException
        ? 'Cannot read that file. Try opening it again.' : error.message
    } finally {
      if (reading === file) {
        stop()
        el(side).focus()
      }
    }
  }
}

el('inputs').onsubmit = event => {
  event.preventDefault()
  if (worker || reading) return
  clearIssue()
  try {
    const input = {
      original: normalize(el('original').value),
      revised: normalize(el('revised').value),
      mode: el('mode').value
    }
    if (!input.original && !input.revised) throw new Error('Enter text in at least one draft.')
    busy('Comparing…')
    const task = worker = new Worker(new URL('./worker.js',import.meta.url), {type:'module'})
    const fail = message => {
      if (task !== worker) return
      stop()
      el('issue').textContent = message
    }
    timer = setTimeout(() => fail('Comparison timed out. Try a shorter section or compare by line.'), 10000)
    task.onerror = () => fail('Could not start the comparison. Reload the app and try again.')
    task.onmessage = ({ data }) => {
      if (task !== worker || !dialog.open) return
      if (data.error) { fail(data.error); return }
      stop()
      setReview(input, data)
      dialog.close()
      el('review').focus()
    }
    task.postMessage(input)
  } catch (error) {
    stop()
    el('issue').textContent = error.message
  }
}

setReview({ ...example, mode:'word' }, compare(example.original, example.revised))
