
import React, { useEffect, useRef, useMemo } from 'react';
import { AccidentRecord, Hotspot } from '../types';
import { MAP_CENTER } from '../constants';

interface MapViewProps {
  accidents: AccidentRecord[];
  hotspots: Hotspot[];
  hourFilter: number | null;
  infraFilters: {
    signals: boolean;
    junctions: boolean;
    crossings: boolean;
  };
  densityMode: boolean;
}

const MapView: React.FC<MapViewProps> = ({ 
  accidents, 
  hotspots, 
  hourFilter, 
  infraFilters,
  densityMode 
}) => {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);

  // Filter accidents based on UI controls
  const filteredAccidents = useMemo(() => {
    return accidents.filter(acc => {
      // Hour filter
      if (hourFilter !== null) {
        const hour = new Date(acc.Start_Time).getHours();
        if (hour !== hourFilter) return false;
      }
      
      // Infrastructure X-Ray
      if (infraFilters.signals && !acc.Traffic_Signal) return false;
      if (infraFilters.junctions && !acc.Junction) return false;
      if (infraFilters.crossings && !acc.Crossing) return false;
      
      return true;
    });
  }, [accidents, hourFilter, infraFilters]);

  // Aggregate density grid if mode is on
  const densityCells = useMemo(() => {
    if (!densityMode) return [];
    const gridSize = 0.008; // Roughly city blocks
    const cells: Record<string, { lat: number; lng: number; weight: number; count: number }> = {};
    
    filteredAccidents.forEach(acc => {
      const latKey = Math.floor(acc.Start_Lat / gridSize);
      const lngKey = Math.floor(acc.Start_Lng / gridSize);
      const key = `${latKey},${lngKey}`;
      
      if (!cells[key]) {
        cells[key] = { 
          lat: (latKey * gridSize) + (gridSize / 2), 
          lng: (lngKey * gridSize) + (gridSize / 2), 
          weight: 0,
          count: 0
        };
      }
      cells[key].weight += acc.Severity;
      cells[key].count += 1;
    });
    
    return Object.values(cells);
  }, [filteredAccidents, densityMode]);

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;
    const L = (window as any).L;
    if (!L) return;

    mapRef.current = L.map(mapContainerRef.current, {
      zoomControl: false,
      attributionControl: false,
      preferCanvas: true
    }).setView(MAP_CENTER, 12);

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png').addTo(mapRef.current);
    L.control.zoom({ position: 'bottomright' }).addTo(mapRef.current);

    const resizeObserver = new ResizeObserver(() => mapRef.current?.invalidateSize());
    resizeObserver.observe(mapContainerRef.current);
    return () => resizeObserver.disconnect();
  }, []);

  useEffect(() => {
    const L = (window as any).L;
    if (!mapRef.current || !L) return;

    // Clear existing visuals
    mapRef.current.eachLayer((l: any) => {
      if (l instanceof L.CircleMarker || l instanceof L.Circle || l instanceof L.Marker || l instanceof L.Polygon) l.remove();
    });

    const validMarkers: any[] = [];

    if (densityMode) {
      // Render Density Grid
      densityCells.forEach(cell => {
        const avgSev = cell.weight / cell.count;
        const color = avgSev > 3.5 ? '#f43f5e' : avgSev > 2.5 ? '#f59e0b' : '#6366f1';
        
        const rect = L.circle([cell.lat, cell.lng], {
          radius: 350,
          color: 'transparent',
          fillColor: color,
          fillOpacity: Math.min(0.6, 0.1 + (cell.count * 0.05)),
          weight: 0
        }).addTo(mapRef.current);
        
        rect.bindPopup(`<div class="text-[9px] font-bold text-slate-300">DENSITY SECTOR: ${cell.count} INCIDENTS</div>`);
        validMarkers.push(rect);
      });
    } else {
      // Render Individual Incidents
      filteredAccidents.forEach(acc => {
        const isSevere = acc.Severity >= 3;
        
        let marker;
        if (isSevere) {
          // Pulse Marker for severe accidents
          const pulseIcon = L.divIcon({
            className: 'ping-marker',
            iconSize: [12, 12],
            iconAnchor: [6, 6]
          });
          marker = L.marker([acc.Start_Lat, acc.Start_Lng], { icon: pulseIcon }).addTo(mapRef.current);
        } else {
          marker = L.circleMarker([acc.Start_Lat, acc.Start_Lng], {
            radius: 4,
            fillColor: '#6366f1',
            color: '#fff',
            weight: 0.5,
            fillOpacity: 0.7,
          }).addTo(mapRef.current);
        }

        marker.bindPopup(`
          <div class="p-2 font-sans bg-slate-900 text-white rounded border border-indigo-500/50">
            <div class="text-[10px] font-black uppercase border-b border-white/10 pb-1 mb-2">Tactical Report #${acc.ID.slice(-6)}</div>
            <div class="text-[11px] font-bold uppercase mb-1">${acc.Street}</div>
            <div class="text-[9px] text-slate-400 mb-2">${acc.Description || 'No detailed log available.'}</div>
            <div class="grid grid-cols-2 gap-2 text-[8px] font-black">
               <div class="text-indigo-400">SEVERITY: ${acc.Severity}</div>
               <div class="text-rose-400 uppercase">${acc.Weather_Condition}</div>
            </div>
          </div>
        `, { className: 'tactical-popup', closeButton: false });

        validMarkers.push(marker);
      });
    }

    // HOTSPOTS (Background Layer)
    hotspots.forEach(hs => {
      L.circle([hs.lat, hs.lng], {
        color: '#6366f1',
        fillColor: '#6366f1',
        fillOpacity: 0.03,
        weight: 1,
        dashArray: '10, 15',
        radius: hs.radius
      }).addTo(mapRef.current);
    });

    // Auto-fit bounds if data changed
    if (validMarkers.length > 0) {
      const group = L.featureGroup(validMarkers);
      const bounds = group.getBounds();
      if (bounds.isValid()) {
        mapRef.current.fitBounds(bounds.pad(0.1), { animate: true });
      }
    }

  }, [filteredAccidents, hotspots, densityMode, densityCells]);

  return <div ref={mapContainerRef} className="w-full h-full" />;
};

export default MapView;
