import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  Award,
  Bell,
  BookMarked,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Compass,
  FileText,
  Flag,
  Gift,
  Lock,
  LogOut,
  Map as MapIcon,
  MessageCircle,
  Plane,
  Send,
  Timer,
  Trophy,
  Unlock,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  AdminSettings,
  ChatMessage,
  LivePresencePlayer,
  ProvinceProfile,
  QuizQuestion,
  StudentPlayer,
} from '../types.ts';
import { ProvinceGuideAvatar, StudentAvatarBadge } from './MascotAvatar.tsx';
import { CertificateModal } from './CertificateModal.tsx';
import { InlineDocumentViewer } from './InlineDocumentViewer.tsx';
import { AudioToggleBar } from './AudioToggleBar.tsx';
import { resolveProvinceGuide } from '../utils/provinceGuide.ts';
import {
  playChatPopSound,
  playErrorSound,
  playLockedSound,
  playMapPinSound,
  playQuizStartSound,
  playSelectOptionSound,
  playSuccessChime,
  playTapSound,
  playTravelStepSound,
  playVictoryFanfare,
} from '../utils/soundFx.ts';

interface StudentGameboardProps {
  token: string;
  student: StudentPlayer;
  provinces: ProvinceProfile[];
  quizzes: QuizQuestion[];
  students: StudentPlayer[];
  presence: LivePresencePlayer[];
  chats: ChatMessage[];
  settings: AdminSettings;
  onUpdateStudent: (s: StudentPlayer) => void;
  onSendChat: (text: string) => void;
  onLogout: () => void;
}

type BottomTab = 'map' | 'passport' | 'race' | 'chat' | 'certificate';

const ISLAND_CONFIG: Array<{ id: string; label: string; emoji: string; badgeTitle: string }> = [
  { id: 'Sumatera', label: 'Sumatera', emoji: '🌋', badgeTitle: 'Lencana Penjelajah Sumatera' },
  { id: 'Jawa', label: 'Jawa', emoji: '🏛️', badgeTitle: 'Lencana Penjelajah Jawa' },
  { id: 'Bali & Nusa Tenggara', label: 'Bali & Nusra', emoji: '🌺', badgeTitle: 'Lencana Bali & Nusa Tenggara' },
  { id: 'Kalimantan', label: 'Kalimantan', emoji: '🦧', badgeTitle: 'Lencana Penjelajah Kalimantan' },
  { id: 'Sulawesi', label: 'Sulawesi', emoji: '⛵', badgeTitle: 'Lencana Penjelajah Sulawesi' },
  { id: 'Maluku', label: 'Maluku', emoji: '🐚', badgeTitle: 'Lencana Penjelajah Maluku' },
  { id: 'Papua', label: 'Papua', emoji: '🕊️', badgeTitle: 'Lencana Penjelajah Papua' },
];

interface QuizOutcome {
  allCorrect: boolean;
  correctCount: number;
  totalQuestions: number;
  earnedScore: number;
  perfectBonus?: number;
  speedBonus?: number;
  results: Array<{
    questionId: string;
    chosenIndex: number;
    correctIndex: number;
    isCorrect: boolean;
    explanation: string;
  }>;
}

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function getFlightControlPoint(from: { x: number; y: number }, to: { x: number; y: number }) {
  const mx = (from.x + to.x) / 2;
  const my = (from.y + to.y) / 2;
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  const arcLift = Math.min(11, Math.max(2.5, dist * 0.28));
  const nx = dist > 0.1 ? -dy / dist : 0;
  const ny = dist > 0.1 ? dx / dist : -1;
  const cx = Math.max(3, Math.min(97, mx + nx * arcLift * 0.22));
  const cy = Math.max(3, Math.min(96, my - arcLift + Math.min(0, ny * arcLift * 0.14)));
  return { cx, cy };
}

function buildFlightArcD(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const { cx, cy } = getFlightControlPoint(from, to);
  return `M ${from.x} ${from.y} Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${to.x} ${to.y}`;
}

function buildCurvedRouteD(points: Array<{ x: number; y: number }>): string {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 1; i < points.length; i += 1) {
    const prev = points[i - 1];
    const curr = points[i];
    const { cx, cy } = getFlightControlPoint(prev, curr);
    d += ` Q ${cx.toFixed(2)} ${cy.toFixed(2)} ${curr.x} ${curr.y}`;
  }
  return d;
}

function sampleFlightArc(
  from: { x: number; y: number },
  to: { x: number; y: number },
  steps = 20,
  yOffset = 0
): { xs: string[]; ys: string[]; angles: number[] } {
  const { cx, cy } = getFlightControlPoint(from, to);
  const xs: string[] = [];
  const ys: string[] = [];
  const angles: number[] = [];

  for (let i = 0; i <= steps; i += 1) {
    const t = i / steps;
    const oneMinusT = 1 - t;
    const x = oneMinusT * oneMinusT * from.x + 2 * oneMinusT * t * cx + t * t * to.x;
    const y = oneMinusT * oneMinusT * from.y + 2 * oneMinusT * t * cy + t * t * to.y + yOffset;
    // Derivative dB/dt for heading angle
    const dxdt = 2 * oneMinusT * (cx - from.x) + 2 * t * (to.x - cx);
    const dydt = 2 * oneMinusT * (cy - from.y) + 2 * t * (to.y - cy);
    const angle = Math.atan2(dydt, dxdt) * (180 / Math.PI);
    xs.push(`${x.toFixed(2)}%`);
    ys.push(`${Math.max(4, y).toFixed(2)}%`);
    angles.push(angle);
  }
  return { xs, ys, angles };
}

interface FlightTransition {
  id: number;
  from: ProvinceProfile;
  to: ProvinceProfile;
}

