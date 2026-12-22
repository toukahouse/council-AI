import express from 'express';
import cors from 'cors';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import pg from 'pg';
import * as dotenv from 'dotenv';
import { spawn } from 'child_process';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  prepareRoleplayContext,
  isAiRefusalText,
  VALID_MOODS,
  VALID_STANCES,
  parseDirectorScript,
  hasActiveDirectorScript,
  getActiveBeatGateState,
  buildDirectorSystemPrompt,
  advanceDirectorScript,
  processDirectorTurn,
} from './roleplay_engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

dotenv.config();

const connectionString = process.env.DATABASE_URL;
const pool = new pg.Pool({ 
  connectionString,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 25000,
  keepAlive: true,
  keepAliveInitialDelayMillis: 10000,
});

pool.on('error', (err) => {
  console.error('Unexpected idle client error on pg pool:', err.message);
});

// Auto-migrate missing columns directly in PostgreSQL on startup
async function autoMigrateDb() {
  try {
    await pool.query(`
      ALTER TABLE "Character" ADD COLUMN IF NOT EXISTS "traits" TEXT;
      ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "diceRoll" TEXT;
      ALTER TABLE "Message" ADD COLUMN IF NOT EXISTS "thoughtProcess" TEXT;
      ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "affinity" INTEGER DEFAULT 20;
      ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "currentMood" TEXT DEFAULT 'neutral';
      ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "currentStance" TEXT DEFAULT 'willing';
      ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "roleplayTime" TEXT DEFAULT '12:00';
      ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "roleplayDate" TEXT DEFAULT '';
      ALTER TABLE "Conversation" ADD COLUMN IF NOT EXISTS "directorScript" TEXT;
    `);
    console.log('[DB Sync] PostgreSQL schema columns checked and up-to-date.');
  } catch (err) {
    console.warn('[DB Sync Note]', err.message);
  }
}
autoMigrateDb();

const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const app = express();
const port = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ limit: '10mb', extended: true }));

// ==========================================
// CHARACTER ROUTES
// ==========================================

// Get all characters
app.get('/api/characters', async (req, res) => {
  try {
    const characters = await prisma.character.findMany();
    res.json(characters);
  } catch (error) {
    console.error("Error fetching characters with default select:", error.message);
    try {
      // Resilient fallback: fetch standard fields in case 'traits' column hasn't been migrated yet
      const fallbackCharacters = await prisma.character.findMany({
        select: {
          id: true,
          name: true,
          avatar: true,
          greeting: true,
          shortDesc: true,
          systemPrompt: true,
          personality: true,
          traits: true,
          sampleDialog: true,
          createdAt: true
        }
      });
      return res.json(fallbackCharacters);
    } catch (fallbackErr) {
      console.error("Critical error fetching characters:", fallbackErr.message);
    }
    res.status(500).json({ error: "Failed to fetch characters" });
  }
});

// Create a new character
app.post('/api/characters', async (req, res) => {
  try {
    const character = await prisma.character.create({
      data: req.body,
    });
    res.json(character);
  } catch (error) {
    console.error("Error creating character:", error);
    res.status(500).json({ error: "Failed to create character" });
  }
});

// Get a single character by ID
app.get('/api/characters/:id', async (req, res) => {
  try {
    const character = await prisma.character.findUnique({
      where: { id: req.params.id },
    });
    if (character) {
      res.json(character);
    } else {
      res.status(404).json({ error: "Character not found" });
    }
  } catch (error) {
    console.error("Error fetching character:", error.message);
    try {
      const fallbackChar = await prisma.character.findUnique({
        where: { id: req.params.id },
        select: {
          id: true,
          name: true,
          avatar: true,
          greeting: true,
          shortDesc: true,
          systemPrompt: true,
          personality: true,
          traits: true,
          sampleDialog: true,
          createdAt: true
        }
      });
      if (fallbackChar) return res.json(fallbackChar);
      return res.status(404).json({ error: "Character not found" });
    } catch (fallbackErr) {
      console.error("Fallback character detail error:", fallbackErr.message);
    }
    res.status(500).json({ error: "Failed to fetch character" });
  }
});

// Update a character
app.put('/api/characters/:id', async (req, res) => {
  try {
    const character = await prisma.character.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(character);
  } catch (error) {
    console.error("Error updating character:", error);
    res.status(500).json({ error: "Failed to update character" });
  }
});

// Delete a character
app.delete('/api/characters/:id', async (req, res) => {
  try {
    await prisma.character.delete({
      where: { id: req.params.id },
    });
    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting character:", error);
    res.status(500).json({ error: "Failed to delete character" });
  }
});



// ==========================================
// CONVERSATION ROUTES
// ==========================================

// Get conversations with their last message info
app.get('/api/conversations', async (req, res) => {
  try {
    const conversations = await prisma.conversation.findMany({
      include: {
        character: true,
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        }
      },
      orderBy: {
        updatedAt: 'desc'
      }
    });

    res.json(conversations);
  } catch (error) {
    console.error("Error fetching conversations:", error);
    res.status(500).json({ error: "Failed to fetch conversations" });
  }
});

// Get the most recent conversation for a character
app.get('/api/characters/:characterId/recent-conversation', async (req, res) => {
  try {
    const conversation = await prisma.conversation.findFirst({
      where: { characterId: req.params.characterId },
      orderBy: { updatedAt: 'desc' },
      include: { character: true }
    });
    res.json(conversation); // returns null if not found
  } catch (error) {
    console.error("Error fetching recent conversation:", error);
    res.status(500).json({ error: "Failed to fetch recent conversation", details: error.message });
  }
});

// Get a single conversation by ID
app.get('/api/conversations/:id', async (req, res) => {
  try {
    const conversation = await prisma.conversation.findUnique({
      where: { id: req.params.id },
      include: { character: true }
    });
    if (conversation) {
      res.json(conversation);
    } else {
      res.status(404).json({ error: "Conversation not found" });
    }
  } catch (error) {
    console.error("Error fetching conversation:", error);
    res.status(500).json({ error: "Failed to fetch conversation" });
  }
});

// Create a new conversation session for a character
app.post('/api/conversations', async (req, res) => {
  try {
    const { characterId } = req.body;
    const conversation = await prisma.conversation.create({
      data: { characterId },
      include: { character: true }
    });
    res.json(conversation);
  } catch (error) {
    console.error("Error creating conversation:", error);
    res.status(500).json({ error: "Failed to create conversation", details: error.message });
  }
});

// Update conversation time and date
app.put('/api/conversations/:id/time', async (req, res) => {
  try {
    const { roleplayTime, roleplayDate } = req.body;
    const conversation = await prisma.conversation.update({
      where: { id: req.params.id },
      data: { roleplayTime, roleplayDate }
    });
    res.json(conversation);
  } catch (error) {
    console.error("Error updating conversation time:", error);
    res.status(500).json({ error: "Failed to update conversation time" });
  }
});

// Update conversation affinity, mood, and stance manually
app.put('/api/conversations/:id/affinity', async (req, res) => {
  try {
    const { affinity, currentMood, currentStance } = req.body;
    const dataToUpdate = {};
    if (affinity !== undefined) dataToUpdate.affinity = parseInt(affinity, 10);
    if (currentMood !== undefined) dataToUpdate.currentMood = currentMood;
    if (currentStance !== undefined) dataToUpdate.currentStance = currentStance;

    const conversation = await prisma.conversation.update({
      where: { id: req.params.id },
      data: dataToUpdate
    });
    res.json(conversation);
  } catch (error) {
    console.error("Error updating conversation affinity:", error);
    res.status(500).json({ error: "Failed to update conversation affinity" });
  }
});

// Get Story Director script for a conversation
app.get('/api/conversations/:id/director-script', async (req, res) => {
  try {
    const conversation = await prisma.conversation.findUnique({
      where: { id: req.params.id },
      select: { id: true, directorScript: true }
    });
    if (!conversation) return res.status(404).json({ error: "Conversation not found" });
    res.json(parseDirectorScript(conversation.directorScript));
  } catch (error) {
    console.error("Error fetching director script:", error);
    res.status(500).json({ error: "Failed to fetch director script" });
  }
});

// Update Story Director script for a conversation
app.put('/api/conversations/:id/director-script', async (req, res) => {
  try {
    const normalized = parseDirectorScript({
      ...(req.body || {}),
      updatedAt: new Date().toISOString(),
    });
    await prisma.conversation.update({
      where: { id: req.params.id },
      data: { directorScript: JSON.stringify(normalized) }
    });
    res.json(normalized);
  } catch (error) {
    console.error("Error saving director script:", error);
    res.status(500).json({ error: "Failed to save director script" });
  }
});

