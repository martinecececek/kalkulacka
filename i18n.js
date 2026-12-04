'use strict';

/*
 * Czech translation for the whole site.
 * The pages are written in English; this file swaps the text for Czech when CZ is chosen.
 * - Text in the HTML and text the scripts add later is matched against the dictionary.
 * - Text with numbers in it goes through t('… {name} …', { name }) in the scripts.
 * - Elements whose text contains markup use data-i18n-html="key".
 */

const LANG_KEY = 'kalk-lang';
const LANG = (() => {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved === 'cs' || saved === 'en') return saved;
  } catch { /* storage unavailable */ }
  return /^(cs|sk)\b/i.test(navigator.language || '') ? 'cs' : 'en';
})();

const CS = {
  // Navigation & shared
  'Calculator': 'Kalkulačka',
  'Coordinates': 'Souřadnice',
  'Star map': 'Hvězdná mapa',
  'Sun': 'Slunce',
  'Clear': 'Smazat',
  'Date': 'Datum',
  'Time': 'Čas',
  'Today': 'Dnes',
  'Latitude': 'Zeměpisná šířka',
  'Longitude': 'Zeměpisná délka',
  'Zoom in': 'Přiblížit',
  'Zoom out': 'Oddálit',
  'below the horizon': 'pod obzorem',
  'Language': 'Jazyk',

  // Calculator
  'Scientific Calculator': 'Vědecká kalkulačka',
  'Move cursor left': 'Posunout kurzor doleva',
  'Move cursor right': 'Posunout kurzor doprava',
  'Previous calculation': 'Předchozí výpočet',
  'Next calculation': 'Další výpočet',
  'Angle unit': 'Jednotka úhlu',
  'Trigonometry': 'Goniometrické funkce',
  'Enter degrees/minutes/seconds, or show the result in that format': 'Zadat stupně/minuty/vteřiny nebo tak zobrazit výsledek',
  'Powers & logarithms': 'Mocniny a logaritmy',
  'Logarithm with base: logₐ(base, x)': 'Logaritmus o základu: logₐ(základ, x)',
  'More': 'Další',
  'Fraction: a⌟b': 'Zlomek: a⌟b',
  'Toggle fraction / decimal result': 'Přepnout výsledek zlomek / desetinné číslo',
  'Engineering notation (press again to shift)': 'Inženýrský zápis (dalším stiskem posunete exponent)',
  'Random number 0–1': 'Náhodné číslo 0–1',
  'Rand': 'Náh',
  'Memory': 'Paměť',
  'Store the result: press STO, then a variable': 'Uložit výsledek: stiskněte STO a pak proměnnou',
  'Add the result to M': 'Přičíst výsledek k M',
  'Subtract the result from M': 'Odečíst výsledek od M',
  'Reset all variables to 0': 'Vynulovat všechny proměnné',
  'Last result': 'Poslední výsledek',
  'mem-clear': 'Nuluj',
  'Tap a variable to use it in a calculation. To save a result, press STO and then a variable.': 'Klepnutím na proměnnou ji použijete ve výpočtu. Výsledek uložíte stiskem STO a pak proměnné.',
  'Choose a variable to store the result in.': 'Vyberte proměnnou, do které se výsledek uloží.',
  'Number pad': 'Číselná klávesnice',
  '×10 to the power': '×10 na',
  'Negative sign': 'Záporné znaménko',
  'Syntax ERROR': 'Chyba syntaxe',
  'Math ERROR': 'Matematická chyba',
  'help-keys': 'Klávesnice: číslice, <kbd>+</kbd> <kbd>-</kbd> <kbd>*</kbd> <kbd>/</kbd> <kbd>^</kbd> <kbd>(</kbd> <kbd>)</kbd>, <kbd>Enter</kbd> rovná se, <kbd>Backspace</kbd> smazat znak, <kbd>Esc</kbd> vymazat, <kbd>s</kbd> <kbd>c</kbd> <kbd>t</kbd> goniometrické funkce, <kbd>l</kbd> ln, <kbd>g</kbd> log, <kbd>r</kbd> √, <kbd>p</kbd> π, <kbd>m</kbd> jednotka úhlu, <kbd>←</kbd> <kbd>→</kbd> kurzor, <kbd>↑</kbd> <kbd>↓</kbd> historie',

  // GPS coordinates
  'GPS Coordinates': 'GPS souřadnice',
  'Fit points': 'Zobrazit body',
  'Whole Earth': 'Celá Země',
  'Angles': 'Úhly',
  '＋ Click to add': '＋ Přidat kliknutím',
  'Click the globe to add a point': 'Kliknutím na glóbus přidáte bod',
  'Great circle g, sides 90° − lat': 'Hlavní kružnice g, strany 90° − šířka',
  'Equator': 'Rovník',
  'Greenwich': 'Greenwich',
  'Drag to turn · scroll or pinch to zoom': 'Tažením otočíte · kolečkem nebo prsty přiblížíte',
  'Globe with the points, the great-circle path and the triangle with the North Pole': 'Glóbus s body, cestou po hlavní kružnici a trojúhelníkem se severním pólem',
  'Points': 'Body',
  'Example…': 'Příklad…',
  'World cities': 'Světová města',
  'Prague landmarks': 'Pražské památky',
  'Load an example': 'Načíst příklad',
  'Name': 'Název',
  'Remove': 'Odebrat',
  'Remove point': 'Odebrat bod',
  '+ Add point': '+ Přidat bod',
  'Paste a list of points': 'Vložit seznam bodů',
  'paste-help': 'Jeden bod na řádek, např. <code>50.4743964N, 14.3278153E</code>, <code>50.4743964, 14.3278153</code> nebo <code>Domov 50°28′27.8″N 14°19′40.1″E</code>. Dvojici můžete vložit i přímo do buňky tabulky.',
  'Replace points': 'Nahradit body',
  'Add to list': 'Přidat do seznamu',
  'Distance': 'Vzdálenost',
  'from': 'odkud',
  'to': 'kam',
  'Swap': 'Prohodit',
  'Swap points': 'Prohodit body',
  'Area': 'Plocha',
  'All points, joined in list order along great circles.': 'Všechny body spojené v pořadí seznamu po hlavních kružnicích.',
  'Decimal ⇄ DMS converter': 'Převod desetinné stupně ⇄ °′″',
  'Decimal degrees': 'Desetinné stupně',
  'Degrees, minutes, seconds': 'Stupně, minuty, vteřiny',
  'A negative value or S / W means south or west.': 'Záporná hodnota nebo S / W znamená jih nebo západ.',
  'How the distance is calculated': 'Jak se vzdálenost počítá',
  'Land and borders:': 'Pevnina a hranice:',
  '(public domain).': '(volné dílo).',
  'Add at least 3 points to calculate an area.': 'Pro výpočet plochy přidejte aspoň 3 body.',
  '1 row is empty or invalid and is skipped.': '1 řádek je prázdný nebo neplatný a přeskočí se.',
  '{n} rows are empty or invalid and are skipped.': 'Prázdné nebo neplatné řádky ({n}) se přeskočí.',
  'Perimeter': 'Obvod',
  'Centroid': 'Těžiště',
  'Order': 'Pořadí',
  'counter-clockwise': 'proti směru hodinových ručiček',
  'clockwise': 'po směru hodinových ručiček',
  'The edges cross each other, so this area is not meaningful. Reorder the points so they go around the shape.': 'Hrany se navzájem kříží, takže plocha nedává smysl. Seřaďte body tak, aby obcházely obrazec.',
  'Point': 'Bod',
  'Add at least 2 points.': 'Přidejte aspoň 2 body.',
  'Choose two different points.': 'Vyberte dva různé body.',
  'Great-circle distance': 'Vzdálenost po hlavní kružnici',
  'Central angle g': 'Středový úhel g',
  'Initial bearing': 'Počáteční azimut',
  'Final bearing': 'Koncový azimut',
  'Midpoint': 'Střed',
  'Rhumb line': 'Loxodroma',
  'constant bearing {b}': 'stálý azimut {b}',
  'Add at least two points and pick P₁ and P₂ under "Distance" to see how the distance is calculated.': 'Přidejte aspoň dva body a v části „Vzdálenost“ vyberte P₁ a P₂ – uvidíte, jak se vzdálenost počítá.',
  'Sides from the North Pole (colatitudes)': 'Strany od severního pólu (doplňky do 90°)',
  'Angle at the North Pole': 'Úhel u severního pólu',
  'Spherical law of cosines (the side opposite the pole)': 'Sférická kosinová věta (strana naproti pólu)',
  'Central angle between the points': 'Středový úhel mezi body',
  'Angles of the triangle at the points (bearings)': 'Úhly trojúhelníku u bodů (azimuty)',
  'start at P₁: ': 'výchozí v P₁: ',
  'arrive at P₂: ': 'příchozí v P₂: ',
  'R is the mean Earth radius. For very short distances arccos loses precision, so g is computed with the equivalent vector (haversine-type) formula. The Earth is treated as a sphere; on the real ellipsoid distances differ by up to about 0.5 %.': 'R je střední poloměr Země. U velmi krátkých vzdáleností ztrácí arccos přesnost, proto se g počítá rovnocenným vektorovým vzorcem (typu haversine). Země je brána jako koule; na skutečném elipsoidu se vzdálenosti liší až asi o 0,5 %.',
  'North Pole (lat = 90°)': 'Severní pól (šířka = 90°)',
  'North Pole': 'Severní pól',
  'great-circle distance g = {d}': 'vzdálenost po hlavní kružnici g = {d}',
  'Remove all points?': 'Odebrat všechny body?',
  'No points found. Use one point per line, e.g. "Home 50.4743964N, 14.3278153E".': 'Nenašly se žádné body. Zadejte jeden bod na řádek, např. „Domov 50.4743964N, 14.3278153E“.',
  'N': 'S', 'NE': 'SV', 'E': 'V', 'SE': 'JV', 'S': 'J', 'SW': 'JZ', 'W': 'Z', 'NW': 'SZ',

  // Star map
  'Rotating Star Map': 'Otočná mapa hvězdné oblohy',
  'Sky window': 'Okno oblohy',
  'Whole map': 'Celá mapa',
  'Rotating star map. Drag to turn the star disc.': 'Otočná mapa hvězdné oblohy. Tažením otočíte hvězdný kotouč.',
  'Drag to turn the star disc · scroll or double-click to zoom · Shift + drag to move the view · hover a star for details.': 'Tažením otočíte hvězdný kotouč · kolečkem nebo dvojklikem přiblížíte · Shift + tažení posune pohled · najetím na hvězdu zobrazíte podrobnosti.',
  'Drag with one finger to turn the disc · pinch to zoom and move · tap a star for details.': 'Jedním prstem otočíte kotouč · dvěma prsty přiblížíte a posunete · klepnutím na hvězdu zobrazíte podrobnosti.',
  'Hold the map above your head with the direction you are facing at the bottom.': 'Držte mapu nad hlavou tak, aby světová strana, ke které jste otočeni, byla dole.',
  'Date & time': 'Datum a čas',
  'Now': 'Teď',
  '▶ Play': '▶ Start',
  '❚❚ Pause': '❚❚ Stop',
  'Location': 'Poloha',
  'Place': 'Místo',
  'Custom': 'Vlastní',
  'Vienna': 'Vídeň',
  'Berlin': 'Berlín',
  'London': 'Londýn',
  'Use my location': 'Použít moji polohu',
  'Show': 'Zobrazit',
  'Constellation lines': 'Čáry souhvězdí',
  'Constellation names': 'Názvy souhvězdí',
  'Star names': 'Názvy hvězd',
  'Milky Way': 'Mléčná dráha',
  'Messier objects': 'Messierovy objekty',
  'Grid & ecliptic': 'Síť a ekliptika',
  'See-through cover': 'Průhledný kryt',
  'Faintest stars:': 'Nejslabší hvězdy:',
  'magnitude {m}': 'magnituda {m}',
  'Sky labels': 'Popisky oblohy',
  'Your browser does not support location.': 'Váš prohlížeč nepodporuje zjištění polohy.',
  'Finding your location…': 'Zjišťuji polohu…',
  'Location set.': 'Poloha nastavena.',
  'Could not get your location. Type it in or pick a place.': 'Polohu se nepodařilo zjistit. Zadejte ji nebo vyberte místo.',
  'Local time': 'Místní čas',
  'Sidereal time': 'Hvězdný čas',
  'Sun altitude': 'Výška Slunce',
  'Sky': 'Obloha',
  'day': 'den',
  'civil twilight': 'občanský soumrak',
  'nautical twilight': 'nautický soumrak',
  'astronomical twilight': 'astronomický soumrak',
  'night': 'noc',
  'Star': 'Hvězda',
  'altitude {alt}° · {dir} ({az}°)': 'výška {alt}° · {dir} ({az}°)',
  'Star data: Hipparcos catalogue via': 'Data hvězd: katalog Hipparcos z projektu',
  'by Olaf Frohn (BSD-3-Clause).': 'od Olafa Frohna (BSD-3-Clause).',
  'galaxy': 'galaxie',
  'spiral galaxy': 'spirální galaxie',
  'lenticular galaxy': 'čočková galaxie',
  'dwarf spheroidal galaxy': 'trpasličí sféroidální galaxie',
  'irregular galaxy': 'nepravidelná galaxie',
  'elliptical galaxy': 'eliptická galaxie',
  'open cluster': 'otevřená hvězdokupa',
  'globular cluster': 'kulová hvězdokupa',
  'emission nebula': 'emisní mlhovina',
  'bright nebula': 'jasná mlhovina',
  'star-forming region': 'oblast tvorby hvězd',
  'reflection nebula': 'reflexní mlhovina',
  'planetary nebula': 'planetární mlhovina',
  'supernova remnant': 'pozůstatek supernovy',
  'dark nebula': 'temná mlhovina',
  'star cloud': 'hvězdné mračno',
  'double star': 'dvojhvězda',
  'asterism': 'asterismus',

  // Island map
  'Island': 'Ostrov',
  'Island Map': 'Mapa ostrova',
  'Seed': 'Semínko',
  'Random seed': 'Náhodné semínko',
  'Highest point': 'Nejvyšší bod',
  'Island size': 'Velikost ostrova',
  'Coastline detail': 'Členitost pobřeží',
  'Ruggedness': 'Členitost terénu',
  'Lowland side': 'Strana nížiny',
  'Random': 'Náhodně',
  'North': 'Sever',
  'North-east': 'Severovýchod',
  'East': 'Východ',
  'South-east': 'Jihovýchod',
  'South': 'Jih',
  'South-west': 'Jihozápad',
  'West': 'Západ',
  'North-west': 'Severozápad',
  'Lakes': 'Jezera',
  'Generate island': 'Vytvořit ostrov',
  'Generating replaces the terrain, vegetation, settlements, roads and automatic names. Undo (Ctrl+Z) brings the old island back.': 'Nový ostrov nahradí terén, porost, sídla, cesty a automatické názvy. Zpět (Ctrl+Z) vrátí původní ostrov.',
  'Shape': 'Tvar',
  'Round': 'Kulatý',
  'Long, bent': 'Protáhlý, zahnutý',
  'Two or three lobes': 'Dva nebo tři laloky',
  'Crescent with a big bay': 'Půlměsíc s velkým zálivem',
  'Branched, peninsulas': 'Větvený, poloostrovy',
  'Settlements': 'Sídla',
  'none': 'žádná',
  'New settlements and roads': 'Nová sídla a cesty',
  'Selected': 'Vybraný prvek',
  'Nothing selected. Use the Select tool and click a name, symbol, road or building.': 'Nic není vybráno. Nástrojem Vybrat klikněte na název, značku, cestu nebo budovu.',
  'Water and relief': 'Vodstvo a výškopis',
  'River density': 'Hustota vodních toků',
  'Valley cut': 'Zaříznutí údolí',
  'Contour interval': 'Interval vrstevnic',
  'Automatic': 'Automaticky',
  'Index contour every': 'Zdůrazněná vrstevnice každá',
  'Contour numbers': 'Kóty vrstevnic',
  'Spot heights': 'Výškové body',
  'Re-place contour numbers': 'Znovu rozmístit kóty vrstevnic',
  'Re-place spot heights': 'Znovu rozmístit výškové body',
  'Regrow vegetation': 'Znovu vytvořit porost',
  'Auto names': 'Automatické názvy',
  'Map sheet': 'Mapový list',
  'Island name': 'Název ostrova',
  'New name': 'Nový název',
  'Central meridian n': 'Střední poledník n',
  'Map text': 'Jazyk mapy',
  'Author': 'Autor',
  'Name Surname': 'Jméno Příjmení',
  'Note under the author': 'Poznámka pod autorem',
  'Course, school, year': 'Předmět, škola, rok',
  'zone': 'pás',
  'Layers': 'Vrstvy',
  'Vegetation': 'Porost',
  'Contours': 'Vrstevnice',
  'Water': 'Vodstvo',
  'Grid': 'Síť',
  'Roads and lines': 'Komunikace a vedení',
  'Buildings and symbols': 'Budovy a značky',
  'Names': 'Názvy',
  'Name halos': 'Bílé lemy názvů',
  'Frame, legend, title': 'Rám, legenda, název',
  'Assignment check': 'Kontrola zadání',
  'Island covers at least half of the map field': 'Ostrov zabírá aspoň polovinu mapového pole',
  'Island roughly in the middle': 'Ostrov přibližně uprostřed',
  'Highest point 600–1000 m': 'Nejvyšší bod 600–1000 m',
  '15–20 contour levels': '15–20 vrstevnic',
  '15–20 contour numbers': '15–20 kót vrstevnic',
  '5–10 spot heights with names': '5–10 výškových bodů se jmény',
  'Rivers and standing water': 'Vodní toky a stojaté vody',
  'lakes': 'jezer',
  '1–5 settlements (town/village names)': '1–5 sídel (názvy měst/obcí)',
  'At least one harbour': 'Aspoň jeden přístav',
  'Roads connect the settlements': 'Komunikace spojují sídla',
  'Buildings (ground plans)': 'Budovy (půdorysy)',
  'Sea and rivers are named': 'Moře a toky mají jména',
  'Bays, capes or lakes are named': 'Zálivy, mysy či jezera mají jména',
  'Author filled in': 'Vyplněný autor',
  'File': 'Soubor',
  'Export SVG': 'Export SVG',
  'Export PNG 300 dpi': 'Export PNG 300 dpi',
  'Print A3': 'Tisk A3',
  'Save project': 'Uložit projekt',
  'Open project': 'Otevřít projekt',
  'Your work is also kept in this browser automatically.': 'Práce se navíc automaticky ukládá v tomto prohlížeči.',
  'This file is not an island project.': 'Tento soubor není projekt ostrova.',
  'Rendering PNG…': 'Vytvářím PNG…',
  'PNG export failed. Use Export SVG instead.': 'Export PNG se nepodařil. Použijte Export SVG.',
  'Tools': 'Nástroje',
  'Undo (Ctrl+Z)': 'Zpět (Ctrl+Z)',
  'Redo (Ctrl+Y)': 'Znovu (Ctrl+Y)',
  'Map': 'Mapa',
  'Sheet': 'List',
  'Zoom to the map field': 'Přiblížit mapové pole',
  'Show the whole sheet': 'Zobrazit celý list',
  'Select': 'Vybrat',
  'Pan': 'Posun',
  'Push': 'Posunout',
  'Raise': 'Zvednout',
  'Lower': 'Snížit',
  'Smooth': 'Vyhladit',
  'Flatten': 'Zarovnat',
  'Spot height': 'Výškový bod',
  'Contour number': 'Kóta vrstevnice',
  'Symbol': 'Značka',
  'Building': 'Budova',
  'Road / line': 'Cesta / vedení',
  'Select and move names, symbols, roads and buildings. Drag an empty spot to pan.': 'Vybírejte a přesouvejte názvy, značky, cesty a budovy. Tažením prázdného místa posunete pohled.',
  'Drag to move the view. Also: middle mouse button or hold Space.': 'Tažením posunete pohled. Také prostředním tlačítkem myši nebo s mezerníkem.',
  'Drag contours along with the mouse.': 'Táhněte vrstevnice myší.',
  'Hold to raise the terrain (adds land in the sea).': 'Držením zvednete terén (v moři přidá souš).',
  'Hold to lower the terrain. A closed hollow fills with a lake.': 'Držením snížíte terén. Uzavřená prohlubeň se zaplní jezerem.',
  'Smooth out bumps and wiggly contours.': 'Vyhladí hrbolky a zubaté vrstevnice.',
  'Level the terrain to the height where the stroke starts.': 'Zarovná terén na výšku místa, kde tah začíná.',
  'Paint vegetation.': 'Malování porostu.',
  'Click to add a name. Pick the kind of name first: each kind has its own fixed font, size and colour.': 'Kliknutím přidáte název. Nejdřív zvolte druh názvu: každý druh má pevné písmo, velikost a barvu.',
  'Click to add a spot height. It snaps to the summit nearby.': 'Kliknutím přidáte výškový bod. Přichytí se k blízkému vrcholu.',
  'Click on a contour to add its number.': 'Kliknutím na vrstevnici přidáte její kótu.',
  'Click to place a symbol.': 'Kliknutím umístíte značku.',
  'Click to drop a small building, or drag for a bigger one.': 'Kliknutím přidáte malou budovu, tažením větší.',
  'Click points, double-click or Enter to finish, Esc to cancel.': 'Klikejte body, dvojklik nebo Enter ukončí, Esc zruší.',
  'Click corner points, click the first point, double-click or Enter to close.': 'Klikejte rohy, uzavřete kliknutím na první bod, dvojklikem nebo Enterem.',
  'Click closer to a contour line.': 'Klikněte blíž k vrstevnici.',
  'Size': 'Velikost',
  'Strength': 'Síla',
  'Paint': 'Barva',
  'Kind': 'Druh',
  'Type': 'Typ',
  'Text': 'Text',
  'Rotation': 'Otočení',
  'Label position': 'Umístění popisu',
  'Right': 'Vpravo',
  'Left': 'Vlevo',
  'Above': 'Nad',
  'Below': 'Pod',
  'Width (mm)': 'Šířka (mm)',
  'Depth (mm)': 'Hloubka (mm)',
  'Duplicate': 'Duplikovat',
  'Delete': 'Smazat',
  'Straight text': 'Rovný text',
  'Smooth curve': 'Plynulá křivka',
  'Font, size and colour come from the kind of name, so every name of one kind looks the same.': 'Písmo, velikost a barva jsou dané druhem názvu, takže všechny názvy jednoho druhu vypadají stejně.',
  'When you drop it, the point jumps to the highest place nearby. Hold Shift to place it exactly.': 'Po puštění bod skočí na nejvyšší místo v okolí. Se Shiftem zůstane přesně tam.',
  'Drag it along a contour. It turns so the top of the digits faces uphill.': 'Posouvejte ji po vrstevnici. Natočí se tak, aby vršky číslic mířily do kopce.',
  'Drag the points to reshape. Double-click the line to add a point, Alt+click a point to remove it.': 'Tažením bodů měníte tvar. Dvojklikem na čáru přidáte bod, Alt+klik bod odebere.',
  'Length {km} km · steepest {g} %': 'Délka {km} km · největší sklon {g} %',
  'too steep for a road, add bends': 'na silnici příliš strmé, přidejte zatáčky',
  'Area {a} km²': 'Rozloha {a} km²',
  'sea': 'moře',
  'Town': 'Město',
  'Village': 'Obec, osada',
  'Peak': 'Vrchol',
  'Mountain range': 'Pohoří, hřbet',
  'Cape, peninsula': 'Mys, poloostrov',
  'Region': 'Krajina, část území',
  'River': 'Vodní tok',
  'Lake, bay': 'Jezero, záliv',
  'Sea': 'Moře',
  'Feature note': 'Popis objektu',
  'Church': 'Kostel',
  'Chapel': 'Kaple',
  'Lighthouse': 'Maják',
  'Lookout tower': 'Rozhledna',
  'Cave': 'Jeskyně',
  'Spring': 'Pramen',
  'Waterfall': 'Vodopád',
  'Harbour': 'Přístav',
  'Monument': 'Pomník',
  'Transmitter': 'Vysílač',
  'Ruin': 'Zřícenina',
  'Hut, shelter': 'Chata, útulna',
  'Main road': 'Hlavní silnice',
  'Minor road': 'Vedlejší silnice',
  'Track': 'Zpevněná cesta',
  'Footpath': 'Pěšina',
  'Tunnel': 'Tunel',
  'Power line': 'Elektrické vedení',
  'Cableway': 'Lanovka',
  'Pier, breakwater': 'Molo, vlnolam',
  'Built-up area': 'Zastavěná plocha',
  'Sports ground': 'Hřiště',
  'Beach, sand': 'Pláž, písčina',
  'Swamp': 'Bažina',
  'Rainforest': 'Deštný prales',
  'Palm grove': 'Palmový háj',
  'Mangroves': 'Mangrovy',
  'Grassland': 'Travnatý porost',
  'Open land (no fill)': 'Bez porostu (bez barvy)',
  'Castle': 'Hrad',
  'Chateau': 'Zámek',
  'Filling station': 'Čerpací stanice',
  'Campsite': 'Tábořiště',
  'Viewpoint': 'Vyhlídka',
  'Marked trail (red)': 'Turistická trasa (červená)',
  'Marked trail (blue)': 'Turistická trasa (modrá)',
  'Marked trail (green)': 'Turistická trasa (zelená)',
  'λ = 3° + 6° · n, −30 < n < 29. The map field is 200 × 200 mm = 20 × 20 km, 10 cm = 0°05′24″.': 'λ = 3° + 6° · n, −30 < n < 29. Mapové pole má 200 × 200 mm = 20 × 20 km, 10 cm = 0°05′24″.',

  // Flashcards
  'Flashcards': 'Kartičky',
  'Load data': 'Načíst data',
  'Choose a JSON or CSV file': 'Vyberte soubor JSON nebo CSV',
  'or drop it here': 'nebo ho sem přetáhněte',
  'Paste text instead': 'Nebo vložte text',
  'Read pasted text': 'Načíst vložený text',
  'Try a sample deck': 'Vyzkoušet ukázkový balíček',
  'What data works?': 'Jaká data fungují?',
  'fc-csv': '<b>CSV</b>: jedna kartička na řádek. Sloupce oddělené čárkou, středníkem nebo tabulátorem. Řádek se záhlavím je nepovinný.',
  'fc-json': '<b>JSON</b>: seznam objektů, seznam dvojic, nebo objekt pojem → význam.',
  'A cell with an image link (.png, .jpg, .svg…) shows the picture. Line breaks are kept.': 'Buňka s odkazem na obrázek (.png, .jpg, .svg…) zobrazí obrázek. Zalomení řádků zůstane.',
  'Set up the deck': 'Nastavení balíčku',
  'Deck name': 'Název balíčku',
  'Front': 'Přední strana',
  'Back': 'Zadní strana',
  'Hint (optional)': 'Nápověda (nepovinné)',
  'First row is a header': 'První řádek je záhlaví',
  'Create flashcards': 'Vytvořit kartičky',
  'Cancel': 'Zrušit',
  'Your decks': 'Vaše balíčky',
  'No decks yet. Load a file above or try the sample deck.': 'Zatím žádné balíčky. Načtěte soubor výše nebo vyzkoušejte ukázkový balíček.',
  '← Decks': '← Balíčky',
  'Study mode': 'Způsob učení',
  'Flip': 'Otočit',
  'Typing': 'Psaní',
  'All cards': 'Všechny kartičky',
  'Shuffle': 'Zamíchat',
  'Back first': 'Nejdřív zadní strana',
  "Only cards I don't know yet": 'Jen kartičky, které ještě neumím',
  'Start again': 'Začít znovu',
  'Forget progress': 'Zapomenout pokrok',
  'Flip the card': 'Otočit kartičku',
  'Type the answer': 'Napište odpověď',
  'Check': 'Zkontrolovat',
  'Still learning': 'Ještě neumím',
  'Know it': 'Umím',
  '← Previous': '← Předchozí',
  'Space flip · 1 still learning · 2 know it · ← previous · swipe on a phone': 'Mezerník otočí · 1 ještě neumím · 2 umím · ← předchozí · na telefonu stačí přejet',
  'Round finished': 'Kolo dokončeno',
  "Repeat the cards I didn't know": 'Zopakovat kartičky, které jsem neuměl(a)',
  "Repeat the {cards} I didn't know": 'Zopakovat {cards}, které jsem neuměl(a)',
  "Repeat the card I didn't know": 'Zopakovat kartičku, kterou jsem neuměl(a)',
  'Go through all cards again': 'Projít znovu všechny kartičky',
  'Search cards': 'Hledat kartičky',
  'Card {i} of {n}': 'Kartička {i} z {n}',
  'Cartography terms': 'Kartografické pojmy',
  'Column {n}': 'Sloupec {n}',
  'Correct!': 'Správně!',
  'Correct, with a small typo.': 'Správně, jen s malým překlepem.',
  'Could not read the data.': 'Data se nepodařilo přečíst.',
  'Could not save: the browser storage is full.': 'Nelze uložit: úložiště prohlížeče je plné.',
  'Delete the deck "{name}"?': 'Smazat balíček „{name}“?',
  'Forget which cards you know in this deck?': 'Zapomenout, které kartičky v tomto balíčku umíte?',
  'Hint': 'Nápověda',
  'I was right': 'Měl(a) jsem pravdu',
  'New deck': 'Nový balíček',
  'New name for the deck': 'Nový název balíčku',
  'Next': 'Další',
  'Pasted cards': 'Vložené kartičky',
  'Press Enter for the next card.': 'Enterem přejdete na další kartičku.',
  'Rename': 'Přejmenovat',
  'Study': 'Učit se',
  'The data needs at least two columns: one for the front and one for the back.': 'Data potřebují aspoň dva sloupce: jeden pro přední a jeden pro zadní stranu.',
  'The file is empty.': 'Soubor je prázdný.',
  'This is not valid JSON.': 'Toto není platný JSON.',
  'You knew {k} of {n} cards.': 'Uměli jste {k} z {n}.',
  'You know all the cards in this deck.': 'Umíte všechny kartičky v tomto balíčku.',
  'front': 'přední strana',
  'back': 'zadní strana',
  'hint': 'nápověda',
  '{k} known': '{k} umím',
  '{k} still learning': '{k} ještě neumím',
  '{rows} more': 'a dalších: {rows}',
  '{rows} without a front or back left out': 'vynecháno bez přední nebo zadní strany: {rows}',
  '— none —': '— žádná —',
  'Question': 'Otázka',
  'Answer': 'Odpověď',
  'Known': 'Umím',
  'Learning': 'Učím se',
  'Built-in': 'Vestavěný',
  'Restore built-in decks': 'Obnovit vestavěné balíčky',
  'Excellent!': 'Výborně!',
  'Well done!': 'Dobrá práce!',
  'Getting there.': 'Už to bude.',
  'Keep practising, it will come.': 'Procvičujte dál, ono to přijde.',
  '{n} in a row': '{n} v řadě',
  'Theme (optional)': 'Téma (nepovinné)',
  'Theme for cards without one': 'Téma pro kartičky bez tématu',
  'e.g. Geology': 'např. Geologie',
  'fc-theme': 'Přidejte sloupec <b>téma</b> (téma, okruh, kategorie, theme, topic…) a můžete se učit jedno téma po druhém.',
  'Theme': 'Téma',
  'theme': 'téma',
  'All themes': 'Všechna témata',
  'No theme': 'Bez tématu',
  'Theme for all the cards shown': 'Téma pro všechny zobrazené kartičky',
  'Set theme': 'Nastavit téma',
  'Set the theme "{theme}" for {cards}?': 'Nastavit téma „{theme}“ pro: {cards}?',
  'Remove the theme from {cards}?': 'Odebrat téma z: {cards}?',
  'You know all the cards in this theme.': 'Umíte všechny kartičky v tomto tématu.',

  // Sun
  'Sun Declination': 'Deklinace Slunce',
  'Look up a date': 'Vyhledat datum',
  "The declination is the Sun's angle north or south of the celestial equator.": 'Deklinace je úhel, o který je Slunce severně nebo jižně od nebeského rovníku.',
  'sun-signs': '<b class="pos">+</b> Slunce je nad (severně od) nebeským rovníkem · <b class="neg">−</b> pod ním (jižně).',
  'Values change by a few arcminutes from year to year. Click any cell to look up that day. The noon height and day length are calculated from the table value and your latitude (day length ignores refraction, so real days are a few minutes longer).': 'Hodnoty se rok od roku liší o několik obloukových minut. Kliknutím na buňku zobrazíte daný den. Polední výška a délka dne se počítají z hodnoty v tabulce a vaší zeměpisné šířky (délka dne nezahrnuje refrakci, skutečné dny jsou o pár minut delší).',
  'Declination through the year': 'Deklinace během roku',
  'Above zero the Sun is north of the celestial equator, below zero south of it.': 'Nad nulou je Slunce severně od nebeského rovníku, pod nulou jižně od něj.',
  'Declination': 'Deklinace',
  'Noon height': 'Polední výška',
  'Day length': 'Délka dne',
  'Night length': 'Délka noci',
  'What to show': 'Co zobrazit',
  'Line chart of the Sun\'s declination for every day of the year': 'Spojnicový graf deklinace Slunce pro každý den v roce',
  'Hover to read a day, click to look it up. The table below has every value.': 'Najetím zobrazíte hodnoty dne, kliknutím ho vyhledáte. Všechny hodnoty jsou v tabulce níže.',
  'Height of the Sun at noon': 'Výška Slunce v poledne',
  'At latitude {lat}. 0° is the horizon.': 'Pro zeměpisnou šířku {lat}. 0° je obzor.',
  'Length of the day': 'Délka dne',
  'Sunrise to sunset at latitude {lat}, without refraction.': 'Od východu do západu Slunce pro šířku {lat}, bez refrakce.',
  'Tropic of Cancer +23°26′': 'Obratník Raka +23°26′',
  'Tropic of Capricorn −23°26′': 'Obratník Kozoroha −23°26′',
  'horizon': 'obzor',
  'north of the equator (+)': 'severně od rovníku (+)',
  'south of the equator (−)': 'jižně od rovníku (−)',
  'Summer solstice': 'Letní slunovrat',
  'Winter solstice': 'Zimní slunovrat',
  'Spring equinox': 'Jarní rovnodennost',
  'Autumn equinox': 'Podzimní rovnodennost',
  'Longest day': 'Nejdelší den',
  'Shortest day': 'Nejkratší den',
  'Highest': 'Nejvýše',
  'Lowest': 'Nejníže',
  'Day': 'Den',
  'No value for this date.': 'Pro toto datum není hodnota.',
  'above the celestial equator': 'nad nebeským rovníkem',
  'below the celestial equator': 'pod nebeským rovníkem',
  'on the celestial equator (equinox)': 'na nebeském rovníku (rovnodennost)',
  'Sun at noon': 'Slunce v poledne',
  '{h} in the south': '{h} na jihu',
  '{h} in the north': '{h} na severu',
  '{h} (overhead)': '{h} (v nadhlavníku)',
  '24 h (midnight sun)': '24 h (půlnoční slunce)',
  '0 h (polar night)': '0 h (polární noc)',
  'JAN': 'LED', 'FEB': 'ÚNO', 'MAR': 'BŘE', 'APR': 'DUB', 'MAY': 'KVĚ', 'JUN': 'ČVN',
  'JUL': 'ČVC', 'AUG': 'SRP', 'SEP': 'ZÁŘ', 'OCT': 'ŘÍJ', 'NOV': 'LIS', 'DEC': 'PRO',
  'Jan': 'led', 'Feb': 'úno', 'Mar': 'bře', 'Apr': 'dub', 'May': 'kvě', 'Jun': 'čvn',
  'Jul': 'čvc', 'Aug': 'srp', 'Sep': 'zář', 'Oct': 'říj', 'Nov': 'lis', 'Dec': 'pro',
};

