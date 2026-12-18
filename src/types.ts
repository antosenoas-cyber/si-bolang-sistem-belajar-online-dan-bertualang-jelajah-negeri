export type QuizCategory =
  | 'Rumah Adat'
  | 'Pakaian Adat'
  | 'Senjata Tradisional'
  | 'Makanan & Tarian'
  | 'Sejarah & Budaya';

export interface QuizQuestion {
  id: string;
  provinceId: string;
  category: QuizCategory;
  question: string;
  options: [string, string, string, string];
  correctIndex: number;
  explanation: string;
  imageUrl?: string;
}

export type ProvinceLockStatus = 'sequential' | 'open' | 'locked';

export interface ProvinceProfile {
  id: string;
  order: number;
  name: string;
  provinceImage?: string;
  capital: string;
  capitalImage?: string;
  island: string;
  x: number;
  y: number;
  iconEmoji: string;
  iconImage?: string;
  localLanguage: string;
  traditionalHouse: string;
  traditionalHouseDesc: string;
  traditionalHouseImage?: string;
  traditionalClothes: string;
  traditionalClothesDesc: string;
  traditionalClothesImage?: string;
  traditionalWeapon: string;
  traditionalWeaponDesc: string;
  traditionalWeaponImage?: string;
  traditionalFood: string;
  traditionalFoodDesc: string;
  traditionalFoodImage?: string;
  traditionalDance: string;
  traditionalDanceDesc: string;
  traditionalDanceImage?: string;
  shortHistory: string;
  distinctCulture: string;
  studyDocumentUrl?: string;
  studyDocumentName?: string;
  lockStatus?: ProvinceLockStatus;
  guideName?: string;
  guideAvatarUrl?: string;
  guideGreeting?: string;
}

export interface ProvinceAttemptRecord {
  provinceId: string;
  provinceOrder: number;
  provinceName: string;
  island: string;
  correctCount: number;
  totalQuestions: number;
  earnedXp: number;
  allCorrect: boolean;
  completedAt: string;
  souvenirFood: string;
  souvenirCraft: string;
  collectedImage?: string;
}

export interface WeeklyScoreEntry {
  date: string; // YYYY-MM-DD
  dayLabel: string; // e.g., 'Sen', 'Sel'
  scoreEarned: number;
  provincesCleared: number;
  accuracyPercent: number;
}

export interface StudentPlayer {
  id: string;
  name: string;
  nisn: string;
  className: string;
  avatarUrl: string;
  currentProvinceOrder: number; // 1..38 (39 = finished all 38!)
  unlockedProvinceOrder: number;
  totalScore: number;
  totalTimeSeconds: number;
  quizzesCompleted: number;
  correctAnswers: number;
  totalAnswers: number;
  attemptedProvinceIds?: string[];
  provinceAttempts?: Record<string, ProvinceAttemptRecord>;
  finishedAt?: string;
  lastActiveAt: string;
  online?: boolean;
  weeklyProgress: WeeklyScoreEntry[];
}

export interface ChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderRole: 'student' | 'teacher';
  senderAvatar?: string;
  provinceOrder?: number;
  text: string;
  createdAt: string;
  flagged?: boolean;
}

export interface AdminSettings {
  adminName: string;
  adminAvatarUrl: string;
  welcomeBubbleText: string;
  certificateMinScore: number;
  gasWebAppUrl: string;
  lastGasSyncAt?: string;
  lastGasSyncStatus?: string;
}

export interface TeacherAccountPublic {
  id: string;
  username: string;
  fullName: string;
  roleLabel: string;
  avatarUrl?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AppDatabaseState {
  provinces: ProvinceProfile[];
  quizzes: QuizQuestion[];
  students: StudentPlayer[];
  chats: ChatMessage[];
  settings: AdminSettings;
}

export interface AuthSession {
  role: 'student' | 'teacher';
  token: string;
  studentId?: string;
  studentName?: string;
  teacherId?: string;
  teacherName?: string;
  teacherUsername?: string;
}

export interface LivePresencePlayer {
  studentId: string;
  name: string;
  avatarUrl: string;
  currentProvinceOrder: number;
  totalScore: number;
  totalTimeSeconds: number;
  finishedAt?: string;
  online: boolean;
}

