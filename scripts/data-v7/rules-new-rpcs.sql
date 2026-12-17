
-- ── 6. 플랜 동작은 우리 센터 + 공통 라이브러리만, 복사본이 플랜에 쓰이면 원작자 +2점 ──
CREATE OR REPLACE FUNCTION public.data_v7_award_points(
  p_trainer_id uuid, p_reason text, p_points integer, p_import_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF p_trainer_id IS NULL THEN RETURN; END IF;
  -- 같은 강사의 순번을 한 줄로 세운다 (동시 지급에도 순번 충돌 없음)
  PERFORM pg_advisory_xact_lock(hashtextextended('data_v7_points:' || p_trainer_id::text, 0));
  INSERT INTO public.trainer_point_ledger (trainer_id, seq, occurred_on, reason, points, import_id)
  SELECT p_trainer_id, COALESCE(max(l.seq), 0) + 1, public.data_v7_today(), p_reason, p_points, p_import_id
  FROM public.trainer_point_ledger l WHERE l.trainer_id = p_trainer_id
  ON CONFLICT (import_id, reason) DO NOTHING;               -- 같은 근거 · 같은 사유는 한 번만
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_award_points(uuid, text, integer, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.data_v7_guard_plan_exercise()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ex_center uuid;
  v_my_center uuid;
BEGIN
  IF NEW.exercise_id IS NULL THEN RETURN NEW; END IF;
  SELECT ec.center_id INTO v_ex_center FROM public.exercise_catalog ec WHERE ec.id = NEW.exercise_id;
  IF v_ex_center IS NULL THEN RETURN NEW; END IF;          -- 공통 라이브러리
  SELECT p.center_id INTO v_my_center
  FROM public.homework h JOIN public.profiles p ON p.id = h.trainer_id
  WHERE h.id = NEW.homework_id;
  IF v_my_center IS DISTINCT FROM v_ex_center THEN
    RAISE EXCEPTION 'exercise_not_in_center' USING ERRCODE = 'check_violation',
      HINT = '다른 센터 동작은 import_exercise 로 가져온 뒤에 플랜에 쓸 수 있습니다.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_guard_plan_exercise() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS data_v7_guard_plan_exercise ON public.homework_items;
CREATE TRIGGER data_v7_guard_plan_exercise
  BEFORE INSERT OR UPDATE OF exercise_id, homework_id ON public.homework_items
  FOR EACH ROW EXECUTE FUNCTION public.data_v7_guard_plan_exercise();

CREATE OR REPLACE FUNCTION public.data_v7_points_on_plan_use()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  rec record;
BEGIN
  IF NEW.exercise_id IS NULL THEN RETURN NEW; END IF;
  FOR rec IN
    SELECT i.id AS import_id, src.author_trainer_id
    FROM public.exercise_imports i
    JOIN public.exercise_catalog src ON src.id = i.source_exercise_id
    WHERE i.copy_exercise_id = NEW.exercise_id
  LOOP
    PERFORM public.data_v7_award_points(rec.author_trainer_id, 'used_in_plan', 2, rec.import_id);
  END LOOP;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_points_on_plan_use() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS data_v7_points_on_plan_use ON public.homework_items;
CREATE TRIGGER data_v7_points_on_plan_use
  AFTER INSERT OR UPDATE OF exercise_id ON public.homework_items
  FOR EACH ROW EXECUTE FUNCTION public.data_v7_points_on_plan_use();

-- ── 7-1. 신체 측정 (같은 날 다시 보내면 그 줄을 고친다) ─────────────────────
CREATE OR REPLACE FUNCTION public.add_member_body_measurement(
  p_member_id uuid,
  p_measured_on date,
  p_height_cm numeric DEFAULT NULL,
  p_weight_kg numeric DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_row public.member_body_measurements%ROWTYPE;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_measured_on IS NULL OR p_measured_on > public.data_v7_today() THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_date');
  END IF;
  IF (p_height_cm IS NULL AND p_weight_kg IS NULL)
     OR (p_height_cm IS NOT NULL AND p_height_cm NOT BETWEEN 50 AND 250)
     OR (p_weight_kg IS NOT NULL AND p_weight_kg NOT BETWEEN 10 AND 300) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_value');
  END IF;
  PERFORM 1 FROM public.members m WHERE m.id = p_member_id AND m.trainer_id = v_trainer FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'member_not_found');
  END IF;

  SELECT * INTO v_row FROM public.member_body_measurements
  WHERE member_id = p_member_id AND measured_on = p_measured_on;
  IF FOUND THEN
    IF v_row.height_cm IS NOT DISTINCT FROM p_height_cm AND v_row.weight_kg IS NOT DISTINCT FROM p_weight_kg THEN
      RETURN jsonb_build_object('success', true, 'replayed', true, 'measurement', to_jsonb(v_row));
    END IF;
    UPDATE public.member_body_measurements
       SET height_cm = p_height_cm, weight_kg = p_weight_kg, updated_at = clock_timestamp()
     WHERE member_id = p_member_id AND seq = v_row.seq
    RETURNING * INTO v_row;
  ELSE
    INSERT INTO public.member_body_measurements (member_id, seq, trainer_id, measured_on, height_cm, weight_kg)
    SELECT p_member_id, COALESCE(max(b.seq), 0) + 1, v_trainer, p_measured_on, p_height_cm, p_weight_kg
    FROM public.member_body_measurements b WHERE b.member_id = p_member_id
    RETURNING * INTO v_row;
  END IF;
  RETURN jsonb_build_object('success', true, 'replayed', false, 'measurement', to_jsonb(v_row));
END;
$$;

-- ── 7-2. 몸 상태 평가: 경과를 한 줄 쌓고, 가장 최근 평가를 현재 심한 정도로 둔다 ──
CREATE OR REPLACE FUNCTION public.assess_member_condition(
  p_condition_id uuid,
  p_severity text,
  p_assessed_on date DEFAULT NULL,
  p_pain_score smallint DEFAULT NULL,
  p_rom_value numeric DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_on date := COALESCE(p_assessed_on, public.data_v7_today());
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_condition public.member_conditions%ROWTYPE;
  v_row public.member_condition_progress%ROWTYPE;
  v_latest date;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_severity IS NULL OR p_severity NOT IN ('mild', 'moderate', 'severe') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_severity');
  END IF;
  IF (p_pain_score IS NOT NULL AND p_pain_score NOT BETWEEN 0 AND 10)
     OR (p_rom_value IS NOT NULL AND p_rom_value < 0)
     OR (v_note IS NOT NULL AND char_length(v_note) > 500) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_value');
  END IF;
  SELECT * INTO v_condition FROM public.member_conditions
  WHERE id = p_condition_id AND trainer_id = v_trainer FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'condition_not_found');
  END IF;
  IF v_condition.care_state = 'ended' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'condition_ended');
  END IF;
  IF v_on > public.data_v7_today() OR (v_condition.started_on IS NOT NULL AND v_on < v_condition.started_on) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_date');
  END IF;

  INSERT INTO public.member_condition_progress
    (condition_id, assessed_on, member_id, trainer_id, severity, pain_score, rom_value, note)
  VALUES (v_condition.id, v_on, v_condition.member_id, v_trainer, p_severity, p_pain_score, p_rom_value, v_note)
  ON CONFLICT (condition_id, assessed_on) DO UPDATE
    SET severity = EXCLUDED.severity, pain_score = EXCLUDED.pain_score,
        rom_value = EXCLUDED.rom_value, note = EXCLUDED.note, updated_at = clock_timestamp()
  RETURNING * INTO v_row;

  SELECT max(assessed_on) INTO v_latest FROM public.member_condition_progress WHERE condition_id = v_condition.id;
  IF v_on >= v_latest AND v_condition.severity IS DISTINCT FROM p_severity THEN
    PERFORM set_config('data_v7.skip_progress_mirror', 'on', true);
    UPDATE public.member_conditions SET severity = p_severity, updated_at = clock_timestamp()
     WHERE id = v_condition.id;
    PERFORM set_config('data_v7.skip_progress_mirror', 'off', true);
  END IF;
  RETURN jsonb_build_object('success', true, 'progress', to_jsonb(v_row));
END;
$$;

-- ── 7-3. 관리 상태: 관리 중 ↔ 유지 관리, 관리 종료(되돌리지 않음) ──────────
CREATE OR REPLACE FUNCTION public.set_member_condition_care(
  p_condition_id uuid,
  p_care_state text,
  p_on date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_on date := COALESCE(p_on, public.data_v7_today());
  v_condition public.member_conditions%ROWTYPE;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF p_care_state IS NULL OR p_care_state NOT IN ('active', 'maintenance', 'ended') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_care_state');
  END IF;
  SELECT * INTO v_condition FROM public.member_conditions
  WHERE id = p_condition_id AND trainer_id = v_trainer FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'condition_not_found');
  END IF;
  IF v_condition.care_state = p_care_state THEN
    RETURN jsonb_build_object('success', true, 'replayed', true, 'condition', to_jsonb(v_condition));
  END IF;
  IF v_condition.care_state = 'ended' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'condition_ended');
  END IF;
  IF p_care_state = 'ended' AND (v_on > public.data_v7_today()
       OR (v_condition.started_on IS NOT NULL AND v_on < v_condition.started_on)) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_date');
  END IF;
  UPDATE public.member_conditions
     SET care_state = p_care_state,
         care_ended_on = CASE WHEN p_care_state = 'ended' THEN v_on END,
         updated_at = clock_timestamp()
   WHERE id = v_condition.id
  RETURNING * INTO v_condition;
  RETURN jsonb_build_object('success', true, 'replayed', false, 'condition', to_jsonb(v_condition));
