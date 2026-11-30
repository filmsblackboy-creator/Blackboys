import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.SUPABASE_URL
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY
const KEEP_ALIVE_ID = '00000000-0000-0000-0000-000000000000'

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('ERRO: SUPABASE_URL e SUPABASE_SERVICE_KEY são obrigatórios nas variáveis de ambiente.')
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseServiceKey)

async function keepAlive() {
  console.log('Iniciando script de Keep-Alive para Supabase...')

  try {
    // A tabela keep_alive tem exatamente uma linha fixa; basta atualizar o last_ping.
    // (O INSERT anterior falhava: a tabela não tem coluna ping_status e o id default
    //  conflitava com a chave primária.)
    const { data, error } = await supabase
      .from('keep_alive')
      .update({ last_ping: new Date().toISOString() })
      .eq('id', KEEP_ALIVE_ID)
      .select()

    if (error) throw error

    if (!data || data.length === 0) {
      // Linha ainda não existe (banco novo) — cria uma vez
      const { error: insertError } = await supabase
        .from('keep_alive')
        .insert([{ id: KEEP_ALIVE_ID, last_ping: new Date().toISOString() }])
      if (insertError) throw insertError
    }

    console.log('Ping registrado com sucesso.')
  } catch (error) {
    console.error('Erro crítico no script de Keep-Alive:', error.message)
    process.exit(1)
  }
}

keepAlive()
