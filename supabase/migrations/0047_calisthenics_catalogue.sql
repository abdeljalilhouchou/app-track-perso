-- 30 more exercises in the Calisthenics catalogue. Most of them also exist in Strength: the app
-- reads both histories together, nothing is copied or moved.
-- Run this before or after deploying the new version: neither one needs the other.
-- Additive only: review and apply manually, after 0046. Safe to run twice.

begin;

insert into public.calisthenics_exercises
  (user_id, exercise_key, category, primary_muscle, level, measurement_type, name_fr, name_en, name_ar)
values
  (null, 'decline-push-up', 'push', 'chest', 'intermediate', 'reps', 'Pompe déclinée', 'Decline push-up', 'ضغط والقدمان مرفوعتان'),
  (null, 'wide-push-up', 'push', 'chest', 'beginner', 'reps', 'Pompe prise large', 'Wide push-up', 'ضغط بقبضة واسعة'),
  (null, 'archer-push-up', 'push', 'chest', 'advanced', 'reps', 'Pompe archer', 'Archer push-up', 'ضغط الرامي'),
  (null, 'handstand-push-up', 'push', 'shoulders', 'advanced', 'reps', 'Pompe en équilibre', 'Handstand push-up', 'ضغط الوقوف على اليدين'),
  (null, 'chest-dips', 'push', 'chest', 'intermediate', 'reps', 'Dips pectoraux', 'Chest dips', 'متوازي للصدر'),
  (null, 'neutral-grip-pull-up', 'pull', 'back', 'intermediate', 'reps', 'Traction prise neutre', 'Neutral-grip pull-up', 'عقلة بقبضة محايدة'),
  (null, 'wide-grip-pull-up', 'pull', 'back', 'intermediate', 'reps', 'Traction prise large', 'Wide-grip pull-up', 'عقلة بقبضة واسعة'),
  (null, 'archer-pull-up', 'pull', 'back', 'advanced', 'reps', 'Traction archer', 'Archer pull-up', 'عقلة الرامي'),
  (null, 'l-sit-pull-up', 'pull', 'back', 'advanced', 'reps', 'Traction en équerre', 'L-sit pull-up', 'عقلة إل-سِت'),
  (null, 'superman', 'pull', 'back', 'beginner', 'reps', 'Superman', 'Superman', 'سوبرمان'),
  (null, 'reverse-lunge', 'legs', 'quadriceps', 'beginner', 'reps', 'Fente arrière', 'Reverse lunge', 'اندفاع خلفي'),
  (null, 'lateral-lunge', 'legs', 'quadriceps', 'beginner', 'reps', 'Fente latérale', 'Lateral lunge', 'اندفاع جانبي'),
  (null, 'sissy-squat', 'legs', 'quadriceps', 'advanced', 'reps', 'Sissy squat', 'Sissy squat', 'سيسي سكوات'),
  (null, 'wall-sit', 'legs', 'quadriceps', 'beginner', 'hold', 'Chaise au mur', 'Wall sit', 'الجلوس على الحائط'),
  (null, 'nordic-curl', 'legs', 'hamstrings', 'advanced', 'reps', 'Nordic curl', 'Nordic curl', 'نورديك كيرل'),
  (null, 'glute-bridge', 'legs', 'glutes', 'beginner', 'reps', 'Pont fessier', 'Glute bridge', 'جسر الأرداف'),
  (null, 'single-leg-hip-thrust', 'legs', 'glutes', 'intermediate', 'reps', 'Hip thrust une jambe', 'Single-leg hip thrust', 'دفع الورك بساق واحدة'),
  (null, 'high-plank', 'core', 'core', 'beginner', 'hold', 'Planche bras tendus', 'High plank', 'بلانك بذراعين ممدودتين'),
  (null, 'bear-plank', 'core', 'core', 'intermediate', 'hold', 'Planche de l’ours', 'Bear plank', 'بلانك الدب'),
  (null, 'crunch', 'core', 'core', 'beginner', 'reps', 'Crunch', 'Crunch', 'كرانش'),
  (null, 'reverse-crunch', 'core', 'core', 'beginner', 'reps', 'Crunch inversé', 'Reverse crunch', 'كرانش عكسي'),
  (null, 'bicycle-crunch', 'core', 'core', 'beginner', 'reps', 'Crunch bicyclette', 'Bicycle crunch', 'كرانش الدراجة'),
  (null, 'sit-up', 'core', 'core', 'beginner', 'reps', 'Sit-up', 'Sit-up', 'سيت أب'),
  (null, 'v-up', 'core', 'core', 'intermediate', 'reps', 'V-up', 'V-up', 'في أب'),
  (null, 'flutter-kicks', 'core', 'core', 'beginner', 'reps', 'Ciseaux', 'Flutter kicks', 'ضربات المقص'),
  (null, 'mountain-climber', 'core', 'core', 'beginner', 'reps', 'Mountain climber', 'Mountain climber', 'متسلق الجبال'),
  (null, 'dead-bug', 'core', 'core', 'beginner', 'reps', 'Dead bug', 'Dead bug', 'ديد باغ'),
  (null, 'bird-dog', 'core', 'core', 'beginner', 'reps', 'Bird dog', 'Bird dog', 'بيرد دوغ'),
  (null, 'toes-to-bar', 'core', 'core', 'advanced', 'reps', 'Pieds à la barre', 'Toes to bar', 'رفع القدمين إلى البار'),
  (null, 'dragon-flag', 'core', 'core', 'advanced', 'reps', 'Dragon flag', 'Dragon flag', 'علم التنين')
on conflict do nothing;

commit;