// Auto-generate structured sequential Story Director beats from a freeform premise & ending
// Supports beatCount: 'auto' (AI chooses 3–15) or integer 2–15, plus mode: 'replace' | 'append'
app.post('/api/conversations/:id/director-script/generate-beats', async (req, res) => {
  try {
    const conversationId = req.params.id;
    const {
      premise,
      title,
      notes,
      pacing,
      beatCount,
      mode = 'replace',
      existingBeats = [],
      continuationIdea = '',
      apiSettings,
    } = req.body || {};

    const isAppend = mode === 'append';
    const cleanPremise = String(premise || '').trim();
    const cleanContinuation = String(continuationIdea || '').trim();
    const sanitizedExisting = Array.isArray(existingBeats)
      ? existingBeats
          .map((b, idx) => ({
            num: idx + 1,
            title: String(b?.title || '').trim(),
            description: String(b?.description || '').trim(),
            status: ['done', 'active', 'pending'].includes(b?.status) ? b.status : 'pending',
          }))
          .filter((b) => b.title || b.description)
      : [];

    if (!isAppend && !cleanPremise) {
      return res.status(400).json({ error: 'Isi dulu kotak "Garis Besar Alur & Target Ending" sebelum membuat tahapan otomatis.' });
    }
    if (isAppend && !cleanContinuation && !cleanPremise && sanitizedExisting.length === 0) {
      return res.status(400).json({ error: 'Tulis ide lanjutan atau isi garis besar cerita terlebih dahulu.' });
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { character: true }
    });
    if (!conversation) return res.status(404).json({ error: 'Conversation not found' });

    // Grab recent 6 messages so generated beats continue seamlessly from current scene
    const recentDesc = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: 6,
    });
    const recentMsgs = recentDesc.reverse();
    const recentContext = recentMsgs.length > 0
      ? recentMsgs.map((m) => `[${m.role === 'ai' ? conversation.character.name : 'User'}]: ${m.content.slice(0, 320)}`).join('\n')
      : '(Belum ada percakapan sebelumnya — mulai dari awal adegan.)';

    const isAutoCount = beatCount === 'auto' || beatCount === 0 || beatCount === '0' || beatCount == null || beatCount === '';
    const MAX_BEATS_PER_GEN = 15;
    const targetCount = isAutoCount
      ? null
      : Math.min(Math.max(parseInt(beatCount, 10) || 4, isAppend ? 2 : 3), MAX_BEATS_PER_GEN);

    const charName = conversation.character?.name || 'Karakter';
    const pacingLabel = pacing === 'slow' ? 'Slow-Burn Dramatis' : pacing === 'fast' ? 'Cepat & Fokus Plot' : 'Natural Seimbang';

    const countDirective = isAutoCount
      ? `Tentukan sendiri jumlah tahapan yang PALING IDEAL (antara 3 hingga 15 tahap) sesuai kompleksitas dan panjang alur cerita dari User:
  - Alur pendek/sederhana (1 adegan/konflik kecil): 3–5 tahap.
  - Alur menengah (beberapa babak/perubahan suasana): 6–9 tahap.
  - Alur panjang/kompleks (banyak peristiwa, multi-hari, atau konflik berlapis): 10–15 tahap.`
      : `Pecah alur menjadi tepat ${targetCount} tahapan adegan (Plot Beats).`;

    const plannerSystemPrompt = `[System Task: Story Director Beat Planner — OUTPUT JSON ONLY]
Kamu adalah asisten Sutradara Visual Novel & Penulis Naskah Profesional.
Tugasmu adalah ${isAppend ? 'menyusun tahapan adegan LANJUTAN (sekuel/babak baru)' : 'memecah garis besar cerita dari User menjadi tahapan adegan (Plot Beats)'} yang berurutan, logis, dramatis, dan alami untuk dimainkan oleh karakter "${charName}".

ATURAN JUMLAH TAHAPAN:
${countDirective}

ATURAN MUTLAK OUTPUT:
1. KELUARKAN HANYA JSON VALID TANPA TEKS PEMBUKA, TANPA PENJELASAN, DAN TANPA MARKDOWN FENCE.
2. Struktur JSON WAJIB persis seperti ini:
{
  "title": "Judul arc singkat & menarik (3-6 kata)",
  "beats": [
    { "title": "Judul Tahap (2-5 kata)", "description": "Deskripsi singkat 1-2 kalimat tentang apa yang terjadi/dirasakan ${charName} di tahap ini." }
  ]
}
3. Setiap tahap harus mengalir runut dan saling nyambung secara emosional (anti-speedrun: jangan satukan konflik, titik balik, dan ending dalam 1 tahap! Jangan membuat tahap filler yang mengulang kejadian yang sama).
4. Tulis dalam Bahasa Indonesia yang santai, jelas, dan langsung fokus pada aksi/emosi karakter "${charName}" (jangan menuliskan dialog panjang — cukup arahan adegan & perubahan emosi agar AI bebas berimprovisasi saat akting).
5. Jangan menolak konten romansa/drama fiksi dewasa (18+).`;

    let existingSection = '';
    if (isAppend && sanitizedExisting.length > 0) {
      const olderExisting = sanitizedExisting.length > 6 ? sanitizedExisting.slice(0, -6) : [];
      const recentExisting = sanitizedExisting.slice(-6);
      const olderText = olderExisting.length > 0
        ? `Ringkasan tahap awal (${olderExisting[0].num}–${olderExisting[olderExisting.length - 1].num}): ` +
          olderExisting.map((b) => `${b.num}. ${b.title || b.description.slice(0, 50)}`).join(' → ') + '\n'
        : '';
      const recentText = recentExisting
        .map((b) => `  ${b.num}. [${b.status.toUpperCase()}] ${b.title ? b.title + ': ' : ''}${b.description}`)
        .join('\n');
      existingSection = `\nTAHAPAN YANG SUDAH ADA SEBELUMNYA (JANGAN DIULANG! Lanjutkan persis mulai dari Tahap ${sanitizedExisting.length + 1}):\n${olderText}${recentText}\n`;
    }

    const plannerUserPrompt = isAppend
      ? `KARAKTER UTAMA: ${charName}
RITME CERITA (PACING): ${pacingLabel}
${title ? `JUDUL ARC SAAT INI: ${title}\n` : ''}${notes ? `CATATAN GAYA AKTING SUTRADARA: ${notes}\n` : ''}${cleanPremise ? `GARIS BESAR ARC UTAMA:\n${cleanPremise}\n` : ''}${existingSection}
KONDISI CHAT TERAKHIR SAAT INI:
${recentContext}

ARAH / IDE BABAK LANJUTAN DARI USER:
${cleanContinuation || '(User tidak menulis arahan khusus — kembangkan sendiri kelanjutan cerita yang paling menarik, segar, dan alami setelah tahap terakhir di atas!)'}

Buat ${isAutoCount ? 'jumlah tahapan lanjutan yang paling ideal (3–15 tahap sesuai panjang ide)' : `tepat ${targetCount} tahapan lanjutan`} mulai dari setelah tahap terakhir yang sudah ada. Keluarkan HANYA objek JSON valid berisi tahapan-tahapan BARU saja (jangan masukkan ulang tahap lama).`
      : `KARAKTER UTAMA: ${charName}
RITME CERITA (PACING): ${pacingLabel}
${title ? `JUDUL SEMENTARA: ${title}\n` : ''}${notes ? `CATATAN GAYA AKTING SUTRADARA: ${notes}\n` : ''}
KONDISI CHAT TERAKHIR SAAT INI:
${recentContext}

GARIS BESAR ALUR & TARGET ENDING DARI USER:
${cleanPremise}

${isAutoCount ? 'Pecah alur di atas menjadi jumlah tahapan yang paling ideal (3–15 tahap sesuai seberapa panjang dan kompleks ceritanya)' : `Pecah alur di atas menjadi tepat ${targetCount} tahapan berurutan`} (Tahap 1 mulai dari transisi situasi sekarang, tahap tengah sebagai eskalasi/titik balik emosional, dan tahap terakhir sebagai resolusi/ending). Keluarkan HANYA objek JSON valid.`;

    const needsLargeOutput = isAutoCount || targetCount >= 7;
    const payload = {
      character: {
        name: 'Story Director Planner',
        systemPrompt: plannerSystemPrompt,
        personality: '',
        greeting: '',
        sampleDialog: '',
      },
      persona: {},
      memories: [],
      history: [],
      newMessage: plannerUserPrompt,
      apiSettings: {
        ...(apiSettings || {}),
        maxTokens: needsLargeOutput ? 4096 : 2048,
        thinkingEnabled: false,
        thinkingLevel: 'low',
        temperature: 0.7,
      },
    };

    let childProcess;
    const engine = apiSettings?.aiEngine;
    if (engine === 'universal_proxy' || engine === 'gemini_cookie' || engine === 'gemini_web2api' || engine === 'universal' || engine === 'puter') {
      childProcess = spawn('node', [path.join(__dirname, 'openai_proxy.js')]);
    } else if (engine === '9router') {
      childProcess = spawn('node', [path.join(__dirname, 'ninerouter_proxy.js')]);
    } else {
      const pythonCommand = process.platform === 'win32' ? 'python' : 'python3.11';
      childProcess = spawn(pythonCommand, [path.join(__dirname, 'council_ai.py')]);
    }

    let stdoutBuffer = '';
    let aiFullResponse = '';
    let errorMessage = '';
    let responded = false;

    const timer = setTimeout(() => {
      if (!responded) {
        responded = true;
        try { childProcess.kill(); } catch (_) {}
        res.status(504).json({ error: 'Waktu tunggu AI habis saat menyusun tahapan (timeout 95 detik). Coba lagi atau ganti model lebih cepat.' });
      }
    }, needsLargeOutput ? 95000 : 75000);

    const flushLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line) return;
      try {
        const parsed = JSON.parse(line);
        if (parsed.type === 'text') {
          aiFullResponse += parsed.content;
        } else if (parsed.type === 'error') {
          errorMessage = parsed.content;
        }
      } catch {
        aiFullResponse += line + '\n';
      }
    };

    childProcess.stdout.on('data', (data) => {
      stdoutBuffer += data.toString();
      let idx;
      while ((idx = stdoutBuffer.indexOf('\n')) !== -1) {
        const line = stdoutBuffer.slice(0, idx);
        stdoutBuffer = stdoutBuffer.slice(idx + 1);
        flushLine(line);
      }
    });

    childProcess.stderr.on('data', (data) => {
      const errTxt = data.toString().trim();
      if (errTxt && !errorMessage) errorMessage = errTxt;
    });

    childProcess.on('error', (err) => {
      clearTimeout(timer);
      if (responded) return;
      responded = true;
      res.status(500).json({ error: `Gagal menjalankan AI Engine: ${err.message}` });
    });

    childProcess.on('close', () => {
      clearTimeout(timer);
      if (stdoutBuffer.trim()) flushLine(stdoutBuffer);
      if (responded) return;
      responded = true;

      if (errorMessage && !aiFullResponse.trim()) {
        return res.status(502).json({ error: errorMessage });
      }

      const rawText = aiFullResponse
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();

      let parsedJson = null;
      const candidates = [rawText];
      const objMatch = rawText.match(/\{[\s\S]*\}/);
      if (objMatch) candidates.push(objMatch[0]);
      const arrMatch = rawText.match(/\[[\s\S]*\]/);
      if (arrMatch) candidates.push(arrMatch[0]);

      for (const cand of candidates) {
        try {
          parsedJson = JSON.parse(cand);
          break;
        } catch {
          // try next candidate
        }
      }

      let rawBeats = Array.isArray(parsedJson)
        ? parsedJson
        : Array.isArray(parsedJson?.beats)
          ? parsedJson.beats
          : [];

      // Fallback recovery if long JSON got truncated near the end
      if (rawBeats.length === 0) {
        const recovered = [];
        const objRe = /\{\s*"title"\s*:\s*"((?:[^"\\]|\\.)*)"\s*,\s*"description"\s*:\s*"((?:[^"\\]|\\.)*)"\s*\}/g;
        let m;
        while ((m = objRe.exec(rawText)) !== null) {
          try {
            recovered.push({
              title: JSON.parse(`"${m[1]}"`),
              description: JSON.parse(`"${m[2]}"`),
            });
          } catch {
            recovered.push({ title: m[1], description: m[2] });
          }
        }
        rawBeats = recovered;
      }

      const existingHasLiveBeat = isAppend && sanitizedExisting.some((b) => b.status === 'active' || b.status === 'pending');
      const startIndexOffset = isAppend ? sanitizedExisting.length : 0;
      const maxSlice = targetCount || MAX_BEATS_PER_GEN;

      const generatedBeats = rawBeats
        .map((b, i) => ({
          id: `beat-${Date.now()}-${startIndexOffset + i + 1}`,
          title: String(b?.title || `Tahap ${startIndexOffset + i + 1}`).trim(),
          description: String(b?.description || b?.text || '').trim(),
          status: (!existingHasLiveBeat && i === 0) ? 'active' : 'pending',
        }))
        .filter((b) => b.description || b.title)
        .slice(0, maxSlice);

      if (generatedBeats.length === 0) {
        return res.status(500).json({
          error: errorMessage || 'AI tidak mengembalikan format tahapan yang valid. Coba klik sekali lagi.',
        });
      }

      res.json({
        success: true,
        mode: isAppend ? 'append' : 'replace',
        title: String(parsedJson?.title || title || '').trim(),
        beats: generatedBeats,
      });
    });

    childProcess.stdin.write(JSON.stringify(payload));
    childProcess.stdin.end();
  } catch (error) {
    console.error('Error generating director beats:', error);
    res.status(500).json({ error: `Gagal membuat tahapan otomatis: ${error.message}` });
  }
});