END;
$$;

-- ── 7-4. 플랜 대상 몸 상태 (통째로 바꿈 · 같은 요청은 같은 결과) ────────────
CREATE OR REPLACE FUNCTION public.set_plan_targets(
  p_homework_id uuid,
  p_targets jsonb
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_hw public.homework%ROWTYPE;
  v_targets jsonb := COALESCE(p_targets, '[]'::jsonb);
  t jsonb;
  v_cond public.member_conditions%ROWTYPE;
  v_goal text;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  IF jsonb_typeof(v_targets) <> 'array' OR jsonb_array_length(v_targets) > 10 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_targets');
  END IF;
  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_targets) e
             WHERE jsonb_typeof(e) <> 'object'
                OR (e->>'condition_id') IS NULL
                OR (e->>'condition_id') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
                OR char_length(COALESCE(e->>'goal', '')) > 200)
     OR jsonb_array_length(v_targets) <> (SELECT count(DISTINCT (e->>'condition_id')::uuid) FROM jsonb_array_elements(v_targets) e) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_targets');
  END IF;
  SELECT * INTO v_hw FROM public.homework WHERE id = p_homework_id AND trainer_id = v_trainer FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'plan_not_found');
  END IF;

  FOR t IN SELECT * FROM jsonb_array_elements(v_targets) LOOP
    SELECT * INTO v_cond FROM public.member_conditions
    WHERE id = (t->>'condition_id')::uuid AND trainer_id = v_trainer AND member_id = v_hw.member_id;
    IF NOT FOUND THEN
      RETURN jsonb_build_object('success', false, 'reason', 'condition_not_found');
    END IF;
    -- 관리 종료된 상태는 새로 대상으로 넣을 수 없다 (이미 연결된 것은 유지 가능)
    IF v_cond.care_state = 'ended' AND NOT EXISTS (
         SELECT 1 FROM public.plan_target_conditions x
         WHERE x.homework_id = v_hw.id AND x.condition_id = v_cond.id) THEN
      RETURN jsonb_build_object('success', false, 'reason', 'condition_ended');
    END IF;
  END LOOP;

  DELETE FROM public.plan_target_conditions x
  WHERE x.homework_id = v_hw.id
    AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(v_targets) e
                    WHERE (e->>'condition_id')::uuid = x.condition_id);
  FOR t IN SELECT * FROM jsonb_array_elements(v_targets) LOOP
    v_goal := NULLIF(btrim(COALESCE(t->>'goal', '')), '');
    INSERT INTO public.plan_target_conditions (homework_id, condition_id, member_id, trainer_id, goal)
    VALUES (v_hw.id, (t->>'condition_id')::uuid, v_hw.member_id, v_trainer, v_goal)
    ON CONFLICT (homework_id, condition_id) DO UPDATE SET goal = EXCLUDED.goal;
  END LOOP;

  RETURN jsonb_build_object('success', true, 'targets',
    (SELECT COALESCE(jsonb_agg(jsonb_build_object('conditionId', x.condition_id, 'goal', x.goal)
                               ORDER BY x.created_at, x.condition_id), '[]'::jsonb)
     FROM public.plan_target_conditions x WHERE x.homework_id = v_hw.id));