// Translate a string; {name} placeholders are filled from vars.
function t(s, vars) {
  let out = LANG === 'cs' && Object.prototype.hasOwnProperty.call(CS, s) ? CS[s] : s;
  if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return out;
}

(() => {
  document.documentElement.lang = LANG;
  const ATTRS = ['title', 'aria-label', 'placeholder'];
  // Single letters such as compass points are only translated where a script asks for them.
  const lookup = s => {
    const k = s.trim();
    if (k.length < 2 || /^[NSEW]{1,2}$/.test(k) || !Object.prototype.hasOwnProperty.call(CS, k)) return null;
    return s.replace(k, CS[k]);
  };

  // Elements marked data-no-i18n (e.g. the island map sheet) keep their own text.
  const skip = el => !!(el && el.closest && el.closest('[data-no-i18n]'));

  function translate(root) {
    if (root.nodeType === Node.TEXT_NODE) {
      if (skip(root.parentElement)) return;
      const r = lookup(root.nodeValue);
      if (r !== null && r !== root.nodeValue) root.nodeValue = r;
      return;
    }
    if (root.nodeType !== Node.ELEMENT_NODE || skip(root)) return;
    const els = [root, ...root.querySelectorAll('*')];
    for (const el of els) {
      if (el.hasAttribute('data-no-i18n')) continue;
      if (el !== root && skip(el.parentElement)) continue;
      if (el.matches('script, style, textarea, input')) {
        if (el.matches('input, textarea') && el.placeholder) {
          const r = lookup(el.placeholder);
          if (r !== null && r !== el.placeholder) el.placeholder = r;
        }
        continue;
      }
      const key = el.getAttribute('data-i18n-html');
      if (key && CS[key]) { if (el.innerHTML !== CS[key]) el.innerHTML = CS[key]; continue; }
      for (const a of ATTRS) {
        const v = el.getAttribute(a);
        if (!v) continue;
        const r = lookup(v);
        if (r !== null && r !== v) el.setAttribute(a, r);
      }
      for (const n of el.childNodes) {
        if (n.nodeType === Node.TEXT_NODE) {
          const r = lookup(n.nodeValue);
          if (r !== null && r !== n.nodeValue) n.nodeValue = r;
        }
      }
    }
  }

  // Language switch in the page header
  function addSwitch() {
    const head = document.querySelector('.page-head');
    if (!head || head.querySelector('.lang-switch')) return;
    const box = document.createElement('div');
    box.className = 'lang-switch segmented';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', 'Language / Jazyk');
    for (const [code, text] of [['cs', 'CZ'], ['en', 'EN']]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = text;
      b.className = code === LANG ? 'active' : '';
      b.setAttribute('aria-pressed', String(code === LANG));
      b.addEventListener('click', () => {
        if (code === LANG) return;
        try { localStorage.setItem(LANG_KEY, code); } catch { /* storage unavailable */ }
        location.reload();
      });
      box.append(b);
    }
    head.append(box);
  }

  function start() {
    addSwitch();
    if (LANG !== 'cs') return;
    document.title = t(document.title);
    translate(document.body);
    new MutationObserver(list => {
      for (const m of list) {
        if (m.type === 'characterData') translate(m.target);
        else if (m.type === 'attributes') translate(m.target);
        else for (const n of m.addedNodes) translate(n);
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