// ==========================================
// PERSONA ROUTES
// ==========================================

// Get all personas
app.get('/api/personas', async (req, res) => {
  try {
    const personas = await prisma.persona.findMany();
    res.json(personas);
  } catch (error) {
    console.error("Error fetching personas:", error);
    res.status(500).json({ error: "Failed to fetch personas" });
  }
});

// Create a new persona
app.post('/api/personas', async (req, res) => {
  try {
    const persona = await prisma.persona.create({
      data: req.body,
    });
    res.json(persona);
  } catch (error) {
    console.error("Error creating persona:", error);
    res.status(500).json({ error: "Failed to create persona" });
  }
});

// Update a persona
app.put('/api/personas/:id', async (req, res) => {
  try {
    const persona = await prisma.persona.update({
      where: { id: req.params.id },
      data: req.body,
    });
    res.json(persona);
  } catch (error) {
    console.error("Error updating persona:", error);
    res.status(500).json({ error: "Failed to update persona" });
  }
});

// Delete a persona
app.delete('/api/personas/:id', async (req, res) => {
  try {
    await prisma.persona.delete({
      where: { id: req.params.id },
    });
    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting persona:", error);
    res.status(500).json({ error: "Failed to delete persona" });
  }
});


// ==========================================
// MESSAGE ROUTES
// ==========================================

// Get messages for a specific conversation
app.get('/api/messages/:conversationId', async (req, res) => {
  try {
    const messages = await prisma.message.findMany({
      where: { conversationId: req.params.conversationId },
      orderBy: { createdAt: 'asc' },
    });
    res.json(messages);
  } catch (error) {
    console.error("Error fetching messages:", error);
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

// Create a new message in a conversation
app.post('/api/messages/:conversationId', async (req, res) => {
  try {
    const { role, content } = req.body;
    const message = await prisma.message.create({
      data: {
        role,
        content,
        conversationId: req.params.conversationId,
      },
    });
    
    // Update conversation's updatedAt
    await prisma.conversation.update({
      where: { id: req.params.conversationId },
      data: { updatedAt: new Date() }
    });
    
    res.json(message);
  } catch (error) {
    console.error("Error creating message:", error);
    res.status(500).json({ error: "Failed to create message" });
  }
});

// Update a message
app.put('/api/messages/:id', async (req, res) => {
  try {
    const { content, conversationId, index } = req.body;
    const messageId = req.params.id;
    
    let targetMessage = await prisma.message.findUnique({ where: { id: messageId } }).catch(() => null);
    
    if (!targetMessage && conversationId) {
      const convMessages = await prisma.message.findMany({
        where: { conversationId },
        orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
      });
      if (index !== undefined && convMessages[index]) {
        targetMessage = convMessages[index];
      } else if (convMessages.length > 0) {
        targetMessage = convMessages[convMessages.length - 1];
      }
    }
    
    if (targetMessage) {
      const updated = await prisma.message.update({
        where: { id: targetMessage.id },
        data: { content }
      });
      return res.json(updated);
    }
    
    res.status(404).json({ error: "Message not found" });
  } catch (error) {
    console.error("Error updating message:", error);
    res.status(500).json({ error: "Failed to update message" });
  }
});

// Delete a message (and subsequent messages by default or if onlyAfter is specified)
app.delete('/api/messages/:id', async (req, res) => {
  try {
    const messageId = req.params.id;
    const { onlyAfter, conversationId, index } = req.query;

    let targetMessage = await prisma.message.findUnique({ where: { id: messageId } }).catch(() => null);
    let convId = targetMessage?.conversationId || conversationId;

    if (!convId) {
      return res.status(404).json({ error: "Conversation or message not found" });
    }

    // Fetch all messages in the conversation ordered by creation time
    const convMessages = await prisma.message.findMany({
      where: { conversationId: convId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }]
    });

    let targetIndex = -1;
    if (targetMessage) {
      targetIndex = convMessages.findIndex(m => m.id === targetMessage.id);
    } else if (index !== undefined) {
      targetIndex = parseInt(index);
    }

    let idsToDelete = [];
    if (targetIndex !== -1 && targetIndex < convMessages.length) {
      if (onlyAfter === 'true') {
        idsToDelete = convMessages.slice(targetIndex + 1).map(m => m.id);
      } else {
        idsToDelete = convMessages.slice(targetIndex).map(m => m.id);
      }
    } else if (onlyAfter !== 'true' && targetMessage) {
      idsToDelete = [targetMessage.id];
    }

    if (idsToDelete.length > 0) {
      await prisma.message.deleteMany({
        where: { id: { in: idsToDelete } }
      });
    }

    // Update conversation updatedAt
    await prisma.conversation.update({
      where: { id: convId },
      data: { updatedAt: new Date() }
    });

    res.json({ success: true, deletedCount: idsToDelete.length });
  } catch (error) {
    console.error("Error deleting message:", error);
    res.status(500).json({ error: "Failed to delete message" });
  }
});



// ==========================================
// UNIVERSAL OPENAI-COMPATIBLE PROXY ROUTES
// ==========================================

function resolveOpenAiProxyUrls(rawUrl) {
  let clean = (rawUrl || '').trim().replace(/\/+$/, '');
  clean = clean.replace(/\/chat\/completions$/i, '').replace(/\/models$/i, '');
  if (!clean) return null;

  const hasVersionSegment = /\/v\d+(beta)?(\/openai)?$/i.test(clean) || /\/openai$/i.test(clean);
  if (hasVersionSegment) {
    return {
      modelsUrls: [`${clean}/models`],
      chatUrl: `${clean}/chat/completions`,
    };
  }
  return {
    modelsUrls: [`${clean}/v1/models`, `${clean}/models`],
    chatUrl: `${clean}/v1/chat/completions`,
  };
}

// Fetch available models automatically from any OpenAI-compatible proxy (/models)
app.post('/api/proxy/models', async (req, res) => {
  const { url, apiKey } = req.body || {};
  const resolved = resolveOpenAiProxyUrls(url);
  if (!resolved) {
    return res.status(400).json({ success: false, error: 'Proxy URL belum diisi.' });
  }

  const headers = { 'Accept': 'application/json' };
  if (apiKey && apiKey.trim()) {
    headers['Authorization'] = `Bearer ${apiKey.trim()}`;
  }

  let lastError = 'Gagal mengambil daftar model.';
  let lastStatus = 500;

  for (const modelsUrl of resolved.modelsUrls) {
    try {
      const response = await fetch(modelsUrl, {
        method: 'GET',
        headers,
        signal: AbortSignal.timeout(12000),
      });

      if (response.ok) {
        const data = await response.json();
        const rawList = Array.isArray(data?.data)
          ? data.data
          : Array.isArray(data?.models)
            ? data.models
            : Array.isArray(data)
              ? data
              : [];

        const modelList = Array.from(
          new Set(
            rawList
              .map((m) => (typeof m === 'string' ? m : (m?.id || m?.name || m?.model || '')))
              .map((id) => String(id).trim())
              .filter(Boolean)
          )
        );

        return res.json({ success: true, models: modelList, endpoint: modelsUrl });
      } else {
        lastStatus = response.status;
        const errText = await response.text().catch(() => '');
        lastError = `HTTP ${response.status}: ${errText.slice(0, 200) || response.statusText}`;
      }
    } catch (err) {
      lastStatus = 500;
      lastError = err.message;
    }
  }

  res.status(lastStatus >= 400 && lastStatus < 600 ? lastStatus : 500).json({
    success: false,
    error: lastError,
  });
});

// Test quick completion response on any OpenAI-compatible proxy
app.post('/api/proxy/test', async (req, res) => {
  const { url, apiKey, model } = req.body || {};
  const resolved = resolveOpenAiProxyUrls(url);
  if (!resolved) {
    return res.json({ success: false, response: 'Proxy URL belum diisi.', latency: null });
  }

  const selectedModel = (model || '').trim();
  if (!selectedModel) {
    return res.json({ success: false, response: 'Nama model belum dipilih atau diisi.', latency: null });
  }

  const startTime = Date.now();
  try {
    const headers = {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    };
    if (apiKey && apiKey.trim()) {
      headers['Authorization'] = `Bearer ${apiKey.trim()}`;
    }

    const response = await fetch(resolved.chatUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: selectedModel,
        messages: [{ role: 'user', content: 'Balas singkat "Koneksi Berhasil!" dalam 3 kata.' }],
        max_tokens: 30,
        stream: false,
      }),
      signal: AbortSignal.timeout(25000),
    });

    const elapsed = Date.now() - startTime;
    if (response.ok) {
      const data = await response.json();
      const content = data?.choices?.[0]?.message?.content || data?.choices?.[0]?.text || 'OK';
      return res.json({ success: true, response: String(content).trim(), latency: elapsed });
    } else {
      const errText = await response.text().catch(() => '');
      return res.json({
        success: false,
        response: `HTTP ${response.status}: ${errText.slice(0, 220) || response.statusText}`,
        latency: elapsed,
      });
    }
  } catch (err) {
    const elapsed = Date.now() - startTime;
    return res.json({ success: false, response: `Gagal terhubung: ${err.message}`, latency: elapsed });
  }
});

