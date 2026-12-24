"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Check, ChevronDown, ExternalLink, Loader2, LogOut, Mic, Square } from "lucide-react";

import { ErrorNote, One, Shell, Skeleton, T, useToast, vars } from "@/components/katha/ui";
import { api, clearSession, type Profile } from "@/lib/katha/api";
import { asciiDigits } from "@/lib/katha/digits";
import { type Recorder, startRecording, useReleaseMic } from "@/lib/katha/audio";
import { onHold } from "@/lib/katha/page-voice";

type Form = Pick<Profile, "name" | "village" | "district" | "craft" | "story_hi" | "story_en"> & {
  years_experience?: number | string;
  wage_per_hour?: number | string;
};

export default function ProfilePage() {
  const toast = useToast();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [form, setForm] = useState<Form>({ name: "" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rec, setRec] = useState<Recorder | null>(null);
  const [listening, setListening] = useState(false);
  const [flash, setFlash] = useState<Set<string>>(new Set());
  useReleaseMic(rec);
  // Setu wants the microphone: drop what was being said here.
  useEffect(
    () =>
      onHold(() => {
        rec?.cancel();
        setRec(null);
      }),
    [rec],
  );

  useEffect(() => {
    api
      .profile()
      .then((p) => {
        setProfile(p);
        setForm({ ...p, name: p.name === "New artisan" ? "" : p.name_local || p.name });
      })
      .catch((e) => setError(e.message));
  }, []);

  async function voice() {
    if (rec) {
      setRec(null);
      setListening(true);
      try {
        const out = await api.profileFromVoice(await rec.stop());
        const next = { ...form };
        const lit = new Set<string>();
        (["name", "village", "district", "craft", "years_experience"] as const).forEach((k) => {
          const v = out[k];
          if (v) {
            (next as Record<string, unknown>)[k] = v;
            lit.add(k);
          }
        });
        setForm(next);
        setFlash(lit);
        toast("भर दिया · Filled from your voice");
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setListening(false);
      }
    } else {
      try {
        setRec(await startRecording());
      } catch {
        setError("Allow the microphone to fill this by voice.");
      }
    }
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const body = {
        ...form,
        // The name box shows her own script when she has one; the server works out the English.
        name_local: undefined,
        years_experience: form.years_experience ? Number(form.years_experience) : undefined,
        wage_per_hour: form.wage_per_hour ? Number(form.wage_per_hour) : undefined,
      };
      const p = await api.updateProfile(body as Partial<Profile>);
      setProfile(p);
      toast("रख लिया · Saved");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const field = (k: keyof Form, hi: string, en: string, opts: { numeric?: boolean; area?: boolean } = {}, i = 0) => (
    <label key={k} className="kh-rise block" style={vars({ "--i": i })}>
      <span className="kh-label">
        <T k={/[\u0900-\u097f]/.test(hi) ? `${hi} · ${en}` : `${hi} (${en})`} />
      </span>
      {opts.area ? (
        <textarea className="kh-input min-h-28" value={(form[k] as string) ?? ""} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
      ) : (
        <input
          className={`kh-input ${flash.has(k) ? "kh-pop border-[var(--sage)] bg-[var(--sage-soft)]" : ""}`}
          inputMode={opts.numeric ? "numeric" : undefined}
          value={(form[k] as string | number) ?? ""}
          onChange={(e) => setForm({ ...form, [k]: opts.numeric ? asciiDigits(e.target.value).replace(/\D/g, "") : e.target.value })}
        />
      )}
    </label>
  );

  return (
    <Shell
      tabs
      title={<One hi="मैं" en="Me" />}
      subtitle="What buyers see on your page"
      listen={{
        hi: "यह आपकी जानकारी है, जो ख़रीदार आपके पेज पर देखते हैं। ऊपर का बटन दबाकर बोलकर भर सकते हैं। फिर रखें दबाइए।",
        en: "This is what buyers see on your page. Tap the button at the top to fill it in by voice. Then tap Save.",
      }}
      right={
        <button
          className="kh-icon-btn"
          aria-label="Sign out · बाहर निकलें"
          title="Sign out"
          onClick={() => {
            clearSession();
            window.location.reload();
          }}
        >
          <LogOut size={18} />
        </button>
      }
    >
      {!profile && !error && <Skeleton className="h-96" />}
      {error && <ErrorNote message={error} />}
      {profile && (
        <div className="space-y-4">
          <button
            onClick={voice}
            disabled={listening}
            className={`kh-rise relative isolate flex w-full items-center gap-4 rounded-[24px] p-4 text-left text-white transition-colors ${
              rec ? "bg-[var(--clay)]" : "bg-[var(--ink)]"
            }`}
          >
            <span className={`relative grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/15 ${rec ? "kh-rings" : ""}`}>
              {listening ? <Loader2 className="kh-spin" /> : rec ? <Square fill="currentColor" /> : <Mic />}
            </span>
            <span className="leading-tight">
              <span className="display block text-lg font-bold">{rec ? <One hi="रोकने के लिए दबाइए" en="Tap to stop" /> : <One hi="बोलकर भरिए" en="Fill it by voice" />}</span>
              <span className="text-sm opacity-80">
                {rec ? "Tap to stop" : "Say your name, village, craft and how long you've done it"}
              </span>
            </span>
          </button>

          {field("name", "नाम", "Name", {}, 1)}
          <div className="grid grid-cols-2 gap-3">
            {field("village", "गाँव", "Village", {}, 2)}
            {field("district", "ज़िला", "District", {}, 3)}
          </div>
          {field("craft", "हुनर", "Craft", {}, 4)}
          <div className="grid grid-cols-2 gap-3">
            {field("years_experience", "कितने साल", "Years", { numeric: true }, 5)}
            {field("wage_per_hour", "₹ प्रति घंटा", "Per hour", { numeric: true }, 6)}
          </div>
          <details className="kh-rise group" style={vars({ "--i": 7 })}>
            <summary className="flex cursor-pointer list-none items-center justify-between rounded-[18px] bg-[var(--sand)] px-4 py-3.5 font-semibold">
              <span>
                <T k="मेरी कहानी · My story" />
              </span>
              <ChevronDown size={18} className="transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-3 space-y-4">
              {field("story_hi", "हिंदी में", "In Hindi", { area: true })}
              {field("story_en", "In English", "for buyers in other states", { area: true })}
            </div>
          </details>

          <button className="kh-btn kh-btn-primary kh-btn-lg w-full" disabled={saving || !form.name?.trim()} onClick={save}>
            {saving ? <Loader2 className="kh-spin" /> : <Check />} <T k="रखें · Save" />
          </button>

          {profile.slug && (
            <Link href={`/m/${profile.slug}`} target="_blank" className="kh-rise kh-card kh-lift flex items-center justify-between p-4" style={vars({ "--i": 9 })}>
              <span>
                <span className="block font-semibold"><T k="मेरा पेज · My page" /></span>
                <span className="text-sm text-[var(--clay)]">haatsetu · /m/{profile.slug}</span>
              </span>
              <ExternalLink size={18} />
            </Link>
          )}
        </div>
      )}
    </Shell>
  );
}
