-- Responsável do ADM por cada carro (multas, manutenção e revisão). Aplicado em 12/12/2026.
alter table public.carros add column if not exists responsavel_adm text check (responsavel_adm is null or length(responsavel_adm) between 2 and 60);
comment on column public.carros.responsavel_adm is 'Responsável do ADM pelo carro: multas, manutenção e revisão.';
-- Divisão inicial (Alquiler): Tera e Onix = Marcos Paulo; Polo e Voyage = Leonardo; Gol = Augusto. Ajustes depois pela tela Veículos.
update public.carros set responsavel_adm = case upper(split_part(modelo,' ',1)) when 'TERA' then 'Marcos Paulo' when 'ONIX' then 'Marcos Paulo' when 'POLO' then 'Leonardo' when 'VOYAGE' then 'Leonardo' when 'GOL' then 'Augusto' end
where empresa_id='71236d9a-d7aa-420b-a3a0-bdba2e9d8359' and responsavel_adm is null and upper(split_part(modelo,' ',1)) in ('TERA','ONIX','POLO','VOYAGE','GOL') and coalesce(situacao,'') not ilike '%vend%';
