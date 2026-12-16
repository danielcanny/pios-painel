'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '../../lib/supabase'
import { cor, fonte, estilo } from '../../lib/tema'
import { NATUREZAS, FORMAS_APRESENTACAO, RISCOS, TIPOS_ESPECIFICACAO, STATUS_OPCOES, rotulo, novaChave } from '../../lib/campos'
import { urlsDosLogotipos } from '../../lib/logotipos'
import { mascaraCpfCnpj, urlValida, nuloSeVazio, numeroProcessoValido } from '../../lib/validadores'
import FormPagina from './FormPagina'
import Autocomplete from './Autocomplete'
import LogoMarca from './LogoMarca'
import PastaDrive from './PastaDrive'
import { sincronizarPasta } from '../../lib/sincronizarPasta'
import CamposPersonalizados from './CamposPersonalizados'
import { Secao, Grade, Campo, Texto, Area, Selecao, SimNao, Chips, Aviso } from './Campos'

const VAZIO = {
  numero_processo: '', grupo_familia: '', processo_origem_id: null, responsavel_id: '',
  marca_id: null, natureza: '', forma_apresentacao: '',
  viabilidade_data: '', viabilidade_risco: '', viabilidade_parecer_url: '',
  status: 'Em andamento', prazo: '',
  crm_id: '', etiquetas: [], observacoes: '',
}

const novoTitular = (principal) => ({
  chave: novaChave(), titular_id: null, principal, participacao_pct: '',
  declaracao_atividade: false, declaracao_atividade_data: '',
  procuracao_assinada: false, procuracao_data: '', procuracao_url: '',
})

const novaClasse = (principal) => ({
  chave: novaChave(), classe_ncl: '', tipo_especificacao: 'pre_aprovada', especificacao: '', classe_principal: principal,
})

function paraFormulario(p) {
  const f = {}
  for (const k of Object.keys(VAZIO)) f[k] = p[k] ?? VAZIO[k]
  return f
}

function validar(f, titulares, classes) {
  const e = {}
  const listaTitulares = []
  const listaClasses = []

  if (!f.marca_id) e.marca_id = 'Escolha a marca. Se ela ainda não existe, cadastre-a primeiro em Marcas.'
  if (!f.natureza) e.natureza = 'Escolha a natureza.'
  if (!f.forma_apresentacao) e.forma_apresentacao = 'Escolha a forma de apresentação.'
  if (f.numero_processo && !numeroProcessoValido(f.numero_processo)) e.numero_processo = 'O número do processo tem 9 dígitos.'
  for (const campo of ['viabilidade_parecer_url']) {
    if (f[campo].trim() && !urlValida(f[campo])) e[campo] = 'Informe um link válido (https://…).'
  }

  if (titulares.length === 0) listaTitulares.push('Inclua pelo menos um titular.')
  const vistos = new Set()
  for (const t of titulares) {
    if (!t.titular_id) e[`t:${t.chave}`] = 'Escolha o titular.'
    else if (vistos.has(t.titular_id)) e[`t:${t.chave}`] = 'Este titular já foi incluído.'
    vistos.add(t.titular_id)
    if (t.participacao_pct !== '' && (Number(t.participacao_pct) < 0 || Number(t.participacao_pct) > 100)) e[`p:${t.chave}`] = 'Entre 0 e 100.'
    if (t.procuracao_url.trim() && !urlValida(t.procuracao_url)) e[`u:${t.chave}`] = 'Link inválido.'
  }
  if (titulares.length > 0 && titulares.filter(t => t.principal).length !== 1) listaTitulares.push('Defina um, e apenas um, titular principal.')

  const ncls = new Set()
  for (const c of classes) {
    const n = Number(c.classe_ncl)
    if (!Number.isInteger(n) || n < 1 || n > 45) e[`c:${c.chave}:ncl`] = 'Classe de 1 a 45.'
    else if (ncls.has(n)) e[`c:${c.chave}:ncl`] = 'Classe repetida.'
    ncls.add(n)
    if (!c.especificacao.trim()) e[`c:${c.chave}:esp`] = 'Informe a especificação.'
  }

  return { e, listaTitulares, listaClasses }
}

function BotaoPrincipal({ ativo, onClick, texto, textoAtivo }) {
  return (
    <button type="button" onClick={onClick}
      style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', fontSize: '14px', cursor: 'pointer', fontFamily: 'inherit', fontWeight: '500',
        border: `1px solid ${ativo ? cor.primario : cor.bordaCampo}`, background: ativo ? cor.primarioSuave : cor.card, color: ativo ? cor.primarioLink : cor.texto }}>
      {ativo ? textoAtivo : texto}
    </button>
  )
}

