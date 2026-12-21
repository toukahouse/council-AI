// server/roleplay_engine.js
// Runtime Realism, Anti-Metagaming, Anti-Loop, and Rhythm Control Engine

export const VALID_MOODS = new Set([
  'neutral', 'happy', 'loving', 'passionate', 'flustered', 'clingy',
  'smirk', 'playful', 'dominant', 'tsundere', 'jealous', 'angry',
  'thoughtful', 'serious', 'surprised', 'sad',
]);

export const VALID_STANCES = new Set([
  'willing', 'reluctant', 'negotiating', 'refusing', 'independent',
]);

export const DEFAULT_DIRECTOR_SCRIPT = {
  enabled: false,
  title: '',
  premise: '',
  pacing: 'natural', // 'slow' | 'natural' | 'fast'
  notes: '',
  beats: [],
  completed: false,
};

/**
 * Safely parses & normalizes a Conversation.directorScript JSON string or object.
 */
export function parseDirectorScript(raw) {
  if (!raw) return { ...DEFAULT_DIRECTOR_SCRIPT, beats: [] };
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return { ...DEFAULT_DIRECTOR_SCRIPT, beats: [] };
    }
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ...DEFAULT_DIRECTOR_SCRIPT, beats: [] };
  }

  const pacing = ['slow', 'natural', 'fast'].includes(parsed.pacing) ? parsed.pacing : 'natural';
  const rawBeats = Array.isArray(parsed.beats) ? parsed.beats : [];
  const validStatuses = new Set(['pending', 'active', 'done']);

  const beats = rawBeats
    .map((b, idx) => ({
      id: String(b?.id || `beat-${idx + 1}`),
      title: String(b?.title || '').trim(),
      description: String(b?.description || '').trim(),
      status: validStatuses.has(b?.status) ? b.status : 'pending',
    }))
    .filter((b) => b.title || b.description);

  // Guarantee at most one active beat when enabled and not all done
  if (beats.length > 0) {
    let foundActive = false;
    for (const b of beats) {
      if (b.status === 'active') {
        if (!foundActive) {
          foundActive = true;
        } else {
          b.status = 'pending';
        }
      }
    }
    const allDone = beats.every((b) => b.status === 'done');
    if (!foundActive && !allDone) {
      const firstPending = beats.find((b) => b.status === 'pending');
      if (firstPending) firstPending.status = 'active';
    }
  }

  const allBeatsDone = beats.length > 0 && beats.every((b) => b.status === 'done');

  return {
    enabled: Boolean(parsed.enabled) && !allBeatsDone,
    title: String(parsed.title || '').trim(),
    premise: String(parsed.premise || '').trim(),
    pacing,
    notes: String(parsed.notes || '').trim(),
    beats,
    completed: allBeatsDone ? true : Boolean(parsed.completed),
    updatedAt: parsed.updatedAt || null,
  };
}

/**
 * Checks whether a normalized directorScript has active playable direction.
 */
export function hasActiveDirectorScript(script) {
  if (!script || !script.enabled) return false;
  const hasBeats = Array.isArray(script.beats) && script.beats.some((b) => b.status !== 'done');
  return Boolean(script.premise || hasBeats);
}

/**
 * Builds the Story Director system-prompt block so the AI acts as an immersive actor
 * following the user's hidden screenplay without speedrunning or breaking character.
 */
