-- 롤백: 옛 입구를 다시 열고 새 입구를 지운다. (토큰만으로 조회·제출할 수 있는 구멍이 다시 열린다)
GRANT EXECUTE ON FUNCTION public.open_homework(text),
  public.open_homework_loop(text),
  public.save_lesson_precheck(text, text, integer, uuid),
  public.submit_workout(text, date, jsonb, text, text, uuid),
  public.submit_homework_feedback(text, text, integer, text),
  public.submit_homework_feedback_v2(text, uuid[], integer, text, uuid) TO anon, authenticated;
DROP FUNCTION IF EXISTS public.submit_homework_feedback_checked(text, text, uuid[], integer, text, uuid);
DROP FUNCTION IF EXISTS public.submit_workout_checked(text, text, date, jsonb, text, text, uuid);
DROP FUNCTION IF EXISTS public.save_lesson_precheck_checked(text, text, text, integer, uuid);
DROP FUNCTION IF EXISTS public.open_homework_loop_checked(text, text);
DROP FUNCTION IF EXISTS public.member_link_reject_reason(text, text);