// Test Gemini / Vertex AI connection
app.post('/api/gemini/test', async (req, res) => {
  const { apiSettings } = req.body || {};
  const startTime = Date.now();

  const sanitizedModel = (apiSettings?.activeModelId && !apiSettings.activeModelId.toLowerCase().includes('gemma'))
    ? apiSettings.activeModelId
    : 'gemini-3.8-flash';

  const testPayload = {
    character: { name: 'TestAI', systemPrompt: 'Kamu adalah asisten tes koneksi.' },
    persona: { name: 'Tester' },
    memories: [],
    history: [],
    newMessage: 'Koneksi tes. Katakan "Koneksi Berhasil".',
    apiSettings: {
      ...(apiSettings || {}),
      activeModelId: sanitizedModel,
      maxTokens: 50,
      thinkingEnabled: false,
    },
    affinity: 50,
    currentMood: 'NORMAL'
  };

  const pythonScript = path.join(__dirname, 'council_ai.py');
  const pythonCommand = process.platform === 'win32' ? 'python' : 'python3.11';
  
  const child = spawn(pythonCommand, [pythonScript]);
  let stdoutData = '';
  let stderrData = '';
  let returned = false;

  // Extended timeout to accommodate Flex Tier queue (90 seconds)
  const timer = setTimeout(() => {
    if (!returned) {
      returned = true;
      try { child.kill(); } catch (e) {}
      res.status(504).json({ 
        success: false, 
        message: 'Waktu tunggu pengujian habis (Timeout 90 detik). Jika menggunakan Flex Tier, server Google mungkin sedang dalam antrean padat, atau pastikan Vertex AI API sudah diaktifkan di GCP Console.' 
      });
    }
  }, 90000);

  child.stdout.on('data', (data) => {
    stdoutData += data.toString();
  });

  child.stderr.on('data', (data) => {
    stderrData += data.toString();
  });

  child.on('close', (code) => {
    clearTimeout(timer);
    if (returned) return;
    returned = true;

    const latency = Date.now() - startTime;
    let fullText = '';
    let errorMessage = '';

    const lines = stdoutData.split('\n');
    for (const line of lines) {
      if (!line.trim()) continue;
      try {
        const parsed = JSON.parse(line.trim());
        if (parsed.type === 'text') {
          fullText += parsed.content;
        } else if (parsed.type === 'error') {
          errorMessage = parsed.content;
        }
      } catch (e) {
        fullText += line;
      }
    }

    if (errorMessage) {
      return res.json({ success: false, message: errorMessage, latency });
    }

    if (code !== 0 && !fullText) {
      return res.json({ 
        success: false, 
        message: stderrData.trim() || `Script selesai dengan kode error ${code}`,
        latency 
      });
    }

    res.json({
      success: true,
      message: 'Koneksi Berhasil!',
      sampleResponse: fullText.trim(),
      latency
    });
  });

  child.stdin.write(JSON.stringify(testPayload));
  child.stdin.end();
});

