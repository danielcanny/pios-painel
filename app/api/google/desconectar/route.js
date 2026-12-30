import { supabaseAdmin, contextoDaRequisicao } from '../../../../lib/servidor/admin'
import { decifrar } from '../../../../lib/servidor/cripto'
import { revogar } from '../../../../lib/servidor/google'

export const runtime = 'nodejs'

// Revoga a autorização no Google e remove a conexão. As pastas e arquivos no Drive não são apagados.
export async function POST(request) {
  try {
    const admin = supabaseAdmin()
    const ctx = await contextoDaRequisicao(request, admin)
    if (!ctx) return Response.json({ erro: 'Sessão inválida.' }, { status: 401 })
    if (ctx.papel !== 'admin') return Response.json({ erro: 'Só o administrador do escritório pode desconectar o Drive.' }, { status: 403 })
    const { data } = await admin.from('integracoes_drive').select('id, refresh_token_cifrado').eq('empresa_id', ctx.empresaId).maybeSingle()
    if (data) {
      try { await revogar({ token: decifrar(data.refresh_token_cifrado) }) } catch { /* segue e remove a conexão */ }
      const { error } = await admin.from('integracoes_drive').delete().eq('id', data.id)
      if (error) throw new Error(error.message)
    }
    return Response.json({ conectado: false })
  } catch (e) {
    console.error('google/desconectar:', e.message)
    return Response.json({ erro: 'Não foi possível desconectar.' }, { status: 500 })
  }
}
