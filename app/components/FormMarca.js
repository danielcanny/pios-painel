'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '../../lib/supabase'
import { cor, fonte, estilo } from '../../lib/tema'
import { FORMAS_APRESENTACAO, rotulo } from '../../lib/campos'
import { mascaraCpfCnpj, nuloSeVazio } from '../../lib/validadores'
import { validarLogotipo, enviarLogotipo, removerLogotipo, urlsDosLogotipos } from '../../lib/logotipos'
import FormPagina from './FormPagina'
import Autocomplete from './Autocomplete'
import LogoMarca from './LogoMarca'
import StatusBadge from './StatusBadge'
import PastaDrive from './PastaDrive'
import { sincronizarPasta } from '../../lib/sincronizarPasta'
import { Secao, Grade, Texto, Area, Aviso } from './Campos'

const VAZIO = { titular_id: null, nome: '', observacoes: '' }

function validar(f, arquivo) {
  const e = {}
  if (!f.titular_id) e.titular_id = 'Escolha o titular.'
  if (!f.nome.trim()) e.nome = 'Informe o nome da marca.'
  else if (f.nome.trim().length > 200) e.nome = 'No máximo 200 caracteres.'
  const erroLogo = validarLogotipo(arquivo)
  if (erroLogo) e.logotipo = erroLogo
  return e
}

