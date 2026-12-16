// Regras de nome das pastas do Drive. Funções puras, sem acesso a banco nem rede.

// Tira o que o Drive e o Windows não gostam (/ \ : * ? " < > | e caracteres de controle) e limita o tamanho.
export function limparNome(texto, maximo = 100) {
  const limpo = String(texto ?? '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim()
  return limpo.slice(0, maximo).trim().replace(/\.+$/, '') || 'Sem nome'
}

// CLI-0001 - Nome do titular (o código vem primeiro para a pasta ser sempre única)
export function nomePastaTitular(codigo, nome) {
  const prefixo = codigo ? `${limparNome(codigo, 30)} - ` : ''
  return prefixo + limparNome(nome, 100 - prefixo.length)
}

export const nomePastaMarca = (nome) => limparNome(nome)

// Classe 25 - 123456789  (ou "sem número" até o protocolo)
export function nomePastaProcesso(classe, numero) {
  return `${classe ? `Classe ${classe}` : 'Sem classe'} - ${numero || 'sem número'}`
}

export const SUBPASTAS_MARCA = ['Documentos gerais']
