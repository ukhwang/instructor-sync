-- 요금제 · 무료 체험 · 이용 기간 · 결제 기록
--
-- 규칙
--  * 결제 단위는 원장(profiles) 1명 = 센터 1곳이다. 여러 트레이너를 지원할 때 센터로 옮긴다.
--  * 가입하면 28일 체험이 시작된다. 이 SQL 적용 시점의 기존 원장도 그날부터 28일이다.
--  * 이용 기간이 끝나면 읽기는 그대로, 새 숙제·새 회원 등록만 DB 가 막는다.
--  * 가격은 plans.price_krw 한 곳에서만 읽는다. NULL 이면 아직 팔지 않는 요금제다.
--  * 카드 빌링키와 카드 결제 확정은 service_role 만 다룬다. 원장·회원·anon 은 볼 수 없다.
--  * 같은 주문은 한 번만 확정된다(멱등). 금액이 다르면 거절한다.
-- 롤백: rollback/20261225020000_billing.down.sql (결제 기록이 있으면 멈춘다)

CREATE TABLE IF NOT EXISTS public.plans (
  id           text PRIMARY KEY CHECK (id ~ '^[a-z_]{2,20}$'),
  name         text NOT NULL,
  member_limit integer NOT NULL CHECK (member_limit > 0),
  price_krw    integer CHECK (price_krw IS NULL OR price_krw BETWEEN 100 AND 10000000),
  sellable     boolean NOT NULL DEFAULT true,
  sort_order   smallint NOT NULL DEFAULT 0
);
INSERT INTO public.plans(id, name, member_limit, price_krw, sellable, sort_order) VALUES
  ('trial', '무료 체험', 30, NULL, false, 0),
  ('standard', '유료', 30, NULL, true, 1),
  ('pro', '프로', 100, NULL, true, 2)
