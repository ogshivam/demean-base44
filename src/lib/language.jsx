import { createContext, useContext, useEffect, useId, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import { toast } from "sonner";
import { formatMessage } from "@/lib/message-format";

const words = {
  en: { language: "Language", partial: "Navigation translated; other content remains in English.", today: "Today", memories: "My memories", people: "My people", overview: "Overview", reminders: "Reminders", routines: "Routines", priority: "Priority board", access: "People & access", invitations: "Invitations", activity: "Activity", archived: "Archived", space: "Care space", data: "Your data", signout: "Sign out", preview: "Preview their view", stories: "Stories to review", checkins: "Check-ins", chats: "Check-in chats", engagement: "Care engagement", moments: "Moments", trends: "Care trends", search: "Search" },
  hi: { language: "भाषा", partial: "नेविगेशन का अनुवाद किया गया है; बाकी सामग्री अंग्रेज़ी में है।", today: "आज", memories: "मेरी यादें", people: "मेरे लोग", overview: "सारांश", reminders: "याद दिलाएँ", routines: "दिनचर्या", priority: "प्राथमिकताएँ", access: "लोग और पहुँच", invitations: "निमंत्रण", activity: "गतिविधि", archived: "संग्रहित", space: "देखभाल स्थान", data: "आपका डेटा", signout: "साइन आउट", preview: "उनका दृश्य देखें", stories: "समीक्षा के लिए कहानियाँ", checkins: "हालचाल", chats: "बातचीत", engagement: "देखभाल गतिविधि", moments: "क्षण", trends: "देखभाल के रुझान", search: "खोजें" },
  mr: { language: "भाषा", partial: "नेव्हिगेशनचे भाषांतर झाले आहे; इतर मजकूर इंग्रजीत आहे.", today: "आज", memories: "माझ्या आठवणी", people: "माझी माणसे", overview: "आढावा", reminders: "आठवणी", routines: "दिनचर्या", priority: "प्राधान्यक्रम", access: "माणसे आणि प्रवेश", invitations: "निमंत्रणे", activity: "हालचाली", archived: "संग्रहित", space: "काळजीचे ठिकाण", data: "तुमचा डेटा", signout: "बाहेर पडा", preview: "त्यांचे दृश्य पाहा", stories: "पुनरावलोकनासाठी गोष्टी", checkins: "खुशाली", chats: "संभाषणे", engagement: "काळजीतील सहभाग", moments: "क्षण", trends: "काळजीचे कल", search: "शोधा" },
};

Object.assign(words.en, { now: "Now", next: "Next", later: "Later today", done: "Done", doneAction: "I’ve done this", remindLater: "Remind me later", askHelp: "Ask for help", nothingPlanned: "Nothing is planned for today.", yourDay: "Your day", memoryToday: "A memory for today", howToday: "How are you today?", good: "Good", okay: "Okay", hard: "A hard day", sayAnything: "Anything you would like to say?", notePlaceholder: "A short note, if you feel like it", shareFamily: "Share this with my family", privateHelp: "If you leave this unticked, nobody else can see it.", save: "Save", saving: "Saving…", alreadyChecked: "You already checked in today.", savedFamily: "Saved. Your family can see this.", savedPrivate: "Saved. Only you can see this.", saveError: "That could not be saved.", backCare: "Back to care space" });
Object.assign(words.hi, { now: "अभी", next: "इसके बाद", later: "आज बाद में", done: "हो गया", doneAction: "मैंने यह कर लिया", remindLater: "बाद में याद दिलाएँ", askHelp: "मदद माँगें", nothingPlanned: "आज के लिए कुछ तय नहीं है।", yourDay: "आपका दिन", memoryToday: "आज की एक याद", howToday: "आज आप कैसे हैं?", good: "अच्छा", okay: "ठीक", hard: "मुश्किल दिन", sayAnything: "क्या आप कुछ कहना चाहेंगे?", notePlaceholder: "मन हो तो थोड़ा लिखें", shareFamily: "इसे परिवार के साथ साझा करें", privateHelp: "इसे न चुनने पर कोई और इसे नहीं देख सकता।", save: "सहेजें", saving: "सहेज रहे हैं…", alreadyChecked: "आप आज अपना हाल बता चुके हैं।", savedFamily: "सहेज लिया। आपका परिवार इसे देख सकता है।", savedPrivate: "सहेज लिया। केवल आप इसे देख सकते हैं।", saveError: "यह सहेजा नहीं जा सका।", backCare: "देखभाल स्थान पर वापस जाएँ" });
Object.assign(words.mr, { now: "आत्ता", next: "यानंतर", later: "आज नंतर", done: "झाले", doneAction: "मी हे केले", remindLater: "नंतर आठवण करून द्या", askHelp: "मदत मागा", nothingPlanned: "आजसाठी काही ठरवलेले नाही.", yourDay: "तुमचा दिवस", memoryToday: "आजची एक आठवण", howToday: "आज तुम्ही कसे आहात?", good: "छान", okay: "ठीक", hard: "कठीण दिवस", sayAnything: "तुम्हाला काही सांगायचे आहे का?", notePlaceholder: "वाटल्यास थोडे लिहा", shareFamily: "हे माझ्या कुटुंबासोबत शेअर करा", privateHelp: "हा पर्याय न निवडल्यास इतर कोणालाही हे दिसणार नाही.", save: "जतन करा", saving: "जतन करत आहे…", alreadyChecked: "तुम्ही आज तुमची खुशाली सांगितली आहे.", savedFamily: "जतन केले. तुमचे कुटुंब हे पाहू शकते.", savedPrivate: "जतन केले. फक्त तुम्ही हे पाहू शकता.", saveError: "हे जतन करता आले नाही.", backCare: "काळजीच्या ठिकाणी परत जा" });
Object.assign(words.en, { addMemory: "Add a memory", searchMemory: "Look for a name or a place", noMatches: "Nothing matches that. Try another word.", noMemories: "There are no memories here yet.", loadingMemories: "Looking for memories.", loadingPeople: "Opening your people.", noPeople: "Nobody has been added yet.", loadError: "We could not load this right now. Please try again.", retry: "Try again" });
Object.assign(words.hi, { addMemory: "एक याद जोड़ें", searchMemory: "नाम या जगह खोजें", noMatches: "कुछ नहीं मिला। कोई दूसरा शब्द आज़माएँ।", noMemories: "अभी यहाँ कोई याद नहीं है।", loadingMemories: "यादें खोज रहे हैं।", loadingPeople: "आपके लोगों को खोल रहे हैं।", noPeople: "अभी कोई व्यक्ति नहीं जोड़ा गया है।", loadError: "अभी इसे खोला नहीं जा सका। कृपया फिर से कोशिश करें।", retry: "फिर से कोशिश करें" });
Object.assign(words.mr, { addMemory: "एक आठवण जोडा", searchMemory: "नाव किंवा ठिकाण शोधा", noMatches: "काही सापडले नाही. दुसरा शब्द वापरून पाहा.", noMemories: "इथे अजून आठवणी नाहीत.", loadingMemories: "आठवणी शोधत आहे.", loadingPeople: "तुमची माणसे उघडत आहे.", noPeople: "अजून कोणी जोडलेले नाही.", loadError: "आत्ता हे उघडता आले नाही. कृपया पुन्हा प्रयत्न करा.", retry: "पुन्हा प्रयत्न करा" });

Object.assign(words.en, { myHealth: "My health", healthIntro: "Your family keeps this list and checks it. It is a record, not advice.", noHealthFacts: "Nothing has been added yet.", kindCondition: "Condition", kindAllergy: "Allergy", kindMedicine: "Medicine", kindOther: "Other" });
Object.assign(words.en, { help: "Help", helpContacts: "Help & contacts", trustedContacts: "People you can call", lastChecked: "Last checked", call: "Call", noContacts: "No one has been added yet.", noAddress: "No address has been added yet.", loadingContacts: "Opening your contacts.", contactsHelp: "Your family keeps this up to date and checks it from time to time. If something is wrong, tell them." });
Object.assign(words.hi, { myHealth: "मेरा स्वास्थ्य", healthIntro: "यह सूची आपका परिवार रखता है और जाँचता है। यह जानकारी है, सलाह नहीं।", noHealthFacts: "अभी कुछ दर्ज नहीं है।", kindCondition: "स्थिति", kindAllergy: "एलर्जी", kindMedicine: "दवा", kindOther: "अन्य" });
Object.assign(words.hi, { help: "मदद", helpContacts: "सहायता और संपर्क", trustedContacts: "जिन्हें आप फ़ोन कर सकते हैं", lastChecked: "अंतिम जाँच", call: "कॉल करें", noContacts: "अभी कोई संपर्क नहीं जोड़ा गया है।", noAddress: "अभी कोई पता दर्ज नहीं है।", loadingContacts: "संपर्क खोल रहे हैं।", contactsHelp: "यह जानकारी आपका परिवार भरता है और समय-समय पर जाँचता है। कुछ ग़लत हो तो उन्हें बताएँ।" });
Object.assign(words.mr, { myHealth: "माझे आरोग्य", healthIntro: "ही यादी तुमचे कुटुंब ठेवते आणि तपासते. ही माहिती आहे, सल्ला नाही.", noHealthFacts: "अजून काही नोंदवलेले नाही.", kindCondition: "स्थिती", kindAllergy: "अ‍ॅलर्जी", kindMedicine: "औषध", kindOther: "इतर" });
Object.assign(words.mr, { help: "मदत", helpContacts: "मदत आणि संपर्क", trustedContacts: "ज्यांना तुम्ही कॉल करू शकता", lastChecked: "शेवटची तपासणी", call: "कॉल करा", noContacts: "अजून कोणताही संपर्क जोडलेला नाही.", noAddress: "अजून कोणताही पत्ता नोंदवलेला नाही.", loadingContacts: "संपर्क उघडत आहे.", contactsHelp: "ही माहिती तुमचे कुटुंब भरते आणि वेळोवेळी तपासते. काही चुकीचे असेल तर त्यांना सांगा." });

Object.assign(words.en, { opening: "Opening today.", offlineNotice: "Showing what was saved on this device earlier. It may be out of date.", todayUnreachable: "Today couldn’t be reached. Check the connection, then try again.", nothingHere: "There is nothing here yet.", notSaved: "That didn’t save", notSnoozed: "was not set aside. Please try again.", notDone: "was not marked as done. Please try again.", markedDone: "is marked as done.", backInHalfHour: "will come back in half an hour.", helpAsked: "Your family has been asked for help.", helpFailed: "That didn’t reach anyone. Please ask someone nearby.", askLife: "Ask about your life", shortChat: "A short chat", tapToLook: "Tap to look again" });
Object.assign(words.hi, { opening: "आज खोल रहे हैं।", offlineNotice: "इस डिवाइस पर पहले सहेजा गया दिखा रहे हैं। यह पुराना हो सकता है।", todayUnreachable: "आज का पेज नहीं खुल सका। कनेक्शन जाँचें, फिर कोशिश करें।", nothingHere: "अभी यहाँ कुछ नहीं है।", notSaved: "यह सहेजा नहीं गया", notSnoozed: "बाद के लिए नहीं रखा गया। कृपया फिर कोशिश करें।", notDone: "हो गया नहीं चिह्नित हुआ। कृपया फिर कोशिश करें।", markedDone: "हो गया चिह्नित किया गया।", backInHalfHour: "आधे घंटे में फिर दिखेगा।", helpAsked: "आपके परिवार से मदद माँगी गई है।", helpFailed: "यह किसी तक नहीं पहुँचा। पास किसी से मदद माँगें।", askLife: "अपने जीवन के बारे में पूछें", shortChat: "थोड़ी बातचीत", tapToLook: "फिर देखने के लिए दबाएँ" });
Object.assign(words.mr, { opening: "आज उघडत आहे.", offlineNotice: "या डिव्हाइसवर आधी जतन केलेले दाखवत आहे. ते जुने असू शकते.", todayUnreachable: "आजचे पान उघडले नाही. कनेक्शन तपासा, मग पुन्हा प्रयत्न करा.", nothingHere: "इथे अजून काही नाही.", notSaved: "हे जतन झाले नाही", notSnoozed: "नंतरसाठी ठेवले नाही. कृपया पुन्हा प्रयत्न करा.", notDone: "झाले असे नोंदवले नाही. कृपया पुन्हा प्रयत्न करा.", markedDone: "झाले असे नोंदवले.", backInHalfHour: "अर्ध्या तासाने पुन्हा दिसेल.", helpAsked: "तुमच्या कुटुंबाला मदत मागितली आहे.", helpFailed: "हे कोणापर्यंत पोहोचले नाही. जवळच्या व्यक्तीकडे मदत मागा.", askLife: "तुमच्या आयुष्याबद्दल विचारा", shortChat: "थोडक्यात गप्पा", tapToLook: "पुन्हा पाहण्यासाठी दाबा" });

Object.assign(words.en, { momentsIntro: "A few of your own memories, one at a time.", playSlowly: "Play slowly", pause: "Pause", beforeThis: "Before this", nextMemory: "Next memory", openMemory: "Open this memory", thisDayYears: "This day, years ago", chosenByFamily: "Chosen by your family", noMoments: "No moments yet", noMomentsBody: "When your family adds memories with a photograph, a few of them will appear here.", of: "of" });
Object.assign(words.hi, { momentsIntro: "आपकी अपनी कुछ यादें, एक-एक करके।", playSlowly: "धीरे-धीरे चलाएँ", pause: "रोकें", beforeThis: "इससे पहले", nextMemory: "अगली याद", openMemory: "यह याद खोलें", thisDayYears: "इसी दिन, सालों पहले", chosenByFamily: "परिवार ने चुना", noMoments: "अभी कोई क्षण नहीं", noMomentsBody: "जब परिवार फ़ोटो के साथ यादें जोड़ेगा, तो कुछ यहाँ दिखेंगी।", of: "में से" });
Object.assign(words.mr, { momentsIntro: "तुमच्या स्वतःच्या काही आठवणी, एका वेळी एक.", playSlowly: "हळू चालवा", pause: "थांबवा", beforeThis: "याआधी", nextMemory: "पुढची आठवण", openMemory: "ही आठवण उघडा", thisDayYears: "याच दिवशी, वर्षांपूर्वी", chosenByFamily: "कुटुंबाने निवडलेले", noMoments: "अजून क्षण नाहीत", noMomentsBody: "कुटुंबाने फोटोसह आठवणी जोडल्या की काही इथे दिसतील.", of: "पैकी" });

Object.assign(words.en, { aboutMe: "About me", careProfile: "Care profile", kindCareNote: "Care note", kindClinician: "Doctor or clinic", places: "Other places" });
Object.assign(words.hi, { aboutMe: "मेरे बारे में", careProfile: "देखभाल प्रोफ़ाइल", kindCareNote: "देखभाल नोट", kindClinician: "डॉक्टर या क्लिनिक", places: "अन्य जगहें" });
Object.assign(words.mr, { aboutMe: "माझ्याबद्दल", careProfile: "काळजी प्रोफाइल", kindCareNote: "काळजी नोंद", kindClinician: "डॉक्टर किंवा दवाखाना", places: "इतर ठिकाणे" });

const LanguageContext = createContext({ language: "en", ready: false, setLanguage: () => {}, t: (key, params) => formatMessage(words.en[key] || key, params) });
export const useLanguage = () => useContext(LanguageContext);

export function LanguageProvider({ children }) {
  const { user, isLoadingAuth } = useAuth();
  const [language, setLanguage] = useState("en");
  const [deviceReady, setDeviceReady] = useState(false);
  const [accountReady, setAccountReady] = useState(false);
  useEffect(() => {
    try { const saved = localStorage.getItem("demean-language"); if (words[saved]) setLanguage(saved); } catch { /* Device storage is optional. */ }
    setDeviceReady(true);
  }, []);
  useEffect(() => {
    if (isLoadingAuth) { setAccountReady(false); return; }
    if (user?.preferred_language && words[user.preferred_language]) setLanguage(user.preferred_language);
    setAccountReady(true);
  }, [isLoadingAuth, user?.id, user?.preferred_language]);
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  const selectLanguage = (value) => {
    if (!words[value]) return;
    setLanguage(value);
    try { localStorage.setItem("demean-language", value); } catch { /* Keep the preference for this visit. */ }
    if (user) base44.auth.updateMe({ preferred_language: value }).catch(() => toast.error("Language was changed on this device but could not be saved to your account."));
  };
  return <LanguageContext.Provider value={{ language, ready: deviceReady && accountReady, setLanguage: selectLanguage, t: (key, params) => formatMessage(words[language][key] || words.en[key] || key, params) }}>{children}</LanguageContext.Provider>;
}

export function LanguageSelect() {
  const { language, setLanguage, t } = useLanguage();
  const id = useId();
  return <div className="text-foreground">
    <label className="block text-xs font-medium" htmlFor={id}>{t("language")}</label>
    <select id={id} value={language} onChange={(event) => setLanguage(event.target.value)} className="mt-1 min-h-11 rounded-lg border border-border bg-card px-3 text-sm text-card-foreground">
      <option value="en">English</option><option value="hi">हिन्दी</option><option value="mr">मराठी</option>
    </select>
    {language !== "en" ? <p className="mt-1 max-w-52 text-xs leading-relaxed">{t("partial")}</p> : null}
  </div>;
}