export default function FormMarca({ id }) {
  const editando = !!id
  const router = useRouter()
  const entradaArquivo = useRef(null)
  const [f, setF] = useState(VAZIO)
  const [titulares, setTitulares] = useState([])
  const [processos, setProcessos] = useState([])
  const [drive, setDrive] = useState({ url: '', status: 'sem_pasta' })
  const [logoPath, setLogoPath] = useState(null)       // logotipo já gravado
  const [logoUrl, setLogoUrl] = useState('')            // link temporário dele
  const [arquivo, setArquivo] = useState(null)          // arquivo novo escolhido
  const [previa, setPrevia] = useState('')
  const [removerLogo, setRemoverLogo] = useState(false)
  const [tentou, setTentou] = useState(false)
  const [mensagemErro, setMensagemErro] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [naoEncontrado, setNaoEncontrado] = useState(false)

  useEffect(() => {
    let ativo = true
    async function carregar() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { router.push('/login'); return }

      const [tRes, mRes, pRes] = await Promise.all([
        supabase.from('titulares').select('id, nome_razao_social, cpf_cnpj, codigo_cliente').order('nome_razao_social'),
        editando ? supabase.from('marcas').select('*').eq('id', id).maybeSingle() : Promise.resolve({ data: null }),
        editando ? supabase.from('processos').select('id, numero_processo, status, forma_apresentacao, etapas_processo(nome), processo_classes(classe_ncl)').eq('marca_id', id).order('created_at') : Promise.resolve({ data: [] }),
      ])
      if (!ativo) return
      setTitulares(tRes.data || [])
      setProcessos(pRes.data || [])

      if (editando) {
        const m = mRes.data
        if (!m) setNaoEncontrado(true)
        else {
          setF({ titular_id: m.titular_id, nome: m.nome, observacoes: m.observacoes || '' })
          setLogoPath(m.logotipo_path)
          setDrive({ url: m.drive_url || '', status: m.drive_pasta_status || 'sem_pasta' })
          if (m.logotipo_path) {
            const urls = await urlsDosLogotipos([m.logotipo_path])
            if (ativo) setLogoUrl(urls[m.logotipo_path] || '')
          }
        }
      } else {
        const titularDaUrl = new URLSearchParams(window.location.search).get('titular')
        if (titularDaUrl) setF(prev => ({ ...prev, titular_id: titularDaUrl }))
      }
      setCarregando(false)
    }
    carregar()
    return () => { ativo = false }
  }, [id, editando, router])

  useEffect(() => () => { if (previa) URL.revokeObjectURL(previa) }, [previa])

  const mudar = (campo, valor) => setF(prev => ({ ...prev, [campo]: valor }))

  function escolherArquivo(e) {
    const novo = e.target.files?.[0] || null
    e.target.value = ''
    if (!novo) return
    setArquivo(novo)
    setRemoverLogo(false)
    setPrevia(URL.createObjectURL(novo))
  }

  async function salvar() {
    setTentou(true)
    setMensagemErro('')
    if (Object.keys(validar(f, arquivo)).length > 0) return

    setSalvando(true)
    const payload = { titular_id: f.titular_id, nome: f.nome.trim(), observacoes: nuloSeVazio(f.observacoes) }
    let marcaId = id
    let avisoLogo = ''

    if (!editando) {
      const { data, error } = await supabase.from('marcas').insert([payload]).select('id').single()
      if (error) { setSalvando(false); setMensagemErro('Não foi possível salvar: ' + error.message); return }
      marcaId = data.id
    } else {
      const { error } = await supabase.from('marcas').update(payload).eq('id', id)
      if (error) { setSalvando(false); setMensagemErro('Não foi possível salvar: ' + error.message); return }
    }

    try {
      if (arquivo) {
        const novoCaminho = await enviarLogotipo(marcaId, arquivo)
        const { error } = await supabase.from('marcas').update({ logotipo_path: novoCaminho }).eq('id', marcaId)
        if (error) throw new Error(error.message)
        if (logoPath) await removerLogotipo(logoPath)
      } else if (removerLogo && logoPath) {
        const { error } = await supabase.from('marcas').update({ logotipo_path: null }).eq('id', marcaId)
        if (error) throw new Error(error.message)
        await removerLogotipo(logoPath)
      }
    } catch (e) {
      avisoLogo = 'A marca foi salva, mas o logotipo não foi enviado (' + e.message + '). Abra a marca para tentar de novo.'
    }

    await sincronizarPasta('marca', marcaId)
    setSalvando(false)
    if (avisoLogo) {
      alert(avisoLogo)
      router.push(`/marcas/${marcaId}`)
      return
    }
    router.push(editando ? '/marcas' : `/marcas/${marcaId}`)
  }

  const erros = tentou ? validar(f, arquivo) : {}
  const listaErros = [...Object.values(erros), ...(mensagemErro ? [mensagemErro] : [])]
  const opcoesTitulares = titulares.map(t => ({ id: t.id, titulo: t.nome_razao_social, sub: `${t.codigo_cliente}${t.cpf_cnpj ? ' · ' + mascaraCpfCnpj(t.cpf_cnpj) : ''}` }))
  const urlExibida = previa || (removerLogo ? '' : logoUrl)

  if (naoEncontrado) {
    return (
      <FormPagina rotulo="Marcas" titulo="Marca não encontrada" voltarHref="/marcas" voltarTexto="Voltar para marcas" onCancelar={() => router.push('/marcas')} onSalvar={() => {}}>
        <Aviso tipo="alerta">Esta marca não existe ou foi excluída.</Aviso>
      </FormPagina>
    )
  }

  return (
    <FormPagina
      rotulo="Marcas"
      titulo={editando ? (f.nome || 'Marca') : 'Nova marca'}
      descricao={editando ? 'Dados da marca e processos por classe.' : 'Cadastre a marca do titular. Os processos (um por classe) são criados depois, a partir dela.'}
      selo={editando && <LogoMarca url={urlExibida} nome={f.nome} tamanho={44} />}
      voltarHref="/marcas"
      voltarTexto="Voltar para marcas"
      onCancelar={() => router.push('/marcas')}
      onSalvar={salvar}
      salvando={salvando}
      carregando={carregando}
      erros={listaErros}
      textoSalvar={editando ? 'Salvar alterações' : 'Cadastrar marca'}
    >
      <Secao titulo="Marca">
        <Grade>
          <Autocomplete label="Titular" obrigatorio span={2} opcoes={opcoesTitulares} valor={f.titular_id} placeholder="Buscar titular…"
            onSelect={v => mudar('titular_id', v)} erro={erros.titular_id} />
          <Texto label="Nome da marca" obrigatorio span={2} value={f.nome} onChange={v => mudar('nome', v)} erro={erros.nome} dica="Elemento nominativo. O tipo (nominativa, mista, figurativa ou tridimensional) é definido em cada processo." />
          <Area label="Observações" span={2} value={f.observacoes} onChange={v => mudar('observacoes', v)} />
        </Grade>
      </Secao>

      <Secao titulo="Logotipo" descricao="Opcional. PNG, JPG ou WebP, até 2 MB. Aparece ao lado da marca nas telas do sistema.">
        <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
          <LogoMarca url={urlExibida} nome={f.nome} tamanho={96} />
          <div>
            <input ref={entradaArquivo} type="file" accept="image/png,image/jpeg,image/webp" onChange={escolherArquivo} style={{ display: 'none' }} />
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" onClick={() => entradaArquivo.current?.click()} style={{ ...estilo.botaoSecundario, padding: '8px 16px' }}>
                {urlExibida ? 'Trocar logotipo' : 'Escolher logotipo'}
              </button>
              {(arquivo || (logoPath && !removerLogo)) && (
                <button type="button" onClick={() => { setArquivo(null); setPrevia(''); if (logoPath) setRemoverLogo(true) }}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: cor.perigoTexto, fontSize: '13px', fontWeight: '500', fontFamily: 'inherit' }}>
                  Remover
                </button>
              )}
            </div>
            {arquivo && <p style={{ fontSize: '13px', color: cor.textoSec, margin: '8px 0 0' }}>{arquivo.name} · será enviado ao salvar.</p>}
            {removerLogo && !arquivo && <p style={{ fontSize: '13px', color: cor.textoSec, margin: '8px 0 0' }}>O logotipo será removido ao salvar.</p>}
            {erros.logotipo && <p style={{ fontSize: '13px', color: cor.perigoTexto, margin: '8px 0 0' }}>{erros.logotipo}</p>}
          </div>
        </div>
      </Secao>

      {editando && <PastaDrive tipo="marca" id={id} url={drive.url} status={drive.status} />}

      {editando && (
        <Secao titulo="Processos desta marca" descricao="Cada classe é um processo. O número do INPI só existe depois do protocolo.">
          {processos.length === 0 ? (
            <p style={{ fontSize: '14px', color: cor.textoSec, margin: '0 0 12px' }}>Nenhum processo ainda.</p>
          ) : (
            <div style={{ overflowX: 'auto', marginBottom: '12px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '14px' }}>
                <thead>
                  <tr style={{ background: cor.fundo, borderBottom: `1px solid ${cor.borda}` }}>
                    <th style={estilo.th}>Classe</th>
                    <th style={estilo.th}>Tipo</th>
                    <th style={estilo.th}>Nº do processo</th>
                    <th style={estilo.th}>Etapa</th>
                    <th style={estilo.th}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {processos.map(p => (
                    <tr key={p.id} style={{ borderTop: `1px solid ${cor.borda}` }}>
                      <td style={estilo.td}>
                        <Link href={`/processos/${p.id}/editar`} style={{ fontWeight: '600', color: cor.primarioLink, textDecoration: 'none' }}>
                          {p.processo_classes?.[0]?.classe_ncl ? `Classe ${p.processo_classes[0].classe_ncl}` : 'Sem classe'}
                        </Link>
                      </td>
                      <td style={{ ...estilo.td, color: cor.textoSec }}>{rotulo(FORMAS_APRESENTACAO, p.forma_apresentacao)}</td>
                      <td style={{ ...estilo.td, fontFamily: fonte.mono, fontSize: '12px', color: p.numero_processo ? cor.texto : cor.textoSec }}>{p.numero_processo || 'A protocolar'}</td>
                      <td style={{ ...estilo.td, color: cor.textoSec }}>{p.etapas_processo?.nome || '—'}</td>
                      <td style={estilo.td}><StatusBadge status={p.status || 'Em andamento'} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Link href={`/processos/novo?marca=${id}`} style={{ ...estilo.botaoSecundario, padding: '8px 14px', textDecoration: 'none', display: 'inline-block' }}>+ Novo processo para esta marca</Link>
        </Secao>
      )}
    </FormPagina>
  )
}
