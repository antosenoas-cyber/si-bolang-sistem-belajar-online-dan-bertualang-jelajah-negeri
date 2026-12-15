import React, { useRef, useState } from 'react';
import { Award, Download, Printer, X } from 'lucide-react';
import { StudentPlayer, AdminSettings } from '../types.ts';
import { playSuccessChime } from '../utils/soundFx.ts';

interface CertificateModalProps {
  student: StudentPlayer;
  settings: AdminSettings;
  onClose: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m} menit ${s} detik`;
}

export const CertificateModal: React.FC<CertificateModalProps> = ({
  student,
  settings,
  onClose,
}) => {
  const [downloading, setDownloading] = useState(false);
  const certRef = useRef<HTMLDivElement | null>(null);

  const completionDate = new Date(student.finishedAt || Date.now()).toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

  const handlePrint = () => {
    playSuccessChime();
    window.print();
  };

  const handleDownloadPng = async () => {
    setDownloading(true);
    try {
      // A4 Landscape 1754x1240 px (~150 DPI)
      const canvas = document.createElement('canvas');
      canvas.width = 1754;
      canvas.height = 1240;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Cream parchment background
      const grad = ctx.createLinearGradient(0, 0, 1754, 1240);
      grad.addColorStop(0, '#FFFDF7');
      grad.addColorStop(0.5, '#FDF4E1');
      grad.addColorStop(1, '#F6E5C5');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1754, 1240);

      // Load Indonesian map background subtly
      await new Promise<void>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
          ctx.save();
          ctx.globalAlpha = 0.22;
          const size = 1200;
          ctx.drawImage(img, (1754 - size) / 2, (1240 - size) / 2 + 40, size, size);
          ctx.restore();
          resolve();
        };
        img.onerror = () => resolve();
        img.src = `${import.meta.env.BASE_URL}assets/aistudio/image_c7b8a240.png`;
      });

      // Decorative double borders (coffee brown & gold)
      ctx.strokeStyle = '#4A2E1B';
      ctx.lineWidth = 22;
      ctx.strokeRect(42, 42, 1754 - 84, 1240 - 84);

      ctx.strokeStyle = '#D99B26';
      ctx.lineWidth = 6;
      ctx.strokeRect(70, 70, 1754 - 140, 1240 - 140);

      // Corner ornaments
      const corners = [
        [85, 85],
        [1754 - 85, 85],
        [85, 1240 - 85],
        [1754 - 85, 1240 - 85],
      ];
      ctx.fillStyle = '#D99B26';
      for (const [cx, cy] of corners) {
        ctx.beginPath();
        ctx.arc(cx, cy, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      // Header ribbon
      ctx.fillStyle = '#4A2E1B';
      ctx.beginPath();
      ctx.roundRect(537, 115, 680, 68, 34);
      ctx.fill();

      ctx.fillStyle = '#FBBF24';
      ctx.font = 'bold 28px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('PENGHARGAAN PETUALANG NUSANTARA', 877, 159);

      // Title
      ctx.fillStyle = '#3A2213';
      ctx.font = 'bold 74px Fredoka, sans-serif';
      ctx.fillText('SERTIFIKAT KELULUSAN', 877, 275);

      ctx.fillStyle = '#8B5A33';
      ctx.font = 'bold 34px Fredoka, sans-serif';
      ctx.fillText('Si Bolang (Jelajah Negeri Sabang – Merauke)', 877, 330);

      // Recipient line
      ctx.fillStyle = '#4A2E1B';
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Diberikan dengan bangga kepada:', 877, 425);

      ctx.fillStyle = '#2B1810';
      ctx.font = 'bold 66px Fredoka, sans-serif';
      ctx.fillText(student.name, 877, 515);

      // Underline under name
      ctx.strokeStyle = '#C89B6E';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(460, 540);
      ctx.lineTo(1294, 540);
      ctx.stroke();

      ctx.fillStyle = '#5B3E2B';
      ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`NISN: ${student.nisn}  ·  ${student.className}`, 877, 592);

      // Achievement description
      ctx.fillStyle = '#3A2213';
      ctx.font = '600 28px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        'Telah berhasil menyelesaikan petualangan budaya 38 provinsi Indonesia',
        877,
        672
      );
      ctx.fillText(
        'dari Sabang hingga Merauke dengan semangat belajar yang luar biasa.',
        877,
        718
      );

      // Stats Box
      ctx.fillStyle = 'rgba(255, 253, 248, 0.92)';
      ctx.strokeStyle = '#D9B785';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(357, 775, 1040, 145, 28);
      ctx.fill();
      ctx.stroke();

      const stats = [
        { label: 'SKOR KUIZ', value: `${student.totalScore} Poin` },
        { label: 'PROVINSI', value: `${Math.min(38, student.quizzesCompleted)} / 38` },
        { label: 'WAKTU TEMPUH', value: formatDuration(student.totalTimeSeconds) },
      ];
      stats.forEach((st, i) => {
        const sx = 530 + i * 347;
        ctx.fillStyle = '#8B5A33';
        ctx.font = 'bold 20px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(st.label, sx, 825);
        ctx.fillStyle = '#2B1810';
        ctx.font = 'bold 34px Fredoka, sans-serif';
        ctx.fillText(st.value, sx, 878);
      });

      // Seal on bottom left
      ctx.fillStyle = '#FBBF24';
      ctx.beginPath();
      ctx.arc(320, 1055, 72, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6F4528';
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.fillStyle = '#2B1810';
      ctx.font = 'bold 22px Fredoka, sans-serif';
      ctx.fillText('LULUS', 320, 1050);
      ctx.font = 'bold 18px Fredoka, sans-serif';
      ctx.fillText('NUSANTARA', 320, 1078);

      // Teacher Signature on bottom right
      ctx.fillStyle = '#4A2E1B';
      ctx.font = '600 24px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(`Indonesia, ${completionDate}`, 1330, 995);

      ctx.strokeStyle = '#4A2E1B';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(1160, 1085);
      ctx.lineTo(1500, 1085);
      ctx.stroke();

      ctx.fillStyle = '#2B1810';
      ctx.font = 'bold 28px Fredoka, sans-serif';
      ctx.fillText(settings.adminName || 'Guru Pembimbing', 1330, 1126);

      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.download = `Sertifikat-Si-Bolang-${student.name.replace(/\s+/g, '-')}.png`;
      link.href = dataUrl;
      link.click();
      playSuccessChime();
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 md:p-6 overflow-y-auto">
      <div className="w-full max-w-5xl surface-parchment rounded-3xl p-4 md:p-6 my-auto">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#FBBF24] border-2 border-[#4A2E1B] flex items-center justify-center">
              <Award className="w-5 h-5 text-[#2B1810]" />
            </div>
            <div>
              <h2 className="font-display text-lg md:text-xl font-bold text-[#2B1810]">
                Sertifikat Si Bolang Jelajah Negeri (Format A4)
              </h2>
              <p className="text-xs font-semibold text-[#5B3E2B]">
                Siap cetak A4 Landscape atau unduh sebagai gambar PNG
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadPng}
              disabled={downloading}
              className="btn-tactile btn-emerald px-4 py-2.5 text-sm min-h-[44px]"
            >
              <Download className="w-4 h-4" />
              <span>{downloading ? 'Menyiapkan...' : 'Unduh PNG (A4)'}</span>
            </button>
            <button
              type="button"
              onClick={handlePrint}
              className="btn-tactile btn-coffee px-4 py-2.5 text-sm min-h-[44px]"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak A4</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup sertifikat"
              className="btn-tactile btn-cream w-11 h-11 p-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* A4 Landscape Preview Frame (aspect 297 / 210) */}
        <div className="overflow-x-auto pb-2">
          <div
            id="certificate-a4-printable"
            ref={certRef}
            className="relative mx-auto w-full min-w-[680px] aspect-[297/210] rounded-2xl overflow-hidden border-[10px] border-[#4A2E1B] bg-gradient-to-br from-[#FFFDF7] via-[#FDF4E1] to-[#F5E2C0] p-6 md:p-10 flex flex-col justify-between shadow-xl"
          >
            {/* Indonesian Map Background */}
            <div
              className="pointer-events-none absolute inset-0 opacity-25 bg-center bg-no-repeat bg-contain"
              style={{ backgroundImage: `url('${import.meta.env.BASE_URL}assets/aistudio/image_c7b8a240.png')` }}
            />
            {/* Inner Gold Frame */}
            <div className="pointer-events-none absolute inset-3 rounded-xl border-2 border-[#D99B26]" />

            <div className="relative z-10 text-center">
              <div className="inline-block bg-[#4A2E1B] text-[#FBBF24] font-display font-bold text-xs md:text-sm px-5 py-1.5 rounded-full shadow-sm mb-2">
                PENGHARGAAN PETUALANG NUSANTARA
              </div>
              <h3 className="font-display text-2xl md:text-4xl font-bold text-[#2B1810] tracking-tight">
                SERTIFIKAT KELULUSAN
              </h3>
              <p className="font-display text-sm md:text-lg font-semibold text-[#6F4528]">
                Si Bolang — Jelajah Negeri Sabang sampai Merauke
              </p>
            </div>

            <div className="relative z-10 text-center my-auto py-2">
              <p className="text-xs md:text-sm font-semibold text-[#5B3E2B]">
                Dengan bangga diberikan kepada:
              </p>
              <p className="font-display text-2xl md:text-4xl font-bold text-[#2B1810] mt-1 pb-1 border-b-2 border-[#C89B6E] inline-block px-8">
                {student.name}
              </p>
              <p className="text-xs md:text-sm font-semibold text-[#5B3E2B] mt-1.5">
                NISN: <span className="font-mono tabular-nums">{student.nisn}</span> · {student.className}
              </p>
              <p className="text-xs md:text-sm font-medium text-[#3A2213] max-w-xl mx-auto mt-3 leading-relaxed">
                Telah menyelesaikan tantangan jelajah budaya 38 provinsi di Indonesia dengan penuh semangat dan ketekunan.
              </p>

              <div className="mt-4 mx-auto max-w-xl grid grid-cols-3 gap-3 bg-[#FFFDF8]/90 border-2 border-[#D9B785] rounded-2xl p-3">
                <div>
                  <div className="text-[11px] font-bold text-[#6F4528]">Skor Kuis</div>
                  <div className="font-display text-lg md:text-xl font-bold text-[#2B1810] tabular-nums">
                    {student.totalScore} Poin
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#6F4528]">Provinsi</div>
                  <div className="font-display text-lg md:text-xl font-bold text-[#2B1810] tabular-nums">
                    {Math.min(38, student.quizzesCompleted)} / 38
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-bold text-[#6F4528]">Waktu</div>
                  <div className="font-display text-sm md:text-base font-bold text-[#2B1810] tabular-nums">
                    {formatDuration(student.totalTimeSeconds)}
                  </div>
                </div>
              </div>
            </div>

            <div className="relative z-10 flex items-end justify-between px-4">
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 md:w-20 md:h-20 rounded-full bg-gradient-to-b from-[#FBBF24] to-[#D99B26] border-4 border-[#4A2E1B] flex flex-col items-center justify-center shadow-md">
                  <span className="font-display text-xs md:text-sm font-bold text-[#2B1810]">LULUS</span>
                  <span className="font-display text-[9px] md:text-[10px] font-bold text-[#4A2E1B]">NKRI 38</span>
                </div>
                <div className="text-left text-[11px] font-semibold text-[#5B3E2B]">
                  <div>Sabang – Merauke</div>
                  <div>{completionDate}</div>
                </div>
              </div>

              <div className="text-center min-w-[180px]">
                <div className="text-xs font-semibold text-[#5B3E2B] mb-8">Guru Pembimbing</div>
                <div className="border-t-2 border-[#4A2E1B] pt-1 font-display font-bold text-sm md:text-base text-[#2B1810]">
                  {settings.adminName || 'Guru Pembimbing'}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
