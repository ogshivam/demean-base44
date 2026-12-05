import { createContext, useContext, useEffect, useId, useState } from "react";

const words = {
  en: { language: "Language", partial: "Navigation translated; other content remains in English.", today: "Today", memories: "My memories", people: "My people", overview: "Overview", reminders: "Reminders", routines: "Routines", priority: "Priority board", access: "People & access", invitations: "Invitations", activity: "Activity", archived: "Archived", space: "Care space", data: "Your data", signout: "Sign out", preview: "Preview their view", stories: "Stories to review", checkins: "Check-ins", chats: "Check-in chats", engagement: "Care engagement", moments: "Moments", trends: "Care trends" },
  hi: { language: "भाषा", partial: "नेविगेशन का अनुवाद किया गया है; बाकी सामग्री अंग्रेज़ी में है।", today: "आज", memories: "मेरी यादें", people: "मेरे लोग", overview: "सारांश", reminders: "याद दिलाएँ", routines: "दिनचर्या", priority: "प्राथमिकताएँ", access: "लोग और पहुँच", invitations: "निमंत्रण", activity: "गतिविधि", archived: "संग्रहित", space: "देखभाल स्थान", data: "आपका डेटा", signout: "साइन आउट", preview: "उनका दृश्य देखें", stories: "समीक्षा के लिए कहानियाँ", checkins: "हालचाल", chats: "बातचीत", engagement: "देखभाल गतिविधि", moments: "क्षण", trends: "देखभाल के रुझान" },
  mr: { language: "भाषा", partial: "नेव्हिगेशनचे भाषांतर झाले आहे; इतर मजकूर इंग्रजीत आहे.", today: "आज", memories: "माझ्या आठवणी", people: "माझी माणसे", overview: "आढावा", reminders: "आठवणी", routines: "दिनचर्या", priority: "प्राधान्यक्रम", access: "माणसे आणि प्रवेश", invitations: "निमंत्रणे", activity: "हालचाली", archived: "संग्रहित", space: "काळजीचे ठिकाण", data: "तुमचा डेटा", signout: "बाहेर पडा", preview: "त्यांचे दृश्य पाहा", stories: "पुनरावलोकनासाठी गोष्टी", checkins: "खुशाली", chats: "संभाषणे", engagement: "काळजीतील सहभाग", moments: "क्षण", trends: "काळजीचे कल" },
};