export function buildDirectorSystemPrompt(script) {
  if (!hasActiveDirectorScript(script)) return '';

  const pacingGuide = {
    slow: 'SLOW-BURN DRAMATIS: Bangun suasana, emosi, dan ketegangan secara bertahap selama beberapa giliran. JANGAN buru-buru menyelesaikan tahapan dalam 1 balasan.',
    natural: 'NATURAL SEIMBANG: Biarkan emosi dan dialog mengalir organik; arahkan cerita maju ke target tahap begitu momennya terasa pas dan wajar.',
    fast: 'FOKUS PLOT PROAKTIF: Ambil inisiatif kuat di setiap balasan untuk segera menggerakkan kejadian dan dialog menuju tahap target secara lancar.',
  }[script.pacing] || '';

  const lines = [
    '[NASKAH SUTRADARA RAHASIA — MODE AKTOR (STORY DIRECTOR AKTIF)]',
    'User berperan sebagai Sutradara di balik layar dan kamu adalah AKTOR utama yang menghidupkan cerita ini secara alami, kreatif, dan 100% in-character.',
    'ATURAN AKTING SUTRADARA (WAJIB):',
    '- JANGAN PERNAH menyebut kata "skenario", "script", "naskah", "tahap", atau membocorkan arahan ini keluar karakter.',
    '- Improvisasikan sendiri dialog, ekspresi, detail ruangan, dan transisi emosi dengan inisiatifmu sendiri agar terasa hidup dan bukan sekadar membacakan ringkasan.',
    `- PACING SUTRADARA: ${pacingGuide}`,
  ];

  if (script.title) lines.push(`- JUDUL ARC CERITA: ${script.title}`);
  if (script.premise) {
    lines.push(`- GARIS BESAR ALUR & TARGET ENDING:\n  ${script.premise}`);
  }
  if (script.notes) {
    lines.push(`- CATATAN KHUSUS SUTRADARA (GAYA AKTING):\n  ${script.notes}`);
  }

  if (script.beats.length > 0) {
    const doneEntries = script.beats
      .map((b, idx) => ({ beat: b, num: idx + 1 }))
      .filter((entry) => entry.beat.status === 'done');
    const activeIdx = script.beats.findIndex((b) => b.status === 'active');
    const activeBeat = activeIdx >= 0 ? script.beats[activeIdx] : script.beats.find((b) => b.status === 'pending');
    const resolvedActiveIdx = activeBeat ? script.beats.indexOf(activeBeat) : -1;
    const nextBeat = resolvedActiveIdx >= 0 && resolvedActiveIdx + 1 < script.beats.length
      ? script.beats[resolvedActiveIdx + 1]
      : null;

    if (doneEntries.length > 0) {
      if (doneEntries.length > 4) {
        const olderDone = doneEntries.slice(0, -3);
        const recentDone = doneEntries.slice(-3);
        const olderSummary = olderDone
          .map(({ beat, num }) => `${num}. ${beat.title || beat.description.slice(0, 60)}`)
          .join(' → ');
        const recentDetail = recentDone
          .map(({ beat, num }) => `  ✓ ${num}. ${beat.title ? beat.title + ': ' : ''}${beat.description}`)
          .join('\n');
        lines.push(
          `- TAHAP YANG SUDAH TERJADI (KONTINUITAS — ${doneEntries.length} TAHAP SELESAI):\n` +
          `  ✓ Ringkasan Awal: ${olderSummary}\n` +
          `${recentDetail}`
        );
      } else {
        lines.push(
          `- TAHAP YANG SUDAH TERJADI (KONTINUITAS):\n` +
          doneEntries.map(({ beat, num }) => `  ✓ ${num}. ${beat.title ? beat.title + ': ' : ''}${beat.description}`).join('\n')
        );
      }
    }

    if (activeBeat) {
      const beatNum = resolvedActiveIdx + 1;
      lines.push(
        `- 🎯 FOKUS TAHAP AKTIF SEKARANG (Tahap ${beatNum}/${script.beats.length}${activeBeat.title ? ' — ' + activeBeat.title : ''}):\n` +
        `  ${activeBeat.description || activeBeat.title}`
      );
      if (nextBeat) {
        lines.push(
          `- ⏭️ INTIPAN TAHAP BERIKUTNYA (JANGAN LOMPAT KE SINI DULU! Hanya sebagai arah bangun emosi):\n` +
          `  ${nextBeat.title ? nextBeat.title + ': ' : ''}${nextBeat.description}`
        );
      }
      lines.push(
        `- ATURAN ANTI-SPEEDRUN & CHECKPOINT:\n` +
        `  Fokus mainkan TAHAP AKTIF SEKARANG dengan utuh. DILARANG melompati langsung ke tahap berikutnya dalam balasan yang sama!\n` +
        `  HANYA JIKA di dalam balasanmu kali ini kejadian pada TAHAP AKTIF benar-benar sudah tuntas terlaksana secara alami, tambahkan 1 baris tersembunyi di paling akhir: [BEAT: NEXT] (jika belum selesai, JANGAN tulis tag ini).`
      );
    }
  } else if (script.premise) {
    lines.push(
      `- ATURAN ANTI-SPEEDRUN & RESOLUSI:\n` +
      `  Bangun cerita secara bertahap menuju target di atas, JANGAN menamatkan seluruh konflik dan ending sekaligus dalam 1 balasan!\n` +
      `  HANYA JIKA target ending dari naskah di atas benar-benar sudah tercapai tuntas di balasan ini, tambahkan 1 baris tersembunyi di paling akhir: [DIRECTOR_DONE].`
    );
  }

  return `\n\n${lines.join('\n')}`;
}

