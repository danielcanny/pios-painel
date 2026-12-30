// Cria e mantém as pastas Titular → Marca → Processo no Drive do escritório. Só roda no servidor.
import { decifrar } from './cripto.js'
import { criarPasta, renomearPasta, renovarAcesso } from './google.js'
import { nomePastaTitular, nomePastaMarca, nomePastaProcesso, SUBPASTAS_MARCA } from '../pastas.js'

export class ErroPasta extends Error {
  constructor(mensagem, status = 500) { super(mensagem); this.status = status }
}

// Token de acesso novo (a cada chamada) e a pasta raiz da conexão do Drive.
export async function obterAcesso(admin, { clientId, clientSecret, fetchFn = fetch }, empresaId) {
  const { data, error } = await admin.from('integracoes_drive').select('refresh_token_cifrado, pasta_raiz_id').eq('empresa_id', empresaId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new ErroPasta('O Google Drive não está conectado. Conecte em Configurações.', 409)
  try {
    const accessToken = await renovarAcesso({ refreshToken: decifrar(data.refresh_token_cifrado), clientId, clientSecret, fetchFn })
    return { accessToken, raizId: data.pasta_raiz_id, empresaId }
  } catch {
    throw new ErroPasta('A autorização do Google expirou. Desconecte e conecte o Drive de novo em Configurações.', 409)
  }
}

const TABELAS = { titular: 'titulares', marca: 'marcas', processo: 'processos' }
const CAMPOS = {
  titular: 'id, codigo_cliente, nome_razao_social, drive_pasta_id, drive_url',
  marca: 'id, nome, titular_id, drive_pasta_id, drive_url',
  processo: 'id, marca_id, numero_processo, drive_pasta_id, drive_url, processo_classes(classe_ncl)',
}

// Garante que a pasta do registro existe (criando as pastas de cima, se faltarem) e que o nome está atualizado.
// Só o próprio registro é renomeado; as pastas de cima são renomeadas quando seus próprios cadastros forem salvos.
async function garantir({ admin, acesso, fetchFn }, tipo, id, renomear) {
  const { data: r, error } = await admin.from(TABELAS[tipo]).select(CAMPOS[tipo]).eq('id', id).eq('empresa_id', acesso.empresaId).maybeSingle()
  if (error) throw new Error(error.message)
  if (!r) throw new ErroPasta('Registro não encontrado.', 404)

  let nome, paiId
  if (tipo === 'titular') {
    nome = nomePastaTitular(r.codigo_cliente, r.nome_razao_social)
    paiId = acesso.raizId
  } else if (tipo === 'marca') {
    nome = nomePastaMarca(r.nome)
    paiId = (await garantir({ admin, acesso, fetchFn }, 'titular', r.titular_id, false)).id
  } else {
    if (!r.marca_id) throw new ErroPasta('O processo não tem marca. Escolha a marca e salve de novo.', 422)
    nome = nomePastaProcesso(r.processo_classes?.[0]?.classe_ncl, r.numero_processo)
    paiId = (await garantir({ admin, acesso, fetchFn }, 'marca', r.marca_id, false)).id
  }

  if (r.drive_pasta_id) {
    if (renomear) await renomearPasta({ accessToken: acesso.accessToken, pastaId: r.drive_pasta_id, nome, fetchFn })
    return { id: r.drive_pasta_id, url: r.drive_url }
  }

  const pasta = await criarPasta({ accessToken: acesso.accessToken, nome, paiId, fetchFn })
  if (tipo === 'marca') {
    for (const sub of SUBPASTAS_MARCA) await criarPasta({ accessToken: acesso.accessToken, nome: sub, paiId: pasta.id, fetchFn })
  }
  const { error: erroGravar } = await admin.from(TABELAS[tipo]).update({ drive_pasta_id: pasta.id, drive_url: pasta.url, drive_pasta_status: 'ok' }).eq('id', id).eq('empresa_id', acesso.empresaId)
  if (erroGravar) throw new Error('Gravação da pasta: ' + erroGravar.message)
  return pasta
}

// Ponto de entrada: devolve { status: 'ok', url } ou { status: 'pendente', erro }.
export async function sincronizarPasta({ admin, acesso, tipo, id, fetchFn = fetch }) {
  try {
    const pasta = await garantir({ admin, acesso, fetchFn }, tipo, id, true)
    await admin.from(TABELAS[tipo]).update({ drive_pasta_status: 'ok' }).eq('id', id).eq('empresa_id', acesso.empresaId)
    return { status: 'ok', url: pasta.url }
  } catch (e) {
    console.error(`pastas/${tipo}:`, e.message)
    await admin.from(TABELAS[tipo]).update({ drive_pasta_status: 'pendente' }).eq('id', id).eq('empresa_id', acesso.empresaId)
    const motivo = e instanceof ErroPasta ? e.message : 'Não foi possível criar a pasta no Drive. Tente de novo; se a pasta foi apagada ou movida no Drive, reconecte o Drive.'
    return { status: 'pendente', erro: motivo }
  }
}
