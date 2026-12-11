-- Allow up to 5 votes per authenticated member (enforced by DB trigger + cast_vote RPC)
DO $$
DECLARE
  v_conname TEXT;
BEGIN
  SELECT c.conname INTO v_conname
  FROM pg_constraint c
  JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = ANY(c.conkey)
  WHERE c.conrelid = 'public.votes'::regclass
    AND c.contype = 'u'
    AND a.attname = 'user_id'
  LIMIT 1;

  IF v_conname IS NOT NULL THEN
    EXECUTE format('ALTER TABLE public.votes DROP CONSTRAINT %I', v_conname);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_votes_user_id
  ON public.votes (user_id);

CREATE OR REPLACE FUNCTION private.enforce_max_votes_per_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
  v_existing_count INTEGER;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(NEW.user_id::text));

  SELECT COUNT(*)::INTEGER INTO v_existing_count
  FROM public.votes
  WHERE user_id = NEW.user_id;

  IF v_existing_count >= 5 THEN
    RAISE EXCEPTION 'You have used all 5 of your votes.'
      USING ERRCODE = 'P0001';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_max_votes_per_user ON public.votes;
CREATE TRIGGER trg_enforce_max_votes_per_user
  BEFORE INSERT ON public.votes
  FOR EACH ROW
  EXECUTE FUNCTION private.enforce_max_votes_per_user();

CREATE OR REPLACE FUNCTION public.cast_vote(p_contestant_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_max_votes CONSTANT INTEGER := 5;
  v_user_id UUID;
  v_voting_enabled BOOLEAN;
  v_contestant_active BOOLEAN;
  v_attempt_count INTEGER;
  v_used_votes INTEGER;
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

  IF v_attempt_count > 15 THEN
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

  SELECT COUNT(*)::INTEGER INTO v_used_votes
  FROM public.votes
  WHERE user_id = v_user_id;

  IF v_used_votes >= v_max_votes THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'MAX_VOTES_REACHED',
      'message', 'You have used all 5 of your votes.',
      'votes_used', v_used_votes,
      'votes_remaining', 0,
      'max_votes', v_max_votes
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
    'votes_used', v_used_votes + 1,
    'votes_remaining', v_max_votes - (v_used_votes + 1),
    'max_votes', v_max_votes,
    'vote', jsonb_build_object(
      'id', v_vote_id,
      'contestant_id', p_contestant_id,
      'created_at', v_created_at
    )
  );
EXCEPTION
  WHEN raise_exception THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'MAX_VOTES_REACHED',
      'message', 'You have used all 5 of your votes.',
      'votes_used', v_max_votes,
      'votes_remaining', 0,
      'max_votes', v_max_votes
    );
END;
$$;

REVOKE ALL ON FUNCTION public.cast_vote(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cast_vote(UUID) TO authenticated;
