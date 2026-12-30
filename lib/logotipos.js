// Logotipos das marcas: ficam no bucket privado "logotipos" do Supabase Storage e são exibidos por link temporário.
import { supabase } from './supabase'
import { carregarEmpresa } from './empresa'

export const BUCKET_LOGOTIPOS = 'logotipos'
export const TAMANHO_MAXIMO = 2 * 1024 * 1024
const EXTENSOES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

// Devolve uma mensagem de erro, ou '' se o arquivo serve.
export function validarLogotipo(arquivo) {
  if (!arquivo) return ''
  if (!EXTENSOES[arquivo.type]) return 'O logotipo deve ser uma imagem PNG, JPG ou WebP.'
  if (arquivo.size > TAMANHO_MAXIMO) return 'O logotipo pode ter no máximo 2 MB.'
  return ''
}

// Envia o arquivo para a pasta da marca (dentro da pasta da empresa) e devolve o caminho gravado no Storage.
export async function enviarLogotipo(marcaId, arquivo) {
  const empresa = await carregarEmpresa()
  if (!empresa) throw new Error('Não foi possível identificar o seu escritório. Entre novamente.')
  const caminho = `${empresa.id}/${marcaId}/${Date.now()}.${EXTENSOES[arquivo.type]}`
  const { error } = await supabase.storage.from(BUCKET_LOGOTIPOS).upload(caminho, arquivo, { contentType: arquivo.type, upsert: false })
  if (error) throw new Error(error.message)
  return caminho
}

export async function removerLogotipo(caminho) {
  if (caminho) await supabase.storage.from(BUCKET_LOGOTIPOS).remove([caminho])
}

// Links temporários (1 hora) para vários caminhos de uma vez. Devolve { caminho: url }.
export async function urlsDosLogotipos(caminhos) {
  const lista = [...new Set((caminhos || []).filter(Boolean))]
  if (lista.length === 0) return {}
  const { data } = await supabase.storage.from(BUCKET_LOGOTIPOS).createSignedUrls(lista, 3600)
  const mapa = {}
  for (const item of data || []) if (item.signedUrl) mapa[item.path] = item.signedUrl
  return mapa
}
