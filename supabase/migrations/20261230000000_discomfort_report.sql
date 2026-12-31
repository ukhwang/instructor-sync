-- ─────────────────────────────────────────────────────────────────────────────
-- 데이터 v2 확장 — 불편 부위 체크 / 컨디션 리포트 (Additive, 신규 테이블 0개)
--
-- 핵심 원칙
--  * 기존 v2 ERD 골격(테이블 수·FK·소유권·기존 스칼라 컬럼·member_conditions 분리)을
--    깨지 않고 최소 추가(Additive)로만 확장한다. 신규 테이블 신설 0개.
--  * 기존 레거시 RPC(open_homework, open_homework_checked, submit_homework_feedback(_v2),
--    create_homework(_v2), report_homework_event, complete_lesson, log_homework)의
--    정의·시그니처·응답은 한 글자도 바꾸지 않는다.
--  * 복수 구역×증상(tight | sharp | tingle) 저장 시 workouts / workout_items 의
--    discomfort_entries(jsonb)와 homework_logs.payload.discomfort_report 가 동일 스키마(version:1)를
--    공용하며, workout_items 기존 스칼라 컬럼(pain_body_part_id, pain_side, pain_score, numbness)에
--    최고 심각도 1건을 자동 미러링한다.
--  * score_source('mapped' | 'user')를 구분해 mapped 점수(tight=3, sharp=6, tingle=8)에서
--    tight→sharp(+3)만으로 pain_jump 가 오발동하지 않게 막는다('user' +3 이상 또는 sharp→tingle 만 발동).
--  * 운동 중 즉시 중단(report_homework_discomfort_checked) 및 exercise_id IS NULL 숙제도
--    homework_logs.payload.discomfort_report 로 100% 보존하고 위험 알림 누락을 막는다.
--  * member_conditions 는 강사 전용 민감정보로 유지하며 회원 경로에서 자동 쓰기하지 않는다.
--
-- 운영 Supabase 에는 직접 적용하지 않는다(로컬 PGlite 검증 전용, 운영 적용은 별도 승인).
-- 롤백: supabase/migrations/rollback/20261230000000_discomfort_report.down.sql
-- ─────────────────────────────────────────────────────────────────────────────

-- ── 1. workouts / workout_items jsonb 컬럼 추가 (신규 테이블 0개) ────────────
ALTER TABLE public.workouts
  ADD COLUMN IF NOT EXISTS discomfort_entries jsonb;

ALTER TABLE public.workout_items
  ADD COLUMN IF NOT EXISTS discomfort_entries jsonb;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workouts_discomfort_entries_chk') THEN
    ALTER TABLE public.workouts
      ADD CONSTRAINT workouts_discomfort_entries_chk
      CHECK (
        discomfort_entries IS NULL
        OR (
          jsonb_typeof(discomfort_entries) = 'object'
          AND discomfort_entries->'version' = '1'::jsonb
          AND jsonb_typeof(discomfort_entries->'entries') = 'array'
        )
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'workout_items_discomfort_entries_chk') THEN
    ALTER TABLE public.workout_items
      ADD CONSTRAINT workout_items_discomfort_entries_chk
      CHECK (
        discomfort_entries IS NULL
        OR (
          jsonb_typeof(discomfort_entries) = 'object'
          AND discomfort_entries->'version' = '1'::jsonb
          AND jsonb_typeof(discomfort_entries->'entries') = 'array'
        )
      );
  END IF;
END $$;

-- ── 2. risk_alerts.reason 에 노란 주의('sharp_discomfort') 1종 추가 ─────────
ALTER TABLE public.risk_alerts
  DROP CONSTRAINT IF EXISTS risk_alerts_reason_check;

ALTER TABLE public.risk_alerts
  ADD CONSTRAINT risk_alerts_reason_check
  CHECK (reason IN ('pain_high', 'pain_jump', 'numbness', 'sharp_discomfort'));

-- ── 3. body_parts 최소 자식 시드 + 기타('other') + model_region 매핑 ────────
-- 기존 13개 ID·이름·parent_id 는 수정하지 않고 model_region 만 2개 뷰에 연결한다.
UPDATE public.body_parts
   SET model_region = 'back_lumbar_pelvis'
 WHERE id IN ('lower_back', 'hip');

UPDATE public.body_parts
   SET model_region = 'back_neck_shoulder'
 WHERE id IN ('neck', 'shoulder', 'upper_back');

INSERT INTO public.body_parts (id, parent_id, name, model_region, sort_order) VALUES
  ('trapezius', 'neck',       '목·승모',       'back_neck_shoulder', 16),
  ('scapula',   'upper_back', '날개뼈 안쪽',   'back_neck_shoulder', 17),
  ('si_joint',  'hip',        '골반 위(천장)', 'back_lumbar_pelvis', 32),
  ('glute',     'hip',        '엉덩이(둔근)',  'back_lumbar_pelvis', 33),
  ('other',     NULL,         '기타',          'other',              99)
ON CONFLICT (id) DO UPDATE
  SET parent_id = EXCLUDED.parent_id,
      name = EXCLUDED.name,
      model_region = EXCLUDED.model_region,
      sort_order = EXCLUDED.sort_order;

-- ── 4. 내부 도우미: 회원 링크 쓰기 게이트 · JSONB 검증 · 미러링 ──────────────
-- 20261225*(링크 가드·동의) 적용 여부에 맞춰 가장 엄격한 현재 입구 검사를 실행한다.
-- 원문 토큰·확인증은 반환값이나 로그에 절대 남기지 않는다.
CREATE OR REPLACE FUNCTION public.discomfort_member_write_gate(p_token text, p_pass text)
RETURNS text
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_reason text;
  v_hw public.homework%ROWTYPE;
  v_phone text;
BEGIN
  IF p_token IS NULL OR btrim(p_token) = '' THEN
    RETURN 'not_found';
  END IF;

  IF pg_catalog.to_regprocedure('public.member_link_write_reject_reason(text,text)') IS NOT NULL THEN
    EXECUTE 'SELECT public.member_link_write_reject_reason($1, $2)' INTO v_reason USING p_token, p_pass;
    RETURN v_reason;
  END IF;

  IF pg_catalog.to_regprocedure('public.member_link_reject_reason(text,text)') IS NOT NULL THEN
    EXECUTE 'SELECT public.member_link_reject_reason($1, $2)' INTO v_reason USING p_token, p_pass;
    RETURN v_reason;
  END IF;

  SELECT * INTO v_hw FROM public.homework WHERE token = p_token;
  IF NOT FOUND THEN RETURN 'not_found'; END IF;
  IF v_hw.revoked_at IS NOT NULL OR v_hw.status = 'revoked' THEN RETURN 'revoked'; END IF;
  IF v_hw.token_expires_at <= clock_timestamp() THEN RETURN 'expired'; END IF;

  SELECT m.phone INTO v_phone FROM public.members m WHERE m.id = v_hw.member_id;
  IF pg_catalog.to_regprocedure('public.homework_member_phone_last4(text)') IS NOT NULL
     AND pg_catalog.to_regprocedure('public.homework_member_pass_valid(uuid,text)') IS NOT NULL THEN
    EXECUTE 'SELECT CASE WHEN public.homework_member_phone_last4($1) IS NOT NULL
                          AND NOT public.homework_member_pass_valid($2, $3)
                         THEN ''phone_check_required'' ELSE NULL END'
      INTO v_reason USING v_phone, v_hw.id, p_pass;
    RETURN v_reason;
  END IF;

  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.discomfort_member_write_gate(text, text) FROM PUBLIC, anon, authenticated;

