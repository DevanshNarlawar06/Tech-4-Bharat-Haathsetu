/* How to hold the phone for each kind of shot, said the way a person standing
   next to her would say it. Read aloud, so nobody has to read a camera angle.
   Keyed by the shot's `kind` in api/app/services/reels/templates.py. Every
   English line here ships translated in src/i18n/shipped/. */

export type Line = { hi: string; en: string };

export const HOLD: Record<string, Line> = {
  hands: {
    hi: "फ़ोन को किसी चीज़ से टिका दीजिए, एक हाथ की दूरी पर। दोनों हाथ दिखने चाहिए।",
    en: "Rest the phone against something, one arm away. Both your hands should show.",
  },
  detail: {
    hi: "फ़ोन को काम के बिल्कुल पास लाइए, ताकि बारीकी पूरी स्क्रीन पर दिखे। फ़ोन को हिलाइए मत।",
    en: "Bring the phone very near the work, so the fine detail fills the screen. Keep the phone very still.",
  },
  material: {
    hi: "सामान को सामने रखिए। फ़ोन को ऊपर से पकड़कर नीचे की ओर दिखाइए।",
    en: "Put the things in front of you. Hold the phone above them, looking down.",
  },
  piece: {
    hi: "रोशनी की तरफ़ मुँह करके खड़े होइए। चीज़ को धीरे-धीरे पूरा घुमाइए।",
    en: "Stand facing the light. Turn the piece slowly, all the way round.",
  },
  maker: {
    hi: "फ़ोन को आँखों की ऊँचाई पर रखिए, एक हाथ की दूरी पर। रोशनी आपके चेहरे पर हो।",
    en: "Keep the phone as high as your eyes, one arm away. The light should be on your face.",
  },
  process: {
    hi: "किसी से कहिए कि बगल से फ़ोन पकड़े। आपके हाथ और चीज़ दोनों दिखें।",
    en: "Ask someone to hold the phone beside you. Your hands and the piece should both show.",
  },
};

export const INTRO: Line = {
  hi: "पहले चुनिए कि कैसी रील चाहिए। फिर बड़ा बटन दबाकर वीडियो बनाना शुरू कीजिए। हम हर शॉट पर बोलकर बताएँगे कि क्या करना है।",
  en: "First choose the kind of reel. Then press the big button to start filming. We will tell you aloud what to do for each shot.",
};

/** What the guided camera says between the shots. */
export const SAY = {
  check: { hi: "देखिए, वीडियो ठीक है? रखना है या फिर से बनाना है?", en: "Watch it. Do you want to keep it, or film it again?" },
  more: { hi: "एक वीडियो और चाहिए। चलिए, एक और बनाते हैं।", en: "One more video is needed. Let us film one more." },
  done: { hi: "बहुत बढ़िया! सारे वीडियो बन गए। अब रील बनाइए।", en: "Well done! All the videos are ready. Now make your reel." },
  noCamera: {
    hi: "यहाँ कैमरा नहीं खुला। नीचे का बटन दबाकर फ़ोन के कैमरे से वीडियो बनाइए।",
    en: "The camera did not open here. Press the button below to film with your phone's own camera.",
  },
  ready: { hi: "आपकी रील तैयार है!", en: "Your reel is ready!" },
} satisfies Record<string, Line>;
