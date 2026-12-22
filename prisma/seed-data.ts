/** Dane słownikowe i szablony planów dla seeda (fikcyjne, demonstracyjne – nie są obietnicą rezultatów). */

export const SPRZET = ["Sztanga", "Hantle", "Maszyna", "Wyciąg", "Masa ciała", "Kettlebell"];

export const GRUPY: { nazwa: string; miesnie: string[] }[] = [
  { nazwa: "Klatka", miesnie: ["Piersiowe"] },
  { nazwa: "Plecy", miesnie: ["Najszerszy grzbietu", "Czworoboczny", "Prostowniki grzbietu"] },
  { nazwa: "Nogi", miesnie: ["Czworogłowe ud", "Dwugłowe ud", "Pośladkowe", "Łydki"] },
  { nazwa: "Barki", miesnie: ["Przedni akton barku", "Boczny akton barku", "Tylny akton barku"] },
  { nazwa: "Ramiona", miesnie: ["Biceps", "Triceps", "Przedramiona"] },
  { nazwa: "Brzuch", miesnie: ["Mięśnie proste brzucha", "Mięśnie skośne brzucha"] },
];

type Typ = "ciezar_powtorzenia" | "powtorzenia" | "czas";
type Tryb = "calkowity" | "para" | "masa_ciala";
type Poziom = "poczatkujacy" | "sredni" | "zaawansowany";

export interface ExerciseSeed {
  slug: string;
  nazwa: string;
  sprzet: string;
  poziom: Poziom;
  typ: Typ;
  tryb: Tryb;
  jednostronne?: boolean;
  grupa: string;
  glowne: string[];
  pomocnicze: string[];
  technika: string[];
}

