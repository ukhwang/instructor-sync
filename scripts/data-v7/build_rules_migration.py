#!/usr/bin/env python3
"""v7 rules 마이그레이션 생성기 (python3 scripts/data-v7/build_rules_migration.py).
기존 함수 본문을 원본 마이그레이션에서 그대로 가져와, 바꿀 줄만 정확히 한 번씩 치환한다.
치환 대상이 정확히 1번 나오지 않으면 멈춘다 (원본이 바뀌면 생성 실패 → 사람이 다시 확인)."""
import re, sys, pathlib

G = pathlib.Path(__file__).resolve().parent
MIG = G.parent.parent / 'supabase' / 'migrations'
OUT = MIG / '20261215010000_data_v7_rules.sql'


def extract(file, name):
    text = (MIG / file).read_text()
    pat = f'CREATE OR REPLACE FUNCTION public.{name}('
    alt = f'CREATE FUNCTION public.{name}('
    i = text.find(pat)
    if i < 0:
        i = text.find(alt)
        if i < 0:
            sys.exit(f'{name} not found in {file}')
    j = text.find('\n$$;', i)
    body = text[i:j + 4]
    return body.replace(alt, pat, 1)


def sub(body, old, new, name):
    n = body.count(old)
    if n != 1:
        sys.exit(f'{name}: expected 1 match, got {n}: {old[:80]!r}')
    return body.replace(old, new)


RPC = '20261209010000_data_v2_rpc.sql'
parts = [(G / 'rules-head.sql').read_text()]

# (1) 수업 예약 상태: 결석 · 연기 추가
b = extract('20261114000000_lessons_scheduler.sql', 'set_lesson_status')
b = sub(b, "p_status NOT IN ('scheduled', 'no_show', 'cancelled')",
        "p_status NOT IN ('scheduled', 'no_show', 'cancelled', 'absent', 'postponed')", 'set_lesson_status')
parts.append('-- set_lesson_status: 결석 · 연기도 받는다\n' + b)

# (4) 통증 +3 알림은 5점 이상일 때만
b = extract(RPC, 'data_v2_raise_risk_alerts')
b = sub(b, 'IF v_prev IS NOT NULL AND (v_item.pain_score - v_prev) >= 3 THEN',
        'IF v_prev IS NOT NULL AND (v_item.pain_score - v_prev) >= 3\n       AND v_item.pain_score >= 5 THEN  -- v7: 낮은 통증의 +3 은 알림 안 함',
        'raise_risk_alerts')
parts.append('-- data_v2_raise_risk_alerts: +3 상승은 5점 이상일 때만\n' + b)

# (2) 숙제 하루 1줄 키
b = extract(RPC, 'submit_workout')
b = sub(b, """  IF v_day > v_today OR v_day < (v_hw.created_at AT TIME ZONE 'Asia/Seoul')::date THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_performed_on');
  END IF;""", """  IF v_day > v_today OR v_day < (v_hw.created_at AT TIME ZONE 'Asia/Seoul')::date THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_performed_on');
  END IF;
  -- v7: 새 플랜으로 바뀐 뒤 옛 링크로는 끝난 날 이후를 기록할 수 없다 (기록은 플랜 기간 안)
  IF v_hw.plan_state = 'ended' AND v_hw.ends_on IS NOT NULL AND v_day > v_hw.ends_on THEN
    RETURN jsonb_build_object('success', false, 'reason', 'plan_ended');
  END IF;""", 'submit_workout/plan_ended')
b = sub(b, 'ON CONFLICT (homework_id, performed_on, kind) DO UPDATE',
        "ON CONFLICT (homework_id, performed_on) WHERE kind = 'home' DO UPDATE  -- v7: 숙제 하루 1줄", 'submit_workout')
parts.append('-- submit_workout: 숙제 하루 키를 부분 UNIQUE 로 + 끝난 플랜 기간 밖 기록 거절(plan_ended)\n' + b)