END;
$$;

-- ── 7-5. 동작 공유 · 공유 취소 · 가져오기 ──────────────────────────────────
CREATE OR REPLACE FUNCTION public.share_exercise(p_exercise_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_ex public.exercise_catalog%ROWTYPE;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  SELECT * INTO v_ex FROM public.exercise_catalog WHERE id = p_exercise_id FOR UPDATE;
  IF NOT FOUND OR v_ex.author_trainer_id IS DISTINCT FROM v_trainer OR v_ex.center_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_own_exercise');
  END IF;
  IF v_ex.source_exercise_id IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'copy_cannot_be_shared');
  END IF;
  IF v_ex.status = 'archived' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'exercise_archived');
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.exercise_body_parts b WHERE b.exercise_id = v_ex.id) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'body_parts_required');
  END IF;
  IF v_ex.share_state = 'shared' THEN
    RETURN jsonb_build_object('success', true, 'replayed', true, 'sharedAt', v_ex.shared_at);
  END IF;
  PERFORM set_config('data_v7.share_rpc', 'on', true);
  UPDATE public.exercise_catalog SET share_state = 'shared', shared_at = clock_timestamp()
   WHERE id = v_ex.id RETURNING * INTO v_ex;
  PERFORM set_config('data_v7.share_rpc', 'off', true);
  RETURN jsonb_build_object('success', true, 'replayed', false, 'sharedAt', v_ex.shared_at);
