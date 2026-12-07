import { useEffect, useState } from 'react';
import { normName } from './venues';
import { teamNameVariants } from './teamNames';
import { nationCode } from './nations';
import { MF_BASE, MF_FALLBACK_PLAYERS, type MfPlayer } from './adapters/matiasFoot';

// Emblemas dos adversários.
// 1) Matias Foot: a classificação de cada competição do Tomás e do Vasco traz o
//    logo do zerozero de cada equipa (cobre os adversários deles).
// 2) /api/crest (TheSportsDB) para os restantes (Benfica sénior, Europa…).
// Tudo fica em localStorage (e as imagens na cache do SW), por isso a segunda
// vez já não pede nada e funciona sem rede. Qualquer falha → iniciais.

const KEY = 'ms_crests_v1';
const MF_KEY = 'ms_crests_mf_v1';
const DAY = 86_400_000;
const RETRY_MISS = 7 * DAY;
const MF_REFRESH = 7 * DAY;

interface Entry {
  /** URL do emblema ou null (procurado e não encontrado). */
  s: string | null;
  t: number;
}

const AFFIX = /\b(fc|cf|sc|cd|ud|ad|gd|sad|fk|nk|sk|ac|afc|cp|kv|gnk|hnk|clube|club)\b/g;
const YOUTH = /\b(sub ?\d+|u ?\d+|juniores|juvenis|b)$/;

/** Chaves de correspondência de um nome: normalizado (com aliases) e o essencial sem "CD/FC/Sub-19". */
export function crestKeys(name: string): string[] {
  const out: string[] = [];
  for (const v of teamNameVariants(name)) {
    const n = normName(v.replace(/\.(?=\p{L})/gu, ''));
    const c = n.replace(YOUTH, '').replace(AFFIX, ' ').replace(/\s+/g, ' ').trim();
    for (const k of [n, c]) if (k.length >= 2 && !out.includes(k)) out.push(k);
  }
  return out;
}

/** Iniciais de último recurso: siglas ("OFI", "PSV") completas; senão 1.ª letra de 2 palavras ou 2 letras de uma. */
export function teamInitials(name: string): string {
  const words = name
    .replace(/\.(?=\p{L})/gu, '')
    .replace(/\b(fc|cf|sc|cd|cp|ud|ad|gd|sad|fk|nk|sub-?\d+|u-?\d+|b)\b/gi, ' ')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => w && !/^(de|da|do|dos|das|e|of|the)$/i.test(w));
  if (!words.length) return '?';
  const first = words[0];
  if (/^\p{Lu}{2,4}$/u.test(first) && first.length <= 4) return first;
  if (words.length === 1) return first.slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

// ── Cache ────────────────────────────────────────────────────────────────────
let cache: Record<string, Entry> | null = null;
const listeners = new Set<() => void>();

function store(): Record<string, Entry> {
  if (cache) return cache;
  try {
    cache = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '{}') ?? {};
  } catch {
    cache = {};
  }
  return cache!;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
function save() {
  for (const l of listeners) l();
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try {
      globalThis.localStorage?.setItem(KEY, JSON.stringify(store()));
    } catch {}
  }, 300);
}

function put(name: string, src: string | null, now = Date.now()) {
  const c = store();
  for (const k of crestKeys(name)) {
    // Um emblema encontrado nunca é apagado por um "não encontrado" de outra variante.
    if (src || !c[k]?.s) c[k] = { s: src, t: now };
  }
}

/** Entrada em cache para o nome (emblema, null = sem emblema conhecido, undefined = por procurar). */
function lookup(name: string): Entry | undefined {
  const c = store();
  const keys = crestKeys(name);
  for (const k of keys) if (c[k]?.s) return c[k];
  for (const k of keys) if (c[k]) return c[k];
  return undefined;
}

// ── Matias Foot (classificações) ─────────────────────────────────────────────
let mfReady: Promise<void> | null = null;

