/**
 * audiosticker — reply VIDEO → sticker anim + audio mono
 *
 * Pola:
 *   reply video + ,audiosticker [--crop] [--prem] [--static] [--fps N] [--dur N] [--mirror]
 *   Flag (bisa digabung):
 *     --crop     crop center ke kotak (tanpa pad letterbox)
 *     --prem     stiker premium (isAvatar/premium mark)
 *     --static   frame pertama saja (bukan anim)
 *     --fps N    fps webp (default 24)
 *     --dur N    potong detik (default 25, max 25)
 *     --mirror   flip horizontal
 *     --q N      quality webp 0-100 hint
 *
 * Path: commands/tools/audiosticker.js
 */
import { randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync } from 'node:fs'
import { readFile, writeFile, unlink, mkdir, readdir, stat } from 'node:fs/promises'
import path from 'node:path'
import os from 'node:os'
import sharp from 'sharp'
import { toUserJid } from '../../shared/utils.js'
const PREFIX = '!'

const execFileAsync = promisify(execFile)
const MAX_DURATION = 25
const TMP = path.join(os.tmpdir(), 'wa-audiosticker')

const ASSETS_DIR = path.join(process.cwd(), 'assets')
const AUDIO_TTL_MS = 24 * 60 * 60 * 1000

export function getSavedAudioPath(event, jid, client = null) {
  let sender = event?.key?.participant
  if (!sender && event?.key?.fromMe && client?.getCredentials) {
    const creds = client.getCredentials()
    sender = creds?.meLid ? toUserJid(creds.meLid) : creds?.meJid ? toUserJid(creds.meJid) : null
  }
  if (!sender) {
    sender = event?.key?.remoteJid || jid
  }
  const safeKey = String(sender).replace(/[^a-zA-Z0-9_-]/g, '_')
  return path.join(ASSETS_DIR, `sa_audio_${safeKey}.ogg`)
}

export async function cleanupExpiredAudios() {
  try {
    if (!existsSync(ASSETS_DIR)) return
    const files = await readdir(ASSETS_DIR)
    const now = Date.now()
    await Promise.all(
      files
        .filter((f) => f.startsWith('sa_audio_') && f.endsWith('.ogg'))
        .map(async (f) => {
          const fullPath = path.join(ASSETS_DIR, f)
          const info = await stat(fullPath).catch(() => null)
          if (info && now - info.mtimeMs > AUDIO_TTL_MS) {
            await unlink(fullPath).catch(() => {})
          }
        })
    )
  } catch {
    // ignore
  }
}

function pickAudio(msg) {
  const m = unwrap(msg)
  return m?.audioMessage || m?.stickerMessage?.audioMessage || null
}

export function pickImage(msg) {
  return unwrap(msg)?.imageMessage || null
}

export function pickSticker(msg) {
  return unwrap(msg)?.stickerMessage || null
}

export async function stickerToWebp(stickerBuf, flags = {}) {
  const needsTransform = Boolean(flags.static || flags.mirror || flags.crop || flags.q)
  if (!needsTransform && stickerBuf.length <= WEBP_HARD_MAX) {
    return stickerBuf
  }

  let pipeline = sharp(stickerBuf, { animated: !flags.static })
  if (flags.mirror) {
    pipeline = pipeline.flop()
  }
  if (flags.crop) {
    pipeline = pipeline.resize(512, 512, { fit: 'cover' })
  }
  return pipeline
    .webp({ quality: flags.q || 80 })
    .toBuffer()
}

export async function imageToWebp(imgPath, flags) {
  const out = tmp('webp')
  const vf = buildVf(512, 1, { ...flags, static: true })
  await execFileAsync('ffmpeg', [
    '-y',
    '-i', imgPath,
    '-vf', vf,
    '-c:v', 'libwebp',
    '-q:v', String(flags.q || 80),
    '-f', 'webp',
    out
  ])
  const buf = await readFile(out)
  await rm(out)
  return buf
}