END;
$$;

CREATE OR REPLACE FUNCTION public.unshare_exercise(p_exercise_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_ex public.exercise_catalog%ROWTYPE;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  SELECT * INTO v_ex FROM public.exercise_catalog WHERE id = p_exercise_id FOR UPDATE;
  IF NOT FOUND OR v_ex.author_trainer_id IS DISTINCT FROM v_trainer THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_own_exercise');
  END IF;
  IF v_ex.share_state = 'private' THEN
    RETURN jsonb_build_object('success', true, 'replayed', true);
  END IF;
  -- 이미 가져간 복사본은 가져간 센터 소유라 그대로 남는다.
  PERFORM set_config('data_v7.share_rpc', 'on', true);
  UPDATE public.exercise_catalog SET share_state = 'private', shared_at = NULL WHERE id = v_ex.id;
  PERFORM set_config('data_v7.share_rpc', 'off', true);
  RETURN jsonb_build_object('success', true, 'replayed', false);
END;
$$;

CREATE OR REPLACE FUNCTION public.import_exercise(p_source_exercise_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_trainer uuid := (SELECT auth.uid());
  v_center uuid;
  v_src public.exercise_catalog%ROWTYPE;
  v_import public.exercise_imports%ROWTYPE;
  v_copy uuid;
BEGIN
  IF v_trainer IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'unauthorized');
  END IF;
  SELECT p.center_id INTO v_center FROM public.profiles p WHERE p.id = v_trainer;
  IF v_center IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'center_required');
  END IF;
  -- 같은 사람의 같은 원본 가져오기를 한 줄로 세운다 (재시도 · 동시 요청)
  PERFORM pg_advisory_xact_lock(hashtextextended(
    'data_v7_import:' || v_trainer::text || ':' || COALESCE(p_source_exercise_id::text, ''), 0));

  SELECT * INTO v_import FROM public.exercise_imports
  WHERE source_exercise_id = p_source_exercise_id AND importer_trainer_id = v_trainer;
  IF FOUND THEN
    RETURN jsonb_build_object('success', true, 'alreadyImported', true,
      'importId', v_import.id, 'copyExerciseId', v_import.copy_exercise_id);
  END IF;

  SELECT * INTO v_src FROM public.exercise_catalog WHERE id = p_source_exercise_id FOR SHARE;
  IF NOT FOUND OR v_src.share_state <> 'shared' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'exercise_not_shared');
  END IF;
  IF v_src.center_id = v_center THEN
    RETURN jsonb_build_object('success', false, 'reason', 'own_center_exercise');
  END IF;

  PERFORM set_config('data_v7.share_rpc', 'on', true);
  INSERT INTO public.exercise_catalog (
    name, aliases, category, tags, equipment, default_cue, default_effort_kind,
    default_rep_count, default_hold_seconds, media_url, media_alt, source_note, content_version,
    status, reviewed_by, reviewed_at, center_id, measure_unit, better_direction, is_assessment,
    author_trainer_id, source_exercise_id)
  VALUES (
    v_src.name, v_src.aliases, v_src.category, v_src.tags, v_src.equipment, v_src.default_cue,
    v_src.default_effort_kind, v_src.default_rep_count, v_src.default_hold_seconds, v_src.media_url,
    v_src.media_alt, v_src.source_note, v_src.content_version, v_src.status, v_src.reviewed_by,
    v_src.reviewed_at, v_center, v_src.measure_unit, v_src.better_direction, v_src.is_assessment,
    v_trainer, v_src.id)
  RETURNING id INTO v_copy;
  PERFORM set_config('data_v7.share_rpc', 'off', true);

  INSERT INTO public.exercise_body_parts (exercise_id, body_part_id, role)
  SELECT v_copy, b.body_part_id, b.role FROM public.exercise_body_parts b WHERE b.exercise_id = v_src.id;

  INSERT INTO public.exercise_imports (source_exercise_id, importer_trainer_id, copy_exercise_id)
  VALUES (v_src.id, v_trainer, v_copy)
  RETURNING * INTO v_import;

  PERFORM public.data_v7_award_points(v_src.author_trainer_id, 'import_received', 1, v_import.id);

  RETURN jsonb_build_object('success', true, 'alreadyImported', false,
    'importId', v_import.id, 'copyExerciseId', v_copy);
