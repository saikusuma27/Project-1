import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Bot,
  CheckCircle2,
  ChevronRight,
  LogOut,
  MessageSquareHeart,
  Sparkles,
  Volume2,
  Wifi,
  WifiOff,
} from "lucide-react";
import { RecordButton } from "@/components/RecordButton";
import { AudioUploadButton } from "@/components/AudioUploadButton";
import { AudioPlayerButton } from "@/components/AudioPlayerButton";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { useToast } from "@/hooks/use-toast";
import {
  useCapabilities,
  useCurrentUser,
  useProcessTranslation,
  useSignIn,
  useSignOut,
  useSignUp,
  useTranslationHistory,
} from "@/hooks/use-translations";
import type { LanguageCode, PronunciationWord } from "@shared/schema";
import type { TranslationResponse } from "@shared/routes";
import { azureSpeechLocales, baseLanguageFromLocale, findAzureLocale } from "@shared/azureSpeechCatalog";

type ChatMessage = {
  id: string;
  role: "assistant" | "user";
  text: string;
};

function focusWords(result: TranslationResponse | null) {
  if (!result) return [];
  const needsPractice = result.wordFeedback.filter((word) => word.status !== "correct");
  return (needsPractice.length ? needsPractice : result.wordFeedback).slice(0, 4);
}

function findWordInQuestion(message: string, result: TranslationResponse | null) {
  if (!result) return null;
  const lowered = message.toLowerCase();
  return result.wordFeedback.find((word) => {
    const corrected = word.correctedWord.toLowerCase();
    const original = word.originalWord.toLowerCase();
    return lowered.includes(corrected) || lowered.includes(original);
  }) || null;
}

function localeName(code: LanguageCode) {
  return findAzureLocale(code)?.language || code;
}

function shouldHideRecognizedText(sourceLanguage: LanguageCode) {
  const base = baseLanguageFromLocale(sourceLanguage).toLowerCase();
  return base === "brx" || base === "sat" || base === "gom";
}

function scoreClass(score: number | null) {
  if (score === null) return "bg-slate-100 text-slate-600";
  if (score >= 80) return "bg-emerald-100 text-emerald-700";
  if (score >= 60) return "bg-amber-100 text-amber-700";
  return "bg-rose-100 text-rose-700";
}

