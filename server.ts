import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import mammoth from 'mammoth';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import {
  INITIAL_PROVINCES,
  INITIAL_QUIZZES,
  INITIAL_STUDENTS,
  INITIAL_SETTINGS,
  INITIAL_CHATS,
} from './src/data/provincesSeed.ts';
import type {
  AppDatabaseState,
  ChatMessage,
  LivePresencePlayer,
  ProvinceLockStatus,
  ProvinceProfile,
  QuizQuestion,
  StudentPlayer,
  AdminSettings,
  TeacherAccountPublic,
} from './src/types.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(DATA_DIR, 'uploads');
const DB_FILE = path.resolve(DATA_DIR, 'db.json');
const TEACHER_AUTH_FILE = path.resolve(DATA_DIR, 'teacher-auth.json');
const TEACHER_ACCOUNTS_FILE = path.resolve(DATA_DIR, 'teacher-accounts.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

// Session signing key in memory fallback (per securecoder-persona)
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

interface TeacherAccountRecord extends TeacherAccountPublic {
  salt: string;
  hash: string;
}

function hashPassword(password: string): { salt: string; hash: string } {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

function loadTeacherAccounts(): TeacherAccountRecord[] {
  try {
    if (fs.existsSync(TEACHER_ACCOUNTS_FILE)) {
      const raw = fs.readFileSync(TEACHER_ACCOUNTS_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as TeacherAccountRecord[];
      if (Array.isArray(parsed)) return parsed;
    }
    // Migrate legacy single teacher-auth.json if present
    if (fs.existsSync(TEACHER_AUTH_FILE)) {
      const rawLegacy = fs.readFileSync(TEACHER_AUTH_FILE, 'utf-8');
      const legacy = JSON.parse(rawLegacy) as { salt: string; hash: string; updatedAt: string };
      if (legacy?.salt && legacy?.hash) {
        const now = legacy.updatedAt || new Date().toISOString();
        const migrated: TeacherAccountRecord[] = [
          {
            id: 'teacher-1',
            username: 'admin',
            fullName: 'Guru Admin Utama',
            roleLabel: 'Admin Utama',
            avatarUrl: '',
            salt: legacy.salt,
            hash: legacy.hash,
            createdAt: now,
            updatedAt: now,
          },
        ];
        saveTeacherAccounts(migrated);
        return migrated;
      }
    }
  } catch {
    // ignore corrupt auth file
  }
  return [];
}

function saveTeacherAccounts(accounts: TeacherAccountRecord[]) {
  fs.writeFileSync(TEACHER_ACCOUNTS_FILE, JSON.stringify(accounts, null, 2), 'utf-8');
}

function toPublicTeacher(acc: TeacherAccountRecord): TeacherAccountPublic {
  return {
    id: acc.id,
    username: acc.username,
    fullName: acc.fullName,
    roleLabel: acc.roleLabel,
    avatarUrl: acc.avatarUrl,
    createdAt: acc.createdAt,
    updatedAt: acc.updatedAt,
  };
}

function verifyPasswordHash(password: string, record: { salt: string; hash: string }): boolean {
  const derived = crypto.scryptSync(password, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function safeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf-8');
  const bufB = Buffer.from(b, 'utf-8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

interface TokenPayload {
  role: 'teacher' | 'student';
  studentId?: string;
  teacherId?: string;
  name: string;
  exp: number;
}

function signToken(payload: Omit<TokenPayload, 'exp'>): string {
  const fullPayload: TokenPayload = {
    ...payload,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyToken(token: string | undefined | null): TokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  if (!safeEqualStrings(sig, expectedSig)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as TokenPayload;
    if (!parsed.exp || parsed.exp < Date.now()) return null;
    return parsed;
  } catch {
    return null;
  }
}

function normalizeProvinces(list: ProvinceProfile[]): ProvinceProfile[] {
  return list.map((p) => ({
    ...p,
    lockStatus: p.lockStatus || 'sequential',
  }));
}

function normalizeStudents(list: StudentPlayer[]): StudentPlayer[] {
  return list.map((s) => ({
    ...s,
    attemptedProvinceIds: Array.isArray(s.attemptedProvinceIds) ? s.attemptedProvinceIds : [],
    provinceAttempts: s.provinceAttempts && typeof s.provinceAttempts === 'object' ? s.provinceAttempts : {},
  }));
}

function isProvinceAccessibleForStudent(province: ProvinceProfile, student: StudentPlayer): boolean {
  const status: ProvinceLockStatus = province.lockStatus || 'sequential';
  if (status === 'locked') return false;
  if (status === 'open') return true;
  return province.order <= student.unlockedProvinceOrder;
}

function loadDatabase(): AppDatabaseState {
  try {
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as Partial<AppDatabaseState>;
      const existingQuizzes = parsed.quizzes && parsed.quizzes.length > 0 ? parsed.quizzes : INITIAL_QUIZZES;
      const existingIds = new Set(existingQuizzes.map((q) => q.id));
      const mergedQuizzes = [
        ...existingQuizzes,
        ...INITIAL_QUIZZES.filter((q) => !existingIds.has(q.id)),
      ];
      return {
        provinces: normalizeProvinces(
          parsed.provinces && parsed.provinces.length === 38 ? parsed.provinces : INITIAL_PROVINCES
        ),
        quizzes: mergedQuizzes,
        students: normalizeStudents(parsed.students || INITIAL_STUDENTS),
        chats: parsed.chats || INITIAL_CHATS,
        settings: { ...INITIAL_SETTINGS, ...(parsed.settings || {}) },
      };
    }
  } catch {
    // fallback to seed
  }
  const initial: AppDatabaseState = {
    provinces: normalizeProvinces(INITIAL_PROVINCES),
    quizzes: INITIAL_QUIZZES,
    students: normalizeStudents(INITIAL_STUDENTS),
    chats: INITIAL_CHATS,
    settings: INITIAL_SETTINGS,
  };
  fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
  return initial;
}

let db: AppDatabaseState = loadDatabase();

function saveDatabase() {
  fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
}

function getDayLabelIndo(dateStr: string): string {
  const days = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const d = new Date(dateStr);
  return days[d.getDay()] || 'Min';
}

function isAllowedGasUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    // Only allow official Google Apps Script endpoints to prevent SSRF
    return (
      host === 'script.google.com' ||
      host === 'script.googleusercontent.com'
    );
  } catch {
    return false;
  }
}

function resolveBaseUrl(req?: express.Request): string {
  const envUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envUrl && /^https?:\/\//i.test(envUrl) && envUrl !== 'MY_APP_URL') return envUrl;
  if (req) {
    const proto =
      (req.headers['x-forwarded-proto'] as string)?.split(',')[0]?.trim() ||
      req.protocol ||
      'https';
    const host =
      (req.headers['x-forwarded-host'] as string)?.split(',')[0]?.trim() ||
      req.get('host');
    if (host) return `${proto}://${host}`;
  }
  return '';
}

function getMimeForExt(ext: string): string {
  const map: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
  };
  return map[ext] || 'application/octet-stream';
}

async function syncToGoogleSheets(baseUrl = ''): Promise<{ ok: boolean; message: string }> {
  const url = db.settings.gasWebAppUrl?.trim();
  if (!url) {
    return { ok: false, message: 'URL Google Apps Script (GAS) belum dikonfigurasi.' };
  }
  if (!isAllowedGasUrl(url)) {
    return { ok: false, message: 'URL harus berupa HTTPS resmi dari script.google.com.' };
  }

  const sortedLeaderboard = [...db.students]
    .sort((a, b) => {
      if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
      return a.totalTimeSeconds - b.totalTimeSeconds;
    })
    .map((s, idx) => [
      idx + 1,
      s.name,
      s.nisn,
      s.className,
      s.totalScore,
      s.totalTimeSeconds,
      Math.min(38, s.attemptedProvinceIds?.length ?? s.quizzesCompleted),
      s.finishedAt || 'Dalam Perjalanan',
    ]);

  let totalBase64Bytes = 0;
  const MAX_FILE_BYTES = 3.5 * 1024 * 1024;
  const MAX_TOTAL_BYTES = 8 * 1024 * 1024;

  const lampiran = db.provinces
    .filter((p) => Boolean(p.studyDocumentUrl))
    .map((p) => {
      const relUrl = p.studyDocumentUrl || '';
      const appFileUrl = relUrl.startsWith('http')
        ? relUrl
        : baseUrl
          ? `${baseUrl}${relUrl}`
          : relUrl;
      const fname = path.basename(relUrl);
      const resolved = path.resolve(UPLOADS_DIR, fname);
      const ext = path.extname(fname).toLowerCase();
      let sizeKb = 0;
      let base64Data = '';

      if (resolved.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(resolved)) {
        try {
          const stat = fs.statSync(resolved);
          sizeKb = Math.max(1, Math.round(stat.size / 1024));
          if (stat.size <= MAX_FILE_BYTES && totalBase64Bytes + stat.size <= MAX_TOTAL_BYTES) {
            base64Data = fs.readFileSync(resolved).toString('base64');
            totalBase64Bytes += stat.size;
          }
        } catch {
          // ignore unreadable attachment
        }
      }

      return {
        provinceOrder: p.order,
        provinceId: p.id,
        provinceName: p.name,
        fileName: p.studyDocumentName || fname,
        mimeType: getMimeForExt(ext),
        sizeKb,
        appFileUrl,
        base64Data,
        updatedAt: new Date().toISOString(),
      };
    });

  const payload = {
    siswa: db.students.map((s) => [
      s.id,
      s.name,
      s.nisn,
      s.className,
      s.currentProvinceOrder,
      s.totalScore,
      s.totalTimeSeconds,
      s.quizzesCompleted,
      s.totalAnswers > 0 ? Math.round((s.correctAnswers / s.totalAnswers) * 100) : 100,
      s.finishedAt ? 'Selesai' : 'Aktif',
      s.lastActiveAt,
    ]),
    provinsi: db.provinces.map((p) => {
      const relUrl = p.studyDocumentUrl || '';
      const docUrl = !relUrl
        ? '-'
        : relUrl.startsWith('http')
          ? relUrl
          : baseUrl
            ? `${baseUrl}${relUrl}`
            : relUrl;
      return [
        p.order,
        p.id,
        p.name,
        p.capital,
        p.island,
        p.traditionalHouse,
        p.traditionalClothes,
        p.traditionalWeapon,
        p.traditionalFood,
        p.traditionalDance,
        p.localLanguage,
        p.shortHistory,
        p.distinctCulture,
        p.studyDocumentName || '-',
        docUrl,
      ];
    }),
    lampiran,
    kuis: db.quizzes.map((q) => [
      q.id,
      q.provinceId,
      q.category,
      q.question,
      q.options[0],
      q.options[1],
      q.options[2],
      q.options[3],
      q.correctIndex,
      q.explanation,
    ]),
    leaderboard: sortedLeaderboard,
    mingguan: db.students.flatMap((s) =>
      (s.weeklyProgress || []).map((w) => [
        s.name,
        s.nisn,
        w.date,
        w.dayLabel,
        w.scoreEarned,
        w.provincesCleared,
        w.accuracyPercent,
      ])
    ),
    obrolan: db.chats.slice(-200).map((c) => [
      c.id,
      c.senderName,
      c.senderRole,
      c.provinceOrder || '-',
      c.text,
      c.createdAt,
    ]),
  };

  try {
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const text = await resp.text();
    db.settings.lastGasSyncAt = new Date().toISOString();
    db.settings.lastGasSyncStatus = resp.ok ? 'Tersinkronisasi ke Google Sheets' : `HTTP ${resp.status}`;
    saveDatabase();
    return {
      ok: resp.ok,
      message: resp.ok ? 'Berhasil sinkronisasi otomatis ke Google Sheets!' : `Gagal (${resp.status}): ${text.slice(0, 120)}`,
    };
  } catch (err) {
    db.settings.lastGasSyncAt = new Date().toISOString();
    db.settings.lastGasSyncStatus = 'Gagal terhubung ke endpoint GAS';
    saveDatabase();
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Gagal menghubungi endpoint GAS',
    };
  }
}

// Multer setup with safe random filenames & extension filtering
const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.pdf', '.doc', '.docx']);
const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, UPLOADS_DIR),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '.bin';
    cb(null, `${Date.now()}-${crypto.randomUUID()}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      cb(new Error('Format berkas tidak didukung. Gunakan JPEG, PNG, WEBP, PDF, DOC, atau DOCX.'));
      return;
    }
    cb(null, true);
  },
});

// Express app
const app = express();
app.use(express.json({ limit: '4mb' }));

// Serve PDF.js fonts, cmaps, wasm, and icc assets reliably in dev and prod
const PDFJS_DIST_DIR = path.resolve(process.cwd(), 'node_modules/pdfjs-dist');
for (const assetDir of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
  const localDir = path.join(PDFJS_DIST_DIR, assetDir);
  if (fs.existsSync(localDir)) {
    app.use(
      `/pdfjs-assets/${assetDir}`,
      express.static(localDir, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.wasm')) {
            res.setHeader('Content-Type', 'application/wasm');
          }
        },
      })
    );
  }
}

// Serve uploaded files safely with path confinement
app.get('/uploads/:filename', (req, res) => {
  const filename = path.basename(req.params.filename || '');
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Berkas tidak ditemukan' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  const mimeMap: Record<string, string> = {
    '.pdf': 'application/pdf',
    '.doc': 'application/msword',
    '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.png': 'image/png',
    '.webp': 'image/webp',
  };
  if (mimeMap[ext]) {
    res.setHeader('Content-Type', mimeMap[ext]);
  }
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  if (ext === '.pdf' || ext === '.jpg' || ext === '.jpeg' || ext === '.png' || ext === '.webp') {
    res.setHeader('Content-Disposition', 'inline');
  }
  res.sendFile(resolved);
});

// Safe inline document preview for DOC/DOCX/PDF files in Student Gameboard
app.get('/api/document-preview/:filename', requireAuth, async (req, res) => {
  const filename = path.basename(req.params.filename || '');
  const resolved = path.resolve(UPLOADS_DIR, filename);
  if (!resolved.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolved)) {
    res.status(404).json({ error: 'Dokumen tidak ditemukan' });
    return;
  }
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.docx') {
    try {
      const result = await mammoth.extractRawText({ path: resolved });
      const paragraphs = (result.value || '')
        .split(/\r?\n+/)
        .map((p) => p.trim())
        .filter(Boolean);
      res.json({ kind: 'docx', paragraphs });
      return;
    } catch {
      res.status(500).json({ error: 'Gagal membaca isi dokumen DOCX.' });
      return;
    }
  }
  if (ext === '.doc') {
    try {
      const buf = fs.readFileSync(resolved);
      const text = buf
        .toString('latin1')
        .replace(/[^\x20-\x7E\r\n]/g, ' ')
        .replace(/\s{3,}/g, '\n');
      const paragraphs = text
        .split(/\r?\n+/)
        .map((p) => p.trim())
        .filter((p) => p.length > 4 && /[a-zA-Z]{3,}/.test(p))
        .slice(0, 120);
      res.json({ kind: 'doc', paragraphs });
      return;
    } catch {
      res.status(500).json({ error: 'Gagal membaca isi dokumen DOC.' });
      return;
    }
  }
  res.json({ kind: ext === '.pdf' ? 'pdf' : 'other', paragraphs: [] });
});

// Auth middlewares
interface AuthedRequest extends express.Request {
  auth?: TokenPayload;
}

function getBearer(req: express.Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

function requireAuth(req: AuthedRequest, res: express.Response, next: express.NextFunction) {
  const payload = verifyToken(getBearer(req));
  if (!payload) {
    res.status(401).json({ error: 'Sesi tidak valid. Silakan masuk kembali.' });
    return;
  }
  req.auth = payload;
  next();
}

function requireTeacher(req: AuthedRequest, res: express.Response, next: express.NextFunction) {
  const payload = verifyToken(getBearer(req));
  if (!payload || payload.role !== 'teacher') {
    res.status(403).json({ error: 'Akses khusus Guru/Admin diperlukan.' });
    return;
  }
  req.auth = payload;
  next();
}

// Track active WebSocket connections
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });
const activeClients = new Map<WebSocket, { role: 'student' | 'teacher'; studentId?: string; name: string }>();

function getOnlinePresence(): LivePresencePlayer[] {
  const onlineIds = new Set<string>();
  for (const info of activeClients.values()) {
    if (info.role === 'student' && info.studentId) {
      onlineIds.add(info.studentId);
    }
  }
  return db.students.map((s) => ({
    studentId: s.id,
    name: s.name,
    avatarUrl: s.avatarUrl,
    currentProvinceOrder: s.currentProvinceOrder,
    totalScore: s.totalScore,
    totalTimeSeconds: s.totalTimeSeconds,
    finishedAt: s.finishedAt,
    online: onlineIds.has(s.id),
  }));
}

function broadcastEvent(type: string, payload: unknown) {
  const msg = JSON.stringify({ type, payload });
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(msg);
    }
  }
}

wss.on('connection', (ws) => {
  ws.on('message', (raw) => {
    try {
      const data = JSON.parse(String(raw)) as { type: string; token?: string; text?: string };
      if (data.type === 'auth' && data.token) {
        const verified = verifyToken(data.token);
        if (!verified) {
          ws.send(JSON.stringify({ type: 'error', payload: 'Token tidak valid' }));
          return;
        }
        activeClients.set(ws, {
          role: verified.role,
          studentId: verified.studentId,
          name: verified.name,
        });
        ws.send(JSON.stringify({ type: 'presence:update', payload: getOnlinePresence() }));
        broadcastEvent('presence:update', getOnlinePresence());
        return;
      }

      const clientInfo = activeClients.get(ws);
      if (!clientInfo) return;

      if (data.type === 'chat:send' && typeof data.text === 'string') {
        const trimmed = data.text.trim().slice(0, 300);
        if (!trimmed) return;
        const student = clientInfo.studentId
          ? db.students.find((s) => s.id === clientInfo.studentId)
          : undefined;
        const chatMsg: ChatMessage = {
          id: `chat-${crypto.randomUUID()}`,
          senderId: clientInfo.studentId || 'teacher-admin',
          senderName: clientInfo.role === 'teacher' ? db.settings.adminName : (student?.name || clientInfo.name),
          senderRole: clientInfo.role,
          senderAvatar: clientInfo.role === 'teacher' ? db.settings.adminAvatarUrl : student?.avatarUrl,
          provinceOrder: student?.currentProvinceOrder,
          text: trimmed,
          createdAt: new Date().toISOString(),
        };
        db.chats.push(chatMsg);
        if (db.chats.length > 300) {
          db.chats = db.chats.slice(-300);
        }
        saveDatabase();
        broadcastEvent('chat:message', chatMsg);
      }
    } catch {
      // ignore invalid socket payload
    }
  });

  ws.on('close', () => {
    if (activeClients.has(ws)) {
      activeClients.delete(ws);
      broadcastEvent('presence:update', getOnlinePresence());
    }
  });
});

// ================= AUTH & PUBLIC BOOTSTRAP ROUTES =================

app.get('/api/public/landing', (_req, res) => {
  const envPass = (process.env.TEACHER_PASSWORD || '').trim();
  const accounts = loadTeacherAccounts();
  res.json({
    settings: {
      adminName: db.settings.adminName,
      adminAvatarUrl: db.settings.adminAvatarUrl,
      welcomeBubbleText: db.settings.welcomeBubbleText,
      certificateMinScore: db.settings.certificateMinScore,
    },
    teacherConfigured: Boolean(envPass || accounts.length > 0),
    teacherUsesEnv: Boolean(envPass),
    totalProvinces: db.provinces.length,
    totalStudents: db.students.length,
  });
});

app.post('/api/auth/teacher-claim', (req, res) => {
  const envPass = (process.env.TEACHER_PASSWORD || '').trim();
  if (envPass) {
    res.status(409).json({ error: 'Kata sandi guru sudah diatur melalui konfigurasi server.' });
    return;
  }
  const existing = loadTeacherAccounts();
  if (existing.length > 0) {
    res.status(409).json({ error: 'Akun Guru/Admin sudah diklaim sebelumnya.' });
    return;
  }
  const username = String(req.body?.username || 'admin').trim().toLowerCase();
  const fullName = String(req.body?.fullName || db.settings.adminName || 'Guru Admin').trim();
  const password = String(req.body?.password || '').trim();
  if (!username || username.length < 3) {
    res.status(400).json({ error: 'Username minimal 3 karakter.' });
    return;
  }
  if (password.length < 4) {
    res.status(400).json({ error: 'Kata sandi minimal 4 karakter.' });
    return;
  }
  const { salt, hash } = hashPassword(password);
  const now = new Date().toISOString();
  const firstTeacher: TeacherAccountRecord = {
    id: `teacher-${crypto.randomUUID().slice(0, 8)}`,
    username,
    fullName,
    roleLabel: 'Admin Utama',
    avatarUrl: db.settings.adminAvatarUrl || '',
    salt,
    hash,
    createdAt: now,
    updatedAt: now,
  };
  saveTeacherAccounts([firstTeacher]);
  const token = signToken({
    role: 'teacher',
    teacherId: firstTeacher.id,
    name: firstTeacher.fullName,
  });
  res.json({
    token,
    teacherId: firstTeacher.id,
    teacherName: firstTeacher.fullName,
    teacherUsername: firstTeacher.username,
  });
});

app.post('/api/auth/teacher-login', (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const password = String(req.body?.password || '').trim();
  const envPass = (process.env.TEACHER_PASSWORD || '').trim();
  const accounts = loadTeacherAccounts();

  if (envPass && safeEqualStrings(password, envPass)) {
    const matchedByUsername = username
      ? accounts.find((a) => a.username.toLowerCase() === username)
      : accounts[0];
    const displayName = matchedByUsername?.fullName || db.settings.adminName;
    const token = signToken({
      role: 'teacher',
      teacherId: matchedByUsername?.id || 'env-admin',
      name: displayName,
    });
    res.json({
      token,
      teacherId: matchedByUsername?.id || 'env-admin',
      teacherName: displayName,
      teacherUsername: matchedByUsername?.username || username || 'admin',
    });
    return;
  }

  if (accounts.length === 0) {
    res.status(400).json({ error: 'Akun guru belum dibuat. Silakan atur pada formulir aktivasi awal.' });
    return;
  }

  const target = username
    ? accounts.find((a) => a.username.toLowerCase() === username)
    : accounts.length === 1
      ? accounts[0]
      : undefined;

  if (!target || !verifyPasswordHash(password, target)) {
    res.status(401).json({ error: 'Username atau kata sandi Guru/Admin salah.' });
    return;
  }

  const token = signToken({
    role: 'teacher',
    teacherId: target.id,
    name: target.fullName,
  });
  res.json({
    token,
    teacherId: target.id,
    teacherName: target.fullName,
    teacherUsername: target.username,
  });
});

// Teacher Accounts CRUD (Tambah, Edit, Hapus Akun User/Guru)
app.get('/api/teacher/accounts', requireTeacher, (_req, res) => {
  const accounts = loadTeacherAccounts().map(toPublicTeacher);
  res.json({ accounts });
});

app.post('/api/teacher/accounts', requireTeacher, (req, res) => {
  const username = String(req.body?.username || '').trim().toLowerCase();
  const fullName = String(req.body?.fullName || '').trim();
  const roleLabel = String(req.body?.roleLabel || 'Guru').trim();
  const avatarUrl = String(req.body?.avatarUrl || '').trim();
  const password = String(req.body?.password || '').trim();

  if (!username || username.length < 3 || /\s/.test(username)) {
    res.status(400).json({ error: 'Username minimal 3 karakter dan tanpa spasi.' });
    return;
  }
  if (!fullName) {
    res.status(400).json({ error: 'Nama lengkap guru/user wajib diisi.' });
    return;
  }
  if (password.length < 4) {
    res.status(400).json({ error: 'Kata sandi minimal 4 karakter.' });
    return;
  }

  const accounts = loadTeacherAccounts();
  if (accounts.some((a) => a.username.toLowerCase() === username)) {
    res.status(409).json({ error: 'Username sudah digunakan akun guru lain.' });
    return;
  }

  const { salt, hash } = hashPassword(password);
  const now = new Date().toISOString();
  const created: TeacherAccountRecord = {
    id: `teacher-${crypto.randomUUID().slice(0, 8)}`,
    username,
    fullName,
    roleLabel,
    avatarUrl,
    salt,
    hash,
    createdAt: now,
    updatedAt: now,
  };
  accounts.push(created);
  saveTeacherAccounts(accounts);
  res.json({ account: toPublicTeacher(created) });
});

app.put('/api/teacher/accounts/:id', requireTeacher, (req, res) => {
  const accounts = loadTeacherAccounts();
  const idx = accounts.findIndex((a) => a.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Akun guru/user tidak ditemukan.' });
    return;
  }
  const existing = accounts[idx];
  const username = String(req.body?.username ?? existing.username).trim().toLowerCase();
  const fullName = String(req.body?.fullName ?? existing.fullName).trim();
  const roleLabel = String(req.body?.roleLabel ?? existing.roleLabel).trim();
  const avatarUrl = req.body?.avatarUrl !== undefined ? String(req.body.avatarUrl).trim() : existing.avatarUrl;
  const newPassword = String(req.body?.password || '').trim();

  if (!username || username.length < 3 || /\s/.test(username)) {
    res.status(400).json({ error: 'Username minimal 3 karakter dan tanpa spasi.' });
    return;
  }
  if (!fullName) {
    res.status(400).json({ error: 'Nama lengkap tidak boleh kosong.' });
    return;
  }
  if (accounts.some((a) => a.id !== existing.id && a.username.toLowerCase() === username)) {
    res.status(409).json({ error: 'Username sudah digunakan akun lain.' });
    return;
  }

  let salt = existing.salt;
  let hash = existing.hash;
  if (newPassword) {
    if (newPassword.length < 4) {
      res.status(400).json({ error: 'Kata sandi baru minimal 4 karakter.' });
      return;
    }
    const hashed = hashPassword(newPassword);
    salt = hashed.salt;
    hash = hashed.hash;
  }

  const updated: TeacherAccountRecord = {
    ...existing,
    username,
    fullName,
    roleLabel,
    avatarUrl,
    salt,
    hash,
    updatedAt: new Date().toISOString(),
  };
  accounts[idx] = updated;
  saveTeacherAccounts(accounts);
  res.json({ account: toPublicTeacher(updated) });
});

app.delete('/api/teacher/accounts/:id', requireTeacher, (req: AuthedRequest, res) => {
  const accounts = loadTeacherAccounts();
  if (accounts.length <= 1) {
    res.status(400).json({ error: 'Minimal harus ada 1 akun Guru/Admin aktif.' });
    return;
  }
  if (req.auth?.teacherId === req.params.id) {
    res.status(400).json({ error: 'Tidak dapat menghapus akun yang sedang digunakan saat ini.' });
    return;
  }
  const filtered = accounts.filter((a) => a.id !== req.params.id);
  if (filtered.length === accounts.length) {
    res.status(404).json({ error: 'Akun guru tidak ditemukan.' });
    return;
  }
  saveTeacherAccounts(filtered);
  res.json({ ok: true });
});

app.post('/api/auth/student-login', (req, res) => {
  const name = String(req.body?.name || '').trim().toLowerCase();
  const nisn = String(req.body?.nisn || '').trim();
  if (!name || !nisn) {
    res.status(400).json({ error: 'Masukkan Nama lengkap dan NISN.' });
    return;
  }
  const found = db.students.find(
    (s) => s.name.trim().toLowerCase() === name && s.nisn.trim() === nisn
  );
  if (!found) {
    res.status(401).json({ error: 'Nama atau NISN tidak ditemukan. Hubungi guru untuk mendaftarkan akun siswa.' });
    return;
  }
  found.lastActiveAt = new Date().toISOString();
  saveDatabase();
  const token = signToken({ role: 'student', studentId: found.id, name: found.name });
  res.json({ token, student: found });
});

// ================= GAME STATE & READ ROUTES =================

app.get('/api/game/state', requireAuth, (req: AuthedRequest, res) => {
  const onlineSet = new Set(
    Array.from(activeClients.values())
      .filter((c) => c.role === 'student' && c.studentId)
      .map((c) => c.studentId!)
  );
  const studentsWithOnline = db.students.map((s) => ({
    ...s,
    online: onlineSet.has(s.id),
  }));
  res.json({
    provinces: db.provinces,
    quizzes: req.auth?.role === 'teacher'
      ? db.quizzes
      : db.quizzes.map((q) => ({ ...q })),
    students: studentsWithOnline,
    chats: db.chats.slice(-100),
    settings: db.settings,
    ...(req.auth?.role === 'teacher'
      ? { teacherAccounts: loadTeacherAccounts().map(toPublicTeacher) }
      : {}),
  });
});

// ================= FILE UPLOAD ROUTE =================

app.post('/api/upload', requireTeacher, (req, res) => {
  upload.single('file')(req, res, (err: unknown) => {
    if (err) {
      if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
        res.status(400).json({ error: 'Ukuran berkas melebihi batas maksimal 25 MB.' });
        return;
      }
      const message = err instanceof Error ? err.message : 'Gagal memproses unggahan berkas.';
      res.status(400).json({ error: message });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'Tidak ada berkas yang diunggah.' });
      return;
    }
    res.json({
      url: `/uploads/${req.file.filename}`,
      originalName: req.file.originalname,
    });
  });
});

// ================= STUDENT GAMEPLAY ROUTES =================

app.post('/api/student/submit-quiz', requireAuth, (req: AuthedRequest, res) => {
  if (req.auth?.role !== 'student' || !req.auth.studentId) {
    res.status(403).json({ error: 'Hanya akun siswa yang dapat mengirim hasil kuis.' });
    return;
  }
  const student = db.students.find((s) => s.id === req.auth!.studentId);
  if (!student) {
    res.status(404).json({ error: 'Data siswa tidak ditemukan.' });
    return;
  }

  const provinceId = String(req.body?.provinceId || '');
  const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
  const elapsedSeconds = Math.max(1, Math.min(3600, Number(req.body?.elapsedSeconds || 15)));

  const province = db.provinces.find((p) => p.id === provinceId);
  if (!province) {
    res.status(400).json({ error: 'Provinsi tidak valid.' });
    return;
  }

  if (!isProvinceAccessibleForStudent(province, student)) {
    const lockMsg =
      province.lockStatus === 'locked'
        ? `Provinsi ${province.name} sedang dikunci oleh Guru.`
        : `Provinsi ${province.name} belum terbuka. Selesaikan provinsi sebelumnya terlebih dahulu.`;
    res.status(403).json({ error: lockMsg });
    return;
  }

  if (!Array.isArray(student.attemptedProvinceIds)) {
    student.attemptedProvinceIds = [];
  }
  if (!student.provinceAttempts || typeof student.provinceAttempts !== 'object') {
    student.provinceAttempts = {};
  }

  if (student.attemptedProvinceIds.includes(provinceId) || Boolean(student.provinceAttempts[provinceId])) {
    res.status(409).json({
      error: `Kuis untuk ${province.name} sudah pernah dikerjakan dan tidak dapat diulang.`,
    });
    return;
  }

  const provinceQuizzes = db.quizzes.filter((q) => q.provinceId === provinceId);
  if (provinceQuizzes.length === 0) {
    res.status(400).json({ error: 'Belum ada soal kuis untuk provinsi ini.' });
    return;
  }

  let correctCount = 0;
  const results = provinceQuizzes.map((q, idx) => {
    const chosen = typeof answers[idx] === 'number' ? answers[idx] : -1;
    const isCorrect = chosen === q.correctIndex;
    if (isCorrect) correctCount += 1;
    return {
      questionId: q.id,
      chosenIndex: chosen,
      correctIndex: q.correctIndex,
      isCorrect,
      explanation: q.explanation,
    };
  });

  const allCorrect = correctCount === provinceQuizzes.length;
  const baseXp = correctCount * 40;
  const perfectBonus = allCorrect ? 20 : 0;
  const speedBonus = allCorrect ? (elapsedSeconds <= 45 ? 20 : elapsedSeconds <= 90 ? 10 : 0) : 0;
  const earnedScore = baseXp + perfectBonus + speedBonus;

  student.totalAnswers += provinceQuizzes.length;
  student.correctAnswers += correctCount;
  student.totalTimeSeconds += elapsedSeconds;
  student.totalScore += earnedScore;
  student.quizzesCompleted += 1;
  student.lastActiveAt = new Date().toISOString();

  const collectedImage =
    province.traditionalFoodImage ||
    province.traditionalClothesImage ||
    province.traditionalHouseImage ||
    province.provinceImage ||
    province.capitalImage ||
    province.iconImage ||
    '';

  const attemptRecord = {
    provinceId: province.id,
    provinceOrder: province.order,
    provinceName: province.name,
    island: province.island,
    correctCount,
    totalQuestions: provinceQuizzes.length,
    earnedXp: earnedScore,
    allCorrect,
    completedAt: new Date().toISOString(),
    souvenirFood: province.traditionalFood,
    souvenirCraft: province.traditionalClothes,
    collectedImage,
  };
  student.attemptedProvinceIds.push(province.id);
  student.provinceAttempts[province.id] = attemptRecord;

  // Update weekly progress for today
  const todayStr = new Date().toISOString().slice(0, 10);
  const dayLabel = getDayLabelIndo(todayStr);
  if (!student.weeklyProgress) student.weeklyProgress = [];
  let todayEntry = student.weeklyProgress.find((w) => w.date === todayStr);
  if (!todayEntry) {
    todayEntry = {
      date: todayStr,
      dayLabel,
      scoreEarned: 0,
      provincesCleared: 0,
      accuracyPercent: 100,
    };
    student.weeklyProgress.push(todayEntry);
    if (student.weeklyProgress.length > 7) {
      student.weeklyProgress = student.weeklyProgress.slice(-7);
    }
  }
  todayEntry.scoreEarned += earnedScore;
  todayEntry.provincesCleared += 1;
  todayEntry.accuracyPercent = student.totalAnswers > 0
    ? Math.round((student.correctAnswers / student.totalAnswers) * 100)
    : 100;

  // Aturan Baru: Lanjutkan Perjalanan (meskipun ada jawaban salah, tidak kembali ke awal)
  if (province.order >= student.currentProvinceOrder) {
    student.currentProvinceOrder = Math.min(39, province.order + 1);
  }
  student.unlockedProvinceOrder = Math.max(
    student.unlockedProvinceOrder,
    Math.min(38, province.order + 1)
  );
  if (
    (province.order === 38 || student.attemptedProvinceIds.length >= 38) &&
    !student.finishedAt
  ) {
    student.finishedAt = new Date().toISOString();
    student.currentProvinceOrder = 39;
  }

  saveDatabase();
  broadcastEvent('presence:update', getOnlinePresence());
  broadcastEvent('leaderboard:update', db.students);

  res.json({
    allCorrect,
    correctCount,
    totalQuestions: provinceQuizzes.length,
    earnedScore,
    perfectBonus,
    speedBonus,
    results,
    attempt: attemptRecord,
    student,
  });
});

app.post('/api/student/move-province', requireAuth, (req: AuthedRequest, res) => {
  if (req.auth?.role !== 'student' || !req.auth.studentId) {
    res.status(403).json({ error: 'Hanya siswa.' });
    return;
  }
  const student = db.students.find((s) => s.id === req.auth!.studentId);
  if (!student) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  const order = Number(req.body?.order);
  const targetProv = db.provinces.find((p) => p.order === order);
  if (!Number.isInteger(order) || order < 1 || !targetProv || !isProvinceAccessibleForStudent(targetProv, student)) {
    res.status(403).json({ error: 'Provinsi sedang dikunci atau belum terbuka.' });
    return;
  }
  student.currentProvinceOrder = order;
  student.lastActiveAt = new Date().toISOString();
  saveDatabase();
  broadcastEvent('presence:update', getOnlinePresence());
  res.json({ student });
});

// ================= TEACHER CRUD ROUTES =================

// Students CRUD
app.post('/api/teacher/students', requireTeacher, (req, res) => {
  const name = String(req.body?.name || '').trim();
  const nisn = String(req.body?.nisn || '').trim();
  const className = String(req.body?.className || 'Kelas 5A').trim();
  const avatarUrl = String(req.body?.avatarUrl || '').trim();

  if (!name || !nisn) {
    res.status(400).json({ error: 'Nama siswa dan NISN wajib diisi.' });
    return;
  }
  if (db.students.some((s) => s.nisn === nisn)) {
    res.status(409).json({ error: 'NISN sudah terdaftar untuk siswa lain.' });
    return;
  }

  const todayStr = new Date().toISOString().slice(0, 10);
  const newStudent: StudentPlayer = {
    id: `std-${crypto.randomUUID().slice(0, 8)}`,
    name,
    nisn,
    className,
    avatarUrl,
    currentProvinceOrder: 1,
    unlockedProvinceOrder: 1,
    totalScore: 0,
    totalTimeSeconds: 0,
    quizzesCompleted: 0,
    correctAnswers: 0,
    totalAnswers: 0,
    attemptedProvinceIds: [],
    provinceAttempts: {},
    lastActiveAt: new Date().toISOString(),
    weeklyProgress: [
      {
        date: todayStr,
        dayLabel: getDayLabelIndo(todayStr),
        scoreEarned: 0,
        provincesCleared: 0,
        accuracyPercent: 100,
      },
    ],
  };
  db.students.push(newStudent);
  saveDatabase();
  broadcastEvent('leaderboard:update', db.students);
  broadcastEvent('presence:update', getOnlinePresence());
  res.json({ student: newStudent });
});

app.put('/api/teacher/students/:id', requireTeacher, (req, res) => {
  const idx = db.students.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  const existing = db.students[idx];
  const name = String(req.body?.name ?? existing.name).trim();
  const nisn = String(req.body?.nisn ?? existing.nisn).trim();
  const className = String(req.body?.className ?? existing.className).trim();
  const avatarUrl = String(req.body?.avatarUrl ?? existing.avatarUrl).trim();
  const resetProgress = Boolean(req.body?.resetProgress);

  if (!name || !nisn) {
    res.status(400).json({ error: 'Nama dan NISN tidak boleh kosong.' });
    return;
  }
  if (db.students.some((s) => s.id !== existing.id && s.nisn === nisn)) {
    res.status(409).json({ error: 'NISN sudah digunakan siswa lain.' });
    return;
  }

  const updated: StudentPlayer = {
    ...existing,
    name,
    nisn,
    className,
    avatarUrl,
    ...(resetProgress
      ? {
          currentProvinceOrder: 1,
          unlockedProvinceOrder: 1,
          totalScore: 0,
          totalTimeSeconds: 0,
          quizzesCompleted: 0,
          correctAnswers: 0,
          totalAnswers: 0,
          attemptedProvinceIds: [],
          provinceAttempts: {},
          finishedAt: undefined,
        }
      : {}),
  };
  db.students[idx] = updated;
  saveDatabase();
  broadcastEvent('leaderboard:update', db.students);
  broadcastEvent('presence:update', getOnlinePresence());
  res.json({ student: updated });
});

app.delete('/api/teacher/students/:id', requireTeacher, (req, res) => {
  const before = db.students.length;
  db.students = db.students.filter((s) => s.id !== req.params.id);
  if (db.students.length === before) {
    res.status(404).json({ error: 'Siswa tidak ditemukan.' });
    return;
  }
  saveDatabase();
  broadcastEvent('leaderboard:update', db.students);
  broadcastEvent('presence:update', getOnlinePresence());
  res.json({ ok: true });
});

// Province Profile & Lock/Unlock Control
const ALLOWED_LOCK_STATUSES = new Set<ProvinceLockStatus>(['sequential', 'open', 'locked']);

app.put('/api/teacher/provinces/:id/lock', requireTeacher, (req, res) => {
  const idx = db.provinces.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Provinsi tidak ditemukan.' });
    return;
  }
  const lockStatus = String(req.body?.lockStatus || '') as ProvinceLockStatus;
  if (!ALLOWED_LOCK_STATUSES.has(lockStatus)) {
    res.status(400).json({ error: 'Status kunci provinsi tidak valid.' });
    return;
  }
  db.provinces[idx] = {
    ...db.provinces[idx],
    lockStatus,
  };
  saveDatabase();
  broadcastEvent('provinces:update', db.provinces);
  res.json({ province: db.provinces[idx] });
});

app.post('/api/teacher/provinces/bulk-lock', requireTeacher, (req, res) => {
  const lockStatus = String(req.body?.lockStatus || '') as ProvinceLockStatus;
  const island = req.body?.island ? String(req.body.island) : 'ALL';
  if (!ALLOWED_LOCK_STATUSES.has(lockStatus)) {
    res.status(400).json({ error: 'Status kunci provinsi tidak valid.' });
    return;
  }
  db.provinces = db.provinces.map((p) =>
    island === 'ALL' || p.island === island ? { ...p, lockStatus } : p
  );
  saveDatabase();
  broadcastEvent('provinces:update', db.provinces);
  res.json({ provinces: db.provinces });
});

app.put('/api/teacher/provinces/:id', requireTeacher, (req, res) => {
  const idx = db.provinces.findIndex((p) => p.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Provinsi tidak ditemukan.' });
    return;
  }
  const existing = db.provinces[idx];
  const body = req.body as Partial<ProvinceProfile>;
  const lockStatus: ProvinceLockStatus =
    body.lockStatus && ALLOWED_LOCK_STATUSES.has(body.lockStatus)
      ? body.lockStatus
      : existing.lockStatus || 'sequential';
  const updated: ProvinceProfile = {
    ...existing,
    name: String(body.name ?? existing.name),
    provinceImage: body.provinceImage !== undefined ? body.provinceImage : existing.provinceImage,
    capital: String(body.capital ?? existing.capital),
    capitalImage: body.capitalImage !== undefined ? body.capitalImage : existing.capitalImage,
    iconEmoji: String(body.iconEmoji ?? existing.iconEmoji),
    iconImage: body.iconImage !== undefined ? body.iconImage : existing.iconImage,
    localLanguage: String(body.localLanguage ?? existing.localLanguage),
    traditionalHouse: String(body.traditionalHouse ?? existing.traditionalHouse),
    traditionalHouseDesc: String(body.traditionalHouseDesc ?? existing.traditionalHouseDesc),
    traditionalHouseImage: body.traditionalHouseImage !== undefined ? body.traditionalHouseImage : existing.traditionalHouseImage,
    traditionalClothes: String(body.traditionalClothes ?? existing.traditionalClothes),
    traditionalClothesDesc: String(body.traditionalClothesDesc ?? existing.traditionalClothesDesc),
    traditionalClothesImage: body.traditionalClothesImage !== undefined ? body.traditionalClothesImage : existing.traditionalClothesImage,
    traditionalWeapon: String(body.traditionalWeapon ?? existing.traditionalWeapon),
    traditionalWeaponDesc: String(body.traditionalWeaponDesc ?? existing.traditionalWeaponDesc),
    traditionalWeaponImage: body.traditionalWeaponImage !== undefined ? body.traditionalWeaponImage : existing.traditionalWeaponImage,
    traditionalFood: String(body.traditionalFood ?? existing.traditionalFood),
    traditionalFoodDesc: String(body.traditionalFoodDesc ?? existing.traditionalFoodDesc),
    traditionalFoodImage: body.traditionalFoodImage !== undefined ? body.traditionalFoodImage : existing.traditionalFoodImage,
    traditionalDance: String(body.traditionalDance ?? existing.traditionalDance),
    traditionalDanceDesc: String(body.traditionalDanceDesc ?? existing.traditionalDanceDesc),
    traditionalDanceImage: body.traditionalDanceImage !== undefined ? body.traditionalDanceImage : existing.traditionalDanceImage,
    shortHistory: String(body.shortHistory ?? existing.shortHistory),
    distinctCulture: String(body.distinctCulture ?? existing.distinctCulture),
    studyDocumentUrl: body.studyDocumentUrl !== undefined ? body.studyDocumentUrl : existing.studyDocumentUrl,
    studyDocumentName: body.studyDocumentName !== undefined ? body.studyDocumentName : existing.studyDocumentName,
    lockStatus,
    guideName: body.guideName !== undefined ? String(body.guideName).trim() : existing.guideName,
    guideAvatarUrl: body.guideAvatarUrl !== undefined ? body.guideAvatarUrl : existing.guideAvatarUrl,
    guideGreeting: body.guideGreeting !== undefined ? String(body.guideGreeting).trim() : existing.guideGreeting,
  };
  db.provinces[idx] = updated;
  saveDatabase();
  broadcastEvent('provinces:update', db.provinces);
  res.json({ province: updated });
});

// Quiz CRUD
app.post('/api/teacher/quizzes', requireTeacher, (req, res) => {
  const b = req.body as Partial<QuizQuestion>;
  if (!b.provinceId || !b.question || !Array.isArray(b.options) || b.options.length !== 4) {
    res.status(400).json({ error: 'Data soal kuis tidak lengkap (harus memiliki 4 pilihan).' });
    return;
  }
  const quiz: QuizQuestion = {
    id: `quiz-${crypto.randomUUID().slice(0, 8)}`,
    provinceId: String(b.provinceId),
    category: b.category || 'Sejarah & Budaya',
    question: String(b.question).trim(),
    options: [
      String(b.options[0]).trim(),
      String(b.options[1]).trim(),
      String(b.options[2]).trim(),
      String(b.options[3]).trim(),
    ],
    correctIndex: Math.max(0, Math.min(3, Number(b.correctIndex ?? 0))),
    explanation: String(b.explanation || '').trim(),
    imageUrl: b.imageUrl ? String(b.imageUrl) : undefined,
  };
  db.quizzes.push(quiz);
  saveDatabase();
  broadcastEvent('quizzes:update', db.quizzes);
  res.json({ quiz });
});

app.put('/api/teacher/quizzes/:id', requireTeacher, (req, res) => {
  const idx = db.quizzes.findIndex((q) => q.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Soal kuis tidak ditemukan.' });
    return;
  }
  const existing = db.quizzes[idx];
  const b = req.body as Partial<QuizQuestion>;
  const updated: QuizQuestion = {
    ...existing,
    category: b.category ?? existing.category,
    question: b.question !== undefined ? String(b.question).trim() : existing.question,
    options: Array.isArray(b.options) && b.options.length === 4
      ? [String(b.options[0]), String(b.options[1]), String(b.options[2]), String(b.options[3])]
      : existing.options,
    correctIndex: b.correctIndex !== undefined ? Math.max(0, Math.min(3, Number(b.correctIndex))) : existing.correctIndex,
    explanation: b.explanation !== undefined ? String(b.explanation).trim() : existing.explanation,
    imageUrl: b.imageUrl !== undefined ? b.imageUrl : existing.imageUrl,
  };
  db.quizzes[idx] = updated;
  saveDatabase();
  broadcastEvent('quizzes:update', db.quizzes);
  res.json({ quiz: updated });
});

app.delete('/api/teacher/quizzes/:id', requireTeacher, (req, res) => {
  const before = db.quizzes.length;
  db.quizzes = db.quizzes.filter((q) => q.id !== req.params.id);
  if (db.quizzes.length === before) {
    res.status(404).json({ error: 'Soal tidak ditemukan.' });
    return;
  }
  saveDatabase();
  broadcastEvent('quizzes:update', db.quizzes);
  res.json({ ok: true });
});

// Teacher Chat Moderation
app.delete('/api/teacher/chats/:id', requireTeacher, (req, res) => {
  db.chats = db.chats.filter((c) => c.id !== req.params.id);
  saveDatabase();
  broadcastEvent('chat:delete', req.params.id);
  res.json({ ok: true });
});

// Admin Settings & Welcome Bubble CRUD
app.put('/api/teacher/settings', requireTeacher, (req, res) => {
  const b = req.body as Partial<AdminSettings>;
  db.settings = {
    ...db.settings,
    adminName: b.adminName !== undefined ? String(b.adminName).trim() : db.settings.adminName,
    adminAvatarUrl: b.adminAvatarUrl !== undefined ? String(b.adminAvatarUrl).trim() : db.settings.adminAvatarUrl,
    welcomeBubbleText: b.welcomeBubbleText !== undefined ? String(b.welcomeBubbleText).trim() : db.settings.welcomeBubbleText,
    certificateMinScore: b.certificateMinScore !== undefined ? Math.max(0, Number(b.certificateMinScore)) : db.settings.certificateMinScore,
    gasWebAppUrl: b.gasWebAppUrl !== undefined ? String(b.gasWebAppUrl).trim() : db.settings.gasWebAppUrl,
  };
  saveDatabase();
  broadcastEvent('settings:update', db.settings);
  res.json({ settings: db.settings });
});

// Manual & Auto Google Sheets (GAS) Sync
app.post('/api/gas/sync', requireTeacher, async (req, res) => {
  const result = await syncToGoogleSheets(resolveBaseUrl(req));
  res.status(result.ok ? 200 : 400).json({ ...result, settings: db.settings });
});

// Auto-sync via navigator.sendBeacon when app closes
app.post('/api/gas/beacon', async (req, res) => {
  const token = String(req.body?.token || '');
  const verified = verifyToken(token);
  if (!verified) {
    res.status(401).json({ ok: false });
    return;
  }
  saveDatabase();
  if (db.settings.gasWebAppUrl && isAllowedGasUrl(db.settings.gasWebAppUrl)) {
    const result = await syncToGoogleSheets(resolveBaseUrl(req));
    res.json(result);
    return;
  }
  res.json({ ok: true, message: 'Data lokal disimpan saat keluar.' });
});

// ================= START VITE / STATIC SERVER =================

async function start() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Si Bolang server running at http://localhost:${PORT}`);
  });
}

start();
