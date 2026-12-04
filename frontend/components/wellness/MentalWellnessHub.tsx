'use client'

import { useEffect, useState } from 'react'
import {
  ArrowLeft, Heart, Wind, Moon, Sun, Brain,
  ChevronDown, ChevronUp, Phone, Languages, Play, RotateCcw, Check, Square, Activity,
} from 'lucide-react'

type Lang = 'en' | 'hi' | 'kn'
type TabId = 'awareness' | 'breathe' | 'mindfulness' | 'stress' | 'sleep' | 'help'

// ─── Static copy ─────────────────────────────────────────────────────────────

const LANG_LABEL: Record<Lang, string> = { en: 'English', hi: 'हिन्दी', kn: 'ಕನ್ನಡ' }

const UI: Record<Lang, { title: string; subtitle: string; tabs: Record<TabId, string> }> = {
  en: {
    title: 'Mental Wellness Hub',
    subtitle: 'Awareness, tools, and support — in the language that feels right for you.',
    tabs: { awareness: 'Awareness', breathe: 'Breathe', mindfulness: 'Mindfulness', stress: 'Stress', sleep: 'Sleep & Care', help: 'Help' },
  },
  hi: {
    title: 'मानसिक स्वास्थ्य केंद्र',
    subtitle: 'जागरूकता, उपकरण और सहायता — आपकी भाषा में।',
    tabs: { awareness: 'जागरूकता', breathe: 'श्वास', mindfulness: 'माइंडफुलनेस', stress: 'तनाव', sleep: 'नींद', help: 'सहायता' },
  },
  kn: {
    title: 'ಮಾನಸಿಕ ಆರೋಗ್ಯ ಕೇಂದ್ರ',
    subtitle: 'ಜಾಗೃತಿ, ಸಾಧನಗಳು ಮತ್ತು ಬೆಂಬಲ — ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ.',
    tabs: { awareness: 'ಜಾಗೃತಿ', breathe: 'ಉಸಿರಾಟ', mindfulness: 'ಮೈಂಡ್‌ಫುಲ್‌ನೆಸ್', stress: 'ಒತ್ತಡ', sleep: 'ನಿದ್ರೆ', help: 'ಸಹಾಯ' },
  },
}

