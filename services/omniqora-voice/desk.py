"""Omniqora Voice. One trusted local portfolio operator, synthetic calls only."""
import json
import re
import sqlite3
import uuid
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CONNECT = ROOT.parents[1] / "src/modules/connect"
MANIFEST = (CONNECT / "product-manifests.ts").read_text(encoding="utf8")
BRANDS = dict(re.findall(r'product: "([^"]+)",\s*(?:receiptOnly: true,\s*)?name: "([^"]+)"', MANIFEST))
BRANDS.update(haccora="Haccora", omniqora="Omniqora")
FAQ = json.loads((CONNECT / "voice-answers.json").read_text(encoding="utf8"))["answers"]

# Draft tone, destination, topic, bounded response and preferred greeting.
DESKS = {
    "motoresq": ("Calm and concise", "Recovery team", "breakdown|tyre|recovery|garage|گاڑی",
                 "I can take a recovery request for staff review. No vehicle has been dispatched.", "highlands-m"),
    "mealdeck": ("Warm and brisk", "Order desk", "order|delivery|collection|آرڈر",
                 "Is this a new order or an existing one? Staff must confirm changes.", "islamabad-f"),
    "skillfinch": ("Encouraging tutor", "Course advisers", "course|enrol|study|کورس",
                   "Which qualification are you interested in? An adviser can check entry requirements.", "swansea-f"),
    "unipathways": ("Patient adviser", "Admissions", "course|study|admission|کورس|داخلہ",
                    "Which programme are you considering? Admissions must confirm eligibility.", "lahore-m"),
    "eventplanr": ("Friendly planner", "Venue team", "venue|supplier|wedding|event",
                   "Is this about a venue or a supplier? The provider must confirm availability.", "request-f"),
    "haccora": ("Practical and clear", "Hospitality support", "kitchen|restaurant|record",
                "Which site needs help with its records? A specialist must review compliance questions.", "request-m"),
    "traindirekt": ("Measured adviser", "Kursberatung", "training|course|kurs",
                    "The team can review your course enquiry. Funding needs separate confirmation.", "request-f"),
    "kindelo": ("Discreet and reassuring", "Duty supervisor", "care|support",
                "Please leave sensitive personal details for the duty supervisor.", "request-f"),
    "voxentri": ("Curious producer", "Production desk", "video|brief|narration",
                 "What audience and format is the brief for? A producer can review the script.", "request-m"),
    "dishbee": ("Direct operator", "Restaurant systems", "demo|pos|till",
                "Is the enquiry about a demonstration or an existing till?", "request-f"),
    "epos": ("Welcoming host", "Café team", "menu|order|collection",
             "The café team can check the menu and collection options.", "request-m"),
    "omniqora": ("Clear coordinator", "Connect support", "integrations?|connect",
                 "Which business and communication channel need help?", "request-f"),
}
# Transfer, callback, appointment, unknown. Translations are rehearsal drafts.
MESSAGES = {
    "en": ("Staff review requested here. No transfer has connected.",
           "Callback request drafted. A person must confirm the contact method and time.",
           "Appointment request drafted. No slot has been reserved.",
           "I don't have a verified answer. A team member can check."),
    "ur": ("عملے سے بات کرنے کی درخواست درج ہوئی ہے۔ ابھی رابطہ نہیں ہوا۔",
           "واپسی کال کی درخواست درج ہوئی ہے۔ وقت کی تصدیق باقی ہے۔",
           "ملاقات کی درخواست درج ہوئی ہے۔ وقت ابھی طے نہیں ہوا۔",
           "میرے پاس تصدیق شدہ جواب نہیں ہے۔ عملہ آپ کی رہنمائی کر سکتا ہے۔"),
    "de": ("Übergabe angefragt. Noch keine Verbindung.", "Rückruf angefragt. Die Zeit ist offen.",
           "Terminanfrage erfasst. Noch keine Buchung.", "Das Team muss das prüfen."),
    "es": ("Solicitud de atención registrada. Sin conexión todavía.", "Solicitud de llamada sin confirmar.",
           "Cita solicitada, sin confirmar.", "El equipo debe comprobarlo."),
    "fr": ("Transfert demandé, sans connexion.", "Rappel demandé, sans confirmation.",
           "Rendez-vous demandé, sans réservation.", "L’équipe doit vérifier."),
    "ar": ("تم تسجيل طلب التحويل ولم يتم الاتصال بعد.", "طلب معاودة الاتصال غير مؤكد.",
           "تم طلب موعد دون تأكيد الحجز.", "يجب أن يتحقق الموظف من ذلك."),
    "hi": ("कर्मचारी से बात करने का अनुरोध दर्ज हुआ। संपर्क नहीं हुआ है।", "कॉल का अनुरोध दर्ज हुआ। समय तय नहीं है।",
           "मुलाकात का अनुरोध दर्ज हुआ। बुकिंग नहीं हुई।", "टीम को इसकी जाँच करनी होगी।"),
}
UR = {"mealdeck":"آپ نیا آرڈر دینا چاہتے ہیں یا پہلے سے دیے گئے آرڈر کے بارے میں پوچھنا چاہتے ہیں؟",
      "unipathways":"آپ کس پروگرام کے بارے میں جاننا چاہتے ہیں؟ اہلیت کی تصدیق داخلہ ٹیم کرے گی۔",
      "motoresq":"عملہ آپ کی درخواست دیکھ سکتا ہے۔ ابھی کوئی گاڑی نہیں بھیجی گئی۔",
      "skillfinch":"آپ کس کورس کے بارے میں جاننا چاہتے ہیں؟"}