Object.assign(words.en, { now: "Now", next: "Next", later: "Later today", done: "Done", doneAction: "I’ve done this", remindLater: "Remind me later", askHelp: "Ask for help", nothingPlanned: "Nothing is planned for today.", yourDay: "Your day", memoryToday: "A memory for today", howToday: "How are you today?", good: "Good", okay: "Okay", hard: "A hard day", sayAnything: "Anything you would like to say?", notePlaceholder: "A short note, if you feel like it", shareFamily: "Share this with my family", privateHelp: "If you leave this unticked, nobody else can see it.", save: "Save", saving: "Saving…", alreadyChecked: "You already checked in today.", savedFamily: "Saved. Your family can see this.", savedPrivate: "Saved. Only you can see this.", saveError: "That could not be saved.", backCare: "Back to care space" });
Object.assign(words.hi, { now: "अभी", next: "इसके बाद", later: "आज बाद में", done: "हो गया", doneAction: "मैंने यह कर लिया", remindLater: "बाद में याद दिलाएँ", askHelp: "मदद माँगें", nothingPlanned: "आज के लिए कुछ तय नहीं है।", yourDay: "आपका दिन", memoryToday: "आज की एक याद", howToday: "आज आप कैसे हैं?", good: "अच्छा", okay: "ठीक", hard: "मुश्किल दिन", sayAnything: "क्या आप कुछ कहना चाहेंगे?", notePlaceholder: "मन हो तो थोड़ा लिखें", shareFamily: "इसे परिवार के साथ साझा करें", privateHelp: "इसे न चुनने पर कोई और इसे नहीं देख सकता।", save: "सहेजें", saving: "सहेज रहे हैं…", alreadyChecked: "आप आज अपना हाल बता चुके हैं।", savedFamily: "सहेज लिया। आपका परिवार इसे देख सकता है।", savedPrivate: "सहेज लिया। केवल आप इसे देख सकते हैं।", saveError: "यह सहेजा नहीं जा सका।", backCare: "देखभाल स्थान पर वापस जाएँ" });
Object.assign(words.mr, { now: "आत्ता", next: "यानंतर", later: "आज नंतर", done: "झाले", doneAction: "मी हे केले", remindLater: "नंतर आठवण करून द्या", askHelp: "मदत मागा", nothingPlanned: "आजसाठी काही ठरवलेले नाही.", yourDay: "तुमचा दिवस", memoryToday: "आजची एक आठवण", howToday: "आज तुम्ही कसे आहात?", good: "छान", okay: "ठीक", hard: "कठीण दिवस", sayAnything: "तुम्हाला काही सांगायचे आहे का?", notePlaceholder: "वाटल्यास थोडे लिहा", shareFamily: "हे माझ्या कुटुंबासोबत शेअर करा", privateHelp: "हा पर्याय न निवडल्यास इतर कोणालाही हे दिसणार नाही.", save: "जतन करा", saving: "जतन करत आहे…", alreadyChecked: "तुम्ही आज तुमची खुशाली सांगितली आहे.", savedFamily: "जतन केले. तुमचे कुटुंब हे पाहू शकते.", savedPrivate: "जतन केले. फक्त तुम्ही हे पाहू शकता.", saveError: "हे जतन करता आले नाही.", backCare: "काळजीच्या ठिकाणी परत जा" });
Object.assign(words.en, { addMemory: "Add a memory", searchMemory: "Look for a name or a place", noMatches: "Nothing matches that. Try another word.", noMemories: "There are no memories here yet.", loadingMemories: "Looking for memories.", loadingPeople: "Opening your people.", noPeople: "Nobody has been added yet.", loadError: "We could not load this right now. Please try again.", retry: "Try again" });
Object.assign(words.hi, { addMemory: "एक याद जोड़ें", searchMemory: "नाम या जगह खोजें", noMatches: "कुछ नहीं मिला। कोई दूसरा शब्द आज़माएँ।", noMemories: "अभी यहाँ कोई याद नहीं है।", loadingMemories: "यादें खोज रहे हैं।", loadingPeople: "आपके लोगों को खोल रहे हैं।", noPeople: "अभी कोई व्यक्ति नहीं जोड़ा गया है।", loadError: "अभी इसे खोला नहीं जा सका। कृपया फिर से कोशिश करें।", retry: "फिर से कोशिश करें" });
Object.assign(words.mr, { addMemory: "एक आठवण जोडा", searchMemory: "नाव किंवा ठिकाण शोधा", noMatches: "काही सापडले नाही. दुसरा शब्द वापरून पाहा.", noMemories: "इथे अजून आठवणी नाहीत.", loadingMemories: "आठवणी शोधत आहे.", loadingPeople: "तुमची माणसे उघडत आहे.", noPeople: "अजून कोणी जोडलेले नाही.", loadError: "आत्ता हे उघडता आले नाही. कृपया पुन्हा प्रयत्न करा.", retry: "पुन्हा प्रयत्न करा" });

const LanguageContext = createContext({ language: "en", setLanguage: () => {}, t: (key) => words.en[key] || key });
export const useLanguage = () => useContext(LanguageContext);

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState("en");
  useEffect(() => {
    try { const saved = localStorage.getItem("demean-language"); if (words[saved]) setLanguage(saved); } catch { /* Device storage is optional. */ }
  }, []);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const selectLanguage = (value) => {
    if (!words[value]) return;
    setLanguage(value);
    try { localStorage.setItem("demean-language", value); } catch { /* Keep the preference for this visit. */ }
  };
  return <LanguageContext.Provider value={{ language, setLanguage: selectLanguage, t: (key) => words[language][key] || words.en[key] || key }}>{children}</LanguageContext.Provider>;
}

export function LanguageSelect({ sidebar = false }) {
  const { language, setLanguage, t } = useLanguage();
  const id = useId();
  return <div className={sidebar ? "px-3 py-2 text-sidebar-foreground" : "text-foreground"}>
    <label className="block text-xs font-medium" htmlFor={id}>{t("language")}</label>
    <select id={id} value={language} onChange={(event) => setLanguage(event.target.value)} className="mt-1 min-h-11 rounded-lg border border-border bg-card px-3 text-sm text-card-foreground">
      <option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option>
    </select>
    {language !== "en" ? <p className="mt-1 max-w-52 text-xs leading-relaxed">{t("partial")}</p> : null}
  </div>;
}