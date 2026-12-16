// Pede ao servidor para criar/atualizar a pasta no Drive. Nunca lança erro: o cadastro não pode falhar por causa do Drive.
import { supabase } from './supabase'

export async function sincronizarPasta(tipo, id) {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/google/pastas', {
      method: 'POST',
      headers: { Authorization: `Bearer ${session?.access_token || ''}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ tipo, id }),
    })
    const corpo = await res.json().catch(() => ({}))
    if (!res.ok) return { status: 'erro', erro: corpo.erro || 'Não foi possível criar a pasta no Drive.' }
    return corpo
  } catch {
    return { status: 'erro', erro: 'Sem conexão com o servidor. Tente de novo.' }
  }
}
