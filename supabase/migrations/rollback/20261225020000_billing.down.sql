-- 롤백: 결제가 한 건이라도 확정됐으면 멈춘다 (결제 기록은 지우면 안 된다).
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM public.payments WHERE status IN ('paid', 'refunded')) THEN
    RAISE EXCEPTION 'billing_rollback_blocked: paid records exist';
  END IF;
END $$;
DROP TRIGGER IF EXISTS enforce_subscription ON public.homework;
DROP TRIGGER IF EXISTS enforce_subscription ON public.members;
DROP TRIGGER IF EXISTS start_trial_subscription ON public.profiles;
DROP FUNCTION IF EXISTS public.enforce_subscription(), public.start_trial_subscription(),
  public.get_my_subscription(), public.set_my_subscription_cancel(boolean), public.request_manual_payment(text, integer),
  public.apply_paid_period(uuid), public.admin_list_payments(), public.admin_decide_manual_payment(uuid, boolean, text),
  public.is_app_admin(), public.billing_save_key(uuid, text, text), public.billing_begin_charge(uuid, text),
  public.billing_finish_charge(text, boolean, text, integer, text), public.billing_due(integer), public.billing_mark_refunded(text);
DROP TABLE IF EXISTS public.payments, public.billing_keys, public.subscriptions, public.app_admins, public.plans;
