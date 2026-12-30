import { supabaseAdmin, contextoDaRequisicao, configGoogle, redirectUri } from '../../../../lib/servidor/admin'
import { criarEstado } from '../../../../lib/servidor/cripto'
import { urlAutorizacao, validarNomePasta } from '../../../../lib/servidor/google'

export const runtime = 'nodejs'

// Passo 1: o navegador pede o endereço de autorização do Google (já logado no PIOS).
export async function POST(request) {
  try {
    const ctx = await contextoDaRequisicao(request, supabaseAdmin())
    if (!ctx) return Response.json({ erro: 'Sessão inválida. Entre novamente.' }, { status: 401 })
    if (ctx.papel !== 'admin') return Response.json({ erro: 'Só o administrador do escritório pode conectar o Drive.' }, { status: 403 })
    const usuario = ctx.usuario

    const corpo = await request.json().catch(() => ({}))
    const validado = validarNomePasta(corpo.nomePasta)
    if (validado.erro) return Response.json({ erro: validado.erro }, { status: 400 })

    const { clientId } = configGoogle()
    const { estado, nonce } = criarEstado(usuario.id, 600, validado.nome)
    const url = urlAutorizacao({ clientId, redirectUri: redirectUri(request), estado })
    const seguro = new URL(request.url).protocol === 'https:' ? '; Secure' : ''
    return Response.json({ url }, {
      headers: { 'Set-Cookie': `pios_google_nonce=${nonce}; Path=/api/google; HttpOnly; SameSite=Lax; Max-Age=600${seguro}` },
    })
  } catch (e) {
    console.error('google/conectar:', e.message)
    return Response.json({ erro: 'A integração com o Google não está configurada.' }, { status: 500 })
  }
}
