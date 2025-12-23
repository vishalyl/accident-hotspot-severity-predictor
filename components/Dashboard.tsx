
import React, { useState, useEffect, useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Cell,
  AreaChart, Area, ScatterChart, Scatter, ZAxis, RadarChart, PolarGrid,
  PolarAngleAxis, PolarRadiusAxis, Radar
} from 'recharts';
import { AccidentRecord, Hotspot, AnalysisResult } from '../types';
import { SAMPLE_DATA } from '../constants';
import MapView from './MapView';
import { analyzeAccidentSeverity, identifyHotspotsLocal, askTacticalQuery } from '../services/geminiService';

const Dashboard: React.FC = () => {
  const [data, setData] = useState<AccidentRecord[]>(SAMPLE_DATA);
  const [hotspots, setHotspots] = useState<Hotspot[]>([]);
  const [analysis, setAnalysis] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState<'map' | 'stats'>('map');
  const [logs, setLogs] = useState<{ msg: string, type: 'info' | 'error' | 'success' }[]>([]);

  // Tactical Map Controls
  const [hourFilter, setHourFilter] = useState<number | null>(null);
  const [infraFilters, setInfraFilters] = useState({
    signals: false,
    junctions: false,
    crossings: false
  });
  const [densityMode, setDensityMode] = useState(false);

  // Tactical Query State
  const [userQuery, setUserQuery] = useState('');
  const [queryResponse, setQueryResponse] = useState<string | null>(null);
  const [isQuerying, setIsQuerying] = useState(false);

  // Batch Loading
  const [fileObject, setFileObject] = useState<File | null>(null);
  const [processedCount, setProcessedCount] = useState(data.length);
  const [hasMore, setHasMore] = useState(false);
  const [batchIndex, setBatchIndex] = useState(0);

  const log = (msg: string, type: 'info' | 'error' | 'success' = 'info') => {
    setLogs(prev => [...prev.slice(-8), { msg, type }]);
  };

  const mapRow = (row: any, i: number): AccidentRecord | null => {
    const keys = Object.keys(row);
    const findKey = (searchTerms: string[]) => keys.find(k => searchTerms.some(s => k.toLowerCase().includes(s)));
    const lat = parseFloat(row[findKey(['lat', 'latitude']) || ''] || 0);
    const lng = parseFloat(row[findKey(['lng', 'lon', 'longitude']) || ''] || 0);
    if (isNaN(lat) || isNaN(lng) || lat === 0) return null;

    return {
      ID: row[findKey(['id', 'accident']) || ''] || `A-${i}`,
      Severity: parseInt(row[findKey(['severity']) || '']) || 1,
      Start_Time: row[findKey(['time', 'date']) || ''] || new Date().toISOString(),
      Start_Lat: lat,
      Start_Lng: lng,
      Description: row[findKey(['desc']) || ''] || '',
      Street: row[findKey(['street', 'road']) || ''] || 'Unknown Sector',
      City: row[findKey(['city']) || ''] || 'Regional',
      County: row[findKey(['county']) || ''] || '',
      State: row[findKey(['state']) || ''] || '',
      Temperature: Number(row[findKey(['temp']) || '']) || 0,
      Visibility: Number(row[findKey(['vis']) || '']) || 0,
      Weather_Condition: row[findKey(['weather', 'cond']) || ''] || 'Clear',
      Traffic_Signal: String(row[findKey(['signal']) || '']).toLowerCase() === 'true',
      Junction: String(row[findKey(['junction']) || '']).toLowerCase() === 'true',
      Crossing: String(row[findKey(['crossing']) || '']).toLowerCase() === 'true',
      Station: String(row[findKey(['station']) || '']).toLowerCase() === 'true',
      Amenity: String(row[findKey(['amenity']) || '']).toLowerCase() === 'true',
      Traffic_Calming: String(row[findKey(['calming']) || '']).toLowerCase() === 'true'
    };
  };

  const processBatch = (file: File, startRow: number) => {
    setLoading(true);
    const newRecords: AccidentRecord[] = [];
    let currentCount = 0;
    let foundMore = false;

    (window as any).Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      step: (results: any, parser: any) => {
        if (currentCount < startRow) { currentCount++; return; }
        const record = mapRow(results.data, currentCount);
        if (record) newRecords.push(record);
        currentCount++;
        if (newRecords.length >= 2500) { foundMore = true; parser.abort(); }
      },
      complete: () => {
        const combined = startRow === 0 ? newRecords : [...data, ...newRecords];
        setData(combined);
        setProcessedCount(combined.length);
        setHasMore(foundMore);
        setBatchIndex(startRow + 2500);
        runAnalysis(combined);
        setLoading(false);
        log(`Synced ${newRecords.length} nodes from buffer.`, "success");
      }
    });
  };

  const runAnalysis = async (currentData = data) => {
    const localHotspots = identifyHotspotsLocal(currentData);
    setHotspots(localHotspots.map((h, i) => ({ id: `h-${i}`, ...h, radius: 250 })));
    const res = await analyzeAccidentSeverity(currentData);
    setAnalysis(res);
  };

  const handleQuery = async () => {
    if (!userQuery) return;
    setIsQuerying(true);
    const res = await askTacticalQuery(userQuery, data);
    setQueryResponse(res.answer);
    setIsQuerying(false);
  };

  // --- DATA DERIVATIONS ---
  const circadianData = useMemo(() => {
    const hours = new Array(24).fill(0).map((_, i) => ({ hour: `${i}h`, count: 0 }));
    data.forEach(d => {
      const h = new Date(d.Start_Time).getHours();
      if (!isNaN(h)) hours[h].count++;
    });
    return hours;
  }, [data]);

  const infraData = useMemo(() => ([
    { name: 'Signals', count: data.filter(d => d.Traffic_Signal).length, severity: data.filter(d => d.Traffic_Signal).reduce((a, b) => a + b.Severity, 0) / (data.filter(d => d.Traffic_Signal).length || 1) },
    { name: 'Junctions', count: data.filter(d => d.Junction).length, severity: data.filter(d => d.Junction).reduce((a, b) => a + b.Severity, 0) / (data.filter(d => d.Junction).length || 1) },
    { name: 'Crossings', count: data.filter(d => d.Crossing).length, severity: data.filter(d => d.Crossing).reduce((a, b) => a + b.Severity, 0) / (data.filter(d => d.Crossing).length || 1) },
  ]), [data]);

  const streetShame = useMemo(() => {
    const streets: Record<string, { count: number, sev: number }> = {};
    data.forEach(d => {
      if (!streets[d.Street]) streets[d.Street] = { count: 0, sev: 0 };
      streets[d.Street].count++;
      streets[d.Street].sev += d.Severity;
    });
    return Object.entries(streets)
      .map(([name, s]) => ({ name, score: (s.sev / s.count) * Math.log10(s.count + 1), count: s.count }))
      .sort((a, b) => b.score - a.score)
      .slice(0, 8);
  }, [data]);

  const poiStats = useMemo(() => ([
    { name: 'Transport Hubs', value: data.filter(d => d.Station).length },
    { name: 'Amenity Zones', value: data.filter(d => d.Amenity).length },
    { name: 'Calmed Streets', value: data.filter(d => d.Traffic_Calming).length },
  ]), [data]);

  const weeklyPulse = useMemo(() => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const pulse = days.map(d => ({ day: d, risk: 0 }));
    data.forEach(r => {
      const dayIdx = new Date(r.Start_Time).getDay();
      if (!isNaN(dayIdx)) pulse[dayIdx].risk += r.Severity;
    });
    return pulse;
  }, [data]);

  return (
    <div className="flex flex-col h-screen bg-[#020617] text-slate-100 overflow-hidden font-sans">
      <div className="scanline"></div>

      <header className="h-16 px-8 flex items-center justify-between border-b border-white/5 bg-slate-900/30 backdrop-blur-2xl z-[1001]">
        <div className="flex items-center gap-4">
          <div className="w-9 h-9 bg-indigo-500 rounded flex items-center justify-center shadow-[0_0_15px_rgba(99,102,241,0.4)]">
            <svg className="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M13 10V3L4 14h7v7l9-11h-7z" /></svg>
          </div>
          <h1 className="text-xs font-black uppercase tracking-[0.4em] italic text-white">Vanguard <span className="text-indigo-400">Tactical Intel</span></h1>
        </div>

        <div className="flex bg-black/40 p-1 rounded-xl border border-white/10">
          <button onClick={() => setActiveTab('map')} className={`px-10 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'map' ? 'bg-indigo-600 text-white shadow-xl shadow-indigo-500/30' : 'text-slate-500 hover:text-white'}`}>Tactical Grid</button>
          <button onClick={() => setActiveTab('stats')} className={`px-10 py-2 rounded-lg text-[10px] font-black uppercase tracking-widest transition-all ${activeTab === 'stats' ? 'bg-indigo-600 text-white shadow-xl shadow-indigo-500/30' : 'text-slate-500 hover:text-white'}`}>Intelligence Hub</button>
        </div>

        <label className="px-6 py-2 bg-white text-slate-950 text-[10px] font-black uppercase tracking-widest cursor-pointer rounded-lg hover:bg-indigo-100 transition-all shadow-[0_0_20px_rgba(255,255,255,0.1)]">
          Ingest Dataset
          <input type="file" className="hidden" accept=".csv" onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) { setFileObject(f); processBatch(f, 0); }
          }} />
        </label>
      </header>

      <div className="flex-1 flex overflow-hidden">
        {/* SIDEBAR */}
        <aside className="w-85 border-r border-white/5 bg-slate-900/10 backdrop-blur-3xl flex flex-col p-6 gap-6 z-[1002] overflow-y-auto scrollbar-hide">
          <div className="p-6 rounded-3xl bg-indigo-600/5 border border-indigo-500/20 flex flex-col items-center gap-2">
            <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Global Safety Index</span>
            <div className="text-5xl font-black text-indigo-400 glow-text italic mono">
              {Math.round(Math.max(0, 100 - (data.reduce((a, b) => a + b.Severity, 0) / (data.length || 1) * 20)))}%
            </div>
          </div>

          {/* Tactical Neural Inquiry */}
          <div className="flex flex-col gap-3">
            <h3 className="text-[9px] font-black uppercase text-indigo-400 tracking-widest">Neural Inquiry</h3>
            <div className="flex flex-col gap-2 p-4 bg-black/40 rounded-2xl border border-white/5">
              <textarea value={userQuery} onChange={e => setUserQuery(e.target.value)} placeholder="Query dataset intelligence..." className="w-full bg-transparent border-none text-[11px] h-16 outline-none text-slate-300 resize-none font-medium leading-relaxed" />
              <button onClick={handleQuery} disabled={isQuerying} className="w-full py-2 bg-indigo-600 rounded-lg text-[10px] font-black uppercase tracking-widest hover:bg-indigo-500 transition-all">
                {isQuerying ? 'Scanning...' : 'Execute Scan'}
              </button>
              {queryResponse && <div className="mt-1 p-2 bg-indigo-500/10 rounded-lg border-l-2 border-indigo-500"><p className="text-[9px] text-slate-400 leading-tight italic">"{queryResponse}"</p></div>}
            </div>
          </div>

          {/* Batch Control */}
          <div className="space-y-3">
            <div className="flex justify-between items-end px-1">
              <span className="text-[9px] font-bold text-slate-600 uppercase">Buffer Status</span>
              <span className="text-[9px] font-black text-indigo-400 mono">{(processedCount / 1000).toFixed(1)}k Nodes</span>
            </div>
            {hasMore && (
              <button onClick={() => fileObject && processBatch(fileObject, batchIndex)} className="w-full py-4 bg-indigo-500/10 border border-indigo-500/30 text-indigo-400 rounded-2xl text-[10px] font-black uppercase tracking-widest hover:bg-indigo-600 hover:text-white transition-all">
                Sync Next 2500 Rows
              </button>
            )}
          </div>

          {/* System Logs */}
          <div className="h-32 bg-black/60 rounded-2xl p-4 border border-white/5 mono text-[8px] flex flex-col mt-auto">
            <div className="flex-1 overflow-y-auto space-y-1 scrollbar-hide">
              {logs.map((l, i) => (
                <p key={i} className={l.type === 'error' ? 'text-rose-500' : l.type === 'success' ? 'text-indigo-400' : 'text-slate-600 opacity-60'}>
                  {'>'} {l.msg}
                </p>
              ))}
              {loading && <p className="text-indigo-500 animate-pulse">{'>>>>'} Data streaming active...</p>}
            </div>
          </div>
        </aside>

        {/* MAIN VIEWPORT */}
        <main className="flex-1 relative bg-slate-950 overflow-hidden">
          {activeTab === 'map' ? (
            <div className="w-full h-full relative">
              <MapView
                accidents={data}
                hotspots={hotspots}
                hourFilter={hourFilter}
                infraFilters={infraFilters}
                densityMode={densityMode}
              />

              {/* Map Layer Overlays */}
              <div className="absolute top-6 right-6 z-[1000] flex flex-col gap-3">
                <div className="tactical-panel p-4 rounded-2xl flex flex-col gap-3 border border-white/10">
                  <h4 className="text-[8px] font-black uppercase text-slate-500 tracking-widest mb-1">X-Ray Layers</h4>
                  <button onClick={() => setInfraFilters({ ...infraFilters, signals: !infraFilters.signals })} className={`flex items-center justify-between gap-4 px-3 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${infraFilters.signals ? 'bg-indigo-600 text-white' : 'bg-black/40 text-slate-500'}`}>
                    <span>Signals</span>
                    <div className={`w-1.5 h-1.5 rounded-full ${infraFilters.signals ? 'bg-white' : 'bg-slate-700'}`} />
                  </button>
                  <button onClick={() => setInfraFilters({ ...infraFilters, junctions: !infraFilters.junctions })} className={`flex items-center justify-between gap-4 px-3 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${infraFilters.junctions ? 'bg-indigo-600 text-white' : 'bg-black/40 text-slate-500'}`}>
                    <span>Junctions</span>
                    <div className={`w-1.5 h-1.5 rounded-full ${infraFilters.junctions ? 'bg-white' : 'bg-slate-700'}`} />
                  </button>
                  <button onClick={() => setInfraFilters({ ...infraFilters, crossings: !infraFilters.crossings })} className={`flex items-center justify-between gap-4 px-3 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${infraFilters.crossings ? 'bg-indigo-600 text-white' : 'bg-black/40 text-slate-500'}`}>
                    <span>Crossings</span>
                    <div className={`w-1.5 h-1.5 rounded-full ${infraFilters.crossings ? 'bg-white' : 'bg-slate-700'}`} />
                  </button>
                  <div className="h-[1px] bg-white/5 my-1" />
                  <button onClick={() => setDensityMode(!densityMode)} className={`flex items-center justify-between gap-4 px-3 py-2 rounded-lg text-[9px] font-black uppercase tracking-widest transition-all ${densityMode ? 'bg-emerald-600 text-white' : 'bg-black/40 text-slate-500'}`}>
                    <span>Density Mode</span>
                    <div className={`w-1.5 h-1.5 rounded-full ${densityMode ? 'bg-white' : 'bg-slate-700'}`} />
                  </button>
                </div>
              </div>

              {/* Temporal Pulse Slider */}
              <div className="absolute bottom-8 left-1/2 -translate-x-1/2 z-[1000] w-2/3 max-w-xl">
                <div className="tactical-panel p-6 rounded-3xl border border-indigo-500/20 shadow-2xl">
                  <div className="flex justify-between items-center mb-4">
                    <h4 className="text-[10px] font-black uppercase text-indigo-400 tracking-[0.3em]">Temporal Pulse Filter</h4>
                    <span className="text-[11px] font-black mono text-white bg-indigo-600 px-3 py-1 rounded-lg">
                      {hourFilter === null ? 'SYNCED: ALL HOURS' : `ACTIVE: ${hourFilter}:00 - ${hourFilter}:59`}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <button onClick={() => setHourFilter(null)} className={`p-2 rounded-lg text-[9px] font-black uppercase ${hourFilter === null ? 'text-indigo-400' : 'text-slate-600'}`}>RESET</button>
                    <input
                      type="range"
                      min="0" max="23"
                      value={hourFilter ?? 0}
                      onChange={(e) => setHourFilter(parseInt(e.target.value))}
                      className="tactical-slider flex-1"
                    />
                  </div>
                  <div className="flex justify-between mt-2 px-1">
                    <span className="text-[8px] font-bold text-slate-600">00:00</span>
                    <span className="text-[8px] font-bold text-slate-600">12:00</span>
                    <span className="text-[8px] font-bold text-slate-600">23:59</span>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="p-8 space-y-8 animate-in fade-in zoom-in-95 duration-500 max-w-full mx-auto pb-20 overflow-y-auto h-full scrollbar-hide">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="tactical-panel p-6 rounded-3xl h-[350px] flex flex-col">
                  <h4 className="text-[9px] font-black uppercase text-slate-500 tracking-[0.2em] mb-6">Circadian Danger Distribution</h4>
                  <div className="flex-1">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart outerRadius="70%" data={circadianData}>
                        <PolarGrid stroke="#1e293b" />
                        <PolarAngleAxis dataKey="hour" tick={{ fontSize: 8, fill: '#475569' }} />
                        <Radar name="Incidents" dataKey="count" stroke="#6366f1" fill="#6366f1" fillOpacity={0.3} />
                        <Tooltip contentStyle={{ background: '#0f172a', border: 'none', borderRadius: '12px' }} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="tactical-panel p-6 rounded-3xl h-[350px] flex flex-col">
                  <h4 className="text-[9px] font-black uppercase text-slate-500 tracking-[0.2em] mb-8">Infrastructure Fatigue Audit</h4>
                  <div className="flex-1 space-y-5">
                    {infraData.map((infra, idx) => (
                      <div key={idx} className="space-y-1.5">
                        <div className="flex justify-between text-[9px] font-black uppercase">
                          <span className="text-slate-400">{infra.name}</span>
                          <span className="text-indigo-400">{Math.round(infra.severity * 25)}% RISK</span>
                        </div>
                        <div className="w-full h-1.5 bg-slate-900 rounded-full overflow-hidden">
                          <div className="h-full bg-indigo-500" style={{ width: `${Math.min(100, infra.severity * 25)}%` }} />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Weekly Pulse */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="tactical-panel p-6 rounded-3xl flex flex-col col-span-2 h-[350px]">
                  <h4 className="text-[9px] font-black uppercase text-slate-500 tracking-[0.2em] mb-6">Weekly Temporal Pulse</h4>
                  <div className="flex-1">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={weeklyPulse}>
                        <XAxis dataKey="day" stroke="#1e293b" tick={{ fontSize: 9, fill: '#475569' }} />
                        <YAxis hide />
                        <Tooltip contentStyle={{ background: '#0f172a', border: 'none' }} />
                        <Area type="monotone" dataKey="risk" stroke="#6366f1" strokeWidth={2} fillOpacity={0.1} fill="#6366f1" />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                <div className="tactical-panel p-6 rounded-3xl flex flex-col h-[350px]">
                  <h4 className="text-[9px] font-black uppercase text-slate-500 tracking-[0.2em] mb-6">Sector Risk Leaderboard</h4>
                  <div className="space-y-3 flex-1 overflow-y-auto scrollbar-hide">
                    {streetShame.map((s, i) => (
                      <div key={i} className="flex items-center justify-between p-3 rounded-xl border border-white/5 bg-white/[0.02] hover:bg-white/[0.05] transition-colors">
                        <div className="flex flex-col truncate max-w-[70%]">
                          <span className="text-[10px] font-black uppercase text-slate-300 truncate">{s.name}</span>
                          <span className="text-[8px] text-slate-600 font-bold uppercase">{s.count} Incidents</span>
                        </div>
                        <div className={`px-2 py-0.5 rounded text-[9px] font-black mono ${s.score > 2 ? 'bg-rose-500/10 text-rose-500' : 'bg-indigo-500/10 text-indigo-400'}`}>
                          {s.score.toFixed(1)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <footer className="h-10 px-8 bg-[#010413] border-t border-white/5 flex items-center justify-between text-[9px] font-bold text-slate-700 tracking-[0.2em] uppercase z-[1002]">
        <div className="flex gap-8">
          <span>Uplink: <span className="text-emerald-500">Live</span></span>
          <span>Total Nodes: <span className="text-indigo-400">{(processedCount / 1000).toFixed(1)}k</span></span>
        </div>
        <div>Vanguard Tactical Core v6.1.0</div>
      </footer>
    </div>
  );
};

export default Dashboard;