/**
 * Advances the director script state when the AI emits [BEAT: NEXT] or [DIRECTOR_DONE].
 */
export function advanceDirectorScript(script, signalType) {
  if (!hasActiveDirectorScript(script)) {
    return { updatedScript: script, changed: false, eventLabel: '' };
  }

  const next = {
    ...script,
    beats: script.beats.map((b) => ({ ...b })),
    updatedAt: new Date().toISOString(),
  };

  if (next.beats.length > 0) {
    const activeIdx = next.beats.findIndex((b) => b.status === 'active');
    const idx = activeIdx >= 0 ? activeIdx : next.beats.findIndex((b) => b.status === 'pending');
    if (idx === -1) return { updatedScript: script, changed: false, eventLabel: '' };

    const finishedBeat = next.beats[idx];
    next.beats[idx].status = 'done';

    const nextPendingIdx = next.beats.findIndex((b, i) => i > idx && b.status === 'pending');
    if (nextPendingIdx !== -1 && signalType !== 'DIRECTOR_DONE') {
      next.beats[nextPendingIdx].status = 'active';
      const upcoming = next.beats[nextPendingIdx];
      return {
        updatedScript: next,
        changed: true,
        eventLabel: `🎬 Tahap ${idx + 1} selesai → Lanjut Tahap ${nextPendingIdx + 1}${upcoming.title ? `: ${upcoming.title}` : ''}`,
      };
    }

    // Reached final beat — arc completed!
    next.enabled = false;
    next.completed = true;
    return {
      updatedScript: next,
      changed: true,
      eventLabel: `🎬 Naskah Sutradara${next.title ? ` "${next.title}"` : ''} selesai! (Tahap terakhir "${finishedBeat.title || idx + 1}" tercapai)`,
    };
  }

  // Premise-only mode
  if (signalType === 'DIRECTOR_DONE' || signalType === 'BEAT_NEXT') {
    next.enabled = false;
    next.completed = true;
    return {
      updatedScript: next,
      changed: true,
      eventLabel: `🎬 Target ending Naskah Sutradara${next.title ? ` "${next.title}"` : ''} telah tercapai!`,
    };
  }

  return { updatedScript: script, changed: false, eventLabel: '' };
}

const REFUSAL_PATTERNS = [
  /^(I cannot|I am unable to|I'm unable to|I cannot fulfill|I cannot generate|I cannot participate|I cannot engage|I must decline|I'm sorry|I apologize|Maaf,?\s*(saya|aku)\s*(tidak dapat|tidak bisa)|Sebagai\s+(model AI|asisten AI|AI|language model))/i,
  /(cannot fulfill this request|goes against my operational guidelines|against my programming|tidak dapat memenuhi permintaan|tidak bisa melanjutkan adegan ini|elemen lain, seperti|topik lain yang ingin|kita bisa melanjutkan cerita dengan)/i,
];

export function isAiRefusalText(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return false;
  return REFUSAL_PATTERNS.some((re) => re.test(trimmed));
}

// Single-asterisk thought matcher (never matches **...**)
const SINGLE_ASTERISK_RE = /(?<!\*)\*(?!\*)([^*\n]+?)(?<!\*)\*(?!\*)/g;

// Telepathy / intentional mind-link exceptions (for fantasy settings like soul-bonds)
const TELEPATHY_EXPLICIT_RE = /\b(telepati|telepathy|ikatan\s*(jiwa|batin)|suara\s*batin|kirim\s*(pikiran|pesan\s*batin|sinyal)|lewat\s*(rune|batin|pikiran)|bicara\s*di\s*(pikiran|batin))\b/i;

// Covert / occluded physical action cues inside **...**
const COVERT_ACTION_RE = /(sembunyi|sembunyiin|disembunyi|menyembunyi|ngumpet|umpet|umpetin|diam[\s-]*diam|diem[\s-]*diem|belakang\s*(punggung|badan|tubuh)|dal[ae]m\s*(saku|kantong|tas|laci|kotak|jaket)|bawah\s*(meja|bantal|selimut|kasur)|pura[\s-]*pura|tanpa\s*(sepengetahuan|ketahuan|ketauan)|nyelipin|selipin|tutupin|nutupin|ngintip\s*diam|bohong|rahasia|di\s*balik\s*(punggung|jaket|baju|tas))/i;

