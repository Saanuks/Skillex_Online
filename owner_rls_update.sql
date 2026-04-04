-- 1. Create a secure function to check if the current user is an owner
CREATE OR REPLACE FUNCTION public.is_owner()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.learner 
    WHERE learner_id = auth.uid() AND role = 'owner'
  );
$$ LANGUAGE sql SECURITY DEFINER;

-- Drop existing policies first so this script can be run multiple times safely
DROP POLICY IF EXISTS "Owners can read all assessments" ON public.user_assessment;
DROP POLICY IF EXISTS "Owners can read all paths" ON public.user_path;
DROP POLICY IF EXISTS "Owners can read all learners" ON public.learner;
DROP POLICY IF EXISTS "Owners can manage skills" ON public.skill;
DROP POLICY IF EXISTS "Owners can manage questions" ON public.question_bank;
DROP POLICY IF EXISTS "Owners can manage path templates" ON public.path_template;
DROP POLICY IF EXISTS "Owners can manage path modules" ON public.path_module;

-- 2. Add an override policy to user_assessment so owners can read all rows
CREATE POLICY "Owners can read all assessments" 
ON public.user_assessment FOR SELECT USING (public.is_owner());

-- 3. Add an override policy to user_path so owners can read all paths
CREATE POLICY "Owners can read all paths" 
ON public.user_path FOR SELECT USING (public.is_owner());

-- 4. Add an override policy to learner so owners can read all users (for joining names)
CREATE POLICY "Owners can read all learners" 
ON public.learner FOR SELECT USING (public.is_owner());

-- 5. Add override policies to Master Data tables so owners can INSERT/UPDATE/DELETE
CREATE POLICY "Owners can manage skills" 
ON public.skill FOR ALL USING (public.is_owner());

CREATE POLICY "Owners can manage questions" 
ON public.question_bank FOR ALL USING (public.is_owner());

CREATE POLICY "Owners can manage path templates" 
ON public.path_template FOR ALL USING (public.is_owner());

CREATE POLICY "Owners can manage path modules" 
ON public.path_module FOR ALL USING (public.is_owner());
