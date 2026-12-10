import React, { useEffect, useRef, useState } from 'react';
import { MapPin, Navigation } from 'lucide-react';
import type { Donation } from '@shared/types';
import { Link } from 'react-router-dom';

interface SriLankaMapProps {
  donations: Array<Donation & { distanceKm?: number | null }>;
  userLocation?: { lat: number; lng: number; city?: string } | null;
}

export function SriLankaMap({ donations, userLocation }: SriLankaMapProps) {
  const mapRef = useRef<HTMLDivElement | null>(null);
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  const hasGoogleMaps = Boolean(apiKey && !String(apiKey).startsWith('your-'));
  const [mapLoadFailed, setMapLoadFailed] = useState(false);

  useEffect(() => {
    if (!hasGoogleMaps || mapLoadFailed || !mapRef.current) return;

    const google = () => (window as unknown as {
      google?: { maps?: { Map: new (el: HTMLElement, opts: unknown) => unknown; Marker: new (opts: unknown) => unknown } };
    }).google;

    const initMap = () => {
      const maps = google()?.maps;
      if (!maps || !mapRef.current) return;

      const center = userLocation
        ? { lat: userLocation.lat, lng: userLocation.lng }
        : donations[0]
          ? { lat: donations[0].location.lat, lng: donations[0].location.lng }
          : { lat: 6.9271, lng: 79.8612 };

      const map = new maps.Map(mapRef.current, {
        center,
        zoom: 11,
      });

      donations.forEach((d) => {
        new maps.Marker({
          position: { lat: d.location.lat, lng: d.location.lng },
          map,
          title: `${d.foodName} (${d.remainingQuantity} ${d.unit})`,
        });
      });
    };

    if (google()?.maps?.Map) {
      initMap();
      return;
    }

    const scriptId = 'replate-gmaps-script';
    const existing = document.querySelector<HTMLScriptElement>(`script#${scriptId}`);
    const script = existing ?? document.createElement('script');
    if (!existing) {
      script.id = scriptId;
      script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
      script.async = true;
      // Remove failed scripts even if the map was closed while they were loading.
      script.addEventListener('error', () => script.remove(), { once: true });
    }
    const onError = () => {
      script.remove();
      setMapLoadFailed(true);
    };
    const onLoad = () => {
      if (google()?.maps?.Map) initMap();
      else onError();
    };
    script.addEventListener('load', onLoad);
    script.addEventListener('error', onError);
    if (!existing) document.head.appendChild(script);
    return () => {
      script.removeEventListener('load', onLoad);
      script.removeEventListener('error', onError);
    };
  }, [hasGoogleMaps, mapLoadFailed, apiKey, donations, userLocation]);

  if (hasGoogleMaps && !mapLoadFailed) {
    return (
      <div className="rounded-2xl border border-[#E3E9E2] bg-white overflow-hidden">
        <div ref={mapRef} className="w-full h-[420px]" aria-label="Google Map of available food donations" />
      </div>
    );
  }

  // Honest address-and-coordinate fallback when Google Maps API key is not configured
  return (
    <div className="rounded-2xl border border-[#E3E9E2] bg-white p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E3E9E2]">
        <div>
          <h3 className="text-sm font-bold text-[#205B32] flex items-center gap-1.5">
            <MapPin className="w-4 h-4" />
            Sri Lanka Location Directory & Distance Fallback
          </h3>
          <p className="text-xs text-[#66736A]">
            {mapLoadFailed
              ? 'Google Maps could not load. Showing general areas and straight-line distances.'
              : <>Interactive Google Maps tiles require <code>VITE_GOOGLE_MAPS_API_KEY</code>. Showing verified general areas and Haversine distances.</>}
          </p>
        </div>
        {userLocation?.city && (
          <span className="text-xs font-semibold bg-[#EAF4E5] text-[#205B32] px-3 py-1 rounded-full">
            Reference: {userLocation.city}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {donations.map((d) => (
          <div
            key={d.id}
            className="rounded-xl border border-[#E3E9E2] bg-[#FFF8EC]/60 p-3.5 flex items-start justify-between gap-3"
          >
            <div className="min-w-0">
              <Link to={`/food/${d.id}`} className="text-sm font-semibold text-[#172B22] hover:text-[#205B32] hover:underline block truncate">
                {d.foodName}
              </Link>
              <p className="text-xs text-[#66736A] mt-0.5">
                {d.location.generalArea} ({d.location.city})
              </p>
              <p className="text-xs font-medium text-[#205B32] mt-1">
                {d.remainingQuantity} {d.unit} · {d.portions} portions
              </p>
              {d.distanceKm !== null && d.distanceKm !== undefined && (
                <p className="text-xs text-[#B45309] mt-0.5">Approx. {d.distanceKm} km straight-line distance</p>
              )}
            </div>
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${d.location.lat},${d.location.lng}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 shrink-0 rounded-lg border border-[#E3E9E2] bg-white px-2.5 py-1.5 text-xs font-medium text-[#205B32] hover:bg-[#EAF4E5]"
            >
              <Navigation className="w-3.5 h-3.5" />
              Directions
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
