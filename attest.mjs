// Sign each exported snapshot with its own non-extractable key.
// Keep the fingerprint separately to distinguish a replacement key.
export async function digestText(text){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))
 return [...new Uint8Array(bytes)].map(v=>v.toString(16).padStart(2,'0')).join('')
}
export async function seal(payload){
 const key=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify'])
 const publicKey=await crypto.subtle.exportKey('jwk',key.publicKey)
 const content=JSON.stringify(payload)
 const signature=await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},key.privateKey,new TextEncoder().encode(content))
 return {format:'DV5.1',content,publicKey,signature:Array.from(new Uint8Array(signature))}
}
export async function checkSeal(file){
 if(file?.format!=='DV5.1'||typeof file.content!=='string'||!Array.isArray(file.signature)||file.signature.length!==64||file.signature.some(x=>!Number.isInteger(x)||x<0||x>255))return false
 const key=await crypto.subtle.importKey('jwk',file.publicKey,{name:'ECDSA',namedCurve:'P-256'},false,['verify'])
 return crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},key,new Uint8Array(file.signature),new TextEncoder().encode(file.content))
}
