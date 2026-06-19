'use client';

// Real camera capture (getUserMedia) — opens the device webcam/camera, shows a live
// preview, and captures a still to a JPEG data URL. Works on desktop (webcam) and mobile
// (rear camera via facingMode). Falls back to the OS camera/file picker when getUserMedia
// is unavailable or denied (e.g. insecure context).

import { useEffect, useRef, useState } from 'react';
import { Icon } from '@anvaya/ui-web';

export function CameraCapture({ onCapture, onClose }: { onCapture: (file: { name: string; mime: string; size: number; dataBase64: string }) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera not available in this browser');
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setReady(true);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not open the camera. Check permissions, or use Upload file.');
      }
    })();
    return () => {
      cancelled = true;
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  const snap = () => {
    const video = videoRef.current;
    if (!video) return;
    const w = video.videoWidth || 1280;
    const h = video.videoHeight || 720;
    const canvas = document.createElement('canvas');
    canvas.width = w; canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    const dataBase64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const size = Math.round((dataBase64.length * 3) / 4);
    streamRef.current?.getTracks().forEach((t) => t.stop());
    onCapture({ name: `photo-${Date.now()}.jpg`, mime: 'image/jpeg', size, dataBase64 });
  };

  return (
    <div className="anv-modal-backdrop" onClick={onClose} style={{ zIndex: 80 }}>
      <div className="anv-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
        <div className="anv-modal-head">
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 760, color: '#101828' }}>Take a photo</h3>
          <button type="button" className="anv-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={16} /></button>
        </div>
        <div className="anv-modal-body" style={{ alignItems: 'center' }}>
          {error ? (
            <p style={{ fontSize: 13, color: '#B42318', textAlign: 'center', lineHeight: 1.5 }}>{error}</p>
          ) : (
            <video ref={videoRef} playsInline muted style={{ width: '100%', borderRadius: 14, background: '#000', aspectRatio: '4 / 3', objectFit: 'cover' }} />
          )}
        </div>
        <div className="anv-modal-foot">
          <button type="button" className="anv-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="anv-btn anv-btn-primary" onClick={snap} disabled={!ready || !!error} style={{ border: 'none' }}>
            <Icon name="camera" size={15} color="#fff" /> Capture
          </button>
        </div>
      </div>
    </div>
  );
}