b = extract(RPC, 'data_v2_mirror_submission')
b = sub(b, 'ON CONFLICT (homework_id, performed_on, kind) DO NOTHING',
        "ON CONFLICT (homework_id, performed_on) WHERE kind = 'home' DO NOTHING", 'mirror_submission')
parts.append('-- data_v2_mirror_submission: 숙제 하루 키를 부분 UNIQUE 로\n' + b)

# (2)(3) 수업은 예약 1건 = 1줄, 이전 플랜 종료일은 마지막 기록일보다 앞당기지 않음
b = extract(RPC, 'complete_lesson_with_plan')
b = sub(b, """  IF v_lesson.status IN ('cancelled', 'no_show') THEN""",
        """  IF v_lesson.status IN ('cancelled', 'no_show', 'absent', 'postponed') THEN  -- v7: 결석 · 연기도 마무리 불가""",
        'complete_lesson_with_plan/status')
b = sub(b, """            AND NOT EXISTS (SELECT 1 FROM public.exercise_catalog ec WHERE ec.id::text = it->>'exercise_id'))""",
        """            AND NOT EXISTS (SELECT 1 FROM public.exercise_catalog ec WHERE ec.id::text = it->>'exercise_id'
                              -- v7: 플랜 동작은 공통 라이브러리 또는 우리 센터 동작만 (남의 센터 동작은 가져온 뒤에)
                              AND (ec.center_id IS NULL
                                   OR ec.center_id = (SELECT p.center_id FROM public.profiles p WHERE p.id = v_trainer))))""",
        'complete_lesson_with_plan/center')
b = sub(b, """  ON CONFLICT (homework_id, performed_on, kind) DO UPDATE
    SET coach_trainer_id = EXCLUDED.coach_trainer_id,
        lesson_id = COALESCE(workouts.lesson_id, EXCLUDED.lesson_id)""",
        """  ON CONFLICT (lesson_id) WHERE kind = 'class' DO UPDATE  -- v7: 예약 1건 = 수업 1줄 (같은 날 2번 가능)
    SET coach_trainer_id = EXCLUDED.coach_trainer_id""", 'complete_lesson_with_plan/conflict')
b = sub(b, 'ends_on = LEAST(COALESCE(ends_on, v_plan_start - 1), v_plan_start - 1),',
        """ends_on = GREATEST(  -- v7: 마지막 기록일 · 작성일보다 앞당기지 않음
             LEAST(COALESCE(ends_on, v_plan_start - 1), v_plan_start - 1),
             (created_at AT TIME ZONE 'Asia/Seoul')::date,
             (SELECT max(w.performed_on) FROM public.workouts w WHERE w.homework_id = homework.id)),""",
        'complete_lesson_with_plan/close')
parts.append('-- complete_lesson_with_plan: 수업 키 · 이전 플랜 종료일 규칙 · 결석/연기 마무리 거절\n' + b)

# (5) 공개된 동작도 공유 칸은 바꿀 수 있게 (내용 칸은 여전히 새 버전으로만)
b = extract('20260921075052_exercise_catalog_snapshots.sql', 'guard_exercise_catalog_version')
b = sub(b, "(to_jsonb(NEW) - 'status' - 'updated_at') IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at')",
        "(to_jsonb(NEW) - 'status' - 'updated_at' - 'share_state' - 'shared_at')\n       IS DISTINCT FROM (to_jsonb(OLD) - 'status' - 'updated_at' - 'share_state' - 'shared_at')",
        'guard_exercise_catalog_version')
parts.append('-- guard_exercise_catalog_version: 공유 상태 변경은 내용 수정이 아님\n' + b)

parts.append((G / 'rules-new-rpcs.sql').read_text())
OUT.write_text('\n\n'.join(p.strip('\n') for p in parts) + '\n')
print('wrote', OUT, OUT.stat().st_size)

