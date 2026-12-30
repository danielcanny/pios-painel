'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { supabase } from '../../lib/supabase'
import { cor, estilo } from '../../lib/tema'

const campo = { ...estilo.input, padding: '10px 14px' }
const botao = { ...estilo.botaoPrimario, width: '100%', padding: '11px', fontSize: '15px' }

// Conta nova: sem convite cria um escritório novo (você é o administrador); com convite entra no escritório que convidou.
function Formulario() {
  const router = useRouter()
  const q = useSearchParams()
  const convite = q.get('convite') || ''
  const [nome, setNome] = useState('')
  const [empresa, setEmpresa] = useState('')
  const [email, setEmail] = useState(q.get('email') || '')
  const [senha, setSenha] = useState('')
  const [erro, setErro] = useState('')
  const [carregando, setCarregando] = useState(false)
  const [confirmar, setConfirmar] = useState(false)

  async function criar(e) {
    e.preventDefault()
    setErro('')
    if (senha.length < 8) { setErro('A senha precisa ter pelo menos 8 caracteres.'); return }
    setCarregando(true)
    const dados = { nome: nome.trim() }
    if (convite) dados.convite = convite
    else if (empresa.trim()) dados.empresa = empresa.trim()
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password: senha, options: { data: dados } })
    if (error) {
      setErro(/Convite/i.test(error.message) || /Database error/i.test(error.message)
        ? 'Convite inválido, expirado ou para outro e-mail. Peça um novo convite ao administrador.'
        : error.message.includes('registered') ? 'Este e-mail já tem cadastro. Use "Entrar".' : 'Não foi possível criar a conta. Tente de novo.')
      setCarregando(false)
      return
    }
    if (data.session) router.push('/dashboard')
    else { setConfirmar(true); setCarregando(false) }
  }

  return (
    <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: cor.fundo, padding: '16px', boxSizing: 'border-box' }}>
      <div style={{ background: cor.card, padding: '40px', borderRadius: '16px', border: `1px solid ${cor.borda}`, boxShadow: '0 4px 24px rgba(15,23,42,0.06)', width: '100%', maxWidth: '420px' }}>
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <div style={{ width: '40px', height: '40px', background: cor.primario, borderRadius: '10px', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 12px' }}>
            <span style={{ color: cor.primarioTexto, fontWeight: '700', fontSize: '18px' }}>P</span>
          </div>
          <h1 style={{ fontSize: '22px', fontWeight: '700', color: cor.texto, margin: 0 }}>{convite ? 'Aceitar convite' : 'Criar conta no PIOS'}</h1>
          <p style={{ fontSize: '13px', color: cor.textoSec, marginTop: '4px' }}>
            {convite ? 'Crie sua senha para entrar no escritório que convidou você.' : 'Você será o administrador do seu escritório.'}
          </p>
        </div>

        {confirmar ? (
          <div style={{ textAlign: 'center' }}>
            <h3 style={{ fontSize: '16px', fontWeight: '600', color: cor.texto, marginBottom: '8px' }}>Confirme seu e-mail</h3>
            <p style={{ fontSize: '14px', color: cor.textoSec, marginBottom: '24px' }}>
              Enviamos um link para <strong>{email}</strong>. Clique nele para ativar a conta e depois entre no PIOS.
            </p>
            <Link href="/login" style={{ color: cor.primarioLink, fontSize: '14px' }}>Ir para o login</Link>
          </div>
        ) : (
          <form onSubmit={criar}>
            <div style={{ marginBottom: '14px' }}>
              <label style={{ ...estilo.label, marginBottom: '6px' }}>Seu nome</label>
              <input value={nome} onChange={e => setNome(e.target.value)} required style={campo} />
            </div>
            {!convite && (
              <div style={{ marginBottom: '14px' }}>
                <label style={{ ...estilo.label, marginBottom: '6px' }}>Nome do escritório</label>
                <input value={empresa} onChange={e => setEmpresa(e.target.value)} placeholder="Ex.: Escritório de Marcas" style={campo} />
              </div>
            )}
            <div style={{ marginBottom: '14px' }}>
              <label style={{ ...estilo.label, marginBottom: '6px' }}>E-mail</label>
              <input type="email" value={email} onChange={e => setEmail(e.target.value)} required readOnly={!!convite && !!q.get('email')} style={campo} />
            </div>
            <div style={{ marginBottom: '20px' }}>
              <label style={{ ...estilo.label, marginBottom: '6px' }}>Senha (mínimo 8 caracteres)</label>
              <input type="password" value={senha} onChange={e => setSenha(e.target.value)} required style={campo} />
            </div>
            {erro && <p style={{ color: cor.perigoTexto, fontSize: '13px', marginBottom: '12px' }}>{erro}</p>}
            <button type="submit" disabled={carregando} style={{ ...botao, opacity: carregando ? 0.6 : 1 }}>{carregando ? 'Criando…' : 'Criar conta'}</button>
            <p style={{ textAlign: 'center', fontSize: '13px', color: cor.textoSec, marginTop: '16px' }}>
              Já tem conta? <Link href="/login" style={{ color: cor.primarioLink }}>Entrar</Link>
            </p>
          </form>
        )}
      </div>
    </div>
  )
}

export default function Cadastro() {
  return <Suspense fallback={null}><Formulario /></Suspense>
}
