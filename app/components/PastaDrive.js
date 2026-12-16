'use client'

import { useState } from 'react'
import { cor, estilo } from '../../lib/tema'
import { sincronizarPasta } from '../../lib/sincronizarPasta'
import { Secao, Aviso } from './Campos'

// Mostra a pasta do registro no Drive: link, ou botão para criar/tentar de novo.
export default function PastaDrive({ tipo, id, url: urlInicial, status: statusInicial }) {
  const [url, setUrl] = useState(urlInicial || '')
  const [status, setStatus] = useState(statusInicial || 'sem_pasta')
  const [ocupado, setOcupado] = useState(false)
  const [mensagem, setMensagem] = useState('')

  async function criar() {
    setOcupado(true); setMensagem('')
    const r = await sincronizarPasta(tipo, id)
    if (r.status === 'ok') { setStatus('ok'); setUrl(r.url || '') }
    else { if (r.status === 'pendente') setStatus('pendente'); setMensagem(r.erro || 'Não foi possível criar a pasta.') }
    setOcupado(false)
  }

  return (
    <Secao titulo="Pasta no Drive" descricao="Criada automaticamente na pasta do escritório, no Google Drive conectado.">
      {mensagem && <Aviso tipo="alerta">{mensagem}</Aviso>}
      {status === 'ok' && url ? (
        <a href={url} target="_blank" rel="noopener noreferrer" style={{ fontSize: '14px', color: cor.primarioLink }}>Abrir a pasta no Drive</a>
      ) : (
        <div>
          <p style={{ fontSize: '14px', color: cor.textoSec, margin: '0 0 12px' }}>
            {status === 'pendente' ? 'A pasta ainda não foi criada no Drive.' : 'Ainda não há pasta no Drive para este cadastro.'}
          </p>
          <button type="button" onClick={criar} disabled={ocupado} style={{ ...estilo.botaoSecundario, padding: '8px 16px', opacity: ocupado ? 0.6 : 1 }}>
            {ocupado ? 'Criando…' : status === 'pendente' ? 'Tentar de novo' : 'Criar pasta no Drive'}
          </button>
        </div>
      )}
    </Secao>
  )
}
