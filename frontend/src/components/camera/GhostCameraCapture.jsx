import { useEffect, useRef, useState } from 'react';
import { Camera, Upload, X, Eye } from 'lucide-react';

export default function GhostCameraCapture({ ghostPhotoUrl = null, onCaptureFile }) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [ghostOpacity, setGhostOpacity] = useState(0.3);
  const [cameraError, setCameraError] = useState(null);

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraOpen(false);
  };

  useEffect(() => () => stopCamera(), []);

  const startCamera = async () => {
    setCameraError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOpen(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch {
      setCameraError('Live camera unavailable on this device. Use file capture below.');
    }
  };

  const snapPhoto = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 1280;
    canvas.height = video.videoHeight || 720;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (blob) {
          const file = new File([blob], `saboot_${Date.now()}.jpg`, { type: 'image/jpeg' });
          onCaptureFile(file);
          stopCamera();
        }
      },
      'image/jpeg',
      0.92
    );
  };

  const handleFallbackInput = (e) => {
    const file = e.target.files?.[0];
    if (file) onCaptureFile(file);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={startCamera}
          className="inline-flex items-center gap-2 rounded-lg bg-[#111827] px-3.5 py-2 text-sm font-semibold text-white hover:bg-gray-800"
        >
          <Camera className="h-4 w-4" />
          {ghostPhotoUrl ? 'Open Ghost Camera (30% Overlay)' : 'Open Live Camera'}
        </button>

        <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50">
          <Upload className="h-4 w-4" />
          Capture / Choose Photo
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFallbackInput}
          />
        </label>
      </div>

      {cameraError && <p className="text-sm text-amber-800">{cameraError}</p>}

      {cameraOpen && (
        <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/95 p-4">
          <div className="relative w-full max-w-lg overflow-hidden rounded-2xl bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-[65vh] w-full object-cover"
            />
            {ghostPhotoUrl && (
              <img
                src={ghostPhotoUrl}
                alt="Move-In Ghost Reference"
                style={{ opacity: ghostOpacity }}
                className="pointer-events-none absolute inset-0 h-full w-full object-cover"
              />
            )}

            <button
              type="button"
              onClick={stopCamera}
              className="absolute right-3 top-3 rounded-full bg-black/70 p-2 text-white"
            >
              <X className="h-5 w-5" />
            </button>

            {ghostPhotoUrl && (
              <div className="absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/75 px-3 py-1.5 text-xs text-white">
                <Eye className="h-3.5 w-3.5" />
                <span>Ghost {Math.round(ghostOpacity * 100)}%</span>
                <input
                  type="range"
                  min="0"
                  max="0.7"
                  step="0.05"
                  value={ghostOpacity}
                  onChange={(e) => setGhostOpacity(Number(e.target.value))}
                  className="w-20"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={snapPhoto}
            className="mt-4 rounded-full bg-[#0F766E] px-8 py-3 text-sm font-semibold text-white shadow-lg hover:bg-[#115E59]"
          >
            Capture Matching Frame
          </button>
        </div>
      )}
    </div>
  );
}