function loadMf(): Promise<void> {
  if (mfReady) return mfReady;
  mfReady = (async () => {
    try {
      const last = Number(globalThis.localStorage?.getItem(MF_KEY) ?? 0);
      if (Date.now() - last < MF_REFRESH) return;
      let players: MfPlayer[] = MF_FALLBACK_PLAYERS;
      try {
        const r = await fetch(`${MF_BASE}/api/players`);
        if (r.ok) players = await r.json();
      } catch {}
      const jobs = players.flatMap((p) => p.competitions.map((c) => `${MF_BASE}/api/standings/${p.id}/${c.id}`));
      let any = false;
      await Promise.all(
        jobs.map(async (u) => {
          try {
            const r = await fetch(u);
            if (!r.ok) return;
            const j = (await r.json()) as { data?: { name?: string; logoUrl?: string }[] };
            for (const t of j.data ?? []) {
              if (t.name && t.logoUrl && /^https:\/\//.test(t.logoUrl)) {
                put(t.name, t.logoUrl);
                any = true;
              }
            }
          } catch {}
        }),
      );
      if (any) {
        globalThis.localStorage?.setItem(MF_KEY, String(Date.now()));
        save();
      }
    } catch {}
  })();
  return mfReady;
}

// ── Pesquisa remota (/api/crest), com fila sem repetidos ─────────────────────
const queued = new Set<string>();
const failed = new Set<string>();
const queue: string[] = [];
let running = 0;

function stale(e: Entry | undefined): boolean {
  return !e || (!e.s && Date.now() - e.t > RETRY_MISS);
}

async function resolve(name: string): Promise<boolean> {
  await loadMf();
  if (!stale(lookup(name))) {
    save();
    return false;
  }
  try {
    const qs = teamNameVariants(name).slice(0, 3).map((v) => `q=${encodeURIComponent(v)}`).join('&');
    const r = await fetch(`/api/crest?${qs}`);
    if (!r.ok) throw new Error(String(r.status));
    const j = (await r.json()) as { badge?: string | null };
    put(name, typeof j.badge === 'string' && /^https:\/\//.test(j.badge) ? j.badge : null);
    save();
  } catch {
    // Sem rede ou limite de pedidos: mais 2 tentativas espaçadas; depois, na próxima abertura.
    const k = normName(name);
    const n = (tries.get(k) ?? 0) + 1;
    tries.set(k, n);
    if (n <= 2) setTimeout(() => queue.push(name) && pump(), 20_000 * n);
    else failed.add(k);
  }
  return true;
}

const tries = new Map<string, number>();

function pump() {
  while (running < 1 && queue.length) {
    const n = queue.shift()!;
    running++;
    // Espaçado: a chave gratuita do TheSportsDB limita pedidos por minuto.
    resolve(n)
      .then((remote) => remote && new Promise((r) => setTimeout(r, 1500)))
      .finally(() => {
        running--;
        pump();
      });
  }
}

function request(name: string) {
  const k = normName(name);
  if (queued.has(k) || failed.has(k)) return;
  queued.add(k);
  // O que acabou de aparecer no ecrã passa à frente.
  queue.unshift(name);
  pump();
}

/** URL do emblema de um clube (ou undefined: a mostrar iniciais). Selecções não passam por aqui (bandeiras). */
export function useCrest(name: string | undefined): string | undefined {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!name || nationCode(name)) return;
    const l = () => tick((x) => x + 1);
    listeners.add(l);
    if (stale(lookup(name))) request(name);
    return () => {
      listeners.delete(l);
    };
  }, [name]);
  if (!name || nationCode(name)) return undefined;
  return crestSrc(lookup(name)?.s);
}

/** O zerozero não serve imagens directamente ao browser: passam pelo proxy /api/crest. */
export function crestSrc(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return /^https:\/\/www\.zerozero\.pt\//.test(url) ? `/api/crest?img=${encodeURIComponent(url)}` : url;
}

/** Só para testes. */
export const __crests = { put, lookup, reset: () => ((cache = {}), queued.clear(), failed.clear()) };
