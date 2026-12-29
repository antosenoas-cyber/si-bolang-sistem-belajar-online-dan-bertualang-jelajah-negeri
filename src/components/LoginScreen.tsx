import React, { useEffect, useState } from 'react';
import { Compass, GraduationCap, KeyRound, Lock, ShieldCheck, UserCheck, Users } from 'lucide-react';
import { MascotAvatar } from './MascotAvatar.tsx';
import { AudioToggleBar } from './AudioToggleBar.tsx';
import { AuthSession } from '../types.ts';
import { playErrorSound, playSuccessChime, playTapSound, startBgm } from '../utils/soundFx.ts';

interface LandingInfo {
  settings: {
    adminName: string;
    adminAvatarUrl: string;
    welcomeBubbleText: string;
    certificateMinScore: number;
  };
  teacherConfigured: boolean;
  teacherUsesEnv: boolean;
  totalProvinces: number;
  totalStudents: number;
}

interface LoginScreenProps {
  onLoginSuccess: (session: AuthSession) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ onLoginSuccess }) => {
  const [roleTab, setRoleTab] = useState<'student' | 'teacher'>('student');
  const [landing, setLanding] = useState<LandingInfo | null>(null);
  const [studentName, setStudentName] = useState('');
  const [studentNisn, setStudentNisn] = useState('');
  const [teacherUsername, setTeacherUsername] = useState('');
  const [teacherFullName, setTeacherFullName] = useState('');
  const [teacherPass, setTeacherPass] = useState('');
  const [teacherConfirmPass, setTeacherConfirmPass] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/public/landing')
      .then((r) => r.json())
      .then((data: LandingInfo) => setLanding(data))
      .catch(() => {});
  }, []);

  const handleStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    playTapSound();
    startBgm();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/student-login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: studentName, nisn: studentNisn }),
      });
      const data = await res.json();
      if (!res.ok) {
        playErrorSound();
        setError(data.error || 'Gagal masuk sebagai siswa.');
        return;
      }
      playSuccessChime();
      onLoginSuccess({
        role: 'student',
        token: data.token,
        studentId: data.student.id,
        studentName: data.student.name,
      });
    } catch {
      playErrorSound();
      setError('Tidak dapat terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  const handleTeacherSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    playTapSound();
    setError('');
    setLoading(true);
    try {
      const needsClaim = landing && !landing.teacherConfigured;
      if (needsClaim) {
        if (teacherUsername.trim().length < 3 || /\s/.test(teacherUsername.trim())) {
          playErrorSound();
          setError('Username minimal 3 karakter dan tanpa spasi.');
          setLoading(false);
          return;
        }
        if (teacherPass.length < 4) {
          playErrorSound();
          setError('Kata sandi minimal 4 karakter.');
          setLoading(false);
          return;
        }
        if (teacherPass !== teacherConfirmPass) {
          playErrorSound();
          setError('Konfirmasi kata sandi tidak cocok.');
          setLoading(false);
          return;
        }
      }

      const endpoint = needsClaim ? '/api/auth/teacher-claim' : '/api/auth/teacher-login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: teacherUsername.trim(),
          fullName: teacherFullName.trim() || undefined,
          password: teacherPass,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        playErrorSound();
        setError(data.error || 'Gagal masuk ke Panel Guru.');
        return;
      }
      playSuccessChime();
      onLoginSuccess({
        role: 'teacher',
        token: data.token,
        teacherId: data.teacherId,
        teacherName: data.teacherName,
        teacherUsername: data.teacherUsername,
      });
    } catch {
      playErrorSound();
      setError('Tidak dapat terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FDF6E9] text-[#2B1810] flex flex-col justify-between relative overflow-hidden">
      {/* Subtle Indonesian Map Paper Backdrop */}
      <div
        className="pointer-events-none absolute inset-0 opacity-25 bg-center bg-no-repeat bg-contain"
        style={{ backgroundImage: `url('/assets/aistudio/image_c7b8a240.png')` }}
      />

      {/* Top Wood Header */}
      <header className="relative z-10 surface-wood-header px-4 md:px-8 py-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#FBBF24] border-2 border-[#3A2213] flex items-center justify-center shadow-[0_3px_0_#A56704] shrink-0">
            <Compass className="w-6 h-6 text-[#2B1810]" />
          </div>
          <span className="font-display text-lg md:text-xl font-bold text-[#FFFDF8] truncate">
            Si Bolang · Jelajah Negeri
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div className="hidden md:flex items-center gap-3 text-xs font-semibold text-[#F4E4C9]">
            <span>38 Provinsi</span>
            <span aria-hidden="true">·</span>
            <span>Sabang – Merauke</span>
          </div>
          <AudioToggleBar />
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 py-6 md:py-10">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-stretch">
          {/* Left Hero: Mascot Bubblehead + Speech Bubble Welcome */}
          <section className="lg:col-span-6 surface-parchment rounded-3xl p-6 md:p-8 flex flex-col justify-between">
            <div>
              <div className="text-xs font-semibold text-[#6F4528] mb-3 flex items-center gap-2">
                <span>Petualangan Nusantara</span>
                <span aria-hidden="true">·</span>
                <span>{landing?.totalProvinces ?? 38} Provinsi</span>
                <span aria-hidden="true">·</span>
                <span>{landing?.totalStudents ?? 0} Petualang Aktif</span>
              </div>

              <h1
                className="font-display text-3xl md:text-4xl font-bold text-[#2B1810] leading-tight mb-5"
                style={{ textWrap: 'balance' }}
              >
                Si Bocah Petualang Jelajah Negeri
              </h1>

              {/* Bubblehead Picture + Editable Speech Bubble */}
              <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 my-4">
                <div className="flex flex-col items-center shrink-0">
                  <MascotAvatar
                    imageUrl={landing?.settings?.adminAvatarUrl}
                    alt={landing?.settings?.adminName || 'Si Bolang'}
                    size="xl"
                    className="animate-[bounce_4s_ease-in-out_infinite]"
                  />
                  <span className="mt-2.5 text-xs font-bold text-[#4A2E1B]">
                    {landing?.settings?.adminName || 'Pak Guru Seno'}
                  </span>
                </div>

                {/* Speech Bubble */}
                <div className="relative flex-1 bg-[#FFFFFF] border-2 border-[#D9B785] rounded-2xl p-4 shadow-[0_4px_0_#DFC092]">
                  <div className="hidden sm:block absolute -left-2.5 top-8 w-4 h-4 bg-[#FFFFFF] border-l-2 border-b-2 border-[#D9B785] rotate-45" />
                  <p className="text-sm md:text-base font-semibold text-[#2B1810] leading-relaxed">
                    “{landing?.settings?.welcomeBubbleText || 'Halo Petualang Cilik! Ayo jelajahi 38 provinsi dari Sabang sampai Merauke bersama Si Bolang!'}”
                  </p>
                </div>
              </div>
            </div>

            {/* Map Mini Preview Card */}
            <div className="mt-6 pt-5 border-t-2 border-[#E8D0A9] flex items-center gap-4">
              <img
                src="/assets/aistudio/image_c7b8a240.png"
                alt="Peta Nusantara Indonesia"
                referrerPolicy="no-referrer"
                className="w-24 h-16 object-cover rounded-xl border-2 border-[#C89B6E] shrink-0"
              />
              <div className="text-xs md:text-sm text-[#4A2E1B] leading-snug">
                <p className="font-bold text-[#2B1810]">Lomba Cepat Sabang ke Merauke</p>
                <p className="mt-0.5">
                  Pelajari rumah adat, pakaian, senjata, makanan, tarian, & sejarah lalu jawab kuis untuk raih Sertifikat A4!
                </p>
              </div>
            </div>
          </section>

          {/* Right Panel: Student & Teacher Login */}
          <section className="lg:col-span-6 surface-parchment rounded-3xl p-6 md:p-8 flex flex-col justify-center">
            {/* Segmented Mode Switch */}
            <div className="grid grid-cols-2 gap-2 p-1.5 bg-[#EAD3AD] rounded-2xl border-2 border-[#D4B07A] mb-6">
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setRoleTab('student');
                  setError('');
                }}
                className={`min-h-[46px] rounded-xl font-display font-semibold text-sm md:text-base flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  roleTab === 'student'
                    ? 'bg-[#4A2E1B] text-[#FFFDF8] shadow-[0_3px_0_#24130A]'
                    : 'text-[#3A2213] hover:bg-[#F4E4C9]'
                }`}
              >
                <Users className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">Masuk Siswa</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  playTapSound();
                  setRoleTab('teacher');
                  setError('');
                }}
                className={`min-h-[46px] rounded-xl font-display font-semibold text-sm md:text-base flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  roleTab === 'teacher'
                    ? 'bg-[#4A2E1B] text-[#FFFDF8] shadow-[0_3px_0_#24130A]'
                    : 'text-[#3A2213] hover:bg-[#F4E4C9]'
                }`}
              >
                <GraduationCap className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">Panel Guru</span>
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-2xl bg-[#FDE8E8] border-2 border-[#E57373] px-4 py-3 text-sm font-semibold text-[#8C1D18]">
                {error}
              </div>
            )}

            {roleTab === 'student' ? (
              <form onSubmit={handleStudentSubmit} className="space-y-4">
                <div className="rounded-2xl bg-[#FAF0DD] border-2 border-[#DFC092] p-3.5 text-xs md:text-sm text-[#4A2E1B] font-medium">
                  Masukkan <strong className="text-[#2B1810]">Nama Lengkap</strong> dan{' '}
                  <strong className="text-[#2B1810]">NISN</strong> yang telah didaftarkan oleh Guru untuk memulai lomba petualangan Nusantara.
                </div>

                <div>
                  <label className="block text-sm font-bold text-[#2B1810] mb-1.5" htmlFor="student-name">
                    Nama Lengkap Siswa (Username)
                  </label>
                  <input
                    id="student-name"
                    type="text"
                    required
                    value={studentName}
                    onChange={(e) => setStudentName(e.target.value)}
                    placeholder="Ketik nama lengkap siswa"
                    className="w-full min-h-[48px] px-4 rounded-2xl input-skeuo text-base font-medium"
                  />
                </div>
                <div>
                  <label className="block text-sm font-bold text-[#2B1810] mb-1.5" htmlFor="student-nisn">
                    NISN (Password)
                  </label>
                  <input
                    id="student-nisn"
                    type="password"
                    required
                    value={studentNisn}
                    onChange={(e) => setStudentNisn(e.target.value)}
                    placeholder="Masukkan nomor NISN"
                    className="w-full min-h-[48px] px-4 rounded-2xl input-skeuo text-base font-mono"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[52px] btn-tactile btn-emerald text-base md:text-lg"
                >
                  <UserCheck className="w-5 h-5" />
                  <span>{loading ? 'Memeriksa Data...' : 'Mulai Petualangan'}</span>
                </button>
              </form>
            ) : (
              <form onSubmit={handleTeacherSubmit} className="space-y-4">
                {landing && !landing.teacherConfigured ? (
                  <div className="rounded-2xl bg-[#FFF6DC] border-2 border-[#E5980E] p-3.5 text-xs md:text-sm text-[#4A2E1B] font-medium">
                    <div className="flex items-center gap-2 font-bold text-[#2B1810] mb-1">
                      <ShieldCheck className="w-4 h-4 text-[#B77406]" />
                      <span>Aktivasi Pertama Akun Guru / Admin</span>
                    </div>
                    Buat username dan kata sandi Guru/Admin utama untuk pertama kali.
                  </div>
                ) : landing?.teacherUsesEnv ? (
                  <div className="rounded-2xl bg-[#FAF0DD] border-2 border-[#DFC092] p-3.5 text-xs md:text-sm text-[#4A2E1B] font-medium flex items-start gap-2.5">
                    <Lock className="w-4 h-4 text-[#6F4528] shrink-0 mt-0.5" />
                    <span>
                      Kata sandi Guru dikelola melalui Secrets/variabel server (<strong className="text-[#2B1810]">TEACHER_PASSWORD</strong>). Isi username (misal: <strong className="text-[#2B1810]">admin</strong>) beserta kata sandi tersebut.
                    </span>
                  </div>
                ) : (
                  <div className="rounded-2xl bg-[#FAF0DD] border-2 border-[#DFC092] p-3.5 text-xs md:text-sm text-[#4A2E1B] font-medium flex items-center gap-2.5">
                    <Lock className="w-4 h-4 text-[#6F4528] shrink-0" />
                    <span>Masuk menggunakan username dan kata sandi Guru/Admin yang terdaftar.</span>
                  </div>
                )}

                <div>
                  <label className="block text-sm font-bold text-[#2B1810] mb-1.5" htmlFor="teacher-username">
                    Username Guru / Admin
                  </label>
                  <input
                    id="teacher-username"
                    type="text"
                    required
                    value={teacherUsername}
                    onChange={(e) => setTeacherUsername(e.target.value)}
                    placeholder="Contoh: admin atau guru_seno"
                    className="w-full min-h-[48px] px-4 rounded-2xl input-skeuo text-base font-medium"
                  />
                </div>

                {landing && !landing.teacherConfigured && (
                  <div>
                    <label className="block text-sm font-bold text-[#2B1810] mb-1.5" htmlFor="teacher-fullname">
                      Nama Lengkap Guru / Admin
                    </label>
                    <input
                      id="teacher-fullname"
                      type="text"
                      required
                      value={teacherFullName}
                      onChange={(e) => setTeacherFullName(e.target.value)}
                      placeholder="Contoh: Pak Guru Seno"
                      className="w-full min-h-[48px] px-4 rounded-2xl input-skeuo text-base font-medium"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-sm font-bold text-[#2B1810] mb-1.5" htmlFor="teacher-pass">
                    {landing && !landing.teacherConfigured ? 'Buat Kata Sandi Baru' : 'Kata Sandi'}
                  </label>
                  <input
                    id="teacher-pass"
                    type="password"
                    required
                    value={teacherPass}
                    onChange={(e) => setTeacherPass(e.target.value)}
                    placeholder="Minimal 4 karakter"
                    className="w-full min-h-[48px] px-4 rounded-2xl input-skeuo text-base"
                  />
                </div>

                {landing && !landing.teacherConfigured && (
                  <div>
                    <label className="block text-sm font-bold text-[#2B1810] mb-1.5" htmlFor="teacher-pass-confirm">
                      Konfirmasi Kata Sandi
                    </label>
                    <input
                      id="teacher-pass-confirm"
                      type="password"
                      required
                      value={teacherConfirmPass}
                      onChange={(e) => setTeacherConfirmPass(e.target.value)}
                      placeholder="Ulangi kata sandi"
                      className="w-full min-h-[48px] px-4 rounded-2xl input-skeuo text-base"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[52px] btn-tactile btn-coffee text-base md:text-lg"
                >
                  <KeyRound className="w-5 h-5" />
                  <span>
                    {loading
                      ? 'Memverifikasi...'
                      : landing && !landing.teacherConfigured
                        ? 'Aktifkan & Masuk Dashboard'
                        : 'Masuk Panel Guru'}
                  </span>
                </button>
              </form>
            )}
          </section>
        </div>
      </main>

      {/* Bottom tactile bar */}
      <footer className="relative z-10 px-4 py-3 text-center text-xs font-semibold text-[#5B3E2B]">
        Si Bolang (Si Bocah Petualang Jelajah Negeri) · Edukasi Budaya 38 Provinsi Indonesia
      </footer>
    </div>
  );
};