type AwarenessSection = { title: string; signs: string[]; note: string }
const AWARENESS: Record<Lang, { depression: AwarenessSection; anxiety: AwarenessSection }> = {
  en: {
    depression: {
      title: 'Understanding Depression',
      signs: [
        'Feeling empty, hopeless, or persistently sad for more than two weeks',
        'Loss of interest in activities you used to enjoy',
        'Changes in sleep — sleeping too much or too little',
        'Low energy and feeling tired most of the time',
        'Difficulty concentrating, remembering, or making decisions',
        'Feelings of worthlessness or excessive guilt',
        'Physical aches, headaches, or digestive issues with no clear cause',
      ],
      note: 'Depression is a medical condition, not a personal weakness. It is treatable, and you are not alone.',
    },
    anxiety: {
      title: 'Understanding Anxiety',
      signs: [
        'Excessive worry that is hard to control, most days',
        'Feeling restless, on edge, or easily startled',
        'Physical tension, racing heart, or shortness of breath',
        'Difficulty falling asleep due to racing thoughts',
        'Avoiding situations because they feel overwhelming',
        'Difficulty concentrating — mind goes blank or races',
        'Feeling like something bad is about to happen',
      ],
      note: 'Some anxiety is normal. When it becomes persistent and interferes with daily life, reaching out for support is a sign of strength.',
    },
  },
  hi: {
    depression: {
      title: 'अवसाद को समझना',
      signs: [
        'दो हफ्तों से अधिक लगातार उदास, खाली, या निराश महसूस करना',
        'पहले पसंदीदा गतिविधियों में रुचि खो देना',
        'नींद में बदलाव — बहुत अधिक या बहुत कम सोना',
        'अधिकांश समय थकान और कम ऊर्जा',
        'ध्यान केंद्रित करने, याद करने या निर्णय लेने में कठिनाई',
        'बेकार या अत्यधिक दोषी महसूस करना',
        'बिना स्पष्ट कारण के शारीरिक दर्द, सिरदर्द, या पाचन समस्याएँ',
      ],
      note: 'अवसाद एक चिकित्सीय स्थिति है, व्यक्तिगत कमजोरी नहीं। यह उपचार योग्य है, और आप अकेले नहीं हैं।',
    },
    anxiety: {
      title: 'चिंता को समझना',
      signs: [
        'अधिकांश दिनों पर अत्यधिक चिंता जिसे नियंत्रित करना कठिन हो',
        'बेचैन, तनावग्रस्त या आसानी से चौंक जाना',
        'शारीरिक तनाव, दिल का तेज़ धड़कना, या सांस लेने में तकलीफ',
        'दौड़ते विचारों के कारण नींद न आना',
        'भारी लगने वाली स्थितियों से बचना',
        'ध्यान केंद्रित करने में कठिनाई — मन खाली या भागता हुआ',
        'कुछ बुरा होने का अनुभव',
      ],
      note: 'कुछ चिंता सामान्य है। जब यह लगातार बनी रहे और दैनिक जीवन को प्रभावित करे, तो सहायता मांगना ताकत का संकेत है।',
    },
  },
  kn: {
    depression: {
      title: 'ಖಿನ್ನತೆ ಅರ್ಥ ಮಾಡಿಕೊಳ್ಳುವುದು',
      signs: [
        'ಎರಡು ವಾರಗಳಿಗಿಂತ ಹೆಚ್ಚು ಸಮಯ ಖಾಲಿ, ನಿರಾಶ ಅಥವಾ ದುಃಖ ಅನುಭವಿಸುವುದು',
        'ಹಿಂದೆ ಆನಂದಿಸುತ್ತಿದ್ದ ಚಟುವಟಿಕೆಗಳಲ್ಲಿ ಆಸಕ್ತಿ ಕಳೆದುಕೊಳ್ಳುವುದು',
        'ನಿದ್ರೆಯಲ್ಲಿ ಬದಲಾವಣೆ — ಹೆಚ್ಚು ಅಥವಾ ಕಡಿಮೆ ನಿದ್ರಿಸುವುದು',
        'ಹೆಚ್ಚಿನ ಸಮಯ ಆಯಾಸ ಮತ್ತು ಕಡಿಮೆ ಶಕ್ತಿ',
        'ಗಮನ ಕೇಂದ್ರೀಕರಿಸಲು, ನೆನಪಿಸಿಕೊಳ್ಳಲು ಅಥವಾ ನಿರ್ಧಾರ ತೆಗೆದುಕೊಳ್ಳಲು ಕಷ್ಟ',
        'ನಿಷ್ಪ್ರಯೋಜಕ ಅಥವಾ ಅತಿಯಾದ ತಪ್ಪಿತಸ್ಥ ಭಾವನೆ',
        'ಸ್ಪಷ್ಟ ಕಾರಣವಿಲ್ಲದ ದೈಹಿಕ ನೋವು, ತಲೆನೋವು ಅಥವಾ ಜೀರ್ಣ ಸಮಸ್ಯೆಗಳು',
      ],
      note: 'ಖಿನ್ನತೆ ಒಂದು ವೈದ್ಯಕೀಯ ಸ್ಥಿತಿ, ವ್ಯಕ್ತಿಗತ ದೌರ್ಬಲ್ಯ ಅಲ್ಲ. ಇದಕ್ಕೆ ಚಿಕಿತ್ಸೆ ಇದೆ, ನೀವು ಒಂಟಿಯಲ್ಲ.',
    },
    anxiety: {
      title: 'ಆತಂಕ ಅರ್ಥ ಮಾಡಿಕೊಳ್ಳುವುದು',
      signs: [
        'ಹೆಚ್ಚಿನ ದಿನಗಳು ಅತಿಯಾದ ಚಿಂತೆ ನಿಯಂತ್ರಿಸಲು ಕಷ್ಟ',
        'ಅಸ್ವಸ್ಥ, ಒತ್ತಡ ಅಥವಾ ಸುಲಭವಾಗಿ ಗಾಬರಿ',
        'ದೈಹಿಕ ಒತ್ತಡ, ವೇಗವಾಗಿ ಹೃದಯ ಬಡಿತ ಅಥವಾ ಉಸಿರಾಟ ತೊಂದರೆ',
        'ಮನಸ್ಸು ಓಡುವ ಆಲೋಚನೆಗಳಿಂದ ನಿದ್ರೆ ಬಾರದಿರುವುದು',
        'ಭಾರವಾದ ಸಂದರ್ಭಗಳನ್ನು ತಪ್ಪಿಸಿಕೊಳ್ಳುವುದು',
        'ಗಮನ ಕೇಂದ್ರೀಕರಿಸಲು ಕಷ್ಟ',
        'ಏನೋ ಕೆಟ್ಟದಾಗಲಿದೆ ಎಂಬ ಭಾವನೆ',
      ],
      note: 'ಸ್ವಲ್ಪ ಆತಂಕ ಸಾಮಾನ್ಯ. ಇದು ನಿರಂತರವಾದಾಗ ಮತ್ತು ದೈನಂದಿನ ಜೀವನಕ್ಕೆ ತೊಂದರೆ ಕೊಡುವಾಗ, ಸಹಾಯ ಕೇಳುವುದು ಧೈರ್ಯದ ಸಂಕೇತ.',
    },
  },
}

