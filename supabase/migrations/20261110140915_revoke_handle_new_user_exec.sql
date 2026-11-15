/*
# Tighten handle_new_user execution

The handle_new_user() SECURITY DEFINER function is only meant to run via the
on_auth_user_created trigger — never directly by a user. Revoke EXECUTE from
authenticated so it cannot be called via the REST RPC endpoint. The trigger
runs with superuser privileges so it is unaffected.
*/

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM authenticated;