-- 공용 discomfort_report(version: 1, entries[]) 정규화·검증.
-- 성공 시 {'ok': true, 'report': jsonb | null}, 실패 시 {'ok': false, 'reason': text}.
CREATE OR REPLACE FUNCTION public.data_v2_normalize_discomfort_report(
  p_report jsonb,
  p_homework_id uuid,
  p_default_source text DEFAULT 'survey'
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_len integer;
  v_entries jsonb := '[]'::jsonb;
  v_elem jsonb;
  v_view text;
  v_zone_id text;
  v_body_part_id text;
  v_side text;
  v_symptom text;
  v_score_source text;
  v_pain_score smallint;
  v_custom_area text;
  v_hw_item_raw text;
  v_hw_item_id uuid;
  v_hi_ex_id uuid;
  v_hi_name text;
  v_ex_raw text;
  v_exercise_id uuid;
  v_exercise_name text;
  v_source text;
  v_distinct_keys integer;
BEGIN
  IF p_report IS NULL OR p_report = 'null'::jsonb THEN
    IF p_default_source = 'live' THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_discomfort_report');
    END IF;
    RETURN jsonb_build_object('ok', true, 'report', NULL);
  END IF;

  IF jsonb_typeof(p_report) IS DISTINCT FROM 'object'
     OR COALESCE(p_report->>'version', '') <> '1'
     OR jsonb_typeof(p_report->'entries') IS DISTINCT FROM 'array' THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_discomfort_report');
  END IF;

  v_len := jsonb_array_length(p_report->'entries');
  IF v_len = 0 THEN
    IF p_default_source = 'live' THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_discomfort_report');
    END IF;
    RETURN jsonb_build_object('ok', true, 'report', NULL);
  END IF;
  IF v_len > 16 THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'invalid_discomfort_report');
  END IF;

  FOR v_elem IN SELECT value FROM jsonb_array_elements(p_report->'entries') LOOP
    IF jsonb_typeof(v_elem) IS DISTINCT FROM 'object' THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_discomfort_report');
    END IF;

    v_view := NULLIF(btrim(COALESCE(v_elem->>'view', '')), '');
    IF v_view IS NULL OR v_view NOT IN ('back_lumbar_pelvis', 'back_neck_shoulder', 'other') THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_discomfort_view');
    END IF;

    v_zone_id := NULLIF(btrim(COALESCE(v_elem->>'zone_id', '')), '');
    IF v_zone_id IS NULL OR v_zone_id !~ '^[a-z][a-z0-9_]{1,39}$' THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_discomfort_zone');
    END IF;

    v_body_part_id := NULLIF(btrim(COALESCE(v_elem->>'body_part_id', '')), '');
    IF v_body_part_id IS NULL
       OR NOT EXISTS (SELECT 1 FROM public.body_parts bp WHERE bp.id = v_body_part_id)
       OR (v_view = 'other' AND v_body_part_id <> 'other') THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_body_part');
    END IF;

    v_side := NULLIF(btrim(COALESCE(v_elem->>'side', '')), '');
    IF v_side IS NOT NULL AND v_side NOT IN ('L', 'R', 'B') THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_side');
    END IF;

    v_symptom := NULLIF(btrim(COALESCE(v_elem->>'symptom', '')), '');
    IF v_symptom IS NULL OR v_symptom NOT IN ('tight', 'sharp', 'tingle') THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_symptom');
    END IF;

    v_score_source := COALESCE(NULLIF(btrim(COALESCE(v_elem->>'score_source', '')), ''), 'mapped');
    IF v_score_source NOT IN ('mapped', 'user') THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_score_source');
    END IF;

    IF v_score_source = 'mapped' THEN
      v_pain_score := CASE v_symptom WHEN 'tight' THEN 3 WHEN 'sharp' THEN 6 ELSE 8 END;
    ELSE
      IF COALESCE(v_elem->>'pain_score', '') !~ '^([0-9]|10)$' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid_pain_score');
      END IF;
      v_pain_score := (v_elem->>'pain_score')::smallint;
    END IF;

    v_custom_area := NULLIF(btrim(COALESCE(v_elem->>'custom_area', '')), '');
    IF v_view = 'other' THEN
      IF v_custom_area IS NULL OR char_length(v_custom_area) > 40 THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid_custom_area');
      END IF;
    ELSE
      v_custom_area := NULL;
    END IF;

    v_hw_item_id := NULL;
    v_hi_ex_id := NULL;
    v_hi_name := NULL;
    v_hw_item_raw := NULLIF(btrim(COALESCE(v_elem->>'homework_item_id', '')), '');
    IF v_hw_item_raw IS NOT NULL THEN
      IF v_hw_item_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid_homework_item');
      END IF;
      SELECT hi.id, hi.exercise_id, hi.name
        INTO v_hw_item_id, v_hi_ex_id, v_hi_name
        FROM public.homework_items hi
       WHERE hi.id = v_hw_item_raw::uuid
         AND hi.homework_id = p_homework_id;
      IF NOT FOUND THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid_homework_item');
      END IF;
    END IF;

    v_exercise_id := NULL;
    v_ex_raw := NULLIF(btrim(COALESCE(v_elem->>'exercise_id', '')), '');
    IF v_ex_raw IS NOT NULL THEN
      IF v_ex_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid_exercise_id');
      END IF;
      IF v_hw_item_id IS NOT NULL AND v_hi_ex_id IS NOT NULL AND v_ex_raw::uuid <> v_hi_ex_id THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'invalid_exercise_id');
      END IF;
      IF NOT EXISTS (
        SELECT 1 FROM public.homework_items hi
        WHERE hi.homework_id = p_homework_id AND hi.exercise_id = v_ex_raw::uuid
      ) THEN
        RETURN jsonb_build_object('ok', false, 'reason', 'exercise_not_in_plan');
      END IF;
      v_exercise_id := v_ex_raw::uuid;
    ELSIF v_hw_item_id IS NOT NULL THEN
      v_exercise_id := v_hi_ex_id;
    END IF;

    v_exercise_name := NULLIF(btrim(COALESCE(v_elem->>'exercise_name', '')), '');
    IF v_exercise_name IS NOT NULL AND char_length(v_exercise_name) > 120 THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_discomfort_report');
    END IF;
    IF v_exercise_name IS NULL AND v_hi_name IS NOT NULL THEN
      v_exercise_name := left(btrim(v_hi_name), 120);
    END IF;

    v_source := COALESCE(NULLIF(btrim(COALESCE(v_elem->>'source', '')), ''), p_default_source);
    IF v_source NOT IN ('live', 'survey') THEN
      RETURN jsonb_build_object('ok', false, 'reason', 'invalid_discomfort_report');
    END IF;

    v_entries := v_entries || jsonb_build_array(jsonb_build_object(
      'view', v_view,
      'zone_id', v_zone_id,
      'body_part_id', v_body_part_id,
      'side', v_side,
      'symptom', v_symptom,
      'pain_score', v_pain_score,
      'score_source', v_score_source,
      'custom_area', v_custom_area,
      'homework_item_id', v_hw_item_id,
      'exercise_id', v_exercise_id,
      'exercise_name', v_exercise_name,
      'source', v_source
    ));
  END LOOP;

  SELECT count(DISTINCT (
           COALESCE(e->>'zone_id', '') || '|' ||
           COALESCE(e->>'custom_area', '') || '|' ||
           COALESCE(e->>'homework_item_id', '')
         ))
    INTO v_distinct_keys
    FROM jsonb_array_elements(v_entries) AS e;

  IF v_distinct_keys <> jsonb_array_length(v_entries) THEN
    RETURN jsonb_build_object('ok', false, 'reason', 'duplicate_discomfort_zone');
  END IF;

  SELECT jsonb_agg(e ORDER BY e->>'zone_id', COALESCE(e->>'custom_area', ''), COALESCE(e->>'homework_item_id', ''))
    INTO v_entries
    FROM jsonb_array_elements(v_entries) AS e;

  RETURN jsonb_build_object(
    'ok', true,
    'report', jsonb_build_object('version', 1, 'entries', COALESCE(v_entries, '[]'::jsonb))
  );