function buildCoachReply(message: string, result: TranslationResponse | null, messages: ChatMessage[]) {
  const text = message.toLowerCase();
  if (!result) return "Process a sentence first, then I can help you practice words, repeat the corrected sentence, and improve pronunciation.";

  const fallbackWords = focusWords(result);
  const selectedWord = findWordInQuestion(text, result);
  const previousAssistant = [...messages].reverse().find((item) => item.role === "assistant")?.text;
  const practiceWords = fallbackWords.length ? fallbackWords.map((word) => word.correctedWord).join(", ") : "the corrected sentence";
  const leadWord = fallbackWords[0];

  if (/^(hi|hello|hey|help)\b/.test(text)) {
    return `I can help you improve score, fluency, meaning, and word practice. Start with "${result.correctedText}" and ask me about ${practiceWords}.`;
  }

  if (selectedWord) {
    return `${selectedWord.correctedWord} is pronounced as ${selectedWord.readablePronunciation}${selectedWord.phoneme ? `, phoneme ${selectedWord.phoneme}` : ""}. Practice it alone three times, then place it back into the sentence: "${result.correctedText}".`;
  }

  if (text.includes("hardest") || text.includes("focus")) {
    return leadWord
      ? `The best word to focus on first is ${leadWord.correctedWord}. Say ${leadWord.readablePronunciation} three times, then read the full corrected sentence once: "${result.correctedText}".`
      : `Focus on the full corrected sentence first: "${result.correctedText}".`;
  }
  if (text.includes("syllable") || text.includes("break")) {
    return leadWord
      ? `Break ${leadWord.correctedWord} into this readable pattern: ${leadWord.readablePronunciation}. Clap once for each chunk, then say it slowly three times before returning to the full sentence.`
      : `Use the corrected sentence in short chunks. Read the first half slowly, then the second half, then combine them.`;
  }
  if (text.includes("stress") || text.includes("intonation")) {
    return `Keep the content words slightly stronger and let the sentence flow naturally. Read "${result.correctedText}" once slowly, then again with a smoother rhythm and less stopping between words.`;
  }
  if (text.includes("repeat") || text.includes("again")) {
    return previousAssistant
      ? `Let's repeat the last drill with calmer pacing. ${previousAssistant}`
      : `Repeat after this pattern: "${result.correctedText}". First slow, then natural, then one final confident attempt.`;
  }
  if (text.includes("score") || text.includes("improve")) {
    return `Your score is ${result.pronunciationScore ?? "--"}%. Practice ${practiceWords} slowly, then read the full corrected sentence again.`;
  }
  if (text.includes("accuracy")) {
    return `Accuracy is ${result.accuracyScore ?? "--"}%. Accuracy improves when each word is shaped clearly. Focus on ${practiceWords} and exaggerate the syllables once before speaking naturally.`;
  }
  if (text.includes("fluency")) {
    return `Fluency is ${result.fluencyScore ?? "--"}%. To improve it, connect words smoothly instead of pausing after every word. Read the corrected sentence once slowly, once naturally, then shadow the corrected audio.`;
  }
  if (text.includes("completeness")) {
    return `Completeness is ${result.completenessScore ?? "--"}%. Completeness improves when you finish the full sentence clearly. Try speaking the entire corrected sentence in one calm breath.`;
  }
  if (text.includes("word") || text.includes("mistake") || text.includes("wrong")) {
    return fallbackWords.length
      ? fallbackWords.map((word) => `${word.correctedWord}: ${word.readablePronunciation}. ${word.feedback}`).join(" ")
      : "This result does not show a specific wrong word, so focus on slower pacing and clearer vowels.";
  }
  if (text.includes("sentence") || text.includes("practice")) {
    return `Practice in three steps: read "${result.correctedText}" slowly, repeat the difficult words separately, then listen to corrected audio and shadow it once.`;
  }
  if (text.includes("why")) {
    return fallbackWords.length
      ? `The coach is focusing on ${practiceWords} because those words need the most clarity or correction in this result. Once those sound stable, the whole sentence becomes easier.`
      : `The main goal here is sentence-level flow, so the best improvement comes from slowing down and speaking the whole corrected sentence clearly.`;
  }
  if (text.includes("plan") || text.includes("routine") || text.includes("daily")) {
    return `Here is a quick 5-minute plan. Minute 1: read the corrected sentence slowly. Minute 2: repeat ${practiceWords} one by one. Minute 3: listen to corrected audio. Minute 4: shadow it. Minute 5: say the full sentence without looking.`;
  }
  if (text.includes("quiz") || text.includes("test")) {
    return `Quick quiz. 1. Which word sounds hardest: ${practiceWords}? 2. Can you say the corrected sentence without stopping? 3. After that, compare your version with the corrected audio.`;
  }
  if (text.includes("difference") || text.includes("compare")) {
    return `Original: "${result.sourceText}" Corrected: "${result.correctedText}" Translated: "${result.translatedText}". The goal is to move from the original version toward the corrected one before worrying about speed.`;
  }
  if (text.includes("meaning") || text.includes("translate") || text.includes("telugu")) {
    return `The translated sentence is: ${result.translatedText}. First understand the corrected sentence, then compare it with the translated version.`;
  }
  if (text.includes("roleplay") || text.includes("conversation")) {
    return `Use this sentence in a mini conversation. First say the corrected sentence. Then pause. Then say it again with a natural speaking tone, as if you are explaining it to a real person.`;
  }
  if (text.includes("next") || text.includes("what should i do")) {
    return previousAssistant
      ? `Based on our last step, the next move is to repeat the corrected sentence once slowly and once naturally: "${result.correctedText}".`
      : `Start with the corrected sentence once, then focus on ${practiceWords}.`;
  }
  return `Start with this corrected sentence: "${result.correctedText}". Then repeat these words: ${fallbackWords.map((word) => `${word.correctedWord} (${word.readablePronunciation})`).join(", ")}. Ask me for a practice plan, score help, or word-by-word coaching.`;
}

