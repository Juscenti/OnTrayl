export type Theme = 'system' | 'light' | 'dark';
export type Units = 'km' | 'mi';
export type GoalType = 'time' | 'distance';
export type WeekStart = 'mon' | 'sun';

export type Settings = {
  theme: Theme;
  units: Units;
  goal_type: GoalType;
  /** Seconds when goal_type is time, metres when distance. */
  goal_value: number;
  week_start: WeekStart;
  auto_pause: boolean;
  mock_realtime: boolean;
  local_auth: boolean;
  voice_cues: boolean;
  haptics: boolean;
  default_visibility: Visibility;
  notify_goal: boolean;
  notify_streak: boolean;
  notify_partners: boolean;
};

export type Profile = {
  user_id: string;
  display_name: string | null;
  nickname: string | null;
  bio: string | null;
  avatar_uri: string | null;
  joined_at: number;
};

export type RunType = 'solo' | 'solo_race' | 'together_friend' | 'together_stranger';

export type Run = {
  id: number;
  type: RunType;
  status: 'active' | 'done';
  route_id: number | null;
  ghost_run_id: number | null;
  started_at: number;
  ended_at: number | null;
  distance_m: number;
  moving_time_s: number;
  elapsed_time_s: number;
  paused_at: number | null;
  paused_by: 'user' | 'auto' | null;
  paused_ms: number;
  seg: number;
  race_offset_ms: number | null;
  race_offset_m: number | null;
  result: string | null;
  partner_id: string | null;
  partner_name: string | null;
  remote_id: string | null;
  weather_c: number | null;
  weather_code: number | null;
  /** Ghost races: 'reverse' runs the ghost's route backwards; race_from_m starts part-way. */
  race_dir: 'same' | 'reverse';
  race_from_m: number;
  race_start_lat: number | null;
  race_start_lng: number | null;
};

export type RunWithRoute = Run & { route_name: string | null };

export type Route = {
  id: number;
  name: string;
  start_lat: number;
  start_lng: number;
  end_lat: number;
  end_lng: number;
  length_m: number;
  polyline: string;
  starred: number;
  best_run_id: number | null;
  run_count: number;
  created_at: number;
};

/** A route with its best and last times, for pickers. */
export type RouteSummary = Route & {
  best_s: number | null;
  last_run_id: number | null;
  last_s: number | null;
};

export type PinType = 'sound' | 'photo' | 'note';
export type Visibility = 'public' | 'friends' | 'private';

export type Pin = {
  id: number;
  type: PinType;
  lat: number;
  lng: number;
  run_id: number | null;
  file_uri: string | null;
  duration_s: number | null;
  text: string | null;
  category: string | null;
  visibility: Visibility;
  created_at: number;
  author_id: string | null;
  unlocked_at: number | null;
  heard_at: number | null;
  remote_id: string | null;
};

export type AppNotification = {
  id: number;
  type: string;
  title: string;
  body: string | null;
  created_at: number;
  read: number;
  link: string | null;
};

export type Friend = {
  id: number;
  user_id: string;
  name: string | null;
  status: 'pending' | 'accepted';
  source: 'room' | 'stranger_run';
  created_at: number;
};

export type PrivacyZone = { id: number; name: string; lat: number; lng: number; radius_m: number };
