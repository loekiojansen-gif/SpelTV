import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import confetti from 'canvas-confetti';
import {
  ArrowRight,
  BookOpen,
  Check,
  EyeOff,
  HelpCircle,
  Play,
  Plus,
  RotateCcw,
  Search,
  Smartphone,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { sounds } from '../../utils/audio';
import {
  shuffle,
  useGameReset,
  usePersistentState,
  useSharedPlayers,
  useWakeLock,
  vibrate,
} from '../Shared/hooks';
import { PlayerBadge, PlayerRoster, useAvatarLookup } from '../Shared/PlayerRoster';
import { ResetConfirmModal } from '../Shared/ResetConfirmModal';
import {
  CustomWieBenIkEntry,
  WIE_BEN_IK_CATEGORIES,
  WieBenIkEntry,
  addCustomWieBenIkEntry,
  getWieBenIkEntries,
  loadCustomWieBenIkEntries,
  removeCustomWieBenIkEntry,
} from './wieBenIkData';

type Phase =
  | 'setup'
  | 'turn-ready'
  | 'turn-countdown'
  | 'turn-forehead'
  | 'turn-decide'
  | 'guessed-celebration'
  | 'finished';

interface PlayerAssignment {
  name: string;
  entry: WieBenIkEntry;
  turnsTaken: number;
  guessedRank: number | null;
}

interface WieBenIkAppProps {
  isCurrentApp?: boolean;
}

const EXAMPLE_QUESTIONS = [
  'Ben ik een man of een vrouw?',
  'Ben ik Nederlands?',
  'Ben ik echt bestaand of fictief?',
  'Ben ik bekend van televisie of sport?',
  'Leef ik nog?',
  'Zit ik in de muziek- of filmwereld?',
  'Ben ik jonger dan 40 jaar?',
];

export function WieBenIkApp({ isCurrentApp = true }: WieBenIkAppProps) {
  const [sharedPlayers, setSharedPlayers] = useSharedPlayers();
  const getAvatar = useAvatarLookup(sharedPlayers.join('|'));

  const [phase, setPhase] = useState<Phase>('setup');
  const [selectedCategoryIds, setSelectedCategoryIds] = usePersistentState<string[]>(
    'party_channels_wie_ben_ik_cats_v1',
    ['bn', 'internationaal', 'fictie']
  );

  // Eigen woorden / namen
  const [customEntries, setCustomEntries] = useState<CustomWieBenIkEntry[]>(() =>
    loadCustomWieBenIkEntries()
  );
  const [showWordsModal, setShowWordsModal] = useState(false);
  const [modalCategoryFilter, setModalCategoryFilter] = useState<string>('all');
  const [wordSearch, setWordSearch] = useState('');
  const [newWordInput, setNewWordInput] = useState('');
  const [newWordCategory, setNewWordCategory] = useState<string>('bn');

  // Actieve spelstatus
  const [assignments, setAssignments] = useState<PlayerAssignment[]>([]);
  const [activePlayerIndex, setActivePlayerIndex] = useState(0);
  const [roundNumber, setRoundNumber] = useState(1);
  const [countdown, setCountdown] = useState(3);
  const [lastGuessedPlayer, setLastGuessedPlayer] = useState<PlayerAssignment | null>(null);
  const [questionHintIdx, setQuestionHintIdx] = useState(0);
  const [viewport, setViewport] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 390,
    height: typeof window !== 'undefined' ? window.innerHeight : 844,
  }));

  const [showResetConfirm, setShowResetConfirm] = useState(false);

  const stageActive = phase === 'turn-countdown' || phase === 'turn-forehead';
  const phaseRef = useRef<Phase>(phase);
  phaseRef.current = phase;

  useWakeLock(stageActive && isCurrentApp);
  useGameReset('WIE_BEN_IK', () => setShowResetConfirm(true));

  useEffect(() => {
    const handleResize = () => setViewport({ width: window.innerWidth, height: window.innerHeight });
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const availableEntries = useMemo(
    () => getWieBenIkEntries(selectedCategoryIds),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [selectedCategoryIds, customEntries]
  );

  const allEntriesForModal = useMemo(
    () => getWieBenIkEntries(WIE_BEN_IK_CATEGORIES.map(c => c.id)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [customEntries]
  );

  const filteredModalEntries = useMemo(() => {
    const q = wordSearch.trim().toLowerCase();
    return allEntriesForModal.filter(item => {
      if (modalCategoryFilter !== 'all' && item.categoryId !== modalCategoryFilter) return false;
      if (q && !item.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allEntriesForModal, modalCategoryFilter, wordSearch]);

  const activePlayers = useMemo(
    () => assignments.filter(a => a.guessedRank === null),
    [assignments]
  );

  const guessedCount = assignments.length - activePlayers.length;
  const currentAssignment = assignments[activePlayerIndex] ?? null;

  const findNextActiveIndex = (list: PlayerAssignment[], fromIndex: number): number | null => {
    if (list.length === 0) return null;
    for (let offset = 1; offset <= list.length; offset++) {
      const idx = (fromIndex + offset) % list.length;
      if (list[idx].guessedRank === null) return idx;
    }
    return null;
  };

  const nextActiveIndex = useMemo(
    () => findNextActiveIndex(assignments, activePlayerIndex),
    [assignments, activePlayerIndex]
  );
  const nextActivePlayer =
    nextActiveIndex !== null && nextActiveIndex !== activePlayerIndex
      ? assignments[nextActiveIndex]
      : null;

  const hideForeheadWord = useCallback(() => {
    if (phaseRef.current !== 'turn-forehead') return;
    sounds.playTick(520);
    vibrate(25);
    setPhase('turn-decide');
  }, []);

  // Toetsenbord-sneltoets om naam te verbergen
  useEffect(() => {
    if (phase !== 'turn-forehead' || !isCurrentApp) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter' || e.key === 'Escape') {
        e.preventDefault();
        hideForeheadWord();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [phase, isCurrentApp, hideForeheadWord]);

  // Aftellen: 3, 2, 1 -> toon geheime naam op voorhoofd
  useEffect(() => {
    if (phase !== 'turn-countdown' || !isCurrentApp) return;
    if (countdown <= 0) {
      sounds.playCountdownPip(true);
      vibrate(30);
      setPhase('turn-forehead');
      return;
    }
    sounds.playCountdownPip(false);
    const timer = window.setTimeout(() => setCountdown(prev => prev - 1), 900);
    return () => window.clearTimeout(timer);
  }, [phase, countdown, isCurrentApp]);

  const toggleCategory = (catId: string) => {
    sounds.playTick(750);
    setSelectedCategoryIds(prev => {
      const exists = prev.includes(catId);
      if (exists) {
        if (prev.length <= 1) return prev; // Minimaal 1 categorie actief
        return prev.filter(id => id !== catId);
      }
      return [...prev, catId];
    });
  };

  const canStartGame = sharedPlayers.length >= 2 && availableEntries.length >= sharedPlayers.length;

  const startGame = () => {
    if (!canStartGame) {
      sounds.playTick(320);
      return;
    }
    const pool = shuffle(availableEntries);
    const created: PlayerAssignment[] = sharedPlayers.map((name, idx) => ({
      name,
      entry: pool[idx % pool.length],
      turnsTaken: 0,
      guessedRank: null,
    }));

    setAssignments(created);
    setActivePlayerIndex(0);
    setRoundNumber(1);
    setLastGuessedPlayer(null);
    setQuestionHintIdx(0);
    setPhase('turn-ready');
    sounds.playWiiSelect();
  };

  const handleBeginTurnCountdown = () => {
    sounds.playWiiSelect();
    setCountdown(3);
    setPhase('turn-countdown');
  };

  const handlePassToNextPlayer = () => {
    if (!currentAssignment) return;
    sounds.playTick(760);
    vibrate(20);

    const updated = assignments.map((a, idx) =>
      idx === activePlayerIndex ? { ...a, turnsTaken: a.turnsTaken + 1 } : a
    );
    setAssignments(updated);

    const nextIdx = findNextActiveIndex(updated, activePlayerIndex);
    if (nextIdx === null) {
      setPhase('finished');
      return;
    }

    if (nextIdx <= activePlayerIndex) {
      setRoundNumber(prev => prev + 1);
    }
    setActivePlayerIndex(nextIdx);
    setQuestionHintIdx(prev => (prev + 1) % EXAMPLE_QUESTIONS.length);
    setPhase('turn-ready');
  };

  const handlePlayerGuessedCorrectly = () => {
    if (!currentAssignment) return;
    const nextRank = guessedCount + 1;
    const updatedPlayer: PlayerAssignment = {
      ...currentAssignment,
      turnsTaken: currentAssignment.turnsTaken + 1,
      guessedRank: nextRank,
    };

    const updatedList = assignments.map((a, idx) =>
      idx === activePlayerIndex ? updatedPlayer : a
    );
    setAssignments(updatedList);
    setLastGuessedPlayer(updatedPlayer);
    setPhase('guessed-celebration');
    sounds.playFanfare();
    vibrate([45, 35, 70]);
    confetti({ particleCount: 70, spread: 65, origin: { y: 0.6 } });
  };

  const handleContinueAfterGuess = () => {
    const nextIdx = findNextActiveIndex(assignments, activePlayerIndex);
    if (nextIdx === null) {
      sounds.playCheerFanfare();
      setPhase('finished');
      return;
    }

    if (nextIdx <= activePlayerIndex) {
      setRoundNumber(prev => prev + 1);
    }
    setActivePlayerIndex(nextIdx);
    setLastGuessedPlayer(null);
    setQuestionHintIdx(prev => (prev + 1) % EXAMPLE_QUESTIONS.length);
    setPhase('turn-ready');
    sounds.playTick(750);
  };

  const handleAddCustomWord = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newWordInput.trim();
    if (!clean) return;
    const updated = addCustomWieBenIkEntry(clean, newWordCategory);
    setCustomEntries(updated);
    setNewWordInput('');
    sounds.playTick(880);
  };

  const handleDeleteCustomWord = (id: string) => {
    const updated = removeCustomWieBenIkEntry(id);
    setCustomEntries(updated);
    sounds.playTick(480);
  };

  const handleResetConfirm = () => {
    setShowResetConfirm(false);
    setPhase('setup');
    sounds.playTick(500);
  };

  const sortedStandings = useMemo(() => {
    return [...assignments].sort((a, b) => {
      if (a.guessedRank !== null && b.guessedRank !== null) {
        return a.guessedRank - b.guessedRank;
      }
      if (a.guessedRank !== null) return -1;
      if (b.guessedRank !== null) return 1;
      return a.turnsTaken - b.turnsTaken;
    });
  }, [assignments]);

  const isPortrait = viewport.height > viewport.width;
  const stageWidth = isPortrait ? viewport.height : viewport.width;
  const stageHeight = isPortrait ? viewport.width : viewport.height;
  const currentWord = currentAssignment?.entry.name ?? '';
  const wordFontSize = Math.max(
    32,
    Math.min(stageHeight * 0.3, (stageWidth * 1.35) / Math.max(currentWord.length, 8))
  );

  return (
    <div className="max-w-2xl mx-auto px-3 sm:px-4 py-2 sm:py-3 pb-12 select-none text-slate-100">
      {/* =====================================================================
          FASE 1: INSTELLEN (SPELERS & CATEGORIEËN)
          ===================================================================== */}
      {phase === 'setup' && (
        <div className="space-y-4 animate-in fade-in">
          <PlayerRoster
            players={sharedPlayers}
            onChange={setSharedPlayers}
            min={2}
            max={16}
            theme="dark"
            title="Huidige spelers"
            hint="Min. 2 spelers aan tafel"
            accentButtonClass="bg-amber-400 hover:bg-amber-300 text-slate-950 border-amber-200"
          />

          {/* Categorieën kiezen */}
          <div className="rounded-3xl bg-slate-900/90 border border-slate-700/80 p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-white">Kies de categorieën</h3>
                <p className="text-xs font-medium text-slate-400 mt-0.5">
                  Elke speler krijgt een geheime naam uit de gekozen lijsten.
                </p>
              </div>
              <span className="text-xs font-bold text-amber-300 tabular-nums whitespace-nowrap">
                {availableEntries.length} namen
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {WIE_BEN_IK_CATEGORIES.map(cat => {
                const active = selectedCategoryIds.includes(cat.id);
                const customInCat = customEntries.filter(c => c.categoryId === cat.id).length;
                const totalInCat = cat.names.length + customInCat;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => toggleCategory(cat.id)}
                    className={`p-3 rounded-2xl border text-left flex items-center justify-between gap-2.5 cursor-pointer transition-all min-h-[56px] ${
                      active
                        ? 'bg-amber-400/15 border-amber-400 text-white shadow-sm'
                        : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:bg-slate-800/70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="text-2xl shrink-0">{cat.emoji}</span>
                      <div className="min-w-0">
                        <span className="text-sm font-black block truncate">{cat.name}</span>
                        <span className="text-[11px] font-medium text-slate-400 block truncate">
                          {cat.description} · {totalInCat}
                        </span>
                      </div>
                    </div>
                    <span
                      className={`w-6 h-6 rounded-full border flex items-center justify-center shrink-0 ${
                        active
                          ? 'bg-amber-400 border-amber-200 text-slate-950'
                          : 'border-slate-600 text-transparent'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              sounds.playTick(760);
              setShowWordsModal(true);
            }}
            className="w-full py-3 px-4 rounded-2xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700 text-slate-100 font-bold text-sm flex items-center justify-between gap-2 cursor-pointer active:scale-[0.99] transition-all"
          >
            <span className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Namen bekijken &amp; toevoegen</span>
            </span>
            <span className="text-xs font-bold text-slate-400 tabular-nums whitespace-nowrap">
              {customEntries.length > 0 ? `${customEntries.length} eigen · ` : ''}
              {allEntriesForModal.length} totaal
            </span>
          </button>

          {sharedPlayers.length < 2 && (
            <div className="p-3 rounded-2xl bg-amber-500/15 border border-amber-400/50 text-center text-xs font-bold text-amber-200">
              Voeg minimaal 2 spelers toe bij Huidige spelers om te kunnen starten.
            </div>
          )}

          <button
            type="button"
            onClick={startGame}
            disabled={!canStartGame}
            className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 hover:from-amber-300 hover:to-amber-300 text-slate-950 font-black text-base shadow-[0_6px_22px_rgba(245,158,11,0.35)] border-2 border-amber-100 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Start spel ({sharedPlayers.length} spelers)</span>
          </button>
        </div>
      )}

      {/* =====================================================================
          FASE 2: ACTIEVE VRAAGRONDES (SPELER AANWIJZEN -> 3 SEC -> VOORHOOFD)
          ===================================================================== */}
      {(phase === 'turn-ready' ||
        phase === 'turn-decide' ||
        phase === 'guessed-celebration') &&
        currentAssignment && (
          <div className="space-y-3.5 animate-in fade-in">
            {/* Compact tafeloverzicht zonder geheime namen */}
            <div className="rounded-2xl bg-slate-900/90 border border-slate-700/80 p-3 space-y-2.5 shadow-lg">
              <div className="flex items-center justify-between text-xs font-bold text-slate-300 tabular-nums">
                <span className="flex items-center gap-1.5 text-amber-300 font-black">
                  <Users className="w-4 h-4" />
                  <span>Ronde {roundNumber}</span>
                </span>
                <span>
                  {activePlayers.length} van {assignments.length} nog aan het raden
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {assignments.map((p, idx) => {
                  const isTurn = idx === activePlayerIndex && phase !== 'guessed-celebration';
                  const isDone = p.guessedRank !== null;
                  const canSelect = phase === 'turn-ready' && !isDone;
                  return (
                    <button
                      key={p.name}
                      type="button"
                      disabled={!canSelect}
                      onClick={() => {
                        if (!canSelect) return;
                        sounds.playTick(760);
                        setActivePlayerIndex(idx);
                      }}
                      className={`inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-xs font-bold border transition-all ${
                        isDone
                          ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200 cursor-default'
                          : isTurn
                            ? 'bg-amber-400 text-slate-950 border-amber-200 font-black shadow-sm cursor-default'
                            : canSelect
                              ? 'bg-slate-800/80 hover:bg-slate-700 border-slate-600 text-slate-200 cursor-pointer active:scale-95'
                              : 'bg-slate-800/80 border-slate-700 text-slate-300 cursor-default'
                      }`}
                    >
                      <PlayerBadge name={p.name} avatar={getAvatar(p.name)} size={20} />
                      <span className="max-w-24 truncate">{p.name}</span>
                      {isDone && (
                        <span className="text-[11px] font-black tabular-nums">
                          ✓ #{p.guessedRank}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {phase === 'turn-ready' && activePlayers.length > 1 && (
                <p className="text-[11px] font-medium text-slate-400">
                  Tip: tik op een naam hierboven om iemand anders aan te wijzen.
                </p>
              )}
            </div>

            {/* STAP 2A: SPELER KLAARZETTEN VOOR VOORHOOFD */}
            {phase === 'turn-ready' && (
              <div className="rounded-3xl bg-slate-900/95 border-2 border-amber-400/60 p-6 text-center space-y-4 shadow-2xl animate-in zoom-in-95">
                <div className="flex justify-center">
                  <PlayerBadge
                    name={currentAssignment.name}
                    avatar={getAvatar(currentAssignment.name)}
                    size={68}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="text-xs font-bold text-amber-300">
                    Aan de beurt · Beurt #{currentAssignment.turnsTaken + 1}
                  </div>
                  <h2 className="text-2xl font-black text-white">
                    {currentAssignment.name}
                  </h2>
                  <p className="text-xs sm:text-sm font-medium text-slate-300 max-w-sm mx-auto leading-relaxed">
                    Druk op Start: je krijgt <strong className="text-white">3 seconden</strong> om de telefoon dwars tegen je voorhoofd te houden. Tik daarna ergens op het scherm om de naam weer te verbergen!
                  </p>
                </div>

                {/* Voorbeeldvraag voor inspiratie */}
                <div className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 text-xs text-slate-300 flex items-center justify-center gap-2">
                  <HelpCircle className="w-4 h-4 text-amber-300 shrink-0" />
                  <span>
                    Voorbeeldvraag: <strong className="text-white">&ldquo;{EXAMPLE_QUESTIONS[questionHintIdx]}&rdquo;</strong>
                  </span>
                </div>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleBeginTurnCountdown}
                    className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-amber-400 via-yellow-300 to-amber-400 hover:from-amber-300 hover:to-yellow-200 text-slate-950 font-black text-base shadow-lg border-2 border-amber-100 flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all"
                  >
                    <Play className="w-5 h-5 fill-current" />
                    <span>Start · 3 sec op voorhoofd</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      sounds.playTick(700);
                      setPhase('turn-decide');
                    }}
                    className="w-full py-2.5 px-4 rounded-2xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700 text-slate-300 font-bold text-xs cursor-pointer active:scale-[0.98] transition-all"
                  >
                    Ik weet het al — direct uitslag invullen
                  </button>
                </div>
              </div>
            )}

            {/* STAP 2C: VEILIG BESLISSCHERM (NAAM VERBORGEN) */}
            {phase === 'turn-decide' && (
              <div className="rounded-3xl bg-slate-900/95 border-2 border-slate-700 p-6 text-center space-y-4 shadow-2xl animate-in fade-in">
                <div className="flex justify-center">
                  <PlayerBadge
                    name={currentAssignment.name}
                    avatar={getAvatar(currentAssignment.name)}
                    size={56}
                  />
                </div>

                <div className="space-y-1">
                  <div className="text-xs font-bold text-amber-300 flex items-center justify-center gap-1.5">
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Naam verborgen</span>
                  </div>
                  <h2 className="text-xl sm:text-2xl font-black text-white">
                    Heeft {currentAssignment.name} het geraden?
                  </h2>
                  <p className="text-xs font-medium text-slate-300 max-w-sm mx-auto">
                    Zeg hardop wie je denkt dat je bent, of geef de telefoon door als je alleen een vraag hebt gesteld.
                  </p>
                </div>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handlePlayerGuessedCorrectly}
                    className="w-full py-4 px-5 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-base border-2 border-emerald-200 shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all"
                  >
                    <Check className="w-5 h-5 stroke-[3]" />
                    <span>{currentAssignment.name} heeft het goed!</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePassToNextPlayer}
                    className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-sky-400 to-cyan-400 hover:from-sky-300 hover:to-cyan-300 text-slate-950 font-black text-base border-2 border-sky-100 shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all"
                  >
                    <ArrowRight className="w-5 h-5" />
                    <span className="truncate">
                      {nextActivePlayer
                        ? `Geef door aan ${nextActivePlayer.name}`
                        : 'Nog een vraagronde'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={handleBeginTurnCountdown}
                    className="w-full py-2.5 text-xs font-bold text-amber-300 hover:text-amber-200 flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>Naam nog even op voorhoofd tonen (3 sec)</span>
                  </button>
                </div>
              </div>
            )}

            {/* STAP 3D: SPELER HEEFT HET GOED GERADEN */}
            {phase === 'guessed-celebration' && lastGuessedPlayer && (
              <div className="rounded-3xl bg-slate-900/95 border-2 border-emerald-400 p-6 text-center space-y-4 shadow-2xl animate-in zoom-in-95">
                <div className="flex justify-center">
                  <PlayerBadge
                    name={lastGuessedPlayer.name}
                    avatar={getAvatar(lastGuessedPlayer.name)}
                    size={68}
                  />
                </div>

                <div className="space-y-1">
                  <div className="text-xs font-black uppercase tracking-wider text-emerald-300 tabular-nums">
                    Plek #{lastGuessedPlayer.guessedRank} · geraden in {lastGuessedPlayer.turnsTaken}{' '}
                    {lastGuessedPlayer.turnsTaken === 1 ? 'beurt' : 'beurten'}
                  </div>
                  <h2 className="text-2xl font-black text-white">
                    {lastGuessedPlayer.name} heeft het goed! 🎉
                  </h2>
                </div>

                <div className="rounded-2xl bg-amber-300 text-slate-950 p-4 border-2 border-white shadow-md">
                  <span className="text-[11px] font-extrabold uppercase tracking-wider text-amber-950/80 block">
                    Jouw geheime naam was
                  </span>
                  <span className="text-2xl sm:text-3xl font-black block mt-0.5">
                    {lastGuessedPlayer.entry.name}
                  </span>
                </div>

                <div className="space-y-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleContinueAfterGuess}
                    className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950 font-black text-base border-2 border-amber-100 shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all"
                  >
                    <span>
                      {activePlayers.length > 0 && nextActivePlayer
                        ? `Geef door aan ${nextActivePlayer.name}`
                        : 'Bekijk Eindstand 🏆'}
                    </span>
                    <ArrowRight className="w-5 h-5" />
                  </button>

                  {activePlayers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        sounds.playCheerFanfare();
                        setPhase('finished');
                      }}
                      className="w-full py-2.5 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
                    >
                      Stoppen en eindstand bekijken
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

      {/* =====================================================================
          FASE 2B: SCHERMVULLEND DWARSSCHERM (AFTELLEN & VOORHOOFD)
          ===================================================================== */}
      {stageActive && currentAssignment && (
        <div className="fixed inset-0 z-40 overflow-hidden bg-[#1e1b4b] touch-none">
          <div
            className="absolute top-0 flex flex-col text-white transition-[background] duration-200"
            style={{
              ...(isPortrait
                ? {
                    width: stageWidth,
                    height: stageHeight,
                    left: viewport.width,
                    transform: 'rotate(90deg)',
                    transformOrigin: 'top left',
                  }
                : { width: stageWidth, height: stageHeight, left: 0 }),
              background:
                phase === 'turn-forehead'
                  ? 'linear-gradient(160deg, #fef08a 0%, #fde047 52%, #facc15 100%)'
                  : 'linear-gradient(160deg, #312e81 0%, #1e1b4b 60%, #0f172a 100%)',
            }}
          >
            {/* Aftellen: 3, 2, 1 */}
            {phase === 'turn-countdown' && (
              <div className="flex-1 flex flex-col items-center justify-center text-center px-6 gap-2">
                <div className="flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/15 border border-white/25">
                  <PlayerBadge
                    name={currentAssignment.name}
                    avatar={getAvatar(currentAssignment.name)}
                    size={26}
                  />
                  <span className="text-sm font-black">{currentAssignment.name}</span>
                </div>

                <span className="text-sm font-black uppercase tracking-widest text-amber-300">
                  Draai dwars en houd op je voorhoofd!
                </span>

                <span
                  key={countdown}
                  className="font-black leading-none text-white animate-pop-in tabular-nums"
                  style={{ fontSize: stageHeight * 0.44 }}
                >
                  {countdown > 0 ? countdown : 'GO!'}
                </span>

                <button
                  type="button"
                  onClick={() => {
                    sounds.playTick(500);
                    setPhase('turn-ready');
                  }}
                  aria-label="Annuleren"
                  className="absolute top-3 right-3 w-10 h-10 rounded-full bg-black/30 hover:bg-black/50 border border-white/30 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            )}

            {/* Voorhoofd-modus: groep ziet de naam, tik overal om te verbergen */}
            {phase === 'turn-forehead' && (
              <button
                type="button"
                onClick={hideForeheadWord}
                aria-label="Tik ergens om de naam te verbergen"
                className="flex-1 w-full h-full flex flex-col items-center justify-between text-center px-6 py-4 text-slate-950 cursor-pointer outline-none"
              >
                <div className="text-xs sm:text-sm font-black uppercase tracking-wider text-amber-950/80">
                  {currentAssignment.name} is · {currentAssignment.entry.categoryEmoji}{' '}
                  {currentAssignment.entry.categoryName}
                </div>

                <div className="flex-1 flex items-center justify-center px-4">
                  <span
                    className="font-black tracking-tight leading-[1.05] text-slate-950 text-balance break-words drop-shadow-[0_2px_0_rgba(255,255,255,0.65)]"
                    style={{ fontSize: wordFontSize }}
                  >
                    {currentWord}
                  </span>
                </div>

                <div className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-full bg-slate-950 text-white font-black text-xs sm:text-sm shadow-xl border-2 border-white/60">
                  <EyeOff className="w-4 h-4" />
                  <span>Tik ergens op het scherm om te verbergen</span>
                </div>
              </button>
            )}
          </div>
        </div>
      )}

      {/* =====================================================================
          FASE 4: EINDSTAND
          ===================================================================== */}
      {phase === 'finished' && (
        <div className="rounded-3xl bg-slate-900/95 border-2 border-amber-400 p-6 text-center space-y-5 shadow-2xl animate-in zoom-in-95">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-lg">
            <Trophy className="w-7 h-7" />
          </div>

          <div>
            <h2 className="text-2xl font-black text-white">Eindstand Wie ben ik?</h2>
            <p className="text-xs font-medium text-slate-300 mt-1">
              Alle geheime identiteiten van dit potje op een rij.
            </p>
          </div>

          <div className="space-y-2 text-left">
            {sortedStandings.map((p, idx) => (
              <div
                key={p.name}
                className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                  p.guessedRank === 1
                    ? 'bg-amber-400/15 border-amber-400 text-white'
                    : 'bg-slate-950/70 border-slate-800 text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-6 text-center text-sm font-black text-amber-300 tabular-nums shrink-0">
                    {p.guessedRank ? `#${p.guessedRank}` : `${idx + 1}.`}
                  </span>
                  <PlayerBadge name={p.name} avatar={getAvatar(p.name)} size={32} />
                  <div className="min-w-0">
                    <span className="text-sm font-black block truncate">{p.name}</span>
                    <span className="text-xs font-semibold text-amber-200 block truncate">
                      {p.entry.categoryEmoji} {p.entry.name}
                    </span>
                  </div>
                </div>

                <span className="text-xs font-bold text-slate-400 tabular-nums shrink-0">
                  {p.guessedRank
                    ? `${p.turnsTaken} ${p.turnsTaken === 1 ? 'beurt' : 'beurten'}`
                    : 'Niet geraden'}
                </span>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={startGame}
              className="flex-1 py-3.5 px-4 rounded-2xl bg-gradient-to-r from-amber-400 to-yellow-300 hover:from-amber-300 hover:to-yellow-200 text-slate-950 font-black text-sm border-2 border-amber-100 shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Nieuw potje</span>
            </button>
            <button
              type="button"
              onClick={() => {
                sounds.playTick(600);
                setPhase('setup');
              }}
              className="py-3.5 px-5 rounded-2xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-bold text-sm cursor-pointer active:scale-[0.98] transition-all"
            >
              Instellingen
            </button>
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL: NAMEN BEKIJKEN & EIGEN NAMEN TOEVOEGEN
          ===================================================================== */}
      {showWordsModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/75 backdrop-blur-xs animate-in fade-in select-none">
          <div className="bg-slate-900 rounded-3xl border-2 border-slate-700 p-4 sm:p-5 w-full max-w-lg shadow-2xl text-slate-100 flex flex-col max-h-[88vh] overflow-hidden relative">
            <button
              type="button"
              onClick={() => {
                sounds.playTick(500);
                setShowWordsModal(false);
              }}
              className="absolute top-3.5 right-3.5 p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              aria-label="Sluiten"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="pr-10 mb-3">
              <h3 className="text-lg font-black text-white">Namenlijst Wie ben ik?</h3>
              <p className="text-xs font-medium text-slate-400 tabular-nums">
                {allEntriesForModal.length} namen beschikbaar · {customEntries.length} zelf toegevoegd
              </p>
            </div>

            {/* Eigen naam toevoegen */}
            <form
              onSubmit={handleAddCustomWord}
              className="p-3 rounded-2xl bg-slate-950/75 border border-slate-800 space-y-2 mb-3"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={newWordInput}
                  onChange={e => setNewWordInput(e.target.value)}
                  maxLength={36}
                  placeholder="Voeg naam toe (bijv. vriend of BN’er)..."
                  className="flex-1 min-w-0 px-3 py-2 rounded-xl text-xs font-bold"
                />
                <button
                  type="submit"
                  disabled={!newWordInput.trim()}
                  className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1 cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Toevoegen</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                {WIE_BEN_IK_CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setNewWordCategory(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      newWordCategory === cat.id
                        ? 'bg-amber-400 text-slate-950 border-amber-200 font-black'
                        : 'bg-slate-800 text-slate-300 border-slate-700 hover:text-white'
                    }`}
                  >
                    {cat.emoji} {cat.name}
                  </button>
                ))}
              </div>
            </form>

            {/* Filter & zoeken */}
            <div className="space-y-2 mb-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={wordSearch}
                  onChange={e => setWordSearch(e.target.value)}
                  placeholder="Zoek in alle namen..."
                  className="w-full pl-9 pr-3 py-2 rounded-xl text-xs font-bold"
                />
              </div>

              <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setModalCategoryFilter('all')}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                    modalCategoryFilter === 'all'
                      ? 'bg-white text-slate-950 border-white font-black'
                      : 'bg-slate-800 text-slate-300 border-slate-700'
                  }`}
                >
                  Alles ({allEntriesForModal.length})
                </button>
                {WIE_BEN_IK_CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setModalCategoryFilter(cat.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border whitespace-nowrap shrink-0 cursor-pointer ${
                      modalCategoryFilter === cat.id
                        ? 'bg-white text-slate-950 border-white font-black'
                        : 'bg-slate-800 text-slate-300 border-slate-700'
                    }`}
                  >
                    {cat.emoji} {cat.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Lijst */}
            <div className="flex-1 overflow-y-auto space-y-1.5 pr-1">
              {filteredModalEntries.length === 0 ? (
                <p className="text-center text-xs font-medium text-slate-400 py-8">
                  Geen namen gevonden.
                </p>
              ) : (
                filteredModalEntries.map(item => (
                  <div
                    key={`${item.categoryId}-${item.name}`}
                    className="px-3 py-2 rounded-xl bg-slate-950/60 border border-slate-800/80 flex items-center justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="font-bold text-slate-100 block truncate">
                        {item.name}
                      </span>
                      <span className="text-[11px] font-medium text-slate-400">
                        {item.categoryEmoji} {item.categoryName}
                        {item.customId ? ' · Eigen' : ''}
                      </span>
                    </div>
                    {item.customId && (
                      <button
                        type="button"
                        onClick={() => handleDeleteCustomWord(item.customId!)}
                        className="p-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 cursor-pointer shrink-0"
                        aria-label={`${item.name} verwijderen`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      <ResetConfirmModal
        open={showResetConfirm}
        gameName="Wie ben ik?"
        onCancel={() => setShowResetConfirm(false)}
        onConfirm={handleResetConfirm}
      />
    </div>
  );
}
