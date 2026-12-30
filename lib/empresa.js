// Empresa (escritório) e papel de quem está logado. O banco já filtra tudo por empresa;
// aqui só buscamos o necessário para montar caminhos (logotipos) e esconder o que o papel não pode fazer.
import { supabase } from './supabase'

let cache = null // { usuarioId, promessa }

export function limparCacheEmpresa() { cache = null }

export async function carregarEmpresa() {
  const { data: { session } } = await supabase.auth.getSession()
  const usuarioId = session?.user?.id
  if (!usuarioId) return null
  if (cache?.usuarioId === usuarioId) return cache.promessa
  const promessa = (async () => {
    const { data: membro } = await supabase.from('membros').select('empresa_id, papel').eq('usuario_id', usuarioId).maybeSingle()
    if (!membro) return null
    const { data: empresa } = await supabase.from('empresas').select('id, nome').eq('id', membro.empresa_id).maybeSingle()
    return { id: membro.empresa_id, nome: empresa?.nome || '', papel: membro.papel }
  })()
  cache = { usuarioId, promessa }
  promessa.then(r => { if (!r && cache?.promessa === promessa) cache = null })
  return promessa
}

export const PAPEIS = {
  admin: 'Administrador',
  advogado: 'Advogado',
  financeiro: 'Financeiro',
  leitura: 'Somente leitura',
}
export const podeEscrever = (papel) => papel === 'admin' || papel === 'advogado'
export const ehAdmin = (papel) => papel === 'admin'