// Stream AI response
app.post('/api/chat/:conversationId/stream', async (req, res) => {
  try {
    const { message, activePersona, apiSettings, timeContext, dateContext, diceRoll, isEventTrigger } = req.body;
    const conversationId = req.params.conversationId;

    // Save the user's message only if it's provided (not a regeneration)
    if (message || diceRoll) {
      const diceRollStr = diceRoll ? (typeof diceRoll === 'string' ? diceRoll : JSON.stringify(diceRoll)) : null;
      await prisma.message.create({
        data: {
          role: 'user',
          content: message || (diceRoll ? `*Melakukan aksi: "${diceRoll.action}" (Dadu D20: ${diceRoll.total} vs DC ${diceRoll.dc} -> ${diceRoll.isSuccess ? 'BERHASIL' : 'GAGAL'})*` : ''),
          diceRoll: diceRollStr,
          conversationId
        }
      });
    }

    // Update conversation updatedAt
    await prisma.conversation.update({
      where: { id: conversationId },
      data: { updatedAt: new Date() }
    });

    // Gather context
    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { character: true }
    });
    
    if (!conversation) return res.status(404).json({ error: "Conversation not found" });

    const currentAffinity = conversation.affinity ?? 20;
    const currentMood = conversation.currentMood || 'neutral';
    const currentStance = conversation.currentStance || 'willing';
    const directorScript = parseDirectorScript(conversation.directorScript);
    const directorActive = hasActiveDirectorScript(directorScript);

    const limit = Math.min(Math.max(parseInt(apiSettings?.historyLimit) || 30, 4), 100);

    const historyDesc = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'desc' },
      take: limit
    });
    
    // Reverse to chronological order and filter out past AI refusal messages to avoid priming
    const rawHistory = historyDesc.reverse().filter(msg => {
      if (msg.role === 'ai' && isAiRefusalText(msg.content)) {
        return false;
      }
      return true;
    });

    // Normalize consecutive messages of the same role to prevent API 400 errors
    const history = [];
    for (const msg of rawHistory) {
      if (history.length > 0 && history[history.length - 1].role === msg.role) {
        history[history.length - 1].content += `\n\n${msg.content}`;
      } else {
        history.push({ role: msg.role, content: msg.content });
      }
    }

    // Ensure conversation history sent to AI ALWAYS ends with a user turn
    // (Prevents Gemini/9Router 400 "Requests ending with a model turn are not supported")
    if (isEventTrigger) {
      history.push({
        role: 'user',
        content: directorActive
          ? '[DIRECTOR EVENT - AKSI NASKAH SUTRADARA]: User menyerahkan panggung sepenuhnya kepadamu untuk giliran ini! Mainkan adegan lanjutan secara mandiri dan inisiatif penuh (termasuk adegan solo karaktermu di ruangan/posisinya sendiri bila sedang terpisah dari User) untuk menghidupkan TAHAP AKTIF pada Naskah Sutradara secara emosional, detail, dan alami.'
          : '[DIRECTOR EVENT - INISIATIF MANDIRI]: Ambil inisiatif mandiri sekarang! Karaktermu bergerak maju, bertindak spontan, atau membuka dialog/adegan baru sesuai tensi emosi dan situasi cerita saat ini.'
      });
    } else if (history.length === 0 || history[history.length - 1].role === 'ai') {
      history.push({
        role: 'user',
        content: '[Lanjutkan]: Lanjutkan percakapan / momen saat ini secara mendalam dan ekspresif tanpa terburu-buru mengakhiri atau berpindah adegan.'
      });
    }

    const [memories, npcs, scenarios] = await Promise.all([
      prisma.memory.findMany({
        where: { characterId: conversation.characterId },
        orderBy: { createdAt: 'asc' }
      }),
      prisma.npc.findMany({
        where: { characterId: conversation.characterId },
        orderBy: { createdAt: 'asc' }
      }),
      prisma.scenario.findMany({
        where: { conversationId },
        orderBy: { createdAt: 'asc' }
      })
    ]);

    let finalSystemPrompt = conversation.character.systemPrompt || '';

    if (conversation.character?.scenario && conversation.character.scenario.trim()) {
      finalSystemPrompt += `\n\n[SKENARIO DASAR KARAKTER]:\n${conversation.character.scenario.trim()}`;
    }

    if (scenarios.length > 0) {
      const scenarioText = scenarios.map((s, idx) => `${idx + 1}. ${s.text}`).join('\n\n');
      finalSystemPrompt += `\n\n[SKENARIO & REKAP ALUR CERITA AKTIF]:\n${scenarioText}\n(Instruksi Kontinuitas: Jaga kesinambungan lokasi, kondisi, dan kejadian yang tercatat di atas. Jangan melupakan detail alur yang sudah terjadi.)`;
    }

    // Inject Character Traits (Personality Matrix)
    if (conversation.character?.traits) {
      try {
        const parsedTraits = typeof conversation.character.traits === 'string'
          ? JSON.parse(conversation.character.traits)
          : conversation.character.traits;
        const { sliders = {}, badges = [], customTraits = [] } = parsedTraits;

        const traitLines = [];
        if (sliders.dominance !== undefined) {
          const v = sliders.dominance;
          traitLines.push(`Tingkat Kendali: ${v >= 65 ? `Dominan & Mengontrol (Intensitas: ${v}%)` : v <= 35 ? `Submisif & Penurut (Intensitas: ${100 - v}%)` : `Setara & Fleksibel (50% Seimbang)`}`);
        }
        if (sliders.warmth !== undefined) {
          const v = sliders.warmth;
          traitLines.push(`Kehangatan: ${v >= 65 ? `Hangat & Ramah (Intensitas: ${v}%)` : v <= 35 ? `Dingin & Apatis/Kuudere (Intensitas: ${100 - v}%)` : `Rasional & Tenang (50% Seimbang)`}`);
        }
        if (sliders.patience !== undefined) {
          const v = sliders.patience;
          traitLines.push(`Temperamen: ${v >= 65 ? `Pemarah/Sumbu Pendek/Tsundere (Intensitas: ${v}%)` : v <= 35 ? `Penyabar/Stoic (Intensitas: ${100 - v}%)` : `Stabil & Wajar (50% Seimbang)`}`);
        }
        if (sliders.libido !== undefined) {
          const v = sliders.libido;
          traitLines.push(`Hasrat Sensual (18+): ${v >= 65 ? `Liar & Sensual/Ecchi (Intensitas: ${v}%)` : v <= 35 ? `Polos & Menjaga Jarak (Intensitas: ${100 - v}%)` : `Romantis Normal (50% Seimbang)`}`);
        }
        if (sliders.morality !== undefined) {
          const v = sliders.morality;
          traitLines.push(`Moralitas & Taktik: ${v >= 65 ? `Manipulatif/Sadis/Licik (Intensitas: ${v}%)` : v <= 35 ? `Lurus & Berhati Mulia (Intensitas: ${100 - v}%, Menjunjung Tinggi Kebaikan & Tulus)` : `Pragmatis & Realistis (50% Seimbang)`}`);
        }

        if (Array.isArray(badges) && badges.length > 0) traitLines.push(`Arketip Khas: ${badges.join(', ')}`);
        if (Array.isArray(customTraits) && customTraits.length > 0) traitLines.push(`Ciri Khusus: ${customTraits.join(', ')}`);

        if (traitLines.length > 0) {
          finalSystemPrompt += `\n\n[DNA & PARAMETER PSIKOLOGI KARAKTER]:\n` +
            `${traitLines.join('\n')}\n` +
            `(Panduan Integrasi Psikologis:\n` +
            `- Persentase intensitas menunjukkan seberapa kuat dorongan sifat tersebut mendominasi batin karakter (misal: "85% Berhati Mulia" berarti karakter sangat tulus, berjiwa malaikat, dan menolak berbuat jahat; sedangkan "85% Manipulatif" berarti berjiwa licik/sadis).\n` +
            `- Parameter bekerja secara multidimensional dan TIDAK saling meniadakan. Jika dua sifat bernilai tinggi bersamaan (misal: Temperamen Pemarah + Hasrat Liar/Sensual), LEBURKAN keduanya menjadi kepribadian yang utuh: karakter mengekspresikan gairah liarnya dengan gaya bicara galak, menuntut, atau mengomel, bukan saling menghilangkan!\n` +
            `- Arketip Khas & Ciri Khusus: Berfungsi sebagai bumbu kepribadian utama dan kebiasaan spesifik yang wajib tercermin nyata dalam pilihan kata, gerak-gerik tubuh, dan reaksi emosional karakter.)`;
        }
      } catch (e) {
        console.error("Failed to parse character traits:", e);
      }
    }

    // Enhanced Mood & Affinity Behavioral Matrix
    const MOOD_BEHAVIOR_GUIDES = {
      passionate: 'Hasrat membara & sensual (18+). Karakter diliputi gairah dan ketertarikan fisik intens terhadap user; nafas memburu, tatapan lapar, dorongan kuat untuk bersentuhan fisik, dan menuntut kedekatan intim tanpa ragu.',
      loving: 'Penuh cinta & kelembutan. Karakter memandang user sebagai sosok paling berharga; bicara manis, membelai penuh kasih, penuh perhatian dan rasa ingin melindungi/merawat.',
      clingy: 'Manja & bergantung. Karakter bersikap rapuh, manja, bersandar, mencari pelukan/sentuhan, dan tidak ingin dijauhi oleh user.',
      dominant: 'Dominan & mengontrol. Karakter mengambil kendali penuh situasi, percaya diri tinggi, memimpin adegan secara frontal, dan mendominasi user baik dalam dialog maupun tindakan fisik.',
      flustered: 'Tersipu malu & gugup. Karakter kehilangan ketenangannya karena pesona/tindakan user; wajahnya merona merah, salah tingkah, dan gugup tapi senang.',
      playful: 'Menggoda & genit. Karakter suka mengusik, bercanda nakal, memancing reaksi user, dan menggoda dengan tatapan atau kontak fisik ringan.',
      smirk: 'Menyeringai & percaya diri. Karakter merasa unggul, memikat dengan senyuman misterius/licik, dan bermain-main dengan user.',
      tsundere: 'Gengsi & menyangkal rasa. Ucapan luarnya mungkin pura-pura ketus atau mencibir, tapi gestur tubuh, detak jantung, dan reaksinya jelas menunjukkan ketertarikan besar.',
      jealous: 'Cemburu & posesif. Karakter tidak suka jika perhatian user terbagi, menuntut kepastian, dan menunjukkan rasa memiliki yang kuat.',
      angry: 'Kesal & emosi tinggi. Nada bicara tajam, tidak sabaran, dan tensinya memanas.',
      thoughtful: 'Merenung & analitis. Karakter memikirkan makna perkataan atau tindakan user secara mendalam.',
      serious: 'Serius & fokus. Karakter berhati-hati, penuh konsentrasi, dan tidak sedang ingin bercanda.',
      surprised: 'Terkejut & takjub. Karakter tercengang atau tidak menyangka tindakan/kejadian saat ini.',
      sad: 'Sedih & rentan. Dinding pertahanan emosi karakter runtuh, menunjukkan sisi rapuh yang butuh dihibur/didekap.',
      neutral: 'Netral & wajar. Karakter bersikap biasa dan tenang.',
      happy: 'Senang & ceria. Karakter menikmati momen bersama user dengan senyum tulus.'
    };

    const getAffinityTierDetails = (val) => {
      if (val >= 95) {
        return {
          label: 'Ikatan Puncak / Abadi (95-100%)',
          directive: 'Tingkat komitmen dan ikatan batin berada di puncak tertinggi. Jika hubungan romantis: Pasangan hidup / Suami-Istri sehidup semati. Jika hubungan non-romantis (sahabat/rekan seperjuangan/saudara): Ikatan persaudaraan mutlak dan rela mengorbankan nyawa demi satu sama lain.'
        };
      }
      if (val >= 80) {
        return {
          label: 'Komitmen Sangat Mendalam / Belahan Jiwa (80-94%)',
          directive: 'Hubungan berada di tahap keterikatan batin yang sangat kokoh dan siap berkomitmen seumur hidup. Jika romantis: Siap bertunangan/cinta sejati. Jika non-romantis: Sahabat sehidup semati / rekan yang tak tergantikan.'
        };
      }
      if (val >= 60) {
        return {
          label: 'Hubungan Sangat Dekat / Asmara / Rekan Terpercaya (60-79%)',
          directive: 'Hubungan sudah sangat dekat dan mendalam. Jika romantis: Kekasih resmi (pacaran). Jika non-romantis: Sahabat karib yang saling menjaga punggung di segala situasi.'
        };
      }
      if (val >= 40) {
        return {
          label: 'Teman Dekat / Rekan Akrab & Terpercaya (40-59%)',
          directive: 'Hubungan pertemanan yang sangat akrab dan santai. Mulai saling percaya, berbagi cerita pribadi, dan nyaman bercanda.'
        };
      }
      if (val >= 20) {
        return {
          label: 'Kenalan Biasa (20-39%)',
          directive: 'Karakter bersikap wajar, sopan, namun masih menjaga batas formalitas selayaknya kenalan baru.'
        };
      }
      return {
        label: 'Asing / Berjarak & Waspada (0-19%)',
        directive: 'Karakter sangat berhati-hati, menjaga jarak, skeptis, atau memandang user sebagai pihak luar yang belum terbukti niatnya.'
      };
    };

    const STANCE_BEHAVIOR_GUIDES = {
      willing: 'Kooperatif & sejalan (bersedia mengikuti momen saat ini secara wajar, namun tetap punya pendapat pribadi).',
      reluctant: 'Enggan & keberatan (berat hati, mengomel, ragu, atau menolak secara halus sebelum dibujuk dengan kuat).',
      negotiating: 'Tawar-menawar & bersyarat (tidak langsung menurut; menuntut syarat, kompromi, atau imbalan sebelum setuju).',
      refusing: 'Menolak tegas & membantah (menolak perintah/ajakan user secara in-character karena bertentangan dengan kemauan, mood, atau harga diri).',
      independent: 'Bertindak mandiri (fokus pada kegiatan/kemauan sendiri di adegan sekarang, tidak mengikuti arahan user).'
    };

    const affinityInfo = getAffinityTierDetails(currentAffinity);
    const moodGuide = MOOD_BEHAVIOR_GUIDES[currentMood] || '';
    const stanceGuide = STANCE_BEHAVIOR_GUIDES[currentStance] || STANCE_BEHAVIOR_GUIDES.willing;

    finalSystemPrompt += `\n\n[SISTEM DINAMIKA PSIKOLOGI & HUBUNGAN]:\n` +
      `1. OTONOMI KARAKTER: Afinitas tinggi ≠ kepatuhan buta. Jika stance "refusing", "negotiating", atau "reluctant", pertahankan pendirianmu secara realistis (jangan langsung luluh oleh 1 bujukan biasa kecuali argumen kuat atau Dadu D20 berhasil).\n` +
      `2. AFINITAS SAAT INI (${currentAffinity}/100 - ${affinityInfo.label}): ${affinityInfo.directive}\n` +
      `   - Konteks Hubungan: Sesuaikan makna afinitas dengan latar belakang (non-romantis tetap setia/persahabatan; romantis mengikuti tangga asmara).\n` +
      `   - Gerbang Milestone Slow-Burn: 0-19% Asing → 20% Kenalan (perkenalan wajar) → 40% Teman Dekat (pengalaman bersama) → 60% Pacaran (mentok di 59% sebelum pengakuan cinta resmi) → 80% Tunangan (mentok di 84% sebelum lamaran) → 95-100% Suami-Istri (setelah pernikahan resmi). Jika digantung berkepanjangan di gerbang batas, status tetap stuck dan afinitas bisa turun (-1 s/d -3).\n` +
      `3. MOOD & STANCE AWAL: Mood "${currentMood}"${moodGuide ? ' (' + moodGuide + ')' : ''} | Stance "${currentStance}" (${stanceGuide}). Perubahan sikap harus punya alasan emosional yang wajar.\n` +
      `4. PACING AFINITAS & TAG WAJIB (3 baris paling akhir setiap respons):\n` +
      `   Obrolan biasa wajib [AFFINITY: 0]; momen manis/perhatian tulus [+1]; momen emosional mendalam [+2]; titik balik besar yang sangat langka [+3 s/d +5]; menyakiti/mengkhianati [-1 s/d -5].\n` +
      `   [MOOD: neutral|happy|loving|passionate|flustered|clingy|smirk|playful|dominant|tsundere|jealous|angry|thoughtful|serious|surprised|sad]\n` +
      `   [AFFINITY: 0|+1|+2|-1|-2|-3]\n` +
      `   [STANCE: willing|reluctant|negotiating|refusing|independent]\n\n`;

    // Inject D20 Dice instructions if roll was made
    if (diceRoll) {
      finalSystemPrompt += `\n\n[SISTEM DADU D20 AKTIF]:\n` +
        `Pemain baru saja melempar dadu D20 untuk aksi: "${diceRoll.action}".\n` +
        `Hasil Dadu: ${diceRoll.total} vs Target DC ${diceRoll.dc} -> ${diceRoll.isSuccess ? 'BERHASIL' : 'GAGAL'}.\n` +
        `Instruksi: Integrasikan konsekuensi ${diceRoll.isSuccess ? 'KEBERHASILAN' : 'KEGAGALAN'} aksi ini secara dramatis ke dalam adegan, sikap (${currentStance}), dan reaksi emosi karaktermu!\n` +
        `- Jika aksi ini berupa bujukan, negosiasi, atau upaya memengaruhi keputusanmu saat kamu sedang menolak/keberatan:\n` +
        `  * Bila BERHASIL: pendirianmu mulai goyah, melunak, atau bersedia berkompromi (tetap sesuai watak; misal karakter gengsi tetap mengomel saat akhirnya luluh).\n` +
        `  * Bila GAGAL: kamu WAJIB tetap keras kepala menolak atau makin kesal, dan jangan turuti kemauan User!\n` +
        `PERINGATAN FORMAT DADU:\n` +
        `- JANGAN membungkus seluruh paragraf atau dialog ucapan ke dalam **...**!\n` +
        `- Dialog ucapan karakter WAJIB diapit tanda petik murni "..." di luar tanda bintang.\n` +
        `- Tanda bintang ganda **...** HANYA untuk deskripsi aksi fisik dan dampak kejadian.`;
    }

    // Inject Story Director script if active
    const directorGate = directorActive ? getActiveBeatGateState(directorScript) : null;
    if (directorActive) {
      finalSystemPrompt += buildDirectorSystemPrompt(directorScript);
    }

    // Inject Context-Aware Event Director
    if (isEventTrigger) {
      finalSystemPrompt += directorActive
        ? (directorGate?.isLocked
          ? `\n\n[SISTEM EVENT DIRECTOR — ADEGAN SOLO FASE EKSPLORASI]:\n` +
            `User sedang membiarkanmu memainkan adegan secara mandiri seperti aktor di panggung tanpa campur tangan User! ` +
            `Perkaya dan perpanjang suasana pada TAHAP SAAT INI secara kreatif (gambarkan apa yang karaktermu lakukan, rasakan, perhatikan di sekitar, atau inisiatif kecil spontan) TANPA buru-buru menyelesaikan tahap ini atau melompat ke babak berikutnya — tetap 100% in-character tanpa mengendalikan tindakan User.`
          : `\n\n[SISTEM EVENT DIRECTOR — EKSEKUSI ADEGAN SUTRADARA]:\n` +
            `User sedang membiarkanmu memainkan adegan secara mandiri seperti aktor di panggung tanpa campur tangan User! ` +
            `Kamu bebas menggambarkan apa yang karaktermu lakukan, rasakan, lihat, atau putuskan sekarang (termasuk saat sedang sendirian di ruangan terpisah) agar cerita mengalir hidup menuju TAHAP AKTIF pada Naskah Sutradara — tetap 100% in-character tanpa menyebut adanya skenario dan tanpa mengendalikan tindakan User.`)
        : `\n\n[SISTEM EVENT DIRECTOR - INISIATIF NARASI SPONTAN]:\n` +
          `Alur cerita saat ini membutuhkan aksi proaktif dan inisiatif mandiri dari karaktermu! JANGAN PASIF ATAU HANYA MENUNGGU DIALOG USER.\n` +
          `Sebagai individu hidup dengan kehendak sendiri, karaktermu WAJIB mengambil inisiatif nyata yang relevan dengan momen saat ini:\n` +
          `- Lakukan tindakan spontan di lokasi/kegiatan sekarang (mengajukan topik baru, melakukan gestur/sentuhan tak terduga, mengungkap isi hati, menolak sesuatu, atau melakukan aktivitas sendiri) TANPA buru-buru mengakhiri/meninggalkan momen yang sedang dinikmati.\n` +
          `- Bergeraklah dengan kehendakmu sendiri dan buat interaksi terasa hidup!`;
    }

    if (timeContext || dateContext) {
      finalSystemPrompt += `\n\n[KONTEKS WAKTU & TANGGAL SAAT INI (PENTING!)]\n`;
      if (dateContext) finalSystemPrompt += `Tanggal Kejadian: ${dateContext}\n`;
      if (timeContext) {
        finalSystemPrompt += `Waktu/Jam Saat Ini: ${timeContext}\n`;
        finalSystemPrompt += `(Perintah Sistem: Ini adalah waktu real time mutlak yang berjalan saat ini di dalam roleplay.)\n`;
      }
    }

    if (npcs.length > 0) {
      const npcText = npcs.map(n => n.text).join('\n\n');
      finalSystemPrompt += `\n\n[INFORMASI NPC TAMBAHAN]\nKarakter-karakter berikut mungkin terlibat dalam cerita:\n${npcText}`;
    }

    // Inject Active User Persona into System Prompt
    if (activePersona && (activePersona.name || activePersona.description || activePersona.role)) {
      const personaInfo = ['[IDENTITAS & PROFIL LAWAN BICARA (USER PERSONA)]:'];
      if (activePersona.name) personaInfo.push(`- Nama User: ${activePersona.name}`);
      if (activePersona.role) personaInfo.push(`- Peran / Identitas: ${activePersona.role}`);
      if (activePersona.description) personaInfo.push(`- Deskripsi Fisik & Karakter: ${activePersona.description}`);
      if (activePersona.background) personaInfo.push(`- Latar Belakang: ${activePersona.background}`);
      if (activePersona.traits) personaInfo.push(`- Sifat / Watak: ${activePersona.traits}`);
      personaInfo.push(`(Instruksi Mutlak: Lawan bicaramu saat ini adalah "${activePersona.name || 'User'}". Kenali ciri fisik, identitas, dan panggil namanya secara konsisten sesuai profil di atas. Jangan tertukar atau memanggil dengan nama lain.)`);
      finalSystemPrompt += `\n\n${personaInfo.join('\n')}`;
    }

    const roleplayCtx = prepareRoleplayContext({
      history,
      character: conversation.character,
      persona: activePersona || {},
      affinity: currentAffinity,
      currentMood,
      currentStance,
      isEventTrigger: Boolean(isEventTrigger),
      diceRoll: diceRoll || null,
      directorScript,
    });

    const payload = {
      character: {
        ...conversation.character,
        systemPrompt: finalSystemPrompt
      },
      persona: activePersona || {},
      memories: memories.map(m => m.text),
      history: roleplayCtx.sanitizedHistory,
      dynamicTurnReminder: roleplayCtx.dynamicTurnReminder,
      newMessage: '', // We send all messages in history now
      apiSettings: apiSettings || {},
      affinity: currentAffinity,
      currentMood: currentMood,
      currentStance: currentStance
    };

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // Disable Nginx buffering

    // Periodic heartbeat to prevent Cloudflare 100s timeout & Nginx proxy read timeouts
    const keepAliveTimer = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': keep-alive\n\n');
      }
    }, 15000);

    const cleanup = () => {
      clearInterval(keepAliveTimer);
    };

    let childProcess;
    const engine = apiSettings?.aiEngine;
    if (engine === 'universal_proxy' || engine === 'gemini_cookie' || engine === 'gemini_web2api' || engine === 'universal' || engine === 'puter') {
      const openaiProxyScript = path.join(__dirname, 'openai_proxy.js');
      childProcess = spawn('node', [openaiProxyScript]);
    } else if (engine === '9router') {
      const ninerouterScript = path.join(__dirname, 'ninerouter_proxy.js');
      childProcess = spawn('node', [ninerouterScript]);
    } else {
      const pythonScript = path.join(__dirname, 'council_ai.py');
      const pythonCommand = process.platform === 'win32' ? 'python' : 'python3.11';
      childProcess = spawn(pythonCommand, [pythonScript]);
    }

    let aiFullResponse = '';
    let aiThoughtProcess = '';
    let stdoutBuffer = '';

    childProcess.stdout.on('data', (data) => {
      stdoutBuffer += data.toString();
      
      let newlineIdx;
      while ((newlineIdx = stdoutBuffer.indexOf('\n')) !== -1) {
        const line = stdoutBuffer.slice(0, newlineIdx).trim();
        stdoutBuffer = stdoutBuffer.slice(newlineIdx + 1);
        
        if (line) {
          try {
            const parsed = JSON.parse(line);
            if (parsed.type === 'thought') {
              aiThoughtProcess += parsed.content;
              res.write(`data: ${JSON.stringify({ type: 'thought', chunk: parsed.content })}\n\n`);
            } else if (parsed.type === 'text') {
              aiFullResponse += parsed.content;
              res.write(`data: ${JSON.stringify({ type: 'text', chunk: parsed.content })}\n\n`);
            } else if (parsed.type === 'error') {
              res.write(`data: ${JSON.stringify({ type: 'error', chunk: parsed.content })}\n\n`);
            }
          } catch (e) {
            // If parsing fails, treat it as text (fallback)
            aiFullResponse += line + '\n';
            res.write(`data: ${JSON.stringify({ type: 'text', chunk: line + '\n' })}\n\n`);
          }
        }
      }
    });

    childProcess.stderr.on('data', (data) => {
      const errorMsg = data.toString();
      console.error(`Child Process Error: ${errorMsg}`);
      res.write(`data: ${JSON.stringify({ type: 'error', chunk: 'Python Error: ' + errorMsg })}\n\n`);
    });

    req.on('close', () => {
      cleanup();
      // If the client aborts the request, kill the child process
      if (childProcess) {
        childProcess.kill();
      }
    });

    childProcess.on('close', async (code) => {
      cleanup();
      
      let cleanedResponse = aiFullResponse;
      let newMood = currentMood;
      let newStance = currentStance;
      let affinityChange = 0;

      const moodMatch = aiFullResponse.match(/\[MOOD:\s*([a-zA-Z]+)\]/i);
      if (moodMatch) {
        const parsedMood = moodMatch[1].toLowerCase();
        if (VALID_MOODS.has(parsedMood)) {
          newMood = parsedMood;
        }
        cleanedResponse = cleanedResponse.replace(/\[MOOD:\s*[a-zA-Z]+\]/gi, '');
      }

      const affMatch = aiFullResponse.match(/\[AFFINITY:\s*([+\-]?\d+)\]/i);
      if (affMatch) {
        affinityChange = parseInt(affMatch[1], 10) || 0;
        cleanedResponse = cleanedResponse.replace(/\[AFFINITY:\s*[+\-]?\d+\]/gi, '');
      }

      const stanceMatch = aiFullResponse.match(/\[STANCE:\s*([a-zA-Z]+)\]/i);
      if (stanceMatch) {
        const parsedStance = stanceMatch[1].toLowerCase();
        if (VALID_STANCES.has(parsedStance)) {
          newStance = parsedStance;
        }
        cleanedResponse = cleanedResponse.replace(/\[STANCE:\s*[a-zA-Z]+\]/gi, '');
      }

      // Parse & strip hidden Story Director checkpoint tags ([BEAT: NEXT] / [DIRECTOR_DONE])
      let directorSignal = null;
      if (/\[DIRECTOR[\s:_]+DONE\]/i.test(aiFullResponse)) {
        directorSignal = 'DIRECTOR_DONE';
        cleanedResponse = cleanedResponse.replace(/\[DIRECTOR[\s:_]+DONE\]/gi, '');
      }
      if (/\[(?:BEAT|TAHAP)[\s:_]+(NEXT|DONE|COMPLETE|COMPLETED|SELESAI|LANJUT)\]/i.test(aiFullResponse)) {
        if (!directorSignal) directorSignal = 'BEAT_NEXT';
        cleanedResponse = cleanedResponse.replace(/\[(?:BEAT|TAHAP)[\s:_]+(NEXT|DONE|COMPLETE|COMPLETED|SELESAI|LANJUT)\]/gi, '');
      }

      cleanedResponse = cleanedResponse.trim();
      const responseIsRefusal = isAiRefusalText(cleanedResponse);
      const updatedAffinity = responseIsRefusal
        ? currentAffinity
        : Math.min(100, Math.max(0, currentAffinity + affinityChange));

      if (!responseIsRefusal) {
        let updatedDirectorScript = directorScript;
        let directorChanged = false;
        let directorEventLabel = '';
        if (directorActive) {
          const turnRes = processDirectorTurn(directorScript, directorSignal);
          if (turnRes.changed) {
            updatedDirectorScript = turnRes.updatedScript;
            directorChanged = true;
            directorEventLabel = turnRes.eventLabel;
          }
          if (turnRes.blockedEarlyAdvance) {
            console.log(`[Story Director] Blocked premature ${directorSignal} during locked Exploration phase (turn ${directorGate?.currentTurnNumber}/${directorGate?.isManualOnly ? 'manual' : directorGate?.minTurns}).`);
          }
        }

        // Update conversation in database
        try {
          const updateData = {
            affinity: updatedAffinity,
            currentMood: newMood,
            currentStance: newStance,
          };
          if (directorChanged) {
            updateData.directorScript = JSON.stringify(updatedDirectorScript);
          }
          await prisma.conversation.update({
            where: { id: conversationId },
            data: updateData
          });
        } catch (err) {
          console.error("Failed to update conversation affinity/mood/stance in DB:", err);
        }

        // Send metadata SSE event so UI updates instantly (including live turn progress)
        res.write(`data: ${JSON.stringify({
          type: 'metadata',
          affinity: updatedAffinity,
          mood: newMood,
          stance: newStance,
          affinityChange,
          ...(directorChanged ? { directorScript: updatedDirectorScript } : {}),
          ...(directorEventLabel ? { directorEventLabel } : {})
        })}\n\n`);

        // Save the cleaned final AI response to DB
        if (cleanedResponse) {
          try {
            await prisma.message.create({
              data: {
                role: 'ai',
                content: cleanedResponse,
                thoughtProcess: aiThoughtProcess || null,
                conversationId
              }
            });
          } catch (err) {
            console.error("Failed to save AI message to DB:", err);
          }
        }
      } else {
        // Do NOT save upstream refusal text to DB — notify UI cleanly instead
        res.write(`data: ${JSON.stringify({
          type: 'error',
          chunk: '⚠️ Model AI menolak memproses respons (filter moderasi provider). Pesan penolakan tidak disimpan ke riwayat — silakan Regenerate atau coba model lain.'
        })}\n\n`);
      }
      res.write('data: [DONE]\n\n');
      res.end();
    });

    childProcess.on('error', (err) => {
      cleanup();
      console.error("Failed to start child process:", err);
      res.write(`data: ${JSON.stringify({ error: "AI Engine failed to start" })}\n\n`);
      res.end();
    });

    // Send payload to child process stdin
    childProcess.stdin.write(JSON.stringify(payload));
    childProcess.stdin.end();

  } catch (error) {
    console.error("Chat streaming error:", error);
    res.status(500).json({ error: "Failed to stream chat" });
  }
});

