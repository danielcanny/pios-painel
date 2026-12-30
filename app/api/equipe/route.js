import { supabaseAdmin, contextoDaRequisicao } from '../../../lib/servidor/admin'

export const runtime = 'nodejs'

const PAPEIS = ['admin', 'advogado', 'financeiro', 'leitura']
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Verifica que quem chama é administrador e que o alvo é da mesma empresa.
async function preparar(request) {
  const admin = supabaseAdmin()
  const ctx = await contextoDaRequisicao(request, admin)
  if (!ctx) return { resposta: Response.json({ erro: 'Sessão inválida.' }, { status: 401 }) }
  if (ctx.papel !== 'admin') return { resposta: Response.json({ erro: 'Só o administrador pode gerenciar a equipe.' }, { status: 403 }) }
  const corpo = await request.json().catch(() => ({}))
  if (!UUID.test(String(corpo.usuarioId || ''))) return { resposta: Response.json({ erro: 'Pedido inválido.' }, { status: 400 }) }
  const { data: alvo } = await admin.from('membros').select('usuario_id, papel').eq('empresa_id', ctx.empresaId).eq('usuario_id', corpo.usuarioId).maybeSingle()
  if (!alvo) return { resposta: Response.json({ erro: 'Pessoa não encontrada neste escritório.' }, { status: 404 }) }
  return { admin, ctx, corpo, alvo }
}

// Garante que o escritório nunca fique sem administrador.
async function restaOutroAdmin(admin, empresaId, usuarioId) {
  const { count } = await admin.from('membros').select('usuario_id', { count: 'exact', head: true }).eq('empresa_id', empresaId).eq('papel', 'admin').neq('usuario_id', usuarioId)
  return (count || 0) > 0
}

// Muda o papel de uma pessoa da equipe.
export async function PATCH(request) {
  try {
    const p = await preparar(request)
    if (p.resposta) return p.resposta
    const { admin, ctx, corpo, alvo } = p
    if (!PAPEIS.includes(corpo.papel)) return Response.json({ erro: 'Papel inválido.' }, { status: 400 })
    if (alvo.papel === 'admin' && corpo.papel !== 'admin' && !(await restaOutroAdmin(admin, ctx.empresaId, alvo.usuario_id))) {
      return Response.json({ erro: 'O escritório precisa ter pelo menos um administrador.' }, { status: 409 })
    }
    const { error } = await admin.from('membros').update({ papel: corpo.papel }).eq('empresa_id', ctx.empresaId).eq('usuario_id', alvo.usuario_id)
    if (error) throw new Error(error.message)
    return Response.json({ ok: true })
  } catch (e) {
    console.error('equipe/PATCH:', e.message)
    return Response.json({ erro: 'Não foi possível alterar o papel.' }, { status: 500 })
  }
}

// Tira uma pessoa do escritório (a conta dela continua existindo, mas sem acesso aos dados).
export async function DELETE(request) {
  try {
    const p = await preparar(request)
    if (p.resposta) return p.resposta
    const { admin, ctx, alvo } = p
    if (alvo.papel === 'admin' && !(await restaOutroAdmin(admin, ctx.empresaId, alvo.usuario_id))) {
      return Response.json({ erro: 'O escritório precisa ter pelo menos um administrador.' }, { status: 409 })
    }
    const { error } = await admin.from('membros').delete().eq('empresa_id', ctx.empresaId).eq('usuario_id', alvo.usuario_id)
    if (error) throw new Error(error.message)
    return Response.json({ ok: true })
  } catch (e) {
    console.error('equipe/DELETE:', e.message)
    return Response.json({ erro: 'Não foi possível remover a pessoa.' }, { status: 500 })
  }
}