export const CWICZENIA: ExerciseSeed[] = [
  {
    slug: "przysiad-ze-sztanga", nazwa: "Przysiad ze sztangą", sprzet: "Sztanga", poziom: "sredni", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Nogi",
    glowne: ["Czworogłowe ud"], pomocnicze: ["Pośladkowe", "Prostowniki grzbietu"],
    technika: ["Sztanga na górnej części czworobocznego, stopy na szerokość barków.", "Zejdź biodrami w dół i w tył, kolana prowadź nad palcami.", "Zejdź co najmniej do równoległej i wstań, utrzymując napięty tułów."],
  },
  {
    slug: "martwy-ciag-klasyczny", nazwa: "Martwy ciąg klasyczny", sprzet: "Sztanga", poziom: "zaawansowany", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Plecy",
    glowne: ["Prostowniki grzbietu"], pomocnicze: ["Pośladkowe", "Dwugłowe ud", "Czworoboczny"],
    technika: ["Sztanga nad śródstopiem, chwyt tuż za kolanami.", "Napnij plecy i „odepchnij” podłogę nogami.", "Zablokuj biodra na górze, opuszczaj kontrolowanie."],
  },
  {
    slug: "wyciskanie-sztangi-lezac", nazwa: "Wyciskanie sztangi leżąc", sprzet: "Sztanga", poziom: "sredni", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Klatka",
    glowne: ["Piersiowe"], pomocnicze: ["Triceps", "Przedni akton barku"],
    technika: ["Łopatki ściągnięte, stopy stabilnie na podłodze.", "Opuść sztangę do dolnej części mostka.", "Wypchnij w górę i lekko w stronę twarzy."],
  },
  {
    slug: "wyciskanie-hantli-na-skosie", nazwa: "Wyciskanie hantli na skosie", sprzet: "Hantle", poziom: "sredni", typ: "ciezar_powtorzenia", tryb: "para", grupa: "Klatka",
    glowne: ["Piersiowe"], pomocnicze: ["Przedni akton barku", "Triceps"],
    technika: ["Ławka ustawiona pod kątem 30–45°.", "Opuść hantle do boków klatki, łokcie lekko pod tułowiem.", "Wyciśnij hantle nad barki."],
  },
  {
    slug: "wioslowanie-sztanga-w-opadzie", nazwa: "Wiosłowanie sztangą w opadzie", sprzet: "Sztanga", poziom: "sredni", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Plecy",
    glowne: ["Najszerszy grzbietu"], pomocnicze: ["Czworoboczny", "Biceps", "Tylny akton barku"],
    technika: ["Pochyl tułów do ok. 45°, plecy proste.", "Przyciągnij sztangę do dolnej części brzucha.", "Opuść kontrolowanie, bez szarpania tułowiem."],
  },
  {
    slug: "podciaganie-nachwytem", nazwa: "Podciąganie nachwytem", sprzet: "Masa ciała", poziom: "sredni", typ: "powtorzenia", tryb: "masa_ciala", grupa: "Plecy",
    glowne: ["Najszerszy grzbietu"], pomocnicze: ["Biceps", "Czworoboczny"],
    technika: ["Chwyt nachwytem nieco szerzej niż barki.", "Ściągnij łopatki i podciągnij brodę nad drążek.", "Opuść się do pełnego wyprostu ramion."],
  },
  {
    slug: "wyciskanie-zolnierskie", nazwa: "Wyciskanie żołnierskie", sprzet: "Sztanga", poziom: "sredni", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Barki",
    glowne: ["Przedni akton barku"], pomocnicze: ["Triceps", "Boczny akton barku"],
    technika: ["Sztanga na wysokości obojczyków, pośladki i brzuch napięte.", "Wyciśnij sztangę pionowo nad głowę.", "Na górze przesuń głowę lekko do przodu."],
  },
  {
    slug: "wznosy-bokiem-z-hantlami", nazwa: "Wznosy bokiem z hantlami", sprzet: "Hantle", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "para", grupa: "Barki",
    glowne: ["Boczny akton barku"], pomocnicze: ["Czworoboczny"],
    technika: ["Lekko ugięte łokcie, tułów stabilny.", "Unieś hantle bokiem do wysokości barków.", "Opuść powoli, bez bujania."],
  },
  {
    slug: "uginanie-ramion-ze-sztanga", nazwa: "Uginanie ramion ze sztangą", sprzet: "Sztanga", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Ramiona",
    glowne: ["Biceps"], pomocnicze: ["Przedramiona"],
    technika: ["Łokcie przy tułowiu.", "Ugnij ramiona bez odchylania tułowia.", "Opuść do pełnego wyprostu."],
  },
  {
    slug: "prostowanie-ramion-na-wyciagu", nazwa: "Prostowanie ramion na wyciągu", sprzet: "Wyciąg", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Ramiona",
    glowne: ["Triceps"], pomocnicze: [],
    technika: ["Łokcie przy tułowiu, lekko pochylony tułów.", "Wyprostuj ramiona do pełnego zablokowania.", "Wróć powoli do kąta prostego."],
  },
  {
    slug: "wykroki-z-hantlami", nazwa: "Wykroki z hantlami", sprzet: "Hantle", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "para", jednostronne: true, grupa: "Nogi",
    glowne: ["Czworogłowe ud"], pomocnicze: ["Pośladkowe", "Dwugłowe ud"],
    technika: ["Hantle w dłoniach, krok do przodu.", "Opuść tylne kolano nad podłogę.", "Wróć dynamicznie i zmień nogę – powtórzenia liczone na stronę."],
  },
  {
    slug: "prasa-do-nog", nazwa: "Prasa do nóg", sprzet: "Maszyna", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Nogi",
    glowne: ["Czworogłowe ud"], pomocnicze: ["Pośladkowe"],
    technika: ["Stopy na szerokość bioder na środku platformy.", "Opuść platformę do kąta ok. 90° w kolanach.", "Wypchnij bez blokowania kolan."],
  },
  {
    slug: "hip-thrust-ze-sztanga", nazwa: "Hip thrust ze sztangą", sprzet: "Sztanga", poziom: "sredni", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Nogi",
    glowne: ["Pośladkowe"], pomocnicze: ["Dwugłowe ud"],
    technika: ["Łopatki oparte o ławkę, sztanga na biodrach.", "Wypchnij biodra do linii prostej z tułowiem.", "Zatrzymaj na górze i opuść kontrolowanie."],
  },
  {
    slug: "plank", nazwa: "Plank", sprzet: "Masa ciała", poziom: "poczatkujacy", typ: "czas", tryb: "masa_ciala", grupa: "Brzuch",
    glowne: ["Mięśnie proste brzucha"], pomocnicze: ["Mięśnie skośne brzucha"],
    technika: ["Podpór na przedramionach, łokcie pod barkami.", "Ciało w jednej linii, pośladki napięte.", "Oddychaj spokojnie i utrzymaj pozycję."],
  },
  {
    slug: "martwy-ciag-rumunski", nazwa: "Martwy ciąg rumuński", sprzet: "Sztanga", poziom: "sredni", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Nogi",
    glowne: ["Dwugłowe ud"], pomocnicze: ["Pośladkowe", "Prostowniki grzbietu"],
    technika: ["Kolana lekko ugięte, sztanga blisko nóg.", "Cofaj biodra, aż poczujesz rozciąganie z tyłu ud.", "Wróć do wyprostu, napinając pośladki."],
  },
  {
    slug: "pompki", nazwa: "Pompki", sprzet: "Masa ciała", poziom: "poczatkujacy", typ: "powtorzenia", tryb: "masa_ciala", grupa: "Klatka",
    glowne: ["Piersiowe"], pomocnicze: ["Triceps", "Przedni akton barku"],
    technika: ["Dłonie nieco szerzej niż barki, ciało w linii.", "Opuść klatkę tuż nad podłogę.", "Wypchnij się do wyprostu ramion."],
  },
  {
    slug: "wioslowanie-hantlem-jednoracz", nazwa: "Wiosłowanie hantlem jednorącz", sprzet: "Hantle", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "calkowity", jednostronne: true, grupa: "Plecy",
    glowne: ["Najszerszy grzbietu"], pomocnicze: ["Biceps", "Tylny akton barku"],
    technika: ["Kolano i dłoń oparte o ławkę.", "Przyciągnij hantel do biodra.", "Opuść kontrolowanie – powtórzenia na stronę."],
  },
  {
    slug: "uginanie-ramion-z-hantlami", nazwa: "Uginanie ramion z hantlami", sprzet: "Hantle", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "para", grupa: "Ramiona",
    glowne: ["Biceps"], pomocnicze: ["Przedramiona"],
    technika: ["Hantle wzdłuż tułowia, chwyt neutralny lub podchwyt.", "Ugnij ramiona, łokcie nieruchome.", "Opuść powoli."],
  },
  {
    slug: "martwy-ciag-rumunski-z-hantlami", nazwa: "Martwy ciąg rumuński z hantlami", sprzet: "Hantle", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "para", grupa: "Nogi",
    glowne: ["Dwugłowe ud"], pomocnicze: ["Pośladkowe"],
    technika: ["Hantle przed udami, kolana lekko ugięte.", "Cofaj biodra, prowadząc hantle wzdłuż nóg.", "Wróć do wyprostu."],
  },
  {
    slug: "przysiad-goblet", nazwa: "Przysiad goblet", sprzet: "Hantle", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Nogi",
    glowne: ["Czworogłowe ud"], pomocnicze: ["Pośladkowe"],
    technika: ["Hantel trzymany pionowo przy klatce.", "Zejdź do głębokiego przysiadu, łokcie między kolanami.", "Wstań, utrzymując wyprostowane plecy."],
  },
  {
    slug: "sciaganie-drazka-wyciagu", nazwa: "Ściąganie drążka wyciągu", sprzet: "Wyciąg", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Plecy",
    glowne: ["Najszerszy grzbietu"], pomocnicze: ["Biceps"],
    technika: ["Chwyt szerszy niż barki, klatka wypchnięta.", "Ściągnij drążek do górnej części klatki.", "Wróć powoli do pełnego wyprostu."],
  },
  {
    slug: "uginanie-nog-na-maszynie", nazwa: "Uginanie nóg na maszynie", sprzet: "Maszyna", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Nogi",
    glowne: ["Dwugłowe ud"], pomocnicze: ["Łydki"],
    technika: ["Ustaw wałek nad piętami.", "Ugnij nogi do pełnego zakresu.", "Opuść powoli."],
  },
  {
    slug: "wspiecia-na-palce", nazwa: "Wspięcia na palce", sprzet: "Maszyna", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Nogi",
    glowne: ["Łydki"], pomocnicze: [],
    technika: ["Przodostopie na krawędzi podestu.", "Wspnij się maksymalnie na palce.", "Opuść pięty poniżej podestu."],
  },
];