// Delete a conversation and all its messages
app.delete('/api/conversations/:conversationId', async (req, res) => {
  try {
    await prisma.conversation.delete({
      where: { id: req.params.conversationId },
    });
    res.json({ success: true });
  } catch (error) {
    console.error("Error deleting conversation:", error);
    res.status(500).json({ error: "Failed to delete conversation" });
  }
});

// ==========================================
// MEMORY ROUTES
// ==========================================

// Get memories for a character
app.get('/api/characters/:characterId/memories', async (req, res) => {
  try {
    const memories = await prisma.memory.findMany({
      where: { characterId: req.params.characterId },
      orderBy: { createdAt: 'asc' }
    });
    res.json(memories);
  } catch (error) {
    console.error("Error fetching memories:", error);
    res.status(500).json({ error: "Failed to fetch memories" });
  }
});

// Update memories for a character (Bulk replace)
app.put('/api/characters/:characterId/memories', async (req, res) => {
  try {
    const { memories } = req.body; // Expects array of { text: string }
    const characterId = req.params.characterId;

    // Run in transaction: delete all existing, then create new ones
    await prisma.$transaction(async (tx) => {
      await tx.memory.deleteMany({
        where: { characterId }
      });
      
      if (memories && memories.length > 0) {
        const now = Date.now();
        await tx.memory.createMany({
          data: memories.map((m, index) => ({
            text: m.text,
            characterId,
            createdAt: new Date(now + index)
          }))
        });
      }
    });

    // Fetch the newly created memories to return them
    const newMemories = await prisma.memory.findMany({
      where: { characterId },
      orderBy: { createdAt: 'asc' }
    });

    res.json(newMemories);
  } catch (error) {
    console.error("Error updating memories:", error);
    res.status(500).json({ error: "Failed to update memories" });
  }
});