function CartaoLinha({ children, onRemover, textoRemover }) {
  return (
    <div style={{ border: `1px solid ${cor.borda}`, borderRadius: '10px', padding: '16px', marginBottom: '12px', background: cor.fundo }}>
      {children}
      {onRemover && (
        <div style={{ marginTop: '12px', textAlign: 'right' }}>
          <button type="button" onClick={onRemover} style={{ background: 'none', border: 'none', cursor: 'pointer', color: cor.perigoTexto, fontSize: '13px', fontWeight: '500', fontFamily: 'inherit' }}>
            {textoRemover}
          </button>
        </div>
      )}
    </div>
  )
}

export default function FormProcesso({ id }) {
  const editando = !!id
  const router = useRouter()
  const [f, setF] = useState(VAZIO)
  const [titulares, setTitulares] = useState([novoTitular(true)])
  const [classes, setClasses] = useState([novaClasse(true)])
  const [extras, setExtras] = useState({})
  const [errosServidor, setErrosServidor] = useState({})
  const [tentou, setTentou] = useState(false)
  const [mensagemErro, setMensagemErro] = useState('')
  const [carregando, setCarregando] = useState(true)
  const [salvando, setSalvando] = useState(false)
  const [naoEncontrado, setNaoEncontrado] = useState(false)
  const [catalogoTitulares, setCatalogoTitulares] = useState([])
  const [perfis, setPerfis] = useState([])
  const [etapas, setEtapas] = useState([])
  const [outrosProcessos, setOutrosProcessos] = useState([])
  const [marcas, setMarcas] = useState([])
  const [drive, setDrive] = useState({ url: '', status: 'sem_pasta' })
  const [logos, setLogos] = useState({})

  useEffect(() => {
    let ativo = true
    async function carregar() {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) { router.push('/login'); return }

      const [tRes, pRes, eRes, procRes, regRes, vincRes, clRes, mcRes] = await Promise.all([
        supabase.from('titulares').select('id, nome_razao_social, cpf_cnpj, codigo_cliente, elegivel_desconto').order('nome_razao_social'),
        supabase.from('perfis').select('id, nome, email'),
        supabase.from('etapas_processo').select('*').order('ordem'),
        supabase.from('processos').select('id, numero_processo, marcas(nome)').order('created_at', { ascending: false }),
        editando ? supabase.from('processos').select('*').eq('id', id).maybeSingle() : Promise.resolve({ data: null }),
        editando ? supabase.from('processo_titulares').select('*').eq('processo_id', id) : Promise.resolve({ data: [] }),
        editando ? supabase.from('processo_classes').select('*').eq('processo_id', id).order('classe_ncl') : Promise.resolve({ data: [] }),
        supabase.from('marcas').select('id, nome, titular_id, logotipo_path, titulares(nome_razao_social, codigo_cliente)').order('nome'),
      ])
      if (!ativo) return

      setCatalogoTitulares(tRes.data || [])
      setPerfis(pRes.data || [])
      setEtapas(eRes.data || [])
      setOutrosProcessos((procRes.data || []).filter(p => p.id !== id))
      setMarcas(mcRes.data || [])
      urlsDosLogotipos((mcRes.data || []).map(m => m.logotipo_path)).then(u => { if (ativo) setLogos(u) })

      if (editando) {
        if (!regRes.data) {
          setNaoEncontrado(true)
        } else {
          setF(paraFormulario(regRes.data))
          setExtras(regRes.data.campos_extras || {})
          setDrive({ url: regRes.data.drive_url || '', status: regRes.data.drive_pasta_status || 'sem_pasta' })
          const linhasT = (vincRes.data || []).map(t => ({
            chave: novaChave(), titular_id: t.titular_id, principal: t.principal, participacao_pct: t.participacao_pct ?? '',
            declaracao_atividade: t.declaracao_atividade, declaracao_atividade_data: t.declaracao_atividade_data || '',
            procuracao_assinada: t.procuracao_assinada, procuracao_data: t.procuracao_data || '', procuracao_url: t.procuracao_url || '',
          }))
          const linhasC = (clRes.data || []).map(c => ({
            chave: novaChave(), classe_ncl: c.classe_ncl, tipo_especificacao: c.tipo_especificacao, especificacao: c.especificacao, classe_principal: c.classe_principal,
          }))
          if (linhasT.length) setTitulares(linhasT)
          if (linhasC.length) setClasses([linhasC[0]])
        }
      } else {
        const marcaDaUrl = new URLSearchParams(window.location.search).get('marca')
        const marcaEscolhida = (mcRes.data || []).find(m => m.id === marcaDaUrl)
        if (marcaEscolhida) {
          setF(prev => ({ ...prev, marca_id: marcaEscolhida.id }))
          setTitulares([{ ...novoTitular(true), titular_id: marcaEscolhida.titular_id }])
        }
      }
      setCarregando(false)
    }
    carregar()
    return () => { ativo = false }
  }, [id, editando, router])

  function mudar(campo, valor) {
    setF(prev => ({ ...prev, [campo]: valor }))
    setErrosServidor(e => { const { [campo]: _removido, ...resto } = e; return resto })
  }

  // Ao escolher a marca, o titular da marca entra como titular principal se a lista ainda estiver vazia.
  function escolherMarca(marcaId) {
    mudar('marca_id', marcaId)
    const m = marcas.find(x => x.id === marcaId)
    if (m && !editando && titulares.length === 1 && !titulares[0].titular_id) atualizarTitular(titulares[0].chave, { titular_id: m.titular_id })
  }

  const atualizarTitular = (chave, patch) => setTitulares(ts => ts.map(t => t.chave === chave ? { ...t, ...patch } : t))
  const definirTitularPrincipal = (chave) => setTitulares(ts => ts.map(t => ({ ...t, principal: t.chave === chave })))
  const removerTitular = (chave) => setTitulares(ts => {
    const resto = ts.filter(t => t.chave !== chave)
    if (resto.length > 0 && !resto.some(t => t.principal)) resto[0] = { ...resto[0], principal: true }
    return resto
  })

  const atualizarClasse = (chave, patch) => setClasses(cs => cs.map(c => c.chave === chave ? { ...c, ...patch } : c))

  async function salvar() {
    setTentou(true)
    setMensagemErro('')
    const { e, listaTitulares, listaClasses } = validar(f, titulares, classes)
    if (Object.keys(e).length > 0 || listaTitulares.length > 0 || listaClasses.length > 0) return

    setSalvando(true)
    const payload = {
      marca_id: f.marca_id,
      numero_processo: f.numero_processo || null,
      grupo_familia: nuloSeVazio(f.grupo_familia),
      processo_origem_id: f.processo_origem_id || null,
      responsavel_id: f.responsavel_id || null,
      natureza: f.natureza,
      forma_apresentacao: f.forma_apresentacao,
      viabilidade_data: nuloSeVazio(f.viabilidade_data),
      viabilidade_risco: nuloSeVazio(f.viabilidade_risco),
      viabilidade_parecer_url: nuloSeVazio(f.viabilidade_parecer_url),
      status: f.status,
      prazo: nuloSeVazio(f.prazo),
      crm_id: nuloSeVazio(f.crm_id),
      etiquetas: f.etiquetas,
      observacoes: nuloSeVazio(f.observacoes),
      campos_extras: extras,
    }

    const linhasTitulares = (processoId) => titulares.map(t => ({
      processo_id: processoId, titular_id: t.titular_id, principal: t.principal,
      participacao_pct: t.participacao_pct === '' ? null : Number(t.participacao_pct),
      declaracao_atividade: t.declaracao_atividade, declaracao_atividade_data: nuloSeVazio(t.declaracao_atividade_data),
      procuracao_assinada: t.procuracao_assinada, procuracao_data: nuloSeVazio(t.procuracao_data), procuracao_url: nuloSeVazio(t.procuracao_url),
    }))
    const linhasClasses = (processoId) => classes.map(c => ({
      processo_id: processoId, classe_ncl: Number(c.classe_ncl), tipo_especificacao: c.tipo_especificacao,
      especificacao: c.especificacao.trim(), classe_principal: true,
    }))

    function falha(error) {
      setSalvando(false)
      if (error.code === '23505' && error.message.includes('processos_numero_unico')) {
        setErrosServidor({ numero_processo: 'Já existe um processo com este número.' })
      } else {
        setMensagemErro('Não foi possível salvar: ' + error.message)
      }
    }

    let processoId = id
    if (!editando) {
      const etapaInicial = etapas.find(et => et.ordem === 1)
      const { data: criado, error } = await supabase.from('processos')
        .insert([{ ...payload, etapa_id: etapaInicial ? etapaInicial.id : null }]).select('id').single()
      if (error) return falha(error)
      processoId = criado.id

      const rT = await supabase.from('processo_titulares').insert(linhasTitulares(criado.id))
      const rC = rT.error ? null : await supabase.from('processo_classes').insert(linhasClasses(criado.id))
      const erroFilhos = rT.error || rC?.error
      if (erroFilhos) {
        await supabase.from('processos').delete().eq('id', criado.id)
        return falha(erroFilhos)
      }
    } else {
      const { error } = await supabase.from('processos').update(payload).eq('id', id)
      if (error) return falha(error)

      // zera o principal antes, para a troca de titular principal não bater no índice de "um só principal"
      const r0 = await supabase.from('processo_titulares').update({ principal: false }).eq('processo_id', id)
      if (r0.error) return falha(r0.error)
      const rU = await supabase.from('processo_titulares').upsert(linhasTitulares(id), { onConflict: 'processo_id,titular_id' })
      if (rU.error) return falha(rU.error)
      const idsMantidos = titulares.map(t => t.titular_id).join(',')
      const rD = await supabase.from('processo_titulares').delete().eq('processo_id', id).not('titular_id', 'in', `(${idsMantidos})`)
      if (rD.error) return falha(rD.error)

      const rX = await supabase.from('processo_classes').delete().eq('processo_id', id)
      if (rX.error) return falha(rX.error)
      const rC = await supabase.from('processo_classes').insert(linhasClasses(id))
      if (rC.error) return falha(rC.error)
    }

    await sincronizarPasta('processo', processoId)
    setSalvando(false)
    router.push('/processos')
  }

  const opcoesTitulares = catalogoTitulares.map(t => ({ id: t.id, titulo: t.nome_razao_social, sub: `${t.codigo_cliente}${t.cpf_cnpj ? ' · ' + mascaraCpfCnpj(t.cpf_cnpj) : ''}` }))
  const opcoesProcessos = outrosProcessos.map(p => ({ id: p.id, titulo: p.marcas?.nome || 'Sem marca', sub: p.numero_processo || 'Sem número' }))
  const opcoesMarcas = marcas.map(m => ({ id: m.id, titulo: m.nome, sub: m.titulares?.nome_razao_social || '' }))
  const marcaEscolhida = marcas.find(m => m.id === f.marca_id)
  const opcoesPerfis = perfis.map(p => ({ value: p.id, label: p.nome || p.email }))
  const escolhidos = titulares.map(t => catalogoTitulares.find(c => c.id === t.titular_id)).filter(Boolean)
  const algumNaoElegivel = escolhidos.some(t => !t.elegivel_desconto)
  const validacao = tentou ? validar(f, titulares, classes) : { e: {}, listaTitulares: [], listaClasses: [] }
  const erros = { ...validacao.e, ...errosServidor }
  const errosListas = { titulares: validacao.listaTitulares, classes: validacao.listaClasses }
  const listaErros = [...Object.values(erros).filter(Boolean), ...errosListas.titulares, ...errosListas.classes, ...(mensagemErro ? [mensagemErro] : [])]

  if (naoEncontrado) {
    return (
      <FormPagina rotulo="Processos" titulo="Processo não encontrado" voltarHref="/processos" voltarTexto="Voltar para processos" onCancelar={() => router.push('/processos')} onSalvar={() => {}}>
        <Aviso tipo="alerta">Este processo não existe ou foi excluído.</Aviso>
      </FormPagina>
    )
  }

  return (
    <FormPagina
      rotulo="Processos"
      titulo={editando ? (marcaEscolhida?.nome || 'Processo') : 'Novo processo'}
      descricao={editando ? 'Dados do pedido, titulares e classe.' : 'Um processo é uma classe de uma marca. Escolha a marca, informe a classe e os titulares. Ele entra na primeira etapa do fluxo (Depósito).'}
      selo={f.numero_processo && <span style={{ fontFamily: fonte.mono, fontSize: '12px', background: cor.fundoSuave, border: `1px solid ${cor.borda}`, borderRadius: '99px', padding: '2px 10px', color: cor.textoSec }}>{f.numero_processo}</span>}
      voltarHref="/processos"
      voltarTexto="Voltar para processos"
      onCancelar={() => router.push('/processos')}
      onSalvar={salvar}
      salvando={salvando}
      carregando={carregando}
      erros={listaErros}
      textoSalvar={editando ? 'Salvar alterações' : 'Cadastrar processo'}
    >
      <Secao titulo="Identificação">
        <Grade>
          <Texto label="Número do processo INPI" value={f.numero_processo} mono
            onChange={v => mudar('numero_processo', v.replace(/\D/g, '').slice(0, 9))} erro={erros.numero_processo}
            placeholder="9 dígitos" dica="Vazio até o depósito. Único quando preenchido." />
          <Campo label="Situação do número">
            <div style={{ ...estilo.input, background: cor.fundoSuave, color: cor.textoSec }}>{f.numero_processo ? 'Depositado' : 'Pendente'}</div>
          </Campo>
          <Texto label="Grupo / família" value={f.grupo_familia} onChange={v => mudar('grupo_familia', v)} dica="Reúne pedidos da mesma marca ou da mesma família de marcas." />
          <Autocomplete label="Processo de origem" opcoes={opcoesProcessos} valor={f.processo_origem_id} limpavel
            onSelect={v => mudar('processo_origem_id', v)} placeholder="Buscar processo…" dica="Reapresentação, divisão ou novo pedido." />
          <Selecao label="Responsável interno" value={f.responsavel_id} onChange={v => mudar('responsavel_id', v)} opcoes={opcoesPerfis} />
        </Grade>
      </Secao>

      <Secao titulo="Marca" descricao="O nome e o logotipo vêm do cadastro da marca. O tipo é definido aqui, em cada processo.">
        <Grade>
          <Autocomplete label="Marca" obrigatorio span={2} opcoes={opcoesMarcas} valor={f.marca_id} placeholder="Buscar marca…"
            onSelect={escolherMarca} erro={erros.marca_id}
            dica={<>Não achou? <Link href="/marcas/novo" style={{ color: cor.primarioLink }}>Cadastrar nova marca</Link>.</>} />
          {marcaEscolhida && (
            <div style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', gap: '12px', padding: '12px', border: `1px solid ${cor.borda}`, borderRadius: '10px', background: cor.fundo }}>
              <LogoMarca url={logos[marcaEscolhida.logotipo_path]} nome={marcaEscolhida.nome} tamanho={56} />
              <div>
                <div style={{ fontWeight: '600', color: cor.texto }}>{marcaEscolhida.nome}</div>
                <div style={{ fontSize: '13px', color: cor.textoSec }}>{marcaEscolhida.titulares?.nome_razao_social} ({marcaEscolhida.titulares?.codigo_cliente})</div>
              </div>
            </div>
          )}
          <Selecao label="Natureza" obrigatorio value={f.natureza} onChange={v => mudar('natureza', v)} opcoes={NATUREZAS} erro={erros.natureza} />
          <Selecao label="Forma de apresentação" obrigatorio value={f.forma_apresentacao} onChange={v => mudar('forma_apresentacao', v)} opcoes={FORMAS_APRESENTACAO} erro={erros.forma_apresentacao} dica="Nominativa, mista, figurativa ou tridimensional. A mesma marca pode ter processos de tipos diferentes." />
          <Texto label="Viabilidade: data" tipo="date" value={f.viabilidade_data} onChange={v => mudar('viabilidade_data', v)} />
          <Selecao label="Viabilidade: risco" value={f.viabilidade_risco} onChange={v => mudar('viabilidade_risco', v)} opcoes={RISCOS} />
          <Texto label="Viabilidade: link do parecer" tipo="url" placeholder="https://" value={f.viabilidade_parecer_url}
            onChange={v => mudar('viabilidade_parecer_url', v)} erro={erros.viabilidade_parecer_url} />
        </Grade>
      </Secao>

      <Secao titulo="Titulares" descricao="Mínimo de um. Um só principal, que é quem emite a GRU. Mais de um titular configura cotitularidade.">
        {errosListas.titulares.map((m, i) => <Aviso key={i} tipo="erro">{m}</Aviso>)}
        {titulares.length > 1 && (
          <Aviso tipo={algumNaoElegivel ? 'alerta' : 'info'}>
            Cotitularidade: o desconto só vale se todos os titulares forem elegíveis.{' '}
            {escolhidos.length === titulares.length && (algumNaoElegivel ? 'Há titular não elegível: sem desconto neste processo.' : 'Todos os titulares escolhidos são elegíveis.')}
          </Aviso>
        )}
        {titulares.map(t => (
          <CartaoLinha key={t.chave} onRemover={titulares.length > 1 ? () => removerTitular(t.chave) : null} textoRemover="Remover titular">
            <Grade colunas={3}>
              <Autocomplete label="Titular" obrigatorio span={2} opcoes={opcoesTitulares} valor={t.titular_id} placeholder="Buscar titular…"
                onSelect={v => atualizarTitular(t.chave, { titular_id: v })} erro={erros[`t:${t.chave}`]} />
              <Campo label="Titular principal">
                <BotaoPrincipal ativo={t.principal} onClick={() => definirTitularPrincipal(t.chave)} texto="Definir como principal" textoAtivo="✓ Principal" />
              </Campo>
              <Texto label="Participação (%)" tipo="number" min="0" max="100" step="0.01" value={t.participacao_pct}
                onChange={v => atualizarTitular(t.chave, { participacao_pct: v })} erro={erros[`p:${t.chave}`]} dica="Uso interno. O INPI não registra." />
              <SimNao label="Declaração de atividade" value={t.declaracao_atividade} onChange={v => atualizarTitular(t.chave, { declaracao_atividade: v })} />
              <Texto label="Data da declaração" tipo="date" value={t.declaracao_atividade_data} onChange={v => atualizarTitular(t.chave, { declaracao_atividade_data: v })} />
              <SimNao label="Procuração assinada" value={t.procuracao_assinada} onChange={v => atualizarTitular(t.chave, { procuracao_assinada: v })} />
              <Texto label="Data da procuração" tipo="date" value={t.procuracao_data} onChange={v => atualizarTitular(t.chave, { procuracao_data: v })} />
              <Texto label="Link da procuração" tipo="url" placeholder="https://" value={t.procuracao_url}
                onChange={v => atualizarTitular(t.chave, { procuracao_url: v })} erro={erros[`u:${t.chave}`]} />
            </Grade>
          </CartaoLinha>
        ))}
        <button type="button" onClick={() => setTitulares(ts => [...ts, novoTitular(false)])} style={{ ...estilo.botaoSecundario, padding: '8px 14px' }}>+ Adicionar titular</button>
      </Secao>

      <Secao titulo="Classe" descricao="Cada processo tem uma única classe. Para outra classe da mesma marca, cadastre outro processo.">
        {classes.map(c => (
          <CartaoLinha key={c.chave}>
            <Grade colunas={3}>
              <Texto label="Classe NCL" obrigatorio tipo="number" min="1" max="45" value={c.classe_ncl}
                onChange={v => atualizarClasse(c.chave, { classe_ncl: v })} erro={erros[`c:${c.chave}:ncl`]} placeholder="1 a 45" />
              <Selecao label="Tipo de especificação" obrigatorio value={c.tipo_especificacao} onChange={v => atualizarClasse(c.chave, { tipo_especificacao: v })}
                opcoes={TIPOS_ESPECIFICACAO} dica="Define o código do serviço da GRU." />
              <Area label="Especificação" obrigatorio span={3} linhas={2} value={c.especificacao}
                onChange={v => atualizarClasse(c.chave, { especificacao: v })} erro={erros[`c:${c.chave}:esp`]} />
            </Grade>
          </CartaoLinha>
        ))}
      </Secao>

      <Secao titulo="Andamento" descricao="Os prazos calculados pela lei (oposição, recurso, concessão e vigência) entram na próxima etapa.">
        <Grade>
          <Selecao label="Status" obrigatorio value={f.status} onChange={v => mudar('status', v)} opcoes={STATUS_OPCOES} />
          <Texto label="Prazo vigente" tipo="date" value={f.prazo} onChange={v => mudar('prazo', v)} />
        </Grade>
      </Secao>

      <Secao titulo="Operação">
        <Grade>
          <Texto label="ID no CRM" value={f.crm_id} onChange={v => mudar('crm_id', v)} />
          <Chips label="Etiquetas" span={2} valores={f.etiquetas} onChange={v => mudar('etiquetas', v)} placeholder="Digite e pressione Enter" />
          <Area label="Observações" span={2} value={f.observacoes} onChange={v => mudar('observacoes', v)} />
        </Grade>
      </Secao>

      {editando && <PastaDrive tipo="processo" id={id} url={drive.url} status={drive.status} />}

      <CamposPersonalizados entidade="processo" valores={extras} onChange={setExtras} />
    </FormPagina>
  )
}