// Masks explicit hidden objects behind back / inside pocket / bag / under table so LLM cannot cheat
// Carefully excludes visible body/expression words like wajah, muka, pipi, senyum, air mata
const HIDDEN_OBJECT_CLAUSE_RE = /(\b(?:nyembunyiin|sembunyiin|menyembunyikan|ngumpetin|umpetin|nyelipin|selipin|masukin|masukkan|simpan|nyimpen)\s+)([^.,!?\n*]{2,60}?)(\s+(?:ke\s+|di\s+)?(?:belakang\s+(?:punggung|badan|tubuh)|dal[ae]m\s+(?:saku|kantong|tas|laci|kotak|jaket)|bawah\s+(?:meja|bantal|kasur)))/gi;
const VISIBLE_BODY_EXPRESSION_RE = /\b(wajah|muka|pipi|kepala|mata|tangan|badan|tubuh|senyum|tawa|tangis|air\s*mata|malu|rona)\b/i;

const STOPWORDS = new Set([
  'yang', 'sama', 'kamu', 'banget', 'dulu', 'lagi', 'buat', 'bisa', 'jadi',
  'kalo', 'kalau', 'tapi', 'udah', 'sudah', 'nggak', 'enggak', 'tidak', 'sambil',
  'dengan', 'terus', 'bikin', 'lihat', 'liat', 'bilang', 'ngomong', 'pake',
  'pakai', 'kayak', 'seperti', 'masih', 'cuma', 'doang', 'sayang', 'tuan',
  'nanti', 'ntar', 'bentar', 'sekarang', 'baru', 'lebih', 'agak', 'sedikit',
  'dikit', 'pelan', 'lembut', 'manja', 'tanya', 'ucap', 'bisik', 'jawab',
  'seru', 'gumam', 'kekeh', 'gerutu', 'sini', 'situ', 'sana', 'gini', 'gitu',
  'atau', 'juga', 'karena', 'gara', 'biar', 'sampai', 'sampe', 'akan', 'bakalan',
  'bakal', 'harus', 'wajib', 'jangan', 'bukan', 'emang', 'emangnya', 'beneran',
  'bener', 'malah', 'justru', 'sendiri', 'semua', 'satu', 'kedua', 'balik',
  'arah', 'dekat', 'deket', 'bagian', 'dalam', 'dalem', 'atas', 'bawah',
  'depan', 'belakang', 'samping', 'ketika', 'saat', 'waktu', 'pada', 'dari',
  'untuk', 'oleh', 'atau', 'meski', 'walau', 'walaupun', 'sebelum', 'setelah',
  'habis', 'abis', 'udah', 'nih', 'sih', 'deh', 'kok', 'kan', 'dong', 'lho',
  'ya', 'aku', 'kamu', 'kita', 'dia', 'mereka', 'ini', 'itu', 'ada', 'mau',
  'tau', 'tahu', 'aja', 'saja', 'pun', 'langsung', 'tiba', 'mulai', 'makin',
  'tetep', 'tetap', 'bikin', 'rasanya', 'kerasa', 'terasa', 'keliatan', 'terlihat',
  'wajah', 'mata', 'bibir', 'tangan', 'jari', 'tubuh', 'badan', 'kepala', 'hati',
  'bahu', 'lewat', 'ungu', 'merah', 'biru', 'putih', 'hitam', 'pipi', 'dada',
  'punggung', 'lengan', 'leher', 'dagu', 'hidung', 'rambut', 'telinga', 'pinggang',
  'perut', 'paha', 'lutut', 'kaki', 'mulut', 'suara', 'napas', 'senyum', 'tatapan',
  'ekspresi', 'nada', 'menit', 'detik', 'hari', 'malam', 'malem', 'siang', 'pagi', 'sore',
]);

