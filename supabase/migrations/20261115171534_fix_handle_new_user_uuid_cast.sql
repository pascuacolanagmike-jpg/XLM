/*
# Fix: handle_new_user trigger crashes on signup

## Problem
The handle_new_user() trigger function used `NEW.id::bytea` to generate a
fallback username. UUIDs cannot be cast directly to bytea in Postgres — this
throws "cannot cast type uuid to bytea" and crashes the AFTER INSERT trigger
on auth.users, which rolls back the entire signup transaction. As a result,
no user could create an account.

## Fix
Replace the sha256-based fallback with a simpler, guaranteed-working approach:
use the first 12 hex characters of the UUID as the username suffix. This
avoids the bytea cast entirely and always produces a valid unique username.

The function is dropped and recreated. The trigger is dropped and recreated.
No data is lost (there are 0 users in the database).
*/

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP FUNCTION IF EXISTS public.handle_new_user();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, username, full_name)
  VALUES (
    NEW.id,
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'username', ''),
      'user_' || substr(NEW.id::text, 1, 12)
    ),
    COALESCE(
      NULLIF(NEW.raw_user_meta_data->>'full_name', ''),
      split_part(NEW.email, '@', 1)
    )
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

-- Only the trigger (running as superuser) needs to call this function.
-- Users should never call it directly via RPC.
REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