/** Parse flag dari arg command; bisa digabung */
export function parseFlags(arg) {
  const flags = {
    crop: false,
    prem: false,
    static: false,
    mirror: false,
    fps: null,
    dur: null,
    q: null
  }
  const tokens = String(arg || '').trim().split(/\s+/).filter(Boolean)
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i]
    const low = t.toLowerCase()
    if (low === '--crop' || low === '-c') flags.crop = true
    else if (low === '--prem' || low === '--premium' || low === '-p') flags.prem = true
    else if (low === '--static' || low === '--still') flags.static = true
    else if (low === '--mirror' || low === '--flip') flags.mirror = true
    else if (low === '--fps' || low.startsWith('--fps=')) {
      const v = low.includes('=') ? low.split('=')[1] : tokens[++i]
      const n = parseInt(v, 10)
      if (Number.isFinite(n) && n >= 1 && n <= 30) flags.fps = n
    } else if (low === '--dur' || low === '--duration' || low.startsWith('--dur=')) {
      const v = low.includes('=') ? low.split('=')[1] : tokens[++i]
      const n = parseFloat(v)
      if (Number.isFinite(n) && n > 0) flags.dur = Math.min(MAX_DURATION, n)
    } else if (low === '--q' || low === '--quality' || low.startsWith('--q=')) {
      const v = low.includes('=') ? low.split('=')[1] : tokens[++i]
      const n = parseInt(v, 10)
      if (Number.isFinite(n) && n >= 1 && n <= 100) flags.q = n
    }
  }
  return flags
}

/** vf chain: fps + scale/crop/pad + optional mirror */
function buildVf(size, fps, flags) {
  const parts = []
  if (flags.static) parts.push('select=eq(n\\,0)')
  else parts.push(`fps=${fps}`)
  if (flags.mirror) parts.push('hflip')
  if (flags.crop) {
    // isi frame kotak penuh (crop center)
    parts.push(
      `scale=${size}:${size}:force_original_aspect_ratio=increase`,
      `crop=${size}:${size}`
    )
  } else {
    parts.push(
      `scale=${size}:${size}:force_original_aspect_ratio=decrease`,
      `format=rgba`,
      `pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=#00000000`
    )
  }
  if (!flags.crop) {
    // format+pad already; crop path needs format
  } else {
    parts.push('format=rgba')
  }
  parts.push('setsar=1')
  return parts.join(',')
}


let patched = false

export async function ensureTmp() {
  await mkdir(TMP, { recursive: true })
}

export function tmp(ext) {
  return path.join(TMP, `as_${Date.now()}_${randomBytes(4).toString('hex')}.${ext}`)
}

export async function rm(...files) {
  for (const f of files) {
    if (!f) continue
    try {
      await unlink(f)
    } catch {
      /* ignore */
    }
  }
}

function getQuotedMessage(event) {
  const msg = unwrap(event?.message)
  return (
    msg.extendedTextMessage?.contextInfo?.quotedMessage ||
    msg.imageMessage?.contextInfo?.quotedMessage ||
    msg.videoMessage?.contextInfo?.quotedMessage ||
    msg.stickerMessage?.contextInfo?.quotedMessage ||
    msg.audioMessage?.contextInfo?.quotedMessage ||
    null
  )
}

function unwrap(msg) {
  let cur = msg
  for (let i = 0; i < 6 && cur; i++) {
    const next =
      cur.ephemeralMessage?.message ||
      cur.viewOnceMessage?.message ||
      cur.viewOnceMessageV2?.message ||
      cur.viewOnceMessageV2Extension?.message ||
      cur.documentWithCaptionMessage?.message ||
      cur.editedMessage?.message
    if (!next) break
    cur = next
  }
  return cur || {}
}