/** Propozycje użytkowników (status oczekuje / odrzucone) – nie trafiają do katalogu. */
export const PROPOZYCJE: (ExerciseSeed & { autor: string; status: "oczekuje" | "odrzucone"; powod?: string })[] = [
  {
    slug: "wioslowanie-t-bar", nazwa: "Wiosłowanie T-bar", sprzet: "Sztanga", poziom: "sredni", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Plecy",
    glowne: ["Najszerszy grzbietu"], pomocnicze: ["Czworoboczny"], technika: ["Stań okrakiem nad gryfem.", "Przyciągnij uchwyt do klatki."], autor: "marek.w@przyklad.pl", status: "oczekuje",
  },
  {
    slug: "przysiad-bulgarski", nazwa: "Przysiad bułgarski", sprzet: "Hantle", poziom: "sredni", typ: "ciezar_powtorzenia", tryb: "para", jednostronne: true, grupa: "Nogi",
    glowne: ["Czworogłowe ud"], pomocnicze: ["Pośladkowe"], technika: ["Tylna stopa na ławce.", "Zejdź w dół na przedniej nodze."], autor: "julia.k@przyklad.pl", status: "oczekuje",
  },
  {
    slug: "face-pull-na-wyciagu", nazwa: "Face pull na wyciągu", sprzet: "Wyciąg", poziom: "poczatkujacy", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Barki",
    glowne: ["Tylny akton barku"], pomocnicze: ["Czworoboczny"], technika: ["Linka na wysokości twarzy.", "Przyciągnij do czoła, rozchylając dłonie."], autor: "ola.nowak@przyklad.pl", status: "oczekuje",
  },
  {
    slug: "super-przysiad-xl", nazwa: "Super przysiad XL", sprzet: "Maszyna", poziom: "zaawansowany", typ: "ciezar_powtorzenia", tryb: "calkowity", grupa: "Nogi",
    glowne: ["Czworogłowe ud"], pomocnicze: [], technika: ["Brak opisu."], autor: "marek.w@przyklad.pl", status: "odrzucone",
    powod: "Duplikat przysiadu ze sztangą – brak opisu techniki.",
  },
];