function WordFeedbackList({ words }: { words: PronunciationWord[] }) {
  if (!words.length) {
    return <p className="text-sm text-slate-500">No word-level issues detected.</p>;
  }

  return (
    <div className="grid gap-3 md:grid-cols-2">
      {words.map((word, index) => (
        <div key={`${word.correctedWord}-${index}`} className="rounded-[1.4rem] border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">{word.originalWord} -&gt; {word.correctedWord}</p>
            <Badge className={word.status === "improved" ? "bg-amber-100 text-amber-700" : "bg-emerald-100 text-emerald-700"}>
              {word.status === "improved" ? "Improve" : "Clear"}
            </Badge>
          </div>
          <p className="mt-2 text-sm leading-6 text-slate-600">{word.feedback}</p>
          <p className="mt-3 text-sm font-medium text-slate-900">{word.readablePronunciation}</p>
          {word.phoneme ? <p className="text-xs text-slate-500">{word.phoneme}</p> : null}
        </div>
      ))}
    </div>
  );
}

function ResultView({ result }: { result: TranslationResponse | null }) {
  if (!result) {
    return (
      <Card className="border-white/60 bg-white/82 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.55)]">
        <CardContent className="flex min-h-[280px] flex-col items-center justify-center gap-4 p-10 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <Sparkles className="h-8 w-8" />
          </div>
          <h3 className="text-2xl font-semibold text-slate-950">Ready for speech or text</h3>
          <p className="max-w-xl text-sm leading-7 text-slate-600">
            Start with microphone input, uploaded audio, or text input to see recognition, correction, translation, and audio playback.
          </p>
        </CardContent>
      </Card>
    );
  }

  const hideRecognizedText = shouldHideRecognizedText(result.sourceLanguage);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 lg:grid-cols-4">
        <Card className="lg:col-span-3 border-white/60 bg-white/86 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.55)]">
          <CardHeader>
            <CardTitle className="text-2xl text-slate-950">Translation Result</CardTitle>
            <CardDescription>{localeName(result.detectedLanguage)} to {localeName(result.targetLanguage)} in {result.resolvedMode} mode</CardDescription>
          </CardHeader>
          <CardContent className={`grid gap-4 ${hideRecognizedText ? "md:grid-cols-2" : "md:grid-cols-3"}`}>
            {!hideRecognizedText ? <div className="rounded-[1.4rem] bg-slate-50 p-4"><p className="text-xs uppercase tracking-[0.2em] text-slate-500">Recognized</p><p className="mt-3 text-sm leading-7 text-slate-900">{result.sourceText}</p></div> : null}
            <div className="rounded-[1.4rem] bg-slate-50 p-4"><p className="text-xs uppercase tracking-[0.2em] text-slate-500">Corrected</p><p className="mt-3 text-sm leading-7 text-slate-900">{result.correctedText}</p></div>
            <div className="rounded-[1.4rem] bg-slate-50 p-4"><p className="text-xs uppercase tracking-[0.2em] text-slate-500">Translated</p><p className="mt-3 text-sm leading-7 text-slate-900">{result.translatedText}</p></div>
          </CardContent>
        </Card>

        <Card className="border-white/60 bg-white/86 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.55)]">
          <CardHeader>
            <CardTitle className="text-lg text-slate-950">Pronunciation</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className={`inline-flex rounded-full px-4 py-2 text-lg font-semibold ${scoreClass(result.pronunciationScore)}`}>{result.pronunciationScore ?? "--"}%</div>
            <div className="space-y-1 text-sm text-slate-600">
              <p>Accuracy: {result.accuracyScore ?? "--"}%</p>
              <p>Fluency: {result.fluencyScore ?? "--"}%</p>
              <p>Completeness: {result.completenessScore ?? "--"}%</p>
            </div>
            <p className="text-sm leading-6 text-slate-800">{result.pronunciationFeedback ?? "No pronunciation feedback available."}</p>
          </CardContent>
        </Card>
      </div>

      <Card className="border-white/60 bg-white/86 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.55)]">
        <CardHeader>
          <CardTitle className="text-xl text-slate-950">Speech Output</CardTitle>
          <CardDescription>Corrected and translated audio playback</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          {result.correctedAudio ? <AudioPlayerButton base64Audio={result.correctedAudio} label="Corrected Audio" className="bg-slate-950 text-white hover:bg-slate-800" /> : null}
          {result.translatedAudio ? <AudioPlayerButton base64Audio={result.translatedAudio} label="Translated Audio" className="bg-amber-400 text-slate-950 hover:bg-amber-300" /> : null}
          {result.englishAudio ? <AudioPlayerButton base64Audio={result.englishAudio} label="English Audio" className="bg-white text-slate-900 border border-slate-200 hover:bg-slate-50" /> : null}
          {result.teluguAudio ? <AudioPlayerButton base64Audio={result.teluguAudio} label="Telugu Audio" className="bg-white text-slate-900 border border-slate-200 hover:bg-slate-50" /> : null}
        </CardContent>
      </Card>

      <Card className="border-white/60 bg-white/86 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.55)]">
        <CardHeader>
          <CardTitle className="text-xl text-slate-950">Word-Level Guidance</CardTitle>
          <CardDescription>Readable pronunciation and correction hints</CardDescription>
        </CardHeader>
        <CardContent>
          <WordFeedbackList words={result.wordFeedback} />
        </CardContent>
      </Card>
    </div>
  );
}

