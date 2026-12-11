-- Switch to 1 vote per user (changeable anytime while voting is enabled)
DROP TRIGGER IF EXISTS trg_enforce_max_votes_per_user ON public.votes;
DROP FUNCTION IF EXISTS private.enforce_max_votes_per_user();
DROP INDEX IF EXISTS public.idx_votes_user_id;

DELETE FROM public.votes v
WHERE v.id IN (
  SELECT id FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY user_id ORDER BY created_at DESC, id DESC) AS rn
    FROM public.votes
  ) ranked
  WHERE ranked.rn > 1
);

ALTER TABLE public.votes
  DROP CONSTRAINT IF EXISTS votes_user_id_key;

ALTER TABLE public.votes
  ADD CONSTRAINT votes_user_id_key UNIQUE (user_id);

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
  v_existing_contestant_id UUID;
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

  IF v_attempt_count > 12 THEN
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

  SELECT contestant_id INTO v_existing_contestant_id
  FROM public.votes
  WHERE user_id = v_user_id;

  IF v_existing_contestant_id = p_contestant_id THEN
    RETURN jsonb_build_object(
      'success', FALSE,
      'code', 'ALREADY_VOTED',
      'message', 'You have already voted for this contestant.'
    );
  END IF;

  INSERT INTO public.profiles (id, role)
  VALUES (v_user_id, 'user')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.votes (user_id, contestant_id)
  VALUES (v_user_id, p_contestant_id)
  ON CONFLICT (user_id) DO UPDATE
    SET contestant_id = EXCLUDED.contestant_id,
        created_at = NOW()
  RETURNING id, created_at INTO v_vote_id, v_created_at;

  RETURN jsonb_build_object(
    'success', TRUE,
    'code', CASE WHEN v_existing_contestant_id IS NULL THEN 'VOTE_RECORDED' ELSE 'VOTE_UPDATED' END,
    'message', CASE WHEN v_existing_contestant_id IS NULL THEN 'Vote submitted successfully.' ELSE 'Your vote has been updated.' END,
    'vote', jsonb_build_object(
      'id', v_vote_id,
      'contestant_id', p_contestant_id,
      'created_at', v_created_at
    )
  );
END;
$$;

REVOKE ALL ON FUNCTION public.cast_vote(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cast_vote(UUID) TO authenticated;
