"use client";

/* Typed client for the HaatSetu API. Runs in the browser: public pages are
   fetched from the buyer's own device so opens are counted per person, and the
   studio keeps its token in localStorage. */

import { resolveApiBase } from "@/lib/api-base";

export const API_BASE = resolveApiBase();

const TOKEN_KEY = "hk.token";
const USER_KEY = "hk.user";

/** `onboarded` is false for a new artisan until she finishes onboarding. Missing on older sessions: treat as done. */
export type VoiceAnswer = {
  field: string;
  transcript: string;
  /** What she sees: her own script for name, village, district and craft. */
  value: string | number | null;
  /** The English form, stored as the main record ("Devansh" for "देवांश"). */
  value_en?: string | number | null;
  /** The language she answered in. */
  language?: string | null;
  follow_up: string | null;
};

/** What Setu made of her problem. `topic` is an id from lib/katha/help-topics.ts. */
export type Assist = { transcript: string; topic: string | null; kit_id: string | null; follow_up: string | null };

export type Session = { token: string; userId: string; name: string; role: string; onboarded?: boolean; phone?: string };

const sessionListeners = new Set<() => void>();
/** Hear about signing in and out, including when the server says a sign-in has expired. */
export function subscribeSession(fn: () => void) {
  sessionListeners.add(fn);
  return () => {
    sessionListeners.delete(fn);
  };
}

export function getSession(): Session | null {
  if (typeof window === "undefined") return null;
  const token = localStorage.getItem(TOKEN_KEY);
  const user = localStorage.getItem(USER_KEY);
  if (!token || !user) return null;
  try {
    return { token, ...JSON.parse(user) };
  } catch {
    return null;
  }
}

export function saveSession(s: Session) {
  localStorage.setItem(TOKEN_KEY, s.token);
  localStorage.setItem(USER_KEY, JSON.stringify({ userId: s.userId, name: s.name, role: s.role, onboarded: s.onboarded, phone: s.phone }));
  sessionListeners.forEach((fn) => fn());
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  sessionListeners.forEach((fn) => fn());
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const session = getSession();
  if (session) headers.set("authorization", `Bearer ${session.token}`);
  if (init.body && !(init.body instanceof FormData)) headers.set("content-type", "application/json");
  headers.set("x-device", "web");
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, { ...init, headers, cache: "no-store" });
  } catch {
    if (init.signal?.aborted) {
      throw new ApiError(0, "timeout", "That took too long. Please try again, or type it in.");
    }
    throw new ApiError(0, "offline", "Could not reach HaatSetu. Check your connection.");
  }
  // Only the sign-in this request used: she may have signed in again since.
  if (res.status === 401 && session && getSession()?.token === session.token) clearSession();
  if (!res.ok) {
    let code = "error";
    let message = `Something went wrong (${res.status})`;
    try {
      const body = await res.json();
      const detail = body.detail ?? body;
      if (typeof detail === "string") message = detail;
      else if (detail?.message) {
        message = detail.message;
        code = detail.code ?? code;
      } else if (Array.isArray(detail)) message = detail.map((d) => d.msg).join(", ");
    } catch {}
    throw new ApiError(res.status, code, message);
  }
  if (res.status === 204) return undefined as T;
  if (res.headers.get("content-type")?.startsWith("audio/")) return (await res.blob()) as T;
  return res.json() as Promise<T>;
}

const json = (body: unknown) => JSON.stringify(body);

/* ---------- Types (mirror api/app/schemas/marketing.py) ---------- */

export type Step = { key: string; state: "pending" | "running" | "done" | "skipped" | "failed"; note?: string };
export type Job = { id: string; kind: string; status: string; steps: Step[]; result_ref?: string; error?: string };

export type ProductBrief = {
  id: string;
  title_en?: string;
  title_hi?: string;
  description_en?: string;
  description_hi?: string;
  category?: string;
  material?: string;
  technique?: string;
  hours_of_work?: number | null;
  material_cost?: number | null;
  price?: number | null;
  price_floor?: number | null;
  price_p10?: number | null;
  price_p50?: number | null;
  price_p90?: number | null;
  status: string;
};