type Tip = { heading: string; body: string }
const STRESS_TIPS: Record<Lang, { title: string; tips: Tip[] }> = {
  en: {
    title: 'Stress Management',
    tips: [
      { heading: 'Name what is stressing you', body: 'Write it down. Getting it out of your head and onto paper reduces its hold on you. You do not have to solve it right now — just name it.' },
      { heading: '5-4-3-2-1 grounding technique', body: 'Notice 5 things you can see, 4 you can touch, 3 you can hear, 2 you can smell, 1 you can taste. This anchors you to the present moment.' },
      { heading: 'Set a worry window', body: 'Give yourself 15 minutes at a fixed time each day to worry actively. Outside that window, notice the worry and remind yourself you have a time for it.' },
      { heading: 'Move your body', body: 'Even a 10-minute walk changes your body chemistry. You do not need a gym. Stretching, dancing to one song, or walking around the block all count.' },
      { heading: 'Reduce digital overload', body: 'News and social media feed the stress loop. Set a daily limit. Turn off non-essential notifications. Charge your phone outside your bedroom.' },
    ],
  },
  hi: {
    title: 'तनाव प्रबंधन',
    tips: [
      { heading: 'जो तनाव दे रहा है उसे नाम दें', body: 'लिख लें। इसे दिमाग से निकाल कर कागज पर रखने से इसकी पकड़ कम होती है। अभी हल करना जरूरी नहीं — बस नाम दें।' },
      { heading: '5-4-3-2-1 ग्राउंडिंग तकनीक', body: '5 चीजें जो दिखती हैं, 4 जो छू सकते हैं, 3 जो सुन सकते हैं, 2 जो सूंघ सकते हैं, 1 जो चख सकते हैं — यह आपको वर्तमान में लाता है।' },
      { heading: 'चिंता का समय तय करें', body: 'रोज़ एक निश्चित 15 मिनट सक्रिय रूप से चिंता करें। बाकी समय चिंता को नोटिस करें और खुद को याद दिलाएं कि उसके लिए समय है।' },
      { heading: 'शरीर को हिलाएं', body: '10 मिनट की सैर भी शरीर की रसायन विज्ञान बदल देती है। जिम जरूरी नहीं। स्ट्रेचिंग, एक गाने पर नृत्य, या ब्लॉक के चारों ओर चलना सब काम करता है।' },
      { heading: 'डिजिटल अधिभार कम करें', body: 'समाचार और सोशल मीडिया तनाव को बढ़ाते हैं। दैनिक सीमा तय करें। गैर-जरूरी नोटिफिकेशन बंद करें। फोन को बेडरूम से बाहर चार्ज करें।' },
    ],
  },
  kn: {
    title: 'ಒತ್ತಡ ನಿರ್ವಹಣೆ',
    tips: [
      { heading: 'ಒತ್ತಡ ಕೊಡುತ್ತಿರುವುದಕ್ಕೆ ಹೆಸರು ಕೊಡಿ', body: 'ಬರೆದಿಡಿ. ಮನಸ್ಸಿನಿಂದ ಕಾಗದಕ್ಕೆ ತಂದರೆ ಅದರ ಹಿಡಿತ ಕಡಿಮೆಯಾಗುತ್ತದೆ. ಈಗಲೇ ಪರಿಹರಿಸಬೇಕಾಗಿಲ್ಲ — ಕೇವಲ ಹೆಸರಿಡಿ.' },
      { heading: '5-4-3-2-1 ಭೂಮಿ ತಂತ್ರ', body: '5 ನೋಡಬಹುದಾದ, 4 ಮುಟ್ಟಬಹುದಾದ, 3 ಕೇಳಬಹುದಾದ, 2 ವಾಸನೆ ಮಾಡಬಹುದಾದ, 1 ರುಚಿ ನೋಡಬಹುದಾದ ಸಂಗತಿಗಳನ್ನು ಗಮನಿಸಿ — ಇದು ನಿಮ್ಮನ್ನು ವರ್ತಮಾನಕ್ಕೆ ತರುತ್ತದೆ.' },
      { heading: 'ಚಿಂತಾ ಸಮಯ ನಿರ್ಧರಿಸಿ', body: 'ಪ್ರತಿದಿನ ಒಂದು ನಿರ್ದಿಷ್ಟ 15 ನಿಮಿಷ ಸಕ್ರಿಯವಾಗಿ ಚಿಂತಿಸಿ. ಆ ಸಮಯ ಹೊರಗಡೆ ಚಿಂತೆಯನ್ನು ಗಮನಿಸಿ, ಅದಕ್ಕೆ ಸಮಯ ಮೀಸಲಾಗಿದೆ ಎಂದು ನೆನಪಿಸಿಕೊಳ್ಳಿ.' },
      { heading: 'ದೇಹ ಚಲಿಸಿ', body: '10 ನಿಮಿಷ ನಡಿಗೆ ಕೂಡ ದೇಹದ ರಸಾಯನ ಶಾಸ್ತ್ರ ಬದಲಿಸುತ್ತದೆ. ಜಿಮ್ ಅಗತ್ಯವಿಲ್ಲ. ಸ್ಟ್ರೆಚ್ಚಿಂಗ್, ಒಂದು ಹಾಡಿಗೆ ನೃತ್ಯ, ಬ್ಲಾಕ್ ಸುತ್ತ ನಡೆಯುವುದು — ಎಲ್ಲ ಸಾಕು.' },
      { heading: 'ಡಿಜಿಟಲ್ ಮಿತಿ ಇಡಿ', body: 'ಸುದ್ದಿ ಮತ್ತು ಸಾಮಾಜಿಕ ಮಾಧ್ಯಮ ಒತ್ತಡ ಹೆಚ್ಚಿಸುತ್ತದೆ. ದೈನಂದಿನ ಮಿತಿ ನಿರ್ಧರಿಸಿ. ಅನಗತ್ಯ ಅಧಿಸೂಚನೆಗಳು ಆಫ್ ಮಾಡಿ. ಫೋನ್ ಮಲಗುವ ಕೋಣೆಯ ಹೊರಗೆ ಚಾರ್ಜ್ ಮಾಡಿ.' },
    ],
  },
}

