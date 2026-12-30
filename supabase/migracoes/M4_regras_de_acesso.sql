-- M4: regras de acesso (RLS) por empresa e por papel
-- admin: tudo | advogado: lê e grava dados de processos | financeiro: lê tudo, grava só o financeiro | leitura: só lê

do $$
declare
  r record;
  t text;
begin
  -- remove as regras antigas ("qualquer usuário logado vê tudo")
  for r in
    select schemaname, tablename, policyname from pg_policies
    where schemaname = 'public' and tablename = any(array[
      'titulares','marcas','processos','processo_titulares','processo_classes','etapas_processo',
      'campos_personalizados','taxas_inpi','prazos','movimentacoes','documentos','contratos',
      'honorarios','contrato_processos','historico_chat'])
  loop
    execute format('drop policy %I on %I.%I', r.policyname, r.schemaname, r.tablename);
  end loop;

  -- dados de processo: todos da empresa leem; admin e advogado gravam
  foreach t in array array['titulares','marcas','processos','processo_titulares','processo_classes',
                           'taxas_inpi','prazos','movimentacoes','documentos'] loop
    execute format('create policy ver_empresa on public.%I for select to authenticated using (empresa_id = (select public.empresa_atual()))', t);
    execute format('create policy gravar_empresa on public.%I for all to authenticated using (empresa_id = (select public.empresa_atual()) and (select public.pode_escrever())) with check (empresa_id = (select public.empresa_atual()) and (select public.pode_escrever()))', t);
  end loop;

  -- configurações (etapas, campos personalizados): todos leem; só admin altera
  foreach t in array array['etapas_processo','campos_personalizados'] loop
    execute format('create policy ver_empresa on public.%I for select to authenticated using (empresa_id = (select public.empresa_atual()))', t);
    execute format('create policy gravar_admin on public.%I for all to authenticated using (empresa_id = (select public.empresa_atual()) and (select public.eh_admin())) with check (empresa_id = (select public.empresa_atual()) and (select public.eh_admin()))', t);
  end loop;

  -- financeiro: só admin e financeiro enxergam e gravam
  foreach t in array array['contratos','honorarios','contrato_processos'] loop
    execute format('create policy financeiro_empresa on public.%I for all to authenticated using (empresa_id = (select public.empresa_atual()) and (select public.pode_financeiro())) with check (empresa_id = (select public.empresa_atual()) and (select public.pode_financeiro()))', t);
  end loop;
end $$;

-- histórico do assistente: cada pessoa vê só o próprio
create policy chat_proprio on public.historico_chat for all to authenticated
  using (empresa_id = (select public.empresa_atual()) and usuario_id = (select auth.uid()))
  with check (empresa_id = (select public.empresa_atual()) and usuario_id = (select auth.uid()));

-- perfis: cada um vê a si mesmo e os colegas da mesma empresa
drop policy "Usuarios autenticados podem ver perfis" on public.perfis;
create policy perfis_mesma_empresa on public.perfis for select to authenticated
  using (id = (select auth.uid())
         or id in (select usuario_id from public.membros where empresa_id = (select public.empresa_atual())));

-- logotipos: cada empresa só acessa a própria pasta (caminho começa com o id da empresa)
drop policy logotipos_acesso on storage.objects;
create policy logotipos_ver on storage.objects for select to authenticated
  using (bucket_id = 'logotipos' and (storage.foldername(name))[1] = (select public.empresa_atual())::text);
create policy logotipos_gravar on storage.objects for all to authenticated
  using (bucket_id = 'logotipos' and (storage.foldername(name))[1] = (select public.empresa_atual())::text and (select public.pode_escrever()))
  with check (bucket_id = 'logotipos' and (storage.foldername(name))[1] = (select public.empresa_atual())::text and (select public.pode_escrever()));
