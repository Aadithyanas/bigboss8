-- Tighten database-level vote throttling with a 2-second per-user cooldown
-- and a stricter 8-attempts-per-minute ceiling inside public.cast_vote.

ALTER TABLE private.vote_rate_limits
  ADD COLUMN IF NOT EXISTS last_attempt_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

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
  v_prev_window_start TIMESTAMPTZ;
  v_prev_attempt_count INTEGER;
  v_prev_last_attempt TIMESTAMPTZ;
  v_next_attempt_count INTEGER;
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

  -- Serialize concurrent vote calls per authenticated user
  PERFORM pg_advisory_xact_lock(hashtext(v_user_id::text));

  SELECT window_start, attempt_count, last_attempt_at
  INTO v_prev_window_start, v_prev_attempt_count, v_prev_last_attempt
  FROM private.vote_rate_limits
  WHERE user_id = v_user_id
  FOR UPDATE;

  IF FOUND THEN
    IF NOW() - v_prev_window_start > INTERVAL '60 seconds' THEN
      v_next_attempt_count := 1;
      UPDATE private.vote_rate_limits
      SET window_start = NOW(),
          attempt_count = 1
      WHERE user_id = v_user_id;
    ELSE
      v_next_attempt_count := v_prev_attempt_count + 1;
      UPDATE private.vote_rate_limits
      SET attempt_count = v_next_attempt_count
      WHERE user_id = v_user_id;
    END IF;

    IF v_next_attempt_count > 8 THEN
      RETURN jsonb_build_object(
        'success', FALSE,
        'code', 'RATE_LIMITED',
        'message', 'Too many voting attempts. Please wait a minute and try again.'
      );
    END IF;

    IF v_prev_last_attempt IS NOT NULL
       AND NOW() - v_prev_last_attempt < INTERVAL '2 seconds' THEN
      RETURN jsonb_build_object(
        'success', FALSE,
        'code', 'RATE_LIMITED',
        'message', 'Please wait 2 seconds before switching your vote again.'
      );
    END IF;

    UPDATE private.vote_rate_limits
    SET last_attempt_at = NOW()
    WHERE user_id = v_user_id;
  ELSE
    INSERT INTO private.vote_rate_limits (user_id, window_start, attempt_count, last_attempt_at)
    VALUES (v_user_id, NOW(), 1, NOW());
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