const SLEEP_TIPS: Record<Lang, { title: string; tips: Tip[] }> = {
  en: {
    title: 'Sleep & Self-care',
    tips: [
      { heading: 'Keep a consistent sleep schedule', body: 'Go to bed and wake up at the same time every day — even weekends. Your body clock thrives on regularity.' },
      { heading: 'Wind-down ritual', body: 'The 30 minutes before bed set the tone. Try: dim the lights, put the phone away, read something light, or listen to calm music.' },
      { heading: 'The bedroom is for sleep', body: 'Remove screens from your sleeping space if possible. Associate the bed with rest, not worry or entertainment.' },
      { heading: 'Eat, move, connect', body: 'Three things that reliably protect mental health: regular meals that include vegetables, some physical movement daily, and at least one real conversation with a person you trust.' },
      { heading: 'Rest is not laziness', body: 'Doing nothing intentionally — a nap, a bath, sitting quietly — is a productive act. Rest refills the reserves that everything else draws from.' },
    ],
  },
  hi: {
    title: 'नींद और आत्म-देखभाल',
    tips: [
      { heading: 'नींद का नियमित समय बनाएं', body: 'हर दिन — यहां तक कि सप्ताहांत में भी — एक ही समय पर सोएं और उठें। आपकी शरीर की घड़ी नियमितता पर निर्भर है।' },
      { heading: 'सोने से पहले की दिनचर्या', body: 'बिस्तर से 30 मिनट पहले: रोशनी कम करें, फोन रख दें, कुछ हल्का पढ़ें या शांत संगीत सुनें।' },
      { heading: 'बेडरूम नींद के लिए है', body: 'हो सके तो सोने की जगह से स्क्रीन हटाएं। बिस्तर को आराम से जोड़ें, चिंता या मनोरंजन से नहीं।' },
      { heading: 'खाएं, हिलें, जुड़ें', body: 'मानसिक स्वास्थ्य की रक्षा करने वाली तीन चीजें: नियमित भोजन (सब्जियों सहित), रोज़ाना कुछ शारीरिक हलचल, और किसी विश्वसनीय व्यक्ति से एक असली बातचीत।' },
      { heading: 'आराम आलस नहीं है', body: 'जानबूझकर कुछ न करना — झपकी, स्नान, चुपचाप बैठना — एक उत्पादक कार्य है। आराम उन भंडारों को भरता है जिनसे बाकी सब काम होता है।' },
    ],
  },
  kn: {
    title: 'ನಿದ್ರೆ ಮತ್ತು ಸ್ವ-ಆರೈಕೆ',
    tips: [
      { heading: 'ನಿಯಮಿತ ನಿದ್ರಾ ಸಮಯ ಕಾಪಾಡಿ', body: 'ಪ್ರತಿ ದಿನ — ವಾರಾಂತ್ಯದಲ್ಲೂ — ಒಂದೇ ಸಮಯಕ್ಕೆ ಮಲಗಿ ಮತ್ತು ಎದ್ದೇಳಿ. ನಿಮ್ಮ ದೇಹದ ಗಡಿಯಾರ ನಿಯಮಿತತೆಯ ಮೇಲೆ ಅವಲಂಬಿಸಿದೆ.' },
      { heading: 'ಮಲಗುವ ಮುನ್ನ ರಿಲ್ಯಾಕ್ಸ್ ದಿನಚರಿ', body: 'ಮಲಗುವ 30 ನಿಮಿಷ ಮೊದಲು: ದೀಪ ಮಬ್ಬು ಮಾಡಿ, ಫೋನ್ ಇಡಿ, ಹಗುರ ಏನಾದರೂ ಓದಿ ಅಥವಾ ಶಾಂತ ಸಂಗೀತ ಕೇಳಿ.' },
      { heading: 'ಮಲಗುವ ಕೋಣೆ ನಿದ್ರೆಗಾಗಿ', body: 'ಸಾಧ್ಯವಾದರೆ ಮಲಗುವ ಜಾಗದಿಂದ ಸ್ಕ್ರೀನ್ ತೆಗೆಯಿರಿ. ಹಾಸಿಗೆಯನ್ನು ಆರಾಮದೊಂದಿಗೆ ಸಂಬಂಧಿಸಿ, ಚಿಂತೆ ಅಥವಾ ಮನೋರಂಜನೆಯೊಂದಿಗೆ ಅಲ್ಲ.' },
      { heading: 'ತಿನ್ನಿ, ಚಲಿಸಿ, ಸಂಪರ್ಕಿಸಿ', body: 'ಮಾನಸಿಕ ಆರೋಗ್ಯ ಕಾಪಾಡುವ ಮೂರು ಸಂಗತಿಗಳು: ನಿಯಮಿತ ಊಟ (ತರಕಾರಿ ಸಹಿತ), ದೈನಂದಿನ ದೈಹಿಕ ಚಟುವಟಿಕೆ, ಮತ್ತು ಒಬ್ಬ ನಂಬಿಗಸ್ಥ ವ್ಯಕ್ತಿಯೊಂದಿಗೆ ನಿಜವಾದ ಒಂದು ಮಾತುಕತೆ.' },
      { heading: 'ವಿಶ್ರಾಂತಿ ಸೋಮಾರಿತನ ಅಲ್ಲ', body: 'ಉದ್ದೇಶಪೂರ್ವಕ ನಿಷ್ಕ್ರಿಯತೆ — ನಿದ್ರೆ, ಸ್ನಾನ, ಮೌನ ಕುಳಿತಿರುವುದು — ಒಂದು ಉತ್ಪಾದಕ ಕ್ರಿಯೆ. ವಿಶ್ರಾಂತಿ ಎಲ್ಲ ಕೆಲಸಗಳಿಗೆ ಬೇಕಾದ ಶಕ್ತಿ ಮರುತುಂಬಿಸುತ್ತದೆ.' },
    ],
  },
}