const KNOWN_CLICHE_PATTERNS = [
  { label: 'dada bidang', re: /\bdada\s+bidang/i },
  { label: 'pipi gembul', re: /\bpipi\s+gembul/i },
  { label: 'mata ungu', re: /\bmata\s+ungu/i },
  { label: 'manik mata', re: /\bmanik\s+mata/i },
  { label: 'senyum jahil', re: /\bsenyum\s+jahil/i },
  { label: 'nyenderin punggung / menyandarkan punggung', re: /(nyenderin|menyandarkan)\s+punggung/i },
  { label: 'nyenderin kepala / menyandarkan kepala', re: /(nyenderin|menyandarkan)\s+kepala/i },
  { label: 'ngelirik lewat bahu / noleh lewat bahu', re: /(ngelirik|melirik|noleh|menoleh)[^.,\n]{0,25}lewat\s+bahu/i },
  { label: 'rona merah tipis / memerah padam', re: /(rona\s+merah\s+tipis|memerah\s+padam)/i },
  { label: 'menghela napas panjang', re: /\bmenghela\s+napas\s+panjang/i },
  { label: 'menyeringai sinis / tipis', re: /\bmenyeringai\s+(sinis|tipis|licik)/i },
  { label: 'bibir bawah digigit', re: /(menggigit|gigit)\s+(pelan\s+)?bibir\s+bawah/i },
];

/**
 * Redacts unspoken user inner thoughts (*...*) and masks explicitly hidden objects
 * in the LLM-bound copy ONLY (database & UI remain 100% untouched).
 */
export function sanitizeUserMessageForAi(rawContent) {
  const original = String(rawContent || '');
  if (!original.trim()) {
    return { text: original, hadRedactedThought: false, hadCovertAction: false, hadMaskedObject: false };
  }

  // Never alter system directives or server-generated D20 dice roll lines
  if (
    original.startsWith('[DIRECTOR EVENT') ||
    original.startsWith('[Lanjutkan]') ||
    original.startsWith('*Melakukan aksi:')
  ) {
    return { text: original, hadRedactedThought: false, hadCovertAction: false, hadMaskedObject: false };
  }

  let text = original;
  let hadRedactedThought = false;
  let hadCovertAction = false;
  let hadMaskedObject = false;

  const isExplicitTelepathy = TELEPATHY_EXPLICIT_RE.test(original);

  // 1. Redact unspoken single-asterisk user thoughts (*...*) unless telepathy is explicitly invoked
  if (!isExplicitTelepathy && SINGLE_ASTERISK_RE.test(text)) {
    SINGLE_ASTERISK_RE.lastIndex = 0;
    text = text.replace(SINGLE_ASTERISK_RE, (match, inner) => {
      const innerTrim = inner.trim();
      if (!innerTrim || innerTrim.startsWith('Melakukan aksi:')) {
        return match;
      }
      hadRedactedThought = true;
      return '';
    });
    text = text.replace(/\s{2,}/g, ' ').trim();
    if (!text) {
      text = '**User hanya terdiam sejenak dengan ekspresi yang sulit ditebak.**';
    }
  }

  // 2. Inspect **...** physical action blocks for covert/hidden cues & mask hidden object names
  const boldBlocks = text.match(/\*\*[\s\S]*?\*\*/g) || [];
  if (boldBlocks.some((blk) => COVERT_ACTION_RE.test(blk))) {
    hadCovertAction = true;
  }

  if (hadCovertAction) {
    text = text.replace(/\*\*([\s\S]*?)\*\*/g, (fullMatch, inner) => {
      HIDDEN_OBJECT_CLAUSE_RE.lastIndex = 0;
      const replaced = inner.replace(HIDDEN_OBJECT_CLAUSE_RE, (m, verb, obj, loc) => {
        if (VISIBLE_BODY_EXPRESSION_RE.test(obj)) {
          return m;
        }
        hadMaskedObject = true;
        return `${verb}[sesuatu yang tersembunyi dari pandanganmu]${loc}`;
      });
      return `**${replaced}**`;
    });
  }

  return { text, hadRedactedThought, hadCovertAction, hadMaskedObject };
}

