export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export type CardStatus = 'pending' | 'generating' | 'ready' | 'failed';

export type FsrsState = 'new' | 'learning' | 'review' | 'relearning';

export interface CardRecord {
  id: string;
  user_id: string;
  problem_id: number;
  problem_title: string;
  problem_slug: string;
  difficulty: Difficulty | null;
  lc_topic_tags: string[] | null;
  submission_id: string | null;
  submitted_code: string | null;
  language: string | null;
  card_status: CardStatus;
  pattern_tags: string[] | null;
  core_intuition: string | null;
  approach_summary: string | null;
  optimal_approach: string | null;
  time_complexity: string | null;
  space_complexity: string | null;
  gotchas: string[] | null;
  struggle_assessment: string | null;
  fsrs_stability: number | null;
  fsrs_difficulty: number | null;
  fsrs_reps: number | null;
  fsrs_lapses: number | null;
  fsrs_state: FsrsState | null;
  due_date: string;
  last_reviewed_at: string | null;
  solve_date: string | null;
  created_at: string;
  updated_at: string;
}

export interface ProfileRecord {
  id: string;
  leetcode_username: string | null;
  email: string | null;
  email_notifications: boolean | null;
  whatsapp_notifications: boolean | null;
  whatsapp_number: string | null;
  whatsapp_api_key: string | null;
  notification_day: string | null;
  groq_api_key: string | null;
  last_sync_at: string | null;
  last_submission_id: string | null;
  created_at: string;
  updated_at: string;
}
