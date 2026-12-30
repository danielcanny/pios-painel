import { test } from 'node:test'
import assert from 'node:assert/strict'
import { limparNome, nomePastaTitular, nomePastaMarca, nomePastaProcesso } from '../lib/pastas.js'
import { sincronizarPasta } from '../lib/servidor/pastas.js'

test('limparNome tira caracteres proibidos, espaços repetidos e limita o tamanho', () => {
  assert.equal(limparNome('  A/B\\C:D*E?F"G<H>I|J  '), 'A B C D E F G H I J')
  assert.equal(limparNome('Marca   Boa'), 'Marca Boa')
  assert.equal(limparNome(''), 'Sem nome')
  assert.equal(limparNome(null), 'Sem nome')
  assert.equal(limparNome('x'.repeat(150)).length, 100)
  assert.equal(limparNome('Nome...'), 'Nome')
})

test('nomes das pastas seguem a regra combinada', () => {
  assert.equal(nomePastaTitular('CLI-0001', 'Titular Exemplo Ltda'), 'CLI-0001 - Titular Exemplo Ltda')
  assert.ok(nomePastaTitular('CLI-0001', 'x'.repeat(200)).length <= 100)
  assert.ok(nomePastaTitular('CLI-0001', 'x'.repeat(200)).startsWith('CLI-0001 - '))
  assert.equal(nomePastaMarca('Minha / Marca'), 'Minha Marca')
  assert.equal(nomePastaProcesso(25, '123456789'), 'Classe 25 - 123456789')
  assert.equal(nomePastaProcesso(25, null), 'Classe 25 - sem número')
  assert.equal(nomePastaProcesso(null, null), 'Sem classe - sem número')
})

// Banco falso em memória: só o que a sincronização usa.
function bancoFalso(tabelas) {
  const filtrar = (linhas, filtros) => linhas.filter(l => filtros.every(([c, v]) => l[c] === v))
  return {
    tabelas,
    from(nome) {
      const linhas = tabelas[nome]
      return {
        select() {
          const filtros = []
          const q = { eq: (c, v) => { filtros.push([c, v]); return q }, maybeSingle: async () => ({ data: filtrar(linhas, filtros)[0] || null, error: null }) }
          return q
        },
        update: (patch) => {
          const filtros = []
          const q = { eq: (c, v) => { filtros.push([c, v]); return q }, then: (res) => { filtrar(linhas, filtros).forEach(l => Object.assign(l, patch)); res({ error: null }) } }
          return q
        },
      }
    },
  }
}

function driveFalso({ falhar = false } = {}) {
  const chamadas = []
  let n = 0
  const fetchFn = async (url, op) => {
    chamadas.push({ metodo: op.method, url, corpo: JSON.parse(op.body) })
    if (falhar) return { ok: false, status: 500, json: async () => ({ error: { message: 'Drive fora do ar' } }) }
    const id = op.method === 'POST' ? 'pasta' + (++n) : decodeURIComponent(url.split('/files/')[1].split('?')[0])
    return { ok: true, status: 200, json: async () => ({ id, webViewLink: `https://drive/${id}` }) }
  }
  return { fetchFn, chamadas }
}

const dados = () => ({
  titulares: [{ id: 't1', empresa_id: 'e1', codigo_cliente: 'CLI-0001', nome_razao_social: 'Titular Exemplo', drive_pasta_id: null, drive_url: null, drive_pasta_status: 'sem_pasta' }],
  marcas: [{ id: 'm1', empresa_id: 'e1', nome: 'Marca Boa', titular_id: 't1', drive_pasta_id: null, drive_url: null, drive_pasta_status: 'sem_pasta' }],
  processos: [{ id: 'p1', empresa_id: 'e1', marca_id: 'm1', numero_processo: null, drive_pasta_id: null, drive_url: null, drive_pasta_status: 'sem_pasta', processo_classes: [{ classe_ncl: 25 }] }],
})
const acesso = { accessToken: 'acc', raizId: 'raiz', empresaId: 'e1' }

