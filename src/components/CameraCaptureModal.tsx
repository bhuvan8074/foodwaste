import React, { useEffect, useRef, useState } from 'react';
import { Camera, RefreshCw, Upload, X } from 'lucide-react';

interface CameraCaptureModalProps {
  open: boolean;
  onClose: () => void;
  onCapture: (blob: Blob) => void;
  onFallbackFilePick: () => void;
}

export const CameraCaptureModal: React.FC<CameraCaptureModalProps> = ({
  open,
  onClose,
  onCapture,
  onFallbackFilePick,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState('');
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setCameraError('');
    setIsReady(false);

    const stopCurrentStream = () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };

    const startCamera = async () => {
      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setCameraError('Live camera is not supported in this browser. Use device camera or gallery upload instead.');
        return;
      }

      try {
        stopCurrentStream();
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setIsReady(true);
        }
      } catch {
        if (!cancelled) {
          setCameraError(
            'Camera access was denied or unavailable. You can still capture or upload a photo from your device.'
          );
        }
      }
    };

    void startCamera();

    return () => {
      cancelled = true;
      stopCurrentStream();
    };
  }, [open, facingMode]);

  if (!open) return null;

  const handleCapturePhoto = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;

    const maxDim = 800;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      if (width > height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          onCapture(blob);
          onClose();
        }
      },
      'image/jpeg',
      0.8
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="camera-modal-title"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg bg-zinc-950 text-white rounded-t-3xl sm:rounded-3xl overflow-hidden border border-zinc-800 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-800">
          <h2 id="camera-modal-title" className="font-display text-sm font-bold">
            Take Food Photo
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close camera"
            className="min-w-[40px] min-h-[40px] rounded-full flex items-center justify-center text-zinc-400 hover:bg-zinc-800 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="relative aspect-[4/3] bg-black flex items-center justify-center overflow-hidden">
          {cameraError ? (
            <div className="p-6 text-center space-y-4 max-w-sm">
              <div className="w-12 h-12 rounded-2xl bg-zinc-900 border border-zinc-800 text-zinc-400 flex items-center justify-center mx-auto">
                <Camera className="w-6 h-6" />
              </div>
              <p className="text-xs sm:text-sm text-zinc-300 leading-relaxed">{cameraError}</p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onFallbackFilePick();
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold inline-flex items-center gap-2"
              >
                <Upload className="w-4 h-4" />
                Open Device Camera / Files
              </button>
            </div>
          ) : (
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              className="w-full h-full object-cover"
            />
          )}
        </div>

        {!cameraError && (
          <div className="px-5 py-4 flex items-center justify-between gap-4 bg-zinc-950 pb-safe">
            <button
              type="button"
              onClick={() => setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'))}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <RefreshCw className="w-4 h-4" />
              Flip
            </button>

            <button
              type="button"
              disabled={!isReady}
              onClick={handleCapturePhoto}
              aria-label="Capture photo"
              className="w-16 h-16 rounded-full bg-white disabled:opacity-40 p-1.5 shadow-lg active:scale-95 transition-transform flex items-center justify-center"
            >
              <span className="w-full h-full rounded-full border-2 border-zinc-900 bg-white block" />
            </button>

            <button
              type="button"
              onClick={() => {
                onClose();
                onFallbackFilePick();
              }}
              className="min-h-[44px] px-3.5 py-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-xs font-semibold text-zinc-200 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Gallery
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
