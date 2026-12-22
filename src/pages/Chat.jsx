import { useState, useRef, useEffect, useMemo, useCallback } from 'react';
import Sidebar from '../components/Sidebar';
import ChatMessage from '../components/ChatMessage';
import CharacterProfile from '../components/CharacterProfile';
import RightSidebar from '../components/RightSidebar';
import PersonalizationPanel from '../components/PersonalizationPanel';
import EditCharacterModal from '../components/EditCharacterModal';
import PersonaModal from '../components/PersonaModal';
import MemoryModal from '../components/MemoryModal';
import ScenarioModal from '../components/ScenarioModal';
import SideCharactersModal from '../components/SideCharactersModal';
import ApiSettingsModal from '../components/ApiSettingsModal';
import CardPopup from '../components/CardPopup';
import AvatarPopup from '../components/AvatarPopup';
import TimeModal from '../components/TimeModal';
import ChatInput from '../components/ChatInput';
import DiceRollModal from '../components/DiceRollModal';
import AffinityModal from '../components/AffinityModal';
import { estimateTokens } from '../utils/tokenCounter';
import '../App.css';

const MOOD_MAP = {
  neutral: { emoji: '😐', label: 'Netral', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.12)', border: 'rgba(148, 163, 184, 0.25)' },
  happy: { emoji: '😊', label: 'Senang', color: '#34d399', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(52, 211, 153, 0.25)' },
  loving: { emoji: '💕', label: 'Sayang', color: '#f43f5e', bg: 'rgba(244, 63, 94, 0.14)', border: 'rgba(244, 63, 94, 0.28)' },
  passionate: { emoji: '🔥', label: 'Bergairah', color: '#ff4757', bg: 'rgba(255, 71, 87, 0.14)', border: 'rgba(255, 71, 87, 0.28)' },
  flustered: { emoji: '😳', label: 'Tersipu', color: '#fb7185', bg: 'rgba(244, 63, 94, 0.12)', border: 'rgba(251, 113, 133, 0.25)' },
  clingy: { emoji: '🥺', label: 'Manja', color: '#ec4899', bg: 'rgba(236, 72, 153, 0.14)', border: 'rgba(236, 72, 153, 0.28)' },
  smirk: { emoji: '😏', label: 'Menyeringai', color: '#c084fc', bg: 'rgba(168, 85, 247, 0.12)', border: 'rgba(192, 132, 252, 0.25)' },
  playful: { emoji: '😜', label: 'Menggoda', color: '#06b6d4', bg: 'rgba(6, 182, 212, 0.14)', border: 'rgba(6, 182, 212, 0.28)' },
  dominant: { emoji: '👑', label: 'Dominan', color: '#a855f7', bg: 'rgba(168, 85, 247, 0.14)', border: 'rgba(168, 85, 247, 0.28)' },
  tsundere: { emoji: '😣', label: 'Gengsi', color: '#f97316', bg: 'rgba(249, 115, 22, 0.14)', border: 'rgba(249, 115, 22, 0.28)' },
  jealous: { emoji: '😤', label: 'Cemburu', color: '#e11d48', bg: 'rgba(225, 29, 72, 0.14)', border: 'rgba(225, 29, 72, 0.28)' },
  angry: { emoji: '😠', label: 'Kesal', color: '#f87171', bg: 'rgba(239, 68, 68, 0.12)', border: 'rgba(248, 113, 113, 0.25)' },
  thoughtful: { emoji: '🤔', label: 'Berpikir', color: '#38bdf8', bg: 'rgba(14, 165, 233, 0.12)', border: 'rgba(56, 189, 248, 0.25)' },
  serious: { emoji: '🧐', label: 'Serius', color: '#fbbf24', bg: 'rgba(245, 158, 11, 0.12)', border: 'rgba(251, 191, 36, 0.25)' },
  surprised: { emoji: '😲', label: 'Terkejut', color: '#fde047', bg: 'rgba(234, 179, 8, 0.12)', border: 'rgba(253, 224, 71, 0.25)' },
  sad: { emoji: '😢', label: 'Sedih', color: '#94a3b8', bg: 'rgba(148, 163, 184, 0.14)', border: 'rgba(148, 163, 184, 0.28)' },
};

const STANCE_MAP = {
  willing: { emoji: '✨', label: 'Kooperatif', color: '#34d399', bg: 'rgba(16, 185, 129, 0.12)', border: 'rgba(52, 211, 153, 0.25)' },
  reluctant: { emoji: '😒', label: 'Enggan', color: '#f59e0b', bg: 'rgba(245, 158, 11, 0.14)', border: 'rgba(245, 158, 11, 0.3)' },
  negotiating: { emoji: '🤝', label: 'Nego', color: '#38bdf8', bg: 'rgba(56, 189, 248, 0.14)', border: 'rgba(56, 189, 248, 0.3)' },
  refusing: { emoji: '🛑', label: 'Menolak', color: '#f43f5e', bg: 'rgba(244, 63, 94, 0.16)', border: 'rgba(244, 63, 94, 0.35)' },
  independent: { emoji: '🦋', label: 'Mandiri', color: '#c084fc', bg: 'rgba(192, 132, 252, 0.14)', border: 'rgba(192, 132, 252, 0.3)' },
};

const getAffinityTier = (val) => {
  if (val >= 95) return { label: 'Suami-Istri / Ikatan Abadi', color: '#f43f5e' };
  if (val >= 80) return { label: 'Belahan Jiwa / Tunangan', color: '#ec4899' };
  if (val >= 60) return { label: 'Kekasih / Pacaran', color: '#c084fc' };
  if (val >= 40) return { label: 'Teman Dekat / Rekan Akrab', color: '#818cf8' };
  if (val >= 20) return { label: 'Kenalan Biasa', color: '#38bdf8' };
  return { label: 'Asing / Berjarak & Waspada', color: '#94a3b8' };
};


const defaultSettings = {
  background: 'default',
  bubbleTheme: 'dark',
  bubbleRadius: 18,
  avatarSize: 40,
  font: 'Inter',
  fontSize: 14,
  accent: '#7c3aed',
  showTokenCounter: true,
  showStanceBadge: true,
};

const backgroundStyles = {
  default: { background: 'linear-gradient(135deg, #0a0a0f 0%, #111118 100%)' },
  midnight: { background: 'linear-gradient(135deg, #050d1a 0%, #0a1628 100%)' },
  forest: { background: 'linear-gradient(135deg, #040d08 0%, #0a1810 100%)' },
  void: { background: '#000000' },
  nebula: { background: 'linear-gradient(135deg, #0d0618 0%, #18052e 50%, #050d18 100%)' },
  ocean: { background: 'linear-gradient(135deg, #020c1b 0%, #0a192f 100%)' },
  cherry: { background: 'linear-gradient(135deg, #1a0510 0%, #2d0a1e 50%, #150818 100%)' },
  aurora: { background: 'linear-gradient(135deg, #041020 0%, #071830 30%, #0a1018 70%, #060d22 100%)' },
  ember: { background: 'linear-gradient(135deg, #1a0805 0%, #201008 50%, #150a05 100%)' },
};

const bubbleThemes = {
  dark: { ai: '#1a1a25', user: '#f1f1f5', userText: '#0a0a0f', boldColor: '#eab308' },
  midnight: { ai: '#0d1117', user: '#e2e8f0', userText: '#0f172a', boldColor: '#38bdf8' },
  purple: { ai: '#1e1030', user: '#ddd6fe', userText: '#2e1065', boldColor: '#c084fc' },
  green: { ai: '#0d1a12', user: '#d1fae5', userText: '#064e3b', boldColor: '#4ade80' },
  monochrome: { ai: '#1c1c1c', user: '#e5e5e5', userText: '#171717', aiBorder: '1px solid rgba(255,255,255,0.12)', userBorder: 'none', aiAnimClass: 'anim-pulse-subtle', boldColor: '#a3a3a3' },
  
  neon_purple: { ai: '#0f0a1a', user: '#1a1028', userText: '#ffffff', aiBorder: '1px solid #9333ea', userBorder: '1px solid rgba(147,51,234,0.3)', boldColor: '#d8b4fe', aiAnimClass: 'anim-neon-purple', userAnimClass: 'anim-neon-purple' },
  neon_cyan: { ai: '#051015', user: '#0a1520', userText: '#ffffff', aiBorder: '1px solid #06b6d4', userBorder: '1px solid rgba(6,182,212,0.3)', boldColor: '#67e8f9', aiAnimClass: 'anim-neon-cyan', userAnimClass: 'anim-neon-cyan' },
  neon_rose: { ai: '#150810', user: '#1a0c15', userText: '#ffffff', aiBorder: '1px solid #e11d48', userBorder: '1px solid rgba(225,29,72,0.3)', boldColor: '#f9a8d4', aiAnimClass: 'anim-neon-rose', userAnimClass: 'anim-neon-rose' },
  neon_amber: { ai: '#151005', user: '#1a150a', userText: '#ffffff', aiBorder: '1px solid #d97706', userBorder: '1px solid rgba(217,119,6,0.3)', boldColor: '#fcd34d', aiAnimClass: 'anim-neon-amber', userAnimClass: 'anim-neon-amber' },

  glass_dark: { ai: 'rgba(255,255,255,0.04)', user: 'rgba(255,255,255,0.08)', userText: '#ffffff', aiBorder: '1px solid rgba(255,255,255,0.05)', userBorder: '1px solid rgba(255,255,255,0.1)', boldColor: '#94a3b8', aiAnimClass: 'anim-glass-shimmer', userAnimClass: 'anim-glass-shimmer' },
  glass_purple: { ai: 'rgba(139,92,246,0.08)', user: 'rgba(139,92,246,0.15)', userText: '#ffffff', aiBorder: '1px solid rgba(139,92,246,0.1)', userBorder: '1px solid rgba(139,92,246,0.25)', boldColor: '#c084fc', aiAnimClass: 'anim-glass-shimmer-purple', userAnimClass: 'anim-glass-shimmer-purple' },

  ocean: { ai: '#0a192f', user: '#112240', userText: '#ffffff', aiBorder: '1px solid rgba(100,255,218,0.15)', userBorder: '1px solid rgba(100,255,218,0.25)', aiAnimClass: 'anim-wave-ocean', userAnimClass: 'anim-wave-ocean', boldColor: '#2dd4bf' },
  sakura: { ai: '#1a0e14', user: '#2d1422', userText: '#ffffff', aiBorder: '1px solid rgba(236,72,153,0.3)', userBorder: '1px solid rgba(236,72,153,0.4)', aiAnimClass: 'anim-wave-sakura', userAnimClass: 'anim-wave-sakura', boldColor: '#f472b6' },
  sunset: { ai: '#1a0f08', user: '#261a0f', userText: '#ffffff', aiBorder: '1px solid rgba(251,146,60,0.35)', userBorder: '1px solid rgba(251,146,60,0.25)', aiAnimClass: 'anim-glow-sunset', userAnimClass: 'anim-glow-sunset', boldColor: '#fb923c' },
  
  spin_orange: { ai: '#1a0f08', user: '#261a0f', userText: '#ffffff', aiBorder: 'none', userBorder: 'none', aiAnimClass: 'anim-spin-snake anim-spin-orange', userAnimClass: 'anim-spin-snake anim-spin-orange', boldColor: '#fb923c' },
  spin_green: { ai: '#05140b', user: '#0a1f12', userText: '#ffffff', aiBorder: 'none', userBorder: 'none', aiAnimClass: 'anim-spin-snake anim-spin-green', userAnimClass: 'anim-spin-snake anim-spin-green', boldColor: '#4ade80' },
  spin_blue: { ai: '#060b17', user: '#0a1224', userText: '#ffffff', aiBorder: 'none', userBorder: 'none', aiAnimClass: 'anim-spin-snake anim-spin-blue', userAnimClass: 'anim-spin-snake anim-spin-blue', boldColor: '#38bdf8' },
  
  rgb_classic: { ai: '#0a0a0a', user: '#141414', userText: '#ffffff', aiBorder: 'none', userBorder: 'none', aiAnimClass: 'anim-spin-snake anim-spin-rgb', userAnimClass: 'anim-spin-snake anim-spin-rgb', boldColor: '#a855f7' },
  rgb_flow: { ai: '#0a0a0a', user: '#141414', userText: '#ffffff', aiBorder: 'none', userBorder: 'none', aiAnimClass: 'anim-flow-rgb', userAnimClass: 'anim-flow-rgb', boldColor: '#a855f7' },
  rgb_pulse: { ai: '#0a0a0a', user: '#141414', userText: '#ffffff', aiBorder: 'none', userBorder: 'none', aiAnimClass: 'anim-pulse-rgb', userAnimClass: 'anim-pulse-rgb', boldColor: '#a855f7' },
  rgb_neon: { ai: '#0a0a0a', user: '#141414', userText: '#ffffff', aiBorder: 'none', userBorder: 'none', aiAnimClass: 'anim-neon-rgb', userAnimClass: 'anim-neon-rgb', boldColor: '#a855f7' },
};

const initialMessages = [
  {
    id: 1,
    role: 'ai',
    content: 'Halo! Saya Council AI, siap membantu kamu. Ada yang bisa saya bantu hari ini? 🚀',
    time: '20:00',
  },
  {
    id: 2,
    role: 'user',
    content: 'Hei, bisakah kamu membantu saya membuat desain UI yang keren untuk aplikasi chatbot?',
    time: '20:01',
  },
  {
    id: 3,
    role: 'ai',
    content: 'Tentu! Berikut beberapa prinsip desain UI chatbot yang modern:\n\n• Gunakan dark mode dengan warna aksen yang menarik\n• Buat bubble chat yang jelas membedakan antara AI dan user\n• Tambahkan animasi halus untuk respon yang lebih hidup\n• Sidebar yang bisa disembunyikan untuk tampilan lebih luas\n\nApa ada preferensi warna atau style tertentu?',
    time: '20:01',
  },
];

export default function Chat({ onNavigate, conversationData }) {
  const [characterData, setCharacterData] = useState(conversationData?.character);

  useEffect(() => {
    if (conversationData?.character) {
      setCharacterData(conversationData.character);
    }
  }, [conversationData?.character]);

  const isDesktop = window.innerWidth > 1100;
  const [sidebarOpen, setSidebarOpen] = useState(isDesktop);
  const [rightSidebarOpen, setRightSidebarOpen] = useState(isDesktop);
  const [personalizationOpen, setPersonalizationOpen] = useState(false);
  const [editCharacterOpen, setEditCharacterOpen] = useState(false);
  const [personaOpen, setPersonaOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [scenarioOpen, setScenarioOpen] = useState(false);
  const [scenarioModalTab, setScenarioModalTab] = useState('director');
  const [directorScript, setDirectorScript] = useState(null);
  const [sideCharactersOpen, setSideCharactersOpen] = useState(false);
  const [apiSettingsOpen, setApiSettingsOpen] = useState(false);
  const [activePersona, setActivePersona] = useState(null);
  const [avatarPopup, setAvatarPopup] = useState(null);
  const [timeModalOpen, setTimeModalOpen] = useState(false);
  const [isDiceModalOpen, setIsDiceModalOpen] = useState(false);
  const [diceInitialDialogue, setDiceInitialDialogue] = useState('');
  const [affinityModalOpen, setAffinityModalOpen] = useState(false);

  const [affinity, setAffinity] = useState(conversationData?.affinity ?? 20);
  const [currentMood, setCurrentMood] = useState(conversationData?.currentMood || 'neutral');
  const [currentStance, setCurrentStance] = useState(conversationData?.currentStance || 'willing');
  
  const [roleplayTime, setRoleplayTime] = useState(conversationData?.roleplayTime || '12:00');
  const [roleplayDate, setRoleplayDate] = useState(conversationData?.roleplayDate || '');

  useEffect(() => {
    if (conversationData) {
      if (conversationData.affinity !== undefined && conversationData.affinity !== null) {
        setAffinity(conversationData.affinity);
      }
      if (conversationData.currentMood) {
        setCurrentMood(conversationData.currentMood);
      }
      if (conversationData.currentStance) {
        setCurrentStance(conversationData.currentStance);
      }
    }
  }, [conversationData?.id, conversationData?.affinity, conversationData?.currentMood, conversationData?.currentStance]);

  const handleSaveAffinity = async (newAffinity, newMood, newStance) => {
    setAffinity(newAffinity);
    setCurrentMood(newMood);
    if (newStance) setCurrentStance(newStance);
    if (conversationData?.id) {
      try {
        await fetch(`/api/conversations/${conversationData.id}/affinity`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            affinity: newAffinity,
            currentMood: newMood,
            ...(newStance ? { currentStance: newStance } : {})
          })
        });
        const saved = sessionStorage.getItem('chatbot_viewData');
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed.id === conversationData.id) {
            parsed.affinity = newAffinity;
            parsed.currentMood = newMood;
            if (newStance) parsed.currentStance = newStance;
            sessionStorage.setItem('chatbot_viewData', JSON.stringify(parsed));
          }
        }
      } catch (err) {
        console.error('Failed to save affinity to db:', err);
      }
    }
  };

  const saveTimeToDb = async (time, date) => {
    if (!conversationData?.id) return;
    try {
      await fetch(`/api/conversations/${conversationData.id}/time`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ roleplayTime: time, roleplayDate: date })
      });
      
      const saved = sessionStorage.getItem('chatbot_viewData');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed.id === conversationData.id) {
          parsed.roleplayTime = time;
          parsed.roleplayDate = date;
          sessionStorage.setItem('chatbot_viewData', JSON.stringify(parsed));
        }
      }
    } catch (err) {
      console.error('Failed to save time:', err);
    }
  };
  
  const [messages, setMessages] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const [settings, setSettings] = useState(() => {
    const saved = localStorage.getItem('personalizeSettings');
    return saved ? JSON.parse(saved) : defaultSettings;
  });
  const messagesEndRef = useRef(null);
  const inputRef = useRef(null);
  const initialMessageIds = useRef(new Set());
  const initializedConvos = useRef(new Set());
  const skipInitialScrollRef = useRef(true);
  const [isReady, setIsReady] = useState(false);
  const [sidebarRefreshTrigger, setSidebarRefreshTrigger] = useState(0);
  const [hasPersonas, setHasPersonas] = useState(true);
  const [personasLoaded, setPersonasLoaded] = useState(false);
  const [abortController, setAbortController] = useState(null);
  
  const [isSummarizing, setIsSummarizing] = useState(false);
  const lastSummarizedCount = useRef(0);
  const [toastMessage, setToastMessage] = useState(null);
  const toastTimerRef = useRef(null);
  const [memories, setMemories] = useState([]);
  const [npcs, setNpcs] = useState([]);

  // Fetch memories and npcs for context calculation
  const fetchContextExtras = useCallback(async (charId) => {
    if (!charId) return;
    try {
      const [memRes, npcRes] = await Promise.all([
        fetch(`/api/characters/${charId}/memories`).catch(() => null),
        fetch(`/api/characters/${charId}/npcs`).catch(() => null)
      ]);
      if (memRes && memRes.ok) {
        const memData = await memRes.json();
        setMemories(memData);
      }
      if (npcRes && npcRes.ok) {
        const npcData = await npcRes.json();
        setNpcs(npcData);
      }
    } catch (e) {
      console.error("Error fetching context extras:", e);
    }
  }, []);

  useEffect(() => {
    if (conversationData?.id) {
      fetch(`/api/conversations/${conversationData.id}/director-script`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data && typeof data === 'object' && !data.error) {
            setDirectorScript(data);
          } else {
            setDirectorScript(null);
          }
        })
        .catch(() => setDirectorScript(null));
    } else {
      setDirectorScript(null);
    }
  }, [conversationData?.id]);

  const openScenarioModal = (tab = 'director') => {
    setScenarioModalTab(tab);
    setScenarioOpen(true);
  };

  const activeDirectorInfo = useMemo(() => {
    if (!directorScript) return { isActive: false, label: '', tooltip: '' };
    const beats = Array.isArray(directorScript.beats) ? directorScript.beats : [];
    const activeIdx = beats.findIndex((b) => b.status === 'active');
    const hasContent = Boolean(directorScript.premise || beats.some((b) => b.status !== 'done'));
    if (!directorScript.enabled || !hasContent) {
      return { isActive: false, label: '', tooltip: '' };
    }

    const defaultByPacing = { slow: 6, natural: 3, fast: 1 };
    const customMin = directorScript.minTurnsPerBeat;
    const minTurns =
      customMin === 0
        ? 0
        : (Number.isInteger(customMin) && customMin > 0
            ? customMin
            : (defaultByPacing[directorScript.pacing] ?? 3));

    if (beats.length > 0 && activeIdx !== -1) {
      const b = beats[activeIdx];
      const turnsSpent = Math.max(0, parseInt(b.turnsSpent, 10) || 0);
      const isLocked = minTurns === 0 || (turnsSpent + 1 < minTurns);
      const titleShort = b.title ? (b.title.length > 16 ? `${b.title.slice(0, 16)}…` : b.title) : `Tahap ${activeIdx + 1}`;
      const turnSuffix =
        minTurns === 0
          ? ` • 🔒${turnsSpent}g`
          : minTurns > 1
            ? ` • ${isLocked ? '🔒' : '🔓'}${turnsSpent}/${minTurns}`
            : '';
      const phaseDesc =
        minTurns === 0
          ? `Mode Manual (${turnsSpent} giliran)`
          : minTurns > 1
            ? (isLocked ? `Fase Eksplorasi Fog-of-War (${turnsSpent}/${minTurns} giliran)` : `Transisi Terbuka (${turnsSpent}/${minTurns}+ giliran)`)
            : 'Mode Cepat';
      return {
        isActive: true,
        label: `${activeIdx + 1}/${beats.length} • ${titleShort}${turnSuffix}`,
        tooltip: `Naskah Sutradara Aktif — Tahap ${activeIdx + 1}/${beats.length} [${phaseDesc}]: ${b.title || ''} ${b.description || ''}`.trim(),
      };
    }
    const shortTitle = directorScript.title
      ? (directorScript.title.length > 20 ? `${directorScript.title.slice(0, 20)}…` : directorScript.title)
      : 'Naskah Aktif';
    return {
      isActive: true,
      label: shortTitle,
      tooltip: `Naskah Sutradara Aktif: ${directorScript.premise || directorScript.title}`,
    };
  }, [directorScript]);

  useEffect(() => {
    if (conversationData?.characterId) {
      fetchContextExtras(conversationData.characterId);
    }
  }, [conversationData?.characterId, fetchContextExtras]);

  const toggleTokenCounter = () => {
    setSettings(prev => ({
      ...prev,
      showTokenCounter: prev.showTokenCounter !== undefined ? !prev.showTokenCounter : false
    }));
  };

  // Calculate output tokens from AI messages
  const { lastOutputTokens, totalOutputTokens } = useMemo(() => {
    let total = 0;
    let last = 0;
    const aiMessages = messages.filter(m => m.role === 'ai');
    
    aiMessages.forEach((msg, idx) => {
      const contentText = (msg.content || '') + (msg.thoughtProcess ? ' ' + msg.thoughtProcess : '');
      const count = estimateTokens(contentText);
      total += count;
      if (idx === aiMessages.length - 1) {
        last = count;
      }
    });

    return { lastOutputTokens: last, totalOutputTokens: total };
  }, [messages]);

  const { historyLimit, contextWindowLimit } = useMemo(() => {
    try {
      const saved = localStorage.getItem('apiSettings');
      if (saved) {
        const parsed = JSON.parse(saved);
        return {
          historyLimit: parseInt(parsed.historyLimit) || 30,
          contextWindowLimit: parseInt(parsed.contextWindow) || 32768
        };
      }
    } catch (e) {}
    return { historyLimit: 30, contextWindowLimit: 32768 };
  }, [apiSettingsOpen]);

  const showToast = (message, type = 'success', duration) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToastMessage({ message, type });
    const ms = duration ?? (type === 'error' ? 7000 : 3500);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, ms);
  };

  // Save settings when changed
  useEffect(() => {
    localStorage.setItem('personalizeSettings', JSON.stringify(settings));
  }, [settings]);

  // Load default persona
  useEffect(() => {
    fetch('/api/personas')
      .then(res => res.json())
      .then(data => {
        if (data.length === 0) {
          setHasPersonas(false);
        } else {
          setHasPersonas(true);
          const defaultId = localStorage.getItem('defaultPersonaId');
          if (defaultId) {
            const persona = data.find(p => p.id === defaultId);
            if (persona) {
              setActivePersona(persona);
            } else {
              setActivePersona(data[0]);
              localStorage.setItem('defaultPersonaId', data[0].id);
            }
          } else {
            setActivePersona(data[0]);
            localStorage.setItem('defaultPersonaId', data[0].id);
          }
        }
        setPersonasLoaded(true);
      })
      .catch(err => {
        console.error("Error fetching personas:", err);
        setPersonasLoaded(true);
      });
  }, []);

  useEffect(() => {
    if (conversationData && conversationData.id) {
      fetch(`/api/messages/${conversationData.id}`)
        .then(res => res.json())
        .then(data => {
          if (data && data.length > 0) {
            setMessages(data);
            data.forEach(m => initialMessageIds.current.add(m.id));
          } else {
            const content = characterData.greeting || `Halo! Saya ${characterData.name}, siap membantu kamu. Ada yang bisa saya bantu hari ini?`;
            const greetingMsg = {
              id: 'greeting',
              role: 'ai',
              content: content,
              time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            };
            setMessages([greetingMsg]);
            initialMessageIds.current.add(greetingMsg.id);
            
            // Save initial greeting to DB only once per conversation ID
            if (!initializedConvos.current.has(conversationData.id)) {
              initializedConvos.current.add(conversationData.id);
              fetch(`/api/messages/${conversationData.id}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ role: 'ai', content: content })
              })
                .then(() => setSidebarRefreshTrigger(prev => prev + 1))
                .catch(err => console.error("Error saving greeting:", err));
            }
          }
        })
        .catch(err => console.error("Error fetching messages:", err));
    } else {
      setMessages(initialMessages);
      initialMessages.forEach(m => initialMessageIds.current.add(m.id));
    }
  }, [conversationData]);

  // Auto-summarization effect
  useEffect(() => {
    // Only trigger if we have a valid conversation and it's a multiple of 30 exchanges (e.g. at 31 messages: 1 greeting + 15 user + 15 AI)
    if (messages.length > 30 && (messages.length - 1) % 30 === 0 && messages.length > lastSummarizedCount.current && !isTyping && conversationData?.id) {
      const runAutoSummarize = async () => {
        setIsSummarizing(true);
        lastSummarizedCount.current = messages.length;
        
        try {
          const startIndex = messages.length - 30;
          const endIndex = messages.length - 1;
          
          const savedSettings = localStorage.getItem('apiSettings');
          const apiSettings = savedSettings ? JSON.parse(savedSettings) : {};

          const res = await fetch(`/api/chat/${conversationData.id}/summarize`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ startIndex, endIndex, activePersona, apiSettings })
          });
          
          if (res.ok) {
            showToast('Ringkasan otomatis berhasil disimpan ke Skenario!', 'success');
          } else {
            showToast('Gagal membuat ringkasan otomatis.', 'error');
          }
        } catch (err) {
          console.error("Auto summarize error:", err);
          showToast('Terjadi kesalahan saat meringkas.', 'error');
        } finally {
          setIsSummarizing(false);
        }
      };
      
      runAutoSummarize();
    }
  }, [messages, isTyping, conversationData, activePersona]);

  // Toggle handlers for mutual exclusion on mobile
  const toggleLeftSidebar = () => {
    setSidebarOpen((prev) => {
      const next = !prev;
      if (next && window.innerWidth <= 1100) {
        setRightSidebarOpen(false);
      }
      return next;
    });
  };

  const toggleRightSidebar = () => {
    setRightSidebarOpen((prev) => {
      const next = !prev;
      if (next && window.innerWidth <= 1100) {
        setSidebarOpen(false);
      }
      return next;
    });
  };

  // Remove no-transition class after first paint so interactions animate normally
  useEffect(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setIsReady(true);
      });
    });
  }, []);

  // Apply CSS vars when settings change
  useEffect(() => {
    if (conversationData?.id) {
      setRoleplayTime(conversationData.roleplayTime || '12:00');
      setRoleplayDate(conversationData.roleplayDate || '');
    }
  }, [conversationData?.id, conversationData?.roleplayTime, conversationData?.roleplayDate]);

  useEffect(() => {
    const root = document.documentElement;
    const theme = bubbleThemes[settings.bubbleTheme] || bubbleThemes.dark;
    root.style.setProperty('--bubble-ai', theme.ai);
    root.style.setProperty('--bubble-user', theme.user);
    root.style.setProperty('--accent-primary', settings.accent);
    root.style.setProperty('--font-main', `'${settings.font}', sans-serif`);
  }, [settings]);

  useEffect(() => {
    if (skipInitialScrollRef.current) {
      skipInitialScrollRef.current = false;
      return;
    }

    const container = document.getElementById('chat-messages');
    if (container) {
      container.scrollTo({
        top: container.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, [messages, isTyping]);

  const handleSettingsChange = (key, value) => {
    if (key === 'reset') {
      setSettings(defaultSettings);
      return;
    }
    setSettings((prev) => ({ ...prev, [key]: value }));
  };

  const handleEditCharacterSave = async (updatedData) => {
    if (!characterData?.id) {
      showToast("ID Karakter tidak ditemukan.", "error");
      return;
    }
    try {
      const response = await fetch(`/api/characters/${characterData.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: updatedData.name,
          greeting: updatedData.greeting,
          shortDesc: updatedData.shortDesc,
          systemPrompt: updatedData.systemPrompt,
          personality: updatedData.personaStory,
          sampleDialog: updatedData.sampleDialog,
          avatar: updatedData.avatarPreview || characterData.avatar,
          traits: typeof updatedData.traits === 'object' ? JSON.stringify(updatedData.traits) : updatedData.traits,
        })
      });
      if (response.ok) {
        const updatedCharacter = await response.json();
        setCharacterData(updatedCharacter);
        setEditCharacterOpen(false);
        showToast("Karakter berhasil disimpan!", "success");
        const updatedConversation = {
          ...conversationData,
          character: updatedCharacter
        };
        const saved = sessionStorage.getItem('chatbot_viewData');
        if (saved) {
          try {
            const parsed = JSON.parse(saved);
            parsed.character = updatedCharacter;
            sessionStorage.setItem('chatbot_viewData', JSON.stringify(parsed));
          } catch (e) {}
        }
        if (onNavigate) {
          onNavigate('chat', updatedConversation);
        }
      } else {
        const err = await response.json().catch(() => ({}));
        showToast(`Gagal menyimpan: ${err.error || response.statusText}`, "error");
      }
    } catch (error) {
      console.error("Error updating character:", error);
      showToast("Terjadi kesalahan jaringan saat menyimpan.", "error");
    }
  };

  const saveMessageToDb = async (role, content) => {
    if (!conversationData?.id) return;
    try {
      await fetch(`/api/messages/${conversationData.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role, content })
      });
      setSidebarRefreshTrigger(prev => prev + 1);
    } catch (err) {
      console.error('Failed to save message:', err);
    }
  };

  const refreshMessages = async () => {
    if (!conversationData?.id) return;
    try {
      const res = await fetch(`/api/messages/${conversationData.id}`);
      if (res.ok) {
        const data = await res.json();
        setMessages(prev => {
          const lastLocalAiMsg = prev.slice().reverse().find(m => m.role === 'ai');
          
          return data.map((serverMsg, index) => {
            let localMsg = prev.find(m => m.id === serverMsg.id);
            if (!localMsg) {
              localMsg = prev.find(m => m.role === serverMsg.role && m.content.trim() === serverMsg.content.trim());
            }
            
            // Foolproof fallback: if this is the last server message and it's AI, match it with the last local AI message
            if (!localMsg && serverMsg.role === 'ai' && index === data.length - 1) {
              localMsg = lastLocalAiMsg;
            }

            if (localMsg) {
              return { 
                ...serverMsg, 
                thoughtProcess: localMsg.thoughtProcess || serverMsg.thoughtProcess,
                startTime: localMsg.startTime,
                endTime: localMsg.endTime
              };
            }
            return serverMsg;
          });
        });
        data.forEach(m => initialMessageIds.current.add(m.id));
      }
    } catch (err) {
      console.error("Error refreshing messages:", err);
    }
  };

  const processStream = async (response, aiMsgId) => {
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let aiText = '';
    let aiThought = '';
    let streamError = '';
    let sseBuffer = '';

    const handleParsedEvent = (parsed) => {
      if (parsed.type === 'thought') {
        aiThought += parsed.chunk;
        setMessages((prev) => prev.map(m => m.id === aiMsgId ? { ...m, thoughtProcess: aiThought } : m));
      } else if (parsed.type === 'text') {
        aiText += (parsed.chunk || '');
        setMessages((prev) => prev.map(m => m.id === aiMsgId ? { ...m, content: aiText, isThinking: false } : m));
      } else if (parsed.type === 'metadata') {
        if (parsed.affinity !== undefined) setAffinity(parsed.affinity);
        if (parsed.mood) setCurrentMood(parsed.mood);
        if (parsed.stance) setCurrentStance(parsed.stance);
        if (parsed.directorScript) setDirectorScript(parsed.directorScript);
        if (parsed.directorEventLabel) showToast(parsed.directorEventLabel, 'success', 5500);
        setMessages((prev) => prev.map(m => m.id === aiMsgId ? { ...m, mood: parsed.mood, stance: parsed.stance, affinityChange: parsed.affinityChange } : m));
      } else if (parsed.type === 'error' || parsed.error) {
        const errText = parsed.chunk || parsed.error || 'Terjadi kesalahan saat menerima respons AI.';
        console.error("AI stream error:", errText);
        if (!streamError) {
          streamError = errText;
          showToast(errText, 'error', 7500);
        }
      }
    };
    
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) {
          // Flush any remaining buffered line
          if (sseBuffer.trim()) {
            const trimmed = sseBuffer.trim();
            if (trimmed.startsWith('data: ')) {
              const dataStr = trimmed.substring(6).trim();
              if (dataStr && dataStr !== '[DONE]') {
                try {
                  handleParsedEvent(JSON.parse(dataStr));
                } catch (e) {
                  // ignore
                }
              }
            }
          }
          if (!aiText.trim() && streamError) {
            setMessages((prev) => prev.filter(m => m.id !== aiMsgId));
          } else {
            setMessages((prev) => prev.map(m => m.id === aiMsgId ? { ...m, isThinking: false, isGenerating: false, endTime: Date.now() } : m));
          }
          setAbortController(null);
          break;
        }
        
        sseBuffer += decoder.decode(value, { stream: true });
        const lines = sseBuffer.split('\n');
        sseBuffer = lines.pop() || ''; // preserve incomplete line for next iteration
        
        for (const line of lines) {
          const trimmed = line.trim();
          // Skip SSE heartbeat comments (: keep-alive)
          if (trimmed.startsWith(':')) continue;
          
          if (trimmed.startsWith('data: ')) {
            const dataStr = trimmed.substring(6).trim();
            if (dataStr === '[DONE]') {
              setSidebarRefreshTrigger(prev => prev + 1);
              continue;
            }
            if (dataStr) {
              try {
                handleParsedEvent(JSON.parse(dataStr));
              } catch (e) {
                // ignore
              }
            }
          }
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        console.log('Stream aborted');
        setMessages((prev) => prev.map(m => m.id === aiMsgId ? { ...m, isThinking: false, isGenerating: false, endTime: Date.now() } : m));
      } else {
        console.error("Stream reading error:", err);
        showToast(`Koneksi stream terputus: ${err.message}`, 'error', 6500);
      }
      setAbortController(null);
      setIsTyping(false);
    }
  };

  const handleSend = async (content, diceRollData = null, isEventTrigger = false) => {
    if (!content && !diceRollData && !isEventTrigger) return;

    const userText = content ? content.trim() : (diceRollData ? `*Melakukan aksi: "${diceRollData.action}" (Dadu D20: ${diceRollData.total} vs DC ${diceRollData.dc} -> ${diceRollData.isSuccess ? 'BERHASIL' : 'GAGAL'})*` : '');

    if (!isEventTrigger) {
      const userMsg = {
        id: Date.now().toString(),
        role: 'user',
        content: userText,
        diceRoll: diceRollData,
        time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
      };
      setMessages((prev) => [...prev, userMsg]);
    }

    setIsTyping(true);

    if (!conversationData?.id) return;

    const aiMsgId = (Date.now() + 1).toString();
    setMessages((prev) => [...prev, { 
      id: aiMsgId, 
      role: 'ai', 
      content: '', 
      thoughtProcess: '',
      isThinking: true,
      isGenerating: true,
      startTime: Date.now(),
      time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) 
    }]);

    try {
      const controller = new AbortController();
      setAbortController(controller);
      
      const savedSettings = localStorage.getItem('apiSettings');
      const apiSettings = savedSettings ? JSON.parse(savedSettings) : {};
      
      const response = await fetch(`/api/chat/${conversationData.id}/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          message: content ? content.trim() : '', 
          activePersona, 
          apiSettings,
          timeContext: roleplayTime,
          dateContext: roleplayDate,
          diceRoll: diceRollData,
          isEventTrigger: Boolean(isEventTrigger),
        }),
        signal: controller.signal
      });
      
      if (!response.ok) throw new Error('Network response was not ok');

      // Increment time by 5 minutes
      if (roleplayTime) {
        try {
          const [hours, minutes] = roleplayTime.split(':').map(Number);
          let newMinutes = minutes + 5;
          let newHours = hours;
          if (newMinutes >= 60) {
            newMinutes -= 60;
            newHours = (newHours + 1) % 24;
          }
          const formattedTime = `${newHours.toString().padStart(2, '0')}:${newMinutes.toString().padStart(2, '0')}`;
          setRoleplayTime(formattedTime);
          saveTimeToDb(formattedTime, roleplayDate);
        } catch(e) {
          console.error("Error parsing time", e);
        }
      }

      setIsTyping(false);

      await processStream(response, aiMsgId);
      await refreshMessages();
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error("Error during streaming:", err);
        setMessages((prev) => prev.filter((m) => m.id !== aiMsgId));
        showToast(`Gagal mengirim pesan ke AI: ${err.message}`, 'error', 6500);
      }
      setIsTyping(false);
      setAbortController(null);
    }
  };

  const handleStop = () => {
    if (abortController) {
      abortController.abort();
      setAbortController(null);
      setIsTyping(false);
    }
  };

  const handleDiceRollComplete = (diceResult) => {
    handleSend(diceResult.dialogue || '', diceResult, false);
  };

  const handleTriggerEventDirector = () => {
    handleSend('', null, true);
  };

  const triggerAiResponse = async () => {
    if (!conversationData?.id) return;
    const aiMsgId = (Date.now() + 1).toString();
    setMessages((prev) => [...prev, { 
      id: aiMsgId, 
      role: 'ai', 
      content: '', 
      thoughtProcess: '',
      isThinking: true,
      isGenerating: true,
      startTime: Date.now(),
      time: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }) 
    }]);

    setIsTyping(true);

    try {
      const controller = new AbortController();
      setAbortController(controller);
      
      const savedSettings = localStorage.getItem('apiSettings');
      const apiSettings = savedSettings ? JSON.parse(savedSettings) : {};
      
      const response = await fetch(`/api/chat/${conversationData.id}/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          message: '', 
          activePersona, 
          apiSettings,
          timeContext: roleplayTime,
          dateContext: roleplayDate
        }),
        signal: controller.signal
      });
      
      if (!response.ok) throw new Error('Network response was not ok');

      setIsTyping(false);

      await processStream(response, aiMsgId);
      await refreshMessages();
    } catch (err) {
      if (err.name !== 'AbortError') {
        console.error("Error during streaming:", err);
        setMessages((prev) => prev.filter((m) => m.id !== aiMsgId));
        showToast(`Gagal mengirim pesan ke AI: ${err.message}`, 'error', 6500);
      }
      setIsTyping(false);
      setAbortController(null);
    }
  };

  const handleEdit = async (msgId, newContent) => {
    if (!newContent || !newContent.trim()) return;
    if (abortController) handleStop();

    try {
      const msgIndex = messages.findIndex(m => m.id === msgId);
      if (msgIndex === -1) return;
      const targetMsg = messages[msgIndex];

      // 1. Optimistically update local state immediately so UI is responsive
      const updatedMessages = [
        ...messages.slice(0, msgIndex),
        { ...targetMsg, content: newContent }
      ];
      setMessages(updatedMessages);
      setSidebarRefreshTrigger(prev => prev + 1);

      // 2. Await both PUT and DELETE in backend with conversationId & index fallback
      await fetch(`/api/messages/${msgId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          content: newContent,
          conversationId: conversationData?.id,
          index: msgIndex 
        })
      });

      await fetch(`/api/messages/${msgId}?onlyAfter=true&conversationId=${conversationData?.id}&index=${msgIndex}`, {
        method: 'DELETE'
      });

      // 3. If target message is user: trigger AI stream based on updated user message!
      if (targetMsg.role === 'user') {
        await triggerAiResponse();
      }
    } catch (err) {
      console.error("Error editing message:", err);
    }
  };

  const handleDelete = async (msgId) => {
    if (abortController) handleStop();

    try {
      const msgIndex = messages.findIndex(m => m.id === msgId);
      if (msgIndex === -1) return;

      // Optimistically update frontend state
      setMessages(prev => {
        const idx = prev.findIndex(m => m.id === msgId);
        return idx !== -1 ? prev.slice(0, idx) : prev;
      });
      setSidebarRefreshTrigger(prev => prev + 1);

      // Delete target and subsequent messages in DB
      await fetch(`/api/messages/${msgId}?conversationId=${conversationData?.id}&index=${msgIndex}`, { 
        method: 'DELETE' 
      });
    } catch (err) {
      console.error("Error deleting message:", err);
    }
  };

  const handleRegenerate = async (msgId) => {
    if (abortController) handleStop();

    try {
      const msgIndex = messages.findIndex(m => m.id === msgId);
      if (msgIndex === -1) return;
      const targetMsg = messages[msgIndex];

      if (targetMsg.role === 'user') {
        // Resend for User: keep user message, delete all subsequent messages
        setMessages(prev => {
          const idx = prev.findIndex(m => m.id === msgId);
          return idx !== -1 ? prev.slice(0, idx + 1) : prev;
        });

        await fetch(`/api/messages/${msgId}?onlyAfter=true&conversationId=${conversationData?.id}&index=${msgIndex}`, { 
          method: 'DELETE' 
        });

        await triggerAiResponse();
      } else {
        // Regenerate for AI: delete target AI message and all subsequent messages
        setMessages(prev => {
          const idx = prev.findIndex(m => m.id === msgId);
          return idx !== -1 ? prev.slice(0, idx) : prev;
        });

        await fetch(`/api/messages/${msgId}?conversationId=${conversationData?.id}&index=${msgIndex}`, { 
          method: 'DELETE' 
        });

        await triggerAiResponse();
      }
    } catch (err) {
      console.error("Error regenerating message:", err);
    }
  };



  let chatBg = backgroundStyles[settings.background] || backgroundStyles.default;
  if (settings.background === 'custom' && settings.customBgUrl) {
    const opacity = settings.bgOverlayOpacity !== undefined ? settings.bgOverlayOpacity : 0.5;
    chatBg = {
      backgroundImage: `linear-gradient(rgba(0,0,0,${opacity}), rgba(0,0,0,${opacity})), url(${settings.customBgUrl})`,
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundAttachment: 'fixed'
    };
  }

  const bubbleTheme = bubbleThemes[settings.bubbleTheme] || bubbleThemes.dark;
  
  const charName = characterData?.name || 'Council AI';
  const charAvatar = characterData?.avatar || '/ai_avatar.png';

  if (!characterData) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100vh', background: 'var(--bg-main)', color: 'var(--text-primary)' }}>
        <h2>Conversation Not Found</h2>
        <p>There was an error loading the conversation data.</p>
        <button onClick={() => onNavigate('home')} style={{ marginTop: '20px', padding: '10px 20px', background: 'var(--accent)', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer' }}>
          Back to Home
        </button>
      </div>
    );
  }

  return (
    <div className={`app ${!isReady ? 'no-transition' : ''}`} style={{ 
      '--bubble-ai': bubbleTheme.ai, 
      '--bubble-user': bubbleTheme.user, 
      '--bubble-user-text': bubbleTheme.userText || '#0a0a0f', 
      '--bubble-ai-border': bubbleTheme.aiBorder || '1px solid var(--border-subtle)', 
      '--bubble-user-border': bubbleTheme.userBorder || 'none',
      '--text-bold-color': bubbleTheme.boldColor || '#eab308',
      '--avatar-size': `${settings.avatarSize || 40}px`,
      '--font-size': `${settings.fontSize || 14.5}px`,
      '--font-family': settings.font || 'Inter',
      fontFamily: settings.font || 'Inter'
    }}>
      {/* Left Sidebar */}
      <Sidebar
        isOpen={sidebarOpen}
        onPersonalizationOpen={() => {
          setPersonalizationOpen(true);
          setSidebarOpen(false);
        }}
        onToggle={toggleLeftSidebar}
        onNavigate={onNavigate}
        conversationData={conversationData}
        refreshTrigger={sidebarRefreshTrigger}
      />



      {/* Main Chat Area */}
      <main className={`chat-main ${rightSidebarOpen ? 'chat-main--rsidebar-open' : ''}`} style={chatBg}>
        {/* Background decoration */}
        <div className="chat-main__bg-orb chat-main__bg-orb--1" style={{ background: `radial-gradient(circle, ${settings.accent}18 0%, ${settings.accent}00 70%)` }} />
        <div className="chat-main__bg-orb chat-main__bg-orb--2" />

        {/* Top Header */}
        <div className="chat-header-wrap">
          <header className="chat-header">
            <div className="chat-header__left">
              <button
                className="chat-header__action chat-header__back"
                onClick={() => onNavigate('home')}
                aria-label="Back to Home"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="19" y1="12" x2="5" y2="12"></line>
                  <polyline points="12 19 5 12 12 5"></polyline>
                </svg>
              </button>
              <button
                className="chat-header__toggle"
                id="btn-toggle-sidebar"
                onClick={toggleLeftSidebar}
                aria-label="Toggle sidebar"
              >
                <div className={`hamburger ${sidebarOpen ? 'hamburger--open' : ''}`}>
                  <span></span>
                  <span></span>
                  <span></span>
                </div>
              </button>

              <div className="chat-header__identity">
                <div className="chat-header__avatar-wrap">
                  <img src={charAvatar} alt={charName} className="chat-header__avatar" />
                  <span className="chat-header__online-dot"></span>
                </div>
                <div className="chat-header__info">
                  <h1 className="chat-header__name">{charName}</h1>
                  <p className="chat-header__status">
                    <span className="chat-header__status-pulse"></span>
                    Online
                  </p>
                </div>
              </div>
            </div>

            <div className="chat-header__status-bar">
              {/* Affinity Heart Meter */}
              <div
                className="chat-header__affinity"
                title={`Tingkat Afinitas: ${affinity}/100 (${getAffinityTier(affinity).label}) - Klik untuk ubah`}
                onClick={() => setAffinityModalOpen(true)}
                style={{ cursor: 'pointer' }}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none" style={{ color: getAffinityTier(affinity).color, flexShrink: 0 }}>
                  <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
                </svg>
                <div className="chat-header__affinity-track">
                  <div
                    className="chat-header__affinity-fill"
                    style={{
                      width: `${affinity}%`,
                      background: `linear-gradient(90deg, #7c3aed, ${getAffinityTier(affinity).color})`
                    }}
                  />
                </div>
                <span className="chat-header__affinity-pct" style={{ color: getAffinityTier(affinity).color }}>
                  {affinity}%
                </span>
              </div>

              {/* Current Mood Badge */}
              {currentMood && MOOD_MAP[currentMood] && (
                <span
                  className="chat-header__mood-badge"
                  title={`Suasana Hati: ${MOOD_MAP[currentMood].label} - Klik untuk ubah`}
                  onClick={() => setAffinityModalOpen(true)}
                  style={{
                    cursor: 'pointer',
                    color: MOOD_MAP[currentMood].color,
                    background: MOOD_MAP[currentMood].bg,
                    border: `1px solid ${MOOD_MAP[currentMood].border}`
                  }}
                >
                  <span>{MOOD_MAP[currentMood].emoji}</span>
                  <span className="chat-header__mood-label">{MOOD_MAP[currentMood].label}</span>
                </span>
              )}

              {/* Current Stance / Free Will Badge (shown when not willing & enabled in settings) */}
              {settings.showStanceBadge !== false && currentStance && currentStance !== 'willing' && STANCE_MAP[currentStance] && (
                <span
                  className="chat-header__mood-badge chat-header__stance-badge"
                  title={`Sikap Kehendak: ${STANCE_MAP[currentStance].label} — Klik untuk coba bujuk / lempar Dadu D20`}
                  onClick={() => setIsDiceModalOpen(true)}
                  style={{
                    cursor: 'pointer',
                    color: STANCE_MAP[currentStance].color,
                    background: STANCE_MAP[currentStance].bg,
                    border: `1px solid ${STANCE_MAP[currentStance].border}`
                  }}
                >
                  <span>{STANCE_MAP[currentStance].emoji}</span>
                  <span className="chat-header__stance-label">{STANCE_MAP[currentStance].label}</span>
                </span>
              )}

              {/* Active Story Director Badge */}
              {activeDirectorInfo.isActive && (
                <span
                  className="chat-header__mood-badge chat-header__director-badge"
                  title={`${activeDirectorInfo.tooltip} — Klik untuk buka Naskah Sutradara`}
                  onClick={() => openScenarioModal('director')}
                >
                  <span>🎬</span>
                  <span className="chat-header__director-label">{activeDirectorInfo.label}</span>
                </span>
              )}
            </div>

            <div className="chat-header__actions">
              <button 
                className="chat-header__action" 
                id="btn-time" 
                aria-label="Waktu Roleplay"
                onClick={() => setTimeModalOpen(true)}
                title="Atur Waktu & Tanggal"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10"></circle>
                  <polyline points="12 6 12 12 16 14"></polyline>
                </svg>
              </button>
              <button
                className="chat-header__action"
                id="btn-open-rsidebar"
                aria-label="Character settings"
                onClick={toggleRightSidebar}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="3"/>
                  <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>
                </svg>
              </button>
            </div>
          </header>
        </div>

        {/* Messages */}
        <div className="chat-messages" id="chat-messages">
          <div className="chat-messages__inner">
            {/* Character Profile at top */}
            <CharacterProfile characterData={characterData} />

            {messages.map((msg, index) => (
              <ChatMessage 
                key={msg.id} 
                message={msg}
                seqId={index + 1}
                animate={!initialMessageIds.current.has(msg.id)} 
                charName={charName}
                charAvatar={charAvatar}
                userName={activePersona?.name}
                userAvatar={activePersona?.avatar}
                onEdit={handleEdit}
                onDelete={handleDelete}
                onRegenerate={handleRegenerate}
                bubbleTheme={bubbleTheme}
                onAvatarClick={(data) => {
                  setAvatarPopup({
                    ...data,
                    themeClass: data.isUser ? (bubbleTheme.userAnimClass || '') : (bubbleTheme.aiAnimClass || '')
                  });
                }}
              />
            ))}
            {/* Removed standalone isTyping bubble because the actual message bubble is pushed immediately and acts as typing indicator */}
            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input */}
        <ChatInput 
          bubbleTheme={bubbleTheme}
          isSummarizing={isSummarizing}
          hasPersonas={hasPersonas}
          personasLoaded={personasLoaded}
          isTyping={isTyping}
          fontSize={settings.fontSize}
          abortController={abortController}
          onStop={handleStop}
          onSend={handleSend}
          characterData={characterData}
          activePersona={activePersona}
          memories={memories}
          npcs={npcs}
          messages={messages}
          historyLimit={historyLimit}
          roleplayTime={roleplayTime}
          roleplayDate={roleplayDate}
          lastOutputTokens={lastOutputTokens}
          totalOutputTokens={totalOutputTokens}
          contextWindowLimit={contextWindowLimit}
          showTokenCounter={settings.showTokenCounter !== false}
          onToggleTokenCounter={toggleTokenCounter}
          onOpenDiceModal={(text) => {
            setDiceInitialDialogue(text || '');
            setIsDiceModalOpen(true);
          }}
          onOpenDirectorModal={() => openScenarioModal('director')}
          directorScriptActive={activeDirectorInfo.isActive}
          onTriggerEventDirector={handleTriggerEventDirector}
        />
      </main>



      {/* Right Sidebar - Character Settings */}
      <RightSidebar
        isOpen={rightSidebarOpen}
        onClose={() => setRightSidebarOpen(false)}
        onEditCharacterOpen={() => {
          setEditCharacterOpen(true);
          setRightSidebarOpen(false);
        }}
        onEditAffinityOpen={() => {
          setAffinityModalOpen(true);
          setRightSidebarOpen(false);
        }}
        onChoosePersonaOpen={() => {
          setPersonaOpen(true);
          setRightSidebarOpen(false);
        }}
        onEditMemoryOpen={() => {
          setMemoryOpen(true);
          setRightSidebarOpen(false);
        }}
        onScenarioOpen={() => {
          openScenarioModal(activeDirectorInfo.isActive ? 'director' : 'recap');
          setRightSidebarOpen(false);
        }}
        onSideCharactersOpen={() => {
          setSideCharactersOpen(true);
          setRightSidebarOpen(false);
        }}
        onApiSettingsOpen={() => {
          setApiSettingsOpen(true);
          setRightSidebarOpen(false);
        }}
      />

      {/* Personalization Panel */}
      <PersonalizationPanel
        isOpen={personalizationOpen}
        onClose={() => setPersonalizationOpen(false)}
        settings={settings}
        onSettingsChange={handleSettingsChange}
      />

      <EditCharacterModal
        isOpen={editCharacterOpen}
        onClose={() => setEditCharacterOpen(false)}
        data={characterData}
        onSave={handleEditCharacterSave}
      />

      <PersonaModal
        isOpen={personaOpen}
        onClose={() => setPersonaOpen(false)}
        onSave={setActivePersona}
      />

      <MemoryModal 
        isOpen={memoryOpen} 
        onClose={() => {
          setMemoryOpen(false);
          if (conversationData?.characterId) fetchContextExtras(conversationData.characterId);
        }}
        characterId={conversationData?.characterId}
      />

      <ScenarioModal
        isOpen={scenarioOpen}
        onClose={() => setScenarioOpen(false)}
        characterId={conversationData?.characterId}
        conversationId={conversationData?.id}
        charName={charName}
        roleplayDate={roleplayDate}
        roleplayTime={roleplayTime}
        initialTab={scenarioModalTab}
        onDirectorScriptChange={(updated) => setDirectorScript(updated)}
      />

      <SideCharactersModal
        isOpen={sideCharactersOpen}
        onClose={() => {
          setSideCharactersOpen(false);
          if (conversationData?.characterId) fetchContextExtras(conversationData.characterId);
        }}
        characterId={conversationData?.characterId}
      />

      <ApiSettingsModal
        isOpen={apiSettingsOpen}
        onClose={() => setApiSettingsOpen(false)}
      />

      {/* Avatar Popup */}
      <AvatarPopup 
        data={avatarPopup} 
        onClose={() => setAvatarPopup(null)} 
      />

      {/* Time Settings Modal */}
      <TimeModal
        isOpen={timeModalOpen}
        onClose={() => setTimeModalOpen(false)}
        initialTime={roleplayTime}
        initialDate={roleplayDate}
        onSave={(data) => {
          setRoleplayTime(data.time);
          setRoleplayDate(data.date);
          saveTimeToDb(data.time, data.date);
        }}
      />

      <DiceRollModal
        isOpen={isDiceModalOpen}
        onClose={() => setIsDiceModalOpen(false)}
        onRollComplete={handleDiceRollComplete}
        initialDialogue={diceInitialDialogue}
      />

      <AffinityModal
        isOpen={affinityModalOpen}
        onClose={() => setAffinityModalOpen(false)}
        currentAffinity={affinity}
        currentMood={currentMood}
        currentStance={currentStance}
        charName={charName}
        onSave={handleSaveAffinity}
      />

    {toastMessage && (
        <div
          onClick={() => setToastMessage(null)}
          title="Klik untuk menutup"
          style={{
            position: 'fixed',
            top: '20px',
            left: '50%',
            transform: 'translateX(-50%)',
            background: toastMessage.type === 'error' ? '#e11d48' : '#10b981',
            color: '#fff',
            padding: '10px 18px',
            borderRadius: '10px',
            boxShadow: '0 6px 20px rgba(0,0,0,0.4)',
            zIndex: 9999,
            fontWeight: 500,
            fontSize: '13.5px',
            lineHeight: 1.45,
            maxWidth: 'min(92vw, 560px)',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            animation: 'fadeInDown 0.3s ease-out'
          }}
        >
          {toastMessage.type === 'success' ? (
            <svg width="18" height="18" style={{ flexShrink: 0 }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>
          ) : (
            <svg width="18" height="18" style={{ flexShrink: 0 }} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg>
          )}
          <span>{toastMessage.message}</span>
        </div>
      )}

      {isSummarizing && (
        <div style={{
          position: 'fixed',
          bottom: '80px',
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'var(--bg-panel)',
          border: '1px solid var(--accent)',
          padding: '8px 16px',
          borderRadius: '20px',
          zIndex: 999,
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          boxShadow: '0 4px 12px rgba(0,0,0,0.5)',
          color: 'var(--text-primary)',
          fontSize: '14px'
        }}>
          <div style={{ width: '16px', height: '16px', border: '2px solid rgba(124,58,237,0.3)', borderTop: '2px solid #7c3aed', borderRadius: '50%', animation: 'spin 1s linear infinite' }} />
          Sistem sedang meringkas cerita...
        </div>
      )}
    </div>
  );
}