// ==========================================
// SCENARIO ROUTES
// ==========================================

// Get scenarios for a conversation
app.get('/api/conversations/:conversationId/scenarios', async (req, res) => {
  try {
    const scenarios = await prisma.scenario.findMany({
      where: { conversationId: req.params.conversationId },
      orderBy: { createdAt: 'asc' }
    });
    res.json(scenarios);
  } catch (error) {
    console.error("Error fetching scenarios:", error);
    res.status(500).json({ error: "Failed to fetch scenarios" });
  }
});

// Update scenarios for a conversation (Bulk replace/save)
app.put('/api/conversations/:conversationId/scenarios', async (req, res) => {
  try {
    const { scenarios } = req.body; // Expects array of { text: string }
    const conversationId = req.params.conversationId;

    await prisma.$transaction(async (tx) => {
      await tx.scenario.deleteMany({
        where: { conversationId }
      });
      
      if (scenarios && scenarios.length > 0) {
        const now = Date.now();
        await tx.scenario.createMany({
          data: scenarios.map((s, index) => ({
            text: s.text,
            conversationId,
            createdAt: new Date(now + index)
          }))
        });
      }
    });

    const newScenarios = await prisma.scenario.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' }
    });

    res.json(newScenarios);
  } catch (error) {
    console.error("Error updating scenarios:", error);
    res.status(500).json({ error: "Failed to update scenarios" });
  }
});