/** Ambil video dari pesan (self / quoted) */
export function pickVideo(message) {
  if (!message) return null
  const m = unwrap(message)
  if (m.videoMessage) {
    return {
      node: m.videoMessage,
      seconds: Number(m.videoMessage.seconds || 0),
      mime: m.videoMessage.mimetype || 'video/mp4'
    }
  }
  if (m.documentMessage) {
    const mime = String(m.documentMessage.mimetype || '').toLowerCase()
    if (mime.startsWith('video/')) {
      return {
        node: m.documentMessage,
        seconds: Number(m.documentMessage.seconds || 0),
        mime
      }
    }
  }
  return null
}

export async function downloadToFile(client, event, messageObj, outPath) {
  const dlTarget = messageObj || event?.message || event
  if (typeof client.message?.downloadToFile === 'function') {
    await client.message.downloadToFile(dlTarget, outPath)
    return outPath
  }
  if (typeof client.message?.downloadBytes === 'function') {
    const buf = await client.message.downloadBytes(dlTarget)
    await writeFile(outPath, Buffer.from(buf))
    return outPath
  }
  throw new Error('download media tidak tersedia')
}

/** Target ukuran sticker anim WA (~500KB aman, hard max 900KB) */
const WEBP_SOFT_MAX = 500 * 1024
const WEBP_HARD_MAX = 900 * 1024

/**
 * Pass-2: re-encode webp yang sudah jadi biar lebih kecil
 * (double compressor)
 */
async function recompressWebp(inputBuf, qv, fpsHint) {
  const inn = tmp('in.webp')
  const out = tmp('out.webp')
  try {
    await writeFile(inn, inputBuf)
    // webp → frames → webp lebih agresif
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i',
        inn,
        '-vf',
        `fps=${fpsHint},scale=512:512:force_original_aspect_ratio=decrease,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,setsar=1`,
        '-c:v',
        'libwebp',
        '-lossless',
        '0',
        '-compression_level',
        '6',
        '-q:v',
        String(qv),
        '-loop',
        '0',
        '-an',
        out
      ],
      { timeout: 90000, maxBuffer: 4 * 1024 * 1024 }
    )
    return await readFile(out)
  } finally {
    await rm(inn, out)
  }
}

/**
 * Video → animated webp 24fps + double compress kalau masih gede
 */
export async function videoToAnimatedWebp(videoPath, flags = {}) {
  const out = tmp('webp')
  const baseFps = flags.static ? 1 : (flags.fps || 24)
  const dur = flags.dur || MAX_DURATION
  const qBoost = flags.q != null ? Math.max(5, Math.min(90, flags.q)) : null
  // fps, q:v, scale
  let profiles = [
    [baseFps, qBoost ?? 50, 512],
    [baseFps, qBoost != null ? Math.max(10, qBoost - 15) : 35, 512],
    [Math.max(6, baseFps - 6), 28, 480],
    [Math.max(5, baseFps - 9), 22, 480],
    [12, 18, 384],
    [10, 14, 384],
    [8, 10, 320]
  ]
  if (flags.static) {
    profiles = [
      [1, qBoost ?? 60, 512],
      [1, 40, 480],
      [1, 25, 384]
    ]
  }
  let best = null
  let lastErr = null

  for (const [fps, qv, size] of profiles) {
    try {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          videoPath,
          '-t',
          String(dur),
          '-vf',
          buildVf(size, fps, flags),
          '-c:v',
          'libwebp',
          '-lossless',
          '0',
          '-compression_level',
          '6',
          '-q:v',
          String(qv),
          '-loop',
          '0',
          '-preset',
          'picture',
          '-an',
          '-vsync',
          '0',
          out
        ],
        { timeout: 120000, maxBuffer: 4 * 1024 * 1024 }
      )
      let buf = await readFile(out)

      // double compressor kalau masih di atas soft max
      if (buf.length > WEBP_SOFT_MAX) {
        for (const [q2, f2] of [
          [Math.max(8, qv - 10), Math.max(6, fps - 4)],
          [Math.max(5, qv - 18), Math.max(5, fps - 8)],
          [4, 5]
        ]) {
          try {
            const smaller = await recompressWebp(buf, q2, f2)
            if (smaller.length < buf.length) buf = smaller
            if (buf.length <= WEBP_SOFT_MAX) break
          } catch {
            /* ignore */
          }
        }
      }

      if (!best || buf.length < best.length) best = buf

      if (buf.length <= WEBP_SOFT_MAX) {
        await rm(out)
        return buf
      }
      lastErr = new Error(`webp terlalu besar: ${buf.length}`)
    } catch (e) {
      lastErr = e
    }
  }
  await rm(out)

  // terima best kalau masih di bawah hard max
  if (best && best.length <= WEBP_HARD_MAX) return best
  throw lastErr || new Error('gagal convert video → webp')
}