export const StudentGameboard: React.FC<StudentGameboardProps> = ({
  token,
  student,
  provinces,
  quizzes,
  students,
  presence,
  chats,
  settings,
  onUpdateStudent,
  onSendChat,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<BottomTab>('map');
  const [zoom, setZoom] = useState<number>(1);
  const [selectedProvince, setSelectedProvince] = useState<ProvinceProfile | null>(null);
  const [modalMode, setModalMode] = useState<'study' | 'quiz' | 'result'>('study');
  const [quizIndex, setQuizIndex] = useState(0);
  const [selectedAnswers, setSelectedAnswers] = useState<number[]>([]);
  const [quizStartTime, setQuizStartTime] = useState<number>(Date.now());
  const [quizElapsed, setQuizElapsed] = useState<number>(0);
  const [quizOutcome, setQuizOutcome] = useState<QuizOutcome | null>(null);
  const [submittingQuiz, setSubmittingQuiz] = useState(false);
  const [showCertificate, setShowCertificate] = useState(false);
  const [chatInput, setChatInput] = useState('');
  const [bannerToast, setBannerToast] = useState<string | null>(null);
  const [boardDocProvId, setBoardDocProvId] = useState<string>('');
  const [showBoardDoc, setShowBoardDoc] = useState<boolean>(true);
  const [showModalDoc, setShowModalDoc] = useState<boolean>(true);
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const [incomingChatAlert, setIncomingChatAlert] = useState<ChatMessage | null>(null);
  const [passportIslandFilter, setPassportIslandFilter] = useState<string>('ALL');
  const [activeFlight, setActiveFlight] = useState<FlightTransition | null>(null);
  const [hoveredProvince, setHoveredProvince] = useState<ProvinceProfile | null>(null);
  const [guideTopic, setGuideTopic] = useState<'intro' | 'highlight' | 'foodAndArt'>('intro');

  const studentFirstName = student.name.trim().split(/\s+/)[0] || student.name;

  const mapScrollRef = useRef<HTMLDivElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);
  const seenChatIdsRef = useRef<Set<string> | null>(null);
  const chatAlertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flightTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingFlightFromRef = useRef<ProvinceProfile | null>(null);

  const sortedProvinces = useMemo(
    () => [...provinces].sort((a, b) => a.order - b.order),
    [provinces]
  );

  const attemptedSet = useMemo(() => {
    const ids = new Set<string>(student.attemptedProvinceIds || []);
    if (student.provinceAttempts) {
      Object.keys(student.provinceAttempts).forEach((id) => ids.add(id));
    }
    return ids;
  }, [student.attemptedProvinceIds, student.provinceAttempts]);

  const islandBadges = useMemo(() => {
    return ISLAND_CONFIG.map((cfg) => {
      const islandProvs = sortedProvinces.filter((p) => p.island === cfg.id);
      const completedProvs = islandProvs.filter((p) => attemptedSet.has(p.id));
      const unlocked = islandProvs.length > 0 && completedProvs.length === islandProvs.length;
      return {
        ...cfg,
        total: islandProvs.length,
        completed: completedProvs.length,
        unlocked,
        provinces: islandProvs,
      };
    });
  }, [sortedProvinces, attemptedSet]);

  const unlockedIslandCount = useMemo(
    () => islandBadges.filter((b) => b.unlocked).length,
    [islandBadges]
  );

  const currentOrder = Math.min(38, Math.max(1, student.currentProvinceOrder));
  const currentProvince = useMemo(
    () => sortedProvinces.find((p) => p.order === currentOrder) || sortedProvinces[0],
    [sortedProvinces, currentOrder]
  );

  const provincesWithDocs = useMemo(
    () => sortedProvinces.filter((p) => Boolean(p.studyDocumentUrl)),
    [sortedProvinces]
  );

  const activeBoardDocProv = useMemo(() => {
    if (provincesWithDocs.length === 0) return null;
    if (boardDocProvId) {
      const explicit = provincesWithDocs.find((p) => p.id === boardDocProvId);
      if (explicit) return explicit;
    }
    if (currentProvince?.studyDocumentUrl) return currentProvince;
    return provincesWithDocs[0];
  }, [provincesWithDocs, boardDocProvId, currentProvince]);

  const activeQuizzes = useMemo(() => {
    if (!selectedProvince) return [];
    return quizzes.filter((q) => q.provinceId === selectedProvince.id);
  }, [quizzes, selectedProvince]);

  const rankedPlayers = useMemo(() => {
    const onlineMap = new Map(presence.map((p) => [p.studentId, p]));
    return [...students]
      .map((s) => {
        const live = onlineMap.get(s.id);
        return {
          ...s,
          currentProvinceOrder: live ? live.currentProvinceOrder : s.currentProvinceOrder,
          totalScore: live ? live.totalScore : s.totalScore,
          totalTimeSeconds: live ? live.totalTimeSeconds : s.totalTimeSeconds,
          online: live ? live.online : Boolean(s.online),
        };
      })
      .sort((a, b) => {
        if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
        return a.totalTimeSeconds - b.totalTimeSeconds;
      });
  }, [students, presence]);

  // Quiz live timer
  useEffect(() => {
    if (selectedProvince && modalMode === 'quiz') {
      const id = setInterval(() => {
        setQuizElapsed(Math.max(1, Math.floor((Date.now() - quizStartTime) / 1000)));
      }, 500);
      return () => clearInterval(id);
    }
  }, [selectedProvince, modalMode, quizStartTime]);

  useEffect(() => {
    if (activeTab === 'chat') {
      setUnreadChatCount(0);
      setIncomingChatAlert(null);
      chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [chats.length, activeTab]);

  // Real-time incoming chat notification when student is outside Chat tab
  useEffect(() => {
    if (seenChatIdsRef.current === null) {
      seenChatIdsRef.current = new Set(chats.map((c) => c.id));
      return;
    }
    const unseenIncoming = chats.filter(
      (c) => !seenChatIdsRef.current!.has(c.id) && c.senderId !== student.id
    );
    chats.forEach((c) => seenChatIdsRef.current!.add(c.id));

    if (unseenIncoming.length > 0 && activeTab !== 'chat') {
      const latest = unseenIncoming[unseenIncoming.length - 1];
      setUnreadChatCount((cnt) => cnt + unseenIncoming.length);
      setIncomingChatAlert(latest);
      if (chatAlertTimerRef.current) clearTimeout(chatAlertTimerRef.current);
      chatAlertTimerRef.current = setTimeout(() => {
        setIncomingChatAlert(null);
      }, 6000);
    }
  }, [chats, activeTab, student.id]);

  const focusCurrentProvince = () => {
    if (!mapScrollRef.current || !currentProvince) return;
    const container = mapScrollRef.current;
    const targetX = (currentProvince.x / 100) * container.scrollWidth - container.clientWidth / 2;
    const targetY = (currentProvince.y / 100) * container.scrollHeight - container.clientHeight / 2;
    container.scrollTo({
      left: Math.max(0, targetX),
      top: Math.max(0, targetY),
      behavior: 'smooth',
    });
  };

  useEffect(() => {
    return () => {
      if (flightTimerRef.current) clearTimeout(flightTimerRef.current);
      if (chatAlertTimerRef.current) clearTimeout(chatAlertTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (activeTab === 'map' && zoom > 1) {
      focusCurrentProvince();
    }
  }, [zoom, currentOrder]);

  const handleTapProvince = (prov: ProvinceProfile) => {
    const lockState = prov.lockStatus || 'sequential';
    if (lockState === 'locked') {
      playLockedSound();
      setBannerToast(`Provinsi ${prov.name} sedang dikunci oleh Guru.`);
      setTimeout(() => setBannerToast(null), 2600);
      return;
    }
    if (lockState === 'sequential' && prov.order > student.unlockedProvinceOrder) {
      playLockedSound();
      setBannerToast(`Selesaikan provinsi sebelumnya terlebih dahulu untuk membuka ${prov.name}!`);
      setTimeout(() => setBannerToast(null), 2600);
      return;
    }
    playMapPinSound();
    setSelectedProvince(prov);
    setModalMode('study');
    setShowModalDoc(true);
    setGuideTopic('intro');
    setQuizIndex(0);
    setSelectedAnswers([]);
    setQuizOutcome(null);
  };

  const handleStartQuiz = () => {
    if (!selectedProvince) return;
    if (attemptedSet.has(selectedProvince.id)) {
      playLockedSound();
      setBannerToast(`Kuis ${selectedProvince.name} sudah dikerjakan dan tidak dapat diulang.`);
      setTimeout(() => setBannerToast(null), 2800);
      return;
    }
    if (activeQuizzes.length === 0) {
      playLockedSound();
      setBannerToast('Belum ada soal kuis untuk provinsi ini.');
      setTimeout(() => setBannerToast(null), 2500);
      return;
    }
    playQuizStartSound();
    setQuizIndex(0);
    setSelectedAnswers(new Array(activeQuizzes.length).fill(-1));
    setQuizStartTime(Date.now());
    setQuizElapsed(0);
    setModalMode('quiz');
  };

  const handleSelectOption = (optIndex: number) => {
    playSelectOptionSound();
    setSelectedAnswers((prev) => {
      const next = [...prev];
      next[quizIndex] = optIndex;
      return next;
    });
  };

  const handleSubmitQuiz = async () => {
    if (!selectedProvince || submittingQuiz) return;
    playTapSound();
    setSubmittingQuiz(true);
    try {
      const elapsed = Math.max(1, Math.floor((Date.now() - quizStartTime) / 1000));
      const res = await fetch('/api/student/submit-quiz', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          provinceId: selectedProvince.id,
          answers: selectedAnswers,
          elapsedSeconds: elapsed,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        playErrorSound();
        setBannerToast(data.error || 'Gagal mengirim jawaban kuis.');
        setTimeout(() => setBannerToast(null), 3000);
        return;
      }

      pendingFlightFromRef.current = selectedProvince;
      setQuizOutcome({
        allCorrect: data.allCorrect,
        correctCount: data.correctCount,
        totalQuestions: data.totalQuestions,
        earnedScore: data.earnedScore,
        perfectBonus: data.perfectBonus || 0,
        speedBonus: data.speedBonus || 0,
        results: data.results,
      });
      onUpdateStudent(data.student);
      setModalMode('result');

      if (data.allCorrect) {
        if (selectedProvince.order === 38) {
          playVictoryFanfare();
        } else {
          playSuccessChime();
        }
      } else {
        playTravelStepSound();
      }
    } finally {
      setSubmittingQuiz(false);
    }
  };

  const triggerFlightAnimation = (fromProv: ProvinceProfile, toProv: ProvinceProfile) => {
    if (!fromProv || !toProv || fromProv.id === toProv.id) return;
    if (flightTimerRef.current) clearTimeout(flightTimerRef.current);
    setActiveFlight({ id: Date.now(), from: fromProv, to: toProv });
    flightTimerRef.current = setTimeout(() => {
      setActiveFlight(null);
    }, 2200);
  };

  const handleSendChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;
    playChatPopSound();
    onSendChat(chatInput.trim());
    setChatInput('');
  };

  const eligibleForCertificate =
    Boolean(student.finishedAt) || student.totalScore >= settings.certificateMinScore;

  // Curved SVG flight routes connecting provinces across the archipelago
  const fullCurvedRouteD = useMemo(
    () => buildCurvedRouteD(sortedProvinces),
    [sortedProvinces]
  );

  const completedCurvedRouteD = useMemo(() => {
    const unlocked = Math.min(38, student.unlockedProvinceOrder);
    const clearedProvs = sortedProvinces.filter((p) => p.order <= unlocked);
    return buildCurvedRouteD(clearedProvs);
  }, [sortedProvinces, student.unlockedProvinceOrder]);

  const ambientHop = useMemo(() => {
    if (sortedProvinces.length < 2 || student.finishedAt) return null;
    const prev = sortedProvinces.find((p) => p.order === Math.max(1, currentOrder - 1));
    if (!prev || !currentProvince || prev.id === currentProvince.id) return null;
    return {
      from: prev,
      to: currentProvince,
      d: buildFlightArcD(prev, currentProvince),
      sample: sampleFlightArc(prev, currentProvince, 18),
    };
  }, [sortedProvinces, currentOrder, currentProvince, student.finishedAt]);

  const hoverPreviewArc = useMemo(() => {
    if (!hoveredProvince || !currentProvince || hoveredProvince.id === currentProvince.id) return null;
    return {
      d: buildFlightArcD(currentProvince, hoveredProvince),
      sample: sampleFlightArc(currentProvince, hoveredProvince, 16),
    };
  }, [hoveredProvince, currentProvince]);

  const activeFlightGeometry = useMemo(() => {
    if (!activeFlight) return null;
    return {
      id: activeFlight.id,
      from: activeFlight.from,
      to: activeFlight.to,
      d: buildFlightArcD(activeFlight.from, activeFlight.to),
      pinSample: sampleFlightArc(activeFlight.from, activeFlight.to, 22),
      avatarSample: sampleFlightArc(activeFlight.from, activeFlight.to, 22, -5.5),
    };
  }, [activeFlight]);

  return (
    <div className="min-h-screen bg-[#FDF6E9] text-[#2B1810] flex flex-col pb-20">
      {/* Compact Sticky Top Bar (<= 54px for mobile 15% cap) */}
      <header className="sticky top-0 z-30 surface-wood-header px-3 md:px-6 h-14 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <StudentAvatarBadge
            name={student.name}
            avatarUrl={student.avatarUrl}
            size="sm"
            ringColor="border-[#FBBF24]"
          />
          <div className="min-w-0">
            <div className="font-display font-bold text-sm md:text-base text-[#FFFDF8] truncate">
              {student.name}
            </div>
            <div className="text-[11px] font-semibold text-[#F4E4C9] truncate tabular-nums">
              {student.finishedAt
                ? 'Tamat 38/38 Provinsi'
                : `Provinsi ${currentOrder}/38 · ${currentProvince?.name || ''}`}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <AudioToggleBar compact />
          <div className="bg-[#321D0F] border border-[#8B5A33] rounded-xl px-2.5 py-1 text-xs font-bold text-[#FBBF24] tabular-nums">
            {student.totalScore} XP
          </div>
          <button
            type="button"
            onClick={onLogout}
            aria-label="Keluar"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-[#3A2213] hover:bg-[#5B361D] text-[#FFFDF8] flex items-center justify-center cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Toast Notification */}
      {bannerToast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 max-w-md w-[92%] bg-[#4A2E1B] text-[#FFFDF8] border-2 border-[#FBBF24] rounded-2xl px-4 py-3 text-sm font-semibold shadow-xl text-center">
          {bannerToast}
        </div>
      )}

      {/* Incoming Real-Time Chat Notification */}
      {incomingChatAlert && activeTab !== 'chat' && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 right-3 md:right-6 z-40 max-w-sm w-[92%] surface-card rounded-2xl p-3 bg-[#FFF8E6] border-2 border-[#FBBF24] shadow-2xl flex items-start gap-3"
        >
          <div className="w-9 h-9 rounded-xl bg-[#4A2E1B] text-[#FBBF24] flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4 animate-bounce" />
          </div>
          <div
            className="flex-1 min-w-0 cursor-pointer"
            onClick={() => {
              playTapSound();
              setActiveTab('chat');
              setUnreadChatCount(0);
              setIncomingChatAlert(null);
            }}
          >
            <div className="text-[11px] font-extrabold text-[#6F4528] flex items-center gap-1.5">
              <span>Obrolan Masuk</span>
              <span>·</span>
              <span className="truncate text-[#2B1810]">
                {incomingChatAlert.senderName}
                {incomingChatAlert.senderRole === 'teacher' ? ' (Guru)' : ''}
              </span>
            </div>
            <p className="text-xs font-bold text-[#1E1008] line-clamp-2 mt-0.5">
              “{incomingChatAlert.text}”
            </p>
            <div className="text-[11px] font-extrabold text-[#1F9B54] mt-1">
              Ketuk untuk buka obrolan →
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIncomingChatAlert(null)}
            aria-label="Tutup notifikasi chat"
            className="w-7 h-7 rounded-lg bg-[#EAD3AD] hover:bg-[#DFC092] text-[#2B1810] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* MAIN VIEWPORT */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 md:px-6 py-4">
        {activeTab === 'map' && (
          <div className="space-y-4">
            {/* Compact Mission Strip */}
            {(() => {
              const activeGuide = currentProvince
                ? resolveProvinceGuide(currentProvince, studentFirstName)
                : null;
              return (
                <div className="surface-card rounded-2xl p-3.5 md:p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {activeGuide ? (
                      <ProvinceGuideAvatar
                        name={activeGuide.name}
                        avatarUrl={activeGuide.avatarUrl}
                        size="sm"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-2xl bg-[#FBBF24] border-2 border-[#4A2E1B] flex items-center justify-center text-xl shrink-0 shadow-[0_3px_0_#A56704]">
                        {currentProvince?.iconEmoji || '🧭'}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-[#6F4528] flex flex-wrap items-center gap-1.5">
                        <span>
                          {student.finishedAt
                            ? 'Misi Nusantara Selesai!'
                            : `Tujuan Aktif (${currentOrder}/38)`}
                        </span>
                        {activeGuide && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#1F9B54] truncate">
                              Pemandu: {activeGuide.name}
                            </span>
                          </>
                        )}
                      </div>
                      <div className="font-display text-base md:text-lg font-bold text-[#2B1810] truncate">
                        {currentProvince?.name} — Ibu Kota {currentProvince?.capital}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {currentProvince && (
                      <button
                        type="button"
                        onClick={() => handleTapProvince(currentProvince)}
                        className="btn-tactile btn-emerald px-4 py-2 text-sm min-h-[44px]"
                      >
                        <BookOpen className="w-4 h-4" />
                        <span>Temui Pemandu & Belajar</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* Interactive Map Board Container */}
            <div className="surface-parchment rounded-3xl p-2.5 md:p-4 relative">
              {/* Map Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-1">
                <div className="text-xs font-bold text-[#4A2E1B] flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[#6F4528]" />
                  <span>Peta NKRI Sabang – Merauke</span>
                  <span className="hidden sm:inline text-[#6F4528]">
                    · Tap ikon provinsi untuk belajar & jawab kuis
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setZoom((z) => Math.max(1, Number((z - 0.5).toFixed(1))));
                    }}
                    className="btn-tactile btn-cream px-2.5 py-1.5 text-xs min-h-[38px]"
                    aria-label="Perkecil peta"
                  >
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="font-mono text-xs font-bold px-2 tabular-nums text-[#3A2213]">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setZoom((z) => Math.min(2.5, Number((z + 0.5).toFixed(1))));
                    }}
                    className="btn-tactile btn-cream px-2.5 py-1.5 text-xs min-h-[38px]"
                    aria-label="Perbesar peta"
                  >
                    <ZoomIn className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTravelStepSound();
                      setZoom(1.8);
                      const prevProv = sortedProvinces.find((p) => p.order === Math.max(1, currentOrder - 1));
                      if (prevProv && currentProvince && prevProv.id !== currentProvince.id) {
                        setTimeout(() => triggerFlightAnimation(prevProv, currentProvince), 120);
                      }
                      setTimeout(focusCurrentProvince, 80);
                    }}
                    className="btn-tactile btn-coffee px-3 py-1.5 text-xs min-h-[38px]"
                  >
                    Fokus Posisiku
                  </button>
                </div>
              </div>

              {/* Scrollable / Zoomable Indonesia Map Canvas */}
              <div
                ref={mapScrollRef}
                className="w-full overflow-auto rounded-2xl border-2 border-[#D9B785] bg-[#FAF0DD] max-h-[65vh] md:max-h-[70vh]"
              >
                <div
                  className="relative mx-auto select-none transition-all duration-200"
                  style={{
                    width: `${zoom * 100}%`,
                    minWidth: '720px',
                    aspectRatio: '16 / 10',
                  }}
                >
                  {/* Reference Indonesia Map Background cropped neatly around the archipelago */}
                  <img
                    src="/assets/aistudio/image_c7b8a240.png"
                    alt="Peta NKRI Si Bolang"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover object-center pointer-events-none"
                  />

                  {/* Interactive Curved SVG Flight Path Layer */}
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    <defs>
                      <linearGradient id="completedFlightGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#1F9B54" />
                        <stop offset="55%" stopColor="#2EBD6B" />
                        <stop offset="100%" stopColor="#FBBF24" />
                      </linearGradient>
                      <linearGradient id="activeFlightGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#FBBF24" />
                        <stop offset="50%" stopColor="#FFFDF8" />
                        <stop offset="100%" stopColor="#2EBD6B" />
                      </linearGradient>
                    </defs>

                    {/* Base planned route across 38 provinces */}
                    {fullCurvedRouteD && (
                      <path
                        d={fullCurvedRouteD}
                        fill="none"
                        stroke="#6F4528"
                        strokeOpacity="0.28"
                        strokeWidth="0.4"
                        strokeDasharray="1.1 1.1"
                        strokeLinecap="round"
                      />
                    )}

                    {/* Completed curved route + flowing particle stream */}
                    {completedCurvedRouteD && (
                      <>
                        <path
                          d={completedCurvedRouteD}
                          fill="none"
                          stroke="#136B37"
                          strokeOpacity="0.24"
                          strokeWidth="1.05"
                          strokeLinecap="round"
                        />
                        <path
                          d={completedCurvedRouteD}
                          fill="none"
                          stroke="url(#completedFlightGrad)"
                          strokeOpacity="0.92"
                          strokeWidth="0.58"
                          strokeLinecap="round"
                        />
                        <path
                          d={completedCurvedRouteD}
                          fill="none"
                          stroke="#FFFDF8"
                          strokeOpacity="0.7"
                          strokeWidth="0.32"
                          strokeDasharray="0.9 2.3"
                          strokeLinecap="round"
                          className="flight-path-stream"
                        />
                      </>
                    )}

                    {/* Ambient scout flight arc leading into active destination */}
                    {ambientHop && !activeFlightGeometry && (
                      <path
                        d={ambientHop.d}
                        fill="none"
                        stroke="#F59E0B"
                        strokeOpacity="0.55"
                        strokeWidth="0.55"
                        strokeDasharray="1.2 1.2"
                        strokeLinecap="round"
                        className="flight-path-stream"
                      />
                    )}

                    {/* Hover interactive preview flight arc */}
                    {hoverPreviewArc && !activeFlightGeometry && (
                      <motion.path
                        key={`hover-${hoveredProvince?.id}`}
                        d={hoverPreviewArc.d}
                        fill="none"
                        stroke="#0284C7"
                        strokeOpacity="0.8"
                        strokeWidth="0.6"
                        strokeDasharray="1.3 1.1"
                        strokeLinecap="round"
                        initial={{ pathLength: 0, opacity: 0 }}
                        animate={{ pathLength: 1, opacity: 0.85 }}
                        transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      />
                    )}

                    {/* Active Flight Path Burst when traveling between provinces */}
                    {activeFlightGeometry && (
                      <g key={activeFlightGeometry.id}>
                        <motion.path
                          d={activeFlightGeometry.d}
                          fill="none"
                          stroke="#FBBF24"
                          strokeOpacity="0.35"
                          strokeWidth="2.1"
                          strokeLinecap="round"
                          initial={{ pathLength: 0, opacity: 0.9 }}
                          animate={{ pathLength: 1, opacity: [0.9, 0.9, 0] }}
                          transition={{ duration: 1.9, times: [0, 0.72, 1], ease: [0.16, 1, 0.3, 1] }}
                        />
                        <motion.path
                          d={activeFlightGeometry.d}
                          fill="none"
                          stroke="url(#activeFlightGrad)"
                          strokeWidth="0.85"
                          strokeLinecap="round"
                          initial={{ pathLength: 0, opacity: 1 }}
                          animate={{ pathLength: 1, opacity: [1, 1, 0.1] }}
                          transition={{ duration: 1.9, times: [0, 0.75, 1], ease: [0.16, 1, 0.3, 1] }}
                        />
                      </g>
                    )}
                  </svg>

                  {/* Ambient Scout Travel Particle along active hop */}
                  {ambientHop && !activeFlightGeometry && (
                    <motion.div
                      key={`ambient-${ambientHop.from.id}-${ambientHop.to.id}`}
                      animate={{
                        left: ambientHop.sample.xs,
                        top: ambientHop.sample.ys,
                        opacity: [0, 0.95, 0.95, 0],
                        scale: [0.6, 1.1, 1, 0.5],
                      }}
                      transition={{
                        duration: 2.6,
                        repeat: Infinity,
                        repeatDelay: 0.6,
                        ease: 'easeInOut',
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-15 pointer-events-none"
                    >
                      <div className="w-2.5 h-2.5 rounded-full bg-[#FBBF24] border border-[#2B1810] shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
                    </motion.div>
                  )}

                  {/* Hover Preview Particle */}
                  {hoverPreviewArc && !activeFlightGeometry && (
                    <motion.div
                      key={`hover-dot-${hoveredProvince?.id}`}
                      animate={{
                        left: hoverPreviewArc.sample.xs,
                        top: hoverPreviewArc.sample.ys,
                        opacity: [0, 1, 0.9, 0],
                      }}
                      transition={{
                        duration: 1.2,
                        repeat: Infinity,
                        ease: 'easeInOut',
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-15 pointer-events-none"
                    >
                      <div className="w-2.5 h-2.5 rounded-full bg-[#38BDF8] border border-white shadow-[0_0_8px_rgba(2,132,199,0.9)]" />
                    </motion.div>
                  )}

                  {/* Active Flight Particles, Paper Plane & Destination Ripple */}
                  {activeFlightGeometry && (
                    <>
                      {[0, 1, 2, 3, 4, 5].map((particleIdx) => (
                        <motion.div
                          key={`flight-p-${activeFlightGeometry.id}-${particleIdx}`}
                          initial={{
                            left: activeFlightGeometry.pinSample.xs[0],
                            top: activeFlightGeometry.pinSample.ys[0],
                            opacity: 0,
                            scale: 0.3,
                          }}
                          animate={{
                            left: activeFlightGeometry.pinSample.xs,
                            top: activeFlightGeometry.pinSample.ys,
                            opacity: [0, 1, 1, 0],
                            scale: [0.4, 1.25 - particleIdx * 0.12, 0.9, 0.2],
                          }}
                          transition={{
                            duration: 1.25,
                            delay: particleIdx * 0.065,
                            ease: [0.16, 1, 0.3, 1],
                          }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 z-25 pointer-events-none"
                        >
                          <div
                            className={`rounded-full shadow-[0_0_10px_rgba(251,191,36,0.9)] ${
                              particleIdx % 2 === 0
                                ? 'w-3 h-3 bg-[#FBBF24] border border-white'
                                : 'w-2 h-2 bg-[#2EBD6B] border border-[#FFFDF8]'
                            }`}
                          />
                        </motion.div>
                      ))}

                      {/* Gliding Explorer Plane along the curved flight arc */}
                      <motion.div
                        key={`flight-plane-${activeFlightGeometry.id}`}
                        initial={{
                          left: activeFlightGeometry.pinSample.xs[0],
                          top: activeFlightGeometry.pinSample.ys[0],
                          rotate: activeFlightGeometry.pinSample.angles[0],
                          opacity: 0,
                          scale: 0.7,
                        }}
                        animate={{
                          left: activeFlightGeometry.pinSample.xs,
                          top: activeFlightGeometry.pinSample.ys,
                          rotate: activeFlightGeometry.pinSample.angles,
                          opacity: [0, 1, 1, 0],
                          scale: [0.75, 1.2, 1.1, 0.6],
                        }}
                        transition={{
                          duration: 1.3,
                          ease: [0.16, 1, 0.3, 1],
                        }}
                        className="absolute -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none"
                      >
                        <div className="w-8 h-8 rounded-full bg-[#4A2E1B] border-2 border-[#FBBF24] text-[#FBBF24] flex items-center justify-center shadow-[0_4px_12px_rgba(43,24,16,0.45)]">
                          <Plane className="w-4 h-4 rotate-45" />
                        </div>
                      </motion.div>

                      {/* Destination Landing Shockwave Ripples */}
                      {[0, 0.22].map((rippleDelay, rIdx) => (
                        <motion.div
                          key={`ripple-${activeFlightGeometry.id}-${rIdx}`}
                          style={{
                            left: `${activeFlightGeometry.to.x}%`,
                            top: `${activeFlightGeometry.to.y}%`,
                          }}
                          initial={{ scale: 0.4, opacity: 0 }}
                          animate={{ scale: [0.5, 2.3], opacity: [0, 0.85, 0] }}
                          transition={{
                            duration: 0.9,
                            delay: 1.05 + rippleDelay,
                            ease: 'easeOut',
                          }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 w-12 h-12 rounded-full border-2 border-[#FBBF24] bg-[#FBBF24]/20 z-25 pointer-events-none"
                        />
                      ))}
                    </>
                  )}

                  {/* 38 Province Interactive Markers */}
                  {sortedProvinces.map((prov) => {
                    const lockState = prov.lockStatus || 'sequential';
                    const isAttempted = attemptedSet.has(prov.id);
                    const isTeacherLocked = lockState === 'locked';
                    const isTeacherOpen = lockState === 'open';
                    const isSeqLocked = lockState === 'sequential' && prov.order > student.unlockedProvinceOrder;
                    const isLocked = isTeacherLocked || isSeqLocked;
                    const isCurrent = prov.order === currentOrder && !student.finishedAt;

                    return (
                      <button
                        key={prov.id}
                        type="button"
                        onClick={() => handleTapProvince(prov)}
                        onMouseEnter={() => {
                          if (!isLocked) setHoveredProvince(prov);
                        }}
                        onMouseLeave={() => {
                          setHoveredProvince((prev) => (prev?.id === prov.id ? null : prev));
                        }}
                        title={`${prov.order}. ${prov.name} (${prov.capital})${
                          isTeacherLocked ? ' — Dikunci Guru' : isTeacherOpen ? ' — Dibuka Guru' : ''
                        }`}
                        style={{ left: `${prov.x}%`, top: `${prov.y}%` }}
                        className={`group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center cursor-pointer focus:outline-none ${
                          isCurrent ? 'z-20' : 'z-10'
                        }`}
                      >
                        <div
                          className={`relative w-9 h-9 md:w-10 md:h-10 rounded-full flex items-center justify-center border-2 transition-transform duration-150 group-hover:scale-110 ${
                            isTeacherLocked
                              ? 'bg-[#FDE8E8] border-[#C62828] text-[#991B1B] opacity-85 shadow-[0_2px_0_#991B1B]'
                              : isCurrent
                                ? 'bg-[#FBBF24] border-[#2B1810] shadow-[0_4px_0_#A56704,0_0_0_5px_rgba(251,191,36,0.4)] animate-bounce'
                                : isAttempted
                                  ? 'bg-[#2EBD6B] border-[#136B37] text-white shadow-[0_3px_0_#136B37]'
                                  : isTeacherOpen
                                    ? 'bg-[#E0F2FE] border-[#0284C7] text-[#0369A1] shadow-[0_3px_0_#0369A1]'
                                    : 'bg-[#FAF0DD] border-[#B47E50] text-[#6F4528] opacity-85 shadow-[0_2px_0_#8B5A33]'
                          }`}
                        >
                          {prov.iconImage ? (
                            <img
                              src={prov.iconImage}
                              alt={prov.name}
                              referrerPolicy="no-referrer"
                              className="w-6 h-6 rounded-full object-cover"
                            />
                          ) : (
                            <span className="text-sm md:text-base leading-none">{prov.iconEmoji}</span>
                          )}

                          {/* Order / Status Badge */}
                          <span
                            className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full text-[9px] font-mono font-bold flex items-center justify-center border border-[#F4E4C9] ${
                              isTeacherLocked
                                ? 'bg-[#991B1B] text-white'
                                : isTeacherOpen && !isAttempted
                                  ? 'bg-[#0284C7] text-white'
                                  : 'bg-[#3A2213] text-[#FFFDF8]'
                            }`}
                          >
                            {isTeacherLocked ? (
                              <Lock className="w-2.5 h-2.5" />
                            ) : isAttempted && !isCurrent ? (
                              '✓'
                            ) : isTeacherOpen ? (
                              <Unlock className="w-2.5 h-2.5" />
                            ) : isLocked ? (
                              <Lock className="w-2.5 h-2.5" />
                            ) : (
                              prov.order
                            )}
                          </span>
                        </div>

                        <span
                          className={`mt-0.5 px-1.5 py-0.5 rounded-md text-[9px] md:text-[10px] font-bold whitespace-nowrap shadow-sm ${
                            isCurrent
                              ? 'bg-[#2B1810] text-[#FBBF24]'
                              : isTeacherLocked
                                ? 'bg-[#991B1B] text-white opacity-0 group-hover:opacity-100 transition-opacity'
                                : 'bg-[#FFFDF8]/90 text-[#2B1810] opacity-0 group-hover:opacity-100 transition-opacity'
                          }`}
                        >
                          {prov.name}
                          {isTeacherLocked ? ' (Dikunci)' : ''}
                        </span>
                      </button>
                    );
                  })}

                  {/* Other Online Classmates (Real-time Multiplayer Avatars) */}
                  {presence
                    .filter((p) => p.studentId !== student.id && p.online)
                    .map((peer, idx) => {
                      const peerProv =
                        sortedProvinces.find(
                          (pr) => pr.order === Math.min(38, Math.max(1, peer.currentProvinceOrder))
                        ) || sortedProvinces[0];
                      const offset = ((idx % 3) - 1) * 1.4;
                      return (
                        <motion.div
                          key={peer.studentId}
                          animate={{
                            left: `${peerProv.x + offset}%`,
                            top: `${Math.max(5, peerProv.y - 4.5)}%`,
                          }}
                          transition={{ type: 'spring', stiffness: 120, damping: 16 }}
                          className="absolute -translate-x-1/2 -translate-y-1/2 z-25 pointer-events-none flex flex-col items-center"
                        >
                          <StudentAvatarBadge
                            name={peer.name}
                            avatarUrl={peer.avatarUrl}
                            size="xs"
                            ringColor="border-[#0284C7]"
                          />
                          <span className="bg-[#0284C7] text-white text-[9px] font-bold px-1.5 rounded-full whitespace-nowrap shadow">
                            {peer.name.split(' ')[0]}
                          </span>
                        </motion.div>
                      );
                    })}

                  {/* Current Student Animated Explorer Avatar (follows curved flight arc when traveling!) */}
                  {currentProvince && (
                    <motion.div
                      key={activeFlightGeometry ? `avatar-flight-${activeFlightGeometry.id}` : 'avatar-idle'}
                      animate={
                        activeFlightGeometry
                          ? {
                              left: activeFlightGeometry.avatarSample.xs,
                              top: activeFlightGeometry.avatarSample.ys,
                              scale: [1, 1.18, 1],
                            }
                          : {
                              left: `${currentProvince.x}%`,
                              top: `${Math.max(6, currentProvince.y - 5.5)}%`,
                              scale: 1,
                            }
                      }
                      transition={
                        activeFlightGeometry
                          ? { duration: 1.35, ease: [0.16, 1, 0.3, 1] }
                          : { type: 'spring', stiffness: 110, damping: 14 }
                      }
                      className="absolute -translate-x-1/2 -translate-y-1/2 z-30 pointer-events-none flex flex-col items-center"
                    >
                      <div className="p-0.5 rounded-full bg-[#FBBF24] shadow-[0_4px_12px_rgba(43,24,16,0.4)]">
                        <StudentAvatarBadge
                          name={student.name}
                          avatarUrl={student.avatarUrl}
                          size="sm"
                          ringColor="border-[#2B1810]"
                        />
                      </div>
                      <span className="mt-0.5 bg-[#4A2E1B] text-[#FBBF24] text-[10px] font-display font-bold px-2 py-0.5 rounded-full border border-[#FBBF24] shadow whitespace-nowrap">
                        Kamu
                      </span>
                    </motion.div>
                  )}
                </div>
              </div>

              {/* Legend */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#4A2E1B] px-1">
                <div className="flex flex-wrap items-center gap-3 md:gap-4">
                  <span className="flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded-full bg-[#FBBF24] border border-[#2B1810] inline-block" />
                    Posisi Aktif
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded-full bg-[#2EBD6B] border border-[#136B37] inline-block" />
                    Sudah Dijawab
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded-full bg-[#E0F2FE] border border-[#0284C7] inline-block" />
                    Dibuka Guru
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded-full bg-[#FAF0DD] border border-[#B47E50] inline-block" />
                    Terkunci
                  </span>
                </div>
                <span className="font-mono tabular-nums">
                  {Math.min(38, attemptedSet.size || student.quizzesCompleted)} / 38 Provinsi · {unlockedIslandCount}/7 Lencana Pulau
                </span>
              </div>
            </div>

            {/* Papan Tayangan Materi Pelengkap dari Guru (Tampil Langsung di Gameboard Siswa) */}
            <section className="surface-parchment rounded-3xl p-4 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-2xl bg-[#4A2E1B] text-[#FBBF24] flex items-center justify-center shrink-0">
                    <FileText className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-lg md:text-xl font-bold text-[#2B1810]">
                      Materi Pelengkap dari Guru
                    </h2>
                    <p className="text-xs font-semibold text-[#5B3E2B]">
                      Berkas PDF/DOC dan gambar budaya provinsi yang diunggah guru ditayangkan langsung di sini untuk dipelajari sebelum kuis.
                    </p>
                  </div>
                </div>
                {provincesWithDocs.length > 0 && (
                  <span className="text-xs font-bold text-[#1F9B54] bg-[#E8F8EE] border border-[#1F9B54] px-3 py-1 rounded-xl">
                    {provincesWithDocs.length} Dokumen Tayang
                  </span>
                )}
              </div>

              {provincesWithDocs.length > 0 && activeBoardDocProv?.studyDocumentUrl ? (
                <div className="space-y-3">
                  {provincesWithDocs.length > 1 && (
                    <div className="flex items-center gap-2 overflow-x-auto pb-1">
                      {provincesWithDocs.map((docProv) => {
                        const isActive = docProv.id === activeBoardDocProv.id;
                        return (
                          <button
                            key={docProv.id}
                            type="button"
                            onClick={() => {
                              playTapSound();
                              setBoardDocProvId(docProv.id);
                              setShowBoardDoc(true);
                            }}
                            className={`px-3 py-2 rounded-xl border-2 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition-all ${
                              isActive
                                ? 'bg-[#FBBF24] border-[#2B1810] text-[#1E1008] shadow-[0_3px_0_#A56704]'
                                : 'bg-white border-[#DFC092] text-[#2B1810] hover:bg-[#FAF0DD]'
                            }`}
                          >
                            <span>{docProv.iconEmoji}</span>
                            <span>
                              #{docProv.order} {docProv.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {showBoardDoc ? (
                    <InlineDocumentViewer
                      url={activeBoardDocProv.studyDocumentUrl}
                      fileName={activeBoardDocProv.studyDocumentName}
                      token={token}
                      provinceName={`#${activeBoardDocProv.order} ${activeBoardDocProv.name}`}
                      compact
                      onClose={() => {
                        playTapSound();
                        setShowBoardDoc(false);
                      }}
                    />
                  ) : (
                    <div className="surface-card rounded-2xl p-3.5 bg-[#FFFDF8] flex flex-wrap items-center justify-between gap-3">
                      <div className="text-xs md:text-sm font-bold text-[#2B1810]">
                        Materi <span className="text-[#6F4528]">{activeBoardDocProv.studyDocumentName || activeBoardDocProv.name}</span> sedang disembunyikan.
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setShowBoardDoc(true);
                        }}
                        className="btn-tactile btn-emerald px-4 py-2 text-xs min-h-[38px]"
                      >
                        <BookOpen className="w-4 h-4" />
                        <span>Lihat Materi PDF</span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="surface-card rounded-2xl p-4 text-sm font-semibold text-[#4A2E1B] flex flex-wrap items-center justify-between gap-3">
                  <span>
                    Guru belum melampirkan berkas PDF/DOC pada provinsi manapun. Klik tombol{' '}
                    <strong className="text-[#2B1810]">Buka Provinsi Ini</strong> di atas atau tap ikon provinsi di peta untuk membaca materi lengkap {currentProvince?.name}.
                  </span>
                </div>
              )}

              {/* Galeri Gambar Budaya Provinsi Aktif (jika guru sudah mengunggah foto) */}
              {currentProvince &&
                [
                  { label: 'Peta / Ikon Provinsi', img: currentProvince.provinceImage },
                  { label: `Ibu Kota ${currentProvince.capital}`, img: currentProvince.capitalImage },
                  { label: currentProvince.traditionalHouse, img: currentProvince.traditionalHouseImage },
                  { label: currentProvince.traditionalClothes, img: currentProvince.traditionalClothesImage },
                  { label: currentProvince.traditionalWeapon, img: currentProvince.traditionalWeaponImage },
                  { label: currentProvince.traditionalFood, img: currentProvince.traditionalFoodImage },
                  { label: currentProvince.traditionalDance, img: currentProvince.traditionalDanceImage },
                ].some((x) => Boolean(x.img)) && (
                  <div className="pt-2 border-t border-[#E8D0A9] space-y-2.5">
                    <div className="text-xs font-extrabold text-[#4A2E1B]">
                      Galeri Foto Budaya · {currentProvince.name}
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                      {[
                        { label: 'Peta Provinsi', img: currentProvince.provinceImage },
                        { label: currentProvince.capital, img: currentProvince.capitalImage },
                        { label: currentProvince.traditionalHouse, img: currentProvince.traditionalHouseImage },
                        { label: currentProvince.traditionalClothes, img: currentProvince.traditionalClothesImage },
                        { label: currentProvince.traditionalWeapon, img: currentProvince.traditionalWeaponImage },
                        { label: currentProvince.traditionalFood, img: currentProvince.traditionalFoodImage },
                        { label: currentProvince.traditionalDance, img: currentProvince.traditionalDanceImage },
                      ]
                        .filter((item) => Boolean(item.img))
                        .map((item, idx) => (
                          <div key={idx} className="surface-card rounded-xl p-2 bg-white">
                            <img
                              src={item.img}
                              alt={item.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-24 object-cover rounded-lg"
                            />
                            <div className="text-[11px] font-bold text-[#2B1810] mt-1.5 text-center truncate">
                              {item.label}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}
            </section>
          </div>
        )}

        {/* TAB 2: PASPOR NUSANTARA, LENCANA PULAU & KOLEKSI OLEH-OLEH */}
        {activeTab === 'passport' && (
          <div className="space-y-5">
            {/* Explorer Passport Book Header */}
            <div className="surface-parchment rounded-3xl p-5 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <StudentAvatarBadge
                    name={student.name}
                    avatarUrl={student.avatarUrl}
                    size="lg"
                    ringColor="border-[#FBBF24]"
                  />
                  <div>
                    <div className="text-xs font-extrabold text-[#6F4528]">
                      Paspor Penjelajah Nusantara · NISN {student.nisn}
                    </div>
                    <h2 className="font-display text-xl md:text-2xl font-bold text-[#2B1810]">
                      Paspor Budaya {student.name}
                    </h2>
                    <p className="text-xs md:text-sm font-semibold text-[#5B3E2B]">
                      Selesaikan seluruh provinsi di sebuah pulau untuk meraih Lencana Pulau serta mengoleksi gambar budaya dan oleh-oleh daerah!
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 surface-card rounded-2xl p-3 text-center">
                  <div className="px-2">
                    <div className="text-[11px] font-bold text-[#6F4528]">Stempel</div>
                    <div className="font-display text-lg font-bold text-[#2B1810] tabular-nums">
                      {attemptedSet.size}/38
                    </div>
                  </div>
                  <div className="px-2 sm:border-l border-[#E8D0A9]">
                    <div className="text-[11px] font-bold text-[#6F4528]">Sahabat Daerah</div>
                    <div className="font-display text-lg font-bold text-[#6F4528] tabular-nums">
                      {attemptedSet.size}/38
                    </div>
                  </div>
                  <div className="px-2 sm:border-x border-[#E8D0A9]">
                    <div className="text-[11px] font-bold text-[#6F4528]">Lencana Pulau</div>
                    <div className="font-display text-lg font-bold text-[#1F9B54] tabular-nums">
                      {unlockedIslandCount}/7
                    </div>
                  </div>
                  <div className="px-2">
                    <div className="text-[11px] font-bold text-[#6F4528]">Total XP</div>
                    <div className="font-display text-lg font-bold text-[#9A5B04] tabular-nums">
                      {student.totalScore}
                    </div>
                  </div>
                </div>
              </div>

              {/* 7 Island Badges Selector */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-extrabold text-[#4A2E1B]">
                    Lencana Pulau Nusantara (Ketuk pulau untuk lihat gambar & oleh-olehnya)
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setPassportIslandFilter('ALL');
                    }}
                    className={`px-3 py-1 rounded-xl text-xs font-bold border cursor-pointer ${
                      passportIslandFilter === 'ALL'
                        ? 'bg-[#4A2E1B] text-[#FFFDF8] border-[#24130A]'
                        : 'bg-white text-[#2B1810] border-[#DFC092]'
                    }`}
                  >
                    Semua Pulau (38)
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {islandBadges.map((badge) => {
                    const selected = passportIslandFilter === badge.id;
                    return (
                      <button
                        key={badge.id}
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setPassportIslandFilter(badge.id);
                        }}
                        className={`rounded-2xl p-3 border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                          badge.unlocked
                            ? selected
                              ? 'bg-[#FBBF24] border-[#2B1810] text-[#1E1008] shadow-[0_4px_0_#A56704]'
                              : 'bg-[#FFF8E6] border-[#E5980E] text-[#2B1810] hover:bg-[#FEF0C7]'
                            : selected
                              ? 'bg-[#4A2E1B] border-[#24130A] text-[#FFFDF8]'
                              : 'bg-[#FAF0DD] border-[#DFC092] text-[#5B3E2B] hover:bg-[#F4E4C9]'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-2xl leading-none">{badge.emoji}</span>
                          {badge.unlocked ? (
                            <span className="w-6 h-6 rounded-full bg-[#1F9B54] text-white flex items-center justify-center text-xs font-bold shadow">
                              ★
                            </span>
                          ) : (
                            <span className="text-[11px] font-mono font-bold tabular-nums opacity-80">
                              {badge.completed}/{badge.total}
                            </span>
                          )}
                        </div>
                        <div>
                          <div className="font-display text-xs font-bold leading-tight truncate">
                            {badge.label}
                          </div>
                          <div className="text-[10px] font-bold mt-0.5 opacity-85">
                            {badge.unlocked ? 'Lencana Terbuka!' : `${badge.completed} dari ${badge.total} prov`}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Collected Images & Oleh-Oleh Grid */}
            <div className="surface-parchment rounded-3xl p-4 md:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg md:text-xl font-bold text-[#2B1810]">
                    {passportIslandFilter === 'ALL'
                      ? 'Koleksi Gambar & Oleh-Oleh Nusantara'
                      : `Koleksi Pulau ${passportIslandFilter}`}
                  </h3>
                  <p className="text-xs font-semibold text-[#5B3E2B]">
                    Setiap provinsi yang selesai dijawab menyumbangkan stempel paspor, foto budaya, dan oleh-oleh khas daerah.
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-[#6F4528]">
                  <Gift className="w-4 h-4 text-[#E5980E]" />
                  <span>{attemptedSet.size} Oleh-Oleh Terkumpul</span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {sortedProvinces
                  .filter((p) => passportIslandFilter === 'ALL' || p.island === passportIslandFilter)
                  .map((prov) => {
                    const attempt = student.provinceAttempts?.[prov.id];
                    const collected = attemptedSet.has(prov.id);
                    const galleryImgs = [
                      { title: prov.traditionalFood, src: prov.traditionalFoodImage },
                      { title: prov.traditionalClothes, src: prov.traditionalClothesImage },
                      { title: prov.traditionalHouse, src: prov.traditionalHouseImage },
                      { title: prov.traditionalDance, src: prov.traditionalDanceImage },
                      { title: prov.provinceImage || prov.capitalImage || '', src: prov.provinceImage || prov.capitalImage },
                    ].filter((x) => Boolean(x.src));
                    const primaryImg = attempt?.collectedImage || galleryImgs[0]?.src;

                    return (
                      <div
                        key={prov.id}
                        className={`rounded-2xl p-4 border-2 flex flex-col justify-between gap-3 transition-all ${
                          collected
                            ? 'bg-white border-[#2EBD6B] shadow-[0_4px_0_#136B37]/20'
                            : 'bg-[#FAF0DD]/75 border-[#DFC092] opacity-80'
                        }`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-xl border-2 flex items-center justify-center text-xl shrink-0 ${
                                  collected
                                    ? 'bg-[#FBBF24] border-[#2B1810]'
                                    : 'bg-[#EAD3AD] border-[#B47E50]'
                                }`}
                              >
                                {prov.iconEmoji}
                              </div>
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold text-[#6F4528] truncate">
                                  #{prov.order} · {prov.island}
                                </div>
                                <div className="font-display font-bold text-base text-[#2B1810] truncate">
                                  {prov.name}
                                </div>
                              </div>
                            </div>

                            {collected ? (
                              <span className="px-2 py-1 rounded-lg bg-[#E8F8EE] border border-[#1F9B54] text-[#1F9B54] text-[11px] font-extrabold whitespace-nowrap shrink-0">
                                +{attempt?.earnedXp ?? 40} XP
                              </span>
                            ) : (
                              <span className="px-2 py-1 rounded-lg bg-[#EAD3AD] text-[#6F4528] text-[11px] font-bold whitespace-nowrap shrink-0">
                                Belum Dikunjungi
                              </span>
                            )}
                          </div>

                          {/* Image Preview or Cultural Emblem Card */}
                          {collected ? (
                            primaryImg ? (
                              <div className="space-y-2">
                                <img
                                  src={primaryImg}
                                  alt={`Koleksi budaya ${prov.name}`}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-36 object-cover rounded-xl border border-[#DFC092]"
                                />
                                {galleryImgs.length > 1 && (
                                  <div className="grid grid-cols-3 gap-1.5">
                                    {galleryImgs.slice(0, 3).map((g, gIdx) => (
                                      <img
                                        key={gIdx}
                                        src={g.src}
                                        alt={g.title}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-14 object-cover rounded-lg border border-[#E8D0A9]"
                                      />
                                    ))}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <div className="rounded-xl bg-gradient-to-br from-[#FFF8E6] to-[#F4E4C9] border border-[#DFC092] p-3 flex items-center gap-3">
                                <span className="text-3xl">{prov.iconEmoji}</span>
                                <div className="text-xs font-bold text-[#4A2E1B] leading-snug">
                                  Stempel Budaya {prov.capital} · {prov.traditionalHouse}
                                </div>
                              </div>
                            )
                          ) : (
                            <div className="rounded-xl bg-[#F4E4C9]/70 border border-dashed border-[#C89B6E] p-4 text-center text-xs font-semibold text-[#6F4528]">
                              Jawab kuis di {prov.name} untuk membuka gambar budaya & oleh-olehnya.
                            </div>
                          )}

                          {/* Sahabat Pemandu & Souvenirs Info */}
                          {(() => {
                            const provGuide = resolveProvinceGuide(prov, studentFirstName);
                            return (
                              <div className="text-xs space-y-1.5 pt-2 border-t border-[#EAD3AD]">
                                <div className="flex items-center justify-between gap-2 pb-1.5 border-b border-[#F4E4C9]">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <ProvinceGuideAvatar
                                      name={provGuide.name}
                                      avatarUrl={provGuide.avatarUrl}
                                      size="xs"
                                      className={!collected ? 'opacity-65 grayscale-[35%]' : ''}
                                    />
                                    <div className="min-w-0">
                                      <div className="text-[10px] font-bold text-[#6F4528]">
                                        Sahabat Pemandu
                                      </div>
                                      <div className="font-extrabold text-[#2B1810] truncate">
                                        {collected ? provGuide.name : `Menunggu di ${prov.name}`}
                                      </div>
                                    </div>
                                  </div>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-[#6F4528]">Oleh-Oleh Kuliner:</span>
                                  <span className="font-extrabold text-[#2B1810] text-right truncate">
                                    {collected ? prov.traditionalFood : '???'}
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-[#6F4528]">Cenderamata Adat:</span>
                                  <span className="font-extrabold text-[#2B1810] text-right truncate">
                                    {collected ? prov.traditionalClothes : '???'}
                                  </span>
                                </div>
                                {attempt && (
                                  <div className="flex items-center justify-between gap-2 text-[#1F9B54] font-bold">
                                    <span>Rekap Kuis:</span>
                                    <span className="tabular-nums">
                                      {attempt.correctCount}/{attempt.totalQuestions} Benar
                                    </span>
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setActiveTab('map');
                            handleTapProvince(prov);
                          }}
                          className={`btn-tactile w-full py-2 text-xs min-h-[40px] ${
                            collected ? 'btn-cream' : 'btn-emerald'
                          }`}
                        >
                          <BookOpen className="w-3.5 h-3.5" />
                          <span>{collected ? 'Baca Ulang Materi' : 'Buka di Peta'}</span>
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: MULTIPLAYER RACE LEADERBOARD */}
        {activeTab === 'race' && (
          <div className="surface-parchment rounded-3xl p-4 md:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl md:text-2xl font-bold text-[#2B1810]">
                  Leaderboard & Balap Sabang – Merauke (Real-Time)
                </h2>
                <p className="text-xs md:text-sm font-semibold text-[#5B3E2B]">
                  Setiap soal terjawab langsung menyumbang XP ke Leaderboard. Lanjutkan perjalanan hingga Merauke!
                </p>
              </div>
              <div className="text-xs font-bold text-[#1F9B54] bg-[#E8F8EE] border border-[#1F9B54] px-3 py-1.5 rounded-xl">
                {rankedPlayers.filter((p) => p.online).length} Siswa Sedang Online
              </div>
            </div>

            <div className="space-y-3">
              {rankedPlayers.map((player, idx) => {
                const provNum = Math.min(38, Math.max(1, player.currentProvinceOrder));
                const attemptedCount = Math.min(
                  38,
                  player.attemptedProvinceIds?.length ?? player.quizzesCompleted
                );
                const pct = player.finishedAt ? 100 : Math.round((attemptedCount / 38) * 100);
                const isMe = player.id === student.id;
                const provObj = sortedProvinces.find((pr) => pr.order === provNum);
                const accPct =
                  player.totalAnswers > 0
                    ? Math.round((player.correctAnswers / player.totalAnswers) * 100)
                    : 100;

                return (
                  <div
                    key={player.id}
                    className={`surface-card rounded-2xl p-3.5 md:p-4 ${
                      isMe ? 'ring-2 ring-[#FBBF24] bg-[#FFF8E6]' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[#4A2E1B] text-[#FBBF24] font-display font-bold flex items-center justify-center shrink-0 tabular-nums">
                          #{idx + 1}
                        </div>
                        <StudentAvatarBadge
                          name={player.name}
                          avatarUrl={player.avatarUrl}
                          size="md"
                          ringColor={player.online ? 'border-[#2EBD6B]' : 'border-[#B47E50]'}
                        />
                        <div className="min-w-0">
                          <div className="font-display font-bold text-base text-[#2B1810] truncate flex items-center gap-2">
                            <span>{player.name}</span>
                            {isMe && <span className="text-xs text-[#8B5A33]">(Kamu)</span>}
                          </div>
                          <div className="text-xs font-semibold text-[#5B3E2B] flex flex-wrap items-center gap-2">
                            <span>{player.className}</span>
                            <span aria-hidden="true">·</span>
                            <span>
                              {player.finishedAt
                                ? 'Finish di Merauke!'
                                : `Di ${provObj?.name || 'Aceh'} (${attemptedCount}/38 dikerjakan)`}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>Akurasi {accPct}%</span>
                            <span aria-hidden="true">·</span>
                            <span className={player.online ? 'text-[#1F9B54] font-bold' : 'text-[#8B5A33]'}>
                              {player.online ? '● Online' : 'Offline'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="text-right shrink-0">
                        <div className="font-display text-lg font-bold text-[#2B1810] tabular-nums">
                          {player.totalScore} XP
                        </div>
                        <div className="text-xs font-mono font-semibold text-[#5B3E2B] tabular-nums">
                          {formatSec(player.totalTimeSeconds)}
                        </div>
                      </div>
                    </div>

                    {/* Progress Track Sabang -> Merauke */}
                    <div className="mt-3">
                      <div className="h-3 rounded-full bg-[#EAD3AD] border border-[#C89B6E] overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-[#8B5A33] via-[#E5980E] to-[#2EBD6B] transition-all duration-300"
                          style={{ width: `${Math.max(4, pct)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: REAL-TIME STUDENT CHAT */}
        {activeTab === 'chat' && (
          <div className="surface-parchment rounded-3xl p-4 md:p-6 flex flex-col h-[72vh]">
            <div className="pb-3 border-b-2 border-[#E8D0A9] flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-xl font-bold text-[#2B1810]">
                  Obrolan Petualang Nusantara
                </h2>
                <p className="text-xs font-semibold text-[#5B3E2B]">
                  Saling menyemangati teman dengan bahasa yang sopan. Guru memantau obrolan ini secara langsung.
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3 pr-1">
              {chats.map((msg) => {
                const isMine = msg.senderId === student.id;
                const isTeacher = msg.senderRole === 'teacher';
                return (
                  <div
                    key={msg.id}
                    className={`flex items-end gap-2.5 ${isMine ? 'flex-row-reverse' : 'flex-row'}`}
                  >
                    <StudentAvatarBadge
                      name={msg.senderName}
                      avatarUrl={msg.senderAvatar}
                      size="sm"
                      ringColor={isTeacher ? 'border-[#E5980E]' : 'border-[#6F4528]'}
                    />
                    <div
                      className={`max-w-[78%] rounded-2xl px-4 py-2.5 border-2 ${
                        isTeacher
                          ? 'bg-[#FFF5D6] border-[#E5980E] text-[#2B1810]'
                          : isMine
                            ? 'bg-[#4A2E1B] border-[#2B1810] text-[#FFFDF8]'
                            : 'bg-white border-[#DFC092] text-[#2B1810]'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-[11px] font-bold mb-0.5 opacity-85">
                        <span>{msg.senderName}</span>
                        {isTeacher && <span>(Guru)</span>}
                        {msg.provinceOrder && !isTeacher && (
                          <span>· Prov #{msg.provinceOrder}</span>
                        )}
                      </div>
                      <p className="text-sm leading-snug break-words">{msg.text}</p>
                    </div>
                  </div>
                );
              })}
              <div ref={chatEndRef} />
            </div>

            <form onSubmit={handleSendChatSubmit} className="pt-3 border-t-2 border-[#E8D0A9] flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                maxLength={250}
                placeholder="Tulis pesan semangat untuk teman..."
                className="flex-1 min-h-[48px] px-4 rounded-2xl input-skeuo text-sm md:text-base"
              />
              <button
                type="submit"
                className="btn-tactile btn-coffee px-5 min-h-[48px]"
                aria-label="Kirim pesan"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Kirim</span>
              </button>
            </form>
          </div>
        )}

        {/* TAB 4: CERTIFICATE & PROGRESS */}
        {activeTab === 'certificate' && (
          <div className="surface-parchment rounded-3xl p-5 md:p-8 text-center max-w-2xl mx-auto space-y-5">
            <div className="w-20 h-20 rounded-full bg-[#FBBF24] border-4 border-[#4A2E1B] flex items-center justify-center mx-auto shadow-[0_5px_0_#A56704]">
              <Award className="w-10 h-10 text-[#2B1810]" />
            </div>
            <div>
              <h2 className="font-display text-2xl md:text-3xl font-bold text-[#2B1810]">
                Sertifikat Si Bolang Jelajah Negeri
              </h2>
              <p className="text-sm md:text-base font-semibold text-[#5B3E2B] mt-2">
                Selesaikan perjalanan hingga Merauke (38 Provinsi) atau capai minimal{' '}
                <span className="font-mono font-bold text-[#2B1810]">{settings.certificateMinScore}</span> poin
                untuk membuka Sertifikat A4 resmi!
              </p>
            </div>

            <div className="grid grid-cols-3 gap-3 surface-card rounded-2xl p-4">
              <div>
                <div className="text-xs font-bold text-[#6F4528]">Skor Kamu</div>
                <div className="font-display text-xl md:text-2xl font-bold text-[#2B1810] tabular-nums">
                  {student.totalScore}
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-[#6F4528]">Provinsi</div>
                <div className="font-display text-xl md:text-2xl font-bold text-[#2B1810] tabular-nums">
                  {Math.min(38, student.quizzesCompleted)} / 38
                </div>
              </div>
              <div>
                <div className="text-xs font-bold text-[#6F4528]">Waktu</div>
                <div className="font-display text-xl md:text-2xl font-bold text-[#2B1810] tabular-nums">
                  {formatSec(student.totalTimeSeconds)}
                </div>
              </div>
            </div>

            <div className="surface-card rounded-2xl p-4 text-left space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-[#4A2E1B]">
                  Lencana Penjelajah Pulau ({unlockedIslandCount} / 7 Terbuka)
                </div>
                <button
                  type="button"
                  onClick={() => {
                    playTapSound();
                    setActiveTab('passport');
                  }}
                  className="text-xs font-extrabold text-[#1F9B54] hover:underline cursor-pointer"
                >
                  Buka Paspor & Oleh-Oleh →
                </button>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {islandBadges.map((badge) => (
                  <div
                    key={badge.id}
                    className={`rounded-xl p-2.5 border-2 flex items-center gap-2 ${
                      badge.unlocked
                        ? 'bg-[#FFF8E6] border-[#FBBF24] text-[#2B1810]'
                        : 'bg-[#FAF0DD] border-[#DFC092] text-[#8B5A33] opacity-75'
                    }`}
                  >
                    <span className="text-xl">{badge.emoji}</span>
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{badge.label}</div>
                      <div className="text-[10px] font-semibold tabular-nums">
                        {badge.unlocked ? 'Lencana Terbuka' : `${badge.completed}/${badge.total} Prov`}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {eligibleForCertificate ? (
              <button
                type="button"
                onClick={() => {
                  playVictoryFanfare();
                  setShowCertificate(true);
                }}
                className="btn-tactile btn-emerald px-6 py-3.5 text-base md:text-lg min-h-[52px]"
              >
                <Award className="w-5 h-5" />
                <span>Lihat & Unduh Sertifikat A4</span>
              </button>
            ) : (
              <div className="rounded-2xl bg-[#FAF0DD] border-2 border-[#D9B785] p-4 text-sm font-semibold text-[#4A2E1B]">
                Kamu membutuhkan{' '}
                <span className="font-mono font-bold">
                  {Math.max(0, settings.certificateMinScore - student.totalScore)}
                </span>{' '}
                XP lagi atau menamatkan sampai Merauke untuk membuka sertifikat. Ayo lanjutkan perjalanan!
              </div>
            )}
          </div>
        )}
      </main>

      {/* BOTTOM NAVIGATION BAR (Thumb-zone ergonomic mobile & tablet/PC) */}
      <nav
        aria-label="Navigasi Siswa"
        className="fixed bottom-0 left-0 right-0 z-30 bg-[#FFFDF8]/95 backdrop-blur-md border-t-2 border-[#D9B785] h-16 shadow-[0_-4px_16px_rgba(43,24,16,0.08)]"
      >
        <div className="max-w-3xl mx-auto h-full grid grid-cols-5">
          {[
            { id: 'map' as const, label: 'Peta NKRI', icon: MapIcon },
            { id: 'passport' as const, label: 'Paspor', icon: BookMarked },
            { id: 'race' as const, label: 'Lomba', icon: Trophy },
            { id: 'chat' as const, label: 'Obrolan', icon: MessageCircle },
            { id: 'certificate' as const, label: 'Sertifikat', icon: Award },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  playTapSound();
                  setActiveTab(item.id);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                  active ? 'text-[#4A2E1B] font-bold' : 'text-[#8B5A33] hover:text-[#4A2E1B]'
                }`}
              >
                <div
                  className={`relative px-3 py-1 rounded-xl transition-colors ${
                    active ? 'bg-[#FBBF24] border border-[#4A2E1B] shadow-[0_2px_0_#A56704]' : ''
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  {item.id === 'chat' && unreadChatCount > 0 && (
                    <span className="absolute -top-1.5 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#D94336] text-white text-[10px] font-mono font-bold flex items-center justify-center border border-[#FFFDF8] shadow">
                      {unreadChatCount > 9 ? '9+' : unreadChatCount}
                    </span>
                  )}
                  {item.id === 'passport' && unlockedIslandCount > 0 && (
                    <span className="absolute -top-1.5 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#1F9B54] text-white text-[10px] font-mono font-bold flex items-center justify-center border border-[#FFFDF8] shadow">
                      {unlockedIslandCount}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-display leading-none">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* PROVINCE PROFILE + QUIZ MODAL */}
      {selectedProvince && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end md:items-center justify-center p-0 md:p-5">
          <div className="w-full max-w-4xl max-h-[92vh] surface-parchment rounded-t-3xl md:rounded-3xl flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="surface-wood-header px-5 py-4 flex items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-3 min-w-0">
                <span className="text-2xl md:text-3xl">{selectedProvince.iconEmoji}</span>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#FBBF24]">
                    Provinsi #{selectedProvince.order} · Pulau {selectedProvince.island}
                  </div>
                  <h3 className="font-display text-lg md:text-2xl font-bold text-[#FFFDF8] truncate">
                    {selectedProvince.name} — {selectedProvince.capital}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setSelectedProvince(null);
                }}
                aria-label="Tutup jendela provinsi"
                className="btn-tactile btn-cream px-3 py-1.5 text-xs min-h-[40px]"
              >
                <X className="w-4 h-4" />
                <span>Tutup</span>
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5">
              {modalMode === 'study' && (
                <>
                  {/* Sahabat Pemandu Wisata Interactive Welcome Card */}
                  {(() => {
                    const guide = resolveProvinceGuide(selectedProvince, studentFirstName);
                    const speechText = guide.tourTopics[guideTopic];
                    return (
                      <div className="surface-card rounded-2xl p-4 md:p-5 bg-gradient-to-br from-[#FFFDF8] to-[#FAF0DD] space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                          <div className="flex items-center gap-3 sm:block shrink-0">
                            <ProvinceGuideAvatar
                              name={guide.name}
                              avatarUrl={guide.avatarUrl}
                              size="lg"
                            />
                            <div className="sm:hidden min-w-0">
                              <div className="text-xs font-extrabold text-[#1F9B54]">
                                Sahabat Pemandu Wisata
                              </div>
                              <div className="font-display text-lg font-bold text-[#2B1810] truncate">
                                {guide.name}
                              </div>
                              <div className="text-xs font-semibold text-[#6F4528] truncate">
                                {guide.title}
                              </div>
                            </div>
                          </div>

                          <div className="flex-1 min-w-0 space-y-2.5">
                            <div className="hidden sm:flex flex-wrap items-center gap-2">
                              <span className="font-display text-lg font-bold text-[#2B1810]">
                                {guide.name}
                              </span>
                              <span aria-hidden="true" className="text-[#8B5A33]">·</span>
                              <span className="text-xs font-extrabold text-[#1F9B54]">
                                Sahabat Pemandu Wisata
                              </span>
                              <span aria-hidden="true" className="text-[#8B5A33]">·</span>
                              <span className="text-xs font-semibold text-[#6F4528]">
                                {guide.title}
                              </span>
                            </div>

                            <div className="rounded-2xl bg-white border-2 border-[#D9B785] px-4 py-3 shadow-[0_3px_0_#E8D0A9]">
                              <p className="text-sm md:text-base font-semibold text-[#1E1008] leading-relaxed">
                                “{speechText}”
                              </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              {(
                                [
                                  { id: 'intro' as const, label: 'Sapaan Pemandu' },
                                  { id: 'highlight' as const, label: 'Info Adat & Bahasa' },
                                  { id: 'foodAndArt' as const, label: 'Kuliner & Seni' },
                                ] as const
                              ).map((topic) => (
                                <button
                                  key={topic.id}
                                  type="button"
                                  onClick={() => {
                                    playChatPopSound();
                                    setGuideTopic(topic.id);
                                  }}
                                  className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0 min-h-[34px] ${
                                    guideTopic === topic.id
                                      ? 'bg-[#4A2E1B] text-[#FFFDF8] border-[#24130A]'
                                      : 'bg-white text-[#2B1810] border-[#DFC092] hover:bg-[#FAF0DD]'
                                  }`}
                                >
                                  {topic.label}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Province Header Media Row */}
                  {(selectedProvince.provinceImage || selectedProvince.capitalImage) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {selectedProvince.provinceImage && (
                        <div className="surface-card rounded-2xl p-2">
                          <img
                            src={selectedProvince.provinceImage}
                            alt={`Peta ${selectedProvince.name}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-40 object-cover rounded-xl"
                          />
                          <div className="text-xs font-bold text-center mt-1.5 text-[#4A2E1B]">
                            Peta / Ikon {selectedProvince.name}
                          </div>
                        </div>
                      )}
                      {selectedProvince.capitalImage && (
                        <div className="surface-card rounded-2xl p-2">
                          <img
                            src={selectedProvince.capitalImage}
                            alt={`Ibu Kota ${selectedProvince.capital}`}
                            referrerPolicy="no-referrer"
                            className="w-full h-40 object-cover rounded-xl"
                          />
                          <div className="text-xs font-bold text-center mt-1.5 text-[#4A2E1B]">
                            Ibu Kota: {selectedProvince.capital}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Quick Facts */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="surface-card rounded-2xl p-4">
                      <div className="text-xs font-bold text-[#8B5A33]">Ibu Kota Provinsi</div>
                      <div className="font-display text-lg font-bold text-[#2B1810] mt-0.5">
                        {selectedProvince.capital}
                      </div>
                    </div>
                    <div className="surface-card rounded-2xl p-4">
                      <div className="text-xs font-bold text-[#8B5A33]">Bahasa Daerah</div>
                      <div className="font-display text-lg font-bold text-[#2B1810] mt-0.5">
                        {selectedProvince.localLanguage}
                      </div>
                    </div>
                  </div>

                  {/* 5 Cultural Cards with Optional Images */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {[
                      {
                        label: 'Rumah Adat',
                        title: selectedProvince.traditionalHouse,
                        desc: selectedProvince.traditionalHouseDesc,
                        img: selectedProvince.traditionalHouseImage,
                      },
                      {
                        label: 'Pakaian Adat',
                        title: selectedProvince.traditionalClothes,
                        desc: selectedProvince.traditionalClothesDesc,
                        img: selectedProvince.traditionalClothesImage,
                      },
                      {
                        label: 'Senjata Tradisional',
                        title: selectedProvince.traditionalWeapon,
                        desc: selectedProvince.traditionalWeaponDesc,
                        img: selectedProvince.traditionalWeaponImage,
                      },
                      {
                        label: 'Makanan Khas Daerah',
                        title: selectedProvince.traditionalFood,
                        desc: selectedProvince.traditionalFoodDesc,
                        img: selectedProvince.traditionalFoodImage,
                      },
                      {
                        label: 'Tarian Daerah',
                        title: selectedProvince.traditionalDance,
                        desc: selectedProvince.traditionalDanceDesc,
                        img: selectedProvince.traditionalDanceImage,
                      },
                    ].map((item) => (
                      <div key={item.label} className="surface-card rounded-2xl p-4 flex flex-col gap-2">
                        {item.img && (
                          <img
                            src={item.img}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-40 object-cover rounded-xl border border-[#DFC092]"
                          />
                        )}
                        <div className="text-xs font-bold text-[#8B5A33]">{item.label}</div>
                        <div className="font-display text-lg font-bold text-[#2B1810]">
                          {item.title}
                        </div>
                        <p className="text-sm text-[#3A2213] leading-relaxed">{item.desc}</p>
                      </div>
                    ))}
                  </div>

                  {/* History & Distinct Culture */}
                  <div className="surface-card rounded-2xl p-4 md:p-5 space-y-3">
                    <div>
                      <div className="text-xs font-bold text-[#8B5A33]">Sejarah Singkat Provinsi</div>
                      <p className="text-sm md:text-base text-[#2B1810] leading-relaxed mt-1">
                        {selectedProvince.shortHistory}
                      </p>
                    </div>
                    <div className="pt-3 border-t border-[#E8D0A9]">
                      <div className="text-xs font-bold text-[#8B5A33]">Budaya Khas Lainnya</div>
                      <p className="text-sm md:text-base text-[#2B1810] leading-relaxed mt-1">
                        {selectedProvince.distinctCulture}
                      </p>
                    </div>
                  </div>

                  {/* Teacher Uploaded PDF/DOC Document Displayed Inline */}
                  {selectedProvince.studyDocumentUrl && (
                    showModalDoc ? (
                      <InlineDocumentViewer
                        url={selectedProvince.studyDocumentUrl}
                        fileName={selectedProvince.studyDocumentName}
                        token={token}
                        provinceName={selectedProvince.name}
                        onClose={() => {
                          playTapSound();
                          setShowModalDoc(false);
                        }}
                      />
                    ) : (
                      <div className="surface-card rounded-2xl p-3.5 bg-[#FFFDF8] flex flex-wrap items-center justify-between gap-3">
                        <div className="text-xs md:text-sm font-bold text-[#2B1810]">
                          Lampiran Materi: <span className="text-[#6F4528]">{selectedProvince.studyDocumentName || 'Dokumen Materi'}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            playTapSound();
                            setShowModalDoc(true);
                          }}
                          className="btn-tactile btn-emerald px-4 py-2 text-xs min-h-[38px]"
                        >
                          <FileText className="w-4 h-4" />
                          <span>Lihat Materi PDF</span>
                        </button>
                      </div>
                    )
                  )}
                </>
              )}

              {modalMode === 'quiz' && activeQuizzes[quizIndex] && (
                <div className="space-y-4">
                  {/* Tour Guide Cheering Strip */}
                  {(() => {
                    const guide = resolveProvinceGuide(selectedProvince, studentFirstName);
                    return (
                      <div className="rounded-2xl bg-[#FFF8E6] border border-[#DFC092] px-3.5 py-2.5 flex items-center gap-3">
                        <ProvinceGuideAvatar
                          name={guide.name}
                          avatarUrl={guide.avatarUrl}
                          size="xs"
                        />
                        <div className="text-xs font-semibold text-[#3A2213] leading-snug">
                          <span className="font-extrabold text-[#2B1810]">{guide.name}:</span>{' '}
                          “Semangat {studentFirstName}! Ingat baik-baik budaya {selectedProvince.name} yang baru kita pelajari ya!”
                        </div>
                      </div>
                    );
                  })()}

                  <div className="flex items-center justify-between gap-3">
                    <div className="text-xs font-bold text-[#6F4528]">
                      Pertanyaan {quizIndex + 1} dari {activeQuizzes.length} ·{' '}
                      {activeQuizzes[quizIndex].category}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-[#4A2E1B] bg-[#FAF0DD] border border-[#D9B785] px-3 py-1 rounded-xl tabular-nums">
                      <Timer className="w-3.5 h-3.5" />
                      <span>{formatSec(quizElapsed)}</span>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="h-3.5 rounded-full bg-[#EAD3AD] border border-[#C89B6E] overflow-hidden">
                    <div
                      className="h-full bg-[#2EBD6B] transition-all duration-200"
                      style={{ width: `${((quizIndex + 1) / activeQuizzes.length) * 100}%` }}
                    />
                  </div>

                  <div className="surface-card rounded-2xl p-5 space-y-4">
                    {activeQuizzes[quizIndex].imageUrl && (
                      <img
                        src={activeQuizzes[quizIndex].imageUrl}
                        alt="Ilustrasi Soal"
                        referrerPolicy="no-referrer"
                        className="w-full max-h-52 object-contain rounded-xl bg-[#FAF0DD] p-2"
                      />
                    )}
                    <h4 className="font-display text-lg md:text-xl font-bold text-[#2B1810]">
                      {activeQuizzes[quizIndex].question}
                    </h4>

                    <div className="grid grid-cols-1 gap-3">
                      {activeQuizzes[quizIndex].options.map((opt, idx) => {
                        const chosen = selectedAnswers[quizIndex] === idx;
                        const letters = ['A', 'B', 'C', 'D'];
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleSelectOption(idx)}
                            className={`min-h-[52px] px-4 py-3 rounded-2xl border-2 text-left font-semibold text-sm md:text-base flex items-center gap-3 transition-all cursor-pointer ${
                              chosen
                                ? 'bg-[#4A2E1B] text-[#FFFDF8] border-[#24130A] shadow-[0_4px_0_#24130A]'
                                : 'bg-white text-[#2B1810] border-[#DFC092] hover:bg-[#FAF0DD] shadow-[0_3px_0_#DFC092]'
                            }`}
                          >
                            <span
                              className={`w-8 h-8 rounded-xl font-display font-bold flex items-center justify-center shrink-0 ${
                                chosen ? 'bg-[#FBBF24] text-[#2B1810]' : 'bg-[#F4E4C9] text-[#4A2E1B]'
                              }`}
                            >
                              {letters[idx]}
                            </span>
                            <span>{opt}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {modalMode === 'result' && quizOutcome && (
                <div className="space-y-4">
                  <div
                    className={`rounded-3xl p-5 border-2 text-center ${
                      quizOutcome.allCorrect
                        ? 'bg-[#E8F8EE] border-[#2EBD6B]'
                        : 'bg-[#FFF8E6] border-[#E5980E]'
                    }`}
                  >
                    <div className="w-14 h-14 rounded-full mx-auto flex items-center justify-center mb-2 bg-white border-2 border-current">
                      {quizOutcome.allCorrect ? (
                        <CheckCircle2 className="w-8 h-8 text-[#1F9B54]" />
                      ) : (
                        <Compass className="w-8 h-8 text-[#D97706]" />
                      )}
                    </div>
                    <h4 className="font-display text-2xl font-bold text-[#2B1810]">
                      {quizOutcome.allCorrect
                        ? selectedProvince.order === 38
                          ? 'Hore! Kamu Menamatkan Sabang – Merauke!'
                          : 'Hebat! Semua Jawaban Benar!'
                        : 'Tetap Semangat! Lanjutkan Perjalanan!'}
                    </h4>
                    <p className="text-sm font-semibold text-[#3A2213] mt-1">
                      Benar {quizOutcome.correctCount} dari {quizOutcome.totalQuestions} soal · Tambahan +
                      {quizOutcome.earnedScore} XP masuk ke Leaderboard
                      {quizOutcome.speedBonus && quizOutcome.speedBonus > 0
                        ? ` (termasuk +${quizOutcome.speedBonus} Bonus Cepat!)`
                        : ''}
                    </p>
                    <p className="text-xs font-bold text-[#6F4528] mt-1">
                      Kuis provinsi ini telah tercatat di Leaderboard & Paspor (pertanyaan tidak dapat diulang).
                    </p>
                    {(() => {
                      const guide = resolveProvinceGuide(selectedProvince, studentFirstName);
                      return (
                        <div className="mt-3 pt-3 border-t border-black/10 flex items-center justify-center gap-2.5 text-left">
                          <ProvinceGuideAvatar
                            name={guide.name}
                            avatarUrl={guide.avatarUrl}
                            size="xs"
                          />
                          <div className="text-xs font-semibold text-[#2B1810]">
                            <span className="font-extrabold">{guide.name}</span> resmi menjadi{' '}
                            <span className="font-extrabold text-[#1F9B54]">Sahabat Pemandu Wisata</span> di Paspor Budayamu!
                          </div>
                        </div>
                      );
                    })()}
                  </div>

                  {/* Souvenir & Island Badge Celebration */}
                  <div className="surface-card rounded-2xl p-4 bg-[#FFFDF8] space-y-3">
                    <div className="flex items-center gap-3">
                      {selectedProvince.traditionalFoodImage ||
                      selectedProvince.traditionalClothesImage ||
                      selectedProvince.provinceImage ? (
                        <img
                          src={
                            selectedProvince.traditionalFoodImage ||
                            selectedProvince.traditionalClothesImage ||
                            selectedProvince.provinceImage
                          }
                          alt={`Oleh-oleh ${selectedProvince.name}`}
                          referrerPolicy="no-referrer"
                          className="w-16 h-16 rounded-xl object-cover border-2 border-[#DFC092] shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-xl bg-[#FBBF24] border-2 border-[#2B1810] flex items-center justify-center text-3xl shrink-0">
                          {selectedProvince.iconEmoji}
                        </div>
                      )}
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-[#1F9B54] flex items-center gap-1.5">
                          <Gift className="w-3.5 h-3.5" />
                          <span>Oleh-Oleh & Gambar Budaya Tersimpan ke Paspor!</span>
                        </div>
                        <div className="font-display font-bold text-base text-[#2B1810]">
                          {selectedProvince.traditionalFood} & {selectedProvince.traditionalClothes}
                        </div>
                        <div className="text-xs font-semibold text-[#5B3E2B]">
                          Stempel Provinsi #{selectedProvince.order} · Pulau {selectedProvince.island}
                        </div>
                      </div>
                    </div>

                    {islandBadges.find((b) => b.id === selectedProvince.island)?.unlocked && (
                      <div className="rounded-xl bg-[#FEF3C7] border-2 border-[#F59E0B] p-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="text-xs font-extrabold text-[#2B1810]">
                          {islandBadges.find((b) => b.id === selectedProvince.island)?.emoji} Lencana Pulau{' '}
                          {selectedProvince.island} Terbuka! Semua provinsi di pulau ini selesai dijelajahi!
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            playTapSound();
                            setPassportIslandFilter(selectedProvince.island);
                            setSelectedProvince(null);
                            setActiveTab('passport');
                          }}
                          className="btn-tactile btn-amber px-3 py-1.5 text-xs min-h-[36px]"
                        >
                          Lihat Paspor
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Detailed Explanation Review */}
                  <div className="space-y-2.5">
                    {quizOutcome.results.map((r, i) => {
                      const q = activeQuizzes[i];
                      return (
                        <div key={r.questionId} className="surface-card rounded-2xl p-3.5 text-sm">
                          <div className="font-bold text-[#2B1810] flex items-center justify-between gap-2">
                            <span>
                              {i + 1}. {q?.question}
                            </span>
                            <span className={r.isCorrect ? 'text-[#1F9B54]' : 'text-[#D32F2F]'}>
                              {r.isCorrect ? 'Benar (+40 XP)' : 'Kurang Tepat'}
                            </span>
                          </div>
                          <p className="text-xs text-[#5B3E2B] mt-1">{r.explanation}</p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Modal Sticky Footer Actions */}
            <div className="px-5 py-3.5 bg-[#FAF0DD] border-t-2 border-[#E8D0A9] flex flex-wrap items-center justify-between gap-3 shrink-0">
              {modalMode === 'study' && (
                attemptedSet.has(selectedProvince.id) ? (
                  <>
                    <div className="text-xs font-bold text-[#1F9B54]">
                      Sudah dikerjakan (+{student.provinceAttempts?.[selectedProvince.id]?.earnedXp ?? 0} XP ·{' '}
                      {student.provinceAttempts?.[selectedProvince.id]?.correctCount ?? 0}/
                      {student.provinceAttempts?.[selectedProvince.id]?.totalQuestions ?? activeQuizzes.length} Benar) — Tidak dapat diulang
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setPassportIslandFilter(selectedProvince.island);
                        setSelectedProvince(null);
                        setActiveTab('passport');
                      }}
                      className="btn-tactile btn-amber px-5 py-2.5 text-sm min-h-[46px] shrink-0"
                    >
                      <BookMarked className="w-4 h-4" />
                      <span>Lihat di Paspor</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="text-xs font-semibold text-[#5B3E2B]">
                      Aturan: XP disesuaikan jawaban benar, tidak dapat diulang, lalu lanjutkan perjalanan!
                    </div>
                    <button
                      type="button"
                      onClick={handleStartQuiz}
                      className="btn-tactile btn-emerald px-5 py-2.5 text-sm md:text-base min-h-[48px] shrink-0"
                    >
                      <Flag className="w-4 h-4" />
                      <span>Mulai Kuis ({activeQuizzes.length} Soal)</span>
                    </button>
                  </>
                )
              )}

              {modalMode === 'quiz' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      if (quizIndex > 0) setQuizIndex((i) => i - 1);
                      else setModalMode('study');
                    }}
                    className="btn-tactile btn-cream px-4 py-2.5 text-sm min-h-[46px]"
                  >
                    {quizIndex > 0 ? 'Sebelumnya' : 'Baca Materi Lagi'}
                  </button>

                  {quizIndex < activeQuizzes.length - 1 ? (
                    <button
                      type="button"
                      disabled={selectedAnswers[quizIndex] === -1}
                      onClick={() => {
                        playTapSound();
                        setQuizIndex((i) => i + 1);
                      }}
                      className="btn-tactile btn-coffee px-5 py-2.5 text-sm min-h-[46px]"
                    >
                      <span>Lanjut Soal</span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={selectedAnswers.some((a) => a === -1) || submittingQuiz}
                      onClick={handleSubmitQuiz}
                      className="btn-tactile btn-emerald px-5 py-2.5 text-sm min-h-[46px]"
                    >
                      <span>{submittingQuiz ? 'Menilai...' : 'Kirim Semua Jawaban'}</span>
                    </button>
                  )}
                </>
              )}

              {modalMode === 'result' && (
                <div className="w-full flex justify-end gap-2">
                  {selectedProvince.order === 38 && eligibleForCertificate && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedProvince(null);
                        setShowCertificate(true);
                      }}
                      className="btn-tactile btn-amber px-5 py-2.5 text-sm min-h-[46px]"
                    >
                      <Award className="w-4 h-4" />
                      <span>Ambil Sertifikat A4!</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      playTravelStepSound();
                      const fromProv = pendingFlightFromRef.current || selectedProvince;
                      const toProv =
                        sortedProvinces.find(
                          (p) => p.order === Math.min(38, Math.max(1, student.currentProvinceOrder))
                        ) || currentProvince;
                      pendingFlightFromRef.current = null;
                      setBannerToast(
                        selectedProvince.order === 38
                          ? `Perjalanan selesai di Merauke! +${quizOutcome?.earnedScore ?? 0} XP masuk ke Leaderboard.`
                          : `+${quizOutcome?.earnedScore ?? 0} XP tersimpan ke Leaderboard! Terbang menuju ${toProv?.name || 'provinsi berikutnya'}!`
                      );
                      setTimeout(() => setBannerToast(null), 3200);
                      setSelectedProvince(null);
                      if (fromProv && toProv && fromProv.id !== toProv.id) {
                        setTimeout(() => triggerFlightAnimation(fromProv, toProv), 80);
                      }
                      setTimeout(focusCurrentProvince, 180);
                    }}
                    className="btn-tactile btn-emerald px-6 py-2.5 text-sm min-h-[46px]"
                  >
                    <span>Lanjutkan Perjalanan</span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {showCertificate && (
        <CertificateModal
          student={student}
          settings={settings}
          onClose={() => setShowCertificate(false)}
        />
      )}
    </div>
  );
};
