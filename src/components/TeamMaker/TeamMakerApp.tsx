import { useState, useRef, useEffect, useCallback } from 'react';
import confetti from 'canvas-confetti';
import {
  Users,
  Dices,
  RotateCcw,
  Copy,
  Shuffle,
  Hand,
} from 'lucide-react';
import { sounds } from '../../utils/audio';
import { shuffle, useGameReset, useSharedPlayers } from '../Shared/hooks';
import { PlayerRoster } from '../Shared/PlayerRoster';
import { AssignableTeam, TeamAssigner } from '../Shared/TeamAssigner';

interface FormedTeam {
  id: string;
  name: string;
  color: string;
  playerNames: string[];
}

const TEAM_COLORS = [
  '#ef4444', // Red
  '#0284c7', // Sky Blue
  '#16a34a', // Emerald Green
  '#f59e0b', // Amber
  '#9333ea', // Purple
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#ea580c', // Orange
  '#14b8a6', // Teal
  '#4f46e5', // Indigo
];

const STORAGE_KEY_TEAMS = 'party_channels_team_maker_formed_teams';

export function TeamMakerApp() {
  const [players, setPlayers] = useSharedPlayers();
  const [setupTab, setSetupTab] = useState<'players' | 'teams'>(() =>
    players.length >= 2 ? 'teams' : 'players'
  );

  // Team division settings
  const [divisionMode, setDivisionMode] = useState<'size' | 'count'>('size');
  const [teamSize, setTeamSize] = useState<number>(2);
  const [teamCount, setTeamCount] = useState<number>(2);

  // Maker Method: 'instant' (Slepen & Random) or 'wheel' (Via Radje)
  const [activeTab, setActiveTab] = useState<'instant' | 'wheel'>('instant');

  // Formed teams
  const [formedTeams, setFormedTeams] = useState<FormedTeam[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_TEAMS);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // fallback
    }
    return [
      { id: 'team-1', name: 'Team 1', color: TEAM_COLORS[0], playerNames: [] },
      { id: 'team-2', name: 'Team 2', color: TEAM_COLORS[1], playerNames: [] },
    ];
  });

  useGameReset('TEAM_MAKER', () => {
    setFormedTeams([
      { id: 'team-1', name: 'Team 1', color: TEAM_COLORS[0], playerNames: [] },
      { id: 'team-2', name: 'Team 2', color: TEAM_COLORS[1], playerNames: [] },
    ]);
    setCurrentPairing([]);
    setLastLandedPlayer(null);
    setPendingRemovalName(null);
    sounds.playTick(500);
  });

  // Wheel state
  const [remainingPool, setRemainingPool] = useState<string[]>([]);
  const [currentPairing, setCurrentPairing] = useState<string[]>([]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastLandedPlayer, setLastLandedPlayer] = useState<string | null>(null);
  const [pendingRemovalName, setPendingRemovalName] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const rotationAngleRef = useRef<number>(0);

  // Save formed teams to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY_TEAMS, JSON.stringify(formedTeams));
    } catch {
      // ignore
    }
  }, [formedTeams]);

  // Verwijder spelers uit teams die uit de gedeelde spelerslijst zijn gehaald
  useEffect(() => {
    const allowed = new Set(players.map(p => p.trim().toLowerCase()));
    setFormedTeams(prev => {
      let changed = false;
      const next = prev.map(t => {
        const filtered = t.playerNames.filter(n => allowed.has(n.trim().toLowerCase()));
        if (filtered.length !== t.playerNames.length) changed = true;
        return { ...t, playerNames: filtered };
      });
      return changed ? next : prev;
    });
  }, [players]);

  // Houd remaining wheel pool bij
  useEffect(() => {
    const assigned = new Set(formedTeams.flatMap(t => t.playerNames.map(n => n.toLowerCase())));
    const pairingSet = new Set(currentPairing.map(n => n.toLowerCase()));
    if (!isSpinning && !pendingRemovalName) {
      setRemainingPool(
        players.filter(p => !assigned.has(p.toLowerCase()) && !pairingSet.has(p.toLowerCase()))
      );
    }
  }, [players, formedTeams, currentPairing, isSpinning, pendingRemovalName]);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 2500);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const effectiveTargetTeamSize =
    divisionMode === 'size'
      ? teamSize
      : Math.max(1, Math.ceil(players.length / Math.max(1, teamCount)));

  const computedNumTeams =
    divisionMode === 'size'
      ? Math.max(1, Math.ceil(players.length / Math.max(1, teamSize)))
      : teamCount;

  // Instant Random Shuffle
  const handleInstantShuffle = () => {
    if (players.length < 2) {
      setToastMessage('Voeg minimaal 2 spelers toe!');
      sounds.playTick(400);
      return;
    }

    const shuffled = shuffle(players);
    const numTeamsToMake =
      divisionMode === 'size'
        ? Math.max(1, Math.ceil(shuffled.length / teamSize))
        : Math.min(shuffled.length, Math.max(1, teamCount));

    const newTeams: FormedTeam[] = Array.from({ length: numTeamsToMake }, (_, i) => ({
      id: `team-${Date.now()}-${i}`,
      name: `Team ${i + 1}`,
      color: TEAM_COLORS[i % TEAM_COLORS.length],
      playerNames: [],
    }));

    shuffled.forEach((player, idx) => {
      newTeams[idx % numTeamsToMake].playerNames.push(player);
    });

    setFormedTeams(newTeams);
    setRemainingPool([]);
    setCurrentPairing([]);
    setLastLandedPlayer(null);

    sounds.playFanfare();
    confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
    setToastMessage('Random teams gemaakt! 🎉');
  };

  // Rad van Fortuin tekenen
  const drawWheel = useCallback(
    (rotationAngle: number, pool: string[], highlightPlayer: string | null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const width = canvas.width;
      const height = canvas.height;
      const centerX = width / 2;
      const centerY = height / 2;
      const radius = Math.min(centerX, centerY) - 16;

      ctx.clearRect(0, 0, width, height);

      if (pool.length === 0) {
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
        ctx.fillStyle = '#f8fafc';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#cbd5e1';
        ctx.stroke();

        ctx.fillStyle = '#64748b';
        ctx.font = 'bold 14px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Alle spelers zijn ingedeeld! 🎉', centerX, centerY);
        return;
      }

      const sliceAngle = (2 * Math.PI) / pool.length;

      pool.forEach((name, i) => {
        const startAngle = rotationAngle + i * sliceAngle;
        const endAngle = startAngle + sliceAngle;

        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, radius, startAngle, endAngle);
        ctx.closePath();

        const isHighlighted = highlightPlayer === name;
        const isAlt = i % 2 === 0;

        ctx.fillStyle = isHighlighted ? '#fef08a' : isAlt ? '#6366f1' : '#8b5cf6';
        ctx.fill();

        ctx.lineWidth = isHighlighted ? 4 : 2;
        ctx.strokeStyle = isHighlighted ? '#ca8a04' : '#ffffff';
        ctx.stroke();

        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(startAngle + sliceAngle / 2);
        ctx.textAlign = 'right';
        ctx.fillStyle = isHighlighted ? '#713f12' : '#ffffff';
        const fontSize = pool.length > 24 ? 9 : pool.length > 14 ? 11 : 13;
        ctx.font = isHighlighted ? `bold ${fontSize + 1}px sans-serif` : `900 ${fontSize}px sans-serif`;
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 3;
        const maxLen = pool.length > 20 ? 8 : 12;
        const displayName = name.length > maxLen ? name.substring(0, maxLen - 1) + '…' : name;
        ctx.fillText(displayName, radius - 16, 4);
        ctx.restore();
      });

      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(centerX, centerY, radius + 2, 0, 2 * Math.PI);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#818cf8';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(centerX, centerY, 24, 0, 2 * Math.PI);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#6366f1';
      ctx.stroke();

      ctx.fillStyle = '#4f46e5';
      ctx.font = '900 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DRAAI', centerX, centerY);

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.3)';
      ctx.shadowBlur = 4;
      ctx.beginPath();
      ctx.moveTo(width - 4, centerY - 12);
      ctx.lineTo(width - 28, centerY);
      ctx.lineTo(width - 4, centerY + 12);
      ctx.closePath();
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.restore();
    },
    []
  );

  useEffect(() => {
    if (setupTab === 'teams' && activeTab === 'wheel') {
      drawWheel(rotationAngleRef.current, remainingPool, lastLandedPlayer);
    }
  }, [setupTab, activeTab, remainingPool, lastLandedPlayer, drawWheel]);

  const handleSpinWheel = () => {
    if (isSpinning) return;

    let activePool = remainingPool;
    if (pendingRemovalName) {
      activePool = remainingPool.filter(p => p !== pendingRemovalName);
      setRemainingPool(activePool);
      setPendingRemovalName(null);
    }

    if (activePool.length === 0) {
      setToastMessage('Alle spelers zijn al verdeeld!');
      return;
    }

    setIsSpinning(true);
    setLastLandedPlayer(null);
    sounds.playWhoosh();

    const targetIndex = Math.floor(Math.random() * activePool.length);
    const chosenPlayer = activePool[targetIndex];
    const sliceAngle = (2 * Math.PI) / activePool.length;
    const targetSliceOffset = targetIndex * sliceAngle + sliceAngle / 2;

    const desiredMod = (2 * Math.PI - (targetSliceOffset % (2 * Math.PI))) % (2 * Math.PI);
    const currentAngle = rotationAngleRef.current;
    const currentMod = ((currentAngle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);

    let forwardDelta = (desiredMod - currentMod + 2 * Math.PI) % (2 * Math.PI);
    if (forwardDelta < 0.25) forwardDelta += 2 * Math.PI;

    const finalAngle = currentAngle + 4 * 2 * Math.PI + forwardDelta;
    const duration = 2200;
    const startTime = performance.now();
    const startAngle = currentAngle;
    let lastTickAngle = startAngle;

    const animate = (currentTime: number) => {
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      const currentAngleNow = startAngle + (finalAngle - startAngle) * ease;
      rotationAngleRef.current = currentAngleNow;

      if (Math.abs(currentAngleNow - lastTickAngle) >= sliceAngle * 0.75) {
        lastTickAngle = currentAngleNow;
        sounds.playTick(550 + Math.floor((1 - progress) * 550));
      }

      drawWheel(currentAngleNow, activePool, null);

      if (progress < 1) {
        animationFrameRef.current = requestAnimationFrame(animate);
      } else {
        setIsSpinning(false);
        setLastLandedPlayer(chosenPlayer);
        setPendingRemovalName(chosenPlayer);
        drawWheel(finalAngle, activePool, chosenPlayer);
        sounds.playReveal();

        const nextPairing = [...currentPairing, chosenPlayer];
        const nextPoolAfterChosen = activePool.filter(p => p !== chosenPlayer);

        if (nextPairing.length === effectiveTargetTeamSize || nextPoolAfterChosen.length === 0) {
          const nonEmpty = formedTeams.filter(t => t.playerNames.length > 0);
          const newTeam: FormedTeam = {
            id: `team-${Date.now()}-${nonEmpty.length}`,
            name: `Team ${nonEmpty.length + 1}`,
            color: TEAM_COLORS[nonEmpty.length % TEAM_COLORS.length],
            playerNames: nextPairing,
          };
          setFormedTeams([...nonEmpty, newTeam]);
          setCurrentPairing([]);

          if (nextPoolAfterChosen.length === 0) {
            confetti({ particleCount: 70, spread: 60, origin: { y: 0.6 } });
            setToastMessage('Alle teams zijn compleet! 👑');
          } else {
            setToastMessage(`${newTeam.name} is compleet!`);
          }
        } else {
          setCurrentPairing(nextPairing);
        }
      }
    };

    animationFrameRef.current = requestAnimationFrame(animate);
  };

  const handleAutoSpinRemaining = () => {
    if (isSpinning) return;
    let pool = [...remainingPool];
    if (pendingRemovalName) {
      pool = pool.filter(p => p !== pendingRemovalName);
      setPendingRemovalName(null);
    }
    if (pool.length === 0 && currentPairing.length === 0) return;

    const allRemaining = [...currentPairing, ...shuffle(pool)];
    const nonEmpty = formedTeams.filter(t => t.playerNames.length > 0);
    const newTeams: FormedTeam[] = [...nonEmpty];
    let idx = 0;

    while (idx < allRemaining.length) {
      const slice = allRemaining.slice(idx, idx + effectiveTargetTeamSize);
      idx += effectiveTargetTeamSize;
      newTeams.push({
        id: `team-${Date.now()}-${newTeams.length}`,
        name: `Team ${newTeams.length + 1}`,
        color: TEAM_COLORS[newTeams.length % TEAM_COLORS.length],
        playerNames: slice,
      });
    }

    setFormedTeams(newTeams);
    setRemainingPool([]);
    setCurrentPairing([]);
    setLastLandedPlayer(null);
    sounds.playFanfare();
    confetti({ particleCount: 80, spread: 70, origin: { y: 0.6 } });
    setToastMessage('Alle resterende teams zijn direct gevormd!');
  };

  const handleResetWheel = () => {
    setRemainingPool(players);
    setFormedTeams([
      { id: 'team-1', name: 'Team 1', color: TEAM_COLORS[0], playerNames: [] },
      { id: 'team-2', name: 'Team 2', color: TEAM_COLORS[1], playerNames: [] },
    ]);
    setCurrentPairing([]);
    setLastLandedPlayer(null);
    setPendingRemovalName(null);
    sounds.playTick(500);
    setToastMessage('Teams gewist!');
  };

  const handleCopyTeamsToClipboard = () => {
    const valid = formedTeams.filter(t => t.playerNames.length > 0);
    if (valid.length === 0) return;
    const textLines = ['🏆 Teamindeling:'];
    valid.forEach(t => {
      textLines.push(`• ${t.name}: ${t.playerNames.join(', ')}`);
    });
    if (navigator.clipboard) {
      navigator.clipboard.writeText(textLines.join('\n'));
      setToastMessage('Gekopieerd voor WhatsApp! 📋');
      sounds.playCorrectDing();
    }
  };

  const handleAddTeam = () => {
    if (formedTeams.length >= 12) return;
    setFormedTeams(prev => [
      ...prev,
      {
        id: `team-${Date.now()}`,
        name: `Team ${prev.length + 1}`,
        color: TEAM_COLORS[prev.length % TEAM_COLORS.length],
        playerNames: [],
      },
    ]);
  };

  const handleRemoveTeam = (teamId: string) => {
    setFormedTeams(prev => prev.filter(t => t.id !== teamId));
  };

  const handleRenameTeam = (teamId: string, name: string) => {
    setFormedTeams(prev => prev.map(t => (t.id === teamId ? { ...t, name } : t)));
  };

  const handleChangeTeamColor = (teamId: string, color: string) => {
    setFormedTeams(prev => prev.map(t => (t.id === teamId ? { ...t, color } : t)));
  };

  const assignableTeams: AssignableTeam[] = formedTeams.map(t => ({
    id: t.id,
    name: t.name,
    color: t.color,
    players: t.playerNames,
  }));

  const handleAssignTeamsChange = (updated: AssignableTeam[]) => {
    setFormedTeams(
      updated.map(u => ({
        id: u.id,
        name: u.name,
        color: u.color,
        playerNames: u.players,
      }))
    );
  };

  const nonEmptyTeamsCount = formedTeams.filter(t => t.playerNames.length > 0).length;

  return (
    <div className="w-full flex flex-col items-center max-w-xl mx-auto px-3 sm:px-4 pb-14 select-none space-y-3.5">
      {toastMessage && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-black shadow-xl animate-in fade-in slide-in-from-top-2 border border-slate-700">
          {toastMessage}
        </div>
      )}

      {/* 2-Tab Bar: 1. Spelers | 2. Teams maken */}
      <div className="w-full wii-card p-1.5 rounded-2xl border-2 border-white shadow-md grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => {
            sounds.playTick(650);
            setSetupTab('players');
          }}
          className={`py-2.5 px-3 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
            setupTab === 'players'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>1. Spelers ({players.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            sounds.playTick(650);
            setSetupTab('teams');
          }}
          className={`py-2.5 px-3 rounded-xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer transition-all whitespace-nowrap ${
            setupTab === 'teams'
              ? 'bg-indigo-600 text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100'
          }`}
        >
          <Shuffle className="w-4 h-4 shrink-0" />
          <span>2. Teams ({nonEmptyTeamsCount})</span>
        </button>
      </div>

      {/* TAB 1: SPELERS */}
      {setupTab === 'players' && (
        <div className="w-full">
          <PlayerRoster
            players={players}
            onChange={setPlayers}
            min={2}
            max={40}
            theme="light"
            title="Huidige spelers"
            hint="Gedeeld met alle spellen"
            accentButtonClass="bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-700"
            onProceed={() => setSetupTab('teams')}
            proceedLabel="Door naar Teams maken"
            proceedButtonClass="bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-700"
          />
        </div>
      )}

      {/* TAB 2: TEAMS MAKEN */}
      {setupTab === 'teams' && (
        <div className="w-full space-y-3.5">
          {/* Teamindeling Instellingen */}
          <div className="w-full wii-card rounded-3xl p-3.5 sm:p-4 border-2 border-white">
            <div className="flex items-center justify-between mb-2.5 gap-2 flex-wrap">
              <span className="text-xs font-black text-slate-700 uppercase tracking-wider">
                Teamindeling voor Random:
              </span>
              <div className="flex gap-1 bg-slate-100 p-0.5 rounded-full border border-slate-200">
                <button
                  type="button"
                  onClick={() => setDivisionMode('size')}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black transition-all cursor-pointer ${
                    divisionMode === 'size'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Op Teamgrootte
                </button>
                <button
                  type="button"
                  onClick={() => setDivisionMode('count')}
                  className={`px-2.5 py-0.5 rounded-full text-[11px] font-black transition-all cursor-pointer ${
                    divisionMode === 'count'
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Op Aantal Teams
                </button>
              </div>
            </div>

            {divisionMode === 'size' ? (
              <div className="flex gap-1.5 mb-2">
                {[
                  { size: 2, label: "Duo's (2)" },
                  { size: 3, label: "Trio's (3)" },
                  { size: 4, label: '4-tallen' },
                  { size: 5, label: '5-tallen' },
                ].map(item => (
                  <button
                    key={item.size}
                    type="button"
                    onClick={() => setTeamSize(item.size)}
                    className={`flex-1 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      teamSize === item.size
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex gap-1.5 mb-2">
                {[2, 3, 4, 5, 6].map(count => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setTeamCount(count)}
                    className={`flex-1 py-1.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      teamCount === count
                        ? 'bg-indigo-600 text-white shadow-xs'
                        : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {count} Teams
                  </button>
                ))}
              </div>
            )}

            <div className="p-2 rounded-xl bg-indigo-50/80 border border-indigo-200 text-center text-xs font-bold text-indigo-900">
              🎯 {players.length} spelers →{' '}
              <span className="font-black text-indigo-700">{computedNumTeams} teams</span> van ca.{' '}
              <span className="font-black text-indigo-700">{effectiveTargetTeamSize} spelers</span>.
            </div>
          </div>

          {/* Methode: Slepen & Random vs Rad van Fortuin */}
          <div className="w-full flex gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('instant')}
              className={`flex-1 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 border-2 transition-all cursor-pointer ${
                activeTab === 'instant'
                  ? 'bg-white border-indigo-500 text-indigo-700 shadow-md'
                  : 'bg-slate-100 border-white text-slate-500 hover:bg-slate-200'
              }`}
            >
              <Hand className="w-4 h-4" />
              <span>Slepen &amp; Random</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('wheel')}
              className={`flex-1 py-2.5 rounded-2xl font-black text-xs sm:text-sm flex items-center justify-center gap-1.5 border-2 transition-all cursor-pointer ${
                activeTab === 'wheel'
                  ? 'bg-white border-indigo-500 text-indigo-700 shadow-md'
                  : 'bg-slate-100 border-white text-slate-500 hover:bg-slate-200'
              }`}
            >
              <Dices className="w-4 h-4" />
              <span>Via het Radje</span>
            </button>
          </div>

          {/* Radje sectie als gekozen */}
          {activeTab === 'wheel' && (
            <div className="w-full wii-card rounded-3xl p-4 sm:p-5 text-center border-2 border-white shadow-md space-y-3">
              <div>
                <span className="inline-block px-3 py-1 rounded-full text-xs font-black bg-indigo-100 text-indigo-800">
                  {currentPairing.length > 0
                    ? `Bezig met Team (${currentPairing.length}/${effectiveTargetTeamSize})`
                    : remainingPool.length === 0 && players.length > 0
                      ? 'Alle spelers verdeeld!'
                      : 'Draai voor de volgende speler'}
                </span>
              </div>

              {currentPairing.length > 0 && (
                <div className="flex items-center justify-center gap-1.5 flex-wrap">
                  {currentPairing.map((p, idx) => (
                    <span
                      key={idx}
                      className="px-2.5 py-1 rounded-xl bg-indigo-600 text-white font-black text-xs shadow-xs"
                    >
                      {p}
                    </span>
                  ))}
                  {Array.from({
                    length: Math.max(0, effectiveTargetTeamSize - currentPairing.length),
                  }).map((_, i) => (
                    <span
                      key={i}
                      className="px-2.5 py-1 rounded-xl bg-slate-100 text-slate-400 font-bold text-xs border border-dashed border-slate-300"
                    >
                      ?
                    </span>
                  ))}
                </div>
              )}

              <div className="flex justify-center">
                <canvas
                  ref={canvasRef}
                  width={280}
                  height={280}
                  className="max-w-[260px] sm:max-w-[280px] aspect-square rounded-full shadow-lg"
                />
              </div>

              {lastLandedPlayer && (
                <div className="text-sm font-black text-indigo-700">
                  🎉 Geland op: <span className="underline">{lastLandedPlayer}</span>!
                </div>
              )}

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={handleSpinWheel}
                  disabled={isSpinning || (remainingPool.length === 0 && !pendingRemovalName)}
                  className="w-full py-3 rounded-2xl wii-btn-blue font-black text-sm shadow-lg flex items-center justify-center gap-2 cursor-pointer active:scale-98 transition-transform disabled:opacity-40"
                >
                  <Dices className="w-4 h-4" />
                  <span>{isSpinning ? 'Rad draait...' : 'Draai aan het Rad! 🎡'}</span>
                </button>

                <div className="flex gap-2">
                  {remainingPool.length > 1 && (
                    <button
                      type="button"
                      onClick={handleAutoSpinRemaining}
                      disabled={isSpinning}
                      className="flex-1 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold cursor-pointer"
                    >
                      Draai rest direct af ⚡
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleResetWheel}
                    disabled={isSpinning}
                    className="py-2 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-600 text-xs font-bold cursor-pointer flex items-center gap-1"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Opnieuw</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Drag-and-drop & Random Teams Builder */}
          <TeamAssigner
            allPlayers={players}
            teams={assignableTeams}
            onChangeTeams={handleAssignTeamsChange}
            onRenameTeam={handleRenameTeam}
            onAddTeam={handleAddTeam}
            maxTeams={12}
            onRemoveTeam={handleRemoveTeam}
            minTeams={2}
            onChangeTeamColor={handleChangeTeamColor}
            colorPalette={TEAM_COLORS}
            onShuffleTeams={handleInstantShuffle}
            shuffleLabel="Random teams maken"
            onGoToPlayersTab={() => setSetupTab('players')}
            theme="light"
          />

          {nonEmptyTeamsCount > 0 && (
            <button
              type="button"
              onClick={handleCopyTeamsToClipboard}
              className="w-full py-3 rounded-2xl wii-btn-white font-black text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer shadow-sm"
            >
              <Copy className="w-4 h-4 text-indigo-600" />
              <span>Kopieer teamindeling voor WhatsApp</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
}