type Exercise = { name: string; duration: string; steps: string[] }
const MINDFULNESS: Record<Lang, { title: string; exercises: Exercise[] }> = {
  en: {
    title: 'Mindfulness Exercises',
    exercises: [
      {
        name: 'Body Scan',
        duration: '5 minutes',
        steps: [
          'Sit or lie down comfortably.',
          'Close your eyes and take three slow breaths.',
          'Bring your attention to your feet. Notice warmth, tension, or tingling.',
          'Slowly move attention upward: ankles, calves, knees, thighs, hips.',
          'Continue to your stomach, chest, hands, arms, shoulders, neck, and face.',
          'Notice where you feel tension. Breathe into that area and let it soften.',
          'Open your eyes gently.',
        ],
      },
      {
        name: 'Mindful Observation',
        duration: '3 minutes',
        steps: [
          'Pick any object near you — a cup, a plant, your own hand.',
          'Look at it as if you are seeing it for the first time.',
          'Notice its colour, texture, shape, weight, and shadows.',
          'If your mind wanders, gently bring it back to the object.',
          'Stay with it for the full three minutes.',
        ],
      },
    ],
  },
  hi: {
    title: 'माइंडफुलनेस अभ्यास',
    exercises: [
      {
        name: 'बॉडी स्कैन',
        duration: '5 मिनट',
        steps: [
          'आरामदायक स्थिति में बैठें या लेटें।',
          'आँखें बंद करें और तीन धीमी सांसें लें।',
          'अपना ध्यान पैरों पर लाएं — गर्मी, तनाव, झनझनाहट नोटिस करें।',
          'धीरे-धीरे ऊपर जाएं: टखने, पिंडली, घुटने, जांघ, कूल्हे।',
          'पेट, छाती, हाथ, भुजाएं, कंधे, गर्दन, चेहरे तक जारी रखें।',
          'जहां तनाव हो वहां सांस लें और ढीला होने दें।',
          'धीरे से आँखें खोलें।',
        ],
      },
      {
        name: 'सचेत अवलोकन',
        duration: '3 मिनट',
        steps: [
          'अपने पास कोई भी वस्तु चुनें — कप, पौधा, अपना हाथ।',
          'उसे ऐसे देखें जैसे पहली बार देख रहे हों।',
          'रंग, बनावट, आकार, वजन और छाया नोटिस करें।',
          'यदि मन भटके तो धीरे से वापस लाएं।',
          'पूरे तीन मिनट उसके साथ रहें।',
        ],
      },
    ],
  },
  kn: {
    title: 'ಮೈಂಡ್‌ಫುಲ್‌ನೆಸ್ ಅಭ್ಯಾಸಗಳು',
    exercises: [
      {
        name: 'ಬಾಡಿ ಸ್ಕ್ಯಾನ್',
        duration: '5 ನಿಮಿಷ',
        steps: [
          'ಆರಾಮದಾಯಕವಾಗಿ ಕುಳಿತುಕೊಳ್ಳಿ ಅಥವಾ ಮಲಗಿ.',
          'ಕಣ್ಣು ಮುಚ್ಚಿ ಮೂರು ನಿಧಾನ ಉಸಿರು ತೆಗೆದುಕೊಳ್ಳಿ.',
          'ಗಮನ ಕಾಲಿಗೆ ತನ್ನಿ — ಬೆಚ್ಚಗಿನ, ಒತ್ತಡ, ಝುಮ್ ಅನಿಸಿಕೆ ಗಮನಿಸಿ.',
          'ನಿಧಾನವಾಗಿ ಮೇಲೆ ಹೋಗಿ: ಕಣಕಾಲು, ಕರು, ಮೊಣಕಾಲು, ತೊಡೆ, ಸೊಂಟ.',
          'ಹೊಟ್ಟೆ, ಎದೆ, ಕೈ, ತೋಳು, ಭುಜ, ಕತ್ತು, ಮುಖದವರೆಗೆ ಮುಂದುವರಿಸಿ.',
          'ಒತ್ತಡ ಎಲ್ಲಿ ಅನಿಸುತ್ತದೆ ಅಲ್ಲಿ ಉಸಿರಾಡಿ, ಮೃದುವಾಗಲಿ ಬಿಡಿ.',
          'ಮೆಲ್ಲನೆ ಕಣ್ಣು ತೆರೆಯಿರಿ.',
        ],
      },
      {
        name: 'ಸಾವಧಾನ ವೀಕ್ಷಣೆ',
        duration: '3 ನಿಮಿಷ',
        steps: [
          'ಹತ್ತಿರ ಯಾವುದಾದರೂ ಒಂದು ವಸ್ತು ಆರಿಸಿ — ಕಪ್, ಗಿಡ, ನಿಮ್ಮ ಕೈ.',
          'ಮೊದಲ ಬಾರಿ ನೋಡುತ್ತಿರುವಂತೆ ನೋಡಿ.',
          'ಬಣ್ಣ, ಮೇಲ್ಮೈ, ಆಕಾರ, ತೂಕ, ನೆರಳು ಗಮನಿಸಿ.',
          'ಮನಸ್ಸು ತಿರುಗಿದರೆ ಮೆಲ್ಲನೆ ಹಿಂದೆ ತನ್ನಿ.',
          'ಮೂರು ನಿಮಿಷ ಅದರೊಂದಿಗೆ ಇರಿ.',
        ],
      },
    ],
  },
}