// ───────── Szablony planów ─────────

export interface PlanExSeed {
  slug: string;
  serie: number;
  powt?: number;
  czas?: number;
  kg?: number;
  procent?: number;
  przerwa: number;
  tygodnie?: { tydzien: number; serie?: number; powt?: number; procent?: number; kg?: number }[];
}
export interface PlanSeed {
  nazwa: string;
  opis: string;
  cel: "sila" | "hipertrofia" | "ogolna";
  poziom: Poziom;
  tygodnie: number;
  czas: number;
  krok?: number;
  status?: "opublikowany" | "szkic";
  dni: { nazwa: string; cw: PlanExSeed[] }[];
}

const e = (slug: string, serie: number, powt: number | string, przerwa: number, extra: Partial<PlanExSeed> = {}): PlanExSeed =>
  typeof powt === "string" ? { slug, serie, czas: parseInt(powt), przerwa, ...extra } : { slug, serie, powt, przerwa, ...extra };

/** Falowanie intensywności co tydzień: ciężki / średni / lekki / deload (co 4. tydzień). */
function wave(base: number, reps: number): PlanExSeed["tygodnie"] {
  const out: NonNullable<PlanExSeed["tygodnie"]> = [];
  for (let t = 1; t <= 16; t++) {
    const phase = (t - 1) % 4;
    const block = Math.floor((t - 1) / 4) * 2.5;
    if (phase === 0) out.push({ tydzien: t, procent: base + block, powt: reps });
    if (phase === 1) out.push({ tydzien: t, procent: base + 5 + block, powt: Math.max(2, reps - 2) });
    if (phase === 2) out.push({ tydzien: t, procent: base - 5 + block, powt: reps + 2 });
    if (phase === 3) out.push({ tydzien: t, procent: 60, powt: reps, serie: 3 });
  }
  return out;
}

