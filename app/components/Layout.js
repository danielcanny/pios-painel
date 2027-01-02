'use client'
import { useState, useEffect } from 'react'
import Link from 'next/link'
import { useRouter, usePathname } from 'next/navigation'
import { supabase } from '../../lib/supabase'
import { cor, fonte } from '../../lib/tema'
import { carregarEmpresa, limparCacheEmpresa, PAPEIS } from '../../lib/empresa'

const ICONE_CONFIG = 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z M15 12a3 3 0 11-6 0 3 3 0 016 0z'

// Menu principal (horizontal no computador; lista no celular).
const itens = [
  { label: 'Painel', href: '/dashboard', svg: 'M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z' },
  { label: 'Clientes', href: '/titulares', svg: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' },
  { label: 'Processos', href: '/processos', svg: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z' },
]
const itemConfig = { label: 'Configurações', href: '/configuracoes', svg: ICONE_CONFIG }
// Itens que a busca (Ctrl K) também encontra.
const itensBuscaveis = [...itens, itemConfig]

function Icon({ path }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      {path.split(' M').map((d, i) => (
        <path key={i} d={i === 0 ? d : 'M' + d} />
      ))}
    </svg>
  )
}

export default function Layout({ children, titulo, botaoAcao }) {
  const [busca, setBusca] = useState(false)
  const [termo, setTermo] = useState('')
  const [usuario, setUsuario] = useState(null)
  const [empresa, setEmpresa] = useState(null)
  const [totalProcessos, setTotalProcessos] = useState(null)
  const [resultados, setResultados] = useState([])
  const [movel, setMovel] = useState(false)
  const [menuAberto, setMenuAberto] = useState(false)
  const [contaAberta, setContaAberta] = useState(false)
  const router = useRouter()
  const pathname = usePathname()

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) setUsuario(session.user)
    })
    carregarEmpresa().then(setEmpresa)
    supabase.from('processos').select('*', { count: 'exact', head: true }).then(({ count }) => {
      if (count !== null) setTotalProcessos(count)
    })
  }, [])

  // Celular: menu em lista, botões só com ícone.
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const atualizar = () => setMovel(mq.matches)
    atualizar()
    mq.addEventListener('change', atualizar)
    return () => mq.removeEventListener('change', atualizar)
  }, [])

  useEffect(() => {
    const t = termo.replace(/[,()%*\\]/g, '').trim()
    if (t.length < 2) return
    let ativo = true
    const espera = setTimeout(async () => {
      const [mRes, pRes] = await Promise.all([
        supabase.from('marcas').select('id, nome').ilike('nome', `%${t}%`).limit(4),
        supabase.from('processos').select('id, numero_processo, marcas(nome)').ilike('numero_processo', `%${t}%`).limit(4),
      ])
      const lista = [
        ...(mRes.data || []).map(m => ({ chave: 'm' + m.id, href: `/marcas/${m.id}`, titulo: m.nome, sub: 'Marca' })),
        ...(pRes.data || []).map(p => ({ chave: 'p' + p.id, href: `/processos/${p.id}/editar`, titulo: p.marcas?.nome || 'Processo', sub: p.numero_processo })),
      ]
      if (ativo) setResultados(lista)
    }, 250)
    return () => { ativo = false; clearTimeout(espera) }
  }, [termo])

  useEffect(() => {
    function aoPressionar(e) {
      if (e.key === 'k' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        setTermo('')
        setBusca(v => !v)
      }
      if (e.key === 'Escape') { setBusca(false); setMenuAberto(false); setContaAberta(false) }
    }
    document.addEventListener('keydown', aoPressionar)
    return () => document.removeEventListener('keydown', aoPressionar)
  }, [])

  async function sair() {
    await supabase.auth.signOut()
    limparCacheEmpresa()
    router.push('/login')
  }

  function abrirBusca() {
    setTermo('')
    setMenuAberto(false)
    setContaAberta(false)
    setBusca(true)
  }

  function ir(href) {
    setMenuAberto(false)
    setContaAberta(false)
    router.push(href)
  }

  const iniciais = usuario?.email?.substring(0, 2).toUpperCase() || 'U'
  const papel = PAPEIS[empresa?.papel] || ''
  const ativoEm = (href) => pathname === href || pathname.startsWith(href + '/')
  const itensBusca = itensBuscaveis.filter(i => i.label.toLowerCase().includes(termo.toLowerCase()))
  const processosBusca = termo.trim().length >= 2 ? resultados : []
  const botaoIcone = { background: 'none', border: 'none', cursor: 'pointer', color: cor.menuTexto, padding: '8px', display: 'flex', borderRadius: '8px', fontFamily: 'inherit', minWidth: '40px', minHeight: '40px', alignItems: 'center', justifyContent: 'center' }

  function LinkMenu({ item, vertical }) {
    const ativo = ativoEm(item.href)
    return (
      <Link href={item.href} onClick={() => setMenuAberto(false)} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: vertical ? '12px 16px' : '8px 12px', fontSize: '14px', textDecoration: 'none', color: ativo ? cor.menuTextoAtivo : cor.menuTexto, background: ativo ? cor.menuItemAtivo : 'transparent', fontWeight: ativo ? '500' : '400', borderRadius: '8px', whiteSpace: 'nowrap' }}>
        <span style={{ display: 'flex', color: ativo ? cor.primario : cor.menuTexto }}><Icon path={item.svg} /></span>
        <span>{item.label}</span>
        {item.href === '/processos' && totalProcessos !== null && (
          <span style={{ fontSize: '12px', color: cor.menuTexto, marginLeft: vertical ? 'auto' : '2px' }}>{totalProcessos}</span>
        )}
      </Link>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100dvh', background: cor.fundo, overflow: 'hidden', fontFamily: 'inherit', color: cor.texto }}>

      <header style={{ background: cor.menu, borderBottom: `1px solid ${cor.menuBorda}`, padding: movel ? '0 8px' : '0 16px', height: '56px', display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, position: 'relative', zIndex: 30 }}>
        {movel && (
          <button onClick={() => { setMenuAberto(v => !v); setContaAberta(false) }} aria-label="Abrir menu" aria-expanded={menuAberto} style={botaoIcone}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M3 6h18M3 12h18M3 18h18" /></svg>
          </button>
        )}

        <Link href="/dashboard" style={{ display: 'flex', alignItems: 'center', gap: '10px', textDecoration: 'none', minWidth: 0, marginRight: movel ? 0 : '16px' }}>
          <div style={{ width: '32px', height: '32px', background: cor.primario, borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <span style={{ color: cor.primarioTexto, fontSize: '14px', fontWeight: '700' }}>P</span>
          </div>
          <div style={{ minWidth: 0 }}>
            <p style={{ fontSize: '14px', fontWeight: '600', color: cor.menuTextoAtivo, margin: 0, lineHeight: 1.2 }}>PIOS</p>
            <p style={{ fontSize: '11px', color: cor.menuTexto, margin: 0, lineHeight: 1.2, maxWidth: movel ? '120px' : '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{empresa?.nome || 'Gestão de marcas'}</p>
          </div>
        </Link>

        {!movel && (
          <nav aria-label="Menu principal" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            {itens.map(item => <LinkMenu key={item.href} item={item} />)}
          </nav>
        )}

        <div style={{ flex: 1 }} />

        <button onClick={abrirBusca} aria-label="Buscar" title="Buscar (Ctrl K)" style={movel ? botaoIcone : { display: 'flex', alignItems: 'center', gap: '8px', background: 'rgba(255,255,255,0.06)', border: `1px solid ${cor.menuBorda}`, borderRadius: '8px', padding: '7px 12px', width: '280px', fontSize: '13px', color: cor.menuTexto, cursor: 'pointer', fontFamily: 'inherit' }}>
          <svg width={movel ? 18 : 14} height={movel ? 18 : 14} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
          {!movel && <span style={{ flex: 1, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Buscar marca ou processo…</span>}
          {!movel && <span style={{ fontSize: '11px', background: 'rgba(255,255,255,0.10)', borderRadius: '4px', padding: '1px 6px' }}>Ctrl K</span>}
        </button>

        {!movel && (
          <button aria-label="Notificações" style={botaoIcone}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 01-3.46 0"/></svg>
          </button>
        )}

        {!movel && (
          <Link href={itemConfig.href} aria-label="Configurações" title="Configurações" style={{ ...botaoIcone, color: ativoEm(itemConfig.href) ? cor.primario : cor.menuTexto }}>
            <Icon path={itemConfig.svg} />
          </Link>
        )}

        {botaoAcao && (
          <button onClick={botaoAcao.onClick} aria-label={botaoAcao.label} style={{ background: cor.primario, color: cor.primarioTexto, border: 'none', borderRadius: '8px', padding: movel ? '0' : '8px 16px', width: movel ? '40px' : 'auto', height: movel ? '40px' : 'auto', fontSize: movel ? '20px' : '14px', fontWeight: '600', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontFamily: 'inherit', whiteSpace: 'nowrap', flexShrink: 0 }}>
            {movel ? '+' : `+ ${botaoAcao.label}`}
          </button>
        )}

        <button onClick={() => { setContaAberta(v => !v); setMenuAberto(false) }} aria-label="Conta" aria-expanded={contaAberta} style={{ ...botaoIcone, padding: 0 }}>
          <span style={{ width: '32px', height: '32px', background: 'rgba(255,255,255,0.10)', borderRadius: '8px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: cor.menuTextoAtivo, fontSize: '12px', fontWeight: '600' }}>{iniciais}</span>
        </button>

        {contaAberta && (
          <div style={{ position: 'absolute', top: '52px', right: movel ? '8px' : '16px', background: cor.card, border: `1px solid ${cor.borda}`, borderRadius: '12px', boxShadow: '0 12px 32px rgba(0,0,0,0.2)', width: '260px', maxWidth: 'calc(100vw - 16px)', padding: '8px', zIndex: 40 }}>
            <div style={{ padding: '8px 12px', borderBottom: `1px solid ${cor.borda}`, marginBottom: '4px' }}>
              <p style={{ fontSize: '13px', fontWeight: '500', color: cor.texto, margin: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{usuario?.email || ''}</p>
              {papel && <p style={{ fontSize: '11px', color: cor.textoSec, margin: '2px 0 0' }}>{papel}</p>}
            </div>
            {movel && (
              <button onClick={() => ir(itemConfig.href)} style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '12px', background: 'none', border: 'none', borderRadius: '8px', fontSize: '14px', color: cor.texto, cursor: 'pointer', fontFamily: 'inherit' }}>
                <span style={{ display: 'flex', color: cor.textoSec }}><Icon path={itemConfig.svg} /></span>Configurações
              </button>
            )}
            <button onClick={sair} style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '12px', background: 'none', border: 'none', borderRadius: '8px', fontSize: '14px', color: cor.texto, cursor: 'pointer', fontFamily: 'inherit' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4M16 17l5-5-5-5M21 12H9" /></svg>
              Sair
            </button>
          </div>
        )}

        {movel && menuAberto && (
          <nav aria-label="Menu principal" style={{ position: 'absolute', top: '56px', left: 0, right: 0, background: cor.menu, borderBottom: `1px solid ${cor.menuBorda}`, padding: '8px', zIndex: 40 }}>
            {itens.map(item => <LinkMenu key={item.href} item={item} vertical />)}
          </nav>
        )}
      </header>

      {(menuAberto || contaAberta) && (
        <div onClick={() => { setMenuAberto(false); setContaAberta(false) }} style={{ position: 'fixed', inset: 0, top: '56px', zIndex: 20 }} />
      )}

      <main style={{ flex: 1, overflowY: 'auto', minWidth: 0 }}>
        {children}
      </main>

      {busca && (
        <div onClick={() => setBusca(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(18,18,20,0.45)', zIndex: 50, display: 'flex', alignItems: 'flex-start', justifyContent: 'center', paddingTop: movel ? '64px' : '96px' }}>
          <div onClick={(e) => e.stopPropagation()} style={{ background: cor.card, borderRadius: '12px', boxShadow: '0 20px 60px rgba(0,0,0,0.25)', width: '100%', maxWidth: '480px', margin: '0 16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '12px 16px', borderBottom: `1px solid ${cor.borda}` }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke={cor.textoClaro} strokeWidth="2"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
              <input autoFocus value={termo} onChange={e => setTermo(e.target.value)} placeholder="Buscar marca, nº do processo ou página…" style={{ flex: 1, border: 'none', outline: 'none', fontSize: '16px', fontFamily: 'inherit', color: cor.texto, background: 'transparent', minWidth: 0 }} />
            </div>
            <div style={{ padding: '8px', maxHeight: '60vh', overflowY: 'auto' }}>
              {processosBusca.length > 0 && (
                <>
                  <p style={{ padding: '4px 12px', fontSize: '11px', fontWeight: '500', color: cor.textoSec, margin: 0 }}>Marcas e processos</p>
                  {processosBusca.map(p => (
                    <button key={p.chave} onClick={() => { router.push(p.href); setBusca(false) }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', width: '100%', padding: '10px 12px', background: 'none', border: 'none', borderRadius: '8px', fontSize: '14px', color: cor.texto, cursor: 'pointer', fontFamily: 'inherit' }}>
                      <span style={{ fontWeight: '500' }}>{p.titulo}</span>
                      <span style={{ fontFamily: fonte.mono, fontSize: '12px', color: cor.textoSec }}>{p.sub}</span>
                    </button>
                  ))}
                  <p style={{ padding: '8px 12px 4px', fontSize: '11px', fontWeight: '500', color: cor.textoSec, margin: 0 }}>Páginas</p>
                </>
              )}
              {itensBusca.length === 0 && processosBusca.length === 0 && <p style={{ padding: '8px 12px', fontSize: '14px', color: cor.textoSec, margin: 0 }}>Nenhum resultado.</p>}
              {itensBusca.map(item => (
                <button key={item.href} onClick={() => { router.push(item.href); setBusca(false) }} style={{ display: 'flex', alignItems: 'center', gap: '10px', width: '100%', padding: '10px 12px', background: 'none', border: 'none', borderRadius: '8px', fontSize: '14px', color: cor.texto, cursor: 'pointer', fontFamily: 'inherit' }}>
                  <span style={{ display: 'flex', color: cor.textoSec }}><Icon path={item.svg} /></span>
                  <span>{item.label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
