import React from "react";

type Props = {
  url?: string;
  src?: string;
  title?: string;
  fileName?: string;
  document?: { url?: string; src?: string; title?: string; name?: string };
  onClose?: () => void;
};

export default function InlineDocumentViewer(props: Props) {
  const url =
    props.url ||
    props.src ||
    props.document?.url ||
    props.document?.src ||
    "";
  const title =
    props.title ||
    props.fileName ||
    props.document?.title ||
    props.document?.name ||
    "Dokumen";

  const isPdf = url.toLowerCase().includes(".pdf");

  if (!url) {
    return (
      <div className="p-6 text-center text-slate-500">
        Dokumen tidak ditemukan.
      </div>
    );
  }

  return (
    <div className="w-full overflow-hidden rounded-xl border bg-white">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b bg-amber-50">
        <p className="font-semibold text-slate-800 truncate">{title}</p>
        <div className="flex gap-2 shrink-0">
          <a
            href={url}
            download
            target="_blank"
            rel="noreferrer"
            className="px-3 py-1.5 rounded-lg bg-amber-700 text-white text-sm font-semibold"
          >
            Unduh PDF
          </a>
          {props.onClose && (
            <button
              onClick={props.onClose}
              className="px-3 py-1.5 rounded-lg border text-sm font-semibold"
            >
              Tutup
            </button>
          )}
        </div>
      </div>

      {isPdf ? (
        <iframe
          src={url}
          title={title}
          className="w-full h-[600px] bg-white"
          allowFullScreen
        />
      ) : (
        <iframe
          src={url}
          title={title}
          className="w-full h-[600px] bg-white"
          allowFullScreen
        />
      )}

      <p className="px-4 py-2 text-xs text-slate-500 text-center">
        Jika pratinjau tidak muncul, klik Unduh PDF.
      </p>
    </div>
  );
}

export { InlineDocumentViewer };