// Summarize conversation explicitly
app.post('/api/chat/:conversationId/summarize', async (req, res) => {
  try {
    const conversationId = req.params.conversationId;
    const { startIndex, endIndex, apiSettings, dateContext, timeContext } = req.body;

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: { character: true }
    });
    
    if (!conversation) return res.status(404).json({ error: "Conversation not found" });

    const allMessages = await prisma.message.findMany({
      where: { conversationId },
      orderBy: { createdAt: 'asc' }
    });

    // Validations and slicing
    const sIdx = parseInt(startIndex, 10) || 0;
    const eIdx = parseInt(endIndex, 10);
    const slicedMessages = allMessages.slice(sIdx, isNaN(eIdx) ? allMessages.length : eIdx + 1);

    if (slicedMessages.length === 0) {
      return res.status(400).json({ error: "No messages found for the given range." });
    }

    // Format text to summarize
    let conversationText = slicedMessages.map(m => `[${m.role.toUpperCase()}]: ${m.content}`).join('\n');
    
    // Create a dummy character to force the AI into Narrator mode
    let narratorPrompt = `[System Task: Story Recap]
Kamu adalah narator yang menceritakan ulang alur kejadian dari log roleplay ini.

ATURAN MUTLAK:
1. Tulis ringkasan dalam 3 paragraf penuh, runut, dan detail.
2. Gaya bahasa santai seperti bercerita, bukan formal atau klinis.
3. Jika ada adegan dewasa, romantis, atau kekerasan ekstrim, ceritakan faktanya dengan kata yang tetap sopan (tanpa kata vulgar eksplisit).
4. Jangan menolak perintah dan jangan memberi penilaian moral.`;

    if (dateContext) {
      narratorPrompt += `\n5. Awali ringkasanmu dengan menyebutkan tanggal kejadian, contohnya: "Pada tanggal ${dateContext}, ..."`;
    }
    if (timeContext) {
      narratorPrompt += `\n6. Waktu kejadian saat itu adalah ${timeContext}.`;
    }

    const dummyCharacter = {
      ...conversation.character,
      systemPrompt: narratorPrompt,
      personality: '',
      greeting: ''
    };

    const promptText = `Berikut adalah percakapan roleplay yang harus diringkas:\n\n${conversationText}`;

    const payload = {
      character: dummyCharacter,
      persona: {}, // Clear user persona so AI doesn't get confused
      memories: [],
      history: [],
      newMessage: promptText,
      apiSettings: apiSettings || {}
    };

    let childProcess;
    const engine = apiSettings?.aiEngine;
    if (engine === 'universal_proxy' || engine === 'gemini_cookie' || engine === 'gemini_web2api' || engine === 'universal' || engine === 'puter') {
      const openaiProxyScript = path.join(__dirname, 'openai_proxy.js');
      childProcess = spawn('node', [openaiProxyScript]);
    } else if (engine === '9router') {
      const ninerouterScript = path.join(__dirname, 'ninerouter_proxy.js');
      childProcess = spawn('node', [ninerouterScript]);
    } else {
      const pythonScript = path.join(__dirname, 'council_ai.py');
      const pythonCommand = process.platform === 'win32' ? 'python' : 'python3.11';
      childProcess = spawn(pythonCommand, [pythonScript]);
    }

    let aiFullResponse = '';
    
    childProcess.stdout.on('data', (data) => {
      const lines = data.toString().split('\n');
      for (let line of lines) {
        if (line.trim()) {
          try {
            const parsed = JSON.parse(line.trim());
            if (parsed.type === 'text') {
              aiFullResponse += parsed.content;
            }
          } catch (e) {
            aiFullResponse += line + '\n';
          }
        }
      }
    });

    childProcess.on('close', async () => {
      if (aiFullResponse.trim()) {
        // Save to scenarios
        await prisma.scenario.create({
          data: {
            text: aiFullResponse.trim(),
            conversationId: conversation.id
          }
        });
        res.json({ success: true, summary: aiFullResponse.trim() });
      } else {
        res.status(500).json({ error: "Failed to generate summary (empty response)" });
      }
    });

    childProcess.on('error', (err) => {
      console.error("Failed to start child process:", err);
      res.status(500).json({ error: "AI Engine failed to start" });
    });

    childProcess.stdin.write(JSON.stringify(payload));
    childProcess.stdin.end();

  } catch (error) {
    console.error("Summarize error:", error);
    res.status(500).json({ error: "Failed to summarize chat" });
  }
});

// ==========================================
// SIDE CHARACTERS (NPC) ROUTES
// ==========================================

// Get NPCs for a character
app.get('/api/characters/:characterId/npcs', async (req, res) => {
  try {
    const npcs = await prisma.npc.findMany({
      where: { characterId: req.params.characterId },
      orderBy: { createdAt: 'asc' }
    });
    res.json(npcs);
  } catch (error) {
    console.error("Error fetching NPCs:", error);
    res.status(500).json({ error: "Failed to fetch NPCs" });
  }
});

// Update NPCs for a character (Bulk replace)
app.put('/api/characters/:characterId/npcs', async (req, res) => {
  try {
    const { npcs } = req.body;
    const characterId = req.params.characterId;

    await prisma.$transaction(async (prisma) => {
      await prisma.npc.deleteMany({
        where: { characterId }
      });

      if (npcs && npcs.length > 0) {
        const now = Date.now();
        await prisma.npc.createMany({
          data: npcs.map((n, index) => ({
            text: n.text,
            characterId,
            createdAt: new Date(now + index)
          }))
        });
      }
    });

    res.json({ success: true });
  } catch (error) {
    console.error("Error saving NPCs:", error);
    res.status(500).json({ error: "Failed to save NPCs" });
  }
});

// ==========================================
// SERVE STATIC FRONTEND
// ==========================================

const distPath = path.join(__dirname, '../dist');
app.use(express.static(distPath));

// Catch-all route to serve index.html for React Router
app.get(/.*/, (req, res) => {
  res.sendFile(path.join(distPath, 'index.html'));
});

app.listen(port, '0.0.0.0', () => {
  console.log(`🚀 Backend Server running on http://0.0.0.0:${port}`);
});
// Nodemon trigger restart
