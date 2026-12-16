'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import Layout from '../components/Layout'
import PageHeader, { Conteudo } from '../components/PageHeader'
import LogoMarca from '../components/LogoMarca'
import { cor, fonte, estilo } from '../../lib/tema'
import { FORMAS_APRESENTACAO, rotulo } from '../../lib/campos'
import { urlsDosLogotipos, removerLogotipo } from '../../lib/logotipos'

const normalizar = (t) => (t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export default function Marcas() {
  const [marcas, setMarcas] = useState([])
  const [logos, setLogos] = useState({})
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState('')
  const [busca, setBusca] = useState('')
  const router = useRouter()

  useEffect(() => {
    let ativo = true
    async function carregar() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { router.push('/login'); return }
      const { data, error } = await supabase.from('marcas')
        .select('*, titulares(nome_razao_social, codigo_cliente), processos(id)').order('created_at', { ascending: false })
      if (!ativo) return
      if (error) setErro('Não foi possível carregar as marcas: ' + error.message)
      setMarcas(data || [])
      setCarregando(false)
      const urls = await urlsDosLogotipos((data || []).map(m => m.logotipo_path))
      if (ativo) setLogos(urls)
    }
    carregar()
    return () => { ativo = false }
  }, [router])

  async function excluir(m) {
    if (!confirm(`Excluir a marca "${m.nome}"?`)) return
    const { error } = await supabase.from('marcas').delete().eq('id', m.id)
    if (error) {
      alert(error.code === '23503'
        ? 'Esta marca tem processos vinculados e não pode ser excluída.'
        : 'Não foi possível excluir: ' + error.message)
      return
    }
    await removerLogotipo(m.logotipo_path)
    setMarcas(lista => lista.filter(x => x.id !== m.id))
  }

  const termo = normalizar(busca)
  const filtradas = marcas.filter(m => !termo || normalizar(`${m.nome} ${m.titulares?.nome_razao_social || ''} ${m.titulares?.codigo_cliente || ''}`).includes(termo))

  return (
    <Layout titulo="Marcas" botaoAcao={{ label: 'Nova marca', onClick: () => router.push('/marcas/novo') }}>
      <PageHeader titulo="Marcas" descricao="Cada titular tem uma ou mais marcas. Cada classe da marca vira um processo depois do protocolo no INPI.">
        <button onClick={() => router.push('/marcas/novo')} style={{ ...estilo.botaoPrimario, padding: '8px 14px' }}>+ Nova marca</button>
      </PageHeader>

      <Conteudo>
        <div style={{ ...estilo.cartao, overflow: 'hidden' }}>
          <div style={{ padding: '12px 16px', borderBottom: `1px solid ${cor.borda}`, display: 'flex', alignItems: 'center', gap: '10px' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={cor.textoClaro} strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
            <input value={busca} onChange={e => setBusca(e.target.value)} placeholder="Marca, titular ou código…"
              style={{ flex: 1, border: 'none', outline: 'none', fontSize: '14px', fontFamily: 'inherit', color: cor.texto, background: 'transparent' }} />
          </div>

          {erro && <p style={{ padding: '16px', color: cor.perigoTexto, fontSize: '14px', margin: 0 }}>{erro}</p>}

          {carregando ? (
            <p style={{ padding: '24px', color: cor.textoSec, fontSize: '14px', margin: 0 }}>Carregando...</p>
          ) : filtradas.length === 0 ? (
            <div style={{ padding: '48px', textAlign: 'center' }}>
              <p style={{ color: cor.textoSec, fontSize: '14px', margin: 0 }}>Nenhuma marca encontrada.</p>
              <button onClick={() => router.push('/marcas/novo')} style={{ marginTop: '12px', color: cor.primarioLink, background: 'none', border: 'none', fontSize: '14px', cursor: 'pointer', fontWeight: '500', fontFamily: 'inherit' }}>
                + Cadastrar primeira marca
              </button>
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ background: cor.fundo, borderBottom: `1px solid ${cor.borda}` }}>
                    <th style={estilo.th}>Marca</th>
                    <th style={estilo.th}>Tipo</th>
                    <th style={estilo.th}>Titular</th>
                    <th style={estilo.th}>Processos</th>
                    <th style={estilo.th}></th>
                  </tr>
                </thead>
                <tbody>
                  {filtradas.map(m => (
                    <tr key={m.id} style={{ borderTop: `1px solid ${cor.borda}` }}>
                      <td style={estilo.td}>
                        <button onClick={() => router.push(`/marcas/${m.id}`)} style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', textAlign: 'left', fontFamily: 'inherit', display: 'flex', alignItems: 'center', gap: '12px' }}>
                          <LogoMarca url={logos[m.logotipo_path]} nome={m.nome} />
                          <span style={{ fontWeight: '600', color: cor.primarioLink }}>{m.nome}</span>
                        </button>
                      </td>
                      <td style={{ ...estilo.td, color: cor.textoSec }}>{rotulo(FORMAS_APRESENTACAO, m.tipo)}</td>
                      <td style={estilo.td}>
                        <div>{m.titulares?.nome_razao_social || '—'}</div>
                        <div style={{ fontFamily: fonte.mono, fontSize: '12px', color: cor.textoSec }}>{m.titulares?.codigo_cliente}</div>
                      </td>
                      <td style={{ ...estilo.td, color: cor.textoSec }}>{m.processos?.length || 0}</td>
                      <td style={{ ...estilo.td, textAlign: 'right' }}>
                        <button onClick={() => excluir(m)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: cor.perigoTexto, fontSize: '13px', fontWeight: '500', fontFamily: 'inherit' }}>Excluir</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!carregando && filtradas.length > 0 && (
            <div style={{ padding: '12px 16px', borderTop: `1px solid ${cor.borda}`, fontSize: '13px', color: cor.textoSec }}>
              Exibindo <strong style={{ color: cor.texto }}>{filtradas.length}</strong> de {marcas.length} marcas
            </div>
          )}
        </div>
      </Conteudo>
    </Layout>
  )
}
