/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AdminSettings,
  AuthSession,
  ChatMessage,
  LivePresencePlayer,
  ProvinceProfile,
  QuizQuestion,
  StudentPlayer,
  TeacherAccountPublic,
} from './types.ts';
import { LoginScreen } from './components/LoginScreen.tsx';
import { StudentGameboard } from './components/StudentGameboard.tsx';
import { TeacherDashboard } from './components/TeacherDashboard.tsx';
import { INITIAL_SETTINGS } from './data/provincesSeed.ts';
import { initAutoBgmUnlock, playChatPopSound, playTapSound } from './utils/soundFx.ts';

const SESSION_STORAGE_KEY = 'sibolang_active_session';

function loadSavedSession(): AuthSession | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AuthSession;
    if (parsed && parsed.token && parsed.role) return parsed;
  } catch {
    // ignore storage errors
  }
  return null;
}

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(() => loadSavedSession());
  const [provinces, setProvinces] = useState<ProvinceProfile[]>([]);
  const [quizzes, setQuizzes] = useState<QuizQuestion[]>([]);
  const [students, setStudents] = useState<StudentPlayer[]>([]);
  const [teacherAccounts, setTeacherAccounts] = useState<TeacherAccountPublic[]>([]);
  const [chats, setChats] = useState<ChatMessage[]>([]);
  const [settings, setSettings] = useState<AdminSettings>(INITIAL_SETTINGS);
  const [presence, setPresence] = useState<LivePresencePlayer[]>([]);
  const [loadingState, setLoadingState] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);

  useEffect(() => {
    initAutoBgmUnlock();
  }, []);

  const handleLoginSuccess = useCallback((nextSession: AuthSession) => {
    try {
      window.sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(nextSession));
    } catch {
      // ignore
    }
    setSession(nextSession);
  }, []);

  const fetchGameState = useCallback(async (activeSession: AuthSession) => {
    setLoadingState(true);
    try {
      const res = await fetch('/api/game/state', {
        headers: { Authorization: `Bearer ${activeSession.token}` },
      });
      if (res.status === 401) {
        try {
          window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
        } catch {
          // ignore
        }
        setSession(null);
        return;
      }
      if (!res.ok) return;
      const data = await res.json();
      setProvinces(data.provinces || []);
      setQuizzes(data.quizzes || []);
      setStudents(data.students || []);
      setChats(data.chats || []);
      if (data.teacherAccounts) setTeacherAccounts(data.teacherAccounts);
      if (data.settings) setSettings(data.settings);
    } finally {
      setLoadingState(false);
    }
  }, []);

  // Load initial state upon login
  useEffect(() => {
    if (!session) return;
    fetchGameState(session);
  }, [session, fetchGameState]);

  // Real-time WebSocket connection with auto-reconnect
  useEffect(() => {
    if (!session) return;
    let closedByUser = false;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'auth', token: session.token }));
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as { type: string; payload: unknown };
          if (msg.type === 'presence:update') {
            setPresence(msg.payload as LivePresencePlayer[]);
          } else if (msg.type === 'leaderboard:update') {
            setStudents(msg.payload as StudentPlayer[]);
          } else if (msg.type === 'chat:message') {
            const incoming = msg.payload as ChatMessage;
            setChats((prev) => {
              if (prev.some((c) => c.id === incoming.id)) return prev;
              const myId = session.studentId || 'teacher-admin';
              if (incoming.senderId !== myId) {
                playChatPopSound();
              }
              return [...prev, incoming];
            });
          } else if (msg.type === 'chat:delete') {
            const deletedId = String(msg.payload);
            setChats((prev) => prev.filter((c) => c.id !== deletedId));
          } else if (msg.type === 'provinces:update') {
            setProvinces(msg.payload as ProvinceProfile[]);
          } else if (msg.type === 'quizzes:update') {
            setQuizzes(msg.payload as QuizQuestion[]);
          } else if (msg.type === 'settings:update') {
            setSettings(msg.payload as AdminSettings);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onclose = () => {
        if (!closedByUser) {
          reconnectTimer = setTimeout(connect, 2000);
        }
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [session]);

  // Auto-sync to integrated Google Sheets (GAS) when app closes
  useEffect(() => {
    if (!session) return;
    const handleUnloadSync = () => {
      try {
        const blob = new Blob([JSON.stringify({ token: session.token })], {
          type: 'application/json',
        });
        navigator.sendBeacon('/api/gas/beacon', blob);
      } catch {
        // ignore beacon failure
      }
    };
    window.addEventListener('pagehide', handleUnloadSync);
    window.addEventListener('beforeunload', handleUnloadSync);
    return () => {
      window.removeEventListener('pagehide', handleUnloadSync);
      window.removeEventListener('beforeunload', handleUnloadSync);
    };
  }, [session]);

  const handleSendChat = useCallback((text: string) => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'chat:send', text }));
    }
  }, []);

  const handleLogout = () => {
    playTapSound();
    wsRef.current?.close();
    try {
      window.sessionStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // ignore
    }
    setSession(null);
  };

  if (!session) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  if (loadingState && provinces.length === 0) {
    return (
      <div className="min-h-screen bg-[#FDF6E9] flex items-center justify-center p-6">
        <div className="surface-parchment rounded-3xl p-8 text-center max-w-sm w-full">
          <div className="w-12 h-12 rounded-full border-4 border-[#4A2E1B] border-t-[#FBBF24] animate-spin mx-auto mb-4" />
          <p className="font-display text-lg font-bold text-[#2B1810]">
            Menyiapkan Peta Nusantara...
          </p>
        </div>
      </div>
    );
  }

  if (session.role === 'teacher') {
    return (
      <TeacherDashboard
        token={session.token}
        currentTeacherId={session.teacherId}
        provinces={provinces}
        quizzes={quizzes}
        students={students}
        teacherAccounts={teacherAccounts}
        presence={presence}
        chats={chats}
        settings={settings}
        onRefreshState={() => fetchGameState(session)}
        onSendChat={handleSendChat}
        onLogout={handleLogout}
      />
    );
  }

  const currentStudent =
    students.find((s) => s.id === session.studentId) ||
    students[0];

  if (!currentStudent) {
    return <LoginScreen onLoginSuccess={handleLoginSuccess} />;
  }

  return (
    <StudentGameboard
      token={session.token}
      student={currentStudent}
      provinces={provinces}
      quizzes={quizzes}
      students={students}
      presence={presence}
      chats={chats}
      settings={settings}
      onUpdateStudent={(updated) => {
        setStudents((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      }}
      onSendChat={handleSendChat}
      onLogout={handleLogout}
    />
  );
}