END;
$$;
REVOKE ALL ON FUNCTION public.data_v2_normalize_discomfort_report(jsonb, uuid, text) FROM PUBLIC, anon, authenticated;

-- 같은 날 운동 중 여러 번 보고한 discomfort_report 를 키 기준으로 병합(새 항목 우선, 최대 16개).
CREATE OR REPLACE FUNCTION public.data_v2_merge_discomfort_reports(p_older jsonb, p_newer jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_newer IS NULL THEN p_older
    WHEN p_older IS NULL THEN p_newer
    ELSE jsonb_build_object(
      'version', 1,
      'entries', COALESCE((
        SELECT jsonb_agg(chosen.entry ORDER BY chosen.zone_key)
        FROM (
          SELECT DISTINCT ON (zone_key) zone_key, entry
          FROM (
            SELECT (COALESCE(e->>'zone_id', '') || '|' || COALESCE(e->>'custom_area', '') || '|' || COALESCE(e->>'homework_item_id', '')) AS zone_key,
                   e AS entry,
                   2 AS priority
              FROM jsonb_array_elements(COALESCE(p_newer->'entries', '[]'::jsonb)) AS e
            UNION ALL
            SELECT (COALESCE(e->>'zone_id', '') || '|' || COALESCE(e->>'custom_area', '') || '|' || COALESCE(e->>'homework_item_id', '')) AS zone_key,
                   e AS entry,
                   1 AS priority
              FROM jsonb_array_elements(COALESCE(p_older->'entries', '[]'::jsonb)) AS e
          ) combined
          ORDER BY zone_key, priority DESC
          LIMIT 16
        ) chosen
      ), '[]'::jsonb)
    )
  END
$$;
REVOKE ALL ON FUNCTION public.data_v2_merge_discomfort_reports(jsonb, jsonb) FROM PUBLIC, anon, authenticated;

-- entries 배열에서 최고 심각도(tingle > sharp > tight, 동률 시 점수 높은 순) 1건을 뽑아
-- workout_items 기존 스칼라 컬럼에 미러링할 값을 계산한다.
CREATE OR REPLACE FUNCTION public.data_v2_pick_top_discomfort(p_entries jsonb)
RETURNS jsonb
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN p_entries IS NULL OR jsonb_typeof(p_entries) <> 'array' OR jsonb_array_length(p_entries) = 0 THEN NULL
    ELSE (
      SELECT jsonb_build_object(
        'pain_body_part_id', top.e->>'body_part_id',
        'pain_side', NULLIF(top.e->>'side', ''),
        'pain_score', (top.e->>'pain_score')::smallint,
        'score_source', COALESCE(top.e->>'score_source', 'mapped'),
        'symptom', top.e->>'symptom',
        'numbness', EXISTS (
          SELECT 1 FROM jsonb_array_elements(p_entries) AS x WHERE x->>'symptom' = 'tingle'
        )
      )
      FROM (
        SELECT e, ord
        FROM jsonb_array_elements(p_entries) WITH ORDINALITY AS t(e, ord)
        ORDER BY
          (CASE e->>'symptom' WHEN 'tingle' THEN 3 WHEN 'sharp' THEN 2 ELSE 1 END) DESC,
          (e->>'pain_score')::integer DESC,
          ord ASC
        LIMIT 1
      ) top
    )
  END
$$;
REVOKE ALL ON FUNCTION public.data_v2_pick_top_discomfort(jsonb) FROM PUBLIC, anon, authenticated;

-- entries 자체에서 발생하는 즉시 위험 알림 사유 목록(exercise_id IS NULL 숙제의 알림 보존용).
CREATE OR REPLACE FUNCTION public.data_v2_compute_report_risk_reasons(p_entries jsonb)
RETURNS text[]
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT COALESCE(array_agg(r ORDER BY r), '{}'::text[])
  FROM (
    SELECT 'numbness'::text AS r
      WHERE p_entries IS NOT NULL
        AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_entries) e WHERE e->>'symptom' = 'tingle')
    UNION
    SELECT 'sharp_discomfort'::text AS r
      WHERE p_entries IS NOT NULL
        AND EXISTS (SELECT 1 FROM jsonb_array_elements(p_entries) e WHERE e->>'symptom' = 'sharp')
    UNION
    SELECT 'pain_high'::text AS r
      WHERE p_entries IS NOT NULL
        AND EXISTS (
          SELECT 1 FROM jsonb_array_elements(p_entries) e
          WHERE e->>'score_source' = 'user' AND (e->>'pain_score')::integer >= 7
        )
  ) reasons
$$;
REVOKE ALL ON FUNCTION public.data_v2_compute_report_risk_reasons(jsonb) FROM PUBLIC, anon, authenticated;

