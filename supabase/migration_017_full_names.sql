-- RigLog migration 017: full names, and no two people in a company with the same name.
-- A name needs at least two words (first and last), like "Caleb Memeh".
-- Names are compared ignoring capitals and extra spaces. People who joined before this keep their name
-- until they change it; the app asks them to add their full name. Run once in the SQL Editor.

create or replace function public.member_name_rules() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.name := regexp_replace(trim(coalesce(new.name, '')), '\s+', ' ', 'g');
  if tg_op = 'INSERT' or new.name is distinct from old.name then
    if new.name !~ '^\S{2,}( \S+)* \S{2,}$' then
      raise exception 'full name needed: enter your first and last name, like Caleb Memeh';
    end if;
    if exists (select 1 from members m where m.company_id = new.company_id and m.user_id <> new.user_id and lower(m.name) = lower(new.name)) then
      raise exception 'name taken: someone in this company is already called %', new.name;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists members_name_rules on public.members;
create trigger members_name_rules before insert or update of name on public.members
  for each row execute function public.member_name_rules();
