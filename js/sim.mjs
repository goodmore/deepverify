import {parseText,similarity,demo,sources,safeLink} from '../evidence.mjs'

// A search result is an index entry. Only a linked, selected excerpt can unlock
// automatic display. Manual pairs, samples and restored snapshots are opt-in.
export function alignmentInputs(input, scope) {
  const left = parseText(input.a).chunks.slice(0,4).map((text,i)=>({tag:'A'+(i+1),text}))
  const example = !input.evidence?.length && input.a===demo[0] && input.b===demo[1]
  const last = scope.at(-1)
  const returned = new Set((last?.results||[]).map(hit=>safeLink(hit.url)).filter(Boolean))
  const right = []
  for (const [i,o] of (input.evidence||[]).entries()) {
    if (!o.include) continue
    const text=parseText(o.text).chunks.join('。')
    if (!text) continue
    const searched=!!last?.id && o.lookupId===last.id && returned.has(safeLink(o.url))
    right.push({tag:'S'+(i+1), name:new URL(o.url).hostname, text, searched})
  }
  right.sort((x,y)=>Number(y.searched)-Number(x.searched))
  parseText(input.b).chunks.slice(0,6).forEach((text,i)=>right.push({tag:'B'+(i+1),text}))
  if (example) sources.forEach((o,i)=>{
    if(input.include[i])right.push({tag:'S'+(i+1),name:o[0],text:o[3]})
  })
  return {left,right:right.slice(0,6),example}
}

export async function alignPieces(parts,signal,onProgress,yieldStep) {
  const {left,right}=parts,edges=[],total=left.length*right.length
  let checked=0, processed=0
  signal.throwIfAborted()
  for (const [i,x] of left.entries()) {
    if(!right.length)break
    for(const [j,y] of right.entries()) {
      signal.throwIfAborted()
      const pair=similarity(x.text,y.text,2)
      processed++
      if(!pair)continue
      checked++
      if(pair.similarity>=0.08)edges.push({i,j,sim:pair.similarity,containment:pair.containment})
    }
    onProgress({processed,total,matches:edges.length})
    await yieldStep()
    signal.throwIfAborted()
  }
  edges.sort((a,b)=>b.sim-a.sim)
  return {...parts,edges:edges.slice(0,9),threshold:.08,hits:edges.length,checked}
}

export function graphVisibility(data,phase,explicit=false) {
  if(phase!=='complete'||!data?.checked||!data.edges?.length)return 'hidden'
  const eligible=data.edges.some(e=>data.left?.[e.i]?.text&&data.right?.[e.j]?.text&&e.sim>=0.08)
  if(!eligible)return 'hidden'
  if(explicit)return 'visible'
  return data.edges.some(e=>data.right[e.j]?.searched&&e.sim>=0.08)?'visible':'manual'
}
