import React, { useEffect, useState } from 'react';
import {
  Download,
  ExternalLink,
  FileText,
  Lock,
  Video,
  X,
} from 'lucide-react';
import {
  fetchProtectedPdfBlobUrl,
  getEmbeddableVideoUrl,
  getMaterialDownloadFileName,
  getVideoSourceLabel,
  isSafeHttpUrl,
  triggerMaterialPdfDownload,
} from '../services/academyService';
import type { StudyMaterial } from '../types/academy';

interface MaterialViewerModalProps {
  material: StudyMaterial | null;
  isSignedIn: boolean;
  onClose: () => void;
  onRequestLogin?: () => void;
}

function isDirectVideoFile(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return /\.(mp4|webm|ogg)(\?|$)/i.test(parsed.pathname);
  } catch {
    return false;
  }
}

export function MaterialViewerModal({
  material,
  isSignedIn,
  onClose,
  onRequestLogin,
}: MaterialViewerModalProps) {
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  const isServerPdf = Boolean(material?.type === 'pdf' && material.url.startsWith('/api/materials/file/'));
  const safeUrl = material && isSafeHttpUrl(material.url) ? material.url.trim() : '';

  useEffect(() => {
    let active = true;
    let createdBlobUrl: string | null = null;

    setPdfPreviewUrl(null);
    setPdfError(null);

    if (!material || material.type !== 'pdf') {
      setPdfLoading(false);
      return;
    }

    if (!isServerPdf) {
      setPdfPreviewUrl(safeUrl || null);
      setPdfLoading(false);
      return;
    }

    if (!isSignedIn) {
      setPdfLoading(false);
      return;
    }

    setPdfLoading(true);
    fetchProtectedPdfBlobUrl(material)
      .then(({ blobUrl }) => {
        if (!active) {
          URL.revokeObjectURL(blobUrl);
          return;
        }
        createdBlobUrl = blobUrl;
        setPdfPreviewUrl(blobUrl);
      })
      .catch((err) => {
        if (!active) return;
        setPdfError(err instanceof Error ? err.message : 'Unable to preview PDF document.');
      })
      .finally(() => {
        if (active) setPdfLoading(false);
      });

    return () => {
      active = false;
      if (createdBlobUrl) {
        URL.revokeObjectURL(createdBlobUrl);
      }
    };
  }, [material, isServerPdf, isSignedIn, safeUrl]);

  if (!material) return null;

  const embedUrl = material.type === 'video' ? getEmbeddableVideoUrl(safeUrl) : null;
  const directVideo = material.type === 'video' && isDirectVideoFile(safeUrl);
  const downloadFileName = getMaterialDownloadFileName(material);

  const handleDownloadPdf = async () => {
    setPdfError(null);
    setDownloading(true);
    try {
      await triggerMaterialPdfDownload(material);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'Could not download PDF file.');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={material.title}
    >
      <div className="bg-white border border-slate-200 rounded-xl max-w-4xl w-full overflow-hidden shadow-xl max-h-[92vh] flex flex-col">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0">
          <div className="min-w-0">
            <p className="text-xs text-slate-500">
              {material.type === 'pdf' ? 'PDF Study Notes' : getVideoSourceLabel(safeUrl)} ·{' '}
              {material.className || 'Academy'} · {material.subjectName || 'Subject'}
            </p>
            <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate mt-0.5">
              {material.title}
            </h3>
            <p className="text-xs text-slate-500 truncate mt-0.5">
              Uploaded by {material.uploaderName || 'KB VIJAIN ACADEMY Faculty'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-slate-500 hover:bg-slate-100 hover:text-slate-900 cursor-pointer shrink-0"
            aria-label="Close material viewer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 bg-slate-50 overflow-y-auto space-y-4">
          {material.description && (
            <p className="text-sm text-slate-700 leading-relaxed bg-white border border-slate-200 rounded-lg p-3.5">
              {material.description}
            </p>
          )}

          {material.type === 'video' ? (
            embedUrl ? (
              <div className="space-y-3">
                <div className="aspect-video w-full rounded-lg overflow-hidden bg-slate-900 border border-slate-200">
                  <iframe
                    src={embedUrl}
                    title={material.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
                {safeUrl && (
                  <div className="flex justify-end">
                    <a
                      href={safeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 min-h-[40px] bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-100 whitespace-nowrap"
                    >
                      Watch on Source Site <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                )}
              </div>
            ) : directVideo && safeUrl ? (
              <div className="space-y-3">
                <video
                  src={safeUrl}
                  controls
                  className="w-full aspect-video rounded-lg bg-slate-900 border border-slate-200"
                >
                  Your browser does not support video playback.
                </video>
                <div className="flex justify-end">
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 min-h-[40px] bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 whitespace-nowrap"
                  >
                    Open Video File <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-3">
                <Video className="w-10 h-10 text-blue-700 mx-auto" />
                <p className="text-sm text-slate-700">
                  This lesson video opens directly on the hosting platform.
                </p>
                {safeUrl && (
                  <a
                    href={safeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 min-h-[42px] bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800"
                  >
                    Open Lesson Video <ExternalLink className="w-4 h-4" />
                  </a>
                )}
              </div>
            )
          ) : isServerPdf && !isSignedIn ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center space-y-4">
              <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center mx-auto">
                <Lock className="w-6 h-6" />
              </div>
              <div className="space-y-1.5 max-w-md mx-auto">
                <h4 className="font-display text-base font-bold text-slate-900">
                  Student or Faculty Sign-In Required
                </h4>
                <p className="text-xs text-slate-600 leading-relaxed">
                  School-uploaded PDF notes are reserved for verified KB VIJAIN ACADEMY members.
                  Sign in to preview and download <strong>{downloadFileName}</strong>.
                </p>
              </div>
              {onRequestLogin && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onRequestLogin();
                  }}
                  className="px-5 min-h-[42px] bg-blue-700 text-white text-sm font-semibold rounded-lg hover:bg-blue-800 cursor-pointer"
                >
                  Sign In to Student Portal
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {pdfError && (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-lg text-xs text-red-800">
                  {pdfError}
                </div>
              )}

              <div className="h-[55vh] min-h-[280px] sm:h-[480px] w-full rounded-lg overflow-hidden border border-slate-200 bg-white">
                {pdfLoading ? (
                  <div className="h-full flex flex-col items-center justify-center gap-2 text-sm text-slate-500">
                    <FileText className="w-8 h-8 text-blue-700 animate-pulse" />
                    <span>Loading PDF study notes...</span>
                  </div>
                ) : pdfPreviewUrl ? (
                  <iframe
                    src={pdfPreviewUrl}
                    title={material.title}
                    className="w-full h-full border-0"
                  />
                ) : (
                  <div className="h-full flex items-center justify-center p-6 text-center text-sm text-slate-500">
                    {pdfError || 'Inline preview unavailable. Use the Download PDF button below.'}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="text-xs text-slate-500 truncate max-w-full sm:max-w-xs">
                  File: {downloadFileName}
                </span>
                <div className="flex flex-wrap items-center gap-2.5 ml-auto">
                  {pdfPreviewUrl && (
                    <a
                      href={pdfPreviewUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 min-h-[40px] bg-white border border-slate-300 text-slate-700 text-xs font-semibold rounded-lg hover:bg-slate-100 whitespace-nowrap"
                    >
                      Open in New Tab <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                  <button
                    type="button"
                    disabled={downloading || !safeUrl}
                    onClick={handleDownloadPdf}
                    className="inline-flex items-center gap-2 px-4 min-h-[40px] bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {downloading ? 'Downloading...' : 'Download PDF'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
