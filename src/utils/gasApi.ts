import {
  INITIAL_CHATS,
  INITIAL_PROVINCES,
  INITIAL_QUIZZES,
  INITIAL_SETTINGS,
  INITIAL_STUDENTS,
} from '../data/provincesSeed.ts';

const GAS_URL =
  'https://script.google.com/macros/s/AKfycbyU6J7KdYUbjnZv6EOuTbGjKbhxfVG_at80D_hACv1AvA5niEHdWbKW5334E55ciLeCCQ/exec';

const originalFetch = window.fetch.bind(window);
const originalSendBeacon = navigator.sendBeacon?.bind(navigator);

type GasResponse = {
  status: number;
  data: unknown;
};

async function callGas(
  path: string,
  method: string,
  token: string | null,
  body: unknown,
): Promise<GasResponse> {
  const response = await originalFetch(GAS_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify({
      path,
      method,
      token,
      body,
    }),
    redirect: 'follow',
  });

  const text = await response.text();

  try {
    return JSON.parse(text) as GasResponse;
  } catch {
    throw new Error('Respons Google Apps Script tidak valid.');
  }
}

function extractApiPath(input: RequestInfo | URL): string | null {
  const rawUrl =
    typeof input === 'string'
      ? input
      : input instanceof URL
        ? input.toString()
        : input.url;

  const url = new URL(rawUrl, window.location.origin);
  const apiIndex = url.pathname.indexOf('/api/');

  if (apiIndex === -1) return null;

  return url.pathname.slice(apiIndex) + url.search;
}

function getToken(headers: HeadersInit | undefined): string | null {
  if (!headers) return null;

  const normalized = new Headers(headers);
  const authorization = normalized.get('Authorization');

  if (!authorization?.startsWith('Bearer ')) return null;

  return authorization.slice(7);
}

async function fileToBase64(file: File): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  let binary = '';

  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(
      ...bytes.subarray(i, i + chunkSize),
    );
  }

  return window.btoa(binary);
}

async function parseBody(
  input: RequestInfo | URL,
  init: RequestInit | undefined,
  path: string,
): Promise<unknown> {
  let body: unknown = {};

  const rawBody =
    init?.body ??
    (input instanceof Request
      ? await input.clone().text().catch(() => '')
      : undefined);

  if (rawBody instanceof FormData) {
    const file = rawBody.get('file');

    if (file instanceof File) {
      body = {
        file: {
          name: file.name,
          mimeType: file.type,
          base64: await fileToBase64(file),
        },
      };
    }
  } else if (typeof rawBody === 'string' && rawBody.trim()) {
    try {
      body = JSON.parse(rawBody);
    } catch {
      body = {};
    }
  } else if (rawBody instanceof Blob) {
    const text = await rawBody.text();
    try {
      body = JSON.parse(text);
    } catch {
      body = {};
    }
  }

  if (
    path === '/api/auth/teacher-claim' &&
    body &&
    typeof body === 'object'
  ) {
    body = {
      ...(body as Record<string, unknown>),
      seed: {
        provinces: INITIAL_PROVINCES,
        quizzes: INITIAL_QUIZZES,
        students: INITIAL_STUDENTS,
        chats: INITIAL_CHATS,
        settings: {
          ...INITIAL_SETTINGS,
          gasWebAppUrl: GAS_URL,
        },
      },
    };
  }

  return body;
}

class GasWebSocket {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;

  readonly CONNECTING = 0;
  readonly OPEN = 1;
  readonly CLOSING = 2;
  readonly CLOSED = 3;

  readyState = GasWebSocket.CONNECTING;
  onopen: ((event: Event) => void) | null = null;
  onmessage: ((event: MessageEvent) => void) | null = null;
  onclose: ((event: CloseEvent) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;

  private token: string | null = null;
  private timer: number | null = null;
  private closed = false;

  constructor(_url: string | URL) {
    window.setTimeout(() => {
      if (this.closed) return;
      this.readyState = GasWebSocket.OPEN;
      this.onopen?.(new Event('open'));
    }, 0);
  }

  send(data: string): void {
    let message: {
      type?: string;
      token?: string;
      text?: string;
    };

    try {
      message = JSON.parse(data);
    } catch {
      return;
    }

    if (message.type === 'auth' && message.token) {
      this.token = message.token;
      void this.poll();
      this.timer = window.setInterval(() => {
        void this.poll();
      }, 8000);
      return;
    }

    if (message.type === 'chat:send' && this.token) {
      void callGas('/api/chat/send', 'POST', this.token, {
        text: message.text || '',
      }).then(() => this.poll());
    }
  }

  close(): void {
    this.closed = true;
    this.readyState = GasWebSocket.CLOSED;

    if (this.timer !== null) {
      window.clearInterval(this.timer);
      this.timer = null;
    }

    this.onclose?.(new CloseEvent('close'));
  }

  private emit(type: string, payload: unknown): void {
    if (this.closed) return;

    this.onmessage?.(
      new MessageEvent('message', {
        data: JSON.stringify({ type, payload }),
      }),
    );
  }

  private async poll(): Promise<void> {
    if (!this.token || this.closed) return;

    try {
      const result = await callGas(
        '/api/poll',
        'GET',
        this.token,
        {},
      );

      if (result.status !== 200) return;

      const data = result.data as {
        presence?: unknown;
        students?: unknown;
        chats?: Array<unknown>;
        provinces?: unknown;
        quizzes?: unknown;
        settings?: unknown;
      };

      this.emit('presence:update', data.presence || []);
      this.emit('leaderboard:update', data.students || []);
      this.emit('provinces:update', data.provinces || []);
      this.emit('quizzes:update', data.quizzes || []);
      this.emit('settings:update', data.settings || {});

      for (const chat of data.chats || []) {
        this.emit('chat:message', chat);
      }
    } catch {
      // Polling berikutnya akan mencoba lagi.
    }
  }
}

let installed = false;

export function installGasApi(): void {
  if (installed) return;
  installed = true;

  window.fetch = async (
    input: RequestInfo | URL,
    init?: RequestInit,
  ): Promise<Response> => {
    const path = extractApiPath(input);

    if (!path) {
      return originalFetch(input, init);
    }

    const method = (
      init?.method ||
      (input instanceof Request ? input.method : 'GET')
    ).toUpperCase();

    const headers =
      init?.headers ||
      (input instanceof Request ? input.headers : undefined);

    const token = getToken(headers);
    const body = await parseBody(input, init, path);

    const result = await callGas(path, method, token, body);

    return new Response(JSON.stringify(result.data), {
      status: result.status,
      headers: {
        'Content-Type': 'application/json',
      },
    });
  };

  if (originalSendBeacon) {
    navigator.sendBeacon = (
      url: string | URL,
      data?: BodyInit | null,
    ): boolean => {
      const path = extractApiPath(url);

      if (!path) {
        return originalSendBeacon(url, data);
      }

      void (async () => {
        let token: string | null = null;

        try {
          const text =
            data instanceof Blob
              ? await data.text()
              : typeof data === 'string'
                ? data
                : '';

          token = JSON.parse(text).token || null;
        } catch {
          token = null;
        }

        await callGas(path, 'POST', token, {});
      })();

      return true;
    };
  }

  window.WebSocket = GasWebSocket as unknown as typeof WebSocket;
}