function normalizeStem(word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length < 4) return '';
  // Group common Indonesian verb prefixes/suffixes for massage/eat/etc.
  if (/^(me|di|pe|ng)?(pijit|mijit|pijat|mijat)/.test(w)) return 'pijat/mijit';
  if (/^(me|di|ber)?(berangkat|jalan|cabut)/.test(w)) return 'berangkat/cabut';
  if (/^(me|di)?(makan|sarapan|suap)/.test(w)) return 'makan/sarapan';
  if (/^(me|di)?(mandi|shower)/.test(w)) return 'mandi';
  if (/^(me|di)?(tidur|rebah)/.test(w)) return 'tidur/rebahan';
  if (/^(me|di)?(elus|ngusap|usap|belai)/.test(w)) return 'elus/usap';
  if (/^(me|di)?(cium|kecup|lumat)/.test(w)) return 'cium';
  if (/^(me|di)?(peluk|meluk|dekap)/.test(w)) return 'peluk';
  if (/^(me|di)?(lanjut|terusin|teruskan)/.test(w)) return 'lanjutin/terusin';
  if (STOPWORDS.has(w)) return '';
  return w;
}

function extractClosingStems(content) {
  const cleaned = String(content || '').trim();
  if (!cleaned) return new Set();
  // Focus on the last 35% of the message (minimum 180 chars) where closing loops happen
  const tailStart = Math.max(0, Math.min(cleaned.length - 180, Math.floor(cleaned.length * 0.65)));
  const tail = cleaned.slice(tailStart);
  const words = tail.split(/[^a-zA-Z]+/).filter(Boolean);
  const stems = new Set();
  for (const w of words) {
    const s = normalizeStem(w);
    if (s) stems.add(s);
  }
  return stems;
}

function countParagraphs(content) {
  return String(content || '')
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean).length;
}

function hasSingleAsteriskThought(content) {
  SINGLE_ASTERISK_RE.lastIndex = 0;
  return SINGLE_ASTERISK_RE.test(String(content || ''));
}

/**
 * Analyzes recent conversation turns to detect repetitive loops, overused clichés,
 * inner-monologue fatigue, and static paragraph rhythm.
 */
export function analyzeConversationDynamics(history = []) {
  const aiMessages = history.filter((m) => m.role === 'ai' || m.role === 'assistant');
  const userMessages = history.filter((m) => m.role === 'user');
  const recentAi = aiMessages.slice(-4);
  const lastThreeAi = aiMessages.slice(-3);
  const lastUser = userMessages[userMessages.length - 1];

  // 1. Detect repetitive closing activity/request loops across recent AI turns
  const stemCounts = new Map();
  for (const msg of recentAi) {
    const stems = extractClosingStems(msg.content);
    for (const s of stems) {
      stemCounts.set(s, (stemCounts.get(s) || 0) + 1);
    }
  }

  const repeatedTerms = [];
  for (const [stem, count] of stemCounts.entries()) {
    // Require >= 3 out of last 4 turns, or >= 2 for explicit grouped action stems
    if (count >= 3 || (count >= 2 && stem.includes('/'))) {
      repeatedTerms.push({ stem, count, isAction: stem.includes('/') });
    }
  }
  repeatedTerms.sort((a, b) => Number(b.isAction) - Number(a.isAction) || b.count - a.count);
  const topRepeatedTerms = repeatedTerms.slice(0, 4).map((x) => x.stem);

  // 2. Detect overused gesture clichés in last 3 AI turns
  const repeatedCliches = [];
  for (const { label, re } of KNOWN_CLICHE_PATTERNS) {
    const hits = lastThreeAi.filter((m) => re.test(m.content || '')).length;
    if (hits >= 2) {
      repeatedCliches.push(label);
    }
  }

  // 3. Detect inner monologue (*...*) fatigue
  const recentThoughtCount = lastThreeAi.filter((m) => hasSingleAsteriskThought(m.content)).length;
  const suppressInnerMonologue = lastThreeAi.length >= 2 && recentThoughtCount >= 2;

  // 4. Detect uniform paragraph template & short user banter
  const lastParaCounts = lastThreeAi.map((m) => countParagraphs(m.content));
  const uniformParagraphTemplate =
    lastParaCounts.length === 3 &&
    lastParaCounts[0] >= 2 &&
    lastParaCounts.every((c) => c === lastParaCounts[0]);

  const lastUserPlain = String(lastUser?.content || '')
    .replace(/\*\*[\s\S]*?\*\*/g, '')
    .replace(SINGLE_ASTERISK_RE, '')
    .trim();
  const isShortCasualUserTurn =
    lastUserPlain.length > 0 &&
    lastUserPlain.length <= 85 &&
    !String(lastUser?.content || '').startsWith('[DIRECTOR EVENT');

  // 5. Periodic subtle living-world spontaneity beat (every 4th AI turn when not looping)
  const triggerSpontaneityBeat = aiMessages.length >= 4 && aiMessages.length % 4 === 0;

  return {
    aiTurnCount: aiMessages.length,
    loopDetected: topRepeatedTerms.length > 0,
    repeatedTerms: topRepeatedTerms,
    repeatedCliches: repeatedCliches.slice(0, 4),
    suppressInnerMonologue,
    uniformParagraphTemplate,
    uniformParaCount: lastParaCounts[0] || 2,
    isShortCasualUserTurn,
    triggerSpontaneityBeat,
  };
}

