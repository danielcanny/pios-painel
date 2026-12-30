import { supabaseAdmin, contextoDaRequisicao, configGoogle } from '../../../../lib/servidor/admin'
import { decifrar } from '../../../../lib/servidor/cripto'
import { renovarAcesso, renomearPasta, validarNomePasta } from '../../../../lib/servidor/google'

export const runtime = 'nodejs'

// Renomeia a pasta raiz no Drive (o PIOS a criou, então tem permissão) e guarda o novo nome.
// As subpastas continuam valendo, pois o sistema guarda os IDs e não os caminhos.
export async function POST(request) {
  try {
    const admin = supabaseAdmin()
    const ctx = await contextoDaRequisicao(request, admin)
    if (!ctx) return Response.json({ erro: 'Sessão inválida.' }, { status: 401 })
    if (ctx.papel !== 'admin') return Response.json({ erro: 'Só o administrador do escritório pode renomear a pasta.' }, { status: 403 })

    const corpo = await request.json().catch(() => ({}))
    const validado = validarNomePasta(corpo.nome)
    if (validado.erro) return Response.json({ erro: validado.erro }, { status: 400 })

    const { data } = await admin.from('integracoes_drive').select('id, refresh_token_cifrado, pasta_raiz_id').eq('empresa_id', ctx.empresaId).maybeSingle()
    if (!data) return Response.json({ erro: 'O Google Drive não está conectado.' }, { status: 409 })

    const { clientId, clientSecret } = configGoogle()
    let accessToken
    try {
      accessToken = await renovarAcesso({ refreshToken: decifrar(data.refresh_token_cifrado), clientId, clientSecret })
    } catch (e) {
      console.error('google/renomear (renovação):', e.message)
      return Response.json({ erro: 'A autorização do Google expirou. Desconecte e conecte o Drive de novo.' }, { status: 409 })
    }

    const pasta = await renomearPasta({ accessToken, pastaId: data.pasta_raiz_id, nome: validado.nome })
    const { error } = await admin.from('integracoes_drive').update({ nome_pasta_raiz: validado.nome, pasta_raiz_url: pasta.url || undefined, updated_at: new Date().toISOString() }).eq('id', data.id)
    if (error) throw new Error(error.message)
    return Response.json({ nomePasta: validado.nome })
  } catch (e) {
    console.error('google/renomear:', e.message)
    return Response.json({ erro: 'Não foi possível renomear a pasta. Se ela foi apagada ou movida no Drive, desconecte e conecte de novo.' }, { status: 500 })
  }
}
