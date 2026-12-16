import { cor } from '../../lib/tema'

// Quadradinho com o logotipo da marca. Sem logotipo, mostra a inicial do nome.
export default function LogoMarca({ url, nome, tamanho = 40 }) {
  const caixa = { width: tamanho, height: tamanho, borderRadius: '8px', border: `1px solid ${cor.borda}`, background: cor.card, flexShrink: 0, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <div style={caixa}><img src={url} alt={`Logotipo de ${nome || 'marca'}`} style={{ width: '100%', height: '100%', objectFit: 'contain' }} /></div>
  }
  return (
    <div style={{ ...caixa, background: cor.fundoSuave, color: cor.textoClaro, fontWeight: '600', fontSize: Math.round(tamanho * 0.42) + 'px' }} aria-hidden="true">
      {(nome || '?').trim().charAt(0).toUpperCase() || '?'}
    </div>
  )
}