export type Caption = { text: string; hashtags?: string[] };
export type Kit = {
  id: string;
  client_id: string;
  status: "processing" | "ready" | "failed";
  version: number;
  job_id?: string;
  language?: string;
  audio_url?: string;
  image_urls: string[];
  post_image_url?: string;
  reel_url?: string;
  transcript?: string;
  story_en?: string;
  story_hi?: string;
  story_local?: string;
  captions: Record<string, Caption>;
  reel_spec: { lines?: string[] };
  prompts_covered: string[];
  product?: ProductBrief;
  has_passport: boolean;
  /** Is the background gone from the studio photo, and if not, why. */
  studio?: { method: string; clean: boolean; reason: StudioReason | null } | null;
  created_at: string;
};
export type StudioReason = "unsure" | "unsure_again" | "flat" | "kept" | "unknown";

export type Channel = "page" | "whatsapp_status" | "whatsapp_chat" | "instagram" | "facebook";
export type Post = {
  id: string;
  kit_id: string;
  channel: Channel;
  state: string;
  caption?: string;
  short_code: string;
  link: string;
  share_payload?: {
    text?: string;
    link?: string;
    url?: string;
    intent_url?: string;
    media_urls?: string[];
    copy_caption_first?: boolean;
  };
  error?: string;
  created_at: string;
};

export type Home = {
  name: string;
  /** Her name in her own script ("सुनीता"); greet her with it unless the screen is in English. */
  name_local?: string | null;
  slug?: string;
  week: Record<string, number>;
  opens_by_channel: Record<string, number>;
  pending_approvals: Post[];
  kits: Kit[];
  new_enquiries: number;
  avatar_url?: string | null;
};

export type Profile = {
  user_id: string;
  name: string;
  /** Her name in her own script, when she said or typed it in one. */
  name_local?: string | null;
  preferred_language: string;
  spoken_language?: string | null;
  slug?: string;
  village?: string;
  district?: string;
  state_code?: string;
  craft?: string;
  years_experience?: number;
  story_en?: string;
  story_hi?: string;
  languages: string[];
  wage_per_hour?: number;
  is_verified: boolean;
  page_url?: string;
  avatar_url?: string | null;
};

/** A listing the agents found. `check`: did its page open, and was the price on it. */
export type MarketPiece = {
  title: string;
  price: number;
  url: string;
  shop: string;
  kind: "retail" | "bulk";
  min_quantity?: number | null;
  check: "price_seen" | "opened" | "unchecked";
};
type MarketNote = { note: string; note_hi?: string; url: string };
export type PriceAdvice = {
  /** False until the agents are set up on the server. */
  available: boolean;
  job?: Job | null;
  advice?: {
    outcome: "suggested" | "below_floor" | "thin";
    price?: number | null;
    low?: number | null;
    high?: number | null;
    confidence: "low" | "medium" | "high";
    reasons: { hi: string; en: string }[];
  } | null;
  findings?: {
    pieces: MarketPiece[];
    rejected: { title: string; price?: number | null; reason: string; reason_hi?: string }[];
    demand: MarketNote[];
    materials: MarketNote[];
    sample: boolean;
  } | null;
  compared_with?: string | null;
  checked_at?: string | null;
  fresh: boolean;
};

export type Enquiry = {
  id: string;
  status: string;
  buyer_name: string;
  buyer_language?: string;
  buyer_city?: string;
  product_id?: string;
  product_title?: string;
  last_message?: string;
  last_message_translated?: string;
  created_at: string;
  messages: { direction: string; text_original: string; text_translated?: string; created_at: string }[];
};

export type ShotPlan = { key: string; kind: string; seconds: number; prompt_hi: string; prompt_en: string; caption: string };
export type Reel = {
  id: string;
  kit_id: string;
  template: string;
  status: "planned" | "rendering" | "ready" | "failed";
  audio_mode: string;
  plan: { title_hi?: string; title_en?: string; shots?: ShotPlan[]; end_card?: string[]; total_seconds?: number };
  video_url?: string;
  poster_url?: string;
  seconds?: number;
  error?: string;
  job?: Job;
  available: boolean;
  /** Failed, but her clips are stored: it can be made again without filming. */
  can_retry?: boolean;
};

export type PublicProduct = {
  id: string;
  title_en?: string;
  title_hi?: string;
  description_en?: string;
  description_hi?: string;
  material?: string;
  hours_of_work?: number;
  price?: number;
  image_url?: string;
  images: string[];
  reel_url?: string;
  story?: string;
  has_passport: boolean;
};

