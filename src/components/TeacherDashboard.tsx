import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Check,
  Code2,
  Compass,
  Copy,
  Download,
  FileText,
  HelpCircle,
  ImagePlus,
  LayoutDashboard,
  Lock,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Settings,
  ShieldAlert,
  Trash2,
  Unlock,
  Upload,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  AdminSettings,
  ChatMessage,
  LivePresencePlayer,
  ProvinceLockStatus,
  ProvinceProfile,
  QuizCategory,
  QuizQuestion,
  StudentPlayer,
  TeacherAccountPublic,
} from '../types.ts';
import { MascotAvatar, ProvinceGuideAvatar, StudentAvatarBadge } from './MascotAvatar.tsx';
import { CertificateModal } from './CertificateModal.tsx';
import { InlineDocumentViewer } from './InlineDocumentViewer.tsx';
import { AudioToggleBar } from './AudioToggleBar.tsx';
import { generateGasCode } from '../utils/gasTemplate.ts';
import { playSuccessChime, playTapSound } from '../utils/soundFx.ts';
import { resolveProvinceGuide } from '../utils/provinceGuide.ts';

interface TeacherDashboardProps {
  token: string;
  currentTeacherId?: string;
  provinces: ProvinceProfile[];
  quizzes: QuizQuestion[];
  students: StudentPlayer[];
  teacherAccounts: TeacherAccountPublic[];
  presence: LivePresencePlayer[];
  chats: ChatMessage[];
  settings: AdminSettings;
  onRefreshState: () => Promise<void>;
  onSendChat: (text: string) => void;
  onLogout: () => void;
}

type TeacherTab = 'dashboard' | 'students' | 'provinces' | 'quizzes' | 'chat' | 'accounts' | 'settings';

