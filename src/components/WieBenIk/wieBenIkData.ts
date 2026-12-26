export interface WieBenIkCategory {
  id: string;
  name: string;
  emoji: string;
  description: string;
  names: string[];
}

export interface CustomWieBenIkEntry {
  id: string;
  name: string;
  categoryId: string;
}

export interface WieBenIkEntry {
  name: string;
  categoryId: string;
  categoryName: string;
  categoryEmoji: string;
  customId?: string;
}

const BN_NAMES = [
  'Max Verstappen',
  'Johan Cruijff',
  'André van Duin',
  'Koning Willem-Alexander',
  'Koningin Máxima',
  'Chantal Janzen',
  'Gordon',
  'Martien Meiland',
  'Femke Bol',
  'Rico Verhoeven',
  'Guus Meeuwis',
  'Anouk',
  'Memphis Depay',
  'Frans Bauer',
  'Sven Kramer',
  'Dafne Schippers',
  'Arjen Robben',
  'Vincent van Gogh',
  'Epke Zonderland',
  'Mathieu van der Poel',
  'Wendy van Dijk',
  'Virgil van Dijk',
  'Linda de Mol',
  'Joost Klein',
  'Davina Michelle',
  'Snollebollekes',
  'Jochem Myjer',
  'Suzan & Freek',
  'Najib Amhali',
  'Duncan Laurence',
  'Kaj Gorgels',
  'Lieke Martens',
  'Martin Garrix',
  'Armin van Buuren',
  'Tiësto',
  'Rembrandt van Rijn',
  'Anne Frank',
  'Ruud Gullit',
  'Marco Borsato',
  'Eva Jinek',
  'Beau van Erven Dorens',
  'Humberto Tan',
  'Gerard Joling',
  'René Froger',
  'Jan Smit',
  'Paul de Leeuw',
  'Katja Schuurman',
  'Doutzen Kroes',
  'NikkieTutorials',
  'Enzo Knol',
  'Freek Vonk',
  'Arjen Lubach',
  'Youp van ’t Hek',
  'Herman Finkers',
  'Bram Krikke',
  'Monica Geuze',
  'Kalvijn',
  'Mark Rutte',
  'Jutta Leerdam',
  'André Hazes',
];

const INTERNATIONAAL_NAMES = [
  'Beyoncé',
  'Taylor Swift',
  'Lionel Messi',
  'Barack Obama',
  'Adele',
  'Cristiano Ronaldo',
  'Albert Einstein',
  'Elon Musk',
  'Billie Eilish',
  'Ed Sheeran',
  'Lady Gaga',
  'Freddie Mercury',
  'Michael Jackson',
  'Rihanna',
  'Shakira',
  'Tom Cruise',
  'Kobe Bryant',
  'Dua Lipa',
  'Justin Bieber',
  'Usain Bolt',
  'Brad Pitt',
  'Donald Trump',
  'Nelson Mandela',
  'Martin Luther King',
  'Mahatma Gandhi',
  'Julius Caesar',
  'Napoleon Bonaparte',
  'Cleopatra',
  'Leonardo da Vinci',
  'William Shakespeare',
  'Mozart',
  'Beethoven',
  'Pablo Picasso',
  'Stephen Hawking',
  'Steve Jobs',
  'Bill Gates',
  'Mark Zuckerberg',
  'Oprah Winfrey',
  'Eminem',
  'Snoop Dogg',
  'Madonna',
  'Ariana Grande',
  'Bruno Mars',
  'Leonardo DiCaprio',
  'Johnny Depp',
  'Will Smith',
  'Dwayne Johnson',
  'Margot Robbie',
  'Roger Federer',
  'Serena Williams',
  'Lewis Hamilton',
  'Michael Jordan',
  'Zlatan Ibrahimović',
  'Kylian Mbappé',
  'Muhammad Ali',
  'Marilyn Monroe',
  'Elvis Presley',
  'Koning Charles',
  'Gordon Ramsay',
  'MrBeast',
];

const FICTIE_NAMES = [
  'Harry Potter',
  'Darth Vader',
  'James Bond',
  'Sherlock Holmes',
  'Spider-Man',
  'Batman',
  'SpongeBob SquarePants',
  'Super Mario',
  'Pikachu',
  'Mickey Mouse',
  'Donald Duck',
  'Sinterklaas',
  'Kerstman',
  'Elsa (Frozen)',
  'Shrek',
  'Homer Simpson',
  'Jack Sparrow',
  'Barbie',
  'Ken',
  'Pippi Langkous',
  'Bassie de Clown',
  'Adriaan',
  'Nijntje',
  'Suske',
  'Wiske',
  'Asterix',
  'Obelix',
  'Kuifje',
  'Gargamel',
  'Grote Smurf',
  'Winnie de Poeh',
  'Simba',
  'Buzz Lightyear',
  'Woody',
  'Yoda',
  'Gandalf',
  'Frodo',
  'Superman',
  'Wonder Woman',
  'Iron Man',
  'Hulk',
  'Thor',
  'Deadpool',
  'Joker',
  'Mario',
  'Luigi',
  'Sonic',
  'Pac-Man',
  'Lara Croft',
  'Minion',
  'Olaf',
  'Dora the Explorer',
  'Peppa Pig',
  'Roodkapje',
  'Assepoester',
  'Sneeuwwitje',
  'Peter Pan',
  'Kapitein Haak',
  'Pinokkio',
  'Dracula',
];