# ── rollback (down) for rules: 원본 함수 본문을 그대로 되돌린다 ──
orig = lambda f, n: extract(f, n)
down = ['''-- 20261215010000_data_v7_rules 되돌리기.
-- 되돌리기 전에 v7 규칙에서만 가능한 데이터가 있으면 멈춘다 (조용히 지우지 않는다):
--   같은 날 수업 2줄, 결석·연기 예약, 이름이 같은 센터 복사본.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.workouts GROUP BY homework_id, performed_on, kind HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'data_v7 rollback: 같은 플랜·같은 날·같은 구분 운동이 2줄 이상 있습니다. 먼저 정리하세요.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.lessons WHERE status IN ('absent', 'postponed')) THEN
    RAISE EXCEPTION 'data_v7 rollback: 결석·연기 예약이 있습니다. 먼저 상태를 옮기세요.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.exercise_catalog GROUP BY name, content_version HAVING count(*) > 1) THEN
    RAISE EXCEPTION 'data_v7 rollback: 이름·버전이 같은 동작이 여러 개 있습니다 (가져온 복사본). 먼저 정리하세요.';
  END IF;
END $$;

DROP FUNCTION IF EXISTS public.add_member_body_measurement(uuid, date, numeric, numeric);
DROP FUNCTION IF EXISTS public.assess_member_condition(uuid, text, date, smallint, numeric, text);
DROP FUNCTION IF EXISTS public.set_member_condition_care(uuid, text, date);
DROP FUNCTION IF EXISTS public.set_plan_targets(uuid, jsonb);
DROP FUNCTION IF EXISTS public.share_exercise(uuid);
DROP FUNCTION IF EXISTS public.unshare_exercise(uuid);
DROP FUNCTION IF EXISTS public.import_exercise(uuid);
DROP FUNCTION IF EXISTS public.data_v7_auto_no_show(date);
DROP TRIGGER IF EXISTS data_v7_points_on_plan_use ON public.homework_items;
DROP TRIGGER IF EXISTS data_v7_guard_plan_exercise ON public.homework_items;
DROP FUNCTION IF EXISTS public.data_v7_points_on_plan_use();
DROP FUNCTION IF EXISTS public.data_v7_guard_plan_exercise();
DROP FUNCTION IF EXISTS public.data_v7_award_points(uuid, text, integer, uuid);

DROP INDEX IF EXISTS public.exercise_catalog_center_name_key;
DROP INDEX IF EXISTS public.exercise_catalog_library_name_key;
ALTER TABLE public.exercise_catalog
  ADD CONSTRAINT exercise_catalog_name_content_version_key UNIQUE (name, content_version);

DROP INDEX IF EXISTS public.workouts_class_lesson_key;
DROP INDEX IF EXISTS public.workouts_home_day_key;
ALTER TABLE public.workouts ADD CONSTRAINT workouts_day_key UNIQUE (homework_id, performed_on, kind);

ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_no_overlap;
ALTER TABLE public.lessons ADD CONSTRAINT lessons_no_overlap EXCLUDE USING gist (
  trainer_id WITH =,
  tstzrange(starts_at, ends_at, '[)') WITH &&
) WHERE (status <> 'cancelled');
ALTER TABLE public.lessons DROP CONSTRAINT IF EXISTS lessons_status_chk;
ALTER TABLE public.lessons ADD CONSTRAINT lessons_status_chk
  CHECK (status IN ('scheduled', 'completed', 'no_show', 'cancelled'));

-- 원래 함수 본문 (20261114000000 · 20261209010000 · 20260921075052 그대로)''']
for f, n in [('20261114000000_lessons_scheduler.sql', 'set_lesson_status'), (RPC, 'data_v2_raise_risk_alerts'),
             (RPC, 'submit_workout'), (RPC, 'data_v2_mirror_submission'), (RPC, 'complete_lesson_with_plan'),
             ('20260921075052_exercise_catalog_snapshots.sql', 'guard_exercise_catalog_version')]:
    down.append(orig(f, n))
D = MIG / 'rollback' / '20261215010000_data_v7_rules.down.sql'
D.write_text('\n\n'.join(p.strip('\n') for p in down) + '\n')
print('wrote', D)
