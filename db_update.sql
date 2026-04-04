-- 1. Add the role column to the existing learner table
ALTER TABLE public.learner ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'learner';

-- 2. Update the trigger to accept the role from sign-up metadata
CREATE OR REPLACE FUNCTION public.handle_new_user() 
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.learner (learner_id, name, email, role)
  VALUES (
    NEW.id, 
    COALESCE(NEW.raw_user_meta_data->>'full_name', 'Student'), 
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'role', 'learner')
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 3. Update existing admin users if needed (Optional)
-- UPDATE public.learner SET role = 'owner' WHERE email = 'YOUR_EMAIL@HERE.COM';
