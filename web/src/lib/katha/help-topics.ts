/* What Setu can help with: the words, and where to take her.

   The ids are the same as TOPICS in api/app/services/ai/assist.py, which only
   sorts what she said into one of them. Everything she hears is written here,
   so it is always true. After changing a line, run
   `python scripts/reel_translations.py` from api/. */

import {
  Camera,
  Clapperboard,
  IndianRupee,
  Languages,
  type LucideIcon,
  MessageCircle,
  Mic,
  Phone,
  Quote,
  Send,
  ShieldCheck,
  TrendingUp,
  UserRound,
  Wallet,
} from "lucide-react";

type Line = { hi: string; en: string };
export type HelpTopic = {
  icon: LucideIcon;
  label: Line;
  say: Line;
  /** Where the answer is. None: the words are the answer. */
  to?: (kitId: string) => string;
  /** `to` needs one of her pieces. */
  piece?: boolean;
  /** The `data-help` name of the thing to point at once there. */
  point?: string;
};

const kit = (id: string) => `/studio/kit/${id}`;

export const HELP = {
  add_piece: {
    icon: Mic,
    label: { hi: "नई चीज़ जोड़नी है", en: "Add a new piece" },
    say: {
      hi: "नई चीज़ जोड़ना आसान है। बड़ा माइक दबाइए, चार सवालों के जवाब बोलिए, और फ़ोटो लीजिए।",
      en: "Adding a piece is easy. Tap the big microphone, answer four questions by voice, and take a photo.",
    },
    to: () => "/studio",
    point: "speak",
  },
  change_price: {
    icon: IndianRupee,
    label: { hi: "दाम बदलना है", en: "Change a price" },
    say: {
      hi: "दाम आप ही तय करते हैं। बस वह आपके सामान और मेहनत के ख़र्च से नीचे नहीं जा सकता।",
      en: "You decide the price. It just cannot go below what your materials and your work cost.",
    },
    to: (id) => `${kit(id)}?open=price`,
    piece: true,
  },
  fix_photo: {
    icon: Camera,
    label: { hi: "फ़ोटो ठीक नहीं है", en: "My photo is not good" },
    say: {
      hi: "नई फ़ोटो से काम बनेगा। चीज़ को सादे कपड़े पर रखिए, दिन की रोशनी में, और पूरी चीज़ दिखाइए।",
      en: "A new photo will help. Put the piece on a plain cloth, in daylight, and show all of it.",
    },
    to: kit,
    piece: true,
    point: "photo",
  },
  share: {
    icon: Send,
    label: { hi: "सबको दिखाना है", en: "Share a piece" },
    say: {
      hi: "आप इसे अपने पेज, व्हाट्सऐप, इंस्टाग्राम या फ़ेसबुक पर दिखा सकते हैं। आपके कहे बिना कुछ नहीं जाएगा।",
      en: "You can show it on your page, WhatsApp, Instagram or Facebook. Nothing goes out until you say so.",
    },
    to: (id) => `${kit(id)}?open=share`,
    piece: true,
  },
  fix_words: {
    icon: Quote,
    label: { hi: "नाम या कहानी ग़लत है", en: "The name or story is wrong" },
    say: {
      hi: "जो भी ग़लत लिखा है, उसे आप बदल सकते हैं। नाम भी और कहानी भी।",
      en: "You can change anything that is written wrong, the name and the story too.",
    },
    to: (id) => `${kit(id)}?open=words`,
    piece: true,
  },
  make_reel: {
    icon: Clapperboard,
    label: { hi: "रील बनानी है", en: "Make a reel" },
    say: {
      hi: "रील आपके काम का छोटा वीडियो है। ऐप बताएगा कि क्या दिखाना है, बाक़ी हम जोड़ देंगे।",
      en: "A reel is a short video of your work. The app tells you what to film, and puts it together.",
    },
    to: (id) => `${kit(id)}/reel`,
    piece: true,
  },
  passport: {
    icon: ShieldCheck,
    label: { hi: "पासपोर्ट क्या है?", en: "What is the passport?" },
    say: {
      hi: "क्राफ़्ट पासपोर्ट आपकी चीज़ की पहचान है। इसका QR चीज़ पर लगाइए। ख़रीदार उसे स्कैन करके आपका नाम और गाँव देखेगा।",
      en: "The Craft Passport says who made the piece. Put its QR code on the piece. A buyer scans it and sees your name and village.",
    },
    to: kit,
    piece: true,
    point: "passport",
  },
  messages: {
    icon: MessageCircle,
    label: { hi: "ख़रीदार के सवाल", en: "Buyers' messages" },
    say: {
      hi: "ख़रीदारों के सवाल यहाँ आते हैं। सवाल दबाइए और जवाब चुनिए। हम उसे ख़रीदार की भाषा में लिख देंगे।",
      en: "Questions from buyers come here. Tap one and pick an answer. We write it in the buyer's language.",
    },
    to: () => "/studio/enquiries",
  },
  profile: {
    icon: UserRound,
    label: { hi: "मेरी जानकारी बदलनी है", en: "Change my details" },
    say: {
      hi: "अपना नाम, गाँव, हुनर और एक घंटे की मज़दूरी यहाँ बदलिए। फिर रखें दबाइए।",
      en: "Change your name, village, craft and pay per hour here. Then tap Save.",
    },
    to: () => "/studio/profile",
  },
  language: {
    icon: Languages,
    label: { hi: "भाषा बदलनी है", en: "Change the language" },
    say: {
      hi: "ऊपर भाषा का बटन है। उसे दबाइए और अपनी भाषा चुनिए।",
      en: "The language button is at the top. Tap it and choose your language.",
    },
    to: () => "/studio",
    point: "language",
  },
  earnings: {
    icon: TrendingUp,
    label: { hi: "मेरी कमाई", en: "My earnings" },
    say: {
      hi: "इस हफ़्ते कितने लोगों ने देखा, कितनों ने पूछा और कितनी कमाई हुई, यह सब घर वाले पन्ने पर है।",
      en: "How many people looked, how many asked and how much you earned this week are on the home screen.",
    },
    to: () => "/studio",
    point: "week",
  },
  payment: {
    icon: Wallet,
    label: { hi: "पैसे नहीं आए", en: "My money has not come" },
    say: {
      hi: "अभी ख़रीदार आपको सीधे पैसे देता है, यह ऐप पैसे नहीं लेता। सवाल वाले पन्ने से ख़रीदार से पूछिए।",
      en: "For now the buyer pays you directly. This app does not take the money. Ask the buyer from the Messages screen.",
    },
    to: () => "/studio/enquiries",
  },
  how_to_speak: {
    icon: Mic,
    label: { hi: "क्या बोलूँ?", en: "What should I say?" },
    say: {
      hi: "जैसे किसी पड़ोसी को बताते हैं, वैसे ही बोलिए। यह क्या है, किससे बना है, कैसे बनाया और इसमें क्या ख़ास है। ग़लती हो जाए तो बाद में बदल सकते हैं।",
      en: "Talk as you would to a neighbour. Say what it is, what it is made of, how you made it and what is special. You can fix mistakes later.",
    },
  },
  how_to_photo: {
    icon: Camera,
    label: { hi: "अच्छी फ़ोटो कैसे लूँ?", en: "How do I take a good photo?" },
    say: {
      hi: "चीज़ को सादे कपड़े पर रखिए। दिन की रोशनी में, खिड़की या दरवाज़े के पास। पूरी चीज़ फ़ोटो में आनी चाहिए।",
      en: "Put the piece on a plain cloth, in daylight, near a window or a door. The whole piece should be in the photo.",
    },
  },
  why_cost: {
    icon: IndianRupee,
    label: { hi: "घंटे और ख़र्च क्यों पूछते हैं?", en: "Why do you ask my hours and costs?" },
    say: {
      hi: "ताकि आपकी मेहनत का पूरा दाम मिले। इन्हीं से हम सबसे कम दाम निकालते हैं, और उससे नीचे कोई नहीं जा सकता।",
      en: "So that your work is paid for. We use them to work out the lowest fair price, and nobody can go below it.",
    },
  },
  microphone: {
    icon: Mic,
    label: { hi: "माइक नहीं चल रहा", en: "The microphone does not work" },
    say: {
      hi: "फ़ोन पूछे तो अनुमति दें दबाइए। फ़ोन को मुँह के पास रखिए और साफ़ बोलिए। न चले तो आप लिख भी सकते हैं।",
      en: "If the phone asks, tap Allow. Hold the phone near your mouth and speak clearly. If it still does not work, you can type instead.",
    },
  },
  person: {
    icon: Phone,
    label: { hi: "किसी से बात करनी है", en: "Talk to a person" },
    say: { hi: "ठीक है। हमारी टीम से व्हाट्सऐप पर बात कीजिए।", en: "All right. Talk to our team on WhatsApp." },
  },
} satisfies Record<string, HelpTopic>;

