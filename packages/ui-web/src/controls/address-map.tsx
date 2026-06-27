'use client';

// Optional Google-Maps address picker for the AddressControl. Loads the Maps JS API (Places
// library) with the region's browser key, lets the user search (Places Autocomplete) AND
// fine-tune the exact spot by dragging the pin / clicking the map; the chosen point is
// reverse-geocoded into the SAME structured fields (line, area, city, district, state, postcode)
// the rest of the form uses. Shown only when a map key is configured — never required.

import { useEffect, useRef, useState } from 'react';
import { colors } from '@anvaya/design-tokens';
import { Icon } from '../primitives/Icon';

export interface PickedAddress {
  building?: string;
  line1: string; line2: string; city: string; district: string; state: string; postcode: string;
  country?: string; latitude?: number; longitude?: number; label?: string;
}

// --- Minimal typing for the slice of the Google Maps JS API we use (avoids a heavy @types dep). ---
interface GLatLng { lat(): number; lng(): number }
interface GComponent { long_name: string; short_name: string; types: string[] }
interface GGeometry { location?: GLatLng }
interface GPlace { geometry?: GGeometry; address_components?: GComponent[]; formatted_address?: string; name?: string }
interface GResult { address_components: GComponent[]; formatted_address: string }
interface GMarker { getPosition(): GLatLng | null; setPosition(p: { lat: number; lng: number }): void; addListener(ev: string, cb: () => void): void }
interface GPano { setPosition(p: { lat: number; lng: number }): void; setVisible(v: boolean): void; addListener(ev: string, cb: () => void): void }
interface GMap { setCenter(p: { lat: number; lng: number }): void; setZoom(z: number): void; setStreetView(pano: GPano): void; addListener(ev: string, cb: (e: { latLng: GLatLng }) => void): void }
interface GAutocomplete { addListener(ev: string, cb: () => void): void; getPlace(): GPlace; bindTo(k: string, m: GMap): void }
interface GGeocoder { geocode(req: { location: { lat: number; lng: number } }, cb: (res: GResult[] | null, status: string) => void): void }
interface GMapsApi {
  Map: new (el: HTMLElement, opts: Record<string, unknown>) => GMap;
  Marker: new (opts: Record<string, unknown>) => GMarker;
  Geocoder: new () => GGeocoder;
  StreetViewPanorama: new (el: HTMLElement, opts: Record<string, unknown>) => GPano;
  places: { Autocomplete: new (el: HTMLInputElement, opts: Record<string, unknown>) => GAutocomplete };
}
const mapsApi = (): GMapsApi | undefined => (typeof window === 'undefined' ? undefined : (window as unknown as { google?: { maps?: GMapsApi } }).google?.maps);

