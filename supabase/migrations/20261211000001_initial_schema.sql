-- Bigg Boss Malayalam 8 Fan Voting Application Schema
-- Includes tables, strict RLS policies, private rate-limiting,
-- atomic PostgreSQL voting RPC, public results RPC, admin dashboard RPC,
-- Storage bucket policies, and initial placeholder seed data.

-- 1. Private schema for internal functions and rate-limiting (not exposed to Data API)
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
GRANT USAGE ON SCHEMA private TO authenticated;

-- 2. Tables
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  phone TEXT,
  email TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.contestants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 100),
  image_url TEXT,
  contestant_number INTEGER NOT NULL CHECK (contestant_number > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_contestants_active_number
  ON public.contestants (is_active, contestant_number);

CREATE TABLE IF NOT EXISTS public.votes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID UNIQUE NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  contestant_id UUID NOT NULL REFERENCES public.contestants(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_votes_contestant_id
  ON public.votes (contestant_id);

CREATE INDEX IF NOT EXISTS idx_votes_created_at
  ON public.votes (created_at DESC);

CREATE TABLE IF NOT EXISTS public.app_settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  voting_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  results_public BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS private.vote_rate_limits (
  user_id UUID PRIMARY KEY,
  window_start TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempt_count INTEGER NOT NULL DEFAULT 1
);

-- 3. Private helper functions & triggers
CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (
      SELECT role = 'admin'
      FROM public.profiles
      WHERE id = (SELECT auth.uid())
    ),
    FALSE
  );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION private.is_admin() TO authenticated;

CREATE OR REPLACE FUNCTION private.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  INSERT INTO public.profiles (id, phone, email, role)
  VALUES (NEW.id, NEW.phone, NEW.email, 'user')
  ON CONFLICT (id) DO UPDATE
    SET phone = COALESCE(EXCLUDED.phone, public.profiles.phone),
        email = COALESCE(EXCLUDED.email, public.profiles.email);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT OR UPDATE OF phone, email ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION private.handle_new_user();

CREATE OR REPLACE FUNCTION private.prevent_role_self_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.role IS DISTINCT FROM OLD.role THEN
    IF current_user NOT IN ('postgres', 'supabase_admin', 'service_role') THEN
      RAISE EXCEPTION 'Cannot modify profile role';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_role_self_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_role_self_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_role_self_escalation();

CREATE OR REPLACE FUNCTION private.touch_app_settings_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := NOW();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_app_settings_updated_at ON public.app_settings;
CREATE TRIGGER trg_app_settings_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW
  EXECUTE FUNCTION private.touch_app_settings_updated_at();

-- 4. Enable Row Level Security and strict table privileges
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contestants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

REVOKE INSERT, UPDATE, DELETE ON public.profiles FROM anon, authenticated;
GRANT SELECT ON public.profiles TO authenticated;

DROP POLICY IF EXISTS profiles_select ON public.profiles;
CREATE POLICY profiles_select
  ON public.profiles
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = id OR private.is_admin());

GRANT SELECT ON public.contestants TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.contestants TO authenticated;

DROP POLICY IF EXISTS contestants_select_active_anon ON public.contestants;
CREATE POLICY contestants_select_active_anon
  ON public.contestants
  FOR SELECT
  TO anon
  USING (is_active = TRUE);

DROP POLICY IF EXISTS contestants_select_authenticated ON public.contestants;
CREATE POLICY contestants_select_authenticated
  ON public.contestants
  FOR SELECT
  TO authenticated
  USING (is_active = TRUE OR private.is_admin());

DROP POLICY IF EXISTS contestants_admin_insert ON public.contestants;
CREATE POLICY contestants_admin_insert
  ON public.contestants
  FOR INSERT
  TO authenticated
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS contestants_admin_update ON public.contestants;
CREATE POLICY contestants_admin_update
  ON public.contestants
  FOR UPDATE
  TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

DROP POLICY IF EXISTS contestants_admin_delete ON public.contestants;
CREATE POLICY contestants_admin_delete
  ON public.contestants
  FOR DELETE
  TO authenticated
  USING (private.is_admin());

REVOKE INSERT, UPDATE, DELETE ON public.votes FROM anon, authenticated;
GRANT SELECT ON public.votes TO authenticated;

DROP POLICY IF EXISTS votes_select ON public.votes;
CREATE POLICY votes_select
  ON public.votes
  FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id OR private.is_admin());

GRANT SELECT ON public.app_settings TO anon, authenticated;
GRANT UPDATE ON public.app_settings TO authenticated;

DROP POLICY IF EXISTS app_settings_select_public ON public.app_settings;
CREATE POLICY app_settings_select_public
  ON public.app_settings
  FOR SELECT
  TO anon, authenticated
  USING (TRUE);

DROP POLICY IF EXISTS app_settings_admin_update ON public.app_settings;
CREATE POLICY app_settings_admin_update
  ON public.app_settings
  FOR UPDATE
  TO authenticated
  USING (private.is_admin())
  WITH CHECK (private.is_admin());