END;
$$;

-- ── 7-6. 지난 '예정' 예약을 노쇼로 (예약 작업 · 관리자 전용) ────────────────
CREATE OR REPLACE FUNCTION public.data_v7_auto_no_show(p_today date DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_today date := COALESCE(p_today, public.data_v7_today());
  v_count integer;
BEGIN
  UPDATE public.lessons
     SET status = 'no_show', updated_at = clock_timestamp()
   WHERE status = 'scheduled'
     AND (ends_at AT TIME ZONE 'Asia/Seoul')::date < v_today;
  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v7_auto_no_show(date) FROM PUBLIC, anon, authenticated;

-- ── 권한: 강사 RPC 는 로그인한 강사만 ───────────────────────────────────────
REVOKE ALL ON FUNCTION public.add_member_body_measurement(uuid, date, numeric, numeric) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.assess_member_condition(uuid, text, date, smallint, numeric, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_member_condition_care(uuid, text, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_plan_targets(uuid, jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.share_exercise(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.unshare_exercise(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.import_exercise(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.add_member_body_measurement(uuid, date, numeric, numeric) TO authenticated;
GRANT EXECUTE ON FUNCTION public.assess_member_condition(uuid, text, date, smallint, numeric, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_member_condition_care(uuid, text, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.set_plan_targets(uuid, jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.share_exercise(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.unshare_exercise(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.import_exercise(uuid) TO authenticated;
