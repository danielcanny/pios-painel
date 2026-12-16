import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'

process.env.TOKEN_ENCRYPTION_KEY = randomBytes(32).toString('base64')
const { cifrar, decifrar, criarEstado, verificarEstado } = await import('../lib/servidor/cripto.js')

test('cifrar e decifrar devolvem o texto original', () => {
  const token = '1//0g-token-de-exemplo'
  const c = cifrar(token)
  assert.notEqual(c, token)
  assert.ok(!c.includes(token))
  assert.equal(decifrar(c), token)
})

test('cada cifragem é diferente (iv aleatório)', () => {
  assert.notEqual(cifrar('igual'), cifrar('igual'))
})

test('valor adulterado é rejeitado', () => {
  const partes = cifrar('segredo').split('.')
  partes[2] = Buffer.from('adulterado').toString('base64url')
  assert.throws(() => decifrar(partes.join('.')))
})

test('estado válido é aceito e liga ao usuário', () => {
  const { estado, nonce } = criarEstado('usuario-1')
  assert.deepEqual(verificarEstado(estado), { usuarioId: 'usuario-1', nonce, nomePasta: '' })
})

test('estado com assinatura trocada, vazio ou expirado é rejeitado', () => {
  const { estado } = criarEstado('usuario-1')
  const [corpo] = estado.split('.')
  assert.equal(verificarEstado(`${corpo}.assinaturafalsa`), null)
  assert.equal(verificarEstado(''), null)
  assert.equal(verificarEstado(undefined), null)
  assert.equal(verificarEstado(criarEstado('usuario-1', -10).estado), null)
})

test('chave ausente ou de tamanho errado falha com mensagem clara', () => {
  const original = process.env.TOKEN_ENCRYPTION_KEY
  process.env.TOKEN_ENCRYPTION_KEY = Buffer.from('curta').toString('base64')
  assert.throws(() => cifrar('x'), /32 bytes/)
  delete process.env.TOKEN_ENCRYPTION_KEY
  assert.throws(() => cifrar('x'), /não configurada/)
  process.env.TOKEN_ENCRYPTION_KEY = original
})

test('o nome da pasta vai dentro do state assinado e não pode ser alterado', () => {
  const { estado } = criarEstado('u1', 600, 'Meu Drive')
  assert.equal(verificarEstado(estado).nomePasta, 'Meu Drive')
  const [corpo, ass] = estado.split('.')
  const adulterado = Buffer.from(Buffer.from(corpo, 'base64url').toString().replace('Meu Drive', 'Outro')).toString('base64url') + '.' + ass
  assert.equal(verificarEstado(adulterado), null)
})
