-- RigLog migration 013: each company can have its own logo and brand colour. Only the Owner sets them.
-- The logo is stored as a small image (shrunk on the phone to 256 px) so it shows offline too.
-- Warning colours (overdue red, due-soon amber, OK green) are fixed in the app and never change.
-- Run once in the SQL Editor, after 012.

alter table public.companies add column if not exists brand_color text check (brand_color ~ '^#[0-9a-fA-F]{6}$');
alter table public.companies add column if not exists logo text check (logo like 'data:image/%' and length(logo) <= 300000);
alter table public.companies add column if not exists brand_asked boolean not null default false;

create or replace function public.set_company_brand(p_company uuid, p_color text, p_logo text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from members where company_id = p_company and user_id = auth.uid() and role = 'Owner') then
    raise exception 'Only the owner can change the company logo and colour';
  end if;
  update companies set brand_color = nullif(p_color, ''), logo = nullif(p_logo, ''), brand_asked = true where id = p_company;
end $$;
revoke all on function public.set_company_brand(uuid, text, text) from public, anon;
grant execute on function public.set_company_brand(uuid, text, text) to authenticated;
