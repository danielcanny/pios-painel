// Criptografia dos tokens do Google e assinatura do "state" do OAuth. Só roda no servidor.
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

function chave() {
  const b64 = process.env.TOKEN_ENCRYPTION_KEY
  if (!b64) throw new Error('TOKEN_ENCRYPTION_KEY não configurada')
  const k = Buffer.from(b64, 'base64')
  if (k.length !== 32) throw new Error('TOKEN_ENCRYPTION_KEY deve ter 32 bytes em base64')
  return k
}

// AES-256-GCM. Formato: iv.tag.texto (cada parte em base64url)
export function cifrar(texto) {
  const iv = randomBytes(12)
  const c = createCipheriv('aes-256-gcm', chave(), iv)
  const dados = Buffer.concat([c.update(texto, 'utf8'), c.final()])
  return [iv, c.getAuthTag(), dados].map(b => b.toString('base64url')).join('.')
}

export function decifrar(cifrado) {
  const [iv, tag, dados] = String(cifrado).split('.').map(p => Buffer.from(p, 'base64url'))
  if (!iv || !tag || !dados) throw new Error('Valor cifrado inválido')
  const d = createDecipheriv('aes-256-gcm', chave(), iv)
  d.setAuthTag(tag)
  return Buffer.concat([d.update(dados), d.final()]).toString('utf8')
}

const assinar = (texto) => createHmac('sha256', chave()).update('pios-estado:' + texto).digest('base64url')

// state do OAuth: liga o retorno do Google ao usuário que clicou em "Conectar", com validade curta
export function criarEstado(usuarioId, validadeSegundos = 600, nomePasta = '') {
  const nonce = randomBytes(16).toString('base64url')
  const corpo = Buffer.from(JSON.stringify({ u: usuarioId, n: nonce, e: Math.floor(Date.now() / 1000) + validadeSegundos, p: nomePasta })).toString('base64url')
  return { estado: `${corpo}.${assinar(corpo)}`, nonce }
}

export function verificarEstado(estado) {
  const [corpo, assinatura] = String(estado || '').split('.')
  if (!corpo || !assinatura) return null
  const esperado = Buffer.from(assinar(corpo)); const recebido = Buffer.from(assinatura)
  if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) return null
  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString('utf8'))
    if (!dados.u || !dados.n || dados.e < Math.floor(Date.now() / 1000)) return null
    return { usuarioId: dados.u, nonce: dados.n, nomePasta: dados.p || '' }
  } catch {
    return null
  }
}
