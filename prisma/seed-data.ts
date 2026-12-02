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

// ───────── Szablony planów ─────────
