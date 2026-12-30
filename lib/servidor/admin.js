// Acesso do servidor ao Supabase com a chave secreta. NUNCA importar em componentes de cliente.
import { createClient } from '@supabase/supabase-js'

export function supabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const chave = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !chave) throw new Error('Variáveis do Supabase no servidor não configuradas')
  return createClient(url, chave, { auth: { persistSession: false, autoRefreshToken: false } })
}

// Identifica o usuário logado pelo token enviado no cabeçalho Authorization
export async function usuarioDaRequisicao(request, admin = supabaseAdmin()) {
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data, error } = await admin.auth.getUser(token)
  return error || !data?.user ? null : data.user
}

// Usuário + empresa + papel de quem chama a API. Devolve null se a sessão for inválida ou a pessoa não pertencer a uma empresa.
export async function contextoDaRequisicao(request, admin = supabaseAdmin()) {
  const usuario = await usuarioDaRequisicao(request, admin)
  if (!usuario) return null
  const { data } = await admin.from('membros').select('empresa_id, papel').eq('usuario_id', usuario.id).maybeSingle()
  if (!data) return null
  return { usuario, empresaId: data.empresa_id, papel: data.papel }
}

export const PAPEIS_ESCRITA = ['admin', 'advogado']

export function configGoogle() {
  const clientId = process.env.GOOGLE_CLIENT_ID
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET
  if (!clientId || !clientSecret) throw new Error('Credenciais do Google não configuradas')
  return { clientId, clientSecret }
}

export const redirectUri = (request) => `${new URL(request.url).origin}/api/google/callback`
