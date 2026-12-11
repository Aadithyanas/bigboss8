-- Least-privilege table grant hardening across public schema
REVOKE ALL ON public.profiles FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.profiles FROM authenticated;
GRANT SELECT ON public.profiles TO authenticated;

REVOKE ALL ON public.votes FROM PUBLIC, anon;
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.votes FROM authenticated;
GRANT SELECT ON public.votes TO authenticated;

REVOKE ALL ON public.contestants FROM PUBLIC, anon;
GRANT SELECT ON public.contestants TO anon;
REVOKE TRUNCATE, REFERENCES, TRIGGER ON public.contestants FROM authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.contestants TO authenticated;

REVOKE ALL ON public.app_settings FROM PUBLIC, anon;
GRANT SELECT ON public.app_settings TO anon;
REVOKE INSERT, DELETE, TRUNCATE, REFERENCES, TRIGGER ON public.app_settings FROM authenticated;
GRANT SELECT, UPDATE ON public.app_settings TO authenticated;
