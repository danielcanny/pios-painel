// Chamadas às rotas /api do PIOS, enviando a sessão de quem está logado.
import { supabase } from './supabase'

export async function chamar(caminho, metodo = 'GET', corpo) {
  const { data: { session } } = await supabase.auth.getSession()
  const headers = { Authorization: `Bearer ${session?.access_token || ''}` }
  if (corpo !== undefined) headers['Content-Type'] = 'application/json'
  const res = await fetch(caminho, { method: metodo, headers, body: corpo !== undefined ? JSON.stringify(corpo) : undefined })
  const resposta = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(resposta.erro || 'Erro inesperado.')
  return resposta
}
