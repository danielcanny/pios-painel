-- M2: cria a empresa inicial, coloca TODOS os dados atuais nela e adiciona empresa_id em todas as tabelas
-- Cada tabela passa a ter empresa_id obrigatório, preenchido automaticamente com a empresa de quem grava.

do $$
declare
  v_emp uuid;
  v_t text;
begin
  insert into public.empresas (nome) values ('Escritório principal') returning id into v_emp;

  insert into public.membros (empresa_id, usuario_id, papel)
  select v_emp, id, 'admin' from auth.users;

  foreach v_t in array array[
    'titulares','marcas','processos','processo_titulares','processo_classes',
    'etapas_processo','campos_personalizados','taxas_inpi','prazos','movimentacoes',
    'documentos','contratos','honorarios','contrato_processos','historico_chat','integracoes_drive'
  ] loop
    execute format('alter table public.%I add column empresa_id uuid references public.empresas(id) on delete cascade', v_t);
    execute format('update public.%I set empresa_id = %L', v_t, v_emp);
    execute format('alter table public.%I alter column empresa_id set not null', v_t);
    execute format('alter table public.%I alter column empresa_id set default public.empresa_atual()', v_t);
    execute format('create index on public.%I (empresa_id)', v_t);
  end loop;

  -- o contador de códigos CLI-xxxx continua de onde parou
  insert into public.empresa_contadores (empresa_id, nome, valor)
  select v_emp, 'titular',
         coalesce(max(nullif(regexp_replace(codigo_cliente, '\D', '', 'g'), '')::int), 0)
  from public.titulares;
end $$;
