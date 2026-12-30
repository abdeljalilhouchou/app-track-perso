export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string | null;
          avatar_url: string | null;
          reminder_time: string | null;
          reminder_timezone: string | null;
          onboarding: Json;
          modules_off: string[];
          modules_order: string[];
          new_year_seen: number | null;
          fresh_start_on: string | null;
          fresh_start_kept: Json;
          days_off: Json;
          reminded_date: string | null;
          height_cm: number | null;
          weight_kg: number | null;
          age: number | null;
          sex: "homme" | "femme" | null;
          activity_level: "sedentaire" | "leger" | "modere" | "actif" | "tres_actif" | null;
          nutrition_goal: "perdre" | "maintenir" | "prendre" | null;
          goal_calories: number | null;
          goal_protein: number | null;
          goal_carbs: number | null;
          goal_fat: number | null;
          water_goal_ml: number;
          caffeine_limit_mg: number;
          theme: "light" | "dark" | "system";
          language: "fr" | "en" | "ar";
          sugar_limit_g: number;
          sport_weekly_goal: number;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["profiles"]["Row"]> & { id: string };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Row"]>;
        Relationships: [];
      };
      habits: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          icon: string;
          color: string;
          category: string;
          target_per_week: number;
          scheduled_days: number[];
          position: number;
          archived: boolean;
          created_at: string;
          kind: "check" | "count" | "avoid";
          goal_value: number | null;
          goal_unit: string | null;
          moment: "morning" | "afternoon" | "evening" | "any";
          reminder_time: string | null;
          auto_source: "sport" | "water" | "mood" | "sleep" | null;
          joker_enabled: boolean;
          paused_at: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["habits"]["Row"]> & {
          user_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["habits"]["Row"]>;
        Relationships: [];
      };
      habit_logs: {
        Row: {
          id: string;
          habit_id: string;
          user_id: string;
          log_date: string;
          note: string | null;
          source: string | null;
          created_at: string;
          value: number | null;
          is_joker: boolean;
        };
        Insert: Partial<Database["public"]["Tables"]["habit_logs"]["Row"]> & {
          habit_id: string;
          user_id: string;
          log_date: string;
        };
        Update: Partial<Database["public"]["Tables"]["habit_logs"]["Row"]>;
        Relationships: [];
      };
      workouts: {
        Row: {
          id: string;
          user_id: string;
          workout_date: string;
          activity: string;
          duration_minutes: number;
          intensity: number;
          notes: string | null;
          muscle_groups: string[];
          template_id: string | null;
          discipline: "general" | "strength" | "calisthenics" | "running" | null;
          calisthenics_program_session_id: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["workouts"]["Row"]> & {
          user_id: string;
          workout_date: string;
          activity: string;
        };
        Update: Partial<Database["public"]["Tables"]["workouts"]["Row"]>;
        Relationships: [];
      };
      mood_entries: {
        Row: {
          id: string;
          user_id: string;
          entry_date: string;
          mood_score: number;
          energy_level: number;
          notes: string | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["mood_entries"]["Row"]> & {
          user_id: string;
          entry_date: string;
          mood_score: number;
        };
        Update: Partial<Database["public"]["Tables"]["mood_entries"]["Row"]>;
        Relationships: [];
      };
      moments: {
        Row: {
          id: string;
          user_id: string;
          entry_date: string;
          icon: string;
          text: string;
          occurred_at: string;
          duration_minutes: number | null;
          price: number | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["moments"]["Row"]> & {
          user_id: string;
          entry_date: string;
          text: string;
        };
        Update: Partial<Database["public"]["Tables"]["moments"]["Row"]>;
        Relationships: [];
      };
      foods: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          icon: string;
          category: string;
          calories: number;
          protein: number;
          carbs: number;
          fat: number;
          fiber: number;
          sugar: number;
          sodium: number;
          caffeine: number;
          unit: "g" | "ml";
          portion_label: string | null;
          portion_grams: number | null;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["foods"]["Row"]> & {
          user_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["foods"]["Row"]>;
        Relationships: [];
      };
      meal_entries: {
        Row: {
          id: string;
          user_id: string;
          entry_date: string;
          occurred_at: string;
          meal_type: "petit-dejeuner" | "dejeuner" | "diner" | "collation" | "autre";
          food_name: string;
          icon: string;
          quantity_grams: number;
          calories: number;
          protein: number;
          carbs: number;
          fat: number;
          fiber: number;
          sugar: number;
          sodium: number;
          caffeine: number;
          unit: "g" | "ml";
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["meal_entries"]["Row"]> & {
          user_id: string;
          entry_date: string;
          food_name: string;
          quantity_grams: number;
          calories: number;
        };
        Update: Partial<Database["public"]["Tables"]["meal_entries"]["Row"]>;
        Relationships: [];
      };
      weight_logs: {
        Row: {
          id: string;
          user_id: string;
          entry_date: string;
          weight_kg: number;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["weight_logs"]["Row"]> & {
          user_id: string;
          entry_date: string;
          weight_kg: number;
        };
        Update: Partial<Database["public"]["Tables"]["weight_logs"]["Row"]>;
        Relationships: [];
      };
      water_logs: {
        Row: {
          user_id: string;
          entry_date: string;
          ml: number;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["water_logs"]["Row"]> & {
          user_id: string;
          entry_date: string;
        };
        Update: Partial<Database["public"]["Tables"]["water_logs"]["Row"]>;
        Relationships: [];
      };
      meal_templates: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          icon: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["meal_templates"]["Row"]> & {
          user_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["meal_templates"]["Row"]>;
        Relationships: [];
      };
      meal_template_items: {
        Row: {
          id: string;
          template_id: string;
          user_id: string;
          food_id: string | null;
          food_name: string;
          icon: string;
          quantity_grams: number;
          calories: number;
          protein: number;
          carbs: number;
          fat: number;
          fiber: number;
          sugar: number;
          sodium: number;
          caffeine: number;
          unit: "g" | "ml";
        };
        Insert: Partial<Database["public"]["Tables"]["meal_template_items"]["Row"]> & {
          template_id: string;
          user_id: string;
          food_name: string;
          quantity_grams: number;
          calories: number;
        };
        Update: Partial<Database["public"]["Tables"]["meal_template_items"]["Row"]>;
        Relationships: [];
      };
      exercises: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          muscle_group: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["exercises"]["Row"]> & {
          user_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["exercises"]["Row"]>;
        Relationships: [];
      };
      workout_templates: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          muscle_groups: string[];
          position: number;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["workout_templates"]["Row"]> & {
          user_id: string;
          name: string;
        };
        Update: Partial<Database["public"]["Tables"]["workout_templates"]["Row"]>;
        Relationships: [];
      };
      workout_template_exercises: {
        Row: {
          id: string;
          template_id: string;
          user_id: string;
          exercise_name: string;
          muscle_group: string;
          target_sets: number;
          target_reps: number;
          position: number;
        };
        Insert: Partial<Database["public"]["Tables"]["workout_template_exercises"]["Row"]> & {
          template_id: string;
          user_id: string;
          exercise_name: string;
        };
        Update: Partial<Database["public"]["Tables"]["workout_template_exercises"]["Row"]>;
        Relationships: [];
      };
      workout_sets: {
        Row: {
          id: string;
          workout_id: string;
          user_id: string;
          exercise_name: string;
          muscle_group: string;
          exercise_position: number;
          set_number: number;
          reps: number;
          weight_kg: number;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["workout_sets"]["Row"]> & {
          workout_id: string;
          user_id: string;
          exercise_name: string;
          reps: number;
        };
        Update: Partial<Database["public"]["Tables"]["workout_sets"]["Row"]>;
        Relationships: [];
      };
      calisthenics_exercises: {
        Row: {
          id: string;
          user_id: string | null;
          exercise_key: string;
          category: "push" | "pull" | "legs" | "core" | "skills" | "mobility";
          primary_muscle: string;
          level: "beginner" | "intermediate" | "advanced";
          measurement_type: "reps" | "hold" | "mixed";
          name_fr: string;
          name_en: string;
          name_ar: string;
          description_fr: string;
          description_en: string;
          description_ar: string;
          instructions_fr: string;
          instructions_en: string;
          instructions_ar: string;
          created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["calisthenics_exercises"]["Row"]> & { exercise_key: string; category: "push" | "pull" | "legs" | "core" | "skills" | "mobility"; name_fr: string; name_en: string; name_ar: string };
        Update: Partial<Database["public"]["Tables"]["calisthenics_exercises"]["Row"]>;
        Relationships: [];
      };
      calisthenics_programs: {
        Row: { id: string; user_id: string; name: string; notes: string; created_at: string; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["calisthenics_programs"]["Row"]> & { user_id: string; name: string };
        Update: Partial<Database["public"]["Tables"]["calisthenics_programs"]["Row"]>;
        Relationships: [];
      };
      calisthenics_program_sessions: {
        Row: { id: string; user_id: string; program_id: string; name: string; position: number; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["calisthenics_program_sessions"]["Row"]> & { user_id: string; program_id: string; name: string };
        Update: Partial<Database["public"]["Tables"]["calisthenics_program_sessions"]["Row"]>;
        Relationships: [];
      };
      calisthenics_program_exercises: {
        Row: {
          id: string; user_id: string; program_session_id: string; exercise_id: string | null;
          exercise_name: string; category: "push" | "pull" | "legs" | "core" | "skills" | "mobility";
          measurement_type: "reps" | "hold" | "mixed"; target_sets: number; target_reps: number | null;
          target_hold_seconds: number | null; assistance_kg: number | null; added_weight_kg: number | null;
          notes: string; position: number;
        };
        Insert: Partial<Database["public"]["Tables"]["calisthenics_program_exercises"]["Row"]> & { user_id: string; program_session_id: string; exercise_name: string; category: "push" | "pull" | "legs" | "core" | "skills" | "mobility"; measurement_type: "reps" | "hold" | "mixed" };
        Update: Partial<Database["public"]["Tables"]["calisthenics_program_exercises"]["Row"]>;
        Relationships: [];
      };
      calisthenics_sets: {
        Row: {
          id: string; user_id: string; workout_id: string; exercise_id: string | null; exercise_name: string;
          category: "push" | "pull" | "legs" | "core" | "skills" | "mobility";
          measurement_type: "reps" | "hold" | "mixed"; exercise_position: number; set_number: number;
          reps: number | null; hold_seconds: number | null; assistance_kg: number | null; added_weight_kg: number | null;
          variation: string; notes: string; created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["calisthenics_sets"]["Row"]> & { user_id: string; workout_id: string; exercise_name: string; category: "push" | "pull" | "legs" | "core" | "skills" | "mobility"; measurement_type: "reps" | "hold" | "mixed"; set_number: number };
        Update: Partial<Database["public"]["Tables"]["calisthenics_sets"]["Row"]>;
        Relationships: [];
      };
      calisthenics_skills: {
        Row: {
          id: string; user_id: string; name: string; skill_key: string; current_step: number; target_step: number;
          progression_steps: string[]; step_goals: number[]; measurement_type: "reps" | "hold"; started_on: string | null; notes: string;
          created_at: string; updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["calisthenics_skills"]["Row"]> & { user_id: string; name: string };
        Update: Partial<Database["public"]["Tables"]["calisthenics_skills"]["Row"]>;
        Relationships: [];
      };
      calisthenics_skill_logs: {
        Row: {
          id: string; user_id: string; skill_id: string; workout_id: string | null; logged_on: string; step_index: number;
          step_name: string; reps: number | null; hold_seconds: number | null; notes: string; created_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["calisthenics_skill_logs"]["Row"]> & { user_id: string; skill_id: string; logged_on: string; step_index: number; step_name: string };
        Update: Partial<Database["public"]["Tables"]["calisthenics_skill_logs"]["Row"]>;
        Relationships: [];
      };
      sleep_logs: {
        Row: {
          id: string; user_id: string; wake_date: string; bedtime: string; wake_time: string;
          duration_minutes: number; quality: number; tags: string[]; created_at: string; updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["sleep_logs"]["Row"]> & { user_id: string; wake_date: string; bedtime: string; wake_time: string; duration_minutes: number; quality: number };
        Update: Partial<Database["public"]["Tables"]["sleep_logs"]["Row"]>;
        Relationships: [];
      };
      notes_settings: {
        Row: { user_id: string; enabled: boolean; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["notes_settings"]["Row"]> & { user_id: string };
        Update: Partial<Database["public"]["Tables"]["notes_settings"]["Row"]>;
        Relationships: [];
      };
      notes: {
        Row: {
          id: string; user_id: string; title: string; body: string; color: string; tags: string[]; pinned: boolean;
          items: Json; note_date: string; created_at: string; updated_at: string; remind_at: string | null; reminded_at: string | null;
          secret: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["notes"]["Row"]> & { user_id: string };
        Update: Partial<Database["public"]["Tables"]["notes"]["Row"]>;
        Relationships: [];
      };
      evening_settings: {
        Row: { user_id: string; enabled: boolean; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["evening_settings"]["Row"]> & { user_id: string };
        Update: Partial<Database["public"]["Tables"]["evening_settings"]["Row"]>;
        Relationships: [];
      };
      evening_entries: {
        Row: {
          user_id: string; entry_date: string; rating: number | null; prompt: string; body: string; intention: string;
          intention_done: boolean; facts: Json; created_at: string; updated_at: string;
          moments: Json; starred: boolean; closed: boolean; secret: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["evening_entries"]["Row"]> & { user_id: string; entry_date: string };
        Update: Partial<Database["public"]["Tables"]["evening_entries"]["Row"]>;
        Relationships: [];
      };
      budget_settings: {
        Row: { user_id: string; enabled: boolean; currency: string; rates: Json; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["budget_settings"]["Row"]> & { user_id: string };
        Update: Partial<Database["public"]["Tables"]["budget_settings"]["Row"]>;
        Relationships: [];
      };
      budget_accounts: {
        Row: {
          id: string; user_id: string; name: string; kind: string; currency: string; opening_balance: number;
          last4: string | null; style: string; network: string | null; position: number; archived: boolean; created_at: string; updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["budget_accounts"]["Row"]> & { user_id: string; name: string; kind: string; currency: string };
        Update: Partial<Database["public"]["Tables"]["budget_accounts"]["Row"]>;
        Relationships: [];
      };
      budget_transactions: {
        Row: {
          id: string; user_id: string; kind: string; account_id: string; to_account_id: string | null;
          amount: number; to_amount: number | null; fee: number; category: string | null; note: string | null;
          occurred_on: string; created_at: string; template_id: string | null; loan_id: string | null;
        };
        Insert: Partial<Database["public"]["Tables"]["budget_transactions"]["Row"]> & { user_id: string; kind: string; account_id: string; amount: number; occurred_on: string };
        Update: Partial<Database["public"]["Tables"]["budget_transactions"]["Row"]>;
        Relationships: [];
      };
      budget_limits: {
        Row: { id: string; user_id: string; category: string; amount: number; on_exceed: string; alert_at: number[]; pace_alert: boolean; carry_over: boolean; created_at: string; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["budget_limits"]["Row"]> & { user_id: string; category: string; amount: number };
        Update: Partial<Database["public"]["Tables"]["budget_limits"]["Row"]>;
        Relationships: [];
      };
      budget_limit_moves: {
        Row: { id: string; user_id: string; month: string; from_category: string; to_category: string; amount: number; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["budget_limit_moves"]["Row"]> & { user_id: string; month: string; from_category: string; to_category: string; amount: number };
        Update: Partial<Database["public"]["Tables"]["budget_limit_moves"]["Row"]>;
        Relationships: [];
      };
      budget_income_templates: {
        Row: { id: string; user_id: string; name: string; icon: string; category: string; amount: number | null; account_id: string; day_of_month: number | null; mode: string; position: number; kind: string; created_at: string; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["budget_income_templates"]["Row"]> & { user_id: string; name: string; account_id: string };
        Update: Partial<Database["public"]["Tables"]["budget_income_templates"]["Row"]>;
        Relationships: [];
      };
      budget_loans: {
        Row: { id: string; user_id: string; person: string; direction: string; amount: number; currency: string; note: string | null; started_on: string; due_on: string | null; settled_on: string | null; created_at: string; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["budget_loans"]["Row"]> & { user_id: string; person: string; direction: string; amount: number; started_on: string };
        Update: Partial<Database["public"]["Tables"]["budget_loans"]["Row"]>;
        Relationships: [];
      };
      budget_loan_payments: {
        Row: { id: string; loan_id: string; user_id: string; amount: number; paid_on: string; account_id: string | null; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["budget_loan_payments"]["Row"]> & { loan_id: string; user_id: string; amount: number; paid_on: string };
        Update: Partial<Database["public"]["Tables"]["budget_loan_payments"]["Row"]>;
        Relationships: [];
      };
      budget_savings_plans: {
        Row: { account_id: string; user_id: string; amount: number; day_of_month: number; start_on: string; end_on: string | null; created_at: string; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["budget_savings_plans"]["Row"]> & { account_id: string; user_id: string; amount: number; start_on: string };
        Update: Partial<Database["public"]["Tables"]["budget_savings_plans"]["Row"]>;
        Relationships: [];
      };
      budget_goals: {
        Row: { id: string; user_id: string; name: string; target: number; saved: number; due_on: string | null; account_id: string | null; position: number; created_at: string; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["budget_goals"]["Row"]> & { user_id: string; name: string; target: number };
        Update: Partial<Database["public"]["Tables"]["budget_goals"]["Row"]>;
        Relationships: [];
      };
      goals: {
        Row: {
          id: string; user_id: string; name: string; icon: string; color: string; why: string; kind: string; source_id: string | null; unit: string;
          start_value: number; target: number | null; current_value: number; start_share: number; steps: Json; started_on: string; due_on: string;
          peak: number; status: string; reached_on: string | null; week_on: string | null; week_share: number | null; created_at: string; updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["goals"]["Row"]> & { user_id: string; name: string; icon: string; color: string; kind: string; started_on: string; due_on: string };
        Update: Partial<Database["public"]["Tables"]["goals"]["Row"]>;
        Relationships: [];
      };
      goal_pages: {
        Row: { goal_id: string; user_id: string; camp: string; reached_on: string; note: string; secret: string | null; photo: string | null; created_at: string; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["goal_pages"]["Row"]> & { goal_id: string; user_id: string; camp: string; reached_on: string };
        Update: Partial<Database["public"]["Tables"]["goal_pages"]["Row"]>;
        Relationships: [];
      };
      friends: {
        Row: { user_id: string; friend_id: string; shares: string[]; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["friends"]["Row"]> & { user_id: string; friend_id: string };
        Update: Partial<Database["public"]["Tables"]["friends"]["Row"]>;
        Relationships: [];
      };
      friend_invites: {
        Row: { id: string; user_id: string; token: string; created_at: string; expires_at: string; used_at: string | null; used_by: string | null };
        Insert: Partial<Database["public"]["Tables"]["friend_invites"]["Row"]> & { user_id: string };
        Update: Partial<Database["public"]["Tables"]["friend_invites"]["Row"]>;
        Relationships: [];
      };
      friend_cheers: {
        Row: { from_id: string; to_id: string; cheered_on: string; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["friend_cheers"]["Row"]> & { from_id: string; to_id: string; cheered_on: string };
        Update: Partial<Database["public"]["Tables"]["friend_cheers"]["Row"]>;
        Relationships: [];
      };
      friend_challenges: {
        Row: { id: string; created_by: string; other_id: string; kind: string; target: number; started_on: string; due_on: string; status: string; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["friend_challenges"]["Row"]> & { created_by: string; other_id: string; kind: string; target: number; started_on: string; due_on: string };
        Update: Partial<Database["public"]["Tables"]["friend_challenges"]["Row"]>;
        Relationships: [];
      };
      push_subscriptions: {
        Row: { id: string; user_id: string; endpoint: string; p256dh: string; auth: string; created_at: string };
        Insert: Partial<Database["public"]["Tables"]["push_subscriptions"]["Row"]> & { user_id: string; endpoint: string; p256dh: string; auth: string };
        Update: Partial<Database["public"]["Tables"]["push_subscriptions"]["Row"]>;
        Relationships: [];
      };
      notification_settings: {
        Row: { user_id: string; enabled: boolean; timezone: string; kinds: Json; quiet_on: boolean; quiet_from: string; quiet_to: string; cap_on: boolean; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["notification_settings"]["Row"]> & { user_id: string };
        Update: Partial<Database["public"]["Tables"]["notification_settings"]["Row"]>;
        Relationships: [];
      };
      notification_log: {
        Row: { user_id: string; kind: string; local_date: string; sent_at: string };
        Insert: Partial<Database["public"]["Tables"]["notification_log"]["Row"]> & { user_id: string; kind: string; local_date: string };
        Update: Partial<Database["public"]["Tables"]["notification_log"]["Row"]>;
        Relationships: [];
      };
      budget_alert_log: {
        Row: { user_id: string; month: string; category: string; alert: string; sent_at: string };
        Insert: Partial<Database["public"]["Tables"]["budget_alert_log"]["Row"]> & { user_id: string; month: string; category: string; alert: string };
        Update: Partial<Database["public"]["Tables"]["budget_alert_log"]["Row"]>;
        Relationships: [];
      };
      weekly_goals: {
        Row: { user_id: string; week_start: string; goal_key: string; target: number; created_at: string; updated_at: string };
        Insert: Partial<Database["public"]["Tables"]["weekly_goals"]["Row"]> & { user_id: string; week_start: string; goal_key: string; target: number };
        Update: Partial<Database["public"]["Tables"]["weekly_goals"]["Row"]>;
        Relationships: [];
      };
      running_sessions: {
        Row: {
          workout_id: string; user_id: string; name: string;
          run_type: "easy" | "endurance" | "long" | "tempo" | "interval" | "recovery" | "free" | "race";
          distance_km: number; duration_seconds: number; elevation_gain_m: number | null;
          average_heart_rate: number | null; cadence_spm: number | null; created_at: string;
          /** Present once migration 0022 is applied; null for runs logged by hand. */
          gps_route?: [number, number, number][] | null; km_splits?: number[] | null; pause_seconds?: number | null;
        };
        Insert: Partial<Database["public"]["Tables"]["running_sessions"]["Row"]> & { workout_id: string; user_id: string; run_type: "easy" | "endurance" | "long" | "tempo" | "interval" | "recovery" | "free" | "race"; distance_km: number; duration_seconds: number };
        Update: Partial<Database["public"]["Tables"]["running_sessions"]["Row"]>;
        Relationships: [];
      };
      running_goals: {
        Row: {
          user_id: string; weekly_distance_km: number | null; weekly_runs: number | null;
          monthly_distance_km: number | null; target_5k_seconds: number | null; target_10k_seconds: number | null;
          created_at: string; updated_at: string;
        };
        Insert: Partial<Database["public"]["Tables"]["running_goals"]["Row"]> & { user_id: string };
        Update: Partial<Database["public"]["Tables"]["running_goals"]["Row"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      friend_invite_info: { Args: { p_token: string }; Returns: Json };
      accept_friend_invite: { Args: { p_token: string }; Returns: Json };
      remove_friend: { Args: { p_friend: string }; Returns: undefined };
      save_calisthenics_program: {
        Args: { p_program_id: string | null; p_name: string; p_notes: string; p_sessions: Json };
        Returns: string;
      };
      save_running_session: {
        Args: { p_workout_id: string | null; p_workout_date: string; p_name: string; p_run_type: string; p_distance_km: number; p_duration_seconds: number; p_intensity: number; p_notes: string; p_elevation_gain_m: number | null; p_average_heart_rate: number | null; p_cadence_spm: number | null };
        Returns: string;
      };
      delete_running_session: {
        Args: { p_workout_id: string };
        Returns: string;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type Habit = Database["public"]["Tables"]["habits"]["Row"];
export type HabitLog = Database["public"]["Tables"]["habit_logs"]["Row"];
export type Workout = Database["public"]["Tables"]["workouts"]["Row"];
export type MoodEntry = Database["public"]["Tables"]["mood_entries"]["Row"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type Moment = Database["public"]["Tables"]["moments"]["Row"];
export type MealEntry = Database["public"]["Tables"]["meal_entries"]["Row"];
export type Food = Database["public"]["Tables"]["foods"]["Row"];
export type WeightLog = Database["public"]["Tables"]["weight_logs"]["Row"];
export type WaterLog = Database["public"]["Tables"]["water_logs"]["Row"];
export type MealTemplate = Database["public"]["Tables"]["meal_templates"]["Row"];
export type MealTemplateItem = Database["public"]["Tables"]["meal_template_items"]["Row"];
export type Exercise = Database["public"]["Tables"]["exercises"]["Row"];
export type WorkoutTemplate = Database["public"]["Tables"]["workout_templates"]["Row"];
export type WorkoutTemplateExercise = Database["public"]["Tables"]["workout_template_exercises"]["Row"];
export type WorkoutSet = Database["public"]["Tables"]["workout_sets"]["Row"];
export type CalisthenicsExercise = Database["public"]["Tables"]["calisthenics_exercises"]["Row"];
export type CalisthenicsProgram = Database["public"]["Tables"]["calisthenics_programs"]["Row"];
export type CalisthenicsProgramSession = Database["public"]["Tables"]["calisthenics_program_sessions"]["Row"];
export type CalisthenicsProgramExercise = Database["public"]["Tables"]["calisthenics_program_exercises"]["Row"];
export type CalisthenicsSet = Database["public"]["Tables"]["calisthenics_sets"]["Row"];
export type CalisthenicsSkill = Database["public"]["Tables"]["calisthenics_skills"]["Row"];
export type CalisthenicsSkillLog = Database["public"]["Tables"]["calisthenics_skill_logs"]["Row"];
export type RunningSession = Database["public"]["Tables"]["running_sessions"]["Row"];
export type RunningGoal = Database["public"]["Tables"]["running_goals"]["Row"];