type Resource = { name: string; contact: string; note: string }
const HELP_RESOURCES: Record<Lang, { title: string; intro: string; resources: Resource[] }> = {
  en: {
    title: 'Crisis & Support Resources',
    intro: 'If you or someone you know is in immediate danger, call 112. These services are free and available 24/7 across India.',
    resources: [
      { name: 'Emergency services', contact: '112', note: 'Call immediately if there is a risk to life.' },
      { name: 'Tele-MANAS (Govt. mental health helpline)', contact: '14416', note: '24/7, free, multilingual — available across India.' },
      { name: 'KIRAN Mental Health Helpline', contact: '1800-599-0019', note: '24/7 toll-free. Counselling, referral, and crisis support in multiple languages.' },
      { name: 'Vandrevala Foundation', contact: '9999 666 555', note: '24/7 helpline for mental health crisis and emotional support.' },
      { name: 'iCall (TISS)', contact: '9152987821', note: 'Mon–Sat, 8 am–10 pm. Counselling and mental health support.' },
    ],
  },
  hi: {
    title: 'संकट और सहायता संसाधन',
    intro: 'यदि आप या कोई जानने वाला तत्काल खतरे में है, तो 112 पर कॉल करें। ये सेवाएं भारत में 24/7 मुफ्त उपलब्ध हैं।',
    resources: [
      { name: 'आपातकालीन सेवाएं', contact: '112', note: 'जीवन को खतरा हो तो तुरंत कॉल करें।' },
      { name: 'टेली-मानस (सरकारी मानसिक स्वास्थ्य हेल्पलाइन)', contact: '14416', note: '24/7, मुफ्त, बहुभाषी — पूरे भारत में उपलब्ध।' },
      { name: 'KIRAN मानसिक स्वास्थ्य हेल्पलाइन', contact: '1800-599-0019', note: '24/7 टोल-फ्री। कई भाषाओं में परामर्श, रेफरल और संकट सहायता।' },
      { name: 'वंद्रेवाला फाउंडेशन', contact: '9999 666 555', note: '24/7 हेल्पलाइन — मानसिक स्वास्थ्य संकट और भावनात्मक सहायता।' },
      { name: 'iCall (TISS)', contact: '9152987821', note: 'सोम–शनि, सुबह 8 से रात 10। परामर्श और मानसिक स्वास्थ्य सहायता।' },
    ],
  },
  kn: {
    title: 'ಬಿಕ್ಕಟ್ಟು ಮತ್ತು ಬೆಂಬಲ ಸಂಪನ್ಮೂಲಗಳು',
    intro: 'ನೀವು ಅಥವಾ ನಿಮಗೆ ತಿಳಿದ ಯಾರಾದರೂ ತಕ್ಷಣ ಅಪಾಯದಲ್ಲಿದ್ದರೆ, 112 ಕರೆ ಮಾಡಿ. ಈ ಸೇವೆಗಳು ಭಾರತದಲ್ಲಿ 24/7 ಉಚಿತ.',
    resources: [
      { name: 'ತುರ್ತು ಸೇವೆಗಳು', contact: '112', note: 'ಜೀವಕ್ಕೆ ಅಪಾಯವಿದ್ದರೆ ತಕ್ಷಣ ಕರೆ ಮಾಡಿ.' },
      { name: 'ಟೆಲಿ-ಮಾನಸ (ಸರ್ಕಾರಿ ಮಾನಸಿಕ ಆರೋಗ್ಯ ಹೆಲ್ಪ್‌ಲೈನ್)', contact: '14416', note: '24/7, ಉಚಿತ, ಬಹುಭಾಷಾ — ಭಾರತ ಉದ್ದಕ್ಕೂ.' },
      { name: 'KIRAN ಮಾನಸಿಕ ಆರೋಗ್ಯ ಹೆಲ್ಪ್‌ಲೈನ್', contact: '1800-599-0019', note: '24/7 ಟೋಲ್-ಫ್ರೀ. ಅನೇಕ ಭಾಷೆಗಳಲ್ಲಿ ಸಮಾಲೋಚನೆ ಮತ್ತು ಬಿಕ್ಕಟ್ಟು ಬೆಂಬಲ.' },
      { name: 'ವಂದ್ರೆವಾಲ ಫೌಂಡೇಶನ್', contact: '9999 666 555', note: '24/7 ಹೆಲ್ಪ್‌ಲೈನ್ — ಮಾನಸಿಕ ಆರೋಗ್ಯ ಬಿಕ್ಕಟ್ಟು ಮತ್ತು ಭಾವನಾತ್ಮಕ ಬೆಂಬಲ.' },
      { name: 'iCall (TISS)', contact: '9152987821', note: 'ಸೋಮ–ಶನಿ, ಬೆಳಿಗ್ಗೆ 8 ರಿಂದ ರಾತ್ರಿ 10. ಸಮಾಲೋಚನೆ ಮತ್ತು ಮಾನಸಿಕ ಆರೋಗ್ಯ ಬೆಂಬಲ.' },
    ],
  },
}

// ─── Breathing exercise ───────────────────────────────────────────────────────

type BreathPhase = 'inhale' | 'hold' | 'exhale' | 'pause'
const BREATH_SEQ: { phase: BreathPhase; duration: number; label: Record<Lang, string> }[] = [
  { phase: 'inhale', duration: 4, label: { en: 'Breathe in…', hi: 'सांस लें…', kn: 'ಉಸಿರು ತೆಗೆಯಿರಿ…' } },
  { phase: 'hold',   duration: 4, label: { en: 'Hold…',       hi: 'रोकें…',    kn: 'ಹಿಡಿದಿರಿ…' } },
  { phase: 'exhale', duration: 4, label: { en: 'Breathe out…', hi: 'सांस छोड़ें…', kn: 'ಉಸಿರು ಬಿಡಿ…' } },
  { phase: 'pause',  duration: 2, label: { en: 'Rest…',        hi: 'रुकें…',    kn: 'ವಿರಾಮ…' } },
]
const TOTAL_CYCLES = 4

