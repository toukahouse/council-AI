import { useState, useEffect } from 'react';
import './ScenarioModal.css';

const DEFAULT_MIN_TURNS = {
  slow: 6,
  natural: 3,
  fast: 1,
};

const EMPTY_DIRECTOR_SCRIPT = {
  enabled: false,
  title: '',
  premise: '',
  pacing: 'natural',
  minTurnsPerBeat: null,
  notes: '',
  beats: [],
  premiseTurnsSpent: 0,
  completed: false,
};

const PACING_OPTIONS = [
  { id: 'slow', icon: '🐢', label: 'Slow-Burn', desc: 'Sabar, kreatif & Fog-of-War (min. 6 giliran/tahap)' },
  { id: 'natural', icon: '🎭', label: 'Natural', desc: 'Mengalir organik & seimbang (min. 3 giliran/tahap)' },
  { id: 'fast', icon: '⚡', label: 'Cepat', desc: 'Proaktif langsung gerakkan alur (min. 1 giliran/tahap)' },
];

const createBeat = (overrides = {}) => ({
  id: overrides.id || `beat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  title: overrides.title ?? '',
  description: overrides.description ?? '',
  status: overrides.status ?? 'pending',
  turnsSpent: overrides.turnsSpent ?? 0,
});

export default function ScenarioModal({
  isOpen,
  onClose,
  characterId,
  conversationId,
  charName,
  roleplayDate,
  roleplayTime,
  initialTab = 'director',
  onDirectorScriptChange,
}) {
  const [activeTab, setActiveTab] = useState(initialTab);

  // Recap scenarios state
  const [scenarios, setScenarios] = useState([]);
  const [loadingRecap, setLoadingRecap] = useState(false);

  // Story Director script state
  const [director, setDirector] = useState(EMPTY_DIRECTOR_SCRIPT);
  const [loadingDirector, setLoadingDirector] = useState(false);
  const [isGeneratingBeats, setIsGeneratingBeats] = useState(false);
  const [beatCountChoice, setBeatCountChoice] = useState('auto');
  const [showAppendPanel, setShowAppendPanel] = useState(false);
  const [continuationIdea, setContinuationIdea] = useState('');
  const [appendCountChoice, setAppendCountChoice] = useState('auto');
  const [isAppendingBeats, setIsAppendingBeats] = useState(false);
  const [saving, setSaving] = useState(false);

  // Manual summarize states
  const [startId, setStartId] = useState('');
  const [endId, setEndId] = useState('');
  const [isSummarizing, setIsSummarizing] = useState(false);
  const [toastMessage, setToastMessage] = useState(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab || 'director');
      setShowAppendPanel(false);
      setContinuationIdea('');
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (isOpen && conversationId) {
      setLoadingRecap(true);
      setLoadingDirector(true);

      fetch(`/api/conversations/${conversationId}/scenarios`)
        .then((res) => res.json())
        .then((data) => {
          setScenarios(Array.isArray(data) ? data : []);
        })
        .catch((err) => console.error('Error fetching scenarios:', err))
        .finally(() => setLoadingRecap(false));

      fetch(`/api/conversations/${conversationId}/director-script`)
        .then((res) => res.json())
        .then((data) => {
          if (data && typeof data === 'object' && !data.error) {
            setDirector({
              ...EMPTY_DIRECTOR_SCRIPT,
              ...data,
              beats: Array.isArray(data.beats) ? data.beats : [],
            });
          } else {
            setDirector(EMPTY_DIRECTOR_SCRIPT);
          }
        })
        .catch((err) => console.error('Error fetching director script:', err))
        .finally(() => setLoadingDirector(false));
    }
  }, [isOpen, conversationId]);

  const showToast = (message, type = 'success') => {
    setToastMessage({ message, type });
    setTimeout(() => setToastMessage(null), 3200);
  };

  // ==========================================
  // STORY DIRECTOR HANDLERS
  // ==========================================
  const updateDirectorField = (field, value) => {
    setDirector((prev) => ({
      ...prev,
      [field]: value,
      ...(field === 'enabled' && value ? { completed: false } : {}),
    }));
  };

  const handleToggleEnabled = () => {
    setDirector((prev) => {
      const nextEnabled = !prev.enabled;
      let nextBeats = prev.beats;
      // If re-enabling a completed arc, rewind beats so Beat 1 is active again
      if (nextEnabled && nextBeats.length > 0 && nextBeats.every((b) => b.status === 'done')) {
        nextBeats = nextBeats.map((b, i) => ({ ...b, status: i === 0 ? 'active' : 'pending' }));
      }
      return {
        ...prev,
        enabled: nextEnabled,
        completed: nextEnabled ? false : prev.completed,
        beats: nextBeats,
      };
    });
  };

  const handleAddBeat = () => {
    setDirector((prev) => {
      const hasActiveOrPending = prev.beats.some((b) => b.status === 'active' || b.status === 'pending');
      const allPreviousDone = prev.beats.length > 0 && prev.beats.every((b) => b.status === 'done');
      const newBeat = createBeat({
        title: prev.beats.length === 0 ? 'Konflik Awal' : `Tahap ${prev.beats.length + 1}`,
        description: '',
        status: !hasActiveOrPending ? 'active' : 'pending',
      });
      return {
        ...prev,
        enabled: (prev.completed || allPreviousDone) ? true : prev.enabled,
        completed: false,
        beats: [...prev.beats, newBeat],
      };
    });
  };

  const handleBeatChange = (beatId, field, value) => {
    setDirector((prev) => ({
      ...prev,
      beats: prev.beats.map((b) => (b.id === beatId ? { ...b, [field]: value } : b)),
    }));
  };

  const handleSetActiveBeat = (beatIndex) => {
    setDirector((prev) => ({
      ...prev,
      enabled: true,
      completed: false,
      beats: prev.beats.map((b, idx) => ({
        ...b,
        status: idx < beatIndex ? 'done' : idx === beatIndex ? 'active' : 'pending',
        ...(idx >= beatIndex ? { turnsSpent: 0 } : {}),
      })),
    }));
  };

  const handleToggleBeatDone = (beatIndex) => {
    setDirector((prev) => {
      const target = prev.beats[beatIndex];
      if (!target) return prev;
      if (target.status === 'done') {
        // Re-activate this beat and set subsequent beats pending
        return {
          ...prev,
          enabled: true,
          completed: false,
          beats: prev.beats.map((b, idx) => ({
            ...b,
            status: idx < beatIndex ? 'done' : idx === beatIndex ? 'active' : 'pending',
            ...(idx >= beatIndex ? { turnsSpent: 0 } : {}),
          })),
        };
      }
      // Mark this beat done and promote next beat to active
      const updated = prev.beats.map((b, idx) => {
        if (idx <= beatIndex) return { ...b, status: 'done' };
        if (idx === beatIndex + 1) return { ...b, status: 'active', turnsSpent: 0 };
        return { ...b, status: 'pending', turnsSpent: 0 };
      });
      const allDone = updated.every((b) => b.status === 'done');
      return {
        ...prev,
        beats: updated,
        completed: allDone,
        enabled: allDone ? false : prev.enabled,
      };
    });
  };

  const handleMoveBeat = (index, direction) => {
    setDirector((prev) => {
      const targetIdx = index + direction;
      if (targetIdx < 0 || targetIdx >= prev.beats.length) return prev;
      const copy = [...prev.beats];
      const [moved] = copy.splice(index, 1);
      copy.splice(targetIdx, 0, moved);
      return { ...prev, beats: copy };
    });
  };

  const handleDeleteBeat = (beatId) => {
    setDirector((prev) => {
      const filtered = prev.beats.filter((b) => b.id !== beatId);
      if (filtered.length > 0 && !filtered.some((b) => b.status === 'active') && !filtered.every((b) => b.status === 'done')) {
        const firstPending = filtered.findIndex((b) => b.status === 'pending');
        if (firstPending !== -1) {
          filtered[firstPending] = { ...filtered[firstPending], status: 'active' };
        }
      }
      return { ...prev, beats: filtered };
    });
  };

  const handleResetArc = () => {
    setDirector((prev) => ({
      ...prev,
      enabled: true,
      completed: false,
      premiseTurnsSpent: 0,
      beats: prev.beats.map((b, idx) => ({
        ...b,
        status: idx === 0 ? 'active' : 'pending',
        turnsSpent: 0,
      })),
    }));
    showToast('Progress tahapan di-reset ke Tahap 1 & Mode Sutradara diaktifkan.', 'success');
  };

  const handleClearDirector = () => {
    setDirector(EMPTY_DIRECTOR_SCRIPT);
    setShowAppendPanel(false);
    setContinuationIdea('');
  };

  const handleGenerateBeats = async () => {
    if (!conversationId) {
      showToast('Percakapan belum dimulai.', 'error');
      return;
    }
    if (!director.premise.trim()) {
      showToast('Isi dulu kotak "Garis Besar Alur & Target Ending" di atas!', 'error');
      return;
    }

    setIsGeneratingBeats(true);
    try {
      const savedSettings = localStorage.getItem('apiSettings');
      const apiSettings = savedSettings ? JSON.parse(savedSettings) : {};

      const res = await fetch(`/api/conversations/${conversationId}/director-script/generate-beats`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          premise: director.premise.trim(),
          title: director.title.trim(),
          notes: director.notes.trim(),
          pacing: director.pacing,
          beatCount: beatCountChoice,
          mode: 'replace',
          apiSettings,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.beats) && data.beats.length > 0) {
        setDirector((prev) => ({
          ...prev,
          enabled: true,
          completed: false,
          title: prev.title.trim() ? prev.title : (data.title || prev.title),
          beats: data.beats,
        }));
        setShowAppendPanel(false);
        showToast(`✨ ${data.beats.length} tahapan otomatis berhasil dibuat! Klik Simpan untuk mengaktifkan.`, 'success');
      } else {
        showToast(data.error || 'Gagal menyusun tahapan otomatis.', 'error');
      }
    } catch (err) {
      console.error('Error generating beats:', err);
      showToast(`Gagal menghubungi server: ${err.message}`, 'error');
    } finally {
      setIsGeneratingBeats(false);
    }
  };

  const handleAppendBeats = async () => {
    if (!conversationId) {
      showToast('Percakapan belum dimulai.', 'error');
      return;
    }

    setIsAppendingBeats(true);
    try {
      const savedSettings = localStorage.getItem('apiSettings');
      const apiSettings = savedSettings ? JSON.parse(savedSettings) : {};

      const prevCount = director.beats.length;
      const res = await fetch(`/api/conversations/${conversationId}/director-script/generate-beats`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          premise: director.premise.trim(),
          title: director.title.trim(),
          notes: director.notes.trim(),
          pacing: director.pacing,
          beatCount: appendCountChoice,
          mode: 'append',
          existingBeats: director.beats,
          continuationIdea: continuationIdea.trim(),
          apiSettings,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && Array.isArray(data.beats) && data.beats.length > 0) {
        setDirector((prev) => {
          const prevAllDone = prev.beats.length > 0 && prev.beats.every((b) => b.status === 'done');
          const hasLive = prev.beats.some((b) => b.status === 'active' || b.status === 'pending');
          const normalizedNew = data.beats.map((b, i) => ({
            ...b,
            status: (!hasLive && i === 0) ? 'active' : 'pending',
          }));
          return {
            ...prev,
            enabled: (prev.completed || prevAllDone || !hasLive) ? true : prev.enabled,
            completed: false,
            beats: [...prev.beats, ...normalizedNew],
          };
        });
        const startNum = prevCount + 1;
        const endNum = prevCount + data.beats.length;
        setContinuationIdea('');
        setShowAppendPanel(false);
        showToast(`✨ ${data.beats.length} tahapan lanjutan (Tahap ${startNum}–${endNum}) ditambahkan! Klik Simpan untuk mengaktifkan.`, 'success');
      } else {
        showToast(data.error || 'Gagal menyusun tahapan lanjutan.', 'error');
      }
    } catch (err) {
      console.error('Error appending beats:', err);
      showToast(`Gagal menghubungi server: ${err.message}`, 'error');
    } finally {
      setIsAppendingBeats(false);
    }
  };

  const handleLoadExample = () => {
    const actor = charName || 'Karakter';
    setDirector({
      enabled: true,
      title: `Konflik & Baikan — ${actor}`,
      premise: `Setelah sempat bertengkar dan sama-sama gengsi, ending-nya ${actor} perlahan luluh saat menyendiri dan mengambil inisiatif untuk berbaikan secara natural.`,
      pacing: 'natural',
      notes: 'Jangan langsung luluh atau minta maaf di awal. Tunjukkan ego/gengsinya dulu, biarkan dialog dan emosinya mengalir apa adanya.',
      completed: false,
      beats: [
        createBeat({
          title: 'Konflik & Menyendiri',
          description: `${actor} masih kesal, mempertahankan egonya, dan memilih menjauh atau menyendiri ke kamar terlebih dahulu.`,
          status: 'active',
        }),
        createBeat({
          title: 'Titik Balik (Kesepian)',
          description: `Saat sendirian di kamar dan merasa sepi, ${actor} tanpa sadar membuka galeri HP lalu melihat foto-foto kenangan lama bersama User.`,
          status: 'pending',
        }),
        createBeat({
          title: 'Ending — Ego Turun & Baikan',
          description: `Hati ${actor} perlahan luluh, egonya turun, lalu dia berinisiatif menghampiri atau menghubungi User duluan untuk baikan.`,
          status: 'pending',
        }),
      ],
    });
    showToast('Contoh naskah dimuat — silakan edit sesuai ceritamu!', 'success');
  };

  // ==========================================
  // RECAP SCENARIO HANDLERS
  // ==========================================
  const handleAddScenario = () => {
    setScenarios((prev) => [...prev, { id: Date.now().toString(), text: '' }]);
  };

  const handleScenarioChange = (id) => (event) => {
    const { value } = event.target;
    setScenarios((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text: value } : item))
    );
  };

  const handleDeleteScenario = (id) => {
    setScenarios((prev) => prev.filter((item) => item.id !== id));
  };

  const handleDeleteAllScenarios = () => {
    setScenarios([]);
  };

  const handleSave = async () => {
    if (!conversationId) return;
    setSaving(true);
    try {
      const cleanedBeats = director.beats.filter((b) => b.title.trim() || b.description.trim());
      const hasContent = Boolean(director.premise.trim() || cleanedBeats.length > 0);
      const directorPayload = {
        ...director,
        enabled: director.enabled && hasContent,
        beats: cleanedBeats,
      };

      const [dirRes, recRes] = await Promise.all([
        fetch(`/api/conversations/${conversationId}/director-script`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(directorPayload),
        }),
        fetch(`/api/conversations/${conversationId}/scenarios`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ scenarios: scenarios.filter((s) => s.text.trim()) }),
        }),
      ]);

      if (dirRes.ok && recRes.ok) {
        const savedDirector = await dirRes.json();
        setDirector(savedDirector);
        if (onDirectorScriptChange) {
          onDirectorScriptChange(savedDirector);
        }
        showToast(
          activeTab === 'director'
            ? (savedDirector.enabled ? '🎬 Naskah Sutradara aktif & tersimpan!' : 'Naskah Sutradara berhasil disimpan.')
            : 'Rekap cerita berhasil disimpan.',
          'success'
        );
        setTimeout(() => onClose(), 850);
      } else {
        showToast('Gagal menyimpan perubahan.', 'error');
      }
    } catch (err) {
      console.error('Error saving scenario/director:', err);
      showToast('Terjadi kesalahan saat menyimpan.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleManualSummarize = async () => {
    if (!startId || !endId) {
      showToast('Mohon isi ID Awal dan ID Akhir', 'error');
      return;
    }
    if (!conversationId) {
      showToast('Percakapan belum dimulai', 'error');
      return;
    }

    const sId = parseInt(startId, 10);
    const eId = parseInt(endId, 10);
    if (isNaN(sId) || isNaN(eId) || sId > eId || sId < 1) {
      showToast('Rentang ID tidak valid', 'error');
      return;
    }

    setIsSummarizing(true);
    try {
      const savedSettings = localStorage.getItem('apiSettings');
      const apiSettings = savedSettings ? JSON.parse(savedSettings) : {};

      const res = await fetch(`/api/chat/${conversationId}/summarize`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          startIndex: sId - 1,
          endIndex: eId - 1,
          apiSettings,
          dateContext: roleplayDate,
          timeContext: roleplayTime,
        }),
      });

      if (res.ok) {
        const result = await res.json();
        setScenarios((prev) => [...prev, { id: Date.now().toString(), text: result.summary }]);
        showToast('Ringkasan manual berhasil dibuat!', 'success');
        setStartId('');
        setEndId('');
      } else {
        showToast('Gagal membuat ringkasan manual.', 'error');
      }
    } catch (err) {
      console.error('Manual summarize error:', err);
      showToast('Terjadi kesalahan sistem.', 'error');
    } finally {
      setIsSummarizing(false);
    }
  };

  const activeBeatIdx = director.beats.findIndex((b) => b.status === 'active');
  const doneCount = director.beats.filter((b) => b.status === 'done').length;
  const effectiveMinTurns =
    director.minTurnsPerBeat === 0
      ? 0
      : (Number.isInteger(director.minTurnsPerBeat) && director.minTurnsPerBeat > 0
          ? director.minTurnsPerBeat
          : (DEFAULT_MIN_TURNS[director.pacing] ?? 3));

  return (
    <>
      <div
        className={`scenario-modal__overlay ${isOpen ? 'scenario-modal__overlay--visible' : ''}`}
        onClick={onClose}
      />
      <section
        className={`scenario-modal ${isOpen ? 'scenario-modal--open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="scenario-modal-title"
      >
        <div className="scenario-modal__panel" onClick={(event) => event.stopPropagation()}>
          {toastMessage && (
            <div className={`scenario-modal__toast ${toastMessage.type === 'error' ? 'scenario-modal__toast--error' : ''}`}>
              {toastMessage.message}
            </div>
          )}

          {/* Header */}
          <div className="scenario-modal__header">
            <div>
              <span className="scenario-modal__eyebrow">Sutradara & Kontinuitas Cerita</span>
              <h2 className="scenario-modal__title" id="scenario-modal-title">
                {activeTab === 'director' ? 'Naskah Sutradara (Story Arc)' : 'Rekap Alur Cerita'}
              </h2>
              <p className="scenario-modal__subtitle">
                {activeTab === 'director'
                  ? 'Tulis arah cerita & ending di balik layar — biar AI berakting mandiri tanpa perlu dikendalikan pakai **...** di chat.'
                  : 'Catat dan ringkas kejadian yang sudah berlalu agar AI tidak melupakan alur cerita.'}
              </p>
            </div>
            <button className="scenario-modal__close" onClick={onClose} type="button" aria-label="Tutup">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* Segmented Tab Switcher */}
          <div className="scenario-modal__tabs">
            <button
              type="button"
              className={`scenario-tab ${activeTab === 'director' ? 'scenario-tab--active' : ''}`}
              onClick={() => setActiveTab('director')}
            >
              <span>🎬 Naskah Sutradara</span>
              {director.enabled && <span className="scenario-tab__live-dot" title="Sutradara Sedang Aktif" />}
            </button>
            <button
              type="button"
              className={`scenario-tab ${activeTab === 'recap' ? 'scenario-tab--active' : ''}`}
              onClick={() => setActiveTab('recap')}
            >
              <span>📜 Rekap Cerita</span>
              {scenarios.length > 0 && <span className="scenario-tab__count">{scenarios.length}</span>}
            </button>
          </div>

          {/* Body Content */}
          <div className="scenario-modal__content">
            {activeTab === 'director' ? (
              loadingDirector ? (
                <div className="scenario-modal__empty">Memuat Naskah Sutradara...</div>
              ) : (
                <div className="director-body">
                  {/* Top Control Banner */}
                  <div className={`director-banner ${director.enabled ? 'director-banner--active' : ''}`}>
                    <div className="director-banner__left">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={director.enabled}
                        className={`director-switch ${director.enabled ? 'director-switch--on' : ''}`}
                        onClick={handleToggleEnabled}
                      >
                        <span className="director-switch__thumb" />
                      </button>
                      <div>
                        <div className="director-banner__title">
                          {director.enabled ? 'Mode Sutradara Aktif' : director.completed ? 'Arc Cerita Selesai' : 'Mode Sutradara Nonaktif'}
                          {director.enabled && director.beats.length > 0 && activeBeatIdx !== -1 && (
                            <span className="director-pill director-pill--live">
                              Tahap {activeBeatIdx + 1}/{director.beats.length}
                            </span>
                          )}
                          {director.completed && !director.enabled && (
                            <span className="director-pill director-pill--done">✓ Selesai</span>
                          )}
                        </div>
                        <div className="director-banner__desc">
                          {director.enabled
                            ? 'AI sedang berakting mengikuti naskah secara natural. Gunakan tombol ⚡ di chat untuk adegan solo karakter.'
                            : 'Aktifkan saklar saat kamu ingin AI mengarahkan cerita menuju plot & ending yang kamu tulis.'}
                        </div>
                      </div>
                    </div>

                    <div className="director-banner__right">
                      <button
                        type="button"
                        className="scenario-modal__btn scenario-modal__btn--ghost director-btn-xs"
                        onClick={handleLoadExample}
                        title="Isi contoh skenario Konflik → Titik Balik → Baikan"
                      >
                        ✨ Contoh Alur
                      </button>
                      {(director.premise || director.beats.length > 0 || director.title) && (
                        <button
                          type="button"
                          className="scenario-modal__btn scenario-modal__btn--danger director-btn-xs"
                          onClick={handleClearDirector}
                        >
                          Bersihkan
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Pacing Selector */}
                  <div className="director-section">
                    <label className="director-label">Ritme Akting Sutradara (Pacing)</label>
                    <div className="director-pacing-grid">
                      {PACING_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          className={`director-pacing-card ${director.pacing === opt.id ? 'director-pacing-card--active' : ''}`}
                          onClick={() => updateDirectorField('pacing', opt.id)}
                        >
                          <span className="director-pacing-card__head">
                            <span>{opt.icon}</span>
                            <span>{opt.label}</span>
                          </span>
                          <span className="director-pacing-card__desc">{opt.desc}</span>
                        </button>
                      ))}
                    </div>

                    {/* Fog-of-War & Min-Turns Lock Control */}
                    <div className="director-lock-bar">
                      <div className="director-lock-bar__info">
                        <span className="director-lock-bar__title">🔒 Kunci Durasi per Tahap (Anti-Buru-Buru & Fog-of-War)</span>
                        <span className="director-lock-bar__desc">
                          {effectiveMinTurns === 0
                            ? 'Mode Manual: AI tidak akan pindah tahap otomatis — hanya berpindah saat kamu klik ✓ Selesai / Fokus.'
                            : effectiveMinTurns === 1
                              ? 'Bebas: AI boleh langsung pindah tahap begitu merasa adegan tuntas.'
                              : `Terkunci di ${effectiveMinTurns - 1} giliran pertama: spoiler tahap berikutnya & tag selesai disembunyikan agar AI kreatif memperpanjang cerita. Baru terbuka mulai giliran ke-${effectiveMinTurns}.`}
                        </span>
                      </div>
                      <select
                        className="director-beat-count-select director-lock-select"
                        value={director.minTurnsPerBeat === null || director.minTurnsPerBeat === undefined ? '' : String(director.minTurnsPerBeat)}
                        onChange={(e) => {
                          const raw = e.target.value;
                          updateDirectorField('minTurnsPerBeat', raw === '' ? null : Number(raw));
                        }}
                        title="Atur minimal jumlah giliran AI sebelum gerbang pindah tahap terbuka"
                      >
                        <option value="">Default Pacing ({DEFAULT_MIN_TURNS[director.pacing] ?? 3} giliran)</option>
                        <option value="1">1 giliran (Bebas)</option>
                        <option value="3">Min. 3 giliran</option>
                        <option value="5">Min. 5 giliran</option>
                        <option value="6">Min. 6 giliran (Slow-Burn)</option>
                        <option value="8">Min. 8 giliran (Lama)</option>
                        <option value="10">Min. 10 giliran (Ekstra Lama)</option>
                        <option value="0">Manual Saja (Jangan Auto-Switch)</option>
                      </select>
                    </div>
                  </div>

                  {/* Quick / Freeform Plot & Ending (Mode 1 Kotak) */}
                  <div className="director-section">
                    <div className="director-grid-2">
                      <div>
                        <label className="director-label">Judul Arc (Opsional)</label>
                        <input
                          type="text"
                          className="director-input"
                          placeholder="Contoh: Berantem & Baikan Lewat Galeri Foto"
                          value={director.title}
                          onChange={(e) => updateDirectorField('title', e.target.value)}
                        />
                      </div>
                      <div>
                        <label className="director-label">Catatan Gaya Akting (Opsional)</label>
                        <input
                          type="text"
                          className="director-input"
                          placeholder="Contoh: Jaga gengsi dulu, jangan langsung minta maaf"
                          value={director.notes}
                          onChange={(e) => updateDirectorField('notes', e.target.value)}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="director-section">
                    <label className="director-label">
                      Garis Besar Alur & Target Ending <span className="director-label__hint">(Bisa langsung dipakai sendiri tanpa Tahapan!)</span>
                    </label>
                    <textarea
                      className="scenario-item__textarea"
                      rows={3}
                      placeholder={`Contoh: Aku lagi berantem sama ${charName || 'karakter'}. Nanti saat dia kesepian di kamar, dia buka galeri HP lihat foto kenangan lama kita, hatinya pelan-pelan luluh, egonya turun, lalu dia nyamperin aku duluan buat baikan.`}
                      value={director.premise}
                      onChange={(e) => updateDirectorField('premise', e.target.value)}
                    />
                  </div>

                  {/* Multi-Beat Stepper Section (Anti-Speedrun) */}
                  <div className="director-section">
                    <div className="director-beats-header">
                      <div>
                        <label className="director-label" style={{ marginBottom: 2 }}>
                          Tahapan Adegan / Plot Beats{' '}
                          {director.beats.length > 0 ? (
                            <span className="director-count-badge">
                              {director.beats.length} tahap{doneCount > 0 ? ` · ${doneCount} selesai` : ''}
                            </span>
                          ) : (
                            <span className="director-label__hint">(Auto-Switch Otomatis & Anti-Speedrun)</span>
                          )}
                        </label>
                        <p className="director-helper">
                          Pilih <strong>Auto</strong> (hingga 15 tahap) untuk memecah alur, atau pakai <strong>＋✨ Lanjutkan Arc</strong> kapan saja untuk menambah babak baru tanpa menghapus tahap lama!
                        </p>
                      </div>
                      <div className="director-beats-actions">
                        <select
                          className="director-beat-count-select"
                          value={beatCountChoice}
                          onChange={(e) => setBeatCountChoice(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
                          disabled={isGeneratingBeats || isAppendingBeats}
                          title="Jumlah tahapan yang dibuat otomatis oleh AI (Auto: AI tentukan 3–15 tahap)"
                        >
                          <option value="auto">Auto (AI Pilih)</option>
                          <option value={3}>3 Tahap</option>
                          <option value={5}>5 Tahap</option>
                          <option value={7}>7 Tahap</option>
                          <option value={10}>10 Tahap</option>
                          <option value={12}>12 Tahap</option>
                          <option value={15}>15 Tahap</option>
                        </select>
                        <button
                          type="button"
                          className="scenario-modal__btn director-btn-magic director-btn-xs"
                          onClick={handleGenerateBeats}
                          disabled={isGeneratingBeats || isAppendingBeats || !director.premise.trim()}
                          title={director.beats.length > 0
                            ? 'Buat ulang seluruh tahapan dari Garis Besar Alur di atas'
                            : 'Pecah Garis Besar Alur di atas menjadi tahapan otomatis oleh AI'}
                        >
                          {isGeneratingBeats ? (
                            <>
                              <span className="director-spinner" />
                              <span>Menyusun...</span>
                            </>
                          ) : (
                            <span>{director.beats.length > 0 ? '✨ Buat Ulang' : '✨ Auto-Buat Tahapan'}</span>
                          )}
                        </button>
                        {director.beats.length > 0 && (
                          <button
                            type="button"
                            className={`scenario-modal__btn director-btn-append director-btn-xs ${showAppendPanel ? 'director-btn-append--open' : ''}`}
                            onClick={() => setShowAppendPanel((prev) => !prev)}
                            disabled={isGeneratingBeats || isAppendingBeats}
                            title="Tambahkan tahapan lanjutan di bawah tahap terakhir tanpa menghapus tahap yang sudah ada"
                          >
                            <span>＋✨ Lanjutkan Arc</span>
                          </button>
                        )}
                        {director.beats.length > 0 && doneCount > 0 && (
                          <button
                            type="button"
                            className="scenario-modal__btn scenario-modal__btn--ghost director-btn-xs"
                            onClick={handleResetArc}
                          >
                            ↺ Reset
                          </button>
                        )}
                        <button
                          type="button"
                          className="scenario-modal__btn scenario-modal__btn--ghost director-btn-xs"
                          onClick={handleAddBeat}
                        >
                          ＋ Manual
                        </button>
                      </div>
                    </div>

                    {director.beats.length === 0 ? (
                      <div className="director-beats-empty">
                        <p style={{ margin: '0 0 10px 0' }}>
                          Belum ada tahapan. Tulis saja cerita & ending kamu di kotak <strong>Garis Besar Alur</strong> di atas, lalu biarkan AI memecahnya jadi tahapan otomatis (bisa sampai 15 tahap, atau mode Auto!) — atau tambah manual!
                        </p>
                        <button
                          type="button"
                          className="scenario-modal__btn director-btn-magic director-btn-xs"
                          onClick={handleGenerateBeats}
                          disabled={isGeneratingBeats || !director.premise.trim()}
                        >
                          {isGeneratingBeats ? (
                            <>
                              <span className="director-spinner" />
                              <span>AI sedang menyusun tahapan...</span>
                            </>
                          ) : (
                            <span>
                              {beatCountChoice === 'auto'
                                ? '✨ Auto-Buat Tahapan dari Garis Besar'
                                : `✨ Auto-Buat ${beatCountChoice} Tahapan dari Garis Besar`}
                            </span>
                          )}
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="director-beats-list">
                          {director.beats.map((beat, idx) => {
                            const isDone = beat.status === 'done';
                            const isActive = beat.status === 'active';
                            const beatTurns = Math.max(0, parseInt(beat.turnsSpent, 10) || 0);
                            const isLockedGate = effectiveMinTurns === 0 || (beatTurns + 1 < effectiveMinTurns);
                            return (
                              <div
                                key={beat.id}
                                className={`beat-card ${isActive ? 'beat-card--active' : ''} ${isDone ? 'beat-card--done' : ''}`}
                              >
                                <div className="beat-card__top">
                                  <div className="beat-card__left">
                                    <button
                                      type="button"
                                      className={`beat-status-chip ${isActive && director.enabled ? 'beat-status-chip--active' : isDone ? 'beat-status-chip--done' : ''}`}
                                      onClick={() => handleToggleBeatDone(idx)}
                                      title={isDone ? 'Klik untuk aktifkan kembali tahap ini' : 'Klik untuk tandai tahap ini selesai'}
                                    >
                                      {isDone ? '✓ Selesai' : isActive ? (director.enabled ? '🎬 Aktif' : '⏸️ Siap (Off)') : `⏳ Tahap ${idx + 1}`}
                                    </button>
                                    {isActive && director.enabled && effectiveMinTurns !== 1 && (
                                      <span
                                        className={`beat-turn-badge ${isLockedGate ? 'beat-turn-badge--locked' : 'beat-turn-badge--open'}`}
                                        title={
                                          effectiveMinTurns === 0
                                            ? 'Mode Manual: tidak akan auto-switch sampai kamu klik Selesai / Fokus'
                                            : isLockedGate
                                              ? `Fase Eksplorasi (Fog-of-War aktif): sudah ${beatTurns} giliran, gerbang pindah tahap terbuka di giliran ke-${effectiveMinTurns}`
                                              : `Gerbang transisi terbuka (${beatTurns} giliran selesai): AI boleh pindah tahap jika adegan sudah matang`
                                        }
                                      >
                                        {effectiveMinTurns === 0
                                          ? `🔒 Manual · ${beatTurns}g`
                                          : isLockedGate
                                            ? `🔒 ${beatTurns}/${effectiveMinTurns}g`
                                            : `🔓 ${beatTurns}/${effectiveMinTurns}+`}
                                      </span>
                                    )}
                                    <input
                                      type="text"
                                      className="beat-card__title-input"
                                      placeholder={`Judul Tahap ${idx + 1} (misal: Titik Balik)`}
                                      value={beat.title}
                                      onChange={(e) => handleBeatChange(beat.id, 'title', e.target.value)}
                                    />
                                  </div>

                                  <div className="beat-card__controls">
                                    {!isActive && (
                                      <button
                                        type="button"
                                        className="beat-icon-btn beat-icon-btn--jump"
                                        onClick={() => handleSetActiveBeat(idx)}
                                        title="Jadikan tahap aktif sekarang"
                                      >
                                        Fokus
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="beat-icon-btn"
                                      onClick={() => handleMoveBeat(idx, -1)}
                                      disabled={idx === 0}
                                      title="Geser ke atas"
                                    >
                                      ↑
                                    </button>
                                    <button
                                      type="button"
                                      className="beat-icon-btn"
                                      onClick={() => handleMoveBeat(idx, 1)}
                                      disabled={idx === director.beats.length - 1}
                                      title="Geser ke bawah"
                                    >
                                      ↓
                                    </button>
                                    <button
                                      type="button"
                                      className="beat-icon-btn beat-icon-btn--del"
                                      onClick={() => handleDeleteBeat(beat.id)}
                                      title="Hapus tahap"
                                    >
                                      ✕
                                    </button>
                                  </div>
                                </div>

                                <textarea
                                  className="beat-card__textarea"
                                  rows={2}
                                  placeholder="Deskripsikan kejadian atau titik balik emosi yang ingin dimainkan AI di tahap ini..."
                                  value={beat.description}
                                  onChange={(e) => handleBeatChange(beat.id, 'description', e.target.value)}
                                />
                              </div>
                            );
                          })}
                        </div>

                        {showAppendPanel ? (
                          <div className="director-append-box">
                            <div className="director-append-box__header">
                              <span className="director-append-box__title">
                                ✨ Lanjutkan Arc — Tambah mulai Tahap {director.beats.length + 1}
                              </span>
                              <button
                                type="button"
                                className="beat-icon-btn"
                                onClick={() => setShowAppendPanel(false)}
                                disabled={isAppendingBeats}
                                title="Tutup"
                              >
                                ✕
                              </button>
                            </div>
                            <textarea
                              className="beat-card__textarea"
                              rows={2}
                              placeholder={`Tulis ide babak berikutnya setelah Tahap ${director.beats.length} (opsional — kosongkan jika ingin AI mengembangkan kelanjutannya sendiri secara natural)...`}
                              value={continuationIdea}
                              onChange={(e) => setContinuationIdea(e.target.value)}
                              disabled={isAppendingBeats}
                            />
                            <div className="director-append-box__footer">
                              <select
                                className="director-beat-count-select"
                                value={appendCountChoice}
                                onChange={(e) => setAppendCountChoice(e.target.value === 'auto' ? 'auto' : Number(e.target.value))}
                                disabled={isAppendingBeats}
                                title="Jumlah tahapan lanjutan yang akan ditambahkan"
                              >
                                <option value="auto">Auto (AI Pilih)</option>
                                <option value={2}>+2 Tahap</option>
                                <option value={3}>+3 Tahap</option>
                                <option value={5}>+5 Tahap</option>
                                <option value={7}>+7 Tahap</option>
                                <option value={10}>+10 Tahap</option>
                              </select>
                              <div style={{ display: 'flex', gap: 8 }}>
                                <button
                                  type="button"
                                  className="scenario-modal__btn scenario-modal__btn--ghost director-btn-xs"
                                  onClick={() => setShowAppendPanel(false)}
                                  disabled={isAppendingBeats}
                                >
                                  Batal
                                </button>
                                <button
                                  type="button"
                                  className="scenario-modal__btn director-btn-magic director-btn-xs"
                                  onClick={handleAppendBeats}
                                  disabled={isAppendingBeats}
                                >
                                  {isAppendingBeats ? (
                                    <>
                                      <span className="director-spinner" />
                                      <span>Menyusun lanjutan...</span>
                                    </>
                                  ) : (
                                    <span>✨ Tambah Tahap Lanjutan</span>
                                  )}
                                </button>
                              </div>
                            </div>
                          </div>
                        ) : (
                          <div className="director-beats-footer-bar">
                            <button
                              type="button"
                              className="scenario-modal__btn director-btn-append director-btn-xs"
                              onClick={() => setShowAppendPanel(true)}
                              disabled={isGeneratingBeats || isAppendingBeats}
                            >
                              ＋✨ Lanjutkan Arc (Tambah Tahap {director.beats.length + 1}+)
                            </button>
                            <button
                              type="button"
                              className="scenario-modal__btn scenario-modal__btn--ghost director-btn-xs"
                              onClick={handleAddBeat}
                            >
                              ＋ Tambah Manual
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>
              )
            ) : (
              /* TAB 2: REKAP CERITA (EXISTING FUNCTIONALITY PRESERVED) */
              <>
                <div className="recap-summarize-box">
                  <h3 className="recap-summarize-box__title">Ringkas Manual Cerita</h3>
                  <div className="recap-summarize-box__row">
                    <div style={{ flex: 1 }}>
                      <label className="recap-summarize-box__label">ID Pesan Awal</label>
                      <input
                        type="number"
                        value={startId}
                        onChange={(e) => setStartId(e.target.value)}
                        className="director-input"
                        placeholder="Contoh: 1"
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <label className="recap-summarize-box__label">ID Pesan Akhir</label>
                      <input
                        type="number"
                        value={endId}
                        onChange={(e) => setEndId(e.target.value)}
                        className="director-input"
                        placeholder="Contoh: 10"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleManualSummarize}
                      disabled={isSummarizing}
                      className="recap-summarize-box__btn"
                    >
                      {isSummarizing ? 'Meringkas...' : 'Ringkas'}
                    </button>
                  </div>
                </div>

                <div className="scenario-modal__toolbar">
                  <div className="scenario-modal__stat">Total rekap cerita: {scenarios.length}</div>
                  <div className="scenario-modal__toolbar-actions">
                    <button className="scenario-modal__btn scenario-modal__btn--ghost" type="button" onClick={handleAddScenario}>
                      Tambah Rekap
                    </button>
                    <button
                      className="scenario-modal__btn scenario-modal__btn--danger"
                      type="button"
                      onClick={handleDeleteAllScenarios}
                      disabled={!scenarios.length}
                    >
                      Delete All
                    </button>
                  </div>
                </div>

                <div className="scenario-modal__list">
                  {loadingRecap ? (
                    <div className="scenario-modal__empty">Memuat rekap cerita...</div>
                  ) : scenarios.length === 0 ? (
                    <div className="scenario-modal__empty">
                      Belum ada rekap cerita. Tambah manual atau pakai Ringkas Manual di atas biar AI ingat kejadian sebelumnya.
                    </div>
                  ) : (
                    scenarios.map((item, index) => (
                      <div className="scenario-item" key={item.id}>
                        <div className="scenario-item__header">
                          <span className="scenario-item__label">Rekap {index + 1}</span>
                          <button
                            className="scenario-item__delete"
                            type="button"
                            onClick={() => handleDeleteScenario(item.id)}
                          >
                            Hapus
                          </button>
                        </div>
                        <textarea
                          className="scenario-item__textarea"
                          rows={3}
                          placeholder="Contoh: Kami bertengkar kecil di ruang tamu lalu Kana masuk ke kamar."
                          value={item.text}
                          onChange={handleScenarioChange(item.id)}
                        />
                      </div>
                    ))
                  )}
                </div>
              </>
            )}
          </div>

          {/* Footer */}
          <div className="scenario-modal__footer">
            <span className="scenario-modal__footer-note">
              {activeTab === 'director'
                ? '💡 Tip: Klik tombol ⚡ di sebelah kotak chat kapan saja agar AI memainkan adegan solo sesuai Naskah Sutradara.'
                : 'Rekap & Naskah Sutradara disimpan per sesi percakapan.'}
            </span>
            <div className="scenario-modal__actions">
              <button className="scenario-modal__btn scenario-modal__btn--ghost" type="button" onClick={onClose}>
                Batal
              </button>
              <button
                className="scenario-modal__btn scenario-modal__btn--primary"
                type="button"
                onClick={handleSave}
                disabled={saving}
              >
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
