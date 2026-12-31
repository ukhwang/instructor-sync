-- ─────────────────────────────────────────────────────────────────────────────
-- 롤백: 20261230000000_discomfort_report.down.sql
--  * 새로 추가한 RPC·도우미 함수를 제거하고 data_v2_raise_risk_alerts / data_v2_apply_live_pain 을
--    직전(20261209010000) 정의로 복원한다.
--  * risk_alerts 의 sharp_discomfort 행 정리 후 기존 3종 CHECK 제약을 복원한다.
--  * 새 자식 body_parts(trapezius, scapula, si_joint, glute, other)를 참조하던 행을
--    부모 부위(또는 NULL)로 안전하게 되돌린 뒤 새 시드 5행을 제거하고 model_region 을 복원한다.
--  * workouts / workout_items 의 discomfort_entries 컬럼을 제거한다.
--  * homework_logs 에 쌓인 기록은 원본 로그 보존 원칙에 따라 삭제하지 않는다.
-- ─────────────────────────────────────────────────────────────────────────────

DROP FUNCTION IF EXISTS public.submit_homework_feedback_discomfort_checked(text, text, uuid[], integer, text, jsonb, uuid);
DROP FUNCTION IF EXISTS public.submit_workout_discomfort_checked(text, text, date, jsonb, jsonb, text, text, uuid);
DROP FUNCTION IF EXISTS public.submit_workout_discomfort(text, date, jsonb, jsonb, text, text, uuid);
DROP FUNCTION IF EXISTS public.report_homework_discomfort_checked(text, text, jsonb, text, uuid);
DROP FUNCTION IF EXISTS public.report_homework_discomfort(text, text, jsonb, text, uuid);

-- data_v2_raise_risk_alerts 직전 정의 복원 (20261209010000_data_v2_rpc.sql)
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
BEGIN
  SELECT * INTO v_item FROM public.workout_items WHERE id = p_workout_item_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT * INTO v_workout FROM public.workouts WHERE id = v_item.workout_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT h.member_id INTO v_member_id FROM public.homework h WHERE h.id = v_workout.homework_id;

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
END;
$$;
REVOKE ALL ON FUNCTION public.data_v2_raise_risk_alerts(uuid) FROM PUBLIC, anon, authenticated;

-- data_v2_apply_live_pain 직전 정의 복원 (20261209010000_data_v2_rpc.sql)
CREATE OR REPLACE FUNCTION public.data_v2_apply_live_pain()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_workout_id uuid;
BEGIN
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

DROP FUNCTION IF EXISTS public.data_v2_compute_report_risk_reasons(jsonb);
DROP FUNCTION IF EXISTS public.data_v2_pick_top_discomfort(jsonb);
DROP FUNCTION IF EXISTS public.data_v2_merge_discomfort_reports(jsonb, jsonb);
DROP FUNCTION IF EXISTS public.data_v2_normalize_discomfort_report(jsonb, uuid, text);
DROP FUNCTION IF EXISTS public.discomfort_member_write_gate(text, text);

-- risk_alerts 제약 복원
DELETE FROM public.risk_alerts WHERE reason = 'sharp_discomfort';
ALTER TABLE public.risk_alerts DROP CONSTRAINT IF EXISTS risk_alerts_reason_check;
ALTER TABLE public.risk_alerts
  ADD CONSTRAINT risk_alerts_reason_check
  CHECK (reason IN ('pain_high', 'pain_jump', 'numbness'));

-- 신규 body_parts 5행 참조 해제 후 제거 및 model_region 복원
UPDATE public.workout_items
   SET pain_body_part_id = CASE pain_body_part_id
         WHEN 'trapezius' THEN 'neck'
         WHEN 'scapula'   THEN 'upper_back'
         WHEN 'si_joint'  THEN 'hip'
         WHEN 'glute'     THEN 'hip'
         ELSE NULL
       END,
       pain_side = CASE WHEN pain_body_part_id = 'other' THEN NULL ELSE pain_side END,
       pain_score = CASE WHEN pain_body_part_id = 'other' THEN NULL ELSE pain_score END
 WHERE pain_body_part_id IN ('trapezius', 'scapula', 'si_joint', 'glute', 'other');

UPDATE public.member_conditions
   SET body_part_id = CASE body_part_id
         WHEN 'trapezius' THEN 'neck'
         WHEN 'scapula'   THEN 'upper_back'
         WHEN 'si_joint'  THEN 'hip'
         WHEN 'glute'     THEN 'hip'
         ELSE 'trunk'
       END
 WHERE body_part_id IN ('trapezius', 'scapula', 'si_joint', 'glute', 'other');

DELETE FROM public.exercise_body_parts
 WHERE body_part_id IN ('trapezius', 'scapula', 'si_joint', 'glute', 'other');

DELETE FROM public.body_parts
 WHERE id IN ('trapezius', 'scapula', 'si_joint', 'glute', 'other');

UPDATE public.body_parts SET model_region = 'trunk' WHERE id IN ('lower_back', 'upper_back');
UPDATE public.body_parts SET model_region = 'lower' WHERE id = 'hip';
UPDATE public.body_parts SET model_region = 'upper' WHERE id IN ('neck', 'shoulder');

-- workouts / workout_items 신규 jsonb 컬럼 및 제약 제거
ALTER TABLE public.workouts DROP CONSTRAINT IF EXISTS workouts_discomfort_entries_chk;
ALTER TABLE public.workout_items DROP CONSTRAINT IF EXISTS workout_items_discomfort_entries_chk;
ALTER TABLE public.workouts DROP COLUMN IF EXISTS discomfort_entries;
ALTER TABLE public.workout_items DROP COLUMN IF EXISTS discomfort_entries;