function BoxBreathing({ lang }: { lang: Lang }) {
  const [stepIdx, setStepIdx] = useState(0)
  const [count, setCount] = useState(BREATH_SEQ[0].duration)
  const [cycle, setCycle] = useState(1)
  const [active, setActive] = useState(false)
  const [done, setDone] = useState(false)

  const L: Record<Lang, { start: string; stop: string; done: string; again: string; cycleOf: (c: number) => string }> = {
    en: { start: 'Begin 4-4-4-2 Box Breathing', stop: 'Stop', done: 'Well done! 4 cycles complete.', again: 'Again', cycleOf: (c) => `Cycle ${c} of ${TOTAL_CYCLES}` },
    hi: { start: 'श्वास अभ्यास शुरू करें', stop: 'रोकें', done: 'शाबाश! 4 चक्र पूरे हुए।', again: 'फिर से', cycleOf: (c) => `${TOTAL_CYCLES} में से ${c}वां चक्र` },
    kn: { start: 'ಉಸಿರಾಟ ಅಭ್ಯಾಸ ಶುರು ಮಾಡಿ', stop: 'ನಿಲ್ಲಿಸಿ', done: 'ಬಹಳ ಚೆನ್ನಾಗಿ! 4 ಚಕ್ರ ಮುಗಿಯಿತು.', again: 'ಮತ್ತೆ', cycleOf: (c) => `${TOTAL_CYCLES}ರಲ್ಲಿ ${c}ನೇ ಚಕ್ರ` },
  }
  const l = L[lang]
  const step = BREATH_SEQ[stepIdx]

  useEffect(() => {
    if (!active || done) return
    if (count <= 0) {
      const nextIdx = (stepIdx + 1) % BREATH_SEQ.length
      if (nextIdx === 0) {
        const nextCycle = cycle + 1
        if (nextCycle > TOTAL_CYCLES) { setDone(true); setActive(false); return }
        setCycle(nextCycle)
      }
      setStepIdx(nextIdx)
      setCount(BREATH_SEQ[nextIdx].duration)
      return
    }
    const t = setTimeout(() => setCount((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [active, done, count, stepIdx, cycle])

  const circleColor =
    step.phase === 'inhale' ? 'bg-teal-50 border-teal-500' :
    step.phase === 'exhale' ? 'bg-sky-50 border-sky-500' :
    step.phase === 'hold'   ? 'bg-violet-50 border-violet-500' :
                              'bg-slate-50 border-slate-300'

  const circleScale = active
    ? (step.phase === 'inhale' ? 'scale-125' : step.phase === 'exhale' ? 'scale-75' : 'scale-100')
    : 'scale-100'

  const startFn = () => {
    setDone(false); setActive(true); setStepIdx(0); setCycle(1); setCount(BREATH_SEQ[0].duration)
  }
  const stopFn = () => { setActive(false); setDone(false) }

  return (
    <div className="space-y-6 text-center">
      <div className="relative mx-auto flex h-44 w-44 items-center justify-center">
        <div className={`absolute h-full w-full rounded-full border-4 transition-transform duration-1000 ease-in-out ${circleColor} ${circleScale}`} />
        <div className="relative z-10 select-none">
          {active ? (
            <>
              <p className="text-3xl font-bold text-slate-700">{count}</p>
              <p className="mt-1 text-sm text-slate-500">{step.label[lang]}</p>
            </>
          ) : done ? (
            <Check size={36} className="mx-auto text-teal-700" />
          ) : (
            <Wind size={36} className="mx-auto text-slate-400" />
          )}
        </div>
      </div>

      {active && <p className="text-xs text-slate-400">{l.cycleOf(cycle)}</p>}

      {done ? (
        <div className="space-y-2">
          <p className="text-sm font-medium text-teal-700">{l.done}</p>
          <button onClick={startFn} className="inline-flex items-center gap-1.5 rounded-xl border border-teal-700 px-4 py-2 text-sm text-teal-700 hover:bg-teal-50">
            <RotateCcw size={13} />{l.again}
          </button>
        </div>
      ) : (
        <button
          onClick={active ? stopFn : startFn}
          className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-medium text-white ${active ? 'bg-slate-500 hover:bg-slate-600' : 'bg-teal-700 hover:bg-teal-800'}`}
        >
          {active ? <><Square size={13} />{l.stop}</> : <><Play size={13} />{l.start}</>}
        </button>
      )}
    </div>
  )
}

// ─── Accordion ────────────────────────────────────────────────────────────────

function Accordion({ title, children }: { title: string; children: React.ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="rounded-2xl border">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 px-4 py-3 text-left text-sm font-medium text-slate-800 hover:bg-slate-50"
        aria-expanded={open}
      >
        <span>{title}</span>
        {open ? <ChevronUp size={15} className="flex-shrink-0 text-slate-400" /> : <ChevronDown size={15} className="flex-shrink-0 text-slate-400" />}
      </button>
      {open && <div className="border-t px-4 pb-4 pt-3">{children}</div>}
    </div>
  )
}

// ─── Main exported component ─────────────────────────────────────────────────

const TAB_IDS: TabId[] = ['awareness', 'breathe', 'mindfulness', 'stress', 'sleep', 'help']

export function MentalWellnessHub({ onExit }: { onExit: () => void }) {
  const [lang, setLang] = useState<Lang>('en')
  const [tab, setTab] = useState<TabId>('awareness')

  const ui = UI[lang]

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 py-6">
      {/* header row */}
      <div className="flex items-start justify-between gap-4">
        <button onClick={onExit} className="inline-flex items-center gap-1 text-sm text-slate-600 hover:text-slate-900">
          <ArrowLeft size={16} />Back
        </button>
        <div className="flex gap-1" role="group" aria-label="Language">
          {(['en', 'hi', 'kn'] as Lang[]).map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                lang === l ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-200 text-slate-600 hover:border-teal-700 hover:text-teal-700'
              }`}
            >
              <Languages size={11} />{LANG_LABEL[l]}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{ui.title}</h1>
        <p className="mt-1 text-sm text-slate-500">{ui.subtitle}</p>
      </div>

      {/* tab bar */}
      <div className="flex flex-wrap gap-2" role="tablist">
        {TAB_IDS.map((id) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              tab === id ? 'border-teal-700 bg-teal-700 text-white' : 'border-slate-200 bg-white text-slate-600 hover:border-teal-700 hover:text-teal-700'
            }`}
          >
            {ui.tabs[id]}
          </button>
        ))}
      </div>

      {/* ── Awareness ── */}
      {tab === 'awareness' && (
        <div className="space-y-4">
          {[AWARENESS[lang].depression, AWARENESS[lang].anxiety].map((item) => (
            <section key={item.title} className="rounded-3xl bg-white p-5 shadow-sm">
              <div className="mb-3 flex items-center gap-2">
                <Brain size={18} className="text-teal-700" />
                <h2 className="font-semibold text-slate-800">{item.title}</h2>
              </div>
              <ul className="space-y-2">
                {item.signs.map((s) => (
                  <li key={s} className="flex items-start gap-2 text-sm text-slate-700">
                    <span className="mt-1.5 h-1.5 w-1.5 flex-shrink-0 rounded-full bg-teal-500" aria-hidden="true" />
                    {s}
                  </li>
                ))}
              </ul>
              <p className="mt-3 rounded-xl bg-teal-50 px-3 py-2 text-xs text-teal-800">{item.note}</p>
            </section>
          ))}
        </div>
      )}

      {/* ── Breathe ── */}
      {tab === 'breathe' && (
        <section className="rounded-3xl bg-white p-6 shadow-sm">
          <div className="mb-2 flex items-center gap-2">
            <Wind size={18} className="text-teal-700" />
            <h2 className="font-semibold text-slate-800">
              {lang === 'en' ? '4-4-4-2 Box Breathing' : lang === 'hi' ? '4-4-4-2 बॉक्स ब्रीदिंग' : '4-4-4-2 ಬಾಕ್ಸ್ ಉಸಿರಾಟ'}
            </h2>
          </div>
          <p className="mb-6 text-sm text-slate-500">
            {lang === 'en' ? 'Follow the circle. 4 counts in, hold 4, out 4, rest 2. Repeat 4 times.' :
             lang === 'hi' ? '4 के लिए सांस लें, 4 रोकें, 4 छोड़ें, 2 रुकें। 4 बार दोहराएं।' :
             '4 ಕ್ಕೆ ಉಸಿರು ತೆಗೆಯಿರಿ, 4 ಹಿಡಿದಿರಿ, 4 ಬಿಡಿ, 2 ವಿಶ್ರಮಿಸಿ. 4 ಬಾರಿ.'}
          </p>
          <BoxBreathing lang={lang} />
        </section>
      )}

      {/* ── Mindfulness ── */}
      {tab === 'mindfulness' && (
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Sun size={18} className="text-teal-700" />
            <h2 className="font-semibold text-slate-800">{MINDFULNESS[lang].title}</h2>
          </div>
          <div className="space-y-3">
            {MINDFULNESS[lang].exercises.map((ex) => (
              <Accordion key={ex.name} title={`${ex.name} · ${ex.duration}`}>
                <ol className="space-y-2">
                  {ex.steps.map((s, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-slate-700">
                      <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-teal-100 text-xs font-semibold text-teal-700">
                        {i + 1}
                      </span>
                      {s}
                    </li>
                  ))}
                </ol>
              </Accordion>
            ))}
          </div>
        </section>
      )}

      {/* ── Stress ── */}
      {tab === 'stress' && (
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Activity size={18} className="text-teal-700" />
            <h2 className="font-semibold text-slate-800">{STRESS_TIPS[lang].title}</h2>
          </div>
          <div className="space-y-3">
            {STRESS_TIPS[lang].tips.map((tip) => (
              <Accordion key={tip.heading} title={tip.heading}>
                <p className="text-sm text-slate-700">{tip.body}</p>
              </Accordion>
            ))}
          </div>
        </section>
      )}

      {/* ── Sleep & Self-care ── */}
      {tab === 'sleep' && (
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="mb-4 flex items-center gap-2">
            <Moon size={18} className="text-teal-700" />
            <h2 className="font-semibold text-slate-800">{SLEEP_TIPS[lang].title}</h2>
          </div>
          <div className="space-y-3">
            {SLEEP_TIPS[lang].tips.map((tip) => (
              <Accordion key={tip.heading} title={tip.heading}>
                <p className="text-sm text-slate-700">{tip.body}</p>
              </Accordion>
            ))}
          </div>
        </section>
      )}

      {/* ── Help ── */}
      {tab === 'help' && (
        <section className="rounded-3xl bg-white p-5 shadow-sm">
          <div className="mb-3 flex items-center gap-2">
            <Heart size={18} className="text-rose-600" />
            <h2 className="font-semibold text-slate-800">{HELP_RESOURCES[lang].title}</h2>
          </div>
          <p className="mb-4 text-sm text-slate-600">{HELP_RESOURCES[lang].intro}</p>
          <ul className="space-y-3">
            {HELP_RESOURCES[lang].resources.map((r) => (
              <li key={r.contact} className="rounded-2xl border p-3">
                <div className="flex items-center gap-2">
                  <Phone size={14} className="flex-shrink-0 text-teal-700" />
                  <span className="text-sm font-semibold text-slate-800">{r.name}</span>
                </div>
                <a
                  href={`tel:${r.contact.replace(/\s/g, '')}`}
                  className="mt-1 block text-lg font-semibold text-teal-700 hover:underline"
                >
                  {r.contact}
                </a>
                <p className="mt-0.5 text-xs text-slate-500">{r.note}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="text-xs text-slate-400">
        {lang === 'en'
          ? 'This hub provides educational information only and is not a substitute for professional mental health care. In an emergency call 112.'
          : lang === 'hi'
          ? 'यह केंद्र केवल शैक्षणिक जानकारी प्रदान करता है और पेशेवर मानसिक स्वास्थ्य देखभाल का विकल्प नहीं है। आपात स्थिति में 112 पर कॉल करें।'
          : 'ಈ ಕೇಂದ್ರ ಕೇವಲ ಶೈಕ್ಷಣಿಕ ಮಾಹಿತಿ ನೀಡುತ್ತದೆ ಮತ್ತು ವೃತ್ತಿಪರ ಮಾನಸಿಕ ಆರೋಗ್ಯ ಆರೈಕೆಯ ಬದಲಾಗಿ ಬಳಸಬೇಡಿ. ತುರ್ತಿನಲ್ಲಿ 112 ಕರೆ ಮಾಡಿ.'}
      </p>
    </main>
  )
}
