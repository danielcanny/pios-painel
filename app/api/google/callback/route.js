import { supabaseAdmin, configGoogle, redirectUri } from '../../../../lib/servidor/admin'
import { cifrar, verificarEstado } from '../../../../lib/servidor/cripto'
import { trocarCodigo, obterConta, criarPasta, validarNomePasta } from '../../../../lib/servidor/google'

export const runtime = 'nodejs'

function voltar(request, parametros, limparCookie = true) {
  const destino = new URL(`/configuracoes?${new URLSearchParams(parametros)}`, request.url)
  const headers = { Location: destino.toString() }
  if (limparCookie) headers['Set-Cookie'] = 'pios_google_nonce=; Path=/api/google; HttpOnly; SameSite=Lax; Max-Age=0'
  return new Response(null, { status: 302, headers })
}

const lerCookie = (request, nome) =>
  (request.headers.get('cookie') || '').split(';').map(c => c.trim().split('=')).find(([k]) => k === nome)?.[1]

// Passo 2: o Google devolve o usuário para cá com um código. Trocamos o código por tokens,
// criamos a pasta raiz (nome escolhido ou "PIOS") e guardamos a conexão (token cifrado) no banco.
export async function GET(request) {
  const params = new URL(request.url).searchParams
  if (params.get('error')) return voltar(request, { drive: 'erro', motivo: 'negado' })

  const estado = verificarEstado(params.get('state'))
  if (!estado || !params.get('code') || lerCookie(request, 'pios_google_nonce') !== estado.nonce) {
    return voltar(request, { drive: 'erro', motivo: 'estado' })
  }

  try {
    const { clientId, clientSecret } = configGoogle()
    const { accessToken, refreshToken, escopo } = await trocarCodigo({ code: params.get('code'), clientId, clientSecret, redirectUri: redirectUri(request) })
    if (!refreshToken) return voltar(request, { drive: 'erro', motivo: 'semtoken' })
    if (!escopo.includes('drive.file')) return voltar(request, { drive: 'erro', motivo: 'escopo' })

    const conta = await obterConta({ accessToken })
    const nomePasta = validarNomePasta(estado.nomePasta).nome || 'PIOS'
    const pasta = await criarPasta({ accessToken, nome: nomePasta })

    const admin = supabaseAdmin()
    // a empresa vem do usuário que iniciou a conexão (o state é assinado), nunca da URL
    const { data: membro } = await admin.from('membros').select('empresa_id, papel').eq('usuario_id', estado.usuarioId).maybeSingle()
    if (!membro || membro.papel !== 'admin') return voltar(request, { drive: 'erro', motivo: 'estado' })
    await admin.from('integracoes_drive').delete().eq('empresa_id', membro.empresa_id) // uma conexão por empresa
    const { error } = await admin.from('integracoes_drive').insert({
      empresa_id: membro.empresa_id,
      conta_google: conta, refresh_token_cifrado: cifrar(refreshToken),
      nome_pasta_raiz: nomePasta, pasta_raiz_id: pasta.id, pasta_raiz_url: pasta.url, conectado_por: estado.usuarioId,
    })
    if (error) throw new Error('Gravação da conexão: ' + error.message)
    return voltar(request, { drive: 'ok' })
  } catch (e) {
    console.error('google/callback:', e.message)
    return voltar(request, { drive: 'erro', motivo: 'falha' })
  }
}