-- ── 5. 위험 알림 규칙 확장 (sharp_discomfort + pain_jump 오발동 방지) ────────
CREATE OR REPLACE FUNCTION public.data_v2_raise_risk_alerts(p_workout_item_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_item public.workout_items%ROWTYPE;
  v_workout public.workouts%ROWTYPE;
  v_member_id uuid;
  v_prev smallint;
  v_entries jsonb;
  v_entry jsonb;
  v_bp text;
  v_symptom text;
  v_score smallint;
  v_source text;
  v_prev_item public.workout_items%ROWTYPE;
  v_prev_bp_top jsonb;
  v_prev_symptom text;
  v_prev_score smallint;
BEGIN
  SELECT * INTO v_item FROM public.workout_items WHERE id = p_workout_item_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO v_workout FROM public.workouts WHERE id = v_item.workout_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT h.member_id INTO v_member_id FROM public.homework h WHERE h.id = v_workout.homework_id;

  -- 기존 경로(discomfort_entries IS NULL): 기존 3종 규칙과 100% 동일하게 동작한다.
  IF v_item.discomfort_entries IS NULL THEN
    IF v_item.pain_score IS NOT NULL AND v_item.pain_score >= 7 THEN
      INSERT INTO public.risk_alerts (trainer_id, workout_item_id, reason)
      VALUES (v_workout.trainer_id, v_item.id, 'pain_high')
      ON CONFLICT (workout_item_id, reason) DO NOTHING;
    END IF;

    IF v_item.numbness THEN
      INSERT INTO public.risk_alerts (trainer_id, workout_item_id, reason)
      VALUES (v_workout.trainer_id, v_item.id, 'numbness')
      ON CONFLICT (workout_item_id, reason) DO NOTHING;
    END IF;

    IF v_item.pain_score IS NOT NULL THEN
      SELECT wi.pain_score INTO v_prev
      FROM public.workout_items wi
      JOIN public.workouts w ON w.id = wi.workout_id
      JOIN public.homework h ON h.id = w.homework_id
      WHERE h.member_id = v_member_id
        AND h.trainer_id = v_workout.trainer_id
        AND wi.pain_score IS NOT NULL
        AND wi.id <> v_item.id
        AND (
          (v_item.pain_body_part_id IS NOT NULL AND wi.pain_body_part_id = v_item.pain_body_part_id)
          OR (v_item.pain_body_part_id IS NULL AND wi.exercise_id = v_item.exercise_id)
        )
        AND (w.performed_on, wi.created_at, wi.id) < (v_workout.performed_on, v_item.created_at, v_item.id)
      ORDER BY w.performed_on DESC, wi.created_at DESC, wi.id DESC
      LIMIT 1;

      IF v_prev IS NOT NULL AND (v_item.pain_score - v_prev) >= 3 THEN
        INSERT INTO public.risk_alerts (trainer_id, workout_item_id, reason)
        VALUES (v_workout.trainer_id, v_item.id, 'pain_jump')
        ON CONFLICT (workout_item_id, reason) DO NOTHING;
      END IF;
    END IF;
    RETURN;
  END IF;

  -- 확장 경로(discomfort_entries IS NOT NULL)
  v_entries := COALESCE(v_item.discomfort_entries->'entries', '[]'::jsonb);

  IF v_item.numbness OR EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_entries) e WHERE e->>'symptom' = 'tingle'
  ) THEN
    INSERT INTO public.risk_alerts (trainer_id, workout_item_id, reason)
    VALUES (v_workout.trainer_id, v_item.id, 'numbness')
    ON CONFLICT (workout_item_id, reason) DO NOTHING;
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_entries) e WHERE e->>'symptom' = 'sharp'
  ) THEN
    INSERT INTO public.risk_alerts (trainer_id, workout_item_id, reason)
    VALUES (v_workout.trainer_id, v_item.id, 'sharp_discomfort')
    ON CONFLICT (workout_item_id, reason) DO NOTHING;
  END IF;

  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(v_entries) e
    WHERE e->>'score_source' = 'user' AND (e->>'pain_score')::integer >= 7
  ) THEN
    INSERT INTO public.risk_alerts (trainer_id, workout_item_id, reason)
    VALUES (v_workout.trainer_id, v_item.id, 'pain_high')
    ON CONFLICT (workout_item_id, reason) DO NOTHING;
  END IF;

  -- pain_jump:
  --  * score_source = 'user' 이면 같은 부위 직전 통증 점수 대비 +3 이상일 때 발동
  --  * score_source = 'mapped' 이면 tight(3)→sharp(6) 오발동을 막고 sharp→tingle 상승 시에만 발동
  FOR v_entry IN SELECT value FROM jsonb_array_elements(v_entries) LOOP
    v_bp := v_entry->>'body_part_id';
    v_symptom := v_entry->>'symptom';
    v_score := (v_entry->>'pain_score')::smallint;
    v_source := COALESCE(v_entry->>'score_source', 'mapped');

    SELECT wi.* INTO v_prev_item
    FROM public.workout_items wi
    JOIN public.workouts w ON w.id = wi.workout_id
    JOIN public.homework h ON h.id = w.homework_id
    WHERE h.member_id = v_member_id
      AND h.trainer_id = v_workout.trainer_id
      AND wi.id <> v_item.id
      AND (
        (wi.discomfort_entries IS NOT NULL AND EXISTS (
          SELECT 1 FROM jsonb_array_elements(wi.discomfort_entries->'entries') pe
          WHERE pe->>'body_part_id' = v_bp
        ))
        OR (wi.discomfort_entries IS NULL AND wi.pain_body_part_id = v_bp AND wi.pain_score IS NOT NULL)
      )
      AND (w.performed_on, wi.created_at, wi.id) < (v_workout.performed_on, v_item.created_at, v_item.id)
    ORDER BY w.performed_on DESC, wi.created_at DESC, wi.id DESC
    LIMIT 1;

    IF FOUND THEN
      IF v_prev_item.discomfort_entries IS NOT NULL THEN
        SELECT public.data_v2_pick_top_discomfort(
                 COALESCE(jsonb_agg(pe), '[]'::jsonb)
               )
          INTO v_prev_bp_top
          FROM jsonb_array_elements(v_prev_item.discomfort_entries->'entries') pe
         WHERE pe->>'body_part_id' = v_bp;
        v_prev_score := (v_prev_bp_top->>'pain_score')::smallint;
        v_prev_symptom := v_prev_bp_top->>'symptom';
      ELSE
        v_prev_score := v_prev_item.pain_score;
        v_prev_symptom := CASE
          WHEN v_prev_item.numbness THEN 'tingle'
          WHEN v_prev_item.pain_score = 6 THEN 'sharp'
          ELSE NULL
        END;
      END IF;

      IF (v_source = 'user' AND v_prev_score IS NOT NULL AND (v_score - v_prev_score) >= 3)
         OR (v_source = 'mapped' AND v_symptom = 'tingle' AND v_prev_symptom = 'sharp') THEN
        INSERT INTO public.risk_alerts (trainer_id, workout_item_id, reason)
        VALUES (v_workout.trainer_id, v_item.id, 'pain_jump')
        ON CONFLICT (workout_item_id, reason) DO NOTHING;
        EXIT;
      END IF;
    END IF;
  END LOOP;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v2_raise_risk_alerts(uuid) FROM PUBLIC, anon, authenticated;

-- 새 구조화 실시간 불편 보고(payload.discomfort_report 존재)는 report_homework_discomfort 가
-- 직접 workouts / workout_items / risk_alerts 를 정밀 반영하므로 레거시 일괄 덮어쓰기 트리거는 건너뛴다.
CREATE OR REPLACE FUNCTION public.data_v2_apply_live_pain()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_workout_id uuid;
BEGIN
  IF NEW.payload ? 'discomfort_report' THEN
    RETURN NEW;
  END IF;
  IF COALESCE(NEW.payload->>'pain_level', '') !~ '^[0-9]{1,2}$' THEN
    RETURN NEW;
  END IF;
  BEGIN
    SELECT w.id INTO v_workout_id FROM public.workouts w
    WHERE w.homework_id = NEW.homework_id AND w.kind = 'home'
      AND w.performed_on = (NEW.created_at AT TIME ZONE 'Asia/Seoul')::date;
    IF v_workout_id IS NULL THEN RETURN NEW; END IF;

    UPDATE public.workouts SET feel = 'hurt' WHERE id = v_workout_id;
    UPDATE public.workout_items wi
       SET pain_score = COALESCE(wi.pain_score, (NEW.payload->>'pain_level')::smallint)
     WHERE wi.workout_id = v_workout_id
       AND (NEW.payload->>'pain_level')::smallint BETWEEN 0 AND 10;
  EXCEPTION WHEN OTHERS THEN
    NULL;
  END;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.data_v2_apply_live_pain() FROM PUBLIC, anon, authenticated;

