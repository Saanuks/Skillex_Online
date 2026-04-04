-- Add 'is_completed' tracker to user_path_module
ALTER TABLE public.user_path_module 
ADD COLUMN IF NOT EXISTS is_completed BOOLEAN DEFAULT false;

-- Add 'time_taken_seconds' to user_assessment for analytics
ALTER TABLE public.user_assessment 
ADD COLUMN IF NOT EXISTS time_taken_seconds INTEGER;
