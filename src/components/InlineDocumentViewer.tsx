import React from "react";

export default function InlineDocumentViewer({ url, title }: { url?: string; title?: string }) {
  if (!url) return <div className="p-6 text-center">Dokumen tidak ditemukan.</div>;
  const previewUrl = url.includes("drive.google.com") && url.includes("/view")
    ? url.replace("/view", "/preview")
    : url;
  return (
    <div className="w-full overflow-hidden rounded-xl border bg-white">
      <div className="flex justify-between px-4 py-3 border-b bg-amber-50">
        <p className="font-semibold truncate">{title || "Dokumen"}</p>
        <a href={url} target="_blank" rel="noreferrer" className="px-3 py-1.5 rounded-lg bg-amber-700 text-white text-sm font-semibold">Unduh PDF</a>
      </div>
      <iframe src={previewUrl} title={title || "Dokumen"} className="w-full h-[600px] bg-white" allowFullScreen />
    </div>
  );
}
export { InlineDocumentViewer };