-- ── 6. 운동 중 즉시 불편 부위 기록 / 중단 RPC (Additive + _checked) ─────────
CREATE OR REPLACE FUNCTION public.report_homework_discomfort(
  p_token text,
  p_pass text,
  p_report jsonb,
  p_note text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hw public.homework%ROWTYPE;
  v_gate text;
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_norm jsonb;
  v_report jsonb;
  v_entries jsonb;
  v_top jsonb;
  v_areas text[];
  v_reasons text[];
  v_payload jsonb;
  v_existing public.homework_member_event_requests%ROWTYPE;
  v_today date := (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date;
  v_created timestamptz;
  v_log_id uuid;
  v_default_ex uuid;
  v_workout public.workouts%ROWTYPE;
  v_workout_id uuid := NULL;
  v_feel text;
  v_alerts jsonb := '[]'::jsonb;
  v_response jsonb;
  rec record;
BEGIN
  v_gate := public.discomfort_member_write_gate(p_token, p_pass);
  IF v_gate IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', v_gate);
  END IF;

  IF p_request_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_request_id');
  END IF;
  IF v_note IS NOT NULL AND char_length(v_note) > 500 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_note');
  END IF;

  SELECT * INTO v_hw FROM public.homework WHERE token = p_token FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_found');
  END IF;
  IF v_hw.revoked_at IS NOT NULL OR v_hw.status = 'revoked' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'revoked');
  END IF;
  IF v_hw.token_expires_at <= clock_timestamp() THEN
    RETURN jsonb_build_object('success', false, 'reason', 'expired');
  END IF;

  v_norm := public.data_v2_normalize_discomfort_report(p_report, v_hw.id, 'live');
  IF COALESCE((v_norm->>'ok')::boolean, false) IS NOT TRUE OR v_norm->'report' = 'null'::jsonb THEN
    RETURN jsonb_build_object('success', false, 'reason', COALESCE(v_norm->>'reason', 'invalid_discomfort_report'));
  END IF;
  v_report := v_norm->'report';
  v_entries := v_report->'entries';
  v_top := public.data_v2_pick_top_discomfort(v_entries);

  v_payload := jsonb_build_object('kind', 'discomfort_live', 'report', v_report, 'note', v_note);

  SELECT * INTO v_existing FROM public.homework_member_event_requests
   WHERE homework_id = v_hw.id AND request_id = p_request_id;
  IF FOUND THEN
    IF v_existing.request_payload IS DISTINCT FROM v_payload THEN
      RETURN jsonb_build_object('success', false, 'reason', 'request_payload_conflict');
    END IF;
    RETURN v_existing.response;
  END IF;

  IF (SELECT count(*) FROM public.homework_member_event_requests WHERE homework_id = v_hw.id) >= 30 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'too_many_events');
  END IF;

  -- schedule-server.ts 의 livePainPayloadSchema(1~10자, 최대 8개) 호환용 짧은 부위명 목록
  SELECT COALESCE(array_agg(lbl ORDER BY lbl), ARRAY['기타']::text[])
    INTO v_areas
    FROM (
      SELECT DISTINCT left(
        CASE
          WHEN e->>'view' = 'other' THEN COALESCE(NULLIF(e->>'custom_area', ''), '기타')
          ELSE COALESCE((SELECT bp.name FROM public.body_parts bp WHERE bp.id = e->>'body_part_id'), '기타')
        END, 10) AS lbl
      FROM jsonb_array_elements(v_entries) AS e
      LIMIT 8
    ) sub;

  v_reasons := public.data_v2_compute_report_risk_reasons(v_entries);
  v_created := clock_timestamp();

  -- 1) homework_logs 에 항상 즉시 보존 (exercise_id IS NULL 숙제 포함 100% 보존)
  INSERT INTO public.homework_logs (homework_id, kind, payload, created_at)
  VALUES (
    v_hw.id,
    'pain',
    jsonb_strip_nulls(jsonb_build_object(
      'pain_area', array_to_string(v_areas, ', '),
      'pain_areas', to_jsonb(v_areas),
      'pain_level', GREATEST(1, COALESCE((v_top->>'pain_score')::integer, 3)),
      'note', v_note,
      'source', 'live'
    )) || jsonb_build_object(
      'discomfort_report', v_report,
      'risk_reasons', to_jsonb(v_reasons)
    ),
    v_created
  )
  RETURNING id INTO v_log_id;

  -- 2) 카탈로그 매핑 동작이 있는 숙제라면 최종 제출 전 즉시 중단해도 workouts / workout_items / risk_alerts 생성
  SELECT hi.exercise_id INTO v_default_ex
    FROM public.homework_items hi
   WHERE hi.homework_id = v_hw.id
     AND hi.exercise_id IS NOT NULL
     AND (hi.stopped_on IS NULL OR hi.stopped_on > v_today)
   ORDER BY hi.order_index, hi.id
   LIMIT 1;

  IF v_default_ex IS NOT NULL AND v_today >= (v_hw.created_at AT TIME ZONE 'Asia/Seoul')::date THEN
    v_feel := CASE
      WHEN COALESCE((v_top->>'numbness')::boolean, false) OR COALESCE((v_top->>'pain_score')::integer, 0) >= 7 THEN 'hurt'
      ELSE 'uneasy'
    END;

    INSERT INTO public.workouts (
      trainer_id, homework_id, performed_on, kind, feel, member_note, discomfort_entries, request_id
    )
    VALUES (
      v_hw.trainer_id, v_hw.id, v_today, 'home', v_feel, v_note, v_report, p_request_id
    )
    ON CONFLICT (homework_id, performed_on, kind) DO UPDATE
      SET feel = CASE
            WHEN workouts.feel = 'hurt' OR EXCLUDED.feel = 'hurt' THEN 'hurt'
            ELSE EXCLUDED.feel
          END,
          member_note = COALESCE(EXCLUDED.member_note, workouts.member_note),
          discomfort_entries = public.data_v2_merge_discomfort_reports(workouts.discomfort_entries, EXCLUDED.discomfort_entries)
    RETURNING * INTO v_workout;

    v_workout_id := v_workout.id;

    FOR rec IN
      SELECT target_ex,
             jsonb_build_object('version', 1, 'entries', jsonb_agg(e)) AS item_report
        FROM (
          SELECT CASE
                   WHEN NULLIF(e->>'exercise_id', '') IS NOT NULL
                        AND EXISTS (
                          SELECT 1 FROM public.homework_items hi
                          WHERE hi.homework_id = v_hw.id
                            AND hi.exercise_id = (e->>'exercise_id')::uuid
                            AND (hi.stopped_on IS NULL OR hi.stopped_on > v_today)
                        )
                   THEN (e->>'exercise_id')::uuid
                   ELSE v_default_ex
                 END AS target_ex,
                 e
            FROM jsonb_array_elements(v_entries) AS e
        ) grouped
       GROUP BY target_ex
    LOOP
      INSERT INTO public.workout_items (
        workout_id, exercise_id, completed, discomfort_entries,
        pain_body_part_id, pain_side, pain_score, numbness
      )
      SELECT
        v_workout.id,
        rec.target_ex,
        false,
        rec.item_report,
        top_item->>'pain_body_part_id',
        NULLIF(top_item->>'pain_side', ''),
        (top_item->>'pain_score')::smallint,
        COALESCE((top_item->>'numbness')::boolean, false)
      FROM (SELECT public.data_v2_pick_top_discomfort(rec.item_report->'entries') AS top_item) t
      ON CONFLICT (workout_id, exercise_id) DO UPDATE
        SET discomfort_entries = public.data_v2_merge_discomfort_reports(workout_items.discomfort_entries, EXCLUDED.discomfort_entries),
            pain_body_part_id = (public.data_v2_pick_top_discomfort(
              public.data_v2_merge_discomfort_reports(workout_items.discomfort_entries, EXCLUDED.discomfort_entries)->'entries'
            ))->>'pain_body_part_id',
            pain_side = NULLIF((public.data_v2_pick_top_discomfort(
              public.data_v2_merge_discomfort_reports(workout_items.discomfort_entries, EXCLUDED.discomfort_entries)->'entries'
            ))->>'pain_side', ''),
            pain_score = ((public.data_v2_pick_top_discomfort(
              public.data_v2_merge_discomfort_reports(workout_items.discomfort_entries, EXCLUDED.discomfort_entries)->'entries'
            ))->>'pain_score')::smallint,
            numbness = COALESCE(((public.data_v2_pick_top_discomfort(
              public.data_v2_merge_discomfort_reports(workout_items.discomfort_entries, EXCLUDED.discomfort_entries)->'entries'
            ))->>'numbness')::boolean, false);
    END LOOP;

    FOR rec IN SELECT id FROM public.workout_items WHERE workout_id = v_workout.id LOOP
      PERFORM public.data_v2_raise_risk_alerts(rec.id);
    END LOOP;

    SELECT COALESCE(jsonb_agg(jsonb_build_object(
             'id', ra.id, 'reason', ra.reason, 'workoutItemId', ra.workout_item_id
           ) ORDER BY ra.raised_at, ra.reason), '[]'::jsonb)
      INTO v_alerts
      FROM public.risk_alerts ra
     WHERE ra.workout_item_id IN (SELECT id FROM public.workout_items WHERE workout_id = v_workout.id);
  ELSE
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', NULL, 'reason', r, 'workoutItemId', NULL) ORDER BY r), '[]'::jsonb)
      INTO v_alerts
      FROM unnest(v_reasons) AS r;
  END IF;

  v_response := jsonb_build_object(
    'success', true,
    'log_id', v_log_id,
    'workout_id', v_workout_id,
    'saved_to_workouts', v_workout_id IS NOT NULL,
    'alerts', v_alerts,
    'created_at', v_created
  );

  INSERT INTO public.homework_member_event_requests (homework_id, request_id, request_payload, response)
  VALUES (v_hw.id, p_request_id, v_payload, v_response);

  RETURN v_response;
