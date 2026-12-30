-- M5: o que acontece quando alguém cria conta
--  - com convite válido (token + mesmo e-mail): entra na empresa que convidou, com o papel do convite
--  - sem convite: nasce um novo escritório e a pessoa é o administrador dele
-- Também tira a execução direta da função pela API.

create function public.semear_empresa(p_empresa uuid) returns void
language sql security definer set search_path = public as $$
  insert into public.etapas_processo (empresa_id, nome, ordem, cor) values
    (p_empresa, 'Depósito', 1, '#3b82f6'),
    (p_empresa, 'Exame formal', 2, '#ef4444'),
    (p_empresa, 'Publicação', 3, '#3b82f6'),
    (p_empresa, 'Prazo de oposição', 4, '#f59e0b'),
    (p_empresa, 'Exame de mérito', 5, '#8b5cf6'),
    (p_empresa, 'Deferimento', 6, '#10b981'),
    (p_empresa, 'Registro concedido', 7, '#16a34a');
$$;

create or replace function public.criar_perfil_novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_token text := nullif(new.raw_user_meta_data->>'convite', '');
  v_conv public.convites%rowtype;
  v_emp uuid;
begin
  insert into public.perfis (id, nome, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'nome', new.email), new.email);

  if v_token is not null then
    select * into v_conv from public.convites
    where token = v_token and aceito_em is null and expira_em > now()
      and lower(email) = lower(new.email);
    if not found then
      raise exception 'Convite inválido, expirado ou para outro e-mail';
    end if;
    insert into public.membros (empresa_id, usuario_id, papel) values (v_conv.empresa_id, new.id, v_conv.papel);
    update public.convites set aceito_em = now() where id = v_conv.id;
  else
    insert into public.empresas (nome)
    values (coalesce(nullif(trim(new.raw_user_meta_data->>'empresa'), ''),
                     'Escritório de ' || coalesce(nullif(new.raw_user_meta_data->>'nome', ''), new.email)))
    returning id into v_emp;
    insert into public.membros (empresa_id, usuario_id, papel) values (v_emp, new.id, 'admin');
    perform public.semear_empresa(v_emp);
  end if;
  return new;
end $$;

revoke all on function public.criar_perfil_novo_usuario() from public, anon, authenticated;
revoke all on function public.semear_empresa(uuid) from public, anon, authenticated;