/**
 * Video → audio mono opus (WA hanya terima mono untuk sticker audio)
 * -ac 1 wajib
 */
export async function videoToMonoOpus(videoPath, flags = {}) {
  const dur = flags.dur || MAX_DURATION
  const out = tmp('ogg')
  try {
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-i',
        videoPath,
        '-vn',
        '-t',
        String(dur),
        '-ac',
        '1', // MONO — penting
        '-ar',
        '48000',
        '-c:a',
        'libopus',
        '-b:a',
        '48k',
        '-vbr',
        'on',
        '-application',
        'audio',
        '-f',
        'ogg',
        out
      ],
      { timeout: 120000, maxBuffer: 2 * 1024 * 1024 }
    )
    const buf = await readFile(out)
    if (!buf || buf.length < 200) throw new Error('audio kosong / terlalu pendek')
    return buf
  } catch (e) {
    // fallback tanpa application flag
    try {
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-i',
          videoPath,
          '-vn',
          '-t',
          String(dur),
          '-ac',
          '1',
          '-ar',
          '48000',
          '-c:a',
          'libopus',
          '-b:a',
          '32k',
          '-f',
          'ogg',
          out
        ],
        { timeout: 120000, maxBuffer: 2 * 1024 * 1024 }
      )
      const buf = await readFile(out)
      if (!buf || buf.length < 200) throw e
      return buf
    } catch (e2) {
      throw new Error(
        `extract audio mono gagal: ${String(e2?.message || e?.message || e2).slice(0, 180)}`,
        { cause: e2 }
      )
    }
  } finally {
    await rm(out)
  }
}

export function waveform(seed, n = 64) {
  const wf = Buffer.alloc(n)
  for (let i = 0; i < n; i++) {
    const b = seed?.length ? seed[(i * 19 + 7) % seed.length] : i * 11
    wf[i] = 18 + (b % 76)
  }
  return wf
}

export async function uploadSticker(client, buf, overrides = {}) {
  const up = await client.message.upload(buf, {
    type: 'sticker',
    mimetype: 'image/webp'
  })
  return {
    url: up.url,
    directPath: up.directPath,
    mediaKey: up.mediaKey,
    mimetype: up.mimetype || 'image/webp',
    fileSha256: up.fileSha256,
    fileEncSha256: up.fileEncSha256,
    fileLength: up.fileLength,
    mediaKeyTimestamp: up.mediaKeyTimestamp,
    isAnimated: true,
    isLottie: false,
    isAvatar: false,
    isAiSticker: false,
    ...overrides
  }
}

export async function uploadAudioMono(client, oggBuf, seconds, overrides = {}) {
  const mimetype = overrides.mimetype || 'audio/ogg; codecs=opus'
  const up = await client.message.upload(oggBuf, {
    type: 'audio',
    mimetype
  })
  const sec = Math.max(
    1,
    Math.min(MAX_DURATION, Math.round(seconds || 5))
  )
  return {
    url: up.url,
    directPath: up.directPath,
    mediaKey: up.mediaKey,
    mimetype: up.mimetype || mimetype,
    fileSha256: up.fileSha256,
    fileEncSha256: up.fileEncSha256,
    fileLength: up.fileLength,
    mediaKeyTimestamp: up.mediaKeyTimestamp,
    ptt: true,
    seconds: sec,
    waveform: waveform(oggBuf),
    ...overrides
  }
}

