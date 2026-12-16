import { supabaseAdmin, usuarioDaRequisicao } from '../../../../lib/servidor/admin'
import { decifrar } from '../../../../lib/servidor/cripto'
import { revogar } from '../../../../lib/servidor/google'

export const runtime = 'nodejs'

// Revoga a autorização no Google e remove a conexão. As pastas e arquivos no Drive não são apagados.
export async function POST(request) {
  try {
    const admin = supabaseAdmin()
    if (!(await usuarioDaRequisicao(request, admin))) return Response.json({ erro: 'Sessão inválida.' }, { status: 401 })
    const { data } = await admin.from('integracoes_drive').select('id, refresh_token_cifrado').limit(1).maybeSingle()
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
