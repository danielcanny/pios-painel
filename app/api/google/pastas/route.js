import { supabaseAdmin, contextoDaRequisicao, configGoogle, PAPEIS_ESCRITA } from '../../../../lib/servidor/admin'
import { obterAcesso, sincronizarPasta, ErroPasta } from '../../../../lib/servidor/pastas'

export const runtime = 'nodejs'

const TIPOS = ['titular', 'marca', 'processo']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Cria (ou atualiza o nome de) a pasta de um titular, marca ou processo no Drive conectado.
export async function POST(request) {
  try {
    const admin = supabaseAdmin()
    const ctx = await contextoDaRequisicao(request, admin)
    if (!ctx) return Response.json({ erro: 'Sessão inválida.' }, { status: 401 })
    if (!PAPEIS_ESCRITA.includes(ctx.papel)) return Response.json({ erro: 'Seu papel não permite criar pastas.' }, { status: 403 })

    const corpo = await request.json().catch(() => ({}))
    if (!TIPOS.includes(corpo.tipo) || !UUID.test(String(corpo.id || ''))) return Response.json({ erro: 'Pedido inválido.' }, { status: 400 })

    const acesso = await obterAcesso(admin, configGoogle(), ctx.empresaId)
    const resultado = await sincronizarPasta({ admin, acesso, tipo: corpo.tipo, id: corpo.id })
    return Response.json(resultado)
  } catch (e) {
    if (e instanceof ErroPasta) return Response.json({ erro: e.message }, { status: e.status })
    console.error('google/pastas:', e.message)
    return Response.json({ erro: 'Não foi possível criar a pasta no Drive.' }, { status: 500 })
  }
}