export type PublicMaker = {
  slug: string;
  name: string;
  village?: string;
  district?: string;
  state_code?: string;
  craft?: string;
  years_experience?: number;
  story_en?: string;
  story_hi?: string;
  story_local?: string;
  is_verified: boolean;
  avatar_url?: string | null;
  gi_craft: boolean;
  followers: number;
  products: PublicProduct[];
};

export type PublicPassport = {
  product_id: string;
  verified: boolean;
  issued_at?: string;
  craft?: string;
  state_code?: string;
  hours_of_work?: number;
  maker_name: string;
  maker_slug?: string;
  village?: string;
  district?: string | null;
  beneficiary_verified: boolean;
  product: PublicProduct;
  scan_count: number;
  public_key_hex?: string;
};

/* ---------- Calls ---------- */

export const api = {
  requestOtp: (phone: string) => request<{ message: string }>("/auth/otp/request", { method: "POST", body: json({ phone }) }),
  verifyOtp: (phone: string, code: string) =>
    request<{ access_token: string; role: string; user_id: string; name: string; onboarded?: boolean }>("/auth/otp/verify", {
      method: "POST",
      body: json({ phone, code }),
    }),

  home: () => request<Home>("/home"),
  profile: () => request<Profile>("/profile"),
  finishOnboarding: () => request<Profile>("/onboarding/done", { method: "POST" }),
  /** Keeps her photo and draws her avatar from it. Takes up to a minute or two. */
  uploadProfilePhoto: (photo: File) => {
    const fd = new FormData();
    fd.append("photo", photo);
    return request<Profile>("/profile/photo", { method: "POST", body: fd, signal: AbortSignal.timeout(150_000) });
  },
  updateProfile: (body: Partial<Profile> & { name?: string }) =>
    request<Profile>("/profile", { method: "PATCH", body: json(body) }),
  /** One spoken answer to one question. `followUpAsked`: this answers our follow-up. */
  voiceAnswer: (field: string, audio: Blob, opts: { language?: string; followUpAsked?: boolean } = {}) => {
    const fd = new FormData();
    fd.append("audio", audio, "answer.wav");
    fd.append("field", field);
    if (opts.language) fd.append("language", opts.language);
    if (opts.followUpAsked) fd.append("follow_up_asked", "true");
    return request<VoiceAnswer>("/voice/answer", { method: "POST", body: fd, signal: AbortSignal.timeout(60_000) });
  },
  /** Tell Setu the problem. `before`: what she said first, when this answers Setu's follow-up. */
  assist: (audio: Blob, opts: { screen: string; language: string; before?: string }) => {
    const fd = new FormData();
    fd.append("audio", audio, "help.wav");
    fd.append("screen", opts.screen);
    fd.append("language", opts.language);
    if (opts.before) fd.append("before", opts.before.slice(0, 1000));
    return request<Assist>("/assist", { method: "POST", body: fd, signal: AbortSignal.timeout(60_000) });
  },
  /** A line read aloud, for a language the device has no voice for. */
  speak: (text: string, language: string) =>
    request<Blob>("/i18n/speak", { method: "POST", body: json({ text, language }), signal: AbortSignal.timeout(60_000) }),
  profileFromVoice: (audio: Blob) => {
    const fd = new FormData();
    fd.append("audio", audio, "intro.wav");
    // The server gives up on a busy model in about 35 s; a minute covers a
    // sleeping Render instance waking up too. Never leave her on a spinner.
    return request<Partial<Profile> & { transcript: string }>("/profile/voice", {
      method: "POST",
      body: fd,
      signal: AbortSignal.timeout(60_000),
    });
  },

  createKit: (fd: FormData) => request<{ kit: Kit; job?: Job; reused: boolean }>("/kits", { method: "POST", body: fd }),
  kits: () => request<Kit[]>("/kits"),
  kit: (id: string) => request<Kit>(`/kits/${id}`),
  updateKit: (id: string, body: Record<string, unknown>) =>
    request<Kit>(`/kits/${id}`, { method: "PATCH", body: json(body) }),
  priceAdvice: (id: string) => request<PriceAdvice>(`/kits/${id}/price-advice`),
  askPriceAdvice: (id: string) => request<PriceAdvice>(`/kits/${id}/price-advice`, { method: "POST" }),
  reviseKit: (id: string, instruction: string) => {
    const fd = new FormData();
    fd.append("instruction", instruction);
    return request<{ kit: Kit; job?: Job }>(`/kits/${id}/revise`, { method: "POST", body: fd });
  },
  redoStudio: (id: string, opts: { photo?: File; keepBackground?: boolean }) => {
    const fd = new FormData();
    if (opts.photo) fd.append("photo", opts.photo);
    fd.append("keep_background", String(!!opts.keepBackground));
    return request<{ kit: Kit; job?: Job }>(`/kits/${id}/studio`, { method: "POST", body: fd });
  },
  job: (id: string) => request<Job>(`/jobs/${id}`),

  createPosts: (kitId: string, channels: Channel[], approve: boolean) =>
    request<Post[]>("/posts", { method: "POST", body: json({ kit_id: kitId, channels, approve }) }),
  posts: (kitId?: string) => request<Post[]>(`/posts${kitId ? `?kit_id=${kitId}` : ""}`),
  approvePost: (id: string) => request<Post>(`/posts/${id}/approve`, { method: "POST" }),
  rejectPost: (id: string) => request<Post>(`/posts/${id}/reject`, { method: "POST" }),
  confirmShared: (id: string) => request<Post>(`/posts/${id}/confirm-shared`, { method: "POST" }),

  enquiries: () => request<Enquiry[]>("/enquiries"),
  enquiry: (id: string) => request<Enquiry>(`/enquiries/${id}`),
  draftReply: (id: string, intent: string) =>
    request<{ for_buyer: string; for_artisan: string; wa_link?: string }>(`/enquiries/${id}/draft`, {
      method: "POST",
      body: json({ intent }),
    }),
  markSent: (id: string, text: string) =>
    request<Enquiry>(`/enquiries/${id}/sent`, { method: "POST", body: json({ text }) }),
  recordSale: (productId: string, amount: number, quantity = 1, enquiryId?: string) =>
    request("/orders", {
      method: "POST",
      body: json({ product_id: productId, amount, quantity, enquiry_id: enquiryId, channel: "web" }),
    }),

  reelTemplates: () =>
    request<{
      available: boolean;
      templates: Record<string, { title_hi: string; title_en: string; shots: Omit<ShotPlan, "caption">[] }>;
    }>("/reels/templates"),
  planReel: (kitId: string, template: string, audioMode: string) =>
    request<Reel>("/reels", { method: "POST", body: json({ kit_id: kitId, template, audio_mode: audioMode }) }),
  renderReel: (id: string, fd: FormData) => request<Reel>(`/reels/${id}/render`, { method: "POST", body: fd }),
  reel: (id: string) => request<Reel>(`/reels/${id}`),
  retryReel: (id: string) => request<Reel>(`/reels/${id}/retry`, { method: "POST" }),
  reelOriginals: (id: string, files: File[]) =>
    request<{ url?: string }[]>(`/reels/${id}/originals`, { method: "POST", body: json({ files: files.map((f) => ({ type: f.type, size: f.size })) }) }),
  reels: (kitId: string) => request<Reel[]>(`/reels?kit_id=${kitId}`),

  maker: (slug: string, channel?: string | null) =>
    request<PublicMaker>(`/public/makers/${encodeURIComponent(slug)}${channel ? `?channel=${channel}` : ""}`),
  passport: (productId: string) => request<PublicPassport>(`/public/passports/${productId}`),
  enquire: (body: Record<string, unknown>) =>
    request<{ ok: boolean; message: string }>("/public/enquiries", { method: "POST", body: json(body) }),
  follow: (body: Record<string, unknown>) =>
    request<{ ok: boolean; message: string }>("/public/follows", { method: "POST", body: json(body) }),
};

export const passportQrUrl = (productId: string) => `${API_BASE}/passports/${productId}/qr.svg`;

export function rupees(n?: number | null) {
  if (n == null) return "—";
  return `₹${n.toLocaleString("en-IN")}`;
}

export function newClientId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** A link that saves the file, not one that only opens it. */
export function downloadUrl(url: string) {
  return url.includes("/media/") ? `${url}?download=1` : url;
}