const DIEREN_NAMES = [
  'Olifant',
  'Giraffe',
  'Pinguïn',
  'Kangoeroe',
  'Krokodil',
  'Dolfijn',
  'Egel',
  'Flamingo',
  'Luiaard',
  'Kameel',
  'Octopus',
  'Papegaai',
  'Nijlpaard',
  'Zeehond',
  'Vleermuis',
  'Stokstaartje',
  'Kikker',
  'Pauw',
  'Haai',
  'Koala',
  'Gorilla',
  'Zebra',
  'Neushoorn',
  'Uil',
  'Bever',
  'Lama',
  'IJsbeer',
  'Schildpad',
  'Struisvogel',
  'Panda',
  'Wolf',
  'Leeuw',
  'Tijger',
  'Kameleon',
  'Alpaca',
  'Walvis',
  'Adelaar',
  'Eekhoorn',
  'Wasbeer',
  'Hond',
];

export const WIE_BEN_IK_CATEGORIES: WieBenIkCategory[] = [
  {
    id: 'bn',
    name: 'Nederlanders',
    emoji: '🇳🇱',
    description: 'BN’ers, sporters, artiesten & iconen',
    names: BN_NAMES,
  },
  {
    id: 'internationaal',
    name: 'Wereldsterren',
    emoji: '🌍',
    description: 'Beroemdheden & historische namen',
    names: INTERNATIONAAL_NAMES,
  },
  {
    id: 'fictie',
    name: 'Fictie & Helden',
    emoji: '🦸',
    description: 'Films, games, sprookjes & cartoons',
    names: FICTIE_NAMES,
  },
  {
    id: 'dieren',
    name: 'Dieren',
    emoji: '🦁',
    description: 'Herkenbare dieren om te raden',
    names: DIEREN_NAMES,
  },
];

const STORAGE_CUSTOM_KEY = 'party_channels_wie_ben_ik_custom_v1';

export function loadCustomWieBenIkEntries(): CustomWieBenIkEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_CUSTOM_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is CustomWieBenIkEntry =>
        Boolean(item && typeof item.id === 'string' && typeof item.name === 'string' && typeof item.categoryId === 'string')
    );
  } catch {
    return [];
  }
}

export function saveCustomWieBenIkEntries(entries: CustomWieBenIkEntry[]): void {
  try {
    localStorage.setItem(STORAGE_CUSTOM_KEY, JSON.stringify(entries));
  } catch {
    // Opslag niet beschikbaar
  }
}

export function addCustomWieBenIkEntry(name: string, categoryId: string): CustomWieBenIkEntry[] {
  const clean = name.trim();
  const current = loadCustomWieBenIkEntries();
  if (!clean) return current;

  const exists = current.some(c => c.name.toLowerCase() === clean.toLowerCase());
  if (exists) return current;

  const validCat = WIE_BEN_IK_CATEGORIES.some(c => c.id === categoryId) ? categoryId : 'bn';
  const next: CustomWieBenIkEntry[] = [
    {
      id: `wb-custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: clean,
      categoryId: validCat,
    },
    ...current,
  ];
  saveCustomWieBenIkEntries(next);
  return next;
}

export function removeCustomWieBenIkEntry(id: string): CustomWieBenIkEntry[] {
  const current = loadCustomWieBenIkEntries();
  const next = current.filter(c => c.id !== id);
  saveCustomWieBenIkEntries(next);
  return next;
}

export function getWieBenIkEntries(categoryIds: string[]): WieBenIkEntry[] {
  const selected = new Set(
    categoryIds.length > 0 ? categoryIds : WIE_BEN_IK_CATEGORIES.map(c => c.id)
  );
  const custom = loadCustomWieBenIkEntries();
  const catMap = new Map(WIE_BEN_IK_CATEGORIES.map(c => [c.id, c]));
  const result: WieBenIkEntry[] = [];
  const seen = new Set<string>();

  for (const item of custom) {
    if (!selected.has(item.categoryId)) continue;
    const key = item.name.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const cat = catMap.get(item.categoryId) ?? WIE_BEN_IK_CATEGORIES[0];
    result.push({
      name: item.name.trim(),
      categoryId: cat.id,
      categoryName: cat.name,
      categoryEmoji: cat.emoji,
      customId: item.id,
    });
  }

  for (const cat of WIE_BEN_IK_CATEGORIES) {
    if (!selected.has(cat.id)) continue;
    for (const rawName of cat.names) {
      const key = rawName.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push({
        name: rawName,
        categoryId: cat.id,
        categoryName: cat.name,
        categoryEmoji: cat.emoji,
      });
    }
  }

  return result;
}