function PronunciationCoach({ result }: { result: TranslationResponse | null }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const practiceWords = useMemo(() => focusWords(result), [result]);
  const starters = useMemo(() => {
    const dynamicWordPrompts = practiceWords.slice(0, 2).map((word) => `How do I say ${word.correctedWord}?`);
    return Array.from(new Set([
      "How do I improve my score?",
      "Make me a practice plan",
      "Teach me this sentence",
      "What should I do next?",
      ...dynamicWordPrompts,
    ]));
  }, [practiceWords]);
  const coachSummary = useMemo(() => {
    if (!result) return null;
    const score = result.pronunciationScore;
    const focus = practiceWords.length
      ? `Practice ${practiceWords.slice(0, 2).map((word) => word.correctedWord).join(" and ")} before repeating the full sentence.`
      : "Focus on sentence-level rhythm and steady pacing.";
    const nextStep = result.correctedAudio
      ? "Listen to the corrected audio, shadow it once, then say the full sentence without looking."
      : `Read "${result.correctedText}" slowly once, then say it again at a natural speed.`;
    const level = score === null ? "Guided practice" : score >= 85 ? "Strong base" : score >= 65 ? "Build consistency" : "Rebuild slowly";
    return { focus, nextStep, level };
  }, [practiceWords, result]);

  useEffect(() => {
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        text: result
          ? `I'm your pronunciation coach. Ask me how to practice "${result.correctedText}" and I'll guide you step by step.`
          : "I'm your pronunciation coach. Run a translation first, then I'll help you practice difficult words, sentence flow, and pronunciation.",
      },
    ]);
  }, [result]);

  const sendMessage = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return;
    setMessages((current) => {
      const timestamp = Date.now();
      const assistantReply = buildCoachReply(trimmed, result, current);
      return [
        ...current,
        { id: `${timestamp}-u`, role: "user", text: trimmed },
        { id: `${timestamp}-a`, role: "assistant", text: assistantReply },
      ];
    });
    setInput("");
  };

  return (
    <Card className="border-white/60 bg-[linear-gradient(180deg,rgba(255,255,255,0.96),rgba(248,250,252,0.92))] shadow-[0_24px_60px_-40px_rgba(15,23,42,0.55)]">
      <CardHeader>
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-950 text-white">
            <Bot className="h-5 w-5" />
          </div>
          <div>
            <CardTitle className="text-xl text-slate-950">Pronunciation Coach</CardTitle>
            <CardDescription>Chat-based guidance for speaking practice</CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {coachSummary ? (
          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-[1.5rem] border border-amber-200 bg-[linear-gradient(135deg,rgba(251,191,36,0.16),rgba(255,255,255,0.95))] p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs uppercase tracking-[0.22em] text-amber-700">Coach Focus</p>
                <Badge className={scoreClass(result?.pronunciationScore ?? null)}>{coachSummary.level}</Badge>
              </div>
              <p className="mt-3 text-sm font-medium leading-6 text-slate-900">{coachSummary.focus}</p>
              {practiceWords.length ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  {practiceWords.slice(0, 3).map((word) => (
                    <span key={word.correctedWord} className="rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-700 shadow-sm">
                      {word.correctedWord}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
            <div className="rounded-[1.5rem] border border-slate-200 bg-white p-4">
              <p className="text-xs uppercase tracking-[0.22em] text-slate-500">Best Next Step</p>
              <p className="mt-3 text-sm leading-6 text-slate-800">{coachSummary.nextStep}</p>
              <p className="mt-3 text-xs leading-5 text-slate-500">Ask about score, accuracy, fluency, meaning, or a specific word for more detailed coaching.</p>
            </div>
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          {starters.map((starter) => (
            <button key={starter} type="button" onClick={() => sendMessage(starter)} className="rounded-full border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 transition hover:border-amber-300 hover:bg-amber-50">
              {starter}
            </button>
          ))}
        </div>

        <ScrollArea className="h-[320px] rounded-[1.5rem] border border-slate-200 bg-slate-50 p-4">
          <div className="space-y-3 pr-3">
            {messages.map((message) => (
              <div key={message.id} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                <div className={`max-w-[85%] rounded-[1.25rem] px-4 py-3 text-sm leading-7 ${message.role === "user" ? "bg-slate-950 text-white" : "bg-white text-slate-800 shadow-sm"}`}>
                  {message.text}
                </div>
              </div>
            ))}
          </div>
        </ScrollArea>

        <div className="flex items-end gap-3">
          <Textarea value={input} onChange={(event) => setInput(event.target.value)} placeholder="Ask about a word, sentence practice, score improvement, meaning, or what to do next..." className="min-h-[90px] rounded-[1.5rem] border-slate-200 bg-white" />
          <Button type="button" onClick={() => sendMessage(input)} className="h-12 rounded-2xl bg-slate-950 px-5 text-white hover:bg-slate-800">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export default function Home() {
  const { toast } = useToast();
  const [authView, setAuthView] = useState<"signin" | "signup">("signin");
  const [inputView, setInputView] = useState<"speech" | "text">("speech");
  const [currentResult, setCurrentResult] = useState<TranslationResponse | null>(null);
  const [signInForm, setSignInForm] = useState({ email: "", password: "" });
  const [signUpForm, setSignUpForm] = useState({ name: "", email: "", password: "" });
  const [form, setForm] = useState({
    preferredMode: "auto" as const,
    sourceLanguage: "en-US" as LanguageCode,
    targetLanguage: "te-IN" as LanguageCode,
    practiceMode: true,
    text: "",
  });

  const currentUser = useCurrentUser();
  const capabilities = useCapabilities();
  const history = useTranslationHistory();
  const signIn = useSignIn();
  const signUp = useSignUp();
  const signOut = useSignOut();
  const processTranslation = useProcessTranslation();

  const availableLocales = useMemo(
    () => azureSpeechLocales.filter((locale) => (capabilities.data?.supportedLanguages ?? []).includes(locale.code)),
    [capabilities.data?.supportedLanguages],
  );
  const targetLocales = useMemo(
    () => availableLocales.filter((locale) => !["wuu", "yue"].includes(baseLanguageFromLocale(locale.code))),
    [availableLocales],
  );

  const runTranslation = (payload: { inputType: "speech" | "text"; audio?: string; text?: string; audioFileName?: string }) => {
    processTranslation.mutate(
      {
        inputType: payload.inputType,
        preferredMode: form.preferredMode,
        sourceLanguage: form.sourceLanguage,
        targetLanguage: form.targetLanguage,
        practiceMode: form.practiceMode,
        audio: payload.audio,
        audioFileName: payload.audioFileName,
        text: payload.text,
      },
      {
        onSuccess: (result) => {
          setCurrentResult(result);
          setForm((current) => ({ ...current, text: "" }));
          toast({ title: "Translation complete", description: `${localeName(result.detectedLanguage)} processed in ${result.resolvedMode} mode.` });
        },
        onError: (error) => {
          toast({ title: "Processing failed", description: error.message, variant: "destructive" });
        },
      },
    );
  };

  const authError = (error: Error) => {
    toast({ title: "Authentication failed", description: error.message, variant: "destructive" });
  };

  if (!currentUser.data) {
    return (
      <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.22),_transparent_22%),radial-gradient(circle_at_bottom_right,_rgba(14,165,233,0.18),_transparent_28%),linear-gradient(180deg,#fffdf8_0%,#f8fafc_48%,#eff6ff_100%)] px-4 py-10 sm:px-6 lg:px-10">
        <div className="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="rounded-[2.2rem] border border-white/70 bg-white/88 p-8 shadow-[0_30px_90px_-50px_rgba(15,23,42,0.5)]">
            <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100">Hybrid Speech Learning Studio</Badge>
            <h1 className="mt-6 max-w-4xl font-serif text-5xl leading-tight text-slate-950">Translate, listen, and learn pronunciation with a more beautiful interface.</h1>
            <p className="mt-5 max-w-2xl text-lg leading-8 text-slate-600">Use microphone input, text input, corrected playback, and an integrated pronunciation coach to help users understand and improve spoken language.</p>
            <div className="mt-10 grid gap-4 sm:grid-cols-2">
              {["Speech-to-speech translation with offline and online modes", "Pronunciation guidance with readable word help", "Audio playback for corrected and translated speech", "Built-in coaching chatbot for speaking practice"].map((item) => (
                <div key={item} className="rounded-[1.4rem] border border-slate-200 bg-slate-50 p-5">
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="mt-1 h-5 w-5 text-emerald-500" />
                    <p className="text-sm leading-7 text-slate-700">{item}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <Card className="border-white/70 bg-white/92 shadow-[0_30px_90px_-50px_rgba(15,23,42,0.5)]">
            <CardHeader>
              <div className="flex rounded-full bg-slate-100 p-1">
                <button type="button" onClick={() => setAuthView("signin")} className={`flex-1 rounded-full px-4 py-2 text-sm font-medium ${authView === "signin" ? "bg-white text-slate-950 shadow-sm" : "text-slate-500"}`}>Sign In</button>
                <button type="button" onClick={() => setAuthView("signup")} className={`flex-1 rounded-full px-4 py-2 text-sm font-medium ${authView === "signup" ? "bg-white text-slate-950 shadow-sm" : "text-slate-500"}`}>Sign Up</button>
              </div>
              <CardTitle className="text-2xl text-slate-950">{authView === "signin" ? "Welcome back" : "Create your account"}</CardTitle>
              <CardDescription>{authView === "signin" ? "Open your translation and learning workspace." : "Start your speech translation and pronunciation learning dashboard."}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {authView === "signin" ? (
                <>
                  <Input type="email" placeholder="Email address" value={signInForm.email} onChange={(event) => setSignInForm((current) => ({ ...current, email: event.target.value }))} className="h-12 rounded-2xl border-slate-200 bg-slate-50" />
                  <Input type="password" placeholder="Password" value={signInForm.password} onChange={(event) => setSignInForm((current) => ({ ...current, password: event.target.value }))} className="h-12 rounded-2xl border-slate-200 bg-slate-50" />
                  <Button className="h-12 w-full rounded-2xl bg-slate-950 text-white hover:bg-slate-800" disabled={signIn.isPending} onClick={() => signIn.mutate(signInForm, { onError: authError })}>{signIn.isPending ? "Signing in..." : "Sign In"}</Button>
                </>
              ) : (
                <>
                  <Input placeholder="Full name" value={signUpForm.name} onChange={(event) => setSignUpForm((current) => ({ ...current, name: event.target.value }))} className="h-12 rounded-2xl border-slate-200 bg-slate-50" />
                  <Input type="email" placeholder="Email address" value={signUpForm.email} onChange={(event) => setSignUpForm((current) => ({ ...current, email: event.target.value }))} className="h-12 rounded-2xl border-slate-200 bg-slate-50" />
                  <Input type="password" placeholder="Create password" value={signUpForm.password} onChange={(event) => setSignUpForm((current) => ({ ...current, password: event.target.value }))} className="h-12 rounded-2xl border-slate-200 bg-slate-50" />
                  <Button className="h-12 w-full rounded-2xl bg-amber-400 text-slate-950 hover:bg-amber-300" disabled={signUp.isPending} onClick={() => signUp.mutate(signUpForm, { onError: authError })}>{signUp.isPending ? "Creating account..." : "Sign Up"}</Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top_left,_rgba(251,191,36,0.22),_transparent_20%),radial-gradient(circle_at_top_right,_rgba(14,165,233,0.18),_transparent_26%),linear-gradient(180deg,#fffdf8_0%,#f8fafc_38%,#eef6ff_100%)] px-4 py-6 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <header className="rounded-[2.2rem] border border-white/70 bg-white/88 p-6 shadow-[0_30px_90px_-50px_rgba(15,23,42,0.5)]">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex items-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-[1.3rem] bg-slate-950 text-white shadow-lg">
                  <MessageSquareHeart className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-sm uppercase tracking-[0.24em] text-amber-600">Voice Learning Workspace</p>
                  <h1 className="font-serif text-3xl text-slate-950">Hybrid Speech Translator</h1>
                </div>
              </div>
              <p className="mt-4 max-w-3xl text-sm leading-7 text-slate-600">Signed in as <span className="font-semibold text-slate-900">{currentUser.data.name}</span>. Practice pronunciation, compare corrected speech, and learn through the chatbot while keeping the current backend unchanged.</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Badge className={capabilities.data?.onlineAvailable ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}>{capabilities.data?.onlineAvailable ? <Wifi className="mr-1 h-3.5 w-3.5" /> : <WifiOff className="mr-1 h-3.5 w-3.5" />}Azure {capabilities.data?.onlineAvailable ? "Ready" : "Unavailable"}</Badge>
              <Badge className={capabilities.data?.offlineAvailable ? "bg-sky-100 text-sky-700" : "bg-slate-100 text-slate-600"}>{capabilities.data?.offlineAvailable ? "Offline Ready" : "Offline Limited"}</Badge>
              <Button variant="outline" className="rounded-2xl border-slate-200 bg-white" onClick={() => signOut.mutate()} disabled={signOut.isPending}><LogOut className="mr-2 h-4 w-4" />Sign Out</Button>
            </div>
          </div>
        </header>

        <div className="grid gap-6 xl:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-6">
            <Card className="border-white/60 bg-white/86 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.55)]">
              <CardHeader>
                <CardTitle className="text-2xl text-slate-950">Translator Workspace</CardTitle>
                <CardDescription>Configure language routing, hybrid mode, and learning support.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="grid gap-4 md:grid-cols-4">
                  <label className="space-y-2"><span className="text-sm font-medium text-slate-700">Mode</span><select className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900" value={form.preferredMode} onChange={(event) => setForm((current) => ({ ...current, preferredMode: event.target.value as "auto" | "online" | "offline" }))}><option value="auto">Auto</option><option value="online">Online</option><option value="offline">Offline</option></select></label>
                  <label className="space-y-2"><span className="text-sm font-medium text-slate-700">Source Locale</span><select className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900" value={form.sourceLanguage} onChange={(event) => setForm((current) => ({ ...current, sourceLanguage: event.target.value as LanguageCode }))}>{availableLocales.map((language) => <option key={language.code} value={language.code}>{language.language}</option>)}</select></label>
                  <label className="space-y-2"><span className="text-sm font-medium text-slate-700">Target Locale</span><select className="h-12 w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900" value={form.targetLanguage} onChange={(event) => setForm((current) => ({ ...current, targetLanguage: event.target.value as LanguageCode }))}>{targetLocales.map((language) => <option key={language.code} value={language.code}>{language.language}</option>)}</select></label>
                  <label className="flex items-end gap-3 rounded-[1.4rem] border border-slate-200 bg-slate-50 px-4 py-3"><input type="checkbox" checked={form.practiceMode} onChange={(event) => setForm((current) => ({ ...current, practiceMode: event.target.checked }))} className="mt-1 h-4 w-4" /><div><p className="text-sm font-medium text-slate-900">Practice Mode</p><p className="text-xs text-slate-500">More coaching feedback</p></div></label>
                </div>

                <div className="rounded-[1.5rem] bg-slate-50 p-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <button type="button" onClick={() => setInputView("speech")} className={`rounded-full px-4 py-2 text-sm font-medium ${inputView === "speech" ? "bg-slate-950 text-white" : "text-slate-600"}`}>Speech Input</button>
                    <button type="button" onClick={() => setInputView("text")} className={`rounded-full px-4 py-2 text-sm font-medium ${inputView === "text" ? "bg-slate-950 text-white" : "text-slate-600"}`}>Text Input</button>
                    <div className="ml-auto flex items-center gap-2 text-sm text-slate-500"><ArrowLeftRight className="h-4 w-4" />{localeName(form.sourceLanguage)} to {localeName(form.targetLanguage)}</div>
                  </div>
                </div>

                {inputView === "speech" ? (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="rounded-[1.75rem] border border-slate-200 bg-[linear-gradient(180deg,#ffffff,#f8fafc)] p-6 shadow-sm">
                      <h3 className="text-lg font-semibold text-slate-950">Live microphone</h3>
                      <p className="mt-2 text-sm leading-7 text-slate-600">Record speech for recognition, correction, scoring, and translation.</p>
                      <div className="mt-8 flex justify-center"><RecordButton onAudioReady={(audio) => runTranslation({ inputType: "speech", audio })} isProcessing={processTranslation.isPending} /></div>
                    </div>
                    <div className="rounded-[1.75rem] border border-slate-200 bg-[linear-gradient(180deg,#ffffff,#f8fafc)] p-6 shadow-sm">
                      <h3 className="text-lg font-semibold text-slate-950">Upload audio</h3>
                      <p className="mt-2 text-sm leading-7 text-slate-600">Use a saved sample to test hybrid speech-to-speech output.</p>
                      <div className="mt-8 flex justify-center"><AudioUploadButton onAudioReady={(audio, audioFileName) => runTranslation({ inputType: "speech", audio, audioFileName })} isProcessing={processTranslation.isPending} /></div>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[1.75rem] border border-slate-200 bg-[linear-gradient(180deg,#ffffff,#f8fafc)] p-6 shadow-sm">
                    <h3 className="text-lg font-semibold text-slate-950">Text translation</h3>
                    <p className="mt-2 text-sm leading-7 text-slate-600">Enter text to get corrected text, translation, and audio output.</p>
                    <Textarea className="mt-5 min-h-[170px] rounded-[1.5rem] border-slate-200 bg-white" placeholder="Example: Helo how are yu" value={form.text} onChange={(event) => setForm((current) => ({ ...current, text: event.target.value }))} />
                    <div className="mt-4 flex justify-end"><Button className="rounded-2xl bg-amber-400 text-slate-950 hover:bg-amber-300" disabled={processTranslation.isPending || !form.text.trim()} onClick={() => runTranslation({ inputType: "text", text: form.text })}>{processTranslation.isPending ? "Processing..." : "Translate and Speak"}</Button></div>
                  </div>
                )}
              </CardContent>
            </Card>

            <ResultView result={currentResult} />
          </div>

          <div className="space-y-6">
            <PronunciationCoach result={currentResult} />

            <Card className="border-white/60 bg-white/86 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.55)]">
              <CardHeader>
                <CardTitle className="text-xl text-slate-950">System Readiness</CardTitle>
                <CardDescription>Hybrid capabilities and supported locales</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-[1.3rem] bg-slate-50 p-4"><p className="text-sm font-semibold text-slate-950">Azure Mode</p><p className="mt-2 text-sm leading-7 text-slate-600">{capabilities.data?.onlineAvailable ? "Configured for high-accuracy speech, translation, and neural TTS." : "Azure is unavailable, so the app may fall back to offline processing."}</p></div>
                  <div className="rounded-[1.3rem] bg-slate-50 p-4"><p className="text-sm font-semibold text-slate-950">Offline Mode</p><p className="mt-2 text-sm leading-7 text-slate-600">{capabilities.data?.offlineAvailable ? "Python and offline packages are ready." : "Offline dependencies are incomplete, so local fallback is limited."}</p></div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-white/60 bg-white/86 shadow-[0_24px_60px_-40px_rgba(15,23,42,0.55)]">
              <CardHeader>
                <CardTitle className="text-xl text-slate-950">Recent Activity</CardTitle>
                <CardDescription>Saved translations and pronunciation checks</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {(history.data ?? []).length === 0 ? (
                  <p className="rounded-[1.3rem] bg-slate-50 p-4 text-sm text-slate-500">Your translation history will appear here after the first run.</p>
                ) : (
                  (history.data ?? []).map((item) => (
                    <button key={item._id} type="button" onClick={() => setCurrentResult(item)} className="w-full rounded-[1.3rem] border border-slate-200 bg-[linear-gradient(180deg,#ffffff,#f8fafc)] p-4 text-left transition hover:border-amber-300 hover:bg-white">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-950">{localeName(item.detectedLanguage)} to {localeName(item.targetLanguage)}</p>
                        <Badge className={scoreClass(item.pronunciationScore)}>{item.pronunciationScore ?? "--"}%</Badge>
                      </div>
                      <p className="mt-2 line-clamp-2 text-sm leading-7 text-slate-600">{item.correctedText}</p>
                      <p className="mt-1 line-clamp-2 text-xs leading-6 text-slate-500">{item.translatedText}</p>
                    </button>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