ON CONFLICT (id) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.subscriptions (
  trainer_id           uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  plan_id              text NOT NULL DEFAULT 'trial' REFERENCES public.plans(id),
  status               text NOT NULL DEFAULT 'trialing' CHECK (status IN ('trialing', 'active', 'past_due', 'ended')),
  provider             text CHECK (provider IS NULL OR provider IN ('manual', 'toss')),
  current_period_end   timestamptz NOT NULL,
  cancel_at_period_end boolean NOT NULL DEFAULT false,
  customer_key         uuid NOT NULL UNIQUE DEFAULT gen_random_uuid(),
  failed_charges       smallint NOT NULL DEFAULT 0 CHECK (failed_charges >= 0),
  next_charge_at       timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS subscriptions_plan_idx ON public.subscriptions (plan_id);
CREATE INDEX IF NOT EXISTS subscriptions_due_idx ON public.subscriptions (current_period_end) WHERE provider = 'toss';

CREATE TABLE IF NOT EXISTS public.billing_keys (
  trainer_id  uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  billing_key text NOT NULL CHECK (char_length(billing_key) BETWEEN 1 AND 200),
  card_label  text NOT NULL DEFAULT '카드',
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.payments (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trainer_id   uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  plan_id      text NOT NULL REFERENCES public.plans(id),
  provider     text NOT NULL CHECK (provider IN ('manual', 'toss')),
  order_id     text NOT NULL UNIQUE CHECK (order_id ~ '^[A-Za-z0-9_-]{6,64}$'),
  payment_key  text UNIQUE,
  amount_krw   integer NOT NULL CHECK (amount_krw > 0),
  months       smallint NOT NULL DEFAULT 1 CHECK (months BETWEEN 1 AND 12),
  status       text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'rejected', 'refunded')),
  period_start timestamptz,
  period_end   timestamptz,
  failure_code text,
  memo         text CHECK (memo IS NULL OR char_length(memo) <= 200),
  decided_by   uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  decided_at   timestamptz
);
CREATE INDEX IF NOT EXISTS payments_trainer_idx ON public.payments (trainer_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payments_plan_idx ON public.payments (plan_id);
CREATE INDEX IF NOT EXISTS payments_decided_by_idx ON public.payments (decided_by) WHERE decided_by IS NOT NULL;
-- 원장 1명에게 처리 중인 주문은 결제 방식마다 1건뿐이다 (이중 결제 방지)
CREATE UNIQUE INDEX IF NOT EXISTS payments_one_pending_idx ON public.payments (trainer_id, provider) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.app_admins (
  user_id    uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.billing_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.plans, public.subscriptions, public.billing_keys, public.payments, public.app_admins
  FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.plans TO anon, authenticated;
GRANT SELECT ON TABLE public.subscriptions, public.payments TO authenticated;
DROP POLICY IF EXISTS "Anyone can view plans" ON public.plans;
CREATE POLICY "Anyone can view plans" ON public.plans FOR SELECT TO anon, authenticated USING (true);
DROP POLICY IF EXISTS "Trainers can view own subscription" ON public.subscriptions;
CREATE POLICY "Trainers can view own subscription" ON public.subscriptions
  FOR SELECT TO authenticated USING (trainer_id = (SELECT auth.uid()));
DROP POLICY IF EXISTS "Trainers can view own payments" ON public.payments;
CREATE POLICY "Trainers can view own payments" ON public.payments
  FOR SELECT TO authenticated USING (trainer_id = (SELECT auth.uid()));

-- ── 체험 시작 ────────────────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.start_trial_subscription()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  INSERT INTO public.subscriptions(trainer_id, current_period_end)
  VALUES (NEW.id, clock_timestamp() + interval '28 days') ON CONFLICT (trainer_id) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.start_trial_subscription() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS start_trial_subscription ON public.profiles;
CREATE TRIGGER start_trial_subscription AFTER INSERT ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.start_trial_subscription();
INSERT INTO public.subscriptions(trainer_id, current_period_end)
SELECT id, now() + interval '28 days' FROM public.profiles ON CONFLICT (trainer_id) DO NOTHING;

-- ── 이용 기간·회원 수 제한 (어떤 경로로 넣어도 DB 가 막는다) ─────────────────
CREATE OR REPLACE FUNCTION public.enforce_subscription()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_end timestamptz;
  v_limit integer;
BEGIN
  -- 회원 등록은 구독 행을 잠가 동시 등록이 한도를 넘지 못하게 한다.
  IF TG_TABLE_NAME = 'members' THEN
    SELECT s.current_period_end, p.member_limit INTO v_end, v_limit
    FROM public.subscriptions s JOIN public.plans p ON p.id = s.plan_id
    WHERE s.trainer_id = NEW.trainer_id FOR UPDATE OF s;
  ELSE
    SELECT s.current_period_end INTO v_end FROM public.subscriptions s WHERE s.trainer_id = NEW.trainer_id;
  END IF;
  IF v_end IS NULL OR v_end <= clock_timestamp() THEN
    RAISE EXCEPTION 'subscription_expired' USING ERRCODE = 'P0001';
  END IF;
  IF TG_TABLE_NAME = 'members'
     AND (SELECT count(*) FROM public.members m WHERE m.trainer_id = NEW.trainer_id) >= v_limit THEN
    RAISE EXCEPTION 'member_limit_reached' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.enforce_subscription() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS enforce_subscription ON public.members;
CREATE TRIGGER enforce_subscription BEFORE INSERT ON public.members
  FOR EACH ROW EXECUTE FUNCTION public.enforce_subscription();
DROP TRIGGER IF EXISTS enforce_subscription ON public.homework;
CREATE TRIGGER enforce_subscription BEFORE INSERT ON public.homework
  FOR EACH ROW EXECUTE FUNCTION public.enforce_subscription();

-- ── 원장: 내 구독 · 해지 · 계좌이체 신청 ─────────────────────────────────────
CREATE OR REPLACE FUNCTION public.get_my_subscription()
RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT jsonb_build_object('success', true,
    'plan_id', s.plan_id, 'plan_name', p.name, 'member_limit', p.member_limit,
    'member_count', (SELECT count(*) FROM public.members m WHERE m.trainer_id = s.trainer_id),
    'status', s.status, 'provider', s.provider, 'current_period_end', s.current_period_end,
    'entitled', s.current_period_end > clock_timestamp(),
    'cancel_at_period_end', s.cancel_at_period_end, 'customer_key', s.customer_key,
    'card_label', (SELECT k.card_label FROM public.billing_keys k WHERE k.trainer_id = s.trainer_id),
    'is_admin', EXISTS (SELECT 1 FROM public.app_admins a WHERE a.user_id = s.trainer_id))
  FROM public.subscriptions s JOIN public.plans p ON p.id = s.plan_id
  WHERE s.trainer_id = (SELECT auth.uid())
$$;

CREATE OR REPLACE FUNCTION public.set_my_subscription_cancel(p_cancel boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  UPDATE public.subscriptions SET cancel_at_period_end = COALESCE(p_cancel, true), updated_at = clock_timestamp()
  WHERE trainer_id = (SELECT auth.uid()) AND provider = 'toss' AND status IN ('active', 'past_due');
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'reason', 'no_card_subscription'); END IF;
  RETURN jsonb_build_object('success', true);
END;
$$;

CREATE OR REPLACE FUNCTION public.request_manual_payment(p_plan_id text, p_months integer)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_uid uuid := (SELECT auth.uid());
  v_price integer;
  v_row public.payments%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN RETURN jsonb_build_object('success', false, 'reason', 'unauthorized'); END IF;
  IF p_months IS NULL OR p_months NOT BETWEEN 1 AND 12 THEN
    RETURN jsonb_build_object('success', false, 'reason', 'invalid_months');
  END IF;
  SELECT price_krw INTO v_price FROM public.plans WHERE id = p_plan_id AND sellable;
  IF v_price IS NULL THEN RETURN jsonb_build_object('success', false, 'reason', 'plan_unavailable'); END IF;
  PERFORM 1 FROM public.subscriptions WHERE trainer_id = v_uid FOR UPDATE;
  -- 다시 신청하면 아직 처리하지 않은 신청의 내용만 바꾼다.
  UPDATE public.payments SET plan_id = p_plan_id, months = p_months, amount_krw = v_price * p_months
  WHERE trainer_id = v_uid AND provider = 'manual' AND status = 'pending' RETURNING * INTO v_row;
  IF NOT FOUND THEN
    INSERT INTO public.payments(trainer_id, plan_id, provider, order_id, amount_krw, months)
    VALUES (v_uid, p_plan_id, 'manual', 'hwm-' || replace(gen_random_uuid()::text, '-', ''), v_price * p_months, p_months)
    RETURNING * INTO v_row;
  END IF;
  RETURN jsonb_build_object('success', true, 'order_id', v_row.order_id, 'amount_krw', v_row.amount_krw);
END;
$$;

-- ── 내부: 결제 확정 → 이용 기간 연장 (남은 기간 뒤에 이어 붙인다) ────────────
CREATE OR REPLACE FUNCTION public.apply_paid_period(p_payment_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_pay public.payments%ROWTYPE;
  v_start timestamptz;
BEGIN
  SELECT * INTO STRICT v_pay FROM public.payments WHERE id = p_payment_id;
  SELECT GREATEST(current_period_end, clock_timestamp()) INTO STRICT v_start
  FROM public.subscriptions WHERE trainer_id = v_pay.trainer_id FOR UPDATE;
  UPDATE public.payments SET status = 'paid', decided_at = clock_timestamp(),
    period_start = v_start, period_end = v_start + make_interval(months => v_pay.months)
  WHERE id = p_payment_id;
  UPDATE public.subscriptions SET plan_id = v_pay.plan_id, status = 'active', provider = v_pay.provider,
    current_period_end = v_start + make_interval(months => v_pay.months),
    cancel_at_period_end = false, failed_charges = 0, next_charge_at = NULL, updated_at = clock_timestamp()
  WHERE trainer_id = v_pay.trainer_id;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_paid_period(uuid) FROM PUBLIC, anon, authenticated;

-- ── 운영자: 계좌이체 확인 ────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.is_app_admin()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT EXISTS (SELECT 1 FROM public.app_admins WHERE user_id = (SELECT auth.uid()))
$$;

CREATE OR REPLACE FUNCTION public.admin_list_payments()
RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT public.is_app_admin() THEN RETURN jsonb_build_object('success', false, 'reason', 'forbidden'); END IF;
  RETURN jsonb_build_object('success', true, 'payments', (
    SELECT COALESCE(jsonb_agg(to_jsonb(x)), '[]'::jsonb) FROM (
      SELECT pay.id, pay.order_id, pay.provider, pay.status, pay.amount_krw, pay.months, pay.created_at, pay.period_end,
             plan.name AS plan_name, pr.name AS trainer_name, pr.email AS trainer_email
      FROM public.payments pay JOIN public.plans plan ON plan.id = pay.plan_id JOIN public.profiles pr ON pr.id = pay.trainer_id
      ORDER BY (pay.status = 'pending') DESC, pay.created_at DESC LIMIT 100) x));
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_decide_manual_payment(p_payment_id uuid, p_approve boolean, p_memo text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_pay public.payments%ROWTYPE;
BEGIN
  IF NOT public.is_app_admin() THEN RETURN jsonb_build_object('success', false, 'reason', 'forbidden'); END IF;
  SELECT * INTO v_pay FROM public.payments WHERE id = p_payment_id AND provider = 'manual' FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'reason', 'payment_not_found'); END IF;
  IF v_pay.status <> 'pending' THEN
    RETURN jsonb_build_object('success', false, 'reason', 'already_decided', 'status', v_pay.status);
  END IF;
  IF p_approve IS TRUE THEN
    PERFORM public.apply_paid_period(v_pay.id);
  ELSE
    UPDATE public.payments SET status = 'rejected', decided_at = clock_timestamp() WHERE id = v_pay.id;
  END IF;
  UPDATE public.payments SET decided_by = (SELECT auth.uid()), memo = NULLIF(left(btrim(COALESCE(p_memo, '')), 200), '')
  WHERE id = v_pay.id;
  RETURN jsonb_build_object('success', true);
END;
$$;

REVOKE ALL ON FUNCTION public.get_my_subscription(), public.set_my_subscription_cancel(boolean),
  public.request_manual_payment(text, integer), public.is_app_admin(), public.admin_list_payments(),
  public.admin_decide_manual_payment(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_my_subscription(), public.set_my_subscription_cancel(boolean),
  public.request_manual_payment(text, integer), public.is_app_admin(), public.admin_list_payments(),
  public.admin_decide_manual_payment(uuid, boolean, text) TO authenticated;

-- ── 서버(service_role): 카드 결제 ────────────────────────────────────────────
CREATE OR REPLACE FUNCTION public.billing_save_key(p_trainer_id uuid, p_billing_key text, p_card_label text)
RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$
  INSERT INTO public.billing_keys(trainer_id, billing_key, card_label)
  VALUES (p_trainer_id, p_billing_key, COALESCE(NULLIF(btrim(p_card_label), ''), '카드'))
  ON CONFLICT (trainer_id) DO UPDATE SET billing_key = EXCLUDED.billing_key, card_label = EXCLUDED.card_label, created_at = now()
$$;

-- 결제 전에 주문을 먼저 남긴다. 처리 중인 주문이 있으면 같은 주문번호를 돌려줘 두 번 결제되지 않는다.
CREATE OR REPLACE FUNCTION public.billing_begin_charge(p_trainer_id uuid, p_plan_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_sub public.subscriptions%ROWTYPE;
  v_plan public.plans%ROWTYPE;
  v_pay public.payments%ROWTYPE;
  v_key text;
  v_resumed boolean := true;
BEGIN
  SELECT * INTO v_sub FROM public.subscriptions WHERE trainer_id = p_trainer_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'reason', 'subscription_not_found'); END IF;
  SELECT billing_key INTO v_key FROM public.billing_keys WHERE trainer_id = p_trainer_id;
  IF v_key IS NULL THEN RETURN jsonb_build_object('success', false, 'reason', 'card_required'); END IF;
  SELECT * INTO v_pay FROM public.payments WHERE trainer_id = p_trainer_id AND provider = 'toss' AND status = 'pending';
  IF NOT FOUND THEN
    -- 카드 구독 중에 또 시작하거나, 갱신일이 하루 넘게 남았으면 결제하지 않는다.
    IF v_sub.provider = 'toss' AND v_sub.status = 'active' AND v_sub.current_period_end > clock_timestamp() + interval '1 day' THEN
      RETURN jsonb_build_object('success', false, 'reason', 'already_active');
    END IF;
    SELECT * INTO v_plan FROM public.plans WHERE id = p_plan_id AND sellable AND price_krw IS NOT NULL;
    IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'reason', 'plan_unavailable'); END IF;
    INSERT INTO public.payments(trainer_id, plan_id, provider, order_id, amount_krw)
    VALUES (p_trainer_id, v_plan.id, 'toss', 'hwt-' || replace(gen_random_uuid()::text, '-', ''), v_plan.price_krw)
    RETURNING * INTO v_pay;
    v_resumed := false;
  END IF;
  RETURN jsonb_build_object('success', true, 'order_id', v_pay.order_id, 'amount_krw', v_pay.amount_krw, 'resumed', v_resumed,
    'plan_name', (SELECT name FROM public.plans WHERE id = v_pay.plan_id),
    'customer_key', v_sub.customer_key, 'billing_key', v_key);
END;
$$;

CREATE OR REPLACE FUNCTION public.billing_finish_charge(
  p_order_id text, p_paid boolean, p_payment_key text, p_amount integer, p_failure_code text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_pay public.payments%ROWTYPE;
  v_sub public.subscriptions%ROWTYPE;
BEGIN
  SELECT * INTO v_pay FROM public.payments WHERE order_id = p_order_id AND provider = 'toss' FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'reason', 'payment_not_found'); END IF;
  IF v_pay.status <> 'pending' THEN
    RETURN jsonb_build_object('success', true, 'replayed', true, 'status', v_pay.status);
  END IF;
  IF p_paid THEN
    IF p_amount IS DISTINCT FROM v_pay.amount_krw OR NULLIF(btrim(p_payment_key), '') IS NULL THEN
      RETURN jsonb_build_object('success', false, 'reason', 'amount_mismatch');
    END IF;
    UPDATE public.payments SET payment_key = p_payment_key WHERE id = v_pay.id;
    PERFORM public.apply_paid_period(v_pay.id);
    RETURN jsonb_build_object('success', true, 'status', 'paid');
  END IF;
  UPDATE public.payments SET status = 'failed', failure_code = left(p_failure_code, 80), decided_at = clock_timestamp()
  WHERE id = v_pay.id;
  -- 갱신 실패: 하루 간격으로 최대 3번. 첫 결제 실패는 체험·기존 기간을 건드리지 않는다.
  SELECT * INTO v_sub FROM public.subscriptions WHERE trainer_id = v_pay.trainer_id FOR UPDATE;
  IF v_sub.provider = 'toss' THEN
    UPDATE public.subscriptions SET failed_charges = v_sub.failed_charges + 1,
      status = CASE WHEN v_sub.failed_charges + 1 >= 3 THEN 'ended' ELSE 'past_due' END,
      next_charge_at = clock_timestamp() + interval '20 hours', updated_at = clock_timestamp()
    WHERE trainer_id = v_pay.trainer_id;
  END IF;
  RETURN jsonb_build_object('success', true, 'status', 'failed');
END;
$$;

CREATE OR REPLACE FUNCTION public.billing_due(p_limit integer DEFAULT 50)
RETURNS TABLE (trainer_id uuid, plan_id text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT s.trainer_id, s.plan_id FROM public.subscriptions s
  WHERE s.provider = 'toss' AND s.status IN ('active', 'past_due') AND NOT s.cancel_at_period_end
    AND s.current_period_end <= clock_timestamp() + interval '1 day'
    AND (s.next_charge_at IS NULL OR s.next_charge_at <= clock_timestamp())
    AND EXISTS (SELECT 1 FROM public.billing_keys k WHERE k.trainer_id = s.trainer_id)
  ORDER BY s.current_period_end LIMIT LEAST(GREATEST(p_limit, 1), 200)
$$;

-- 전액 환불 기록. 그 결제로 늘린 만큼 이용 기간을 되돌리고 다음 결제를 멈춘다.
CREATE OR REPLACE FUNCTION public.billing_mark_refunded(p_order_id text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_pay public.payments%ROWTYPE;
BEGIN
  SELECT * INTO v_pay FROM public.payments WHERE order_id = p_order_id FOR UPDATE;
  IF NOT FOUND THEN RETURN jsonb_build_object('success', false, 'reason', 'payment_not_found'); END IF;
  IF v_pay.status = 'refunded' THEN RETURN jsonb_build_object('success', true, 'replayed', true); END IF;
  IF v_pay.status <> 'paid' THEN RETURN jsonb_build_object('success', false, 'reason', 'not_paid'); END IF;
  UPDATE public.payments SET status = 'refunded', decided_at = clock_timestamp() WHERE id = v_pay.id;
  UPDATE public.subscriptions
  SET current_period_end = current_period_end - (v_pay.period_end - v_pay.period_start),
      cancel_at_period_end = true, updated_at = clock_timestamp()
  WHERE trainer_id = v_pay.trainer_id;
  RETURN jsonb_build_object('success', true);
END;
$$;
REVOKE ALL ON FUNCTION public.billing_save_key(uuid, text, text), public.billing_begin_charge(uuid, text),
  public.billing_finish_charge(text, boolean, text, integer, text), public.billing_due(integer),
  public.billing_mark_refunded(text) FROM PUBLIC, anon, authenticated;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    GRANT EXECUTE ON FUNCTION public.billing_save_key(uuid, text, text), public.billing_begin_charge(uuid, text),
      public.billing_finish_charge(text, boolean, text, integer, text), public.billing_due(integer),
      public.billing_mark_refunded(text) TO service_role;
  END IF;
END $$;
