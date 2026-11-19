import { useState, useEffect, useMemo } from 'react';
import './ApiSettingsModal.css';

const initialModels = [
  { id: 'gemini-3.8-flash', label: 'gemini-3.8-flash (🔥 Generasi Terkini & Super Cepat)' },
  { id: 'gemini-3.7-flash', label: 'gemini-3.7-flash (🌟 Sangat Cerdas & Responsif)' },
  { id: 'gemini-3.5-flash', label: 'gemini-3.5-flash (💡 Seimbang & Cepat)' },
  { id: 'gemini-3.1-pro-preview', label: 'gemini-3.1-pro-preview (👑 Flagship Canggih)' },
  { id: 'gemini-2.5-flash', label: 'gemini-2.5-flash (⚡ Hemat Biaya / Flex Tier)' },
  { id: 'gemini-2.5-pro', label: 'gemini-2.5-pro (🧠 Penalaran Logika)' },
];

const DEFAULT_NINEROUTER_COMBOS = [
  'gemini-3-pro-plus',
  'gemini-2.5-pro',
  'gemini-2.5-flash',
  'claude-3-7-sonnet',
  'claude-3-5-sonnet',
  'deepseek-r1'
];

const createDefaultProxy = (overrides = {}) => ({
  id: overrides.id || `proxy-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  name: overrides.name ?? 'Proxy Utama',
  url: overrides.url ?? 'https://api.openai.com/v1',
  apiKey: overrides.apiKey ?? '',
  model: overrides.model ?? '',
  fetchedModels: Array.isArray(overrides.fetchedModels) ? overrides.fetchedModels : [],
});

export default function ApiSettingsModal({ isOpen, onClose }) {
  const [activePage, setActivePage] = useState('ai');
  const [apiKey, setApiKey] = useState('');
  const [models, setModels] = useState(initialModels);
  const [activeModelId, setActiveModelId] = useState(initialModels[0].id);
  const [newModelId, setNewModelId] = useState('');
  const [temperature, setTemperature] = useState(0.8);
  const [topP, setTopP] = useState(0.95);
  const [topK, setTopK] = useState(40);
  const [maxTokens, setMaxTokens] = useState(8192);
  const [historyLimit, setHistoryLimit] = useState(14);
  const [thinkingEnabled, setThinkingEnabled] = useState(true);
  const [thinkingLevel, setThinkingLevel] = useState('high');

  // AI Engine selector ('universal_proxy', '9router', 'api')
  const [aiEngine, setAiEngine] = useState('universal_proxy');

  // Universal OpenAI-Compatible Multi-Proxy Settings
  const [universalProxies, setUniversalProxies] = useState([
    createDefaultProxy({
      id: 'proxy-default-1',
      name: 'Gemini Cookie VPS',
      url: 'http://127.0.0.1:8083/v1',
      apiKey: '',
      model: 'gemini-3.8-flash',
      fetchedModels: [],
    }),
  ]);
  const [activeUniversalProxyId, setActiveUniversalProxyId] = useState('proxy-default-1');
  const [showProxyApiKey, setShowProxyApiKey] = useState(false);
  const [isFetchingProxyModels, setIsFetchingProxyModels] = useState(false);
  const [proxyModelsFeedback, setProxyModelsFeedback] = useState(null);
  const [proxyModelSearch, setProxyModelSearch] = useState('');
  const [isTestingProxy, setIsTestingProxy] = useState(false);
  const [proxyTestFeedback, setProxyTestFeedback] = useState(null);

  // 9Router Settings
  const [ninerouterUrl, setNinerouterUrl] = useState('https://supernova-inovategames.me/v1');
  const [ninerouterApiKey, setNinerouterApiKey] = useState('');
  const [ninerouterModel, setNinerouterModel] = useState('gemini-3-pro-plus');
  const [ninerouterCombos, setNinerouterCombos] = useState(DEFAULT_NINEROUTER_COMBOS);
  const [newComboInput, setNewComboInput] = useState('');

  // Official Gemini / Vertex AI Settings
  const [geminiProvider, setGeminiProvider] = useState('studio'); // 'studio' | 'vertex'
  const [vertexAuthMode, setVertexAuthMode] = useState('apikey'); // 'apikey' | 'service_account'
  const [vertexApiKey, setVertexApiKey] = useState('');
  const [vertexProjectId, setVertexProjectId] = useState('');
  const [vertexLocation, setVertexLocation] = useState('us-central1');
  const [vertexServiceTier, setVertexServiceTier] = useState('flex'); // 'flex' | 'standard'
  const [vertexCredentials, setVertexCredentials] = useState('');
  const [isTestingGemini, setIsTestingGemini] = useState(false);
  const [geminiTestFeedback, setGeminiTestFeedback] = useState(null);

  // Active proxy helper
  const activeProxy = useMemo(() => {
    return universalProxies.find((p) => p.id === activeUniversalProxyId) || universalProxies[0];
  }, [universalProxies, activeUniversalProxyId]);

  const filteredDropdownModels = useMemo(() => {
    const list = Array.isArray(activeProxy?.fetchedModels) ? activeProxy.fetchedModels : [];
    const q = proxyModelSearch.trim().toLowerCase();
    if (!q) return list;
    return list.filter((m) => m.toLowerCase().includes(q));
  }, [activeProxy?.fetchedModels, proxyModelSearch]);

  // Load settings from localStorage
  useEffect(() => {
    try {
      const saved = localStorage.getItem('apiSettings');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.apiKey !== undefined) setApiKey(parsed.apiKey);
        if (parsed.models) {
          let updatedModels = [...parsed.models];
          for (const m of initialModels) {
            if (!updatedModels.some((existing) => existing.id === m.id)) {
              updatedModels.push(m);
            }
          }
          setModels(updatedModels);
        }
        if (parsed.activeModelId) {
          if (parsed.activeModelId.toLowerCase().includes('gemma')) {
            setActiveModelId('gemini-3.8-flash');
          } else {
            setActiveModelId(parsed.activeModelId);
          }
        }
        if (parsed.temperature !== undefined) setTemperature(parsed.temperature);
        if (parsed.topP !== undefined) setTopP(parsed.topP);
        if (parsed.topK !== undefined) setTopK(parsed.topK);
        if (parsed.maxTokens !== undefined) {
          setMaxTokens(parsed.maxTokens <= 2048 ? 8192 : parsed.maxTokens);
        }
        if (parsed.historyLimit !== undefined) setHistoryLimit(parsed.historyLimit);
        if (parsed.thinkingEnabled !== undefined) setThinkingEnabled(parsed.thinkingEnabled);
        if (parsed.thinkingLevel) setThinkingLevel(parsed.thinkingLevel);

        // Migrate legacy engine ids cleanly
        if (parsed.aiEngine) {
          if (parsed.aiEngine === 'copilot' || parsed.aiEngine === 'gravity') {
            setAiEngine('9router');
          } else if (
            parsed.aiEngine === 'gemini_cookie' ||
            parsed.aiEngine === 'gemini_web2api' ||
            parsed.aiEngine === 'universal' ||
            parsed.aiEngine === 'puter' ||
            parsed.aiEngine === 'proxy'
          ) {
            setAiEngine('universal_proxy');
          } else {
            setAiEngine(parsed.aiEngine);
          }
        }

        // Load or migrate Universal OpenAI Proxies
        if (Array.isArray(parsed.universalProxies) && parsed.universalProxies.length > 0) {
          setUniversalProxies(parsed.universalProxies);
          setActiveUniversalProxyId(parsed.activeUniversalProxyId || parsed.universalProxies[0].id);
        } else if (parsed.geminiWeb2ApiUrl || parsed.geminiWeb2ApiKey || parsed.geminiWeb2ApiModel) {
          const migrated = createDefaultProxy({
            id: 'proxy-migrated-1',
            name: 'Gemini Cookie VPS',
            url: parsed.geminiWeb2ApiUrl || 'http://127.0.0.1:8083/v1',
            apiKey: parsed.geminiWeb2ApiKey || '',
            model: parsed.geminiWeb2ApiModel || 'gemini-3.8-flash',
            fetchedModels: Array.isArray(parsed.geminiWeb2ApiCombos) ? parsed.geminiWeb2ApiCombos : [],
          });
          setUniversalProxies([migrated]);
          setActiveUniversalProxyId(migrated.id);
        }

        // 9Router settings
        if (parsed.ninerouterUrl !== undefined) setNinerouterUrl(parsed.ninerouterUrl);
        if (parsed.ninerouterApiKey !== undefined) setNinerouterApiKey(parsed.ninerouterApiKey);
        if (parsed.ninerouterModel !== undefined) setNinerouterModel(parsed.ninerouterModel);
        if (parsed.ninerouterCombos && Array.isArray(parsed.ninerouterCombos) && parsed.ninerouterCombos.length > 0) {
          setNinerouterCombos(parsed.ninerouterCombos);
        }

        // Official Gemini / Vertex AI settings
        if (parsed.geminiProvider) setGeminiProvider(parsed.geminiProvider);
        if (parsed.vertexAuthMode) {
          setVertexAuthMode(parsed.vertexAuthMode);
        } else if (parsed.vertexProjectId || parsed.vertexCredentials) {
          setVertexAuthMode('service_account');
        }
        if (parsed.vertexApiKey !== undefined) setVertexApiKey(parsed.vertexApiKey);
        if (parsed.vertexProjectId !== undefined) setVertexProjectId(parsed.vertexProjectId);
        if (parsed.vertexLocation !== undefined) setVertexLocation(parsed.vertexLocation);
        if (parsed.vertexServiceTier !== undefined) setVertexServiceTier(parsed.vertexServiceTier);
        if (parsed.vertexCredentials !== undefined) setVertexCredentials(parsed.vertexCredentials);
      }
    } catch (e) {
      console.error('Error loading settings', e);
    }
  }, []);

  // ==========================================
  // UNIVERSAL OPENAI PROXY HANDLERS
  // ==========================================
  const updateActiveProxyField = (field, value) => {
    setUniversalProxies((prev) =>
      prev.map((p) => (p.id === activeProxy.id ? { ...p, [field]: value } : p))
    );
  };

  const handleAddProxy = () => {
    const newProxy = createDefaultProxy({
      name: `Proxy #${universalProxies.length + 1}`,
      url: '',
      apiKey: '',
      model: '',
      fetchedModels: [],
    });
    setUniversalProxies((prev) => [...prev, newProxy]);
    setActiveUniversalProxyId(newProxy.id);
    setProxyModelsFeedback(null);
    setProxyTestFeedback(null);
    setProxyModelSearch('');
  };

  const handleSelectProxy = (proxyId) => {
    setActiveUniversalProxyId(proxyId);
    setProxyModelsFeedback(null);
    setProxyTestFeedback(null);
    setProxyModelSearch('');
  };

  const handleDeleteProxy = (proxyId, e) => {
    if (e) e.stopPropagation();
    if (universalProxies.length <= 1) return;
    const updated = universalProxies.filter((p) => p.id !== proxyId);
    setUniversalProxies(updated);
    if (activeUniversalProxyId === proxyId) {
      setActiveUniversalProxyId(updated[0].id);
      setProxyModelsFeedback(null);
      setProxyTestFeedback(null);
      setProxyModelSearch('');
    }
  };

  const handleFetchProxyModels = async () => {
    if (!activeProxy?.url?.trim()) {
      setProxyModelsFeedback({ success: false, message: 'Masukkan Proxy URL terlebih dahulu sebelum klik Get Model.' });
      return;
    }
    setIsFetchingProxyModels(true);
    setProxyModelsFeedback(null);
    try {
      const res = await fetch('/api/proxy/models', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: activeProxy.url.trim(),
          apiKey: activeProxy.apiKey || '',
        }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.models) && data.models.length > 0) {
        setUniversalProxies((prev) =>
          prev.map((p) => {
            if (p.id !== activeProxy.id) return p;
            const nextModel = p.model?.trim() ? p.model : data.models[0];
            return { ...p, fetchedModels: data.models, model: nextModel };
          })
        );
        setProxyModelSearch('');
        setProxyModelsFeedback({
          success: true,
          message: `Berhasil mengambil ${data.models.length} model dari proxy. Pilih model lewat dropdown di bawah!`,
        });
      } else {
        setProxyModelsFeedback({
          success: false,
          message: data.error || 'Daftar model kosong dari server proxy.',
        });
      }
    } catch (err) {
      setProxyModelsFeedback({
        success: false,
        message: `Gagal mengambil model: ${err.message}`,
      });
    } finally {
      setIsFetchingProxyModels(false);
    }
  };

  const handleTestProxyConnection = async () => {
    if (!activeProxy?.url?.trim()) {
      setProxyTestFeedback({ success: false, response: 'Proxy URL belum diisi.' });
      return;
    }
    if (!activeProxy?.model?.trim()) {
      setProxyTestFeedback({ success: false, response: 'Model belum dipilih atau diketik.' });
      return;
    }
    setIsTestingProxy(true);
    setProxyTestFeedback(null);
    try {
      const res = await fetch('/api/proxy/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: activeProxy.url.trim(),
          apiKey: activeProxy.apiKey || '',
          model: activeProxy.model.trim(),
        }),
      });
      const data = await res.json();
      setProxyTestFeedback(data);
    } catch (err) {
      setProxyTestFeedback({ success: false, response: `Gagal terhubung: ${err.message}` });
    } finally {
      setIsTestingProxy(false);
    }
  };

  // ==========================================
  // 9ROUTER COMBO HANDLERS
  // ==========================================
  const handleAddNinerouterCombo = (e) => {
    if (e) e.preventDefault();
    const trimmed = newComboInput.trim();
    if (!trimmed) return;
    if (!ninerouterCombos.includes(trimmed)) {
      setNinerouterCombos([...ninerouterCombos, trimmed]);
    }
    setNinerouterModel(trimmed);
    setNewComboInput('');
  };

  const handleDeleteNinerouterCombo = (comboToDelete, e) => {
    if (e) e.stopPropagation();
    const updated = ninerouterCombos.filter((c) => c !== comboToDelete);
    setNinerouterCombos(updated);
    if (ninerouterModel === comboToDelete) {
      setNinerouterModel(updated[0] || '');
    }
  };

  const handleSelectNinerouterCombo = (combo) => {
    setNinerouterModel(combo);
  };

  // ==========================================
  // OFFICIAL GEMINI / VERTEX HANDLERS
  // ==========================================
  const handleVertexCredentialsChange = (val) => {
    setVertexCredentials(val);
    const trimmed = val.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (parsed.project_id && !vertexProjectId) {
          setVertexProjectId(parsed.project_id);
        }
      } catch (_) {}
    }
  };

  const handleTestGeminiConnection = async () => {
    setIsTestingGemini(true);
    setGeminiTestFeedback(null);
    try {
      const res = await fetch('/api/gemini/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          apiSettings: {
            geminiProvider,
            apiKey,
            vertexAuthMode,
            vertexApiKey,
            vertexProjectId,
            vertexLocation,
            vertexServiceTier,
            vertexCredentials,
            activeModelId,
          },
        }),
      });
      const data = await res.json();
      setGeminiTestFeedback({
        success: data.success,
        message: data.message || (data.success ? 'Koneksi berhasil!' : 'Koneksi gagal.'),
        sampleResponse: data.sampleResponse,
        latency: data.latency,
      });
    } catch (err) {
      setGeminiTestFeedback({
        success: false,
        message: `Gagal menghubungi server: ${err.message}`,
      });
    } finally {
      setIsTestingGemini(false);
    }
  };

  const handleAddModel = () => {
    const trimmed = newModelId.trim();
    if (!trimmed) return;
    if (models.some((item) => item.id === trimmed)) {
      setNewModelId('');
      return;
    }
    setModels((prev) => [...prev, { id: trimmed, label: trimmed }]);
    setNewModelId('');
  };

  const handleDeleteModel = (id) => {
    setModels((prev) => prev.filter((item) => item.id !== id));
    if (activeModelId === id && models.length > 1) {
      const nextModel = models.find((item) => item.id !== id);
      if (nextModel) setActiveModelId(nextModel.id);
    }
  };

  const handleSave = () => {
    const settings = {
      apiKey,
      models,
      activeModelId,
      temperature,
      topP,
      topK,
      maxTokens,
      historyLimit,
      thinkingEnabled,
      thinkingLevel,
      aiEngine,
      universalProxies,
      activeUniversalProxyId: activeProxy?.id || activeUniversalProxyId,
      proxyName: activeProxy?.name || '',
      proxyUrl: activeProxy?.url || '',
      proxyApiKey: activeProxy?.apiKey || '',
      proxyModel: activeProxy?.model || '',
      geminiProvider,
      vertexAuthMode,
      vertexApiKey,
      vertexProjectId,
      vertexLocation,
      vertexServiceTier,
      vertexCredentials,
      ninerouterUrl,
      ninerouterApiKey,
      ninerouterModel,
      ninerouterCombos,
    };
    localStorage.setItem('apiSettings', JSON.stringify(settings));
    onClose();
  };

  const formatHostPreview = (urlStr) => {
    if (!urlStr) return 'URL belum diisi';
    try {
      const u = new URL(urlStr);
      return `${u.host}${u.pathname !== '/' ? u.pathname : ''}`;
    } catch (_) {
      return urlStr;
    }
  };

  return (
    <>
      <div
        className={`api-modal__overlay ${isOpen ? 'api-modal__overlay--visible' : ''}`}
        onClick={onClose}
      />
      <section
        className={`api-modal ${isOpen ? 'api-modal--open' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="api-modal-title"
      >
        <div className="api-modal__panel" onClick={(event) => event.stopPropagation()}>
          {/* HEADER */}
          <div className="api-modal__header">
            <div className="api-modal__header-left">
              <div className="api-modal__header-badge">
                <span>⚡</span>
              </div>
              <div>
                <h2 className="api-modal__title" id="api-modal-title">Pengaturan AI & Model</h2>
                <p className="api-modal__subtitle">Konfigurasi engine provider, multi-proxy OpenAI, dan parameter roleplay</p>
              </div>
            </div>
            <button className="api-modal__close" onClick={onClose} type="button" aria-label="Tutup">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          {/* SEGMENTED TAB BAR */}
          <div className="api-modal__nav-wrapper">
            <div className="api-modal__segmented-control">
              <button
                type="button"
                className={`api-segment-btn ${activePage === 'ai' ? 'api-segment-btn--active' : ''}`}
                onClick={() => setActivePage('ai')}
              >
                <span className="api-segment-icon">🚀</span>
                <span className="api-segment-text">AI Engine</span>
              </button>
              <button
                type="button"
                className={`api-segment-btn ${activePage === 'model' ? 'api-segment-btn--active' : ''}`}
                onClick={() => setActivePage('model')}
              >
                <span className="api-segment-icon">🎛️</span>
                <span className="api-segment-text">Parameter</span>
              </button>
              <button
                type="button"
                className={`api-segment-btn ${activePage === 'thinking' ? 'api-segment-btn--active' : ''}`}
                onClick={() => setActivePage('thinking')}
              >
                <span className="api-segment-icon">🧠</span>
                <span className="api-segment-text">Reasoning</span>
              </button>
            </div>
          </div>

          {/* CONTENT BODY */}
          <div className="api-modal__content">
            {activePage === 'ai' && (
              <div className="api-modal__section">
                {/* Engine Selector Cards (3 Clean Engines) */}
                <div className="api-card-group">
                  <div className="api-group-title">
                    <span>Pilih Provider AI Engine</span>
                  </div>
                  <div className="api-engine-selector-grid">
                    {/* Universal OpenAI-Compatible Proxy Card */}
                    <div
                      className={`api-engine-card ${aiEngine === 'universal_proxy' ? 'api-engine-card--active' : ''}`}
                      onClick={() => setAiEngine('universal_proxy')}
                    >
                      <div className="api-engine-card__header">
                        <span className="api-engine-card__icon">🌐</span>
                        <span className="api-engine-card__tag api-engine-card__tag--hot">OpenAI /v1</span>
                      </div>
                      <div className="api-engine-card__name">Universal Proxy</div>
                      <div className="api-engine-card__desc">Multi-Proxy format standar OpenAI (Nova, VPS, OpenRouter, dll.)</div>
                      <div className="api-engine-card__indicator">
                        <span className={`api-radio-dot ${aiEngine === 'universal_proxy' ? 'api-radio-dot--active' : ''}`} />
                        <span>{aiEngine === 'universal_proxy' ? 'Sedang Aktif' : 'Gunakan'}</span>
                      </div>
                    </div>

                    {/* 9Router Card */}
                    <div
                      className={`api-engine-card ${aiEngine === '9router' ? 'api-engine-card--active' : ''}`}
                      onClick={() => setAiEngine('9router')}
                    >
                      <div className="api-engine-card__header">
                        <span className="api-engine-card__icon">🚀</span>
                        <span className="api-engine-card__tag">Gateway</span>
                      </div>
                      <div className="api-engine-card__name">9Router Gateway</div>
                      <div className="api-engine-card__desc">Multi-Model AI Proxy (Gemini, Claude, DeepSeek)</div>
                      <div className="api-engine-card__indicator">
                        <span className={`api-radio-dot ${aiEngine === '9router' ? 'api-radio-dot--active' : ''}`} />
                        <span>{aiEngine === '9router' ? 'Sedang Aktif' : 'Gunakan'}</span>
                      </div>
                    </div>

                    {/* Official Gemini API Card */}
                    <div
                      className={`api-engine-card ${aiEngine === 'api' ? 'api-engine-card--active' : ''}`}
                      onClick={() => setAiEngine('api')}
                    >
                      <div className="api-engine-card__header">
                        <span className="api-engine-card__icon">🔑</span>
                        <span className="api-engine-card__tag">Official Key</span>
                      </div>
                      <div className="api-engine-card__name">Gemini API</div>
                      <div className="api-engine-card__desc">API Resmi Google AI Studio & GCP Vertex AI</div>
                      <div className="api-engine-card__indicator">
                        <span className={`api-radio-dot ${aiEngine === 'api' ? 'api-radio-dot--active' : ''}`} />
                        <span>{aiEngine === 'api' ? 'Sedang Aktif' : 'Gunakan'}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* UNIVERSAL OPENAI PROXY DETAIL SECTION */}
                {aiEngine === 'universal_proxy' && activeProxy && (
                  <div className="api-subengine-panel">
                    {/* Box 1: Multi-Proxy Switcher */}
                    <div className="api-section-card">
                      <div className="api-section-card__header">
                        <div className="api-section-card__title">
                          <span>🗂️</span> Daftar Proxy ({universalProxies.length})
                        </div>
                        <button
                          type="button"
                          className="web2api-btn-sm web2api-btn-primary"
                          onClick={handleAddProxy}
                        >
                          ＋ Tambah Proxy
                        </button>
                      </div>

                      <div className="proxy-profile-list">
                        {universalProxies.map((proxy) => {
                          const isSelected = proxy.id === activeProxy.id;
                          return (
                            <div
                              key={proxy.id}
                              className={`proxy-profile-card ${isSelected ? 'proxy-profile-card--active' : ''}`}
                              onClick={() => handleSelectProxy(proxy.id)}
                            >
                              <div className="proxy-profile-card__top">
                                <div className="proxy-profile-card__name-wrap">
                                  <span className={`api-radio-dot ${isSelected ? 'api-radio-dot--active' : ''}`} />
                                  <span className="proxy-profile-card__name">{proxy.name || 'Tanpa Nama'}</span>
                                </div>
                                {universalProxies.length > 1 && (
                                  <button
                                    type="button"
                                    className="proxy-profile-card__delete"
                                    title={`Hapus proxy "${proxy.name || 'ini'}"`}
                                    onClick={(e) => handleDeleteProxy(proxy.id, e)}
                                  >
                                    ✕
                                  </button>
                                )}
                              </div>
                              <div className="proxy-profile-card__url" title={proxy.url}>
                                {formatHostPreview(proxy.url)}
                              </div>
                              {proxy.model && (
                                <div className="proxy-profile-card__model" title={proxy.model}>
                                  🤖 {proxy.model}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Box 2: Konfigurasi Proxy Aktif */}
                    <div className="api-section-card">
                      <div className="api-section-card__header">
                        <div className="api-section-card__title">
                          <span>⚙️</span> Konfigurasi: {activeProxy.name || 'Proxy'}
                        </div>
                        <span className="api-section-card__badge">OpenAI Format</span>
                      </div>

                      <div className="api-form-grid">
                        <div className="api-form-field">
                          <label className="api-form-label">
                            <span className="api-label-icon">🏷️</span> Nama Proxy
                          </label>
                          <input
                            type="text"
                            className="api-modal__input"
                            placeholder="Contoh: Nova Proxy, Gemini VPS, OpenRouter..."
                            value={activeProxy.name}
                            onChange={(e) => updateActiveProxyField('name', e.target.value)}
                          />
                        </div>

                        <div className="api-form-field">
                          <label className="api-form-label">
                            <span className="api-label-icon">🔗</span> Proxy URL
                          </label>
                          <input
                            type="text"
                            className="api-modal__input"
                            placeholder="https://nova.com/v1"
                            value={activeProxy.url}
                            onChange={(e) => updateActiveProxyField('url', e.target.value)}
                          />
                          <span className="api-input-hint">
                            Format standar OpenAI (contoh: <code>https://nova.com/v1</code> atau <code>http://ip:8083/v1</code>).
                          </span>
                        </div>
                      </div>

                      <div className="api-form-field" style={{ marginTop: '12px' }}>
                        <label className="api-form-label">
                          <span className="api-label-icon">🔑</span> API Key
                        </label>
                        <div className="web2api-input-with-action">
                          <input
                            type={showProxyApiKey ? 'text' : 'password'}
                            className="api-modal__input"
                            placeholder="sk-... (opsional jika proxy tanpa autentikasi)"
                            value={activeProxy.apiKey}
                            onChange={(e) => updateActiveProxyField('apiKey', e.target.value)}
                            autoComplete="off"
                          />
                          <button
                            type="button"
                            className="web2api-eye-toggle"
                            onClick={() => setShowProxyApiKey(!showProxyApiKey)}
                            title={showProxyApiKey ? 'Sembunyikan' : 'Tampilkan'}
                          >
                            {showProxyApiKey ? '🔒' : '👁️'}
                          </button>
                        </div>
                      </div>

                      {/* Model Field: Manual Input + Get Model + Dropdown */}
                      <div className="api-form-field" style={{ marginTop: '14px', paddingTop: '14px', borderTop: '1px solid rgba(255, 255, 255, 0.07)' }}>
                        <div className="proxy-model-label-row">
                          <label className="api-form-label">
                            <span className="api-label-icon">🤖</span> Model AI
                          </label>
                          {activeProxy.fetchedModels?.length > 0 && (
                            <span className="proxy-model-count-badge">
                              {activeProxy.fetchedModels.length} model tersedia
                            </span>
                          )}
                        </div>

                        {/* Manual input + Get Model button */}
                        <div className="api-input-group">
                          <input
                            type="text"
                            className="api-modal__input api-input-group__input"
                            placeholder="Ketik ID model manual atau klik Get Model..."
                            value={activeProxy.model}
                            onChange={(e) => updateActiveProxyField('model', e.target.value)}
                          />
                          <button
                            type="button"
                            className="api-btn-primary api-input-group__btn"
                            onClick={handleFetchProxyModels}
                            disabled={isFetchingProxyModels || !activeProxy.url?.trim()}
                            title="Ambil daftar model secara otomatis dari endpoint /models proxy ini"
                          >
                            {isFetchingProxyModels ? '⏳ Mengambil...' : '🔄 Get Model'}
                          </button>
                        </div>

                        {/* Feedback from Get Model */}
                        {proxyModelsFeedback && (
                          <div className={`proxy-inline-feedback ${proxyModelsFeedback.success ? 'proxy-inline-feedback--ok' : 'proxy-inline-feedback--err'}`}>
                            {proxyModelsFeedback.success ? '✅ ' : '❌ '}
                            {proxyModelsFeedback.message}
                          </div>
                        )}

                        {/* Dropdown of Fetched Models */}
                        {activeProxy.fetchedModels && activeProxy.fetchedModels.length > 0 && (
                          <div className="proxy-dropdown-wrap">
                            {activeProxy.fetchedModels.length > 15 && (
                              <input
                                type="text"
                                className="api-modal__input proxy-model-filter"
                                placeholder={`🔍 Filter ${activeProxy.fetchedModels.length} model...`}
                                value={proxyModelSearch}
                                onChange={(e) => setProxyModelSearch(e.target.value)}
                              />
                            )}
                            <select
                              className="api-modal__input api-select-dropdown"
                              value={activeProxy.fetchedModels.includes(activeProxy.model) ? activeProxy.model : '__custom__'}
                              onChange={(e) => {
                                if (e.target.value !== '__custom__') {
                                  updateActiveProxyField('model', e.target.value);
                                }
                              }}
                            >
                              {!activeProxy.fetchedModels.includes(activeProxy.model) && (
                                <option value="__custom__">
                                  {activeProxy.model ? `Manual: ${activeProxy.model}` : '-- Pilih model dari daftar --'}
                                </option>
                              )}
                              {filteredDropdownModels.map((modelId) => (
                                <option key={modelId} value={modelId}>
                                  {modelId}
                                </option>
                              ))}
                            </select>
                            <span className="api-input-hint">
                              Pilih model dari dropdown di atas atau tetap ketik langsung di kolom manual.
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Quick Test Connection */}
                      <div className="api-test-connection-section" style={{ marginTop: '14px' }}>
                        <button
                          type="button"
                          className="api-btn-test-action"
                          onClick={handleTestProxyConnection}
                          disabled={isTestingProxy || !activeProxy.url?.trim() || !activeProxy.model?.trim()}
                        >
                          {isTestingProxy ? (
                            <>
                              <span className="api-btn-spinner" />
                              <span>Menguji Respon {activeProxy.name || 'Proxy'}...</span>
                            </>
                          ) : (
                            <>
                              <span>⚡</span>
                              <span>Tes Koneksi & Respon Model</span>
                            </>
                          )}
                        </button>

                        {proxyTestFeedback && (
                          <div className={`api-test-feedback-box ${proxyTestFeedback.success ? 'api-test-feedback-box--success' : 'api-test-feedback-box--error'}`}>
                            <div className="api-test-feedback-header">
                              <span className="api-test-feedback-icon">{proxyTestFeedback.success ? '✅' : '❌'}</span>
                              <span className="api-test-feedback-title">
                                {proxyTestFeedback.success ? 'Koneksi Proxy Berhasil!' : 'Gagal Terhubung ke Proxy'}
                              </span>
                              {proxyTestFeedback.latency && (
                                <span className="api-test-feedback-latency">{proxyTestFeedback.latency} ms</span>
                              )}
                            </div>
                            <p className="api-test-feedback-msg">{proxyTestFeedback.response}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 9ROUTER DETAIL SECTION */}
                {aiEngine === '9router' && (
                  <div className="api-subengine-panel">
                    <div className="api-section-card">
                      <div className="api-section-card__header">
                        <div className="api-section-card__title">
                          <span>🌐</span> Koneksi Endpoint 9Router
                        </div>
                        <span className="api-section-card__badge">Gateway API</span>
                      </div>

                      <div className="api-form-grid">
                        <div className="api-form-field">
                          <label className="api-form-label">
                            <span className="api-label-icon">🔗</span> URL Endpoint
                          </label>
                          <input
                            type="text"
                            className="api-modal__input"
                            placeholder="https://supernova-inovategames.me/v1"
                            value={ninerouterUrl}
                            onChange={(e) => setNinerouterUrl(e.target.value)}
                          />
                          <span className="api-input-hint">URL endpoint gateway 9Router kompatibel format OpenAI /v1.</span>
                        </div>

                        <div className="api-form-field">
                          <label className="api-form-label">
                            <span className="api-label-icon">🔑</span> API Key 9Router
                          </label>
                          <input
                            type="password"
                            className="api-modal__input"
                            placeholder="Masukkan API key 9Router (opsional jika endpoint publik)"
                            value={ninerouterApiKey}
                            onChange={(e) => setNinerouterApiKey(e.target.value)}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="api-section-card">
                      <div className="api-section-card__header">
                        <div className="api-section-card__title">
                          <span>⚡</span> Model / Combo Pilihan
                        </div>
                        {ninerouterModel && (
                          <span className="api-active-model-pill">
                            <span className="api-pulse-dot" />
                            Aktif: <strong>{ninerouterModel}</strong>
                          </span>
                        )}
                      </div>

                      <div className="api-form-field">
                        <label className="api-form-label">Model yang Sedang Digunakan</label>
                        <div className="api-model-active-bar">
                          <span className="api-model-active-icon">🤖</span>
                          <input
                            type="text"
                            className="api-modal__input api-model-input-highlight"
                            placeholder="Pilih dari daftar combo di bawah atau ketik manual..."
                            value={ninerouterModel}
                            onChange={(e) => setNinerouterModel(e.target.value)}
                          />
                        </div>
                      </div>

                      <div className="api-form-field" style={{ marginTop: '14px' }}>
                        <label className="api-form-label">Tambah Pilihan Combo Baru</label>
                        <div className="api-input-group">
                          <input
                            type="text"
                            className="api-modal__input api-input-group__input"
                            placeholder="Ketik nama combo (contoh: gemini-3-pro-plus, claude-3-7-sonnet)"
                            value={newComboInput}
                            onChange={(e) => setNewComboInput(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleAddNinerouterCombo();
                              }
                            }}
                          />
                          <button
                            type="button"
                            className="api-btn-primary api-input-group__btn"
                            disabled={!newComboInput.trim()}
                            onClick={handleAddNinerouterCombo}
                          >
                            ＋ Tambah
                          </button>
                        </div>
                      </div>

                      <div className="api-combos-container">
                        <div className="api-combos-header">
                          <span className="api-combos-label">Daftar Pilihan Cepat ({ninerouterCombos.length})</span>
                          <span className="api-combos-hint">Klik kartu untuk langsung mengaktifkan combo</span>
                        </div>
                        {ninerouterCombos.length === 0 ? (
                          <div className="ninerouter-empty">
                            <p>Belum ada combo di daftar. Tambahkan nama combo di atas.</p>
                          </div>
                        ) : (
                          <div className="api-combos-grid">
                            {ninerouterCombos.map((combo) => {
                              const isSelected = ninerouterModel === combo;
                              return (
                                <div
                                  key={combo}
                                  className={`api-combo-item ${isSelected ? 'api-combo-item--selected' : ''}`}
                                  onClick={() => handleSelectNinerouterCombo(combo)}
                                >
                                  <div className="api-combo-item__main">
                                    <span className="api-combo-item__icon">{isSelected ? '⚡' : '🔮'}</span>
                                    <span className="api-combo-item__name" title={combo}>{combo}</span>
                                  </div>
                                  <div className="api-combo-item__right">
                                    {isSelected && <span className="api-combo-item__badge">Aktif</span>}
                                    <button
                                      type="button"
                                      className="api-combo-item__delete-btn"
                                      title={`Hapus combo "${combo}"`}
                                      onClick={(e) => handleDeleteNinerouterCombo(combo, e)}
                                    >
                                      ✕
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* OFFICIAL GEMINI / VERTEX AI DETAIL SECTION */}
                {aiEngine === 'api' && (
                  <div className="api-subengine-panel">
                    <div className="api-section-card">
                      <div className="api-section-card__header">
                        <div className="api-section-card__title">
                          <span>✨</span> Google GenAI Engine (Official & GCP Vertex AI)
                        </div>
                        <span className="api-section-card__badge">
                          {geminiProvider === 'vertex' ? 'GCP Vertex AI' : 'AI Studio'}
                        </span>
                      </div>

                      <div className="api-provider-segmented-control">
                        <button
                          type="button"
                          className={`api-segmented-btn ${geminiProvider === 'studio' ? 'api-segmented-btn--active' : ''}`}
                          onClick={() => {
                            setGeminiProvider('studio');
                            setGeminiTestFeedback(null);
                          }}
                        >
                          <span className="api-segmented-icon">🔑</span>
                          <span className="api-segmented-text">
                            <strong>Google AI Studio</strong>
                            <small>API Key Mandiri (AIzaSy...)</small>
                          </span>
                        </button>

                        <button
                          type="button"
                          className={`api-segmented-btn ${geminiProvider === 'vertex' ? 'api-segmented-btn--active' : ''}`}
                          onClick={() => {
                            setGeminiProvider('vertex');
                            setGeminiTestFeedback(null);
                          }}
                        >
                          <span className="api-segmented-icon">☁️</span>
                          <span className="api-segmented-text">
                            <strong>GCP Vertex AI</strong>
                            <small>Saldo / Kredit Google Cloud</small>
                          </span>
                        </button>
                      </div>

                      {geminiProvider === 'studio' && (
                        <div className="api-form-field" style={{ marginTop: '8px' }}>
                          <label className="api-form-label" htmlFor="api-key-input">Gemini API Key</label>
                          <input
                            id="api-key-input"
                            className="api-modal__input"
                            type="password"
                            placeholder="Masukkan API key Google AI Studio kamu (AIzaSy...)"
                            value={apiKey}
                            onChange={(event) => setApiKey(event.target.value)}
                          />
                          <span className="api-input-hint">
                            Dapatkan kunci gratis dari <a href="https://aistudio.google.com/" target="_blank" rel="noreferrer" style={{ color: '#a78bfa', textDecoration: 'underline' }}>Google AI Studio</a>. Disimpan aman secara lokal di browser.
                          </span>
                        </div>
                      )}

                      {geminiProvider === 'vertex' && (
                        <div className="api-vertex-form" style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                          <div className="api-info-box api-info-box--vertex">
                            <span className="api-info-box__icon">💡</span>
                            <div className="api-info-box__content">
                              <strong>Kredit & Saldo Google Cloud:</strong>
                              <p>Pemanggilan model via Vertex AI akan memotong kuota saldo/kredit GCP pada Billing Account proyek Anda. Pastikan <code>Vertex AI API</code> aktif di GCP Console.</p>
                            </div>
                          </div>

                          <div className="api-form-field">
                            <label className="api-form-label">
                              <span className="api-label-icon">🔐</span> Metode Autentikasi GCP Vertex AI
                            </label>
                            <div className="api-provider-segmented-control">
                              <button
                                type="button"
                                className={`api-segmented-btn ${vertexAuthMode === 'apikey' ? 'api-segmented-btn--active' : ''}`}
                                onClick={() => {
                                  setVertexAuthMode('apikey');
                                  setGeminiTestFeedback(null);
                                }}
                              >
                                <span className="api-segmented-icon">🔑</span>
                                <span className="api-segmented-text">
                                  <strong>Vertex API Key (Simpel)</strong>
                                  <small>Tanpa Project ID & JSON Key</small>
                                </span>
                              </button>

                              <button
                                type="button"
                                className={`api-segmented-btn ${vertexAuthMode === 'service_account' ? 'api-segmented-btn--active' : ''}`}
                                onClick={() => {
                                  setVertexAuthMode('service_account');
                                  setGeminiTestFeedback(null);
                                }}
                              >
                                <span className="api-segmented-icon">📜</span>
                                <span className="api-segmented-text">
                                  <strong>Service Account / ADC</strong>
                                  <small>JSON Key & Pilih Region</small>
                                </span>
                              </button>
                            </div>
                          </div>

                          {vertexAuthMode === 'apikey' && (
                            <div className="api-form-field">
                              <label className="api-form-label" htmlFor="vertex-api-key-input">
                                <span className="api-label-icon">🔑</span> GCP Vertex AI API Key
                              </label>
                              <input
                                id="vertex-api-key-input"
                                className="api-modal__input"
                                type="password"
                                placeholder="Masukkan API Key dari GCP Console..."
                                value={vertexApiKey}
                                onChange={(e) => setVertexApiKey(e.target.value)}
                              />
                            </div>
                          )}

                          {vertexAuthMode === 'service_account' && (
                            <div className="api-form-grid">
                              <div className="api-form-field">
                                <label className="api-form-label">
                                  <span className="api-label-icon">🆔</span> Project ID GCP
                                </label>
                                <input
                                  className="api-modal__input"
                                  type="text"
                                  placeholder="misal: my-chatbot-project-12345"
                                  value={vertexProjectId}
                                  onChange={(e) => setVertexProjectId(e.target.value)}
                                />
                              </div>

                              <div className="api-form-field">
                                <label className="api-form-label">
                                  <span className="api-label-icon">🌐</span> Region / Location
                                </label>
                                <select
                                  className="api-modal__input api-select-dropdown"
                                  value={vertexLocation}
                                  onChange={(e) => setVertexLocation(e.target.value)}
                                >
                                  <option value="global">global (🌍 Rekomendasi Google)</option>
                                  <option value="us-central1">us-central1 (Iowa)</option>
                                  <option value="asia-southeast1">asia-southeast1 (Singapura)</option>
                                  <option value="asia-east1">asia-east1 (Taiwan)</option>
                                  <option value="us-east4">us-east4 (Virginia)</option>
                                  <option value="europe-west1">europe-west1 (Belgia)</option>
                                </select>
                              </div>
                            </div>
                          )}

                          <div className="api-form-field">
                            <label className="api-form-label">
                              <span className="api-label-icon">💰</span> Service Tier
                            </label>
                            <select
                              className="api-modal__input api-select-dropdown"
                              value={vertexServiceTier}
                              onChange={(e) => setVertexServiceTier(e.target.value)}
                            >
                              <option value="flex">⚡ Flex Tier (Hemat ~50%)</option>
                              <option value="standard">Standard Tier</option>
                            </select>
                          </div>

                          {vertexAuthMode === 'service_account' && (
                            <div className="api-form-field">
                              <label className="api-form-label">
                                <span className="api-label-icon">📜</span> Service Account JSON Key
                              </label>
                              <textarea
                                className="api-modal__input api-textarea-code"
                                rows={4}
                                placeholder="Paste isi file service_account.json atau path file lokal di server..."
                                value={vertexCredentials}
                                onChange={(e) => handleVertexCredentialsChange(e.target.value)}
                              />
                            </div>
                          )}
                        </div>
                      )}

                      <div className="api-test-connection-section" style={{ marginTop: '10px' }}>
                        <button
                          type="button"
                          className="api-btn-test-action"
                          disabled={isTestingGemini}
                          onClick={handleTestGeminiConnection}
                        >
                          {isTestingGemini ? (
                            <>
                              <span className="api-btn-spinner" />
                              <span>Menguji Koneksi {geminiProvider === 'vertex' ? 'Vertex AI' : 'AI Studio'}...</span>
                            </>
                          ) : (
                            <>
                              <span>⚡</span>
                              <span>Test Koneksi {geminiProvider === 'vertex' ? 'Vertex AI (GCP)' : 'Google AI Studio'}</span>
                            </>
                          )}
                        </button>

                        {geminiTestFeedback && (
                          <div className={`api-test-feedback-box ${geminiTestFeedback.success ? 'api-test-feedback-box--success' : 'api-test-feedback-box--error'}`}>
                            <div className="api-test-feedback-header">
                              <span className="api-test-feedback-icon">{geminiTestFeedback.success ? '✅' : '❌'}</span>
                              <span className="api-test-feedback-title">
                                {geminiTestFeedback.success ? 'Koneksi Berhasil!' : 'Koneksi Gagal'}
                              </span>
                              {geminiTestFeedback.latency && (
                                <span className="api-test-feedback-latency">{geminiTestFeedback.latency} ms</span>
                              )}
                            </div>
                            <p className="api-test-feedback-msg">{geminiTestFeedback.message}</p>
                            {geminiTestFeedback.sampleResponse && (
                              <div className="api-test-feedback-sample">
                                <em>Respon Model:</em> "{geminiTestFeedback.sampleResponse}"
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <div className="api-form-field" style={{ marginTop: '18px', borderTop: '1px solid rgba(255, 255, 255, 0.07)', paddingTop: '16px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                          <label className="api-form-label">
                            <span className="api-label-icon">🤖</span> Model yang Aktif Digunakan
                          </label>
                          <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                            Model Aktif: <strong style={{ color: '#a78bfa' }}>{activeModelId}</strong>
                          </span>
                        </div>
                        <div className="api-modal__models">
                          {models.map((model) => (
                            <div
                              key={model.id}
                              className={`api-model ${activeModelId === model.id ? 'api-model--active' : ''}`}
                            >
                              <button
                                className="api-model__select"
                                type="button"
                                onClick={() => setActiveModelId(model.id)}
                              >
                                <span className="api-model__radio" />
                                <span className="api-model__name">{model.label}</span>
                              </button>
                              <button
                                className="api-model__delete"
                                type="button"
                                onClick={() => handleDeleteModel(model.id)}
                                aria-label={`Hapus model ${model.label}`}
                              >
                                Hapus
                              </button>
                            </div>
                          ))}
                        </div>

                        <div className="api-input-group" style={{ marginTop: '12px' }}>
                          <input
                            className="api-modal__input api-input-group__input"
                            type="text"
                            placeholder="Tambah model baru, contoh: gemini-2.5-pro"
                            value={newModelId}
                            onChange={(event) => setNewModelId(event.target.value)}
                          />
                          <button className="api-btn-primary api-input-group__btn" type="button" onClick={handleAddModel}>
                            ＋ Tambah
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* TAB 2: PARAMETER MODEL */}
            {activePage === 'model' && (
              <div className="api-section-card">
                <div className="api-section-card__header">
                  <div className="api-section-card__title">
                    <span>🎛️</span> Parameter Generasi AI
                  </div>
                  <span className="api-section-card__badge">Tuning Parameter</span>
                </div>

                <div className="api-params-list">
                  <div className="api-param-row">
                    <div className="api-param-info">
                      <div className="api-param-title-wrap">
                        <span className="api-param-name">🌡️ Temperature (Kreativitas)</span>
                        <span className="api-param-badge">{temperature}</span>
                      </div>
                      <p className="api-param-desc">Mengatur tingkat variasi & imajinasi respon (0 = fokus/kaku, 0.8 = ideal roleplay, 1.5+ = sangat kreatif).</p>
                    </div>
                    <div className="api-slider-wrapper">
                      <input
                        className="api-custom-slider"
                        type="range"
                        min="0"
                        max="2"
                        step="0.05"
                        value={temperature}
                        onChange={(event) => setTemperature(parseFloat(event.target.value))}
                      />
                      <div className="api-slider-labels">
                        <span>Fokus (0.0)</span>
                        <span>Seimbang (0.8)</span>
                        <span>Kreatif (2.0)</span>
                      </div>
                    </div>
                  </div>

                  <div className="api-param-row">
                    <div className="api-param-info">
                      <div className="api-param-title-wrap">
                        <span className="api-param-name">🎯 Top P (Nucleus Sampling)</span>
                        <span className="api-param-badge">{topP}</span>
                      </div>
                      <p className="api-param-desc">Membatasi pemilihan kata hanya pada kelompok kata dengan probabilitas kumulatif tertinggi.</p>
                    </div>
                    <div className="api-slider-wrapper">
                      <input
                        className="api-custom-slider"
                        type="range"
                        min="0.05"
                        max="1"
                        step="0.05"
                        value={topP}
                        onChange={(event) => setTopP(parseFloat(event.target.value))}
                      />
                    </div>
                  </div>

                  <div className="api-param-row">
                    <div className="api-param-info">
                      <div className="api-param-title-wrap">
                        <span className="api-param-name">🎲 Top K</span>
                        <span className="api-param-badge">{topK}</span>
                      </div>
                      <p className="api-param-desc">Jumlah kandidat kata teratas yang dipertimbangkan di setiap langkah generasi kata.</p>
                    </div>
                    <div className="api-slider-wrapper">
                      <input
                        className="api-custom-slider"
                        type="range"
                        min="1"
                        max="100"
                        step="1"
                        value={topK}
                        onChange={(event) => setTopK(parseInt(event.target.value, 10))}
                      />
                    </div>
                  </div>

                  <div className="api-param-row">
                    <div className="api-param-info">
                      <div className="api-param-title-wrap">
                        <span className="api-param-name">📏 Max Output Tokens</span>
                        <span className="api-param-badge">{maxTokens} tokens</span>
                      </div>
                      <p className="api-param-desc">Batas panjang karakter respon maksimum yang dapat dihasilkan oleh model AI.</p>
                    </div>
                    <div className="api-slider-wrapper">
                      <input
                        className="api-custom-slider"
                        type="range"
                        min="512"
                        max="16384"
                        step="256"
                        value={maxTokens}
                        onChange={(event) => setMaxTokens(parseInt(event.target.value, 10))}
                      />
                      <div className="api-presets-row">
                        {[2048, 4096, 8192, 16384].map((tokensVal) => (
                          <button
                            key={tokensVal}
                            type="button"
                            className={`api-preset-chip ${maxTokens === tokensVal ? 'api-preset-chip--active' : ''}`}
                            onClick={() => setMaxTokens(tokensVal)}
                          >
                            {tokensVal >= 1024 ? `${tokensVal / 1024}K` : tokensVal}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="api-param-row">
                    <div className="api-param-info">
                      <div className="api-param-title-wrap">
                        <span className="api-param-name">📜 History Limit (Konteks Memori)</span>
                        <span className="api-param-badge">{historyLimit} Pesan</span>
                      </div>
                      <p className="api-param-desc">Jumlah pesan riwayat percakapan sebelumnya yang disertakan sebagai konteks memori aktif.</p>
                    </div>
                    <div className="api-slider-wrapper">
                      <input
                        className="api-custom-slider"
                        type="range"
                        min="4"
                        max="60"
                        step="2"
                        value={historyLimit}
                        onChange={(event) => setHistoryLimit(parseInt(event.target.value, 10))}
                      />
                      <div className="api-presets-row">
                        {[10, 16, 24, 40].map((limitVal) => (
                          <button
                            key={limitVal}
                            type="button"
                            className={`api-preset-chip ${historyLimit === limitVal ? 'api-preset-chip--active' : ''}`}
                            onClick={() => setHistoryLimit(limitVal)}
                          >
                            {limitVal} pesan
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: THINKING & REASONING */}
            {activePage === 'thinking' && (
              <div className="api-section-card">
                <div className="api-section-card__header">
                  <div className="api-section-card__title">
                    <span>🧠</span> Penalaran & Thinking Mode
                  </div>
                  <span className="api-section-card__badge">Deep Reasoning</span>
                </div>

                <div className="api-toggle-card">
                  <div className="api-toggle-card__left">
                    <div className="api-toggle-card__title">Aktifkan Thinking Mode (CoT)</div>
                    <div className="api-toggle-card__desc">
                      Membuat AI memikirkan penalaran mendalam sebelum merespon. Sangat efektif untuk skenario roleplay dramatis, puzzle, dan karakter berwatak kompleks.
                    </div>
                  </div>
                  <button
                    className={`api-switch-btn ${thinkingEnabled ? 'api-switch-btn--on' : ''}`}
                    type="button"
                    onClick={() => setThinkingEnabled((prev) => !prev)}
                    aria-pressed={thinkingEnabled}
                  >
                    <span className="api-switch-knob" />
                  </button>
                </div>

                <div className="api-form-field" style={{ marginTop: '16px' }}>
                  <label className="api-form-label">Tingkat Intensitas Penalaran (Thinking Level)</label>
                  <div className={`api-thinking-levels-grid ${!thinkingEnabled ? 'api-thinking-levels-grid--disabled' : ''}`}>
                    <div
                      className={`api-level-card ${(thinkingLevel === 'minimal' || thinkingLevel === 'low') ? 'api-level-card--active' : ''}`}
                      onClick={() => thinkingEnabled && setThinkingLevel('low')}
                    >
                      <div className="api-level-card__header">
                        <span className="api-level-card__icon">⚡</span>
                        <span className="api-level-card__name">LOW (Minimal)</span>
                      </div>
                      <p className="api-level-card__desc">Penalaran cepat dan ringkas, cocok untuk respon chat santai.</p>
                      <span className={`api-level-card__indicator ${(thinkingLevel === 'minimal' || thinkingLevel === 'low') ? 'api-level-card__indicator--active' : ''}`} />
                    </div>

                    <div
                      className={`api-level-card ${thinkingLevel === 'medium' ? 'api-level-card--active' : ''}`}
                      onClick={() => thinkingEnabled && setThinkingLevel('medium')}
                    >
                      <div className="api-level-card__header">
                        <span className="api-level-card__icon">⚖️</span>
                        <span className="api-level-card__name">MEDIUM (Default)</span>
                      </div>
                      <p className="api-level-card__desc">Keseimbangan optimal untuk dialog dan narasi roleplay.</p>
                      <span className={`api-level-card__indicator ${thinkingLevel === 'medium' ? 'api-level-card__indicator--active' : ''}`} />
                    </div>

                    <div
                      className={`api-level-card ${thinkingLevel === 'high' ? 'api-level-card--active' : ''}`}
                      onClick={() => thinkingEnabled && setThinkingLevel('high')}
                    >
                      <div className="api-level-card__header">
                        <span className="api-level-card__icon">🔮</span>
                        <span className="api-level-card__name">HIGH (Mendalam)</span>
                      </div>
                      <p className="api-level-card__desc">Penalaran penuh & detail untuk adegan dramatis dan psikologi karakter.</p>
                      <span className={`api-level-card__indicator ${thinkingLevel === 'high' ? 'api-level-card__indicator--active' : ''}`} />
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* FOOTER */}
          <div className="api-modal__footer">
            <span className="api-modal__footer-note">Pengaturan langsung disimpan ke memori lokal browser kamu.</span>
            <div className="api-modal__actions">
              <button className="api-modal__btn api-modal__btn--ghost" type="button" onClick={onClose}>
                Batal
              </button>
              <button className="api-modal__btn api-modal__btn--primary" type="button" onClick={handleSave}>
                Simpan Pengaturan
              </button>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