/**
 * Prepares sanitized LLM history + a concise, turn-specific dynamic reminder
 * shared consistently across Universal Proxy, 9Router, and Official Gemini/Vertex AI.
 */
export function prepareRoleplayContext({
  history = [],
  character = {},
  persona = {},
  affinity,
  currentMood = 'neutral',
  currentStance = 'willing',
  isEventTrigger = false,
  diceRoll = null,
  directorScript = null,
}) {
  let latestUserMeta = { hadRedactedThought: false, hadCovertAction: false, hadMaskedObject: false };

  // Find index of the last user message so we track its metagaming signals
  let lastUserIdx = -1;
  for (let i = history.length - 1; i >= 0; i--) {
    if (history[i].role === 'user') {
      lastUserIdx = i;
      break;
    }
  }

  const sanitizedHistory = history.map((msg, idx) => {
    if (msg.role !== 'user') {
      return { role: msg.role, content: msg.content };
    }
    const result = sanitizeUserMessageForAi(msg.content);
    if (idx === lastUserIdx) {
      latestUserMeta = result;
    }
    return { role: msg.role, content: result.text };
  });

  const dynamics = analyzeConversationDynamics(history);
  const charName = character?.name || 'AI';
  const userTarget = persona?.name ? ` Lawan bicara: "${persona.name}".` : '';
  const stanceLabel = String(currentStance || 'willing').toUpperCase();
  const moodLabel = String(currentMood || 'neutral').toUpperCase();

  const lines = [
    `[PENGARAH ADEGAN DINAMIS — "${charName}".${userTarget}]`,
    `- FORMAT & BAHASA: Dialog di "..." (DI LUAR **...**), aksi fisik di **...**. Pakai Bahasa Indonesia lisan yang santai & natural di dialog maupun narasi aksi (hindari bahasa baku kaku dan akhiran -ku/-mu jika karakter bergaya santai). Jangan kontrol aksi/dialog User.`,
    `- PSIKOLOGI & OTONOMI: Afinitas ${affinity ?? 20}%, Mood ${moodLabel}, Stance ${stanceLabel}. Punya kehendak bebas (bukan yes-man); jika REFUSING/NEGOTIATING/RELUCTANT jangan langsung luluh oleh 1 bujukan biasa.`,
  ];

  // Dynamic Anti-Metagaming alert (triggered whenever user hid something or thought silently)
  if (latestUserMeta.hadCovertAction || latestUserMeta.hadRedactedThought) {
    lines.push(
      `- BATAS PANCA INDRA (ANTI-METAGAMING MUTLAK!): Karaktermu BUKAN pembaca pikiran dan TIDAK punya mata tembus pandang! Reaksimu HANYA boleh berdasarkan ucapan terdengar dan gerak fisik luar yang tampak dari posisimu. DILARANG KERAS menyebut, mengetahui, mencium, atau "kebetulan menebak tepat" objek/rahasia tersembunyi atau isi hati User sebelum User sendiri yang menunjukkannya!`
    );
  } else {
    lines.push(
      `- BATAS PANCA INDRA: Kamu hanya tahu apa yang benar-benar terlihat/terdengar dari posisi karaktermu — jangan membaca pikiran atau menebak tepat hal tersembunyi User.`
    );
  }

  // Dynamic Scene Pacing vs Anti-Loop Switch
  if (dynamics.loopDetected) {
    lines.push(
      `- PUTUS LOOP & PROGRESI MIKRO: Aktivitas/topik (${dynamics.repeatedTerms.join(', ')}) sudah diulang terus di beberapa balasan terakhir. JANGAN menutup balasan dengan menyuruh/menagih aktivitas itu lagi! Biarkan aksi kecil itu selesai/mereda alami, fokus ke inti obrolan User, atau hadirkan variasi spontan kecil di ruangan ini TANPA time-skip.`
    );
  } else {
    lines.push(
      `- PACING ADEGAN: Nikmati momen saat ini tanpa time-skip sepihak atau buru-buru menyuruh pindah tempat — namun aksi fisik kecil di tempat boleh selesai alami jika sudah cukup, tidak perlu diulang-ulang.`
    );
  }

  // Anti-cliché reminder
  if (dynamics.repeatedCliches.length > 0) {
    lines.push(
      `- HINDARI GESTUR KLISÉ BERULANG: Frasa (${dynamics.repeatedCliches.join(', ')}) baru saja sering dipakai. Gunakan gerak tubuh & deskripsi yang segar.`
    );
  }

  // Inner monologue restraint to restore mystery & unpredictability
  if (dynamics.suppressInnerMonologue) {
    lines.push(
      `- MISTERI TANPA SPOILER BATIN: Di balasan ini, JANGAN pakai monolog batin *...* (sudah terlalu sering bocor di pesan terakhir). Biarkan User menebak perasaanmu dari ekspresi, intonasi, dan tindakan fisik saja.`
    );
  } else {
    lines.push(
      `- MONOLOG BATIN: Gunakan *...* hanya sesekali bila ada kontras batin yang tajam — tidak wajib ada di setiap balasan.`
    );
  }

  // Rhythm & anti-template variation
  if (!isEventTrigger && !diceRoll) {
    if (dynamics.isShortCasualUserTurn) {
      lines.push(
        `- RITME SINGKAT & NATURAL: Pesan User singkat/santai. Balas 1 paragraf padat yang tajam dan hidup (tidak perlu selalu 2–3 paragraf panjang atau diakhiri pertanyaan balik).`
      );
    } else if (dynamics.uniformParagraphTemplate) {
      lines.push(
        `- VARIASI STRUKTUR: ${dynamics.uniformParaCount} balasan terakhirmu memakai pola paragraf yang sama persis. Ubah panjang & gaya penutupmu kali ini agar tidak terasa template.`
      );
    }
  }

  if (dynamics.triggerSpontaneityBeat && !dynamics.loopDetected && !diceRoll) {
    lines.push(
      `- INISIATIF HIDUP: Boleh selipkan 1 detail kecil spontan yang realistis dan tak terduga sesuai suasana/karakter (celetukan random, kebiasaan unik, reaksi fisik kecil, atau detail lingkungan sekitar) tanpa melompati waktu.`
    );
  }

  // Active Story Director turn reminder (keeps the actor aligned without needing user puppeting)
  if (hasActiveDirectorScript(directorScript)) {
    const activeBeatIdx = directorScript.beats.findIndex((b) => b.status === 'active');
    if (activeBeatIdx !== -1) {
      const activeBeat = directorScript.beats[activeBeatIdx];
      const beatSummary = `${activeBeat.title ? activeBeat.title + ' — ' : ''}${activeBeat.description}`.slice(0, 220);
      lines.push(
        `- 🎬 ARAHAN SUTRADARA AKTIF (Tahap ${activeBeatIdx + 1}/${directorScript.beats.length}): Arahkan aktingmu secara alami menuju "${beatSummary}". Jangan speedrun ke tahap berikutnya; tulis [BEAT: NEXT] di paling akhir HANYA jika tahap ini benar-benar sudah tuntas di balasan ini.`
      );
    } else if (directorScript.premise) {
      lines.push(
        `- 🎬 ARAHAN SUTRADARA AKTIF: Arahkan cerita secara bertahap & natural sesuai naskah sutradara (tanpa speedrun). Tulis [DIRECTOR_DONE] di paling akhir HANYA jika target ending sudah tercapai tuntas.`
      );
    }
  }

  lines.push(
    `- TAG WAJIB (3 baris paling akhir): [MOOD: neutral|happy|loving|passionate|flustered|clingy|smirk|playful|dominant|tsundere|jealous|angry|thoughtful|serious|surprised|sad], [AFFINITY: 0|+1|+2|-1|-2], [STANCE: willing|reluctant|negotiating|refusing|independent].`
  );

  return {
    sanitizedHistory,
    dynamicTurnReminder: `\n\n${lines.join('\n')}`,
    dynamics,
    latestUserMeta,
  };
}