test('processo novo cria titular → marca (+ Documentos gerais) → processo, na ordem e com os nomes certos', async () => {
  const admin = bancoFalso(dados()); const { fetchFn, chamadas } = driveFalso()
  const r = await sincronizarPasta({ admin, acesso, tipo: 'processo', id: 'p1', fetchFn })
  assert.equal(r.status, 'ok')
  assert.deepEqual(chamadas.map(c => [c.corpo.name, c.corpo.parents?.[0]]), [
    ['CLI-0001 - Titular Exemplo', 'raiz'],
    ['Marca Boa', 'pasta1'],
    ['Documentos gerais', 'pasta2'],
    ['Classe 25 - sem número', 'pasta2'],
  ])
  assert.equal(admin.tabelas.titulares[0].drive_pasta_id, 'pasta1')
  assert.equal(admin.tabelas.marcas[0].drive_pasta_id, 'pasta2')
  assert.equal(admin.tabelas.processos[0].drive_pasta_id, 'pasta4')
  assert.equal(admin.tabelas.processos[0].drive_pasta_status, 'ok')
})

test('salvar de novo não duplica pasta: só renomeia (número do processo preenchido)', async () => {
  const admin = bancoFalso(dados())
  await sincronizarPasta({ admin, acesso, tipo: 'processo', id: 'p1', fetchFn: driveFalso().fetchFn })
  admin.tabelas.processos[0].numero_processo = '123456789'
  const { fetchFn, chamadas } = driveFalso()
  const r = await sincronizarPasta({ admin, acesso, tipo: 'processo', id: 'p1', fetchFn })
  assert.equal(r.status, 'ok')
  assert.equal(chamadas.length, 1)
  assert.equal(chamadas[0].metodo, 'PATCH')
  assert.match(chamadas[0].url, /\/files\/pasta4\?/)
  assert.deepEqual(chamadas[0].corpo, { name: 'Classe 25 - 123456789' })
})

test('titular renomeado: a pasta é renomeada, as de dentro não são tocadas', async () => {
  const admin = bancoFalso(dados())
  await sincronizarPasta({ admin, acesso, tipo: 'marca', id: 'm1', fetchFn: driveFalso().fetchFn })
  admin.tabelas.titulares[0].nome_razao_social = 'Novo Nome'
  const { fetchFn, chamadas } = driveFalso()
  await sincronizarPasta({ admin, acesso, tipo: 'titular', id: 't1', fetchFn })
  assert.equal(chamadas.length, 1)
  assert.deepEqual(chamadas[0].corpo, { name: 'CLI-0001 - Novo Nome' })
})

test('falha no Drive deixa a pasta pendente e devolve o motivo, sem lançar erro', async () => {
  const admin = bancoFalso(dados())
  const r = await sincronizarPasta({ admin, acesso, tipo: 'titular', id: 't1', fetchFn: driveFalso({ falhar: true }).fetchFn })
  assert.equal(r.status, 'pendente')
  assert.ok(r.erro)
  assert.equal(admin.tabelas.titulares[0].drive_pasta_status, 'pendente')
  assert.equal(admin.tabelas.titulares[0].drive_pasta_id, null)
})

test('processo sem marca fica pendente com mensagem clara', async () => {
  const d = dados(); d.processos[0].marca_id = null
  const admin = bancoFalso(d)
  const r = await sincronizarPasta({ admin, acesso, tipo: 'processo', id: 'p1', fetchFn: driveFalso().fetchFn })
  assert.equal(r.status, 'pendente')
  assert.match(r.erro, /marca/)
})

test('registro de OUTRA empresa não é encontrado nem alterado e nada é criado no Drive', async () => {
  const admin = bancoFalso(dados())
  const { fetchFn, chamadas } = driveFalso()
  const r = await sincronizarPasta({ admin, acesso: { ...acesso, empresaId: 'e2' }, tipo: 'processo', id: 'p1', fetchFn })
  assert.equal(r.status, 'pendente')
  assert.equal(chamadas.length, 0)
  assert.equal(admin.tabelas.processos[0].drive_pasta_id, null)
  assert.equal(admin.tabelas.processos[0].drive_pasta_status, 'sem_pasta')
})
