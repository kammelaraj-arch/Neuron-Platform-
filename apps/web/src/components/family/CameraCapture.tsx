'use client';

// Real camera capture (getUserMedia) — opens the device camera, shows a live preview, lets the
// user SWITCH camera (cycles available cameras / flips front↔back), and captures a still to a
// JPEG data URL. Works on desktop (webcam) and mobile (rear camera via facingMode). Falls back
// to an error message (use Upload file) when getUserMedia is unavailable or denied.

import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@anvaya/ui-web';

export function CameraCapture({ onCapture, onClose }: { onCapture: (file: { name: string; mime: string; size: number; dataBase64: string }) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const facingRef = useRef<'environment' | 'user'>('environment');
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [idx, setIdx] = useState(0);

  const stop = () => streamRef.current?.getTracks().forEach((t) => t.stop());

  // (Re)open the camera with the given constraints and bind it to the preview.
  const open = useCallback(async (constraints: MediaStreamConstraints) => {
    stop();
    const stream = await navigator.mediaDevices.getUserMedia(constraints);
    streamRef.current = stream;
    if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play().catch(() => undefined); }
    setReady(true);
  }, []);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera not available in this browser');
        await open({ video: { facingMode: 'environment' }, audio: false });
        if (cancelled) { stop(); return; }
        // After permission, the device labels become available — list the cameras to switch between.
        const list = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput');
        if (!cancelled) setDevices(list);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not open the camera. Check permissions, or use Upload file.');
      }
    })();
    return () => { cancelled = true; stop(); };
  }, [open]);

  // Switch camera: cycle through the available cameras; if only one is reported, flip front↔back.
  const switchCamera = async () => {
    setError('');
    try {
      if (devices.length > 1) {
        const next = (idx + 1) % devices.length;
        setIdx(next);
        await open({ video: { deviceId: { exact: devices[next]!.deviceId } }, audio: false });
      } else {
        facingRef.current = facingRef.current === 'environment' ? 'user' : 'environment';
        await open({ video: { facingMode: facingRef.current }, audio: false });
      }
    } catch { setError('Could not switch camera — this device may have only one.'); }
  };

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
    stop();
    onCapture({ name: `photo-${Date.now()}.jpg`, mime: 'image/jpeg', size, dataBase64 });
  };

  const currentName = devices[idx]?.label || (devices.length ? `Camera ${idx + 1}` : '');

  return (
    <div className="anv-modal-backdrop" onClick={onClose} style={{ zIndex: 80 }}>
      <div className="anv-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 520 }}>
        <div className="anv-modal-head">
          <h3 style={{ margin: 0, fontSize: 16, fontWeight: 760, color: '#101828' }}>Take a photo</h3>
          <span style={{ flex: 1 }} />
          {!error && (
            <button type="button" className="anv-btn" onClick={switchCamera} title="Switch camera" style={{ marginRight: 6 }}>
              <Icon name="refresh" size={15} /> Switch camera
            </button>
          )}
          <button type="button" className="anv-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={16} /></button>
        </div>
        <div className="anv-modal-body" style={{ alignItems: 'center' }}>
          {error ? (
            <p style={{ fontSize: 13, color: '#B42318', textAlign: 'center', lineHeight: 1.5 }}>{error}</p>
          ) : (
            <>
              <video ref={videoRef} playsInline muted style={{ width: '100%', borderRadius: 14, background: '#000', aspectRatio: '4 / 3', objectFit: 'cover' }} />
              {currentName && <p style={{ margin: '6px 0 0', fontSize: 11.5, color: '#667085' }}>{currentName}{devices.length > 1 ? ` · ${devices.length} cameras — tap “Switch camera”` : ''}</p>}
            </>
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