async function loadProto() {
  const tries = [
    async () => (await import('zapo-js')).proto,
    async () => (await import('zapo-js')).default?.proto,
    async () => {
      const { createRequire } = await import('node:module')
      const { pathToFileURL } = await import('node:url')
      const { join } = await import('node:path')
      const req = createRequire(join(process.cwd(), 'package.json'))
      const root = join(req.resolve('zapo-js/package.json'), '..')
      const m = await import(
        pathToFileURL(join(root, 'dist/esm/WAProto/index.js')).href
      )
      return m.proto || m
    }
  ]
  for (const t of tries) {
    try {
      const p = await t()
      if (p?.Message || p?.encode) return p
    } catch {
      /* ignore */
    }
  }
  return null
}

/**
 * Patch encode seperti snippet Baileys yang jalan:
 *   Message.audioStickerMessage → 1074 (FutureProofMessage)
 *   StickerMessage.audioMessage → 210 (AudioMessage)
 */
function patchLikeBaileys(proto) {
  if (!proto || patched) return patched
  const Message = proto.Message || proto
  const StickerMessage = Message.StickerMessage || proto.StickerMessage
  const AudioMessage = Message.AudioMessage || proto.AudioMessage
  const FutureProofMessage =
    Message.FutureProofMessage || proto.FutureProofMessage

  if (!Message?.encode) return false

  const list = []
  if (FutureProofMessage?.encode) {
    list.push([Message, 'audioStickerMessage', 1074, FutureProofMessage])
  }
  if (StickerMessage?.encode && AudioMessage?.encode) {
    list.push([StickerMessage, 'audioMessage', 210, AudioMessage])
  }

  let applied = 0
  for (const [type, field, tag, schema] of list) {
    if (!type?.encode || type[`__as_${tag}`]) continue
    // zapo-js >=1.12 natively encodes audioStickerMessage & audioMessage
    if (String(type.encode).includes(field)) {
      type[`__as_${tag}`] = true
      continue
    }
    const prev = type.encode
    type.encode = function (message, writer) {
      writer = prev.call(this, message, writer)
      if (message?.[field]) {
        schema.encode(message[field], writer.uint32(tag).fork()).ldelim()
      }
      return writer
    }
    type[`__as_${tag}`] = true
    applied++
  }
  patched = true
  if (applied > 0) {
    console.log('[audiosticker] proto patched 1074+210')
  }
  return true
}

export async function ensureAudioStickerProto() {
  const proto = await loadProto()
  if (proto) patchLikeBaileys(proto)
}

