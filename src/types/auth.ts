export interface UserPreferences {
  themeMode?: 'dark' | 'light';
  accentColor?: 'blue' | 'green' | 'orange' | 'purple' | 'red' | 'rose' | 'neutral';
  fontSize?: 'xs' | 'sm' | 'base' | 'lg' | 'xl';
  [key: string]: unknown;
}

export interface UserAccount {
  id: string;
  name: string;
  username?: string | null;
  email: string;
  password?: string;
  avatarUrl?: string;
  specialtyTarget?: string;
  college?: string;
  graduationYear?: number;
  dailyGoal: number;
  accuracyGoal?: number;
  phone?: string;
  state?: string;
  rankingOptOut?: boolean;
  publicProfileEnabled?: boolean;
  role?: 'admin' | 'curator' | 'curador' | 'superadmin' | 'student';
  subscriptionPlan?: 'free' | 'pro' | 'premium';
  subscriptionStatus?: 'active' | 'trialing' | 'canceled' | 'past_due' | 'inactive' | 'refunded';
  subscriptionDuration?: 'monthly' | 'semiannual' | 'annual' | 'biennial';
  subscriptionExpiresAt?: string;
  guaranteeExpiresAt?: string;
  createdAt: string;
  targetExamName?: string;
  targetExamDate?: string;
  preferences?: UserPreferences;
  referralCode?: string;
  referredByCode?: string;
}

export interface AuthState {
  user: UserAccount | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}

export interface UpdateProfileData {
  name?: string;
  username?: string | null;
  email?: string;
  avatarUrl?: string;
  specialtyTarget?: string;
  college?: string;
  graduationYear?: number;
  dailyGoal?: number;
  accuracyGoal?: number;
  phone?: string;
  state?: string;
  rankingOptOut?: boolean;
  publicProfileEnabled?: boolean;
  targetExamName?: string;
  targetExamDate?: string;
  preferences?: UserPreferences;
  referralCode?: string;
  referredByCode?: string;
}