function formatSec(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}m ${s}d`;
}

export const TeacherDashboard: React.FC<TeacherDashboardProps> = ({
  token,
  currentTeacherId,
  provinces,
  quizzes,
  students,
  teacherAccounts,
  presence,
  chats,
  settings,
  onRefreshState,
  onSendChat,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<TeacherTab>('dashboard');
  const [toast, setToast] = useState<string | null>(null);
  const [certPreviewStudent, setCertPreviewStudent] = useState<StudentPlayer | null>(null);

  // Weekly chart filter ('ALL' or studentId)
  const [chartStudentId, setChartStudentId] = useState<string>('ALL');

  // Student CRUD state
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [sName, setSName] = useState('');
  const [sNisn, setSNisn] = useState('');
  const [sClass, setSClass] = useState('Kelas 5A');
  const [sAvatar, setSAvatar] = useState('');
  const [savingStudent, setSavingStudent] = useState(false);

  // Province Editor & Learning Material state
  const sortedProvinces = useMemo(
    () => [...provinces].sort((a, b) => a.order - b.order),
    [provinces]
  );
  const [selectedProvId, setSelectedProvId] = useState<string>(sortedProvinces[0]?.id || 'aceh');
  const [provDraft, setProvDraft] = useState<ProvinceProfile | null>(null);
  const [savingProv, setSavingProv] = useState(false);
  const [provViewMode, setProvViewMode] = useState<'learn' | 'edit'>('learn');
  const [provSearch, setProvSearch] = useState('');
  const [provIslandFilter, setProvIslandFilter] = useState<string>('ALL');

  // Teacher / User Account CRUD state
  const [editingAccountId, setEditingAccountId] = useState<string | null>(null);
  const [accUsername, setAccUsername] = useState('');
  const [accFullName, setAccFullName] = useState('');
  const [accRoleLabel, setAccRoleLabel] = useState('Guru');
  const [accAvatarUrl, setAccAvatarUrl] = useState('');
  const [accPassword, setAccPassword] = useState('');
  const [savingAccount, setSavingAccount] = useState(false);

  // Quiz Editor state
  const [quizProvFilter, setQuizProvFilter] = useState<string>(sortedProvinces[0]?.id || 'aceh');
  const [editingQuizId, setEditingQuizId] = useState<string | null>(null);
  const [qCategory, setQCategory] = useState<QuizCategory>('Rumah Adat');
  const [qText, setQText] = useState('');
  const [qOpts, setQOpts] = useState<[string, string, string, string]>(['', '', '', '']);
  const [qCorrectIdx, setQCorrectIdx] = useState<number>(0);
  const [qExplanation, setQExplanation] = useState('');
  const [qImage, setQImage] = useState('');
  const [savingQuiz, setSavingQuiz] = useState(false);

  // Chat Monitor & Incoming Notification state
  const [teacherBroadcast, setTeacherBroadcast] = useState('');
  const [unreadChatCount, setUnreadChatCount] = useState<number>(0);
  const [incomingChatAlert, setIncomingChatAlert] = useState<ChatMessage | null>(null);
  const [showProvDocPreview, setShowProvDocPreview] = useState<boolean>(true);
  const seenChatIdsRef = useRef<Set<string> | null>(null);
  const chatAlertTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Settings & GAS state
  const [setDraft, setSetDraft] = useState<AdminSettings>(settings);
  const [savingSettings, setSavingSettings] = useState(false);
  const [syncingGas, setSyncingGas] = useState(false);
  const [showGasCodeModal, setShowGasCodeModal] = useState(false);
  const [copiedGas, setCopiedGas] = useState(false);

  useEffect(() => {
    setShowProvDocPreview(true);
  }, [selectedProvId]);

  useEffect(() => {
    if (activeTab === 'chat') {
      setUnreadChatCount(0);
      setIncomingChatAlert(null);
    }
  }, [activeTab]);

  useEffect(() => {
    if (seenChatIdsRef.current === null) {
      seenChatIdsRef.current = new Set(chats.map((c) => c.id));
      return;
    }
    const unseenIncoming = chats.filter(
      (c) => !seenChatIdsRef.current!.has(c.id) && c.senderRole !== 'teacher'
    );
    chats.forEach((c) => seenChatIdsRef.current!.add(c.id));

    if (unseenIncoming.length > 0 && activeTab !== 'chat') {
      const latest = unseenIncoming[unseenIncoming.length - 1];
      setUnreadChatCount((cnt) => cnt + unseenIncoming.length);
      setIncomingChatAlert(latest);
      if (chatAlertTimerRef.current) clearTimeout(chatAlertTimerRef.current);
      chatAlertTimerRef.current = setTimeout(() => {
        setIncomingChatAlert(null);
      }, 6500);
    }
  }, [chats, activeTab]);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  // Sync province draft when selecting a province
  const currentProvObj = useMemo(() => {
    const found = sortedProvinces.find((p) => p.id === selectedProvId) || sortedProvinces[0];
    return provDraft && provDraft.id === found?.id ? provDraft : found;
  }, [sortedProvinces, selectedProvId, provDraft]);

  // Upload helper
  const uploadFile = async (file: File): Promise<{ url: string; originalName: string } | null> => {
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: fd,
      });
      const text = await res.text();
      let data: { error?: string; url?: string; originalName?: string } = {};
      try {
        data = text ? JSON.parse(text) : {};
      } catch {
        data = {};
      }
      if (!res.ok || !data.url) {
        notify(data.error || `Gagal mengunggah berkas (HTTP ${res.status}).`);
        return null;
      }
      return { url: data.url, originalName: data.originalName || file.name };
    } catch {
      notify('Koneksi terputus saat mengunggah berkas.');
      return null;
    }
  };

  // Ranked leaderboard merged with live online presence
  const leaderboard = useMemo(() => {
    const liveMap = new Map(presence.map((p) => [p.studentId, p]));
    return [...students]
      .map((s) => {
        const live = liveMap.get(s.id);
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

  // Weekly chart aggregation
  const weeklyChartData = useMemo(() => {
    const dayLabels = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
    if (chartStudentId === 'ALL') {
      return dayLabels.map((day) => {
        let totalScore = 0;
        let totalAcc = 0;
        let count = 0;
        for (const st of students) {
          const entry = (st.weeklyProgress || []).find((w) => w.dayLabel === day);
          if (entry) {
            totalScore += entry.scoreEarned;
            totalAcc += entry.accuracyPercent;
            count += 1;
          }
        }
        return {
          dayLabel: day,
          scoreEarned: count > 0 ? Math.round(totalScore / count) : 0,
          accuracyPercent: count > 0 ? Math.round(totalAcc / count) : 0,
        };
      });
    }
    const target = students.find((s) => s.id === chartStudentId);
    return dayLabels.map((day) => {
      const entry = (target?.weeklyProgress || []).find((w) => w.dayLabel === day);
      return {
        dayLabel: day,
        scoreEarned: entry?.scoreEarned ?? 0,
        accuracyPercent: entry?.accuracyPercent ?? 0,
      };
    });
  }, [students, chartStudentId]);

  const maxChartScore = Math.max(100, ...weeklyChartData.map((d) => d.scoreEarned));

  // Student CRUD Handlers
  const handleSaveStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingStudent(true);
    try {
      const url = editingStudentId
        ? `/api/teacher/students/${editingStudentId}`
        : '/api/teacher/students';
      const method = editingStudentId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: sName,
          nisn: sNisn,
          className: sClass,
          avatarUrl: sAvatar,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Gagal menyimpan data siswa.');
        return;
      }
      playSuccessChime();
      notify(editingStudentId ? 'Data siswa berhasil diperbarui.' : 'Siswa baru berhasil ditambahkan.');
      setEditingStudentId(null);
      setSName('');
      setSNisn('');
      setSClass('Kelas 5A');
      setSAvatar('');
      await onRefreshState();
    } finally {
      setSavingStudent(false);
    }
  };

  const handleEditStudent = (st: StudentPlayer) => {
    playTapSound();
    setEditingStudentId(st.id);
    setSName(st.name);
    setSNisn(st.nisn);
    setSClass(st.className);
    setSAvatar(st.avatarUrl || '');
  };

  const handleDeleteStudent = async (id: string) => {
    const res = await fetch(`/api/teacher/students/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      playTapSound();
      notify('Siswa dihapus dari database.');
      await onRefreshState();
    }
  };

  const handleResetStudentProgress = async (st: StudentPlayer) => {
    const res = await fetch(`/api/teacher/students/${st.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ resetProgress: true }),
    });
    if (res.ok) {
      playTapSound();
      notify(`Progres ${st.name} direset ke Start (Aceh).`);
      await onRefreshState();
    }
  };

  // Province Editor Handlers
  const updateProvField = <K extends keyof ProvinceProfile>(field: K, value: ProvinceProfile[K]) => {
    if (!currentProvObj) return;
    setProvDraft({ ...currentProvObj, [field]: value });
  };

  const persistProvincePayload = async (payload: ProvinceProfile): Promise<boolean> => {
    const res = await fetch(`/api/teacher/provinces/${payload.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    });
    return res.ok;
  };

  const handleUploadProvImage = async (field: keyof ProvinceProfile, file: File) => {
    const uploaded = await uploadFile(file);
    if (uploaded && currentProvObj) {
      const updated: ProvinceProfile = {
        ...currentProvObj,
        [field]: uploaded.url as ProvinceProfile[typeof field],
      };
      setProvDraft(updated);
      const saved = await persistProvincePayload(updated);
      if (saved) {
        playSuccessChime();
        setProvDraft(null);
        await onRefreshState();
        notify('Gambar berhasil diunggah & langsung tayang di halaman siswa!');
      } else {
        notify('Gambar terunggah di draf, silakan klik Simpan Provinsi.');
      }
    }
  };

  const handleUploadProvDoc = async (file: File) => {
    const uploaded = await uploadFile(file);
    if (uploaded && currentProvObj) {
      const updated: ProvinceProfile = {
        ...currentProvObj,
        studyDocumentUrl: uploaded.url,
        studyDocumentName: uploaded.originalName,
      };
      setProvDraft(updated);
      const saved = await persistProvincePayload(updated);
      if (saved) {
        playSuccessChime();
        setProvDraft(null);
        let gasSynced = false;
        if (settings.gasWebAppUrl?.trim()) {
          try {
            const gasRes = await fetch('/api/gas/sync', {
              method: 'POST',
              headers: { Authorization: `Bearer ${token}` },
            });
            gasSynced = gasRes.ok;
          } catch {
            gasSynced = false;
          }
        }
        await onRefreshState();
        notify(
          gasSynced
            ? 'Dokumen materi diunggah, tayang di Gameboard Siswa, & tersimpan ke Google Sheets!'
            : 'Dokumen materi berhasil diunggah & langsung ditayangkan di Gameboard siswa!'
        );
      } else {
        notify('Dokumen terunggah di draf, silakan klik Simpan Provinsi.');
      }
    }
  };

  const handleSaveProvince = async () => {
    if (!currentProvObj) return;
    setSavingProv(true);
    try {
      const res = await fetch(`/api/teacher/provinces/${currentProvObj.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(currentProvObj),
      });
      if (res.ok) {
        playSuccessChime();
        notify(`Profil Provinsi ${currentProvObj.name} tersimpan!`);
        setProvDraft(null);
        await onRefreshState();
      } else {
        notify('Gagal menyimpan profil provinsi.');
      }
    } finally {
      setSavingProv(false);
    }
  };

  const handleSetProvinceLock = async (provId: string, lockStatus: ProvinceLockStatus) => {
    const res = await fetch(`/api/teacher/provinces/${provId}/lock`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ lockStatus }),
    });
    if (res.ok) {
      playSuccessChime();
      const label =
        lockStatus === 'open'
          ? 'dibuka bebas untuk semua siswa'
          : lockStatus === 'locked'
            ? 'dikunci / ditutup oleh Guru'
            : 'mengikuti urutan perjalanan peta';
      notify(`Status provinsi ${label}.`);
      await onRefreshState();
    } else {
      notify('Gagal memperbarui status kunci provinsi.');
    }
  };

  const handleBulkProvinceLock = async (lockStatus: ProvinceLockStatus) => {
    const res = await fetch('/api/teacher/provinces/bulk-lock', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        lockStatus,
        island: provIslandFilter,
      }),
    });
    if (res.ok) {
      playSuccessChime();
      const scope = provIslandFilter === 'ALL' ? 'seluruh 38 provinsi' : `pulau ${provIslandFilter}`;
      const label =
        lockStatus === 'open'
          ? 'dibuka untuk siswa'
          : lockStatus === 'locked'
            ? 'dikunci / ditutup'
            : 'diatur ke mode urut peta';
      notify(`Status ${scope} berhasil ${label}!`);
      await onRefreshState();
    } else {
      notify('Gagal memperbarui status kunci massal.');
    }
  };

  // Quiz Editor Handlers
  const filteredQuizzes = useMemo(
    () => quizzes.filter((q) => q.provinceId === quizProvFilter),
    [quizzes, quizProvFilter]
  );

  const handleSaveQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingQuiz(true);
    try {
      const url = editingQuizId
        ? `/api/teacher/quizzes/${editingQuizId}`
        : '/api/teacher/quizzes';
      const method = editingQuizId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          provinceId: quizProvFilter,
          category: qCategory,
          question: qText,
          options: qOpts,
          correctIndex: qCorrectIdx,
          explanation: qExplanation,
          imageUrl: qImage,
        }),
      });
      if (res.ok) {
        playSuccessChime();
        notify(editingQuizId ? 'Soal kuis diperbarui!' : 'Soal kuis baru ditambahkan!');
        setEditingQuizId(null);
        setQText('');
        setQOpts(['', '', '', '']);
        setQCorrectIdx(0);
        setQExplanation('');
        setQImage('');
        await onRefreshState();
      } else {
        const d = await res.json();
        notify(d.error || 'Gagal menyimpan soal.');
      }
    } finally {
      setSavingQuiz(false);
    }
  };

  const handleEditQuiz = (q: QuizQuestion) => {
    playTapSound();
    setEditingQuizId(q.id);
    setQuizProvFilter(q.provinceId);
    setQCategory(q.category);
    setQText(q.question);
    setQOpts([q.options[0], q.options[1], q.options[2], q.options[3]]);
    setQCorrectIdx(q.correctIndex);
    setQExplanation(q.explanation);
    setQImage(q.imageUrl || '');
  };

  const handleDeleteQuiz = async (id: string) => {
    const res = await fetch(`/api/teacher/quizzes/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      playTapSound();
      notify('Soal kuis dihapus.');
      await onRefreshState();
    }
  };

  // Chat moderation
  const handleDeleteChat = async (id: string) => {
    const res = await fetch(`/api/teacher/chats/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      playTapSound();
      notify('Pesan obrolan dihapus.');
      await onRefreshState();
    }
  };

  const handleSendTeacherBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    if (!teacherBroadcast.trim()) return;
    playTapSound();
    onSendChat(teacherBroadcast.trim());
    setTeacherBroadcast('');
  };

  // Settings & GAS Sync
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const res = await fetch('/api/teacher/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(setDraft),
      });
      if (res.ok) {
        playSuccessChime();
        notify('Pengaturan Guru/Admin & GAS tersimpan!');
        await onRefreshState();
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const handleSyncGasNow = async () => {
    setSyncingGas(true);
    try {
      // Save latest settings first
      await fetch('/api/teacher/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(setDraft),
      });
      const res = await fetch('/api/gas/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      notify(data.message || 'Sinkronisasi selesai.');
      await onRefreshState();
    } finally {
      setSyncingGas(false);
    }
  };

  // Teacher/User Account CRUD Handlers
  const handleSaveTeacherAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingAccount(true);
    try {
      const url = editingAccountId
        ? `/api/teacher/accounts/${editingAccountId}`
        : '/api/teacher/accounts';
      const method = editingAccountId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          username: accUsername,
          fullName: accFullName,
          roleLabel: accRoleLabel,
          avatarUrl: accAvatarUrl,
          password: accPassword || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        notify(data.error || 'Gagal menyimpan akun guru/user.');
        return;
      }
      playSuccessChime();
      notify(editingAccountId ? 'Akun guru/user diperbarui!' : 'Akun guru/user baru ditambahkan!');
      setEditingAccountId(null);
      setAccUsername('');
      setAccFullName('');
      setAccRoleLabel('Guru');
      setAccAvatarUrl('');
      setAccPassword('');
      await onRefreshState();
    } finally {
      setSavingAccount(false);
    }
  };

  const handleEditTeacherAccount = (acc: TeacherAccountPublic) => {
    playTapSound();
    setEditingAccountId(acc.id);
    setAccUsername(acc.username);
    setAccFullName(acc.fullName);
    setAccRoleLabel(acc.roleLabel);
    setAccAvatarUrl(acc.avatarUrl || '');
    setAccPassword('');
  };

  const handleDeleteTeacherAccount = async (id: string) => {
    const res = await fetch(`/api/teacher/accounts/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await res.json();
    if (!res.ok) {
      notify(data.error || 'Gagal menghapus akun.');
      return;
    }
    playTapSound();
    notify('Akun guru/user dihapus.');
    await onRefreshState();
  };

  const handleDownloadCsvBackup = () => {
    const headers = ['Peringkat', 'Nama', 'NISN', 'Kelas', 'Skor', 'Waktu (Detik)', 'Provinsi Dicapai', 'Status'];
    const rows = leaderboard.map((s, i) => [
      i + 1,
      `"${s.name.replace(/"/g, '""')}"`,
      `"${s.nisn}"`,
      `"${s.className}"`,
      s.totalScore,
      s.totalTimeSeconds,
      Math.min(38, s.unlockedProvinceOrder),
      s.finishedAt ? 'Selesai' : 'Aktif',
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Si-Bolang-Leaderboard-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Inline row component: Text input on the left + Image Upload (JPEG/PNG) BESIDE it!
  const renderFieldWithImageBeside = (
    label: string,
    textValue: string,
    onTextChange: (v: string) => void,
    imageField: keyof ProvinceProfile,
    imageValue?: string,
    descField?: keyof ProvinceProfile,
    descValue?: string
  ) => (
    <div className="surface-card rounded-2xl p-3.5 md:p-4 space-y-2.5">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-center">
        <div className="md:col-span-7">
          <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
            {label}
          </label>
          <input
            type="text"
            value={textValue}
            onChange={(e) => onTextChange(e.target.value)}
            className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
          />
        </div>

        {/* Upload Image Directly BESIDE the text field */}
        <div className="md:col-span-5 flex items-center gap-3 bg-[#FAF0DD] border-2 border-[#DFC092] rounded-xl p-2">
          <div className="w-14 h-12 rounded-lg bg-white border border-[#C89B6E] overflow-hidden flex items-center justify-center shrink-0">
            {imageValue ? (
              <img
                src={imageValue}
                alt={label}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            ) : (
              <ImagePlus className="w-5 h-5 text-[#8B5A33]" />
            )}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[11px] font-bold text-[#1E1008] truncate">
              Gambar {label} (JPEG/PNG)
            </div>
            <label className="mt-1 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#4A2E1B] text-[#FFFDF8] text-[11px] font-bold cursor-pointer hover:bg-[#6F4528]">
              <Upload className="w-3 h-3" />
              <span>{imageValue ? 'Ganti Gambar' : 'Unggah Gambar'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadProvImage(imageField, f);
                }}
              />
            </label>
          </div>
        </div>
      </div>

      {descField && (
        <div>
          <label className="block text-[11px] font-bold text-[#3A2213] mb-1">
            Penjelasan Lengkap {label}
          </label>
          <textarea
            rows={2}
            value={descValue || ''}
            onChange={(e) => updateProvField(descField, e.target.value)}
            className="w-full px-3.5 py-2 rounded-xl input-skeuo text-xs md:text-sm font-medium text-[#1E1008]"
          />
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen bg-[#FDF6E9] text-[#1E1008] flex flex-col pb-20">
      {/* Top Wood Header */}
      <header className="sticky top-0 z-30 surface-wood-header px-4 md:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <MascotAvatar
            imageUrl={settings.adminAvatarUrl}
            alt={settings.adminName}
            size="sm"
          />
          <div className="min-w-0">
            <div className="font-display font-bold text-sm md:text-base text-[#FFFDF8] truncate">
              Panel Guru · {settings.adminName}
            </div>
            <div className="text-[11px] font-semibold text-[#F4E4C9] truncate">
              Si Bolang Jelajah Negeri
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <AudioToggleBar compact />
          <button
            type="button"
            onClick={handleSyncGasNow}
            disabled={syncingGas}
            className="hidden sm:inline-flex btn-tactile btn-amber px-3 py-1.5 text-xs min-h-[38px]"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncingGas ? 'animate-spin' : ''}`} />
            <span>{syncingGas ? 'Menyinkronkan...' : 'Sync Google Sheet'}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="btn-tactile btn-cream px-3 py-1.5 text-xs min-h-[38px]"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline">Keluar</span>
          </button>
        </div>
      </header>

      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] bg-[#1E1008] text-[#FFFDF8] border-2 border-[#FBBF24] rounded-2xl px-4 py-3 text-sm font-bold shadow-xl text-center">
          {toast}
        </div>
      )}

      {/* Incoming Chat Notification Banner for Teacher */}
      {incomingChatAlert && activeTab !== 'chat' && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-16 right-3 md:right-6 z-50 max-w-sm w-[92%] surface-card rounded-2xl p-3 bg-[#FFF8E6] border-2 border-[#FBBF24] shadow-2xl flex items-start gap-3"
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
              <span>Chat Siswa Masuk</span>
              <span>·</span>
              <span className="truncate text-[#1E1008]">{incomingChatAlert.senderName}</span>
            </div>
            <p className="text-xs font-bold text-[#1E1008] line-clamp-2 mt-0.5">
              “{incomingChatAlert.text}”
            </p>
            <div className="text-[11px] font-extrabold text-[#1F9B54] mt-1">
              Klik untuk pantau obrolan →
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIncomingChatAlert(null)}
            aria-label="Tutup notifikasi chat"
            className="w-7 h-7 rounded-lg bg-[#EAD3AD] hover:bg-[#DFC092] text-[#1E1008] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Navigation Tabs (Desktop horizontal + Mobile bottom bar) */}
      <div className="hidden md:block bg-[#FAF0DD] border-b-2 border-[#DFC092] px-6">
        <div className="max-w-7xl mx-auto flex items-center gap-2 py-2 overflow-x-auto">
          {[
            { id: 'dashboard' as const, label: 'Dashboard & Leaderboard', icon: LayoutDashboard },
            { id: 'provinces' as const, label: 'Materi & Profil 38 Provinsi', icon: BookOpen },
            { id: 'students' as const, label: 'Database Pemain', icon: Users },
            { id: 'quizzes' as const, label: 'Editor Soal Kuis', icon: HelpCircle },
            { id: 'chat' as const, label: 'Pantau Chat', icon: MessageSquare },
            { id: 'accounts' as const, label: 'Akun Guru', icon: UserCog },
            { id: 'settings' as const, label: 'Pengaturan & GAS', icon: Settings },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  playTapSound();
                  setActiveTab(t.id);
                }}
                className={`relative px-4 py-2 rounded-xl font-display font-bold text-sm flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                  active
                    ? 'bg-[#4A2E1B] text-[#FFFDF8] shadow-[0_3px_0_#24130A]'
                    : 'text-[#2B1810] hover:bg-[#EAD3AD]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{t.label}</span>
                {t.id === 'chat' && unreadChatCount > 0 && (
                  <span className="ml-0.5 min-w-[20px] h-5 px-1.5 rounded-full bg-[#D94336] text-white text-[11px] font-mono font-bold flex items-center justify-center">
                    {unreadChatCount > 9 ? '9+' : unreadChatCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Container */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-3 md:px-6 py-5 space-y-6">
        {/* ================= TAB 1: DASHBOARD, REALTIME LEADERBOARD & WEEKLY PROGRESS CHART ================= */}
        {activeTab === 'dashboard' && (
          <div className="space-y-6">
            {/* KPI Row (High-contrast dark coffee text on cream cards) */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
              <div className="surface-card rounded-2xl p-4">
                <div className="text-xs font-extrabold text-[#4A2E1B]">Total Pemain Terdaftar</div>
                <div className="font-display text-2xl md:text-3xl font-bold text-[#1E1008] mt-1 tabular-nums">
                  {students.length} Siswa
                </div>
              </div>
              <div className="surface-card rounded-2xl p-4">
                <div className="text-xs font-extrabold text-[#4A2E1B]">Aktif Online Sekarang</div>
                <div className="font-display text-2xl md:text-3xl font-bold text-[#1F9B54] mt-1 tabular-nums">
                  {leaderboard.filter((s) => s.online).length} Online
                </div>
              </div>
              <div className="surface-card rounded-2xl p-4">
                <div className="text-xs font-extrabold text-[#4A2E1B]">Rata-rata Skor Kuis</div>
                <div className="font-display text-2xl md:text-3xl font-bold text-[#1E1008] mt-1 tabular-nums">
                  {students.length > 0
                    ? Math.round(students.reduce((acc, s) => acc + s.totalScore, 0) / students.length)
                    : 0}{' '}
                  Poin
                </div>
              </div>
              <div className="surface-card rounded-2xl p-4">
                <div className="text-xs font-extrabold text-[#4A2E1B]">Tamat Sabang – Merauke</div>
                <div className="font-display text-2xl md:text-3xl font-bold text-[#1E1008] mt-1 tabular-nums">
                  {students.filter((s) => s.finishedAt).length} Lulus
                </div>
              </div>
            </div>

            {/* Real-Time Leaderboard */}
            <section className="surface-parchment rounded-3xl p-4 md:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div>
                  <h2 className="font-display text-xl md:text-2xl font-bold text-[#1E1008]">
                    Leaderboard Real-Time Siswa
                  </h2>
                  <p className="text-xs md:text-sm font-bold text-[#3A2213]">
                    Ranking berdasarkan skor kuis & waktu pengerjaan. Uji coba unduh sertifikat tersedia bagi siswa yang mencapai ≥ {settings.certificateMinScore} poin.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadCsvBackup}
                  className="btn-tactile btn-cream px-4 py-2 text-xs min-h-[42px]"
                >
                  <Download className="w-4 h-4" />
                  <span>Ekspor CSV</span>
                </button>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[680px]">
                  <thead>
                    <tr className="border-b-2 border-[#D9B785] text-xs font-extrabold text-[#1E1008]">
                      <th className="py-3 px-3">Peringkat</th>
                      <th className="py-3 px-3">Nama Siswa</th>
                      <th className="py-3 px-3">Progres Jelajah</th>
                      <th className="py-3 px-3 text-right">Total XP</th>
                      <th className="py-3 px-3 text-right">Waktu</th>
                      <th className="py-3 px-3 text-center">Akurasi Soal</th>
                      <th className="py-3 px-3 text-right">Sertifikat A4</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EAD3AD] text-sm font-bold text-[#1E1008]">
                    {leaderboard.map((st, index) => {
                      const canDownloadCert =
                        Boolean(st.finishedAt) || st.totalScore >= settings.certificateMinScore;
                      const acc =
                        st.totalAnswers > 0
                          ? Math.round((st.correctAnswers / st.totalAnswers) * 100)
                          : 100;
                      const attemptedCount = Math.min(
                        38,
                        st.attemptedProvinceIds?.length ?? st.quizzesCompleted
                      );
                      const provName =
                        sortedProvinces.find(
                          (p) => p.order === Math.min(38, Math.max(1, st.currentProvinceOrder))
                        )?.name || 'Aceh';

                      return (
                        <tr key={st.id} className="hover:bg-[#FAF0DD]/70">
                          <td className="py-3 px-3 font-mono tabular-nums">#{index + 1}</td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5">
                              <StudentAvatarBadge
                                name={st.name}
                                avatarUrl={st.avatarUrl}
                                size="sm"
                              />
                              <div>
                                <div className="font-extrabold text-[#1E1008]">{st.name}</div>
                                <div className="text-[11px] font-semibold text-[#4A2E1B]">
                                  NISN {st.nisn} · {st.className} ·{' '}
                                  <span className={st.online ? 'text-[#1F9B54] font-bold' : ''}>
                                    {st.online ? 'Online' : 'Offline'}
                                  </span>
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs md:text-sm text-[#2B1810]">
                            {st.finishedAt
                              ? `38/38 Finish (Merauke)`
                              : `${attemptedCount}/38 Selesai · Di ${provName}`}
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#1E1008]">
                            {st.totalScore} XP
                          </td>
                          <td className="py-3 px-3 text-right font-mono tabular-nums text-[#2B1810]">
                            {formatSec(st.totalTimeSeconds)}
                          </td>
                          <td className="py-3 px-3 text-center font-mono tabular-nums">
                            {acc}% ({st.correctAnswers}/{st.totalAnswers})
                          </td>
                          <td className="py-3 px-3 text-right">
                            {canDownloadCert ? (
                              <button
                                type="button"
                                onClick={() => {
                                  playTapSound();
                                  setCertPreviewStudent(st);
                                }}
                                className="btn-tactile btn-emerald px-3 py-1.5 text-xs min-h-[38px]"
                              >
                                <Award className="w-3.5 h-3.5" />
                                <span>Sertifikat</span>
                              </button>
                            ) : (
                              <span className="text-xs font-semibold text-[#6F4528]">
                                Kurang {settings.certificateMinScore - st.totalScore} XP
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Weekly Learning Progress Chart */}
            <section className="surface-parchment rounded-3xl p-4 md:p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <div className="flex items-center gap-2.5">
                  <BarChart3 className="w-6 h-6 text-[#4A2E1B]" />
                  <div>
                    <h2 className="font-display text-xl font-bold text-[#1E1008]">
                      Laporan Kemajuan Belajar Mingguan
                    </h2>
                    <p className="text-xs font-bold text-[#3A2213]">
                      Grafik perkembangan skor harian & persentase akurasi jawaban kuis
                    </p>
                  </div>
                </div>

                <select
                  value={chartStudentId}
                  onChange={(e) => setChartStudentId(e.target.value)}
                  className="min-h-[42px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                >
                  <option value="ALL">Rata-rata Seluruh Kelas</option>
                  {students.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.className})
                    </option>
                  ))}
                </select>
              </div>

              {/* Detailed SVG Bar + Line Chart */}
              <div className="surface-card rounded-2xl p-4 overflow-x-auto">
                <svg viewBox="0 0 700 240" className="w-full min-w-[520px] h-56">
                  {/* Horizontal Gridlines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                    const y = 190 - ratio * 150;
                    return (
                      <g key={idx}>
                        <line
                          x1="50"
                          y1={y}
                          x2="670"
                          y2={y}
                          stroke="#E8D0A9"
                          strokeWidth="1"
                          strokeDasharray="4 4"
                        />
                        <text
                          x="42"
                          y={y + 4}
                          textAnchor="end"
                          fill="#3A2213"
                          fontSize="11"
                          fontWeight="700"
                        >
                          {Math.round(ratio * maxChartScore)}
                        </text>
                      </g>
                    );
                  })}

                  {/* Bars for Daily Score */}
                  {weeklyChartData.map((d, i) => {
                    const cx = 95 + i * 88;
                    const barH = (d.scoreEarned / maxChartScore) * 150;
                    const barY = 190 - barH;
                    return (
                      <g key={d.dayLabel}>
                        <rect
                          x={cx - 22}
                          y={barY}
                          width="44"
                          height={Math.max(4, barH)}
                          rx="8"
                          fill="#6F4528"
                        />
                        <text
                          x={cx}
                          y={barY - 6}
                          textAnchor="middle"
                          fill="#1E1008"
                          fontSize="11"
                          fontWeight="800"
                        >
                          {d.scoreEarned}
                        </text>
                        <text
                          x={cx}
                          y="214"
                          textAnchor="middle"
                          fill="#1E1008"
                          fontSize="12"
                          fontWeight="800"
                        >
                          {d.dayLabel}
                        </text>
                        <text
                          x={cx}
                          y="230"
                          textAnchor="middle"
                          fill="#1F9B54"
                          fontSize="10"
                          fontWeight="700"
                        >
                          {d.accuracyPercent}% Akurasi
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </section>
          </div>
        )}

        {/* ================= TAB 2: DATABASE PEMAIN (CRUD + PHOTO AVATAR) ================= */}
        {activeTab === 'students' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Form Create/Update Student */}
            <form
              onSubmit={handleSaveStudent}
              className="lg:col-span-5 surface-parchment rounded-3xl p-5 space-y-4"
            >
              <h2 className="font-display text-xl font-bold text-[#1E1008]">
                {editingStudentId ? 'Edit Data Siswa' : 'Tambah Pemain / Siswa Baru'}
              </h2>

              <div className="flex items-center gap-4">
                <StudentAvatarBadge name={sName || 'Siswa'} avatarUrl={sAvatar} size="lg" />
                <div>
                  <div className="text-xs font-extrabold text-[#1E1008] mb-1">
                    Foto Siswa (Otomatis jadi Avatar Game)
                  </div>
                  <label className="btn-tactile btn-cream px-3.5 py-2 text-xs min-h-[40px] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{sAvatar ? 'Ganti Foto' : 'Unggah Foto'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          const up = await uploadFile(f);
                          if (up) setSAvatar(up.url);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  Nama Lengkap Siswa (Username Login)
                </label>
                <input
                  type="text"
                  required
                  value={sName}
                  onChange={(e) => setSName(e.target.value)}
                  placeholder="Contoh: Aulia Rahma"
                  className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  NISN (Password Login Siswa)
                </label>
                <input
                  type="text"
                  required
                  value={sNisn}
                  onChange={(e) => setSNisn(e.target.value)}
                  placeholder="Contoh: 0123456789"
                  className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-mono font-bold text-[#1E1008]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  Kelas
                </label>
                <input
                  type="text"
                  value={sClass}
                  onChange={(e) => setSClass(e.target.value)}
                  placeholder="Contoh: Kelas 5A"
                  className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingStudent}
                  className="flex-1 btn-tactile btn-emerald min-h-[48px] text-sm"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingStudentId ? 'Simpan Perubahan' : 'Simpan Siswa'}</span>
                </button>
                {editingStudentId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingStudentId(null);
                      setSName('');
                      setSNisn('');
                      setSClass('Kelas 5A');
                      setSAvatar('');
                    }}
                    className="btn-tactile btn-cream px-4 min-h-[48px] text-sm"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>

            {/* Student List */}
            <div className="lg:col-span-7 surface-parchment rounded-3xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#1E1008]">
                Daftar Pemain Terdaftar ({students.length})
              </h3>
              <div className="space-y-3">
                {students.map((st) => (
                  <div
                    key={st.id}
                    className="surface-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <StudentAvatarBadge name={st.name} avatarUrl={st.avatarUrl} size="md" />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-base text-[#1E1008] truncate">
                          {st.name}
                        </div>
                        <div className="text-xs font-bold text-[#3A2213]">
                          NISN: <span className="font-mono">{st.nisn}</span> · {st.className} ·{' '}
                          <span className="font-mono">{st.totalScore} Poin</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleEditStudent(st)}
                        className="btn-tactile btn-cream px-3 py-1.5 text-xs min-h-[38px]"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResetStudentProgress(st)}
                        className="btn-tactile btn-amber px-3 py-1.5 text-xs min-h-[38px]"
                      >
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteStudent(st.id)}
                        className="btn-tactile btn-coral px-3 py-1.5 text-xs min-h-[38px]"
                        aria-label={`Hapus ${st.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 3: MATERI PEMBELAJARAN & PROFIL 38 PROVINSI ================= */}
        {activeTab === 'provinces' && currentProvObj && (
          <div className="space-y-5">
            {/* Browser Bar for All 38 Provinces */}
            <div className="surface-parchment rounded-3xl p-4 md:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-xl md:text-2xl font-bold text-[#1E1008]">
                    Materi Pembelajaran & Profil 38 Provinsi
                  </h2>
                  <p className="text-xs md:text-sm font-bold text-[#3A2213]">
                    Pilih provinsi untuk membaca materi pembelajaran lengkap atau ubah teks, unggah gambar (JPEG/PNG), dan file PDF/DOC.
                  </p>
                </div>

                {/* Mode Toggle: Bahan Pembelajaran vs Edit Materi */}
                <div className="flex items-center gap-1.5 p-1 bg-[#EAD3AD] rounded-2xl border-2 border-[#D4B07A]">
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setProvViewMode('learn');
                    }}
                    className={`px-4 py-2 rounded-xl font-display font-bold text-xs md:text-sm cursor-pointer transition-all ${
                      provViewMode === 'learn'
                        ? 'bg-[#4A2E1B] text-[#FFFDF8] shadow-[0_2px_0_#24130A]'
                        : 'text-[#2B1810] hover:bg-[#F4E4C9]'
                    }`}
                  >
                    Bahan Pembelajaran
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playTapSound();
                      setProvViewMode('edit');
                    }}
                    className={`px-4 py-2 rounded-xl font-display font-bold text-xs md:text-sm cursor-pointer transition-all ${
                      provViewMode === 'edit'
                        ? 'bg-[#4A2E1B] text-[#FFFDF8] shadow-[0_2px_0_#24130A]'
                        : 'text-[#2B1810] hover:bg-[#F4E4C9]'
                    }`}
                  >
                    Edit & Unggah Gambar
                  </button>
                </div>
              </div>

              {/* Search & Island Filter */}
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                <div className="md:col-span-5 relative">
                  <Search className="w-4 h-4 text-[#6F4528] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={provSearch}
                    onChange={(e) => setProvSearch(e.target.value)}
                    placeholder="Cari provinsi, ibu kota, rumah adat..."
                    className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl input-skeuo text-sm font-semibold text-[#1E1008]"
                  />
                </div>
                <div className="md:col-span-7 flex items-center gap-1.5 overflow-x-auto pb-1">
                  {['ALL', 'Sumatera', 'Jawa', 'Bali & Nusa Tenggara', 'Kalimantan', 'Sulawesi', 'Maluku', 'Papua'].map(
                    (isl) => (
                      <button
                        key={isl}
                        type="button"
                        onClick={() => setProvIslandFilter(isl)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer border ${
                          provIslandFilter === isl
                            ? 'bg-[#4A2E1B] text-[#FFFDF8] border-[#24130A]'
                            : 'bg-white text-[#2B1810] border-[#DFC092] hover:bg-[#FAF0DD]'
                        }`}
                      >
                        {isl === 'ALL' ? 'Semua (38)' : isl}
                      </button>
                    )
                  )}
                </div>
              </div>

              {/* Quick Province Strip */}
              <div className="flex items-center gap-2 overflow-x-auto pb-2">
                {sortedProvinces
                  .filter((p) => {
                    const matchIsland = provIslandFilter === 'ALL' || p.island === provIslandFilter;
                    const q = provSearch.trim().toLowerCase();
                    const matchQ =
                      !q ||
                      p.name.toLowerCase().includes(q) ||
                      p.capital.toLowerCase().includes(q) ||
                      p.traditionalHouse.toLowerCase().includes(q);
                    return matchIsland && matchQ;
                  })
                  .map((p) => {
                    const active = p.id === currentProvObj.id;
                    const lockState = p.lockStatus || 'sequential';
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          playTapSound();
                          setSelectedProvId(p.id);
                          setProvDraft(null);
                          setShowProvDocPreview(true);
                        }}
                        className={`px-3 py-2 rounded-xl border-2 text-xs font-bold whitespace-nowrap shrink-0 flex items-center gap-1.5 cursor-pointer transition-all ${
                          active
                            ? 'bg-[#FBBF24] border-[#2B1810] text-[#1E1008] shadow-[0_3px_0_#A56704]'
                            : lockState === 'locked'
                              ? 'bg-[#FDE8E8] border-[#E57373] text-[#991B1B] hover:bg-[#FAD2D2]'
                              : lockState === 'open'
                                ? 'bg-[#E0F2FE] border-[#38BDF8] text-[#0369A1] hover:bg-[#BAE6FD]'
                                : 'bg-white border-[#DFC092] text-[#2B1810] hover:bg-[#FAF0DD]'
                        }`}
                      >
                        <span>{p.iconEmoji}</span>
                        <span className="font-mono">#{p.order}</span>
                        <span>{p.name}</span>
                        {lockState === 'locked' && <Lock className="w-3 h-3 shrink-0" />}
                        {lockState === 'open' && <Unlock className="w-3 h-3 shrink-0" />}
                      </button>
                    );
                  })}
              </div>

              {/* Bulk Province Lock / Unlock Bar */}
              <div className="pt-2 border-t border-[#E8D0A9] flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-[#3A2213]">
                  Kontrol Akses ({provIslandFilter === 'ALL' ? 'Semua 38 Provinsi' : `Pulau ${provIslandFilter}`}):
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleBulkProvinceLock('open')}
                    className="btn-tactile btn-emerald px-3 py-1.5 text-xs min-h-[36px]"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    <span>Buka Semua</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkProvinceLock('sequential')}
                    className="btn-tactile btn-cream px-3 py-1.5 text-xs min-h-[36px]"
                  >
                    <Compass className="w-3.5 h-3.5" />
                    <span>Mode Urut Peta</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleBulkProvinceLock('locked')}
                    className="btn-tactile btn-coral px-3 py-1.5 text-xs min-h-[36px]"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>Kunci Semua</span>
                  </button>
                </div>
              </div>
            </div>

            {/* MODE A: RICH LEARNING MATERIAL DISPLAY (BAHAN PEMBELAJARAN) */}
            {provViewMode === 'learn' ? (
              <div className="surface-parchment rounded-3xl p-5 md:p-7 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-[#E8D0A9]">
                  <div className="flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-[#FBBF24] border-2 border-[#2B1810] flex items-center justify-center text-3xl shadow-[0_4px_0_#A56704]">
                      {currentProvObj.iconImage ? (
                        <img
                          src={currentProvObj.iconImage}
                          alt={currentProvObj.name}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 object-cover rounded-lg"
                        />
                      ) : (
                        currentProvObj.iconEmoji
                      )}
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-[#6F4528]">
                        Materi Provinsi #{currentProvObj.order} · Pulau {currentProvObj.island}
                      </div>
                      <h3 className="font-display text-2xl md:text-3xl font-bold text-[#1E1008]">
                        Provinsi {currentProvObj.name}
                      </h3>
                      <div className="text-sm font-bold text-[#3A2213]">
                        Ibu Kota: {currentProvObj.capital} · Bahasa Daerah: {currentProvObj.localLanguage}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {/* Individual Lock/Unlock Toggle */}
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EAD3AD] border border-[#C89B6E]">
                      {(
                        [
                          { id: 'open' as const, label: 'Buka', icon: Unlock },
                          { id: 'sequential' as const, label: 'Urut', icon: Compass },
                          { id: 'locked' as const, label: 'Kunci', icon: Lock },
                        ] as const
                      ).map((opt) => {
                        const OptIcon = opt.icon;
                        const isSelected = (currentProvObj.lockStatus || 'sequential') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSetProvinceLock(currentProvObj.id, opt.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                              isSelected
                                ? opt.id === 'locked'
                                  ? 'bg-[#C62828] text-white'
                                  : opt.id === 'open'
                                    ? 'bg-[#1F9B54] text-white'
                                    : 'bg-[#4A2E1B] text-[#FFFDF8]'
                                : 'text-[#2B1810] hover:bg-[#FAF0DD]'
                            }`}
                          >
                            <OptIcon className="w-3.5 h-3.5" />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        playTapSound();
                        setProvViewMode('edit');
                      }}
                      className="btn-tactile btn-coffee px-4 py-2.5 text-sm min-h-[44px]"
                    >
                      <Pencil className="w-4 h-4" />
                      <span>Edit Materi & Gambar</span>
                    </button>
                  </div>
                </div>

                {/* Sahabat Pemandu Wisata Preview (Mode A) */}
                {(() => {
                  const previewGuide = resolveProvinceGuide(currentProvObj);
                  return (
                    <div className="surface-card rounded-2xl p-4 bg-[#FFFDF8] flex flex-col sm:flex-row sm:items-center gap-4">
                      <ProvinceGuideAvatar
                        name={previewGuide.name}
                        avatarUrl={previewGuide.avatarUrl}
                        size="md"
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="text-xs font-extrabold text-[#1F9B54] flex flex-wrap items-center gap-2">
                          <span>Sahabat Pemandu Wisata</span>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#6F4528]">{previewGuide.title}</span>
                          {!previewGuide.avatarUrl && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-[#9A5B04]">Avatar belum diunggah (pakai ilustrasi bawaan)</span>
                            </>
                          )}
                        </div>
                        <div className="font-display text-lg font-bold text-[#1E1008]">
                          {previewGuide.name}
                        </div>
                        <p className="text-sm font-medium text-[#2B1810] leading-relaxed">
                          “{previewGuide.greeting}”
                        </p>
                      </div>
                    </div>
                  );
                })()}

                {(currentProvObj.provinceImage || currentProvObj.capitalImage) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {currentProvObj.provinceImage && (
                      <div className="surface-card rounded-2xl p-3">
                        <img
                          src={currentProvObj.provinceImage}
                          alt={`Peta ${currentProvObj.name}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-48 object-cover rounded-xl"
                        />
                        <div className="text-xs font-extrabold text-[#1E1008] mt-2 text-center">
                          Peta / Ikon Provinsi {currentProvObj.name}
                        </div>
                      </div>
                    )}
                    {currentProvObj.capitalImage && (
                      <div className="surface-card rounded-2xl p-3">
                        <img
                          src={currentProvObj.capitalImage}
                          alt={`Ibu Kota ${currentProvObj.capital}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-48 object-cover rounded-xl"
                        />
                        <div className="text-xs font-extrabold text-[#1E1008] mt-2 text-center">
                          Ikon Ibu Kota: {currentProvObj.capital}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* 5 Rich Learning Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {[
                    {
                      label: 'Rumah Adat',
                      title: currentProvObj.traditionalHouse,
                      desc: currentProvObj.traditionalHouseDesc,
                      img: currentProvObj.traditionalHouseImage,
                    },
                    {
                      label: 'Pakaian Adat',
                      title: currentProvObj.traditionalClothes,
                      desc: currentProvObj.traditionalClothesDesc,
                      img: currentProvObj.traditionalClothesImage,
                    },
                    {
                      label: 'Senjata Tradisional',
                      title: currentProvObj.traditionalWeapon,
                      desc: currentProvObj.traditionalWeaponDesc,
                      img: currentProvObj.traditionalWeaponImage,
                    },
                    {
                      label: 'Makanan Khas Daerah',
                      title: currentProvObj.traditionalFood,
                      desc: currentProvObj.traditionalFoodDesc,
                      img: currentProvObj.traditionalFoodImage,
                    },
                    {
                      label: 'Tarian Daerah',
                      title: currentProvObj.traditionalDance,
                      desc: currentProvObj.traditionalDanceDesc,
                      img: currentProvObj.traditionalDanceImage,
                    },
                  ].map((item) => (
                    <article key={item.label} className="surface-card rounded-2xl p-4 flex flex-col gap-2">
                      {item.img && (
                        <img
                          src={item.img}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-40 object-cover rounded-xl border border-[#DFC092]"
                        />
                      )}
                      <div className="text-xs font-extrabold text-[#6F4528]">{item.label}</div>
                      <h4 className="font-display text-lg font-bold text-[#1E1008]">
                        {item.title}
                      </h4>
                      <p className="text-sm font-medium text-[#2B1810] leading-relaxed">
                        {item.desc}
                      </p>
                    </article>
                  ))}
                </div>

                {/* Sejarah Singkat & Budaya Khas */}
                <div className="surface-card rounded-2xl p-5 space-y-4">
                  <div>
                    <div className="text-xs font-extrabold text-[#6F4528]">Sejarah Singkat Provinsi</div>
                    <p className="text-sm md:text-base font-medium text-[#1E1008] leading-relaxed mt-1">
                      {currentProvObj.shortHistory}
                    </p>
                  </div>
                  <div className="pt-3 border-t border-[#E8D0A9]">
                    <div className="text-xs font-extrabold text-[#6F4528]">Budaya Khas Daerah</div>
                    <p className="text-sm md:text-base font-medium text-[#1E1008] leading-relaxed mt-1">
                      {currentProvObj.distinctCulture}
                    </p>
                  </div>
                  {currentProvObj.studyDocumentUrl && (
                    <div className="pt-3 border-t border-[#E8D0A9]">
                      {showProvDocPreview ? (
                        <InlineDocumentViewer
                          url={currentProvObj.studyDocumentUrl}
                          fileName={currentProvObj.studyDocumentName}
                          token={token}
                          provinceName={currentProvObj.name}
                          onClose={() => {
                            playTapSound();
                            setShowProvDocPreview(false);
                          }}
                        />
                      ) : (
                        <div className="surface-card rounded-2xl p-3.5 bg-[#FFFDF8] flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs md:text-sm font-bold text-[#1E1008]">
                            Lampiran Materi: {currentProvObj.studyDocumentName || 'Dokumen Materi'}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              playTapSound();
                              setShowProvDocPreview(true);
                            }}
                            className="btn-tactile btn-emerald px-4 py-2 text-xs min-h-[38px]"
                          >
                            <FileText className="w-4 h-4" />
                            <span>Lihat Materi PDF</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* MODE B: INLINE-BESIDE IMAGE UPLOAD & EDITOR */
              <div className="surface-parchment rounded-3xl p-4 md:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-xl font-bold text-[#1E1008]">
                      Edit Profil #{currentProvObj.order} · {currentProvObj.name}
                    </h3>
                    <p className="text-xs font-bold text-[#3A2213]">
                      Setiap kolom teks memiliki tombol unggah gambar (JPEG/PNG) tepat di sampingnya, plus unggah dokumen PDF/DOC.
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 p-1 rounded-xl bg-[#EAD3AD] border border-[#C89B6E]">
                      {(
                        [
                          { id: 'open' as const, label: 'Buka', icon: Unlock },
                          { id: 'sequential' as const, label: 'Urut', icon: Compass },
                          { id: 'locked' as const, label: 'Kunci', icon: Lock },
                        ] as const
                      ).map((opt) => {
                        const OptIcon = opt.icon;
                        const isSelected = (currentProvObj.lockStatus || 'sequential') === opt.id;
                        return (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => handleSetProvinceLock(currentProvObj.id, opt.id)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 cursor-pointer transition-colors ${
                              isSelected
                                ? opt.id === 'locked'
                                  ? 'bg-[#C62828] text-white'
                                  : opt.id === 'open'
                                    ? 'bg-[#1F9B54] text-white'
                                    : 'bg-[#4A2E1B] text-[#FFFDF8]'
                                : 'text-[#2B1810] hover:bg-[#FAF0DD]'
                            }`}
                          >
                            <OptIcon className="w-3.5 h-3.5" />
                            <span>{opt.label}</span>
                          </button>
                        );
                      })}
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveProvince}
                      disabled={savingProv}
                      className="btn-tactile btn-emerald px-5 min-h-[44px] text-sm"
                    >
                      <Save className="w-4 h-4" />
                      <span>{savingProv ? 'Menyimpan...' : 'Simpan Provinsi'}</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {/* Sahabat Pemandu Wisata Editor & Avatar Upload */}
                  {(() => {
                    const resolvedGuide = resolveProvinceGuide(currentProvObj);
                    return (
                      <div className="surface-card rounded-2xl p-4 bg-[#FFFDF8] space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-3.5 min-w-0">
                            <ProvinceGuideAvatar
                              name={resolvedGuide.name}
                              avatarUrl={currentProvObj.guideAvatarUrl}
                              size="md"
                            />
                            <div className="min-w-0">
                              <div className="text-xs font-extrabold text-[#1F9B54]">
                                Sahabat Pemandu Wisata · {currentProvObj.name}
                              </div>
                              <div className="text-sm font-bold text-[#1E1008] truncate">
                                {resolvedGuide.name}
                              </div>
                              <div className="text-xs font-semibold text-[#5B3E2B]">
                                Avatar teman baru yang menemani & memandu siswa saat mengunjungi provinsi ini.
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <label className="btn-tactile btn-amber px-3.5 py-2 text-xs min-h-[42px] cursor-pointer whitespace-nowrap shrink-0">
                              <ImagePlus className="w-4 h-4" />
                              <span>{currentProvObj.guideAvatarUrl ? 'Ganti Avatar Sahabat' : 'Unggah Avatar Sahabat'}</span>
                              <input
                                type="file"
                                accept="image/png,image/jpeg,image/webp"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) handleUploadProvImage('guideAvatarUrl', f);
                                  e.currentTarget.value = '';
                                }}
                              />
                            </label>
                            {currentProvObj.guideAvatarUrl && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const updated = { ...currentProvObj, guideAvatarUrl: '' };
                                  setProvDraft(updated);
                                  const ok = await persistProvincePayload(updated);
                                  if (ok) {
                                    playTapSound();
                                    setProvDraft(null);
                                    await onRefreshState();
                                    notify('Avatar sahabat dikembalikan ke ilustrasi bawaan.');
                                  }
                                }}
                                className="btn-tactile btn-coral px-3 py-2 text-xs min-h-[42px] whitespace-nowrap shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Hapus Avatar</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#E8D0A9]">
                          <div>
                            <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                              Nama Sahabat Pemandu Wisata
                            </label>
                            <input
                              type="text"
                              value={currentProvObj.guideName ?? ''}
                              onChange={(e) => updateProvField('guideName', e.target.value)}
                              placeholder={`Default: ${resolvedGuide.name}`}
                              className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                              Sapaan Pemandu Saat Siswa Berkunjung
                            </label>
                            <input
                              type="text"
                              value={currentProvObj.guideGreeting ?? ''}
                              onChange={(e) => updateProvField('guideGreeting', e.target.value)}
                              placeholder="Kosongkan untuk sapaan ramah otomatis..."
                              className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-medium text-[#1E1008]"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })()}

                  {renderFieldWithImageBeside(
                    'Nama Provinsi',
                    currentProvObj.name,
                    (v) => updateProvField('name', v),
                    'provinceImage',
                    currentProvObj.provinceImage
                  )}

                  {renderFieldWithImageBeside(
                    'Ibu Kota Provinsi',
                    currentProvObj.capital,
                    (v) => updateProvField('capital', v),
                    'capitalImage',
                    currentProvObj.capitalImage
                  )}

                  {renderFieldWithImageBeside(
                    'Ikon Emoji Daerah',
                    currentProvObj.iconEmoji,
                    (v) => updateProvField('iconEmoji', v),
                    'iconImage',
                    currentProvObj.iconImage
                  )}

                  {renderFieldWithImageBeside(
                    'Rumah Adat',
                    currentProvObj.traditionalHouse,
                    (v) => updateProvField('traditionalHouse', v),
                    'traditionalHouseImage',
                    currentProvObj.traditionalHouseImage,
                    'traditionalHouseDesc',
                    currentProvObj.traditionalHouseDesc
                  )}

                  {renderFieldWithImageBeside(
                    'Pakaian Adat',
                    currentProvObj.traditionalClothes,
                    (v) => updateProvField('traditionalClothes', v),
                    'traditionalClothesImage',
                    currentProvObj.traditionalClothesImage,
                    'traditionalClothesDesc',
                    currentProvObj.traditionalClothesDesc
                  )}

                  {renderFieldWithImageBeside(
                    'Senjata Tradisional',
                    currentProvObj.traditionalWeapon,
                    (v) => updateProvField('traditionalWeapon', v),
                    'traditionalWeaponImage',
                    currentProvObj.traditionalWeaponImage,
                    'traditionalWeaponDesc',
                    currentProvObj.traditionalWeaponDesc
                  )}

                  {renderFieldWithImageBeside(
                    'Makanan Khas Daerah',
                    currentProvObj.traditionalFood,
                    (v) => updateProvField('traditionalFood', v),
                    'traditionalFoodImage',
                    currentProvObj.traditionalFoodImage,
                    'traditionalFoodDesc',
                    currentProvObj.traditionalFoodDesc
                  )}

                  {renderFieldWithImageBeside(
                    'Tarian Daerah',
                    currentProvObj.traditionalDance,
                    (v) => updateProvField('traditionalDance', v),
                    'traditionalDanceImage',
                    currentProvObj.traditionalDanceImage,
                    'traditionalDanceDesc',
                    currentProvObj.traditionalDanceDesc
                  )}

                  <div className="surface-card rounded-2xl p-4 space-y-3">
                    <div>
                      <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                        Bahasa Daerah
                      </label>
                      <input
                        type="text"
                        value={currentProvObj.localLanguage}
                        onChange={(e) => updateProvField('localLanguage', e.target.value)}
                        className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                        Sejarah Singkat Provinsi
                      </label>
                      <textarea
                        rows={3}
                        value={currentProvObj.shortHistory}
                        onChange={(e) => updateProvField('shortHistory', e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl input-skeuo text-sm font-medium text-[#1E1008]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                        Budaya Khas Daerah
                      </label>
                      <textarea
                        rows={2}
                        value={currentProvObj.distinctCulture}
                        onChange={(e) => updateProvField('distinctCulture', e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl input-skeuo text-sm font-medium text-[#1E1008]"
                      />
                    </div>

                    <div className="pt-2 border-t border-[#E8D0A9] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-[#4A2E1B] text-[#FBBF24] flex items-center justify-center">
                          <FileText className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="text-xs font-extrabold text-[#1E1008]">
                            Unggah File Dokumen Materi (PDF / DOC / DOCX)
                          </div>
                          <div className="text-xs font-semibold text-[#3A2213]">
                            {currentProvObj.studyDocumentName || 'Belum ada dokumen terlampir'}
                          </div>
                        </div>
                      </div>
                      <label className="btn-tactile btn-coffee px-4 py-2 text-xs min-h-[42px] cursor-pointer">
                        <Upload className="w-4 h-4" />
                        <span>Unggah PDF / DOC</span>
                        <input
                          type="file"
                          accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadProvDoc(f);
                            e.currentTarget.value = '';
                          }}
                        />
                      </label>
                    </div>

                    {currentProvObj.studyDocumentUrl && (
                      <div className="pt-2">
                        <InlineDocumentViewer
                          url={currentProvObj.studyDocumentUrl}
                          fileName={currentProvObj.studyDocumentName}
                          token={token}
                          provinceName={currentProvObj.name}
                          compact
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= TAB 4: EDITOR SOAL KUIS ================= */}
        {activeTab === 'quizzes' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveQuiz}
              className="lg:col-span-5 surface-parchment rounded-3xl p-5 space-y-3.5"
            >
              <h2 className="font-display text-xl font-bold text-[#1E1008]">
                {editingQuizId ? 'Edit Soal Kuis' : 'Tambah Soal Kuis Provinsi'}
              </h2>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  Provinsi Tujuan
                </label>
                <select
                  value={quizProvFilter}
                  onChange={(e) => setQuizProvFilter(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                >
                  {sortedProvinces.map((p) => (
                    <option key={p.id} value={p.id}>
                      #{p.order} · {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  Kategori Soal
                </label>
                <select
                  value={qCategory}
                  onChange={(e) => setQCategory(e.target.value as QuizCategory)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                >
                  <option value="Rumah Adat">Rumah Adat</option>
                  <option value="Pakaian Adat">Pakaian Adat</option>
                  <option value="Senjata Tradisional">Senjata Tradisional</option>
                  <option value="Makanan & Tarian">Makanan & Tarian</option>
                  <option value="Sejarah & Budaya">Sejarah & Budaya</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  Teks Pertanyaan
                </label>
                <textarea
                  rows={2}
                  required
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  placeholder="Tulis pertanyaan budaya / sejarah provinsi..."
                  className="w-full px-3.5 py-2 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs font-extrabold text-[#1E1008]">
                  Pilihan Jawaban (Pilih tombol radio untuk jawaban benar)
                </div>
                {(['A', 'B', 'C', 'D'] as const).map((letter, idx) => (
                  <div key={letter} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="correctOpt"
                      checked={qCorrectIdx === idx}
                      onChange={() => setQCorrectIdx(idx)}
                      className="w-4 h-4 accent-[#1F9B54]"
                    />
                    <span className="font-display font-bold text-xs w-4">{letter}</span>
                    <input
                      type="text"
                      required
                      value={qOpts[idx]}
                      onChange={(e) => {
                        const next: [string, string, string, string] = [...qOpts] as [string, string, string, string];
                        next[idx] = e.target.value;
                        setQOpts(next);
                      }}
                      placeholder={`Pilihan ${letter}`}
                      className="flex-1 min-h-[40px] px-3 rounded-xl input-skeuo text-sm font-semibold text-[#1E1008]"
                    />
                  </div>
                ))}
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  Penjelasan Jawaban Lengkap
                </label>
                <textarea
                  rows={2}
                  value={qExplanation}
                  onChange={(e) => setQExplanation(e.target.value)}
                  placeholder="Penjelasan singkat yang muncul setelah siswa menjawab..."
                  className="w-full px-3.5 py-2 rounded-xl input-skeuo text-xs md:text-sm font-medium text-[#1E1008]"
                />
              </div>

              <div className="flex items-center justify-between gap-2">
                <label className="btn-tactile btn-cream px-3 py-2 text-xs min-h-[40px] cursor-pointer">
                  <ImagePlus className="w-4 h-4" />
                  <span>{qImage ? 'Ganti Gambar Soal' : 'Tambah Gambar Soal'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) {
                        const up = await uploadFile(f);
                        if (up) setQImage(up.url);
                      }
                    }}
                  />
                </label>
                {qImage && (
                  <img
                    src={qImage}
                    alt="Preview Soal"
                    referrerPolicy="no-referrer"
                    className="w-12 h-10 object-cover rounded-lg border border-[#C89B6E]"
                  />
                )}
              </div>

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingQuiz}
                  className="flex-1 btn-tactile btn-emerald min-h-[46px] text-sm"
                >
                  <Plus className="w-4 h-4" />
                  <span>{editingQuizId ? 'Simpan Edit' : 'Simpan Soal Kuis'}</span>
                </button>
                {editingQuizId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingQuizId(null);
                      setQText('');
                      setQOpts(['', '', '', '']);
                      setQExplanation('');
                      setQImage('');
                    }}
                    className="btn-tactile btn-cream px-4 min-h-[46px] text-sm"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-7 surface-parchment rounded-3xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#1E1008]">
                Daftar Soal — {sortedProvinces.find((p) => p.id === quizProvFilter)?.name} ({filteredQuizzes.length} Soal)
              </h3>
              <div className="space-y-3">
                {filteredQuizzes.map((q, i) => (
                  <div key={q.id} className="surface-card rounded-2xl p-4 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs font-extrabold text-[#6F4528]">
                          Soal #{i + 1} · {q.category}
                        </div>
                        <div className="font-display font-bold text-base text-[#1E1008] mt-0.5">
                          {q.question}
                        </div>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditQuiz(q)}
                          className="btn-tactile btn-cream px-2.5 py-1.5 text-xs min-h-[36px]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteQuiz(q.id)}
                          className="btn-tactile btn-coral px-2.5 py-1.5 text-xs min-h-[36px]"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs font-semibold">
                      {q.options.map((opt, idx) => (
                        <div
                          key={idx}
                          className={`px-2.5 py-1.5 rounded-lg border ${
                            idx === q.correctIndex
                              ? 'bg-[#E8F8EE] border-[#1F9B54] text-[#136B37] font-bold'
                              : 'bg-[#FAF0DD] border-[#DFC092] text-[#2B1810]'
                          }`}
                        >
                          {['A', 'B', 'C', 'D'][idx]}. {opt}
                        </div>
                      ))}
                    </div>
                    {q.explanation && (
                      <p className="text-xs font-medium text-[#3A2213]">
                        Penjelasan: {q.explanation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 5: PANTAU CHAT / OBROLAN SISWA REAL-TIME ================= */}
        {activeTab === 'chat' && (
          <div className="surface-parchment rounded-3xl p-4 md:p-6 flex flex-col h-[72vh]">
            <div className="pb-3 border-b-2 border-[#E8D0A9] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <ShieldAlert className="w-6 h-6 text-[#4A2E1B]" />
                <div>
                  <h2 className="font-display text-xl font-bold text-[#1E1008]">
                    Pantau Obrolan Siswa Real-Time
                  </h2>
                  <p className="text-xs font-bold text-[#3A2213]">
                    Awasi komunikasi antar siswa secara langsung dan hapus pesan yang kurang pantas.
                  </p>
                </div>
              </div>
              <span className="text-xs font-mono font-bold text-[#1F9B54]">
                {chats.length} Pesan Tercatat
              </span>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-2.5">
              {chats.map((msg) => (
                <div
                  key={msg.id}
                  className={`surface-card rounded-2xl p-3 flex items-start justify-between gap-3 ${
                    msg.senderRole === 'teacher' ? 'bg-[#FFF5D6]' : ''
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <StudentAvatarBadge
                      name={msg.senderName}
                      avatarUrl={msg.senderAvatar}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-[#1E1008] flex flex-wrap items-center gap-2">
                        <span>{msg.senderName}</span>
                        <span className="text-[#6F4528]">
                          {msg.senderRole === 'teacher' ? '(Guru)' : `(Prov #${msg.provinceOrder || 1})`}
                        </span>
                        <span className="font-mono text-[11px] text-[#5B3E2B]">
                          {new Date(msg.createdAt).toLocaleTimeString('id-ID', {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-sm font-medium text-[#1E1008] mt-0.5 break-words">
                        {msg.text}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDeleteChat(msg.id)}
                    className="btn-tactile btn-coral px-2.5 py-1.5 text-xs min-h-[36px] shrink-0"
                    title="Hapus pesan"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSendTeacherBroadcast}
              className="pt-3 border-t-2 border-[#E8D0A9] flex gap-2"
            >
              <input
                type="text"
                value={teacherBroadcast}
                onChange={(e) => setTeacherBroadcast(e.target.value)}
                placeholder="Kirim pengumuman atau arahan ke ruang chat siswa..."
                className="flex-1 min-h-[48px] px-4 rounded-2xl input-skeuo text-sm font-semibold text-[#1E1008]"
              />
              <button type="submit" className="btn-tactile btn-coffee px-5 min-h-[48px] text-sm">
                Kirim Pengumuman
              </button>
            </form>
          </div>
        )}

        {/* ================= TAB 6: PENGATURAN ADMIN, BUBBLE WELCOME & GOOGLE SHEETS (GAS) ================= */}
        {activeTab === 'settings' && (
          <form onSubmit={handleSaveSettings} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Admin Mascot Photo & Welcome Bubble */}
            <div className="lg:col-span-6 surface-parchment rounded-3xl p-5 space-y-4">
              <h2 className="font-display text-xl font-bold text-[#1E1008]">
                Ikon Game Halaman Login & Bubble Sambutan
              </h2>

              <div className="flex items-center gap-4">
                <MascotAvatar imageUrl={setDraft.adminAvatarUrl} size="lg" />
                <div className="space-y-2">
                  <div className="text-xs font-extrabold text-[#1E1008]">
                    Foto Guru/Admin (Tampil sebagai Bubblehead 3D di Login)
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <label className="btn-tactile btn-coffee px-3.5 py-2 text-xs min-h-[40px] cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Unggah Foto Admin</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        className="hidden"
                        onChange={async (e) => {
                          const f = e.target.files?.[0];
                          if (f) {
                            const up = await uploadFile(f);
                            if (up) setSetDraft((d) => ({ ...d, adminAvatarUrl: up.url }));
                          }
                        }}
                      />
                    </label>
                    {setDraft.adminAvatarUrl && (
                      <button
                        type="button"
                        onClick={() => setSetDraft((d) => ({ ...d, adminAvatarUrl: '' }))}
                        className="btn-tactile btn-cream px-3 py-2 text-xs min-h-[40px]"
                      >
                        Pakai Maskot Bawaan
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  Nama Guru / Admin
                </label>
                <input
                  type="text"
                  value={setDraft.adminName}
                  onChange={(e) => setSetDraft((d) => ({ ...d, adminName: e.target.value }))}
                  className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  Teks Bubble Selamat Datang (Halaman Login)
                </label>
                <textarea
                  rows={3}
                  value={setDraft.welcomeBubbleText}
                  onChange={(e) =>
                    setSetDraft((d) => ({ ...d, welcomeBubbleText: e.target.value }))
                  }
                  className="w-full px-3.5 py-2 rounded-xl input-skeuo text-sm font-semibold text-[#1E1008]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  Nilai Minimum Kelulusan Sertifikat A4
                </label>
                <input
                  type="number"
                  min={0}
                  value={setDraft.certificateMinScore}
                  onChange={(e) =>
                    setSetDraft((d) => ({
                      ...d,
                      certificateMinScore: Math.max(0, Number(e.target.value)),
                    }))
                  }
                  className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-mono font-bold text-[#1E1008]"
                />
              </div>

              <button
                type="submit"
                disabled={savingSettings}
                className="w-full btn-tactile btn-emerald min-h-[48px] text-sm"
              >
                <Save className="w-4 h-4" />
                <span>{savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan Tampilan'}</span>
              </button>
            </div>

            {/* Right: Google Sheets (GAS) Auto-Generator & Auto-Sync on Close */}
            <div className="lg:col-span-6 surface-parchment rounded-3xl p-5 space-y-4">
              <h2 className="font-display text-xl font-bold text-[#1E1008]">
                Database Google Sheets (GAS) Terintegrasi Otomatis
              </h2>
              <p className="text-xs md:text-sm font-semibold text-[#3A2213] leading-relaxed">
                Sistem akan membuat 7 tab Google Sheet otomatis (Siswa, Provinsi, Lampiran_Materi, Kuis, Skor_Leaderboard, Laporan_Mingguan, Obrolan), menyimpan file PDF/DOC terlampir ke Google Drive + tautannya di Sheet, dan memperbarui data otomatis saat aplikasi ditutup.
              </p>

              <div className="surface-card rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-[#1E1008]">
                    Langkah 1: Generate Kode Google Apps Script
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowGasCodeModal(true)}
                    className="btn-tactile btn-amber px-3.5 py-2 text-xs min-h-[40px]"
                  >
                    <Code2 className="w-4 h-4" />
                    <span>Generate & Salin Kode GAS</span>
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                    Langkah 2: Tempel URL Web App Google Apps Script (HTTPS)
                  </label>
                  <input
                    type="url"
                    value={setDraft.gasWebAppUrl}
                    onChange={(e) => setSetDraft((d) => ({ ...d, gasWebAppUrl: e.target.value }))}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-xs md:text-sm font-mono font-semibold text-[#1E1008]"
                  />
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="submit"
                    disabled={savingSettings}
                    className="btn-tactile btn-coffee px-4 py-2 text-xs min-h-[44px]"
                  >
                    <Save className="w-4 h-4" />
                    <span>Simpan URL GAS</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncGasNow}
                    disabled={syncingGas}
                    className="btn-tactile btn-emerald px-4 py-2 text-xs min-h-[44px]"
                  >
                    <RefreshCw className={`w-4 h-4 ${syncingGas ? 'animate-spin' : ''}`} />
                    <span>{syncingGas ? 'Menyinkronkan...' : 'Sinkronkan Sekarang'}</span>
                  </button>
                </div>
              </div>

              <div className="surface-card rounded-2xl p-4 text-xs font-bold text-[#1E1008] space-y-1">
                <div>
                  Status Sinkronisasi Terakhir:{' '}
                  <span className="text-[#4A2E1B]">
                    {settings.lastGasSyncStatus || 'Belum pernah disinkronkan'}
                  </span>
                </div>
                {settings.lastGasSyncAt && (
                  <div className="font-mono text-[#3A2213]">
                    Waktu: {new Date(settings.lastGasSyncAt).toLocaleString('id-ID')}
                  </div>
                )}
                <div className="text-[11px] font-semibold text-[#5B3E2B] pt-1">
                  Sinkronisasi otomatis aktif saat tab/aplikasi ditutup menggunakan pengiriman beacon latar belakang.
                </div>
              </div>
            </div>
          </form>
        )}
        {/* ================= TAB 6: TAMBAH, EDIT, HAPUS AKUN USER / GURU ================= */}
        {activeTab === 'accounts' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <form
              onSubmit={handleSaveTeacherAccount}
              className="lg:col-span-5 surface-parchment rounded-3xl p-5 space-y-4"
            >
              <h2 className="font-display text-xl font-bold text-[#1E1008]">
                {editingAccountId ? 'Edit Akun User / Guru' : 'Tambah Akun User / Guru Baru'}
              </h2>

              <div className="flex items-center gap-4">
                <StudentAvatarBadge
                  name={accFullName || accUsername || 'Guru'}
                  avatarUrl={accAvatarUrl}
                  size="lg"
                />
                <div>
                  <div className="text-xs font-extrabold text-[#1E1008] mb-1">
                    Foto Profil User / Guru
                  </div>
                  <label className="btn-tactile btn-cream px-3.5 py-2 text-xs min-h-[40px] cursor-pointer">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{accAvatarUrl ? 'Ganti Foto' : 'Unggah Foto'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          const up = await uploadFile(f);
                          if (up) setAccAvatarUrl(up.url);
                        }
                      }}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  Username Login (tanpa spasi)
                </label>
                <input
                  type="text"
                  required
                  value={accUsername}
                  onChange={(e) => setAccUsername(e.target.value)}
                  placeholder="Contoh: guru_ibu_sari"
                  className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={accFullName}
                  onChange={(e) => setAccFullName(e.target.value)}
                  placeholder="Contoh: Ibu Sari Dewi, S.Pd."
                  className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                />
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  Peran / Jabatan
                </label>
                <select
                  value={accRoleLabel}
                  onChange={(e) => setAccRoleLabel(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                >
                  <option value="Admin Utama">Admin Utama</option>
                  <option value="Guru">Guru</option>
                  <option value="Operator Sekolah">Operator Sekolah</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-extrabold text-[#1E1008] mb-1">
                  {editingAccountId
                    ? 'Kata Sandi Baru (kosongkan jika tidak diubah)'
                    : 'Kata Sandi Login'}
                </label>
                <input
                  type="password"
                  required={!editingAccountId}
                  value={accPassword}
                  onChange={(e) => setAccPassword(e.target.value)}
                  placeholder="Minimal 4 karakter"
                  className="w-full min-h-[44px] px-3.5 rounded-xl input-skeuo text-sm font-bold text-[#1E1008]"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={savingAccount}
                  className="flex-1 btn-tactile btn-emerald min-h-[48px] text-sm"
                >
                  <Save className="w-4 h-4" />
                  <span>{editingAccountId ? 'Simpan Perubahan' : 'Tambah Akun'}</span>
                </button>
                {editingAccountId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingAccountId(null);
                      setAccUsername('');
                      setAccFullName('');
                      setAccRoleLabel('Guru');
                      setAccAvatarUrl('');
                      setAccPassword('');
                    }}
                    className="btn-tactile btn-cream px-4 min-h-[48px] text-sm"
                  >
                    Batal
                  </button>
                )}
              </div>
            </form>

            <div className="lg:col-span-7 surface-parchment rounded-3xl p-5 space-y-3">
              <h3 className="font-display text-lg font-bold text-[#1E1008]">
                Daftar Akun User / Guru ({teacherAccounts.length})
              </h3>
              <div className="space-y-3">
                {teacherAccounts.map((acc) => {
                  const isCurrent = acc.id === currentTeacherId;
                  return (
                    <div
                      key={acc.id}
                      className="surface-card rounded-2xl p-3.5 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <StudentAvatarBadge
                          name={acc.fullName}
                          avatarUrl={acc.avatarUrl}
                          size="md"
                          ringColor="border-[#4A2E1B]"
                        />
                        <div className="min-w-0">
                          <div className="font-display font-bold text-base text-[#1E1008] truncate">
                            {acc.fullName} {isCurrent && <span className="text-xs text-[#1F9B54]">(Aktif)</span>}
                          </div>
                          <div className="text-xs font-bold text-[#3A2213]">
                            Username: <span className="font-mono">{acc.username}</span> · {acc.roleLabel}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEditTeacherAccount(acc)}
                          className="btn-tactile btn-cream px-3 py-1.5 text-xs min-h-[38px]"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={isCurrent || teacherAccounts.length <= 1}
                          onClick={() => handleDeleteTeacherAccount(acc.id)}
                          className="btn-tactile btn-coral px-3 py-1.5 text-xs min-h-[38px]"
                          title={
                            isCurrent
                              ? 'Tidak dapat menghapus akun yang sedang dipakai'
                              : 'Hapus akun'
                          }
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Navigasi Guru"
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-[#FFFDF8]/95 backdrop-blur-md border-t-2 border-[#D9B785] h-16"
      >
        <div className="h-full grid grid-cols-7">
          {[
            { id: 'dashboard' as const, label: 'Skor', icon: LayoutDashboard },
            { id: 'provinces' as const, label: 'Materi', icon: BookOpen },
            { id: 'students' as const, label: 'Siswa', icon: Users },
            { id: 'quizzes' as const, label: 'Kuis', icon: HelpCircle },
            { id: 'chat' as const, label: 'Chat', icon: MessageSquare },
            { id: 'accounts' as const, label: 'Akun', icon: UserCog },
            { id: 'settings' as const, label: 'GAS', icon: Settings },
          ].map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  playTapSound();
                  setActiveTab(t.id);
                }}
                className={`flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                  active ? 'text-[#1E1008] font-bold' : 'text-[#6F4528]'
                }`}
              >
                <div className={`relative px-2 py-1 rounded-lg ${active ? 'bg-[#FBBF24]' : ''}`}>
                  <Icon className="w-4 h-4" />
                  {t.id === 'chat' && unreadChatCount > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#D94336] text-white text-[9px] font-mono font-bold flex items-center justify-center">
                      {unreadChatCount > 9 ? '9+' : unreadChatCount}
                    </span>
                  )}
                </div>
                <span className="text-[10px] font-display leading-none">{t.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* GAS Code Modal */}
      {showGasCodeModal && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl surface-parchment rounded-3xl p-5 space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-xl font-bold text-[#1E1008]">
                Kode Google Apps Script (Generate 7 Sheet + Simpan PDF Otomatis)
              </h3>
              <button
                type="button"
                onClick={() => setShowGasCodeModal(false)}
                className="btn-tactile btn-cream px-3 py-1.5 text-xs min-h-[38px]"
              >
                Tutup
              </button>
            </div>
            <p className="text-xs font-bold text-[#3A2213]">
              Salin kode berikut ke Google Sheets → Ekstensi → Apps Script, jalankan setupSiBolangSheets(), lalu Deploy sebagai Web App.
            </p>
            <pre className="flex-1 overflow-auto bg-[#24130A] text-[#FDF6E9] p-4 rounded-2xl text-xs font-mono leading-relaxed">
              {generateGasCode()}
            </pre>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(generateGasCode());
                  setCopiedGas(true);
                  setTimeout(() => setCopiedGas(false), 2000);
                }}
                className="btn-tactile btn-emerald px-5 py-2.5 text-sm min-h-[44px]"
              >
                {copiedGas ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copiedGas ? 'Berhasil Disalin!' : 'Salin Semua Kode GAS'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {certPreviewStudent && (
        <CertificateModal
          student={certPreviewStudent}
          settings={settings}
          onClose={() => setCertPreviewStudent(null)}
        />
      )}
    </div>
  );
};