-- 5. Secure Voting RPC (One User = One Vote + Rate Limiting + Concurrency Lock)
CREATE OR REPLACE FUNCTION public.cast_vote(p_contestant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user_id UUID;
  v_voting_enabled BOOLEAN;
  v_contestant_active BOOLEAN;
  v_attempt_count INTEGER;
  v_vote_id UUID;
  v_created_at TIMESTAMPTZ;
BEGIN
  v_user_id := (SELECT auth.uid());
  IF v_user_id IS NULL THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'AUTH_REQUIRED',
      'message', 'Please log in to vote.'
    );
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text));

  INSERT INTO private.vote_rate_limits (user_id, window_start, attempt_count)
  VALUES (v_user_id, NOW(), 1)
  ON CONFLICT (user_id) DO UPDATE
    SET window_start = CASE
          WHEN NOW() - private.vote_rate_limits.window_start > INTERVAL '60 seconds'
            THEN NOW()
          ELSE private.vote_rate_limits.window_start
        END,
        attempt_count = CASE
          WHEN NOW() - private.vote_rate_limits.window_start > INTERVAL '60 seconds'
            THEN 1
          ELSE private.vote_rate_limits.attempt_count + 1
        END
  RETURNING attempt_count INTO v_attempt_count;

  IF v_attempt_count > 5 THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'RATE_LIMITED',
      'message', 'Too many voting attempts. Please wait a minute and try again.'
    );
  END IF;

  SELECT voting_enabled INTO v_voting_enabled
  FROM public.app_settings
  WHERE id = 1;

  IF NOT COALESCE(v_voting_enabled, FALSE) THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'VOTING_CLOSED',
      'message', 'Voting is currently closed.'
    );
  END IF;

  IF EXISTS (SELECT 1 FROM public.votes WHERE user_id = v_user_id) THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'ALREADY_VOTED',
      'message', 'You have already voted.'
    );
  END IF;

  SELECT is_active INTO v_contestant_active
  FROM public.contestants
  WHERE id = p_contestant_id;

  IF v_contestant_active IS NOT TRUE THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'INVALID_CONTESTANT',
      'message', 'Selected contestant is not available for voting.'
    );
  END IF;

  INSERT INTO public.profiles (id, role)
  VALUES (v_user_id, 'user')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.votes (user_id, contestant_id)
  VALUES (v_user_id, p_contestant_id)
  RETURNING id, created_at INTO v_vote_id, v_created_at;

  RETURN jsonb_build_object(
    'success', TRUE,
    'code', 'VOTE_RECORDED',
    'message', 'Vote submitted successfully.',
    'vote', jsonb_build_object(
      'id', v_vote_id,
      'contestant_id', p_contestant_id,
      'created_at', v_created_at
    )
  );
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'ALREADY_VOTED',
      'message', 'You have already voted.'
    );
END;
$$;

