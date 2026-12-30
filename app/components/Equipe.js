'use client'

import { useCallback, useEffect, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { chamar } from '../../lib/api'
import { carregarEmpresa, limparCacheEmpresa, PAPEIS } from '../../lib/empresa'
import { Secao, Aviso, Texto } from './Campos'
import { cor, estilo } from '../../lib/tema'

const linkConvite = (c) => `${window.location.origin}/cadastro?convite=${c.token}&email=${encodeURIComponent(c.email)}`
const celula = { padding: '10px 12px', fontSize: '14px', borderBottom: `1px solid ${cor.borda}`, textAlign: 'left' }

// Nome do escritório + equipe (papéis e convites). Só o administrador altera; os demais apenas veem.
export default function Equipe() {
  const [empresa, setEmpresa] = useState(null)
  const [nome, setNome] = useState('')
  const [membros, setMembros] = useState([])
  const [convites, setConvites] = useState([])
  const [email, setEmail] = useState('')
  const [papel, setPapel] = useState('advogado')
  const [aviso, setAviso] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const [meuId, setMeuId] = useState('')

  const carregar = useCallback(async () => {
    const emp = await carregarEmpresa()
    if (!emp) return
    setEmpresa(emp); setNome(emp.nome)
    const { data: { session } } = await supabase.auth.getSession()
    setMeuId(session?.user?.id || '')
    const [mRes, pRes] = await Promise.all([
      supabase.from('membros').select('usuario_id, papel').order('created_at'),
      supabase.from('perfis').select('id, nome, email'),
    ])
    const perfis = Object.fromEntries((pRes.data || []).map(p => [p.id, p]))
    setMembros((mRes.data || []).map(m => ({ ...m, nome: perfis[m.usuario_id]?.nome || '', email: perfis[m.usuario_id]?.email || '' })))
    if (emp.papel === 'admin') {
      const { data } = await supabase.from('convites').select('id, email, papel, token, expira_em').is('aceito_em', null).gt('expira_em', new Date().toISOString()).order('created_at', { ascending: false })
      setConvites(data || [])
    }
  }, [])

  useEffect(() => {
    const t = setTimeout(carregar, 0)
    return () => clearTimeout(t)
  }, [carregar])

  const ehAdmin = empresa?.papel === 'admin'
  const avisar = (tipo, texto) => setAviso({ tipo, texto })

  async function salvarNome() {
    setOcupado(true); setAviso(null)
    const { error } = await supabase.from('empresas').update({ nome: nome.trim() }).eq('id', empresa.id)
    if (error) avisar('erro', 'Não foi possível salvar o nome.')
    else { limparCacheEmpresa(); avisar('info', 'Nome do escritório salvo.'); await carregar() }
    setOcupado(false)
  }

  async function convidar(e) {
    e.preventDefault()
    setOcupado(true); setAviso(null)
    const { data, error } = await supabase.from('convites').insert({ email: email.trim().toLowerCase(), papel }).select('id, email, papel, token, expira_em').single()
    if (error) avisar('erro', 'Não foi possível criar o convite.')
    else {
      setEmail('')
      try { await navigator.clipboard.writeText(linkConvite(data)); avisar('info', 'Convite criado e link copiado. Envie para a pessoa (vale por 7 dias).') }
      catch { avisar('info', 'Convite criado. Copie o link na lista abaixo e envie para a pessoa (vale por 7 dias).') }
      await carregar()
    }
    setOcupado(false)
  }

  async function copiar(c) {
    try { await navigator.clipboard.writeText(linkConvite(c)); avisar('info', 'Link copiado.') } catch { avisar('erro', 'Não foi possível copiar. Selecione o link e copie à mão.') }
  }

  async function cancelarConvite(c) {
    const { error } = await supabase.from('convites').delete().eq('id', c.id)
    if (error) avisar('erro', 'Não foi possível cancelar o convite.'); else await carregar()
  }

  async function mudarPapel(m, novo) {
    setOcupado(true); setAviso(null)
    try { await chamar('/api/equipe', 'PATCH', { usuarioId: m.usuario_id, papel: novo }); await carregar() } catch (err) { avisar('erro', err.message) }
    setOcupado(false)
  }

  async function remover(m) {
    if (!confirm(`Tirar ${m.nome || m.email} do escritório? A pessoa perde o acesso aos dados.`)) return
    setOcupado(true); setAviso(null)
    try { await chamar('/api/equipe', 'DELETE', { usuarioId: m.usuario_id }); await carregar() } catch (err) { avisar('erro', err.message) }
    setOcupado(false)
  }

  if (!empresa) return null
  return (
    <>
      {aviso && <Aviso tipo={aviso.tipo}>{aviso.texto}</Aviso>}
      <Secao titulo="Escritório" descricao="Os dados do PIOS são separados por escritório: ninguém de fora enxerga os seus clientes, marcas e processos.">
        <div style={{ maxWidth: '420px' }}>
          <Texto label="Nome do escritório" value={nome} onChange={setNome} desabilitado={!ehAdmin} maxLength={120} />
          {ehAdmin
            ? <button type="button" onClick={salvarNome} disabled={ocupado || !nome.trim() || nome.trim() === empresa.nome} style={{ ...estilo.botaoPrimario, padding: '8px 16px', opacity: ocupado || !nome.trim() || nome.trim() === empresa.nome ? 0.6 : 1 }}>Salvar nome</button>
            : <p style={{ fontSize: '13px', color: cor.textoSec, margin: 0 }}>Só o administrador altera o nome.</p>}
        </div>
      </Secao>

      <Secao titulo="Equipe" descricao="Administrador: tudo. Advogado: cadastra e edita processos, titulares e marcas. Financeiro: vê tudo e cuida de contratos e honorários. Somente leitura: apenas consulta.">
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              {membros.map(m => (
                <tr key={m.usuario_id}>
                  <td style={celula}><strong>{m.nome || m.email}</strong>{m.usuario_id === meuId && <span style={{ color: cor.textoSec }}> (você)</span>}<br /><span style={{ fontSize: '12px', color: cor.textoSec }}>{m.email}</span></td>
                  <td style={celula}>
                    {ehAdmin
                      ? <select value={m.papel} disabled={ocupado} onChange={e => mudarPapel(m, e.target.value)} style={{ ...estilo.input, padding: '6px 8px', width: 'auto' }}>
                          {Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                      : PAPEIS[m.papel]}
                  </td>
                  {ehAdmin && <td style={{ ...celula, textAlign: 'right' }}>
                    {m.usuario_id !== meuId && <button type="button" onClick={() => remover(m)} disabled={ocupado} style={{ background: 'none', border: 'none', color: cor.perigoTexto, cursor: 'pointer', fontSize: '13px' }}>Remover</button>}
                  </td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {ehAdmin && (
          <div style={{ marginTop: '20px' }}>
            <p style={{ fontSize: '14px', fontWeight: 600, color: cor.texto, margin: '0 0 8px' }}>Convidar pessoa</p>
            <form onSubmit={convidar} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="email@exemplo.com" required style={{ ...estilo.input, padding: '9px 12px', maxWidth: '280px' }} />
              <select value={papel} onChange={e => setPapel(e.target.value)} style={{ ...estilo.input, padding: '9px 12px', width: 'auto' }}>
                {Object.entries(PAPEIS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
              <button type="submit" disabled={ocupado} style={{ ...estilo.botaoPrimario, padding: '9px 16px', opacity: ocupado ? 0.6 : 1 }}>Criar convite</button>
            </form>
            {convites.length > 0 && (
              <div style={{ marginTop: '14px' }}>
                <p style={{ fontSize: '13px', color: cor.textoSec, margin: '0 0 6px' }}>Convites pendentes</p>
                {convites.map(c => (
                  <div key={c.id} style={{ display: 'flex', gap: '12px', alignItems: 'center', fontSize: '14px', padding: '6px 0' }}>
                    <span style={{ flex: 1 }}>{c.email} · {PAPEIS[c.papel]}</span>
                    <button type="button" onClick={() => copiar(c)} style={{ background: 'none', border: 'none', color: cor.primarioLink, cursor: 'pointer', fontSize: '13px' }}>Copiar link</button>
                    <button type="button" onClick={() => cancelarConvite(c)} style={{ background: 'none', border: 'none', color: cor.perigoTexto, cursor: 'pointer', fontSize: '13px' }}>Cancelar</button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </Secao>
    </>
  )
}
