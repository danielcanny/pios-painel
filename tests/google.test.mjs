import { test } from 'node:test'
import assert from 'node:assert/strict'
import { urlAutorizacao, trocarCodigo, obterConta, criarPasta, revogar, renomearPasta, validarNomePasta, ESCOPO_DRIVE } from '../lib/servidor/google.js'

const resposta = (corpo, ok = true, status = 200) => ({ ok, status, json: async () => corpo })

test('URL de autorização pede só o escopo drive.file, acesso offline e consentimento', () => {
  const u = new URL(urlAutorizacao({ clientId: 'cid', redirectUri: 'https://x/api/google/callback', estado: 'est' }))
  assert.equal(u.origin + u.pathname, 'https://accounts.google.com/o/oauth2/v2/auth')
  assert.equal(u.searchParams.get('scope'), ESCOPO_DRIVE)
  assert.equal(u.searchParams.get('access_type'), 'offline')
  assert.equal(u.searchParams.get('prompt'), 'consent')
  assert.equal(u.searchParams.get('state'), 'est')
  assert.equal(u.searchParams.get('redirect_uri'), 'https://x/api/google/callback')
})

test('trocarCodigo envia os dados certos e devolve os tokens', async () => {
  let chamada
  const fetchFn = async (url, op) => { chamada = { url, op }; return resposta({ access_token: 'a', refresh_token: 'r', scope: ESCOPO_DRIVE }) }
  const t = await trocarCodigo({ code: 'cod', clientId: 'cid', clientSecret: 'sec', redirectUri: 'https://x/cb', fetchFn })
  assert.deepEqual(t, { accessToken: 'a', refreshToken: 'r', escopo: ESCOPO_DRIVE })
  assert.equal(chamada.url, 'https://oauth2.googleapis.com/token')
  const corpo = chamada.op.body
  assert.equal(corpo.get('grant_type'), 'authorization_code')
  assert.equal(corpo.get('code'), 'cod')
  assert.equal(corpo.get('client_secret'), 'sec')
})

test('erro do Google vira mensagem sem expor segredos', async () => {
  const fetchFn = async () => resposta({ error: 'invalid_grant', error_description: 'Bad Request' }, false, 400)
  await assert.rejects(trocarCodigo({ code: 'x', clientId: 'cid', clientSecret: 'SEGREDO', redirectUri: 'r', fetchFn }), (e) => {
    assert.match(e.message, /Troca do código: Bad Request/)
    assert.ok(!e.message.includes('SEGREDO'))
    return true
  })
})

test('obterConta devolve o e-mail e usa o token no cabeçalho', async () => {
  let cab
  const fetchFn = async (url, op) => { cab = op.headers.Authorization; return resposta({ user: { emailAddress: 'conta@exemplo.com' } }) }
  assert.equal(await obterConta({ accessToken: 'tok', fetchFn }), 'conta@exemplo.com')
  assert.equal(cab, 'Bearer tok')
})

test('criarPasta cria pasta (com ou sem pasta-pai) e devolve id e link', async () => {
  const corpos = []
  const fetchFn = async (url, op) => { corpos.push(JSON.parse(op.body)); return resposta({ id: 'p1', webViewLink: 'https://drive/p1' }) }
  assert.deepEqual(await criarPasta({ accessToken: 't', nome: 'PIOS', fetchFn }), { id: 'p1', url: 'https://drive/p1' })
  await criarPasta({ accessToken: 't', nome: 'CLI-0001', paiId: 'raiz', fetchFn })
  assert.equal(corpos[0].mimeType, 'application/vnd.google-apps.folder')
  assert.equal(corpos[0].parents, undefined)
  assert.deepEqual(corpos[1].parents, ['raiz'])
})

test('revogar não lança erro se a rede falhar', async () => {
  await revogar({ token: 't', fetchFn: async () => { throw new Error('sem rede') } })
})

test('validarNomePasta: vazio vira PIOS, limpa espaços e recusa barras e nomes longos', () => {
  assert.deepEqual(validarNomePasta(''), { nome: 'PIOS' })
  assert.deepEqual(validarNomePasta(undefined), { nome: 'PIOS' })
  assert.deepEqual(validarNomePasta('   '), { nome: 'PIOS' })
  assert.deepEqual(validarNomePasta('  Meu   Escritório  '), { nome: 'Meu Escritório' })
  assert.ok(validarNomePasta('a/b').erro)
  assert.ok(validarNomePasta('a\\b').erro)
  assert.ok(validarNomePasta('x'.repeat(101)).erro)
  assert.deepEqual(validarNomePasta('x'.repeat(100)), { nome: 'x'.repeat(100) })
})

test('renomearPasta faz PATCH no arquivo certo com o novo nome', async () => {
  let chamada
  const fetchFn = async (url, op) => { chamada = { url, op }; return resposta({ id: 'p1', webViewLink: 'https://drive/p1' }) }
  const r = await renomearPasta({ accessToken: 'acc', pastaId: 'p1', nome: 'Novo', fetchFn })
  assert.equal(r.id, 'p1')
  assert.equal(chamada.op.method, 'PATCH')
  assert.match(chamada.url, /\/files\/p1\?/)
  assert.deepEqual(JSON.parse(chamada.op.body), { name: 'Novo' })
  assert.equal(chamada.op.headers.Authorization, 'Bearer acc')
})