REVOKE ALL ON FUNCTION public.cast_vote(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cast_vote(UUID) TO authenticated;

-- 6. Aggregated Public Results RPC (exposes only totals/percentages, never voter rows)
CREATE OR REPLACE FUNCTION public.get_voting_results()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_voting_enabled BOOLEAN;
  v_results_public BOOLEAN;
  v_is_admin BOOLEAN := FALSE;
  v_total_votes BIGINT := 0;
  v_results JSONB := '[]'::jsonb;
BEGIN
  SELECT voting_enabled, results_public
  INTO v_voting_enabled, v_results_public
  FROM public.app_settings
  WHERE id = 1;

  IF (SELECT auth.uid()) IS NOT NULL THEN
    v_is_admin := private.is_admin();
  END IF;

  IF NOT COALESCE(v_results_public, FALSE) AND NOT v_is_admin THEN
    RETURN jsonb_build_object(
      'results_public', FALSE,
      'voting_enabled', COALESCE(v_voting_enabled, FALSE),
      'total_votes', 0,
      'results', '[]'::jsonb
    );
  END IF;

  SELECT COUNT(*)::BIGINT INTO v_total_votes
  FROM public.votes v
  JOIN public.contestants c ON c.id = v.contestant_id
  WHERE c.is_active = TRUE;

  SELECT COALESCE(
    jsonb_agg(row_to_json(ranked) ORDER BY ranked.rank ASC),
    '[]'::jsonb
  )
  INTO v_results
  FROM (
    SELECT
      c.id AS contestant_id,
      c.name,
      c.contestant_number,
      c.image_url,
      COUNT(v.id)::BIGINT AS vote_count,
      CASE
        WHEN v_total_votes > 0
          THEN ROUND((COUNT(v.id)::NUMERIC * 100.0) / v_total_votes, 1)
        ELSE 0.0
      END AS percentage,
      ROW_NUMBER() OVER (
        ORDER BY COUNT(v.id) DESC, c.contestant_number ASC, c.created_at ASC
      ) AS rank
    FROM public.contestants c
    LEFT JOIN public.votes v ON v.contestant_id = c.id
    WHERE c.is_active = TRUE
    GROUP BY c.id, c.name, c.contestant_number, c.image_url, c.created_at
  ) AS ranked;

  RETURN jsonb_build_object(
    'results_public', COALESCE(v_results_public, FALSE),
    'voting_enabled', COALESCE(v_voting_enabled, FALSE),
    'total_votes', v_total_votes,
    'results', v_results
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_voting_results() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_voting_results() TO anon, authenticated;

-- 7. Protected Admin Dashboard RPC
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_data()
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_total_voters BIGINT := 0;
  v_total_votes BIGINT := 0;
  v_settings JSONB;
  v_contestants JSONB;
  v_activity JSONB;
BEGIN
  IF NOT private.is_admin() THEN
    RAISE EXCEPTION 'Forbidden: admin access required' USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*)::BIGINT INTO v_total_voters FROM public.profiles;
  SELECT COUNT(*)::BIGINT INTO v_total_votes FROM public.votes;

  SELECT row_to_json(s)::jsonb INTO v_settings
  FROM public.app_settings s
  WHERE s.id = 1;

  SELECT COALESCE(
    jsonb_agg(row_to_json(stats) ORDER BY stats.contestant_number ASC, stats.created_at ASC),
    '[]'::jsonb
  )
  INTO v_contestants
  FROM (
    SELECT
      c.id,
      c.name,
      c.contestant_number,
      c.image_url,
      c.is_active,
      c.created_at,
      COUNT(v.id)::BIGINT AS vote_count,
      CASE
        WHEN v_total_votes > 0
          THEN ROUND((COUNT(v.id)::NUMERIC * 100.0) / v_total_votes, 1)
        ELSE 0.0
      END AS percentage
    FROM public.contestants c
    LEFT JOIN public.votes v ON v.contestant_id = c.id
    GROUP BY c.id, c.name, c.contestant_number, c.image_url, c.is_active, c.created_at
  ) AS stats;

  SELECT COALESCE(jsonb_agg(row_to_json(act)), '[]'::jsonb)
  INTO v_activity
  FROM (
    SELECT
      v.id,
      v.created_at,
      c.id AS contestant_id,
      c.name AS contestant_name,
      c.contestant_number,
      CASE
        WHEN p.phone IS NOT NULL AND char_length(p.phone) >= 4
          THEN repeat('*', GREATEST(char_length(p.phone) - 4, 4)) || right(p.phone, 4)
        WHEN p.email IS NOT NULL
          THEN left(p.email, 2) || '***@' || split_part(p.email, '@', 2)
        ELSE left(v.user_id::text, 8) || '...'
      END AS voter_label
    FROM public.votes v
    JOIN public.contestants c ON c.id = v.contestant_id
    LEFT JOIN public.profiles p ON p.id = v.user_id
    ORDER BY v.created_at DESC
    LIMIT 100
  ) AS act;

  RETURN jsonb_build_object(
    'total_registered_voters', v_total_voters,
    'total_votes', v_total_votes,
    'settings', v_settings,
    'contestants', v_contestants,
    'recent_activity', v_activity
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_dashboard_data() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_data() TO authenticated;

-- 8. Storage bucket & RLS policies for contestant photographs
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'contestants',
  'contestants',
  TRUE,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
ON CONFLICT (id) DO UPDATE
  SET public = TRUE,
      file_size_limit = 5242880,
      allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

DROP POLICY IF EXISTS contestants_storage_public_read ON storage.objects;
CREATE POLICY contestants_storage_public_read
  ON storage.objects
  FOR SELECT
  TO anon, authenticated
  USING (bucket_id = 'contestants');

DROP POLICY IF EXISTS contestants_storage_admin_insert ON storage.objects;
CREATE POLICY contestants_storage_admin_insert
  ON storage.objects
  FOR INSERT
  TO authenticated
  WITH CHECK (bucket_id = 'contestants' AND private.is_admin());

DROP POLICY IF EXISTS contestants_storage_admin_update ON storage.objects;
CREATE POLICY contestants_storage_admin_update
  ON storage.objects
  FOR UPDATE
  TO authenticated
  USING (bucket_id = 'contestants' AND private.is_admin())
  WITH CHECK (bucket_id = 'contestants' AND private.is_admin());

DROP POLICY IF EXISTS contestants_storage_admin_delete ON storage.objects;
CREATE POLICY contestants_storage_admin_delete
  ON storage.objects
  FOR DELETE
  TO authenticated
  USING (bucket_id = 'contestants' AND private.is_admin());

-- 9. Initial Seed Data
INSERT INTO public.app_settings (id, voting_enabled, results_public)
VALUES (1, TRUE, TRUE)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.contestants (name, image_url, contestant_number, is_active)
SELECT v.name, v.image_url, v.contestant_number, TRUE
FROM (
  VALUES
    ('Mohammed Azif', '/images/bigboss/Azif2.png', 1),
    ('Sreeraj (Kadal Komban)', '/images/bigboss/komban1.png', 2),
    ('Neha', '/images/bigboss/neha1.png', 3),
    ('Noby Binu', '/images/bigboss/nobi1.png', 4),
    ('Shijin', '/images/bigboss/shijin2.png', 5)
) AS v(name, image_url, contestant_number)
WHERE NOT EXISTS (SELECT 1 FROM public.contestants);