END;
$$;
REVOKE ALL ON FUNCTION public.report_homework_discomfort(text, text, jsonb, text, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.report_homework_discomfort_checked(
  p_token text,
  p_pass text,
  p_report jsonb,
  p_note text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_reason text := public.discomfort_member_write_gate(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', v_reason);
  END IF;
  RETURN public.report_homework_discomfort(p_token, p_pass, p_report, p_note, p_request_id);
END;
$$;
REVOKE ALL ON FUNCTION public.report_homework_discomfort_checked(text, text, jsonb, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.report_homework_discomfort_checked(text, text, jsonb, text, uuid) TO anon, authenticated;

-- ── 7. 완료 설문 운동 기록 + 복수 불편 부위 제출 RPC (Additive + _checked) ──
CREATE OR REPLACE FUNCTION public.submit_workout_discomfort(
  p_token text,
  p_performed_on date,
  p_items jsonb,
  p_discomfort_report jsonb DEFAULT NULL,
  p_feel text DEFAULT NULL,
  p_note text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_hw public.homework%ROWTYPE;
  v_workout public.workouts%ROWTYPE;
  v_existing public.workout_requests%ROWTYPE;
  v_today date := (clock_timestamp() AT TIME ZONE 'Asia/Seoul')::date;
  v_day date;
  v_feel text := NULLIF(btrim(COALESCE(p_feel, '')), '');
  v_note text := NULLIF(btrim(COALESCE(p_note, '')), '');
  v_norm jsonb;
  v_report jsonb := NULL;
  v_entries jsonb := '[]'::jsonb;
  v_first_ex uuid;
  v_items jsonb;
  v_payload jsonb;
  v_response jsonb;
  v_alerts jsonb;
  rec record;
BEGIN
  IF p_request_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_request_id');
  END IF;

  SELECT * INTO v_hw FROM public.homework WHERE token = p_token FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_found');
  END IF;
  IF v_hw.revoked_at IS NOT NULL OR v_hw.status = 'revoked' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'revoked');
  END IF;
  IF v_hw.token_expires_at <= clock_timestamp() THEN
    RETURN jsonb_build_object('success', false, 'reason', 'expired');
  END IF;

  v_day := COALESCE(p_performed_on, v_today);
  IF v_day > v_today OR v_day < (v_hw.created_at AT TIME ZONE 'Asia/Seoul')::date THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_performed_on');
  END IF;
  IF v_feel IS NOT NULL AND v_feel NOT IN ('good', 'uneasy', 'hurt') THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_feel');
  END IF;
  IF v_note IS NOT NULL AND char_length(v_note) > 500 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_note');
  END IF;

  IF jsonb_typeof(p_items) IS DISTINCT FROM 'array'
     OR jsonb_array_length(p_items) NOT BETWEEN 1 AND 20 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_items');
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) AS it
    WHERE jsonb_typeof(it) IS DISTINCT FROM 'object'
      OR COALESCE(it->>'exercise_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      OR (it ? 'completed' AND jsonb_typeof(it->'completed') <> 'boolean')
      OR (NULLIF(it->>'done_sets', '') IS NOT NULL AND it->>'done_sets' !~ '^[0-9]{1,2}$')
      OR (NULLIF(it->>'done_reps', '') IS NOT NULL AND it->>'done_reps' !~ '^[0-9]{1,3}$')
      OR (NULLIF(it->>'done_seconds', '') IS NOT NULL AND CASE
            WHEN it->>'done_seconds' ~ '^[0-9]{1,4}$'
            THEN (it->>'done_seconds')::integer > 7200 ELSE true END)
      OR (NULLIF(btrim(COALESCE(it->>'intensity', '')), '') IS NOT NULL
          AND char_length(btrim(it->>'intensity')) > 20)
      OR (NULLIF(it->>'measured_value', '') IS NOT NULL
          AND it->>'measured_value' !~ '^[0-9]{1,6}(\.[0-9]{1,3})?$')
      OR (NULLIF(it->>'pain_score', '') IS NOT NULL AND it->>'pain_score' !~ '^([0-9]|10)$')
      OR (NULLIF(it->>'pain_side', '') IS NOT NULL AND it->>'pain_side' NOT IN ('L', 'R', 'B'))
      OR (it ? 'numbness' AND jsonb_typeof(it->'numbness') <> 'boolean')
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_items');
  END IF;
  IF (SELECT count(DISTINCT it->>'exercise_id') FROM jsonb_array_elements(p_items) AS it)
     <> jsonb_array_length(p_items) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_items');
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) AS it
    WHERE NULLIF(it->>'pain_body_part_id', '') IS NOT NULL
      AND NOT EXISTS (SELECT 1 FROM public.body_parts bp WHERE bp.id = it->>'pain_body_part_id')
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_body_part');
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) AS it
    WHERE NULLIF(it->>'pain_score', '') IS NOT NULL
      AND NULLIF(it->>'pain_body_part_id', '') IS NULL
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'pain_body_part_required');
  END IF;
  IF EXISTS (
    SELECT 1 FROM jsonb_array_elements(p_items) AS it
    WHERE NOT EXISTS (
      SELECT 1 FROM public.homework_items hi
      WHERE hi.homework_id = v_hw.id
        AND hi.exercise_id = (it->>'exercise_id')::uuid
        AND (hi.stopped_on IS NULL OR hi.stopped_on > v_day)
    )
  ) THEN
    RETURN jsonb_build_object('success', false, 'reason', 'exercise_not_in_plan');
  END IF;

  v_norm := public.data_v2_normalize_discomfort_report(p_discomfort_report, v_hw.id, 'survey');
  IF COALESCE((v_norm->>'ok')::boolean, false) IS NOT TRUE THEN
    RETURN jsonb_build_object('success', false, 'reason', COALESCE(v_norm->>'reason', 'invalid_discomfort_report'));
  END IF;
  IF v_norm->'report' IS NOT NULL AND v_norm->'report' <> 'null'::jsonb THEN
    v_report := v_norm->'report';
    v_entries := v_report->'entries';
  END IF;

  -- 첫 번째 제출 동작(전체 설문 단위 불편 항목의 기본 귀속 대상)
  SELECT (it->>'exercise_id')::uuid INTO v_first_ex
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(it, ord)
   ORDER BY ord ASC
   LIMIT 1;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'exercise_id', item_row.ex_id,
           'completed', item_row.completed,
           'done_sets', item_row.done_sets,
           'done_reps', item_row.done_reps,
           'done_seconds', item_row.done_seconds,
           'intensity', item_row.intensity,
           'measured_value', item_row.measured_value,
           'discomfort_entries', item_row.item_report,
           'pain_body_part_id', COALESCE(item_row.top_discomfort->>'pain_body_part_id', item_row.raw_bp),
           'pain_side', CASE
             WHEN item_row.top_discomfort IS NOT NULL THEN NULLIF(item_row.top_discomfort->>'pain_side', '')
             ELSE item_row.raw_side
           END,
           'pain_score', CASE
             WHEN item_row.top_discomfort IS NOT NULL THEN (item_row.top_discomfort->>'pain_score')::smallint
             ELSE item_row.raw_score
           END,
           'numbness', CASE
             WHEN item_row.top_discomfort IS NOT NULL THEN COALESCE((item_row.top_discomfort->>'numbness')::boolean, false)
             ELSE item_row.raw_numbness
           END
         ) ORDER BY item_row.ex_id), '[]'::jsonb)
    INTO v_items
    FROM (
      SELECT
        (it->>'exercise_id')::uuid AS ex_id,
        COALESCE((it->>'completed')::boolean, true) AS completed,
        NULLIF(it->>'done_sets', '')::smallint AS done_sets,
        NULLIF(it->>'done_reps', '')::smallint AS done_reps,
        NULLIF(it->>'done_seconds', '')::integer AS done_seconds,
        NULLIF(btrim(COALESCE(it->>'intensity', '')), '') AS intensity,
        NULLIF(it->>'measured_value', '')::numeric AS measured_value,
        NULLIF(it->>'pain_body_part_id', '') AS raw_bp,
        NULLIF(it->>'pain_side', '') AS raw_side,
        NULLIF(it->>'pain_score', '')::smallint AS raw_score,
        COALESCE((it->>'numbness')::boolean, false) AS raw_numbness,
        CASE
          WHEN jsonb_array_length(matched.arr) > 0
          THEN jsonb_build_object('version', 1, 'entries', matched.arr)
          ELSE NULL
        END AS item_report,
        public.data_v2_pick_top_discomfort(matched.arr) AS top_discomfort
      FROM jsonb_array_elements(p_items) AS it
      CROSS JOIN LATERAL (
        SELECT COALESCE(jsonb_agg(e), '[]'::jsonb) AS arr
          FROM jsonb_array_elements(v_entries) AS e
         WHERE (
           NULLIF(e->>'exercise_id', '') IS NOT NULL
           AND EXISTS (
             SELECT 1 FROM jsonb_array_elements(p_items) AS p2
             WHERE (p2->>'exercise_id')::uuid = (e->>'exercise_id')::uuid
           )
           AND (e->>'exercise_id')::uuid = (it->>'exercise_id')::uuid
         ) OR (
           (
             NULLIF(e->>'exercise_id', '') IS NULL
             OR NOT EXISTS (
               SELECT 1 FROM jsonb_array_elements(p_items) AS p2
               WHERE (p2->>'exercise_id')::uuid = (e->>'exercise_id')::uuid
             )
           )
           AND (it->>'exercise_id')::uuid = v_first_ex
         )
      ) matched
    ) item_row;

  v_payload := jsonb_build_object(
    'performed_on', v_day,
    'feel', v_feel,
    'note', v_note,
    'discomfort_report', v_report,
    'items', v_items
  );

  SELECT * INTO v_existing FROM public.workout_requests
   WHERE homework_id = v_hw.id AND request_id = p_request_id;
  IF FOUND THEN
    IF v_existing.request_payload IS DISTINCT FROM v_payload THEN
      RETURN jsonb_build_object('success', false, 'reason', 'request_payload_conflict');
    END IF;
    RETURN v_existing.response;
  END IF;

  INSERT INTO public.workouts (
    trainer_id, homework_id, performed_on, kind, feel, member_note, discomfort_entries, request_id
  )
  VALUES (
    v_hw.trainer_id, v_hw.id, v_day, 'home', v_feel, v_note, v_report, p_request_id
  )
  ON CONFLICT (homework_id, performed_on, kind) DO UPDATE
    SET feel = EXCLUDED.feel,
        member_note = EXCLUDED.member_note,
        discomfort_entries = EXCLUDED.discomfort_entries,
        request_id = EXCLUDED.request_id
  RETURNING * INTO v_workout;

  DELETE FROM public.workout_items wi
   WHERE wi.workout_id = v_workout.id
     AND NOT EXISTS (
       SELECT 1 FROM jsonb_array_elements(v_items) AS it
       WHERE (it->>'exercise_id')::uuid = wi.exercise_id
     );

  INSERT INTO public.workout_items (
    workout_id, exercise_id, completed, done_sets, done_reps, done_seconds,
    intensity, measured_value, discomfort_entries, pain_body_part_id, pain_side, pain_score, numbness
  )
  SELECT
    v_workout.id,
    (it->>'exercise_id')::uuid,
    COALESCE((it->>'completed')::boolean, true),
    NULLIF(it->>'done_sets', '')::smallint,
    NULLIF(it->>'done_reps', '')::smallint,
    NULLIF(it->>'done_seconds', '')::integer,
    NULLIF(btrim(COALESCE(it->>'intensity', '')), ''),
    NULLIF(it->>'measured_value', '')::numeric,
    CASE WHEN it->'discomfort_entries' = 'null'::jsonb THEN NULL ELSE it->'discomfort_entries' END,
    NULLIF(it->>'pain_body_part_id', ''),
    NULLIF(it->>'pain_side', ''),
    NULLIF(it->>'pain_score', '')::smallint,
    COALESCE((it->>'numbness')::boolean, false)
  FROM jsonb_array_elements(v_items) AS it
  ON CONFLICT (workout_id, exercise_id) DO UPDATE
    SET completed = EXCLUDED.completed,
        done_sets = EXCLUDED.done_sets,
        done_reps = EXCLUDED.done_reps,
        done_seconds = EXCLUDED.done_seconds,
        intensity = EXCLUDED.intensity,
        measured_value = EXCLUDED.measured_value,
        discomfort_entries = EXCLUDED.discomfort_entries,
        pain_body_part_id = EXCLUDED.pain_body_part_id,
        pain_side = EXCLUDED.pain_side,
        pain_score = EXCLUDED.pain_score,
        numbness = EXCLUDED.numbness;

  -- 재제출로 완화된 항목의 미확인 알림을 정리한 뒤 현재 기준으로 다시 올린다.
  DELETE FROM public.risk_alerts ra
   WHERE ra.workout_item_id IN (SELECT id FROM public.workout_items WHERE workout_id = v_workout.id)
     AND ra.acked_at IS NULL;

  FOR rec IN SELECT id FROM public.workout_items WHERE workout_id = v_workout.id LOOP
    PERFORM public.data_v2_raise_risk_alerts(rec.id);
  END LOOP;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
           'id', ra.id, 'reason', ra.reason, 'workoutItemId', ra.workout_item_id
         ) ORDER BY ra.raised_at, ra.reason), '[]'::jsonb)
    INTO v_alerts
    FROM public.risk_alerts ra
   WHERE ra.workout_item_id IN (SELECT id FROM public.workout_items WHERE workout_id = v_workout.id);

  v_response := jsonb_build_object(
    'success', true,
    'workout', jsonb_build_object(
      'id', v_workout.id,
      'performedOn', v_workout.performed_on,
      'kind', v_workout.kind,
      'feel', v_workout.feel,
      'discomfortReport', v_workout.discomfort_entries,
      'requestId', v_workout.request_id
    ),
    'items', (
      SELECT COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.exercise_id), '[]'::jsonb)
      FROM (
        SELECT exercise_id, completed, done_sets, done_reps, done_seconds, intensity,
               measured_value, discomfort_entries, pain_body_part_id, pain_side, pain_score, numbness
        FROM public.workout_items WHERE workout_id = v_workout.id
      ) x
    ),
    'alerts', v_alerts
  );

  INSERT INTO public.workout_requests (homework_id, request_id, request_payload, response)
  VALUES (v_hw.id, p_request_id, v_payload, v_response);

  RETURN v_response;
