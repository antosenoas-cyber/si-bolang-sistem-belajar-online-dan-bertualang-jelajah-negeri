import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  FileText,
  Maximize2,
  Minimize2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
const getDriveFileId = (link: string) => {
  const match = link.match(/\/d\/([^/]+)/);
  return match ? match[1] : null;
};
interface InlineDocumentViewerProps {
  url: string;
  fileName?: string;
  token: string;
  provinceName: string;
  compact?: boolean;
  onClose?: () => void;
}

interface PdfPageCanvasProps {
  pdfDoc: pdfjsLib.PDFDocumentProxy;
  pageNumber: number;
  totalPages: number;
  zoom: number;
  maxRenderWidth: number;
}

const PdfPageCanvas: React.FC<PdfPageCanvasProps> = ({
  pdfDoc,
  pageNumber,
  totalPages,
  zoom,
  maxRenderWidth,
}) => {
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  // Immediately render first 5 pages; lazy-render remaining pages as user scrolls near them
  const [shouldRender, setShouldRender] = useState(pageNumber <= 5);
  const [rendering, setRendering] = useState(true);

  useEffect(() => {
    if (shouldRender) return;
    const el = wrapperRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShouldRender(true);
          observer.disconnect();
        }
      },
      { root: null, rootMargin: '1200px 0px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [shouldRender]);

  useEffect(() => {
    if (!shouldRender) return;
    let cancelled = false;
    let renderTask: pdfjsLib.RenderTask | null = null;

    const renderPage = async () => {
      setRendering(true);
      try {
        const page = await pdfDoc.getPage(pageNumber);
        if (cancelled) return;

        const baseViewport = page.getViewport({ scale: 1 });
        const targetWidth = Math.max(260, maxRenderWidth - 28);
        const fitScale = targetWidth / baseViewport.width;
        const cssScale = Math.max(0.5, fitScale * zoom);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);

        const viewport = page.getViewport({ scale: cssScale });
        const renderViewport = page.getViewport({ scale: cssScale * dpr });

        const canvas = canvasRef.current;
        if (!canvas || cancelled) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        canvas.width = Math.floor(renderViewport.width);
        canvas.height = Math.floor(renderViewport.height);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        renderTask = page.render({
          canvasContext: ctx,
          viewport: renderViewport,
          canvas,
        });
        await renderTask.promise;
      } catch (err) {
        const name = (err as { name?: string })?.name;
        if (name !== 'RenderingCancelledException' && !cancelled) {
          console.error('PDF page render error:', err);
        }
      } finally {
        if (!cancelled) setRendering(false);
      }
    };

    renderPage();

    return () => {
      cancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pageNumber, zoom, maxRenderWidth, shouldRender]);

  return (
    <div ref={wrapperRef} className="relative flex flex-col items-center w-full">
      <div className="relative min-h-[220px] flex items-center justify-center">
        {(!shouldRender || rendering) && (
          <div className="px-4 py-8 text-xs font-bold text-[#6F4528] bg-white/80 rounded-lg border border-[#DFC092]">
            Memuat halaman {pageNumber} dari {totalPages}...
          </div>
        )}
        <canvas
          ref={canvasRef}
          className={`rounded-lg shadow-md border border-[#DFC092] bg-white max-w-full ${
            !shouldRender ? 'hidden' : ''
          }`}
        />
      </div>
      <div className="mt-1.5 text-[11px] font-bold text-[#6F4528]">
        Halaman {pageNumber} / {totalPages}
      </div>
    </div>
  );
};

export const InlineDocumentViewer: React.FC<InlineDocumentViewerProps> = ({
  url,
  fileName,
  token,
  provinceName,
  compact = false,
  onClose,
}) => {
  const [paragraphs, setParagraphs] = useState<string[]>([]);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [docError, setDocError] = useState('');
  // Inside Province Study Modal (compact=false), expand full document height naturally by default so every page is visible as user scrolls
  const [expanded, setExpanded] = useState(!compact);

  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [showAllPages, setShowAllPages] = useState(true);
  const [pdfZoom, setPdfZoom] = useState(1);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const [containerWidth, setContainerWidth] = useState(640);
  const pdfContainerRef = useRef<HTMLDivElement | null>(null);

  const cleanPath = url.split(/[?#]/)[0].toLowerCase();
  const cleanName = (fileName || '').toLowerCase();
  const isPdf = cleanPath.endsWith('.pdf') || cleanName.endsWith('.pdf');
  const isDriveFile = url.includes('drive.google.com');
const driveFileId = isDriveFile ? getDriveFileId(url) : null;
  const isDocx =
    cleanPath.endsWith('.docx') ||
    cleanPath.endsWith('.doc') ||
    cleanName.endsWith('.docx') ||
    cleanName.endsWith('.doc');
  const isImage =
    cleanPath.endsWith('.jpg') ||
    cleanPath.endsWith('.jpeg') ||
    cleanPath.endsWith('.png') ||
    cleanPath.endsWith('.webp');

  useEffect(() => {
    const el = pdfContainerRef.current;
    if (!el) return;

    const updateWidth = () => {
      if (el.clientWidth > 0) {
        setContainerWidth(el.clientWidth);
      }
    };
    updateWidth();

    const observer = new ResizeObserver(updateWidth);
    observer.observe(el);
    return () => observer.disconnect();
  }, [isPdf, expanded]);

  useEffect(() => {
    if (driveFileId) return;
    if (!isPdf) {
      setPdfDoc(null);
      setNumPages(0);
      setPdfError('');
      return;
    }

    let cancelled = false;
    let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
    let loadedDoc: pdfjsLib.PDFDocumentProxy | null = null;
    setPdfLoading(true);
    setPdfError('');
    setCurrentPage(1);
    setShowAllPages(true);

    (async () => {
      try {
        const res = await fetch(url);
        if (!res.ok) {
          throw new Error('Berkas PDF tidak dapat dimuat dari server.');
        }
        const buffer = await res.arrayBuffer();
        if (cancelled) return;

        loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(buffer) });
        loadedDoc = await loadingTask.promise;
        if (cancelled) {
          await loadedDoc.cleanup();
          return;
        }
        setPdfDoc(loadedDoc);
        setNumPages(loadedDoc.numPages);
        setShowAllPages(true);
      } catch (err) {
        if (!cancelled) {
          console.error('PDF load error:', err);
          setPdfError(
            'Gagal merender pratinjau PDF di layar. Gunakan tombol Unduh di atas untuk membuka berkas.'
          );
        }
      } finally {
        if (!cancelled) setPdfLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      if (loadingTask) {
        loadingTask.destroy().catch(() => {});
      }
      if (loadedDoc) {
        loadedDoc.cleanup().catch(() => {});
      }
    };
  }, [url, isPdf]);

  useEffect(() => {
    if (!isDocx) {
      setParagraphs([]);
      setDocError('');
      return;
    }
    const parts = url.split(/[?#]/)[0].split('/');
    const fname = parts[parts.length - 1];
    if (!fname) return;

    let cancelled = false;
    setLoadingDoc(true);
    setDocError('');

    fetch(`/api/document-preview/${encodeURIComponent(fname)}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        if (data.error) {
          setDocError(data.error);
        } else {
          setParagraphs(Array.isArray(data.paragraphs) ? data.paragraphs : []);
        }
      })
      .catch(() => {
        if (!cancelled) setDocError('Tidak dapat memuat pratinjau dokumen.');
      })
      .finally(() => {
        if (!cancelled) setLoadingDoc(false);
      });

    return () => {
      cancelled = true;
    };
  }, [url, isDocx, token]);

  // When expanded (default inside Province Study Modal), render natural flow height so ALL pages scroll seamlessly without inner scroll trap.
  // When compact (on main Gameboard), cap at a generous scrollable height with an obvious "Tampilkan Penuh" toggle.
  const pdfBoxClass = expanded
    ? 'max-h-none overflow-x-auto'
    : 'max-h-[620px] overflow-auto';

  const docBoxClass = expanded
    ? 'max-h-none'
    : 'max-h-[480px] overflow-y-auto';

  const pagesToRender = showAllPages
    ? Array.from({ length: numPages }, (_, idx) => idx + 1)
    : [currentPage];

  return (
    <div className="surface-card rounded-2xl p-3.5 md:p-4 bg-[#FFFDF8] space-y-3">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E8D0A9]">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-[#4A2E1B] text-[#FBBF24] flex items-center justify-center shrink-0">
            <FileText className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold text-[#6F4528]">
              Tayangan Materi Pelengkap · {provinceName}
            </div>
            <div className="text-sm font-bold text-[#1E1008] truncate">
              {fileName || 'Dokumen Materi Guru'}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setExpanded((e) => !e)}
            className="btn-tactile btn-cream px-2.5 py-1.5 text-xs min-h-[36px]"
            title={expanded ? 'Ringkas tinggi kotak' : 'Tampilkan penuh seluruh halaman'}
          >
            {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            <span>{expanded ? 'Ringkas' : 'Tampilkan Penuh'}</span>
          </button>
          <a
            href={url}
            download={fileName || true}
            className="btn-tactile btn-coffee px-3 py-1.5 text-xs min-h-[36px]"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Unduh</span>
          </a>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Tutup materi"
              title="Tutup tayangan materi"
              className="btn-tactile btn-coral px-2.5 py-1.5 text-xs min-h-[36px]"
            >
              <X className="w-4 h-4" />
              <span className="hidden sm:inline">Tutup</span>
            </button>
          )}
        </div>
      </div>

      {/* PDF Canvas Toolbar & Renderer */}
      {isPdf && (
        <div className="space-y-2.5">
          {numPages > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAF0DD] border border-[#D9B785] rounded-xl px-3 py-1.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {!showAllPages ? (
                  <>
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      className="btn-tactile btn-cream px-2 py-1 text-xs min-h-[32px] disabled:opacity-45"
                      aria-label="Halaman sebelumnya"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-xs font-bold text-[#2B1810] px-1 tabular-nums">
                      Hal {currentPage} / {numPages}
                    </span>
                    <button
                      type="button"
                      disabled={currentPage >= numPages}
                      onClick={() => setCurrentPage((p) => Math.min(numPages, p + 1))}
                      className="btn-tactile btn-cream px-2 py-1 text-xs min-h-[32px] disabled:opacity-45"
                      aria-label="Halaman berikutnya"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <span className="text-xs font-bold text-[#2B1810] tabular-nums">
                    Menampilkan seluruh {numPages} halaman {!expanded && numPages > 1 ? '· Gulir ke bawah' : ''}
                  </span>
                )}
                {numPages > 1 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPages((v) => !v)}
                    className="btn-tactile btn-cream px-2.5 py-1 text-[11px] min-h-[30px] ml-1"
                  >
                    {showAllPages ? 'Mode 1 Halaman' : `Lihat Semua (${numPages} Hal)`}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPdfZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
                  className="btn-tactile btn-cream px-2 py-1 text-xs min-h-[32px]"
                  aria-label="Perkecil dokumen"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-xs font-mono font-bold text-[#2B1810] px-1.5 tabular-nums">
                  {Math.round(pdfZoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setPdfZoom((z) => Math.min(2, Number((z + 0.15).toFixed(2))))}
                  className="btn-tactile btn-cream px-2 py-1 text-xs min-h-[32px]"
                  aria-label="Perbesar dokumen"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          <div
            ref={pdfContainerRef}
            className={`rounded-xl border-2 border-[#D9B785] bg-[#F4E4C9]/60 p-3 ${pdfBoxClass}`}
          >
            {pdfLoading ? (
              <div className="py-16 flex items-center justify-center text-sm font-bold text-[#4A2E1B]">
                Menyiapkan seluruh halaman PDF...
              </div>
            ) : pdfError ? (
              <div className="py-10 flex flex-col items-center justify-center text-center p-4 gap-3">
                <div className="text-sm font-semibold text-[#8C1D18]">{pdfError}</div>
                <a
                  href={url}
                  download={fileName || true}
                  className="btn-tactile btn-coffee px-4 py-2 text-xs min-h-[40px]"
                >
                  <Download className="w-4 h-4" />
                  <span>Unduh PDF</span>
                </a>
              </div>
           ) : driveFileId ? (
            <iframe
    src={`https://drive.google.com/file/d/${driveFileId}/preview`}
    title="Preview Materi"
    style={{ width: '100%', height: '600px', border: 'none' }}
    allowFullScreen
  />
) : pdfDoc ? (
              <div className="flex flex-col items-center gap-5">
                {pagesToRender.map((pageNum) => (
                  <PdfPageCanvas
                    key={`${url}-${pageNum}`}
                    pdfDoc={pdfDoc}
                    pageNumber={pageNum}
                    totalPages={numPages}
                    zoom={pdfZoom}
                    maxRenderWidth={containerWidth}
                  />
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* DOC / DOCX Extracted Text Renderer */}
      {isDocx && (
        <div
          className={`rounded-xl border-2 border-[#D9B785] bg-[#FFFFFF] p-4 md:p-6 ${docBoxClass}`}
        >
          {loadingDoc ? (
            <div className="py-12 flex items-center justify-center text-sm font-bold text-[#5B3E2B]">
              Memuat isi dokumen untuk ditayangkan...
            </div>
          ) : docError ? (
            <div className="text-sm font-semibold text-[#8C1D18]">{docError}</div>
          ) : paragraphs.length > 0 ? (
            <div className="space-y-3 text-sm md:text-base text-[#1E1008] leading-relaxed">
              {paragraphs.map((para, i) => (
                <p key={i} className={i === 0 ? 'font-display font-bold text-lg text-[#2B1810]' : ''}>
                  {para}
                </p>
              ))}
            </div>
          ) : (
            <div className="text-sm font-semibold text-[#5B3E2B]">
              Isi teks dokumen kosong atau berupa gambar penuh. Klik tombol Unduh di atas untuk membuka berkas lengkapnya.
            </div>
          )}
        </div>
      )}

      {/* Image Document Renderer */}
      {isImage && (
        <div className="rounded-xl overflow-hidden border-2 border-[#D9B785] bg-[#FAF0DD] p-2 flex justify-center">
          <img
            src={url}
            alt={fileName || `Materi ${provinceName}`}
            referrerPolicy="no-referrer"
            className={`max-w-full object-contain rounded-lg ${expanded ? 'max-h-none' : 'max-h-[420px]'}`}
          />
        </div>
      )}

      {/* Fallback if unknown extension */}
      {!isPdf && !isDocx && !isImage && (
        <div className="rounded-xl border-2 border-[#D9B785] bg-[#FAF0DD] p-4 flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm font-semibold text-[#2B1810]">
            Format berkas {fileName || 'dokumen'} siap diunduh untuk dipelajari.
          </span>
          <a
            href={url}
            download={fileName || true}
            className="btn-tactile btn-coffee px-4 py-2 text-xs min-h-[40px]"
          >
            <Download className="w-4 h-4" />
            <span>Unduh Berkas</span>
          </a>
        </div>
      )}
    </div>
  );
};