export type TopicId = keyof typeof HELP;
export const topicOf = (id: TopicId): HelpTopic => HELP[id];
export const isTopic = (id: string | null | undefined): id is TopicId => !!id && id in HELP;

/** Our team's WhatsApp number, digits only with the country code. Unset: Setu never offers a person. */
export const SUPPORT = (process.env.NEXT_PUBLIC_SUPPORT_WHATSAPP ?? "").replace(/\D/g, "");

export type Screen = "home" | "new" | "piece" | "reel" | "messages" | "profile";

/** The likely problems on each screen, shown as big buttons for anyone who would rather tap. */
export const LIKELY: Record<Screen, TopicId[]> = {
  home: ["add_piece", "share", "change_price", "messages"],
  new: ["how_to_speak", "how_to_photo", "why_cost", "microphone"],
  piece: ["change_price", "fix_photo", "share", "fix_words"],
  reel: ["make_reel", "how_to_photo", "share", "microphone"],
  messages: ["messages", "payment", "earnings", "share"],
  profile: ["profile", "language", "why_cost", "microphone"],
};

export function screenOf(path: string): Screen {
  if (path.startsWith("/studio/new")) return "new";
  if (path.endsWith("/reel")) return "reel";
  if (path.startsWith("/studio/kit/")) return "piece";
  if (path.startsWith("/studio/enquiries")) return "messages";
  if (path.startsWith("/studio/profile")) return "profile";
  return "home";
}
