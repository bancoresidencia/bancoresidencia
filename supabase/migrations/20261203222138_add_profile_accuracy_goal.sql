-- Add customizable accuracy_goal (default 80%) to public.profiles for multi-device sync
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS accuracy_goal INTEGER NOT NULL DEFAULT 80
  CONSTRAINT profiles_accuracy_goal_range CHECK (accuracy_goal >= 1 AND accuracy_goal <= 100);

-- Grant column-level UPDATE to authenticated users (matches 20261121043602_enforce_profile_roles_and_student_ownership.sql)
GRANT UPDATE (accuracy_goal) ON public.profiles TO authenticated;
