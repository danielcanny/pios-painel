import { supabaseAdmin, contextoDaRequisicao } from '../../../../lib/servidor/admin'

export const runtime = 'nodejs'

// Informa se o Drive está conectado. Nunca devolve token.
export async function GET(request) {
  try {
    const admin = supabaseAdmin()
    const ctx = await contextoDaRequisicao(request, admin)
    if (!ctx) return Response.json({ erro: 'Sessão inválida.' }, { status: 401 })
    const { data, error } = await admin.from('integracoes_drive').select('conta_google, pasta_raiz_url, nome_pasta_raiz, created_at').eq('empresa_id', ctx.empresaId).maybeSingle()
    if (error) throw new Error(error.message)
    return Response.json(data ? { conectado: true, conta: data.conta_google, pastaUrl: data.pasta_raiz_url, nomePasta: data.nome_pasta_raiz, desde: data.created_at } : { conectado: false })
  } catch (e) {
    console.error('google/status:', e.message)
    return Response.json({ erro: 'Não foi possível consultar a integração.' }, { status: 500 })
  }
}
