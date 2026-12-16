// Chamadas à API do Google (OAuth e Drive). Recebem fetchFn para poderem ser testadas sem internet.
// Os endereços podem ser trocados por variáveis de ambiente apenas para testes locais com um servidor falso.
const AUTORIZAR = 'https://accounts.google.com/o/oauth2/v2/auth'
const TOKEN = process.env.GOOGLE_URL_TOKEN || 'https://oauth2.googleapis.com/token'
const REVOGAR = process.env.GOOGLE_URL_REVOGAR || 'https://oauth2.googleapis.com/revoke'
const DRIVE = process.env.GOOGLE_URL_DRIVE || 'https://www.googleapis.com/drive/v3'
export const ESCOPO_DRIVE = 'https://www.googleapis.com/auth/drive.file'

export const NOME_PASTA_PADRAO = 'PIOS'

// Nome da pasta raiz: vazio vira "PIOS"; sem barras nem caracteres de controle; no máximo 100 caracteres.
// Devolve { nome } ou { erro }.
export function validarNomePasta(valor) {
  const nome = String(valor ?? '').replace(/\s+/g, ' ').trim()
  if (!nome) return { nome: NOME_PASTA_PADRAO }
  if (nome.length > 100) return { erro: 'O nome da pasta pode ter no máximo 100 caracteres.' }
  if (/[\/\\\u0000-\u001f]/.test(nome)) return { erro: 'O nome da pasta não pode ter barras (/ ou \\).' }
  return { nome }
}

export function urlAutorizacao({ clientId, redirectUri, estado }) {
  const p = new URLSearchParams({
    client_id: clientId, redirect_uri: redirectUri, response_type: 'code', scope: ESCOPO_DRIVE,
    access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state: estado,
  })
  return `${AUTORIZAR}?${p}`
}

async function pedirJson(fetchFn, url, opcoes, rotulo) {
  const res = await fetchFn(url, opcoes)
  const corpo = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(`${rotulo}: ${corpo.error_description || corpo.error?.message || corpo.error || res.status}`)
  return corpo
}

export async function trocarCodigo({ code, clientId, clientSecret, redirectUri, fetchFn = fetch }) {
  const corpo = await pedirJson(fetchFn, TOKEN, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }),
  }, 'Troca do código')
  return { accessToken: corpo.access_token, refreshToken: corpo.refresh_token, escopo: corpo.scope || '' }
}

export async function renovarAcesso({ refreshToken, clientId, clientSecret, fetchFn = fetch }) {
  const corpo = await pedirJson(fetchFn, TOKEN, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ refresh_token: refreshToken, client_id: clientId, client_secret: clientSecret, grant_type: 'refresh_token' }),
  }, 'Renovação do acesso')
  return corpo.access_token
}

export async function obterConta({ accessToken, fetchFn = fetch }) {
  const corpo = await pedirJson(fetchFn, `${DRIVE}/about?fields=user(emailAddress,displayName)`, { headers: { Authorization: `Bearer ${accessToken}` } }, 'Consulta da conta')
  return corpo.user?.emailAddress || ''
}

export async function criarPasta({ accessToken, nome, paiId, fetchFn = fetch }) {
  const corpo = await pedirJson(fetchFn, `${DRIVE}/files?fields=id,name,webViewLink`, {
    method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: nome, mimeType: 'application/vnd.google-apps.folder', ...(paiId ? { parents: [paiId] } : {}) }),
  }, 'Criação da pasta')
  return { id: corpo.id, url: corpo.webViewLink }
}

export async function renomearPasta({ accessToken, pastaId, nome, fetchFn = fetch }) {
  const corpo = await pedirJson(fetchFn, `${DRIVE}/files/${encodeURIComponent(pastaId)}?fields=id,name,webViewLink`, {
    method: 'PATCH', headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: nome }),
  }, 'Renomeação da pasta')
  return { id: corpo.id, url: corpo.webViewLink }
}

export async function revogar({ token, fetchFn = fetch }) {
  try {
    await fetchFn(REVOGAR, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token }) })
  } catch {
    // revogação é "melhor esforço": se falhar, a conexão local é removida mesmo assim
  }
}