export const SZABLONY: PlanSeed[] = [
  {
    nazwa: "FBW dla początkujących", opis: "Całe ciało na każdym treningu. Nauka podstawowych wzorców ruchowych.", cel: "ogolna", poziom: "poczatkujacy", tygodnie: 8, czas: 50, krok: 2.5,
    dni: [
      { nazwa: "Dzień A", cw: [e("przysiad-ze-sztanga", 3, 8, 120), e("wyciskanie-sztangi-lezac", 3, 8, 120), e("wioslowanie-sztanga-w-opadzie", 3, 8, 90), e("plank", 3, "30", 60)] },
      { nazwa: "Dzień B", cw: [e("martwy-ciag-rumunski", 3, 10, 120), e("wyciskanie-zolnierskie", 3, 8, 90), e("sciaganie-drazka-wyciagu", 3, 10, 90), e("wykroki-z-hantlami", 3, 10, 90)] },
      { nazwa: "Dzień C", cw: [e("prasa-do-nog", 3, 12, 90), e("wyciskanie-hantli-na-skosie", 3, 10, 90), e("wioslowanie-hantlem-jednoracz", 3, 10, 60), e("uginanie-ramion-ze-sztanga", 2, 12, 60)] },
    ],
  },
  {
    nazwa: "Siła 5 × 5", opis: "Liniowa progresja ciężaru na podstawowych bojach. Prosty start w trening siłowy.", cel: "sila", poziom: "poczatkujacy", tygodnie: 12, czas: 60, krok: 2.5,
    dni: [
      { nazwa: "Dzień A", cw: [e("przysiad-ze-sztanga", 5, 5, 180), e("wyciskanie-sztangi-lezac", 5, 5, 180), e("wioslowanie-sztanga-w-opadzie", 5, 5, 150)] },
      { nazwa: "Dzień B", cw: [e("przysiad-ze-sztanga", 5, 5, 180), e("wyciskanie-zolnierskie", 5, 5, 150), e("martwy-ciag-klasyczny", 1, 5, 180)] },
      { nazwa: "Dzień C", cw: [e("przysiad-ze-sztanga", 5, 5, 180), e("wyciskanie-sztangi-lezac", 5, 5, 180), e("podciaganie-nachwytem", 3, 6, 120)] },
    ],
  },
  {
    nazwa: "Góra / Dół", opis: "Każda partia dwa razy w tygodniu: jeden dzień ciężki, jeden objętościowy.", cel: "hipertrofia", poziom: "sredni", tygodnie: 10, czas: 70, krok: 2.5,
    dni: [
      { nazwa: "Dzień A: Góra", cw: [e("wyciskanie-sztangi-lezac", 4, 6, 150), e("wioslowanie-sztanga-w-opadzie", 4, 8, 120), e("wyciskanie-zolnierskie", 3, 8, 120), e("uginanie-ramion-ze-sztanga", 3, 10, 90)] },
      { nazwa: "Dzień B: Dół", cw: [e("przysiad-ze-sztanga", 5, 5, 180), e("martwy-ciag-rumunski", 3, 8, 150), e("wykroki-z-hantlami", 3, 10, 90), e("prasa-do-nog", 3, 12, 90), e("plank", 3, "45", 60)] },
      { nazwa: "Dzień C: Góra", cw: [e("wyciskanie-hantli-na-skosie", 4, 10, 120), e("podciaganie-nachwytem", 4, 8, 120), e("wznosy-bokiem-z-hantlami", 4, 12, 60), e("prostowanie-ramion-na-wyciagu", 3, 12, 60)] },
      { nazwa: "Dzień D: Dół", cw: [e("martwy-ciag-klasyczny", 4, 4, 180), e("hip-thrust-ze-sztanga", 4, 10, 120), e("prasa-do-nog", 3, 15, 90), e("plank", 3, "45", 60)] },
    ],
  },
  {
    nazwa: "Push / Pull / Legs", opis: "Pchanie, ciągnięcie, nogi — dwa razy w tygodniu. Duża objętość.", cel: "hipertrofia", poziom: "sredni", tygodnie: 12, czas: 65, krok: 2.5,
    dni: [
      { nazwa: "Push A", cw: [e("wyciskanie-sztangi-lezac", 4, 6, 150), e("wyciskanie-zolnierskie", 3, 8, 120), e("wyciskanie-hantli-na-skosie", 3, 10, 90), e("prostowanie-ramion-na-wyciagu", 3, 12, 60)] },
      { nazwa: "Pull A", cw: [e("martwy-ciag-klasyczny", 3, 5, 180), e("podciaganie-nachwytem", 4, 8, 120), e("wioslowanie-sztanga-w-opadzie", 3, 8, 90), e("uginanie-ramion-ze-sztanga", 3, 10, 60)] },
      { nazwa: "Legs A", cw: [e("przysiad-ze-sztanga", 4, 6, 180), e("martwy-ciag-rumunski", 3, 10, 120), e("prasa-do-nog", 3, 12, 90), e("wspiecia-na-palce", 4, 12, 60)] },
      { nazwa: "Push B", cw: [e("wyciskanie-hantli-na-skosie", 4, 8, 120), e("wznosy-bokiem-z-hantlami", 4, 12, 60), e("pompki", 3, 15, 60), e("prostowanie-ramion-na-wyciagu", 3, 15, 60)] },
      { nazwa: "Pull B", cw: [e("sciaganie-drazka-wyciagu", 4, 10, 90), e("wioslowanie-hantlem-jednoracz", 3, 10, 90), e("uginanie-ramion-z-hantlami", 3, 12, 60), e("plank", 3, "45", 60)] },
      { nazwa: "Legs B", cw: [e("hip-thrust-ze-sztanga", 4, 10, 120), e("wykroki-z-hantlami", 3, 12, 90), e("uginanie-nog-na-maszynie", 3, 12, 60), e("wspiecia-na-palce", 3, 15, 60)] },
    ],
  },
  {
    nazwa: "Periodyzacja falowa", opis: "Zmienna intensywność w tygodniu, ciężary liczone od Twojego 1RM.", cel: "sila", poziom: "zaawansowany", tygodnie: 16, czas: 75,
    dni: [
      { nazwa: "Dzień A: Przysiad", cw: [e("przysiad-ze-sztanga", 4, 6, 180, { procent: 75, tygodnie: wave(75, 6) }), e("martwy-ciag-rumunski", 3, 8, 120), e("plank", 3, "45", 60)] },
      { nazwa: "Dzień B: Wyciskanie", cw: [e("wyciskanie-sztangi-lezac", 4, 6, 180, { procent: 75, tygodnie: wave(75, 6) }), e("wioslowanie-sztanga-w-opadzie", 4, 8, 120), e("prostowanie-ramion-na-wyciagu", 3, 12, 60)] },
      { nazwa: "Dzień C: Martwy ciąg", cw: [e("martwy-ciag-klasyczny", 4, 5, 180, { procent: 75, tygodnie: wave(75, 5) }), e("hip-thrust-ze-sztanga", 3, 10, 120), e("podciaganie-nachwytem", 3, 8, 120)] },
      { nazwa: "Dzień D: Barki", cw: [e("wyciskanie-zolnierskie", 4, 8, 150, { procent: 70, tygodnie: wave(70, 8) }), e("wznosy-bokiem-z-hantlami", 3, 12, 60), e("uginanie-ramion-ze-sztanga", 3, 10, 60)] },
    ],
  },
  {
    nazwa: "Hantle w domu", opis: "Wystarczy para hantli i ławka. Dobry plan na start lub wyjazd.", cel: "ogolna", poziom: "poczatkujacy", tygodnie: 6, czas: 40, krok: 2,
    dni: [
      { nazwa: "Dzień A", cw: [e("przysiad-goblet", 3, 12, 90), e("wyciskanie-hantli-na-skosie", 3, 10, 90), e("wioslowanie-hantlem-jednoracz", 3, 10, 60), e("plank", 3, "30", 45)] },
      { nazwa: "Dzień B", cw: [e("martwy-ciag-rumunski-z-hantlami", 3, 12, 90), e("pompki", 3, 12, 60), e("wznosy-bokiem-z-hantlami", 3, 12, 60), e("uginanie-ramion-z-hantlami", 3, 12, 60)] },
      { nazwa: "Dzień C", cw: [e("wykroki-z-hantlami", 3, 10, 90), e("wyciskanie-hantli-na-skosie", 3, 12, 90), e("wioslowanie-hantlem-jednoracz", 3, 12, 60), e("plank", 3, "45", 45)] },
    ],
  },
  {
    nazwa: "Full body 2× w tygodniu", opis: "Robocza propozycja planu dla osób z małą ilością czasu (szkic do akceptacji).", cel: "ogolna", poziom: "poczatkujacy", tygodnie: 8, czas: 55, status: "szkic",
    dni: [
      { nazwa: "Dzień A", cw: [e("przysiad-goblet", 3, 10, 90), e("pompki", 3, 10, 60), e("sciaganie-drazka-wyciagu", 3, 10, 90)] },
      { nazwa: "Dzień B", cw: [e("martwy-ciag-rumunski-z-hantlami", 3, 10, 90), e("wyciskanie-hantli-na-skosie", 3, 10, 90), e("plank", 3, "30", 45)] },
    ],
  },
];
