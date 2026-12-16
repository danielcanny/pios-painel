'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import Layout from '../components/Layout'
import PageHeader, { Conteudo } from '../components/PageHeader'
import { Secao, Aviso } from '../components/Campos'
import { cor, estilo } from '../../lib/tema'

const MOTIVOS = {
  negado: 'A conexão foi cancelada ou negada na janela do Google.',
  estado: 'A conexão expirou ou não pôde ser confirmada. Tente de novo.',
  semtoken: 'O Google não devolveu a autorização permanente. Remova o PIOS em myaccount.google.com/permissions e tente de novo.',
  escopo: 'O acesso ao Drive não foi concedido. Na janela do Google, mantenha marcada a permissão de arquivos do Drive.',
  falha: 'Não foi possível concluir a conexão. Tente de novo.',
}

async function chamar(caminho, metodo = 'GET') {
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch(caminho, { method: metodo, headers: { Authorization: `Bearer ${session?.access_token || ''}` } })
  const corpo = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(corpo.erro || 'Erro inesperado.')
  return corpo
}

export default function Configuracoes() {
  const router = useRouter()
  const [drive, setDrive] = useState(null)
  const [aviso, setAviso] = useState(null)
  const [ocupado, setOcupado] = useState(false)

  useEffect(() => {
    let ativo = true
    async function carregar() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { router.push('/login'); return }

      const q = new URLSearchParams(window.location.search)
      if (q.get('drive') === 'ok') setAviso({ tipo: 'info', texto: 'Google Drive conectado. A pasta PIOS foi criada.' })
      if (q.get('drive') === 'erro') setAviso({ tipo: 'erro', texto: MOTIVOS[q.get('motivo')] || MOTIVOS.falha })
      if (q.get('drive')) window.history.replaceState(null, '', '/configuracoes')

      try {
        const estado = await chamar('/api/google/status')
        if (ativo) setDrive(estado)
      } catch (e) {
        if (ativo) { setDrive({ conectado: false, indisponivel: true }); setAviso({ tipo: 'erro', texto: e.message }) }
      }
    }
    carregar()
    return () => { ativo = false }
  }, [router])

  async function conectar() {
    setOcupado(true); setAviso(null)
    try {
      const { url } = await chamar('/api/google/conectar', 'POST')
      window.location.href = url
    } catch (e) {
      setAviso({ tipo: 'erro', texto: e.message }); setOcupado(false)
    }
  }

  async function desconectar() {
    if (!confirm('Desconectar o Google Drive? As pastas e arquivos que já estão no Drive não são apagados.')) return
    setOcupado(true); setAviso(null)
    try {
      setDrive(await chamar('/api/google/desconectar', 'POST'))
      setAviso({ tipo: 'info', texto: 'Google Drive desconectado.' })
    } catch (e) {
      setAviso({ tipo: 'erro', texto: e.message })
    }
    setOcupado(false)
  }

  return (
    <Layout titulo="Configurações">
      <PageHeader titulo="Configurações" descricao="Integrações e preferências do sistema." />
      <Conteudo>
        {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
        <Secao titulo="Google Drive" descricao="O PIOS cria uma pasta PIOS na conta conectada e organiza dentro dela as pastas de clientes e processos. Ele só acessa o que ele mesmo cria.">
          {drive === null ? (
            <p style={{ fontSize: '14px', color: cor.textoSec, margin: 0 }}>Carregando…</p>
          ) : drive.conectado ? (
            <div>
              <p style={{ fontSize: '14px', color: cor.texto, margin: '0 0 4px' }}>
                <span style={{ display: 'inline-block', width: '8px', height: '8px', borderRadius: '50%', background: cor.sucesso, marginRight: '8px' }} />
                Conectado como <strong>{drive.conta}</strong>
              </p>
              {drive.pastaUrl && (
                <p style={{ margin: '0 0 16px' }}>
                  <a href={drive.pastaUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: '14px', color: cor.primarioLink }}>Abrir a pasta PIOS no Drive</a>
                </p>
              )}
              <button type="button" onClick={desconectar} disabled={ocupado} style={{ ...estilo.botaoSecundario, padding: '8px 16px', opacity: ocupado ? 0.6 : 1 }}>Desconectar</button>
            </div>
          ) : (
            <div>
              <p style={{ fontSize: '14px', color: cor.textoSec, margin: '0 0 16px' }}>Nenhuma conta conectada. Use uma conta Google do escritório.</p>
              <button type="button" onClick={conectar} disabled={ocupado || drive.indisponivel} style={{ ...estilo.botaoPrimario, padding: '9px 18px', opacity: ocupado || drive.indisponivel ? 0.6 : 1 }}>
                {ocupado ? 'Abrindo o Google…' : 'Conectar ao Drive'}
              </button>
            </div>
          )}
        </Secao>
      </Conteudo>
    </Layout>
  )
}