TERMS = {
    "staff": r"\b(?:person|human|staff|agent|manager|operator|complaint|mitarbeiter|persona|conseiller|humain|insaan)\b|انسان|نمائند|عملے|موظف|कर्मचारी",
    "callback": r"call ?back|call me|ring me|rückruf|rappeler|rappel|llamar|llámame|واپس.*کال|فون کریں|کال کریں|معاودة|कॉल|phone karo",
    "appointment": r"appoint|book|slot|termin|rendez-vous|cita|ملاقات|اپائنٹ|بکنگ|موعد|मुलाकात|बुकिंग",
}
RISK = r"emergency|danger|injur|accident|allerg|unsafe|safeguard|خطر|حادث|notfall|urgence|emergencia|طوارئ|आपात"
PRIVATE = r"\d(?:[\s-]*\d){5}|@|password|bank|card number|otp|verification code|پاس ورڈ"
CHANGE = r"\b(cancel|refund|change my|dispute|complain|not now|don't|do not|never|stornieren|annuler|cancelar)\b|منسوخ|نہیں|إلغاء|रद्द"


def detect(text, previous="en", acoustic=None):
    if re.search(r"\b(english|انگریزی)\b", text):
        return "en"
    if re.search("اردو|[ٹڈڑںےگپچک]|میں|مجھے|آپ|ہے|واپس|ملاقات|urdu|mujhe|karo|salam", text):
        return "ur"
    if re.search("[\u0600-\u06ff]", text):
        return "ar"
    if re.search("[\u0900-\u097f]", text):
        return "hi"
    for key, pattern in [("de","deutsch|guten tag|termin|rückruf|mitarbeiter|bitte|kurs"),
                         ("fr","français|bonjour|rappel|conseiller|rendez-vous|humain"),
                         ("es","español|hola|cita|llámame|persona|llamar"),
                         ("en",r"\b(hi|hello|please|i|my|appointment|book|callback|call|person|human|course|order|help)\b")]:
        if re.search(pattern, text):
            return key
    return acoustic if acoustic in MESSAGES else previous


def profile(key):
    if key not in BRANDS:
        raise ValueError("Unrecognised business")
    return DESKS.get(key, ("Professional intake", BRANDS[key]+" team", "(?!)", "", "request-f"))


def route(key, text, previous="en", acoustic=None):
    _, team, topic, answer, _ = profile(key)
    if previous not in MESSAGES or not isinstance(text,str) or not 0 < len(text.strip()) <= 350:
        raise ValueError("Use one short test sentence")
    t = text.strip().casefold()
    lang = detect(t, previous, acoustic)
    messages = MESSAGES[lang]
    def result(kind, reply):
        return dict(language=lang, kind=kind, reply=reply, team=team)
    if re.search(RISK,t):
        return result("urgent", messages[0])
    if re.search(PRIVATE+"|"+CHANGE+"|"+TERMS["staff"],t):
        return result("staff",messages[0])
    hits = [k for k,p in TERMS.items() if re.search(p,t)]
    if len(hits)>1:
        return result("staff",messages[0])
    if hits:
        return result(hits[0],messages[1 if hits[0]=="callback" else 2])
    if key=="motoresq" and lang=="en":
        for question, response in FAQ:
            if question.casefold().rstrip("?.")==t.rstrip("?."):
                return result("answer",response)
    if re.search(topic,t):
        if lang=="en":
            return result("answer",answer)
        if lang=="ur" and key in UR:
            return result("answer",UR[key])
        if key=="traindirekt" and lang=="de":
            return result("answer","Für welchen Kurs interessieren Sie sich? Die Förderung muss geprüft werden.")
    return result("review",messages[3])


def connect(path):
    db=sqlite3.connect(path)
    db.row_factory=sqlite3.Row
    db.executescript("""
    CREATE TABLE IF NOT EXISTS tickets(
      brand TEXT, request TEXT, kind TEXT, language TEXT, team TEXT, preference TEXT,
      status TEXT DEFAULT 'pending', created TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(brand,request));
    CREATE TABLE IF NOT EXISTS preferences(
      brand TEXT PRIMARY KEY, tone TEXT, lang TEXT, greeting TEXT);
    CREATE TABLE IF NOT EXISTS decisions(
      brand TEXT, fingerprint TEXT, channel TEXT, verdict TEXT, reviewer TEXT,
      created TEXT DEFAULT CURRENT_TIMESTAMP);
    """)
    return db


def intake(db,key,data):
    r=route(key,data["text"],data.get("language","en"),data.get("acoustic"))
    if r["kind"]=="answer":
        return r
    token=str(uuid.UUID(data["request"]))
    pref=data.get("preference","unspecified")
    if pref not in ["morning","afternoon","evening","unspecified"]:
        raise ValueError("Invalid preference")
    if r["kind"] not in ("appointment","callback"):
        pref="unspecified"
    record=(key, token, r["kind"],r["language"],r["team"],pref)
    with db:
        db.execute("INSERT OR IGNORE INTO tickets(brand,request,kind,language,team,preference) VALUES(?,?,?,?,?,?)",record)
        row=db.execute("SELECT * FROM tickets WHERE brand=? AND request=?",record[:2]).fetchone()
        if tuple(row)[:6]!=record:
            raise ValueError("Conflicting request")
    return {**r,"request":token}


def advance(db,key,request,action):
    profile(key)
    old={"claimed":"pending","closed":"claimed"}[action]
    with db:
        if not db.execute("UPDATE tickets SET status=? WHERE brand=? AND request=? AND status=?",
                          (action,key,request,old)).rowcount:
            raise ValueError("Already handled or unavailable")
