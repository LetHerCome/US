-- Gli avatar al posto dei personaggi (founder, grill del 10/12/2026; tavola
-- «Avatar di US»; «sostituisci ovunque», 11/12/2026). STAGING ONLY until the
-- founder decides otherwise: never apply to production without an explicit,
-- separate yes.
--
-- Each person builds their own avatar: a chibi head with a face (5 for Lui,
-- 5 for Lei, mixable), a skin, a hairstyle (8 + 8, mixable), a hair colour
-- and, if they like, earrings. Everything is free. What they wear on the head
-- and on the face stays in character_head / character_face (the wardrobe and
-- its unlocks do not change). character_shape stays for the 1.6 apps.
-- Null: the app shows a starting avatar from the role and opens the editor.

-- ---------------------------------------------------------------- the value
-- Checked in the column itself (no function: whoever may write a profile row
-- must never need a grant on the private schema to pass the check).
alter table public.profiles add column if not exists character_avatar jsonb
  constraint profiles_character_avatar_check check (
    character_avatar is null or (
      pg_catalog.jsonb_typeof(character_avatar) = 'object'
      and (character_avatar - array['face', 'hair', 'hairColor', 'skin', 'earrings']) = '{}'::jsonb
      -- every piece there (a missing one would read null and pass a check)
      and character_avatar ?& array['face', 'hair', 'hairColor', 'skin']
      and (character_avatar ->> 'face') in ('lei_dolce', 'lei_sognante', 'lei_birichina', 'lei_tenera', 'lei_assonnata',
                                            'lui_tranquillo', 'lui_sveglio', 'lui_dolce', 'lui_assonnato', 'lui_deciso')
      and (character_avatar ->> 'hair') in ('lisci', 'mossi', 'caschetto', 'chignon', 'coda', 'codini', 'frangia', 'corti',
                                            'corti_lui', 'ciuffo', 'ricci', 'rasati', 'spettinati', 'lunghi_lui', 'raccolti', 'rasato')
      and (character_avatar ->> 'hairColor') in ('castano', 'nero', 'biondo', 'rosso', 'grigio', 'rosa', 'lilla', 'blu')
      and (character_avatar ->> 'skin') in ('latte', 'pesca', 'miele', 'ambra', 'cacao', 'ebano')
      and (character_avatar -> 'earrings' is null or pg_catalog.jsonb_typeof(character_avatar -> 'earrings') = 'null'
           or (character_avatar ->> 'earrings') in ('perla', 'cerchio', 'cuore'))
    )
  );

comment on column public.profiles.character_avatar is
  'The avatar of this person (face, hair, hairColor, skin, earrings). Null: not built yet; the app starts from the role.';

-- ---------------------------------------------------------------- building my avatar
-- Only my own profile; an invalid avatar is refused. Null is not accepted: an
-- avatar, once built, is changed, never taken away.
create or replace function public.set_my_avatar(p_avatar jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  me public.profiles;
begin
  select * into me from public.profiles where id = auth.uid();
  if me.id is null then raise exception 'not signed in'; end if;
  if p_avatar is null or pg_catalog.jsonb_typeof(p_avatar) <> 'object' then raise exception 'invalid avatar'; end if;
  -- The column's check refuses anything else (check_violation).
  update public.profiles set character_avatar = p_avatar where id = me.id;
  return jsonb_build_object('avatar', p_avatar);
end;
$$;
revoke all on function public.set_my_avatar(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.set_my_avatar(jsonb) to authenticated;

-- ---------------------------------------------------------------- the partner sees it
-- The same couple sync as the colour, the shape and the outfit: the other
-- phone reloads the looks when the avatar changes.
drop trigger if exists profiles_looks_couple_sync on public.profiles;
create trigger profiles_looks_couple_sync
  after update of person_color, character_shape, character_head, character_face, character_avatar on public.profiles
  for each row
  when (old.person_color is distinct from new.person_color
        or old.character_shape is distinct from new.character_shape
        or old.character_head is distinct from new.character_head
        or old.character_face is distinct from new.character_face
        or old.character_avatar is distinct from new.character_avatar)
  execute function private.couple_sync_bump_looks();