END;
$$;
REVOKE ALL ON FUNCTION public.submit_workout_discomfort(text, date, jsonb, jsonb, text, text, uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_workout_discomfort_checked(
  p_token text,
  p_pass text,
  p_performed_on date,
  p_items jsonb,
  p_discomfort_report jsonb DEFAULT NULL,
  p_feel text DEFAULT NULL,
  p_note text DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_reason text := public.discomfort_member_write_gate(p_token, p_pass);
BEGIN
  IF v_reason IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', v_reason);
  END IF;
  RETURN public.submit_workout_discomfort(
    p_token, p_performed_on, p_items, p_discomfort_report, p_feel, p_note, p_request_id
  );
END;
$$;
REVOKE ALL ON FUNCTION public.submit_workout_discomfort_checked(text, text, date, jsonb, jsonb, text, text, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_workout_discomfort_checked(text, text, date, jsonb, jsonb, text, text, uuid) TO anon, authenticated;

-- ── 8. 최종 제출 + discomfort_report 결합 RPC (exercise_id IS NULL 보존) ─────
-- submit_homework_feedback_v2 의 본문·시그니처는 한 글자도 바꾸지 않고 같은 트랜잭션 안에서 호출한 뒤
-- 생성된 pain_log 의 payload 에 discomfort_report 와 risk_reasons 를 원자적으로 결합한다.
CREATE OR REPLACE FUNCTION public.submit_homework_feedback_discomfort_checked(
  p_token text,
  p_pass text,
  p_completed_item_ids uuid[],
  p_discomfort_level integer,
  p_note text,
  p_discomfort_report jsonb DEFAULT NULL,
  p_request_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_gate text := public.discomfort_member_write_gate(p_token, p_pass);
  v_hw public.homework%ROWTYPE;
  v_norm jsonb;
  v_report jsonb := NULL;
  v_reasons text[] := '{}'::text[];
  v_alerts jsonb := '[]'::jsonb;
  v_result jsonb;
  v_pain_log_id uuid;
  v_existing_report jsonb;
BEGIN
  IF v_gate IS NOT NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', v_gate);
  END IF;
  IF p_request_id IS NULL THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_request_id');
  END IF;

  SELECT * INTO v_hw FROM public.homework WHERE token = p_token FOR UPDATE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('success', false, 'reason', 'not_found');
  END IF;

  -- 먼저 discomfort_report 를 검증한다 → 실패 시 submit_homework_feedback_v2 를 부르지 않아 100% 원자 롤백.
  v_norm := public.data_v2_normalize_discomfort_report(p_discomfort_report, v_hw.id, 'survey');
  IF COALESCE((v_norm->>'ok')::boolean, false) IS NOT TRUE THEN
    RETURN jsonb_build_object('success', false, 'reason', COALESCE(v_norm->>'reason', 'invalid_discomfort_report'));
  END IF;
  IF v_norm->'report' IS NOT NULL AND v_norm->'report' <> 'null'::jsonb THEN
    v_report := v_norm->'report';
    v_reasons := public.data_v2_compute_report_risk_reasons(v_report->'entries');
    SELECT COALESCE(jsonb_agg(jsonb_build_object('id', NULL, 'reason', r, 'workoutItemId', NULL) ORDER BY r), '[]'::jsonb)
      INTO v_alerts
      FROM unnest(v_reasons) AS r;
  END IF;

  v_result := public.submit_homework_feedback_v2(
    p_token, p_completed_item_ids, p_discomfort_level, p_note, p_request_id
  );

  IF COALESCE((v_result->>'success')::boolean, false) IS NOT TRUE THEN
    RETURN v_result;
  END IF;

  v_pain_log_id := NULLIF(v_result->>'pain_log_id', '')::uuid;
  IF v_pain_log_id IS NOT NULL THEN
    SELECT CASE WHEN payload ? 'discomfort_report' THEN payload->'discomfort_report' ELSE NULL END
      INTO v_existing_report
      FROM public.homework_logs
     WHERE id = v_pain_log_id;

    -- 이미 저장된 요청(request_id 재시도)인데 discomfort_report 가 달라졌다면 충돌로 거절하고 롤백한다.
    IF EXISTS (
      SELECT 1 FROM public.homework_logs WHERE id = v_pain_log_id AND payload ? 'discomfort_report_attached'
    ) THEN
      IF v_existing_report IS DISTINCT FROM v_report THEN
        RETURN jsonb_build_object('success', false, 'reason', 'request_payload_conflict');
      END IF;
      RETURN v_result || jsonb_build_object('alerts', v_alerts);
    END IF;

    UPDATE public.homework_logs
       SET payload = payload
         || jsonb_build_object('discomfort_report_attached', true)
         || CASE WHEN v_report IS NOT NULL THEN jsonb_build_object('discomfort_report', v_report) ELSE '{}'::jsonb END
         || CASE WHEN cardinality(v_reasons) > 0 THEN jsonb_build_object('risk_reasons', to_jsonb(v_reasons)) ELSE '{}'::jsonb END
     WHERE id = v_pain_log_id;
  END IF;

  RETURN v_result || jsonb_build_object('alerts', v_alerts);
END;
$$;
REVOKE ALL ON FUNCTION public.submit_homework_feedback_discomfort_checked(text, text, uuid[], integer, text, jsonb, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_homework_feedback_discomfort_checked(text, text, uuid[], integer, text, jsonb, uuid) TO anon, authenticated;
