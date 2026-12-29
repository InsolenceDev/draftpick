import test from 'node:test'
import assert from 'node:assert/strict'
import { Choices, MAX_BYTES, compare, describeSpaces, displayChange, merge, normalize, readDraft } from '../src/core.js'
import { original, revised } from '../src/example.js'

function checkRoundTrip(a,b,mode='word') {
  const {pieces,count} = compare(a,b,mode)
  const edits = pieces.filter(piece => piece.id !== undefined)
  assert.deepEqual(edits.map(piece=>piece.id), Array.from({length:count},(_,i)=>i))
  assert.equal(merge(pieces,Array(count).fill(false)),normalize(a))
  assert.equal(merge(pieces,Array(count).fill(true)),normalize(b))
  return edits
}

test('sample has six choices, including one for the entire time',()=>{
  const edits = checkRoundTrip(original,revised)
  assert.equal(edits.length,6)
  assert.deepEqual(edits[2], {id:2,original:'6:30',revised:'7:15'})
  const choices = new Choices(6)
  choices.choose(0,false)
  choices.choose(2,false)
  assert.equal(merge(compare(original,revised).pieces,choices.present),
    revised.replace('Saturday','Friday').replace('7:15','6:30'))
})
test('keeps whitespace-only changes, including trailing spaces and blank lines',()=>{
  for(const mode of ['word','line']){
    for(const [a,b] of [[' ','\t'],['a','a '],['b c','b  c'],['x\n','x'],['x\ny','x\n\ny'],['\u00a0',' '],['\u200b','']]){
      assert.equal(checkRoundTrip(a,b,mode).length,1)
    }
  }
  assert.equal(describeSpaces('abc \t\u00a0\n'), 'abc·⇥⍽↵\n')
})
test('invisible edits are visible and reversible, while grouped emoji remain intact',()=>{
  for (const char of ['\u200b', '\u202e', '\u200d', '\u2009', '\ufeff', '\ufe0f']) {
    assert.match(displayChange(char, ''),/⟨U\+[A-F0-9]{4}⟩/)
    assert.equal(displayChange('a'+char, 'a'), 'a'+describeSpaces(char))
    checkRoundTrip('abcd', 'ab'+char+'cd')
  }
  assert.equal(displayChange('👨‍👩‍👧', '🌷'), '👨‍👩‍👧')
  assert.throws(()=>normalize('unpaired \ud800'),/UTF-8/)
})
test('line choices preserve whole lines and the final newline',()=>{
  const a='first line\nI like red apples.\nsame\n'
  const b='first line\nI prefer green pears.\nsame\nlast'
  assert.deepEqual(checkRoundTrip(a,b,'line'),[
    {id:0,original:'I like red apples.\n',revised:'I prefer green pears.\n'},
    {id:1,original:'',revised:'last'}
  ])
  assert.equal(merge(compare(a,b,'line').pieces,[false,true],'crlf'),(a+'last').replaceAll('\n','\r\n'))
})
test('empty or equivalent inputs reconstruct exactly',()=>{
  for(const mode of ['word','line']){
    assert.equal(checkRoundTrip('','',mode).length,0)
    assert.equal(checkRoundTrip('x\r\ny\r','x\ny\n',mode).length,0)
    assert.equal(checkRoundTrip('','hello\n',mode).length,1)
    assert.equal(checkRoundTrip('hello\n','',mode).length,1)
  }
})
test('Unicode, repeated words, punctuation and mixed line endings round-trip',()=>{
  let seed=7
  const alphabet=['+','-','1:15','10:20','\n',' \t','\r','abc','abc',' ','東京','👨‍👩‍👧','café','e\u0301','العربية','⚑']
  function pick(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0
    return alphabet[seed%alphabet.length]
  }
  for(let i=0;i<100;i++){
    const a=Array.from({length:8+i%11},pick).join('')
    const b=Array.from({length:15+i%9},pick).join('')
    for(const mode of ['word','line']) checkRoundTrip(a,b,mode)
  }
})
test('UTF-8 import accepts BOM, rejects binary, invalid UTF-8, PDF and oversized files',async()=>{
  assert.equal(await readDraft(new Blob(['\ufeffhé\r\n🐝'])),'hé\n🐝')
  for(const bytes of [new Uint8Array([0xff,0xfe,1]), '%PDF-1.6','abc\0xyz','PK\x03\x04test']){
    await assert.rejects(readDraft(new Blob([bytes])),/UTF-8/)
  }
  await assert.rejects(readDraft({size:MAX_BYTES+1}),/128 KiB/)
  assert.equal(normalize('é'.repeat(MAX_BYTES/2)).length, MAX_BYTES/2)
  assert.throws(()=>normalize('é'.repeat(MAX_BYTES/2+1)),/128 KiB/)
})
test('overly fragmented reviews fail explicitly instead of truncating',()=>{
  const lines = (prefix) => Array.from({length:601},(_,i)=>prefix+i+'\nanchor'+i+'\n').join('')
  assert.throws(()=>compare(lines('a'),lines('b'),'line'),/600 edits/)
  assert.throws(()=>compare('', 'abc '.repeat(2000)), /differ too much/)
})
test('bulk changes undo in one step, no-ops preserve redo, fresh choices invalidate it',()=>{
  const history=new Choices(3)
  history.choose(1,false)
  history.choose('all',false)
  assert.deepEqual(history.present,[false,false,false])
  history.undo()
  history.choose(1,false)
  history.redo()
  assert.deepEqual(history.present,[false,false,false])
  history.undo()
  history.choose(0,false)
  history.redo()
  assert.deepEqual(history.present,[false,false,true])
  for(let i=0;i<150;i++) history.choose('all',i%2===0)
  for(let i=0;i<150;i++) history.undo()
  assert.equal(history.future.length,100)
})
