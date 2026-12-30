-- M3: o que era "único no sistema inteiro" passa a ser "único por empresa",
-- o código CLI-xxxx passa a ser contado por empresa e os vínculos entre tabelas
-- passam a exigir que os dois lados sejam da mesma empresa.

-- 1) Unicidades por empresa
alter table public.titulares
  drop constraint titulares_codigo_cliente_key,
  drop constraint titulares_cpf_cnpj_key;
create unique index titulares_codigo_por_empresa on public.titulares (empresa_id, codigo_cliente);
create unique index titulares_cpf_por_empresa on public.titulares (empresa_id, cpf_cnpj);

drop index public.processos_numero_unico;
create unique index processos_numero_por_empresa on public.processos (empresa_id, numero_processo)
  where numero_processo is not null;

drop index public.campo_unico_por_entidade;
create unique index campo_unico_por_empresa on public.campos_personalizados (empresa_id, entidade, lower(titulo))
  where ativo;

drop index public.integracoes_drive_unica;
create unique index integracoes_drive_por_empresa on public.integracoes_drive (empresa_id);

-- 2) Código do cliente (CLI-0001...) contado por empresa
alter table public.titulares alter column codigo_cliente drop default;

create function public.definir_codigo_titular() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if new.codigo_cliente is null then
    insert into public.empresa_contadores (empresa_id, nome, valor)
    values (new.empresa_id, 'titular', 1)
    on conflict (empresa_id, nome) do update set valor = public.empresa_contadores.valor + 1
    returning valor into n;
    new.codigo_cliente := 'CLI-' || lpad(n::text, 4, '0');
  end if;
  return new;
end $$;

create trigger titulares_codigo before insert on public.titulares
  for each row execute function public.definir_codigo_titular();

-- 3) Vínculos que não deixam cruzar empresas
alter table public.titulares      add constraint titulares_id_empresa      unique (id, empresa_id);
alter table public.marcas         add constraint marcas_id_empresa         unique (id, empresa_id);
alter table public.processos      add constraint processos_id_empresa      unique (id, empresa_id);
alter table public.contratos      add constraint contratos_id_empresa      unique (id, empresa_id);
alter table public.etapas_processo add constraint etapas_id_empresa        unique (id, empresa_id);

alter table public.marcas add constraint marcas_titular_empresa_fk
  foreign key (titular_id, empresa_id) references public.titulares (id, empresa_id);
alter table public.processos add constraint processos_marca_empresa_fk
  foreign key (marca_id, empresa_id) references public.marcas (id, empresa_id);
alter table public.processos add constraint processos_etapa_empresa_fk
  foreign key (etapa_id, empresa_id) references public.etapas_processo (id, empresa_id);
alter table public.processos add constraint processos_emissor_empresa_fk
  foreign key (titular_emissor_gru_id, empresa_id) references public.titulares (id, empresa_id);

alter table public.processo_titulares add constraint pt_processo_empresa_fk
  foreign key (processo_id, empresa_id) references public.processos (id, empresa_id) on delete cascade;
alter table public.processo_titulares add constraint pt_titular_empresa_fk
  foreign key (titular_id, empresa_id) references public.titulares (id, empresa_id);
alter table public.processo_classes add constraint pc_processo_empresa_fk
  foreign key (processo_id, empresa_id) references public.processos (id, empresa_id) on delete cascade;
alter table public.prazos add constraint prazos_processo_empresa_fk
  foreign key (processo_id, empresa_id) references public.processos (id, empresa_id) on delete cascade;
alter table public.taxas_inpi add constraint taxas_processo_empresa_fk
  foreign key (processo_id, empresa_id) references public.processos (id, empresa_id) on delete cascade;
alter table public.movimentacoes add constraint mov_processo_empresa_fk
  foreign key (processo_id, empresa_id) references public.processos (id, empresa_id) on delete cascade;
alter table public.documentos add constraint docs_processo_empresa_fk
  foreign key (processo_id, empresa_id) references public.processos (id, empresa_id) on delete cascade;

alter table public.contratos add constraint contratos_titular_empresa_fk
  foreign key (cliente_id, empresa_id) references public.titulares (id, empresa_id);
alter table public.honorarios add constraint honorarios_contrato_empresa_fk
  foreign key (contrato_id, empresa_id) references public.contratos (id, empresa_id) on delete cascade;
alter table public.contrato_processos add constraint cp_contrato_empresa_fk
  foreign key (contrato_id, empresa_id) references public.contratos (id, empresa_id) on delete cascade;
alter table public.contrato_processos add constraint cp_processo_empresa_fk
  foreign key (processo_id, empresa_id) references public.processos (id, empresa_id) on delete cascade;