export async function stickerAudioCommand(sock, jid, event, args = []) {
    const client = sock
    const arg = Array.isArray(args) ? args.join(' ') : String(args || '')
    const ctx = {
      reply: (text) => sock.message.send(jid, { type: 'text', text }),
      react: () => Promise.resolve(),
    }
    const flags = parseFlags(arg)
    const tokens = String(arg || '').trim().split(/\s+/).filter(Boolean).map((t) => t.toLowerCase())
    const isSave = tokens.includes('--save') || tokens.includes('--sv')

    try {
      await cleanupExpiredAudios()
      const savedAudioPath = getSavedAudioPath(event, jid, client)
      const quoted = getQuotedMessage(event)
      const self = event?.message || {}
      const video = pickVideo(quoted) || pickVideo(self)
      const audio = pickAudio(quoted) || pickAudio(self)
      const sticker = pickSticker(quoted) || pickSticker(self)
      const image = pickImage(quoted) || pickImage(self)

      if (isSave) {
        if (!audio && !video) {
          return ctx.reply(`Reply *audio* atau *video* + *${PREFIX}sa --save* (atau *--sv*) untuk menyimpan audio.`)
        }
        await ensureTmp()
        const srcPath = tmp(video ? 'mp4' : 'ogg')
        const msgObj = video
          ? (pickVideo(quoted) ? quoted : self)
          : { audioMessage: audio }
        await downloadToFile(client, event, msgObj, srcPath)
        const oggBuf = await videoToMonoOpus(srcPath, flags)
        await rm(srcPath)
        await mkdir(ASSETS_DIR, { recursive: true })
        await writeFile(savedAudioPath, oggBuf)
        return ctx.reply('✅ Audio berhasil disimpan (berlaku 24 jam).')
      }

      if (!video && !image && !sticker) {
        return ctx.reply(
          `Reply *video* atau *gambar/stiker* + *${PREFIX}sa* [flags]\n` +
            `Simpan audio: reply audio/video + *${PREFIX}sa --save*\n` +
            `Flags: *--crop* *--prem* *--static* *--mirror* *--fps N* *--dur N* *--q N*`
        )
      }

      const maxDur = flags.dur || MAX_DURATION

      await ctx.react('⏳').catch(() => {})
      await ensureTmp()

      let webpBuf
      let oggBuf
      let audioDur = maxDur
      let isAnimatedOutput = !flags.static

      if (video) {
        const vidPath = tmp('mp4')
        const msgObj = pickVideo(quoted) ? quoted : self
        await downloadToFile(client, event, msgObj, vidPath)
        ;[webpBuf, oggBuf] = await Promise.all([
          videoToAnimatedWebp(vidPath, flags),
          videoToMonoOpus(vidPath, flags)
        ])
        await rm(vidPath)
        audioDur = Math.min(video.seconds || maxDur, maxDur)
      } else if (sticker) {
        if (!existsSync(savedAudioPath)) {
          return ctx.reply(`❌ Belum ada audio tersimpan. Reply audio/video dengan *${PREFIX}sa --save* dulu.`)
        }
        const msgObj = unwrap(pickSticker(quoted) ? quoted : self)
        const [rawStickerBuf, savedOgg] = await Promise.all([
          client.message.downloadBytes(msgObj).then((b) => Buffer.from(b)),
          readFile(savedAudioPath)
        ])
        webpBuf = await stickerToWebp(rawStickerBuf, flags)
        oggBuf = savedOgg
        isAnimatedOutput = flags.static ? false : Boolean(sticker.isAnimated)
      } else {
        if (!existsSync(savedAudioPath)) {
          return ctx.reply(`❌ Belum ada audio tersimpan. Reply audio/video dengan *${PREFIX}sa --save* dulu.`)
        }
        const imgPath = tmp('img')
        const msgObj = unwrap(pickImage(quoted) ? quoted : self)
        await downloadToFile(client, event, msgObj, imgPath)
        ;[webpBuf, oggBuf] = await Promise.all([
          imageToWebp(imgPath, flags),
          readFile(savedAudioPath)
        ])
        await rm(imgPath)
        isAnimatedOutput = false
      }

      const stickerMessage = await uploadSticker(client, webpBuf, {
        isAnimated: isAnimatedOutput,
        isLottie: sticker ? Boolean(sticker.isLottie) : false
      })
      const audioMessage = await uploadAudioMono(client, oggBuf, audioDur)

      // --prem : mark premium-like sticker (sprem style)
      if (flags.prem) {
        stickerMessage.isAvatar = true
        stickerMessage.isAiSticker = false
        stickerMessage.premium = 1
        stickerMessage.isAnimated = isAnimatedOutput
      }
      if (flags.static) {
        stickerMessage.isAnimated = false
      }

      await ensureAudioStickerProto()

      stickerMessage.audioMessage = audioMessage

      const prepared = { stickerMessage }
      const payload = {
        stickerMessage,
        audioStickerMessage: { message: prepared },
        messageContextInfo: {
          messageSecret: randomBytes(32)
        }
      }

      await client.message.send(jid, payload, {
        additionalAttributes: { type: 'media' }
      })

      await ctx.react('✅').catch(() => {})
    } catch (err) {
      console.error('[audiosticker]', err)
      await ctx.react('❌').catch(() => {})
      return ctx.reply(`❌ ${String(err?.message || err).slice(0, 280)}`)
    }
}
