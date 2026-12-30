-- M6: a função do gatilho que numera os clientes só precisa rodar dentro do banco, não pela API
revoke all on function public.definir_codigo_titular() from public, anon, authenticated;