let loaderPromise: Promise<void> | null = null;
function loadMaps(key: string): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (mapsApi()) return Promise.resolve();
  if (loaderPromise) return loaderPromise;
  loaderPromise = new Promise<void>((resolve, reject) => {
    // The classic loader populates `google.maps` (incl. the places library) by the time the script
    // fires onload — no `loading=async`, which would defer it and leave the namespace empty here.
    // We still poll briefly in case the namespace is attached a tick after onload.
    const waitReady = (tries: number) => {
      if (mapsApi()?.Map && mapsApi()?.places) { resolve(); return; }
      if (tries <= 0) { reject(new Error('Google Maps not ready')); return; }
      setTimeout(() => waitReady(tries - 1), 100);
    };
    const existing = document.querySelector('script[data-anvaya-gmaps]');
    if (existing) { waitReady(60); return; }
    const s = document.createElement('script');
    s.setAttribute('data-anvaya-gmaps', '1');
    s.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(key)}&libraries=places`;
    s.async = true; s.defer = true;
    s.onload = () => waitReady(60);
    s.onerror = () => { loaderPromise = null; reject(new Error('Could not load Google Maps')); };
    document.head.appendChild(s);
  });
  return loaderPromise;
}

const REGION_CENTER: Record<string, { lat: number; lng: number; zoom: number }> = {
  IN: { lat: 22.9734, lng: 78.6569, zoom: 5 },
  UK: { lat: 54.0, lng: -2.5, zoom: 5 },
  US: { lat: 39.8283, lng: -98.5795, zoom: 4 },
};

// Google address_components (+ the place NAME for named buildings) → the form's structured fields
// (per region, mirrors the server mapping). `name` is the building/establishment ("Sri Sumedha
// Apartments"), which Google keeps OUT of address_components — so we lead the address with it.
function toAddress(components: GComponent[], region: string, formatted: string, lat: number, lng: number, name?: string): PickedAddress {
  const pick = (type: string) => components.find((c) => c.types.includes(type))?.long_name;
  const premise = pick('premise') || pick('subpremise');
  const line1 = [premise, pick('street_number'), pick('route')].filter(Boolean).join(' ');
  const area = pick('sublocality') || pick('sublocality_level_1') || pick('neighborhood') || '';
  const city = pick('locality') || pick('postal_town') || '';
  const district = pick('administrative_area_level_2') || pick('administrative_area_level_3') || '';
  const state = pick('administrative_area_level_1') || '';
  const postcode = pick('postal_code') || '';
  const country = pick('country') || '';
  const bldg = name?.trim();
  const building = bldg && !/^\d/.test(bldg) && (!line1 || !line1.toLowerCase().includes(bldg.toLowerCase())) ? bldg : undefined;
  return {
    ...(building ? { building } : {}),
    line1: line1 || (region === 'IN' ? area : ''),
    line2: region === 'IN' ? '' : area,
    city: city || (region === 'IN' ? area : ''),
    district, state, postcode, country, latitude: lat, longitude: lng, label: formatted,
  };
}

export function GoogleAddressPicker({ apiKey, region, initial, onPick, onClose }: {
  apiKey: string; region: string; initial?: { lat: number; lng: number } | null;
  onPick: (a: PickedAddress) => void; onClose: () => void;
}) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const panoRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const markerRef = useRef<GMarker | null>(null);
  const mapObjRef = useRef<GMap | null>(null);
  const panoObjRef = useRef<GPano | null>(null);
  const geocoderRef = useRef<GGeocoder | null>(null);
  const [picked, setPicked] = useState<PickedAddress | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [showPano, setShowPano] = useState(false);

  // Reverse-geocode a point (pin drag / map click) into structured fields; keep Street View on it.
  const reverse = (lat: number, lng: number) => {
    panoObjRef.current?.setPosition({ lat, lng });
    const g = geocoderRef.current;
    if (!g) { setPicked((p) => ({ ...(p ?? { line1: '', line2: '', city: '', district: '', state: '', postcode: '' }), latitude: lat, longitude: lng })); return; }
    g.geocode({ location: { lat, lng } }, (res, st) => {
      if (st === 'OK' && res && res[0]) setPicked(toAddress(res[0].address_components, region, res[0].formatted_address, lat, lng));
      else setPicked((p) => ({ ...(p ?? { line1: '', line2: '', city: '', district: '', state: '', postcode: '' }), latitude: lat, longitude: lng }));
    });
  };
  const toggleStreetView = () => {
    const pano = panoObjRef.current; if (!pano) return;
    const next = !showPano; setShowPano(next); pano.setVisible(next);
    if (next && picked?.latitude != null && picked.longitude != null) pano.setPosition({ lat: picked.latitude, lng: picked.longitude });
  };

  useEffect(() => {
    let cancelled = false;
    loadMaps(apiKey).then(() => {
      if (cancelled) return;
      const maps = mapsApi();
      if (!maps || !mapRef.current) { setStatus('error'); return; }
      const center = initial ?? REGION_CENTER[region] ?? { lat: 20, lng: 0, zoom: 2 };
      const zoom = initial ? 16 : (REGION_CENTER[region]?.zoom ?? 2);
      const map = new maps.Map(mapRef.current, { center: { lat: center.lat, lng: center.lng }, zoom, mapTypeControl: false, streetViewControl: true, fullscreenControl: false });
      const marker = new maps.Marker({ map, position: { lat: center.lat, lng: center.lng }, draggable: true });
      const geocoder = new maps.Geocoder();
      mapObjRef.current = map; markerRef.current = marker; geocoderRef.current = geocoder;
      // Street View panorama, linked to the map's pegman and our toggle. Starts hidden.
      if (panoRef.current) {
        const pano = new maps.StreetViewPanorama(panoRef.current, { position: { lat: center.lat, lng: center.lng }, pov: { heading: 165, pitch: 0 }, visible: false, enableCloseButton: false });
        map.setStreetView(pano);
        // Dragging the pegman into Street View should reveal our panel; closing it hides it.
        pano.addListener('visible_changed', () => undefined);
        panoObjRef.current = pano;
      }
      // Drag the pin or click the map → move marker + reverse-geocode.
      marker.addListener('dragend', () => { const pos = marker.getPosition(); if (pos) reverse(pos.lat(), pos.lng()); });
      map.addListener('click', (e) => { const lat = e.latLng.lat(), lng = e.latLng.lng(); marker.setPosition({ lat, lng }); reverse(lat, lng); });
      // Places Autocomplete on the search box → jump map + marker to the chosen place.
      if (inputRef.current) {
        const ac = new maps.places.Autocomplete(inputRef.current, { fields: ['address_components', 'geometry', 'formatted_address', 'name'], ...(REGION_CC[region] ? { componentRestrictions: { country: REGION_CC[region] } } : {}) });
        ac.bindTo('bounds', map);
        ac.addListener('place_changed', () => {
          const place = ac.getPlace();
          const loc = place.geometry?.location;
          if (!loc) return;
          const lat = loc.lat(), lng = loc.lng();
          map.setCenter({ lat, lng }); map.setZoom(17); marker.setPosition({ lat, lng }); panoObjRef.current?.setPosition({ lat, lng });
          if (place.address_components) setPicked(toAddress(place.address_components, region, place.formatted_address ?? '', lat, lng, place.name));
          else reverse(lat, lng);
        });
      }
      if (initial) reverse(initial.lat, initial.lng);
      setStatus('ready');
    }).catch(() => { if (!cancelled) setStatus('error'); });
    return () => { cancelled = true; };
  }, [apiKey, region]);

  const summary = picked ? [[picked.line1, picked.line2].filter(Boolean).join(', '), [picked.city, picked.district, picked.state, picked.postcode].filter(Boolean).join(', ')].filter(Boolean).join(' · ') : '';

  return (
    <div role="dialog" aria-modal="true" aria-label="Pick address on map"
      style={{ position: 'fixed', inset: 0, background: 'rgba(16,24,40,.55)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 60, padding: 16 }}
      onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(720px, 100%)', maxHeight: '92vh', display: 'flex', flexDirection: 'column', background: '#fff', borderRadius: 16, overflow: 'hidden', boxShadow: '0 20px 60px rgba(16,24,40,.35)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '14px 16px', borderBottom: `1px solid ${colors.neutral100}` }}>
          <Icon name="place" size={18} color={colors.blue600} />
          <strong style={{ flex: 1, fontSize: 15, color: colors.neutral900 }}>Find the address on the map</strong>
          <button type="button" className="anv-btn" onClick={onClose} aria-label="Close"><Icon name="close" size={15} /></button>
        </div>
        <div style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input ref={inputRef} data-util className="anv-input" placeholder="Search a place, street or area…" aria-label="Search a place" style={{ flex: 1 }} />
            {status === 'ready' && (
              <button type="button" className="anv-btn" onClick={toggleStreetView} title="See the location at street level" style={showPano ? { borderColor: colors.blue600, color: colors.blue600 } : undefined}>
                <Icon name="eye" size={14} color={showPano ? colors.blue600 : colors.neutral700} /> Street View
              </button>
            )}
          </div>
          {/* Map + Street View share the same box; the pano shows over the map when toggled on. */}
          <div style={{ position: 'relative', width: '100%', height: 340, borderRadius: 12, overflow: 'hidden', background: '#EEF1F5' }}>
            <div ref={mapRef} style={{ width: '100%', height: '100%' }} />
            <div ref={panoRef} style={{ position: 'absolute', inset: 0, display: showPano ? 'block' : 'none' }} />
          </div>
          {status === 'error' && (
            <div style={{ padding: '10px 12px', background: '#FEF3F2', border: '1px solid #FECDCA', borderRadius: 10, fontSize: 12.5, color: '#B42318' }}>
              <b>The map couldn’t load.</b> You can still find and select this address with the <b>Search</b> box on the previous screen — close this and type the address there. <br />
              <span style={{ color: '#9A3B34' }}>(Admin: enable the Maps JavaScript API + Places API on the Google key and allow <code>anvaya.one</code> as a referrer to turn the map on.)</span>
            </div>
          )}
          <p style={{ margin: 0, fontSize: 12, color: colors.neutral500 }}>Search above, then drag the pin or tap the map to set the exact spot. Use <b>Street View</b> (or drag the pegman) to confirm the building.</p>
          {summary && (
            <div style={{ padding: '10px 12px', background: '#F0F6FF', border: '1px solid #D6E4FF', borderRadius: 10, fontSize: 13, color: colors.neutral900 }}>
              <Icon name="place" size={13} color={colors.blue600} /> {summary}
            </div>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', padding: '12px 16px', borderTop: `1px solid ${colors.neutral100}` }}>
          <button type="button" className="anv-btn" onClick={onClose}>Cancel</button>
          <button type="button" className="anv-btn anv-btn-primary" style={{ border: 'none' }} disabled={!picked} onClick={() => { if (picked) onPick(picked); }}>
            <Icon name="check" size={14} color="#fff" /> Use this address
          </button>
        </div>
      </div>
    </div>
  );
}

const REGION_CC: Record<string, string> = { IN: 'in', UK: 'gb', US: 'us' };
