import { useState, useRef, useEffect, useCallback } from 'react';
import {
  Users,
  Shuffle,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Dices,
  Hand,
} from 'lucide-react';
import { Player, Team } from '../types';
import { sounds } from '../utils/audio';
import { saveRememberedPlayers } from '../utils/storage';
import { shuffle, useSharedPlayers } from './Shared/hooks';
import { PlayerRoster } from './Shared/PlayerRoster';
import { AssignableTeam, TeamAssigner } from './Shared/TeamAssigner';

interface TeamSetupScreenProps {
  initialPlayers: Player[];
  initialTeams?: Team[];
  onBackToHome: () => void;
  onConfirmTeams: (teams: Team[], players: Player[]) => void;
}

const TEAM_COLORS = [
  '#a3e635', // lime
  '#38bdf8', // sky
  '#f43f5e', // rose
  '#f59e0b', // amber
  '#a855f7', // purple
  '#10b981', // emerald
  '#ec4899', // pink
  '#06b6d4', // cyan
  '#f97316', // orange
  '#8b5cf6', // violet
];

function createEmptyPubGolfTeams(count: number): Team[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `team-${Date.now()}-${i}`,
    playerNames: [],
    color: TEAM_COLORS[i % TEAM_COLORS.length],
  }));
}

export function TeamSetupScreen({
  initialPlayers,
  initialTeams,
  onBackToHome,
  onConfirmTeams,
}: TeamSetupScreenProps) {
  const [sharedPlayers, setSharedPlayers] = useSharedPlayers();

  const [players, setPlayers] = useState<Player[]>(() => {
    if (sharedPlayers.length > 0) {
      return sharedPlayers.map((name, i) => ({ id: `p-sh-${i}-${Date.now()}`, name }));
    }
    if (initialPlayers && initialPlayers.length > 0) {
      return initialPlayers;
    }
    return [];
  });

  // Top-level setup tabs: 1. Spelers | 2. Teams maken
  const [activeTab, setActiveTab] = useState<'players' | 'teams'>(() =>
    (sharedPlayers.length > 0 || (initialPlayers && initialPlayers.length > 0)) ? 'teams' : 'players'
  );

  // Setup mode within Teams tab: 'manual' (Slepen & Random) or 'wheel' (Rad van Fortuin)
  const [setupMode, setSetupMode] = useState<'manual' | 'wheel'>('manual');
  const [teamSize, setTeamSize] = useState<number>(2);

  // Formed teams
  const [formedTeams, setFormedTeams] = useState<Team[]>(() => {
    if (initialTeams && initialTeams.length > 0) return initialTeams;
    return createEmptyPubGolfTeams(2);
  });

  // Wheel state
  const [remainingPool, setRemainingPool] = useState<Player[]>([]);
  const [currentPairing, setCurrentPairing] = useState<Player[]>([]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [lastLandedPlayer, setLastLandedPlayer] = useState<Player | null>(null);
  const [pendingRemovalId, setPendingRemovalId] = useState<string | null>(null);
  const [statusText, setStatusText] = useState<string>('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);
  const rotationAngleRef = useRef<number>(0);

  // Houd lokale players synchroon met sharedPlayers
  const handleRosterChange = (names: string[]) => {
    setSharedPlayers(names);
    setPlayers(prev =>
      names.map((name, i) => {
        const match = prev.find(p => p.name.toLowerCase() === name.toLowerCase());
        return match ?? { id: `p-${Date.now()}-${i}`, name };
      })
    );
    const allowed = new Set(names.map(n => n.toLowerCase()));
    setFormedTeams(prev =>
      prev.map(t => ({
        ...t,
        playerNames: t.playerNames.filter(n => allowed.has(n.toLowerCase())),
      }))
    );
    setCurrentPairing(prev => prev.filter(p => allowed.has(p.name.toLowerCase())));
  };

  // Sync als sharedPlayers van buitenaf verandert (bijv. in het Spelers kanaal)
  useEffect(() => {
    if (sharedPlayers.length === 0) return;
    setPlayers(prev => {
      const same =
        prev.length === sharedPlayers.length &&
        prev.every((p, idx) => p.name === sharedPlayers[idx]);
      if (same) return prev;
      return sharedPlayers.map((name, i) => {
        const match = prev.find(p => p.name.toLowerCase() === name.toLowerCase());
        return match ?? { id: `p-sh-${i}-${Date.now()}`, name };
      });
    });
    const allowed = new Set(sharedPlayers.map(n => n.toLowerCase()));
    setFormedTeams(prev =>
      prev.map(t => ({
        ...t,
        playerNames: t.playerNames.filter(n => allowed.has(n.toLowerCase())),
      }))
    );
  }, [sharedPlayers]);

  // Update remaining wheel pool
  useEffect(() => {
    const assigned = new Set(formedTeams.flatMap(t => t.playerNames.map(n => n.toLowerCase())));
    const pairingSet = new Set(currentPairing.map(p => p.name.toLowerCase()));
    if (!isSpinning && !pendingRemovalId) {
      setRemainingPool(
        players.filter(
          p => !assigned.has(p.name.toLowerCase()) && !pairingSet.has(p.name.toLowerCase())
        )
      );
    }
  }, [players, formedTeams, currentPairing, isSpinning, pendingRemovalId]);

  const unassignedPlayers = players.filter(p => {
    const lower = p.name.toLowerCase();
    const inTeam = formedTeams.some(t => t.playerNames.some(n => n.toLowerCase() === lower));
    const inPair = currentPairing.some(cp => cp.name.toLowerCase() === lower);
    return !inTeam && !inPair;
  });

  // ==========================================
  // DRAG & DROP + RANDOM TEAMS HANDLERS
  // ==========================================
  const handleCreateNewTeamManual = () => {
    const colorIndex = formedTeams.length % TEAM_COLORS.length;
    const newTeam: Team = {
      id: `team-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      playerNames: [],
      color: TEAM_COLORS[colorIndex],
    };
    setFormedTeams(prev => [...prev, newTeam]);
    sounds.playReveal();
  };

  const handleDeleteTeam = (teamId: string) => {
    setFormedTeams(prev => prev.filter(t => t.id !== teamId));
    sounds.playTick(450);
  };

  const handleChangeTeamColor = (teamId: string, color: string) => {
    setFormedTeams(prev => prev.map(t => (t.id === teamId ? { ...t, color } : t)));
    sounds.playTick(700);
  };

  const handleRandomizeTeams = () => {
    if (players.length === 0) {
      sounds.playTick(300);
      return;
    }
    const shuffledNames = shuffle(players.map(p => p.name));
    const numTeams = Math.max(1, Math.ceil(shuffledNames.length / Math.max(1, teamSize)));
    const nextTeams: Team[] = Array.from({ length: numTeams }, (_, i) => ({
      id: `team-${Date.now()}-${i}`,
      playerNames: [],
      color: TEAM_COLORS[i % TEAM_COLORS.length],
    }));

    shuffledNames.forEach((name, idx) => {
      nextTeams[idx % numTeams].playerNames.push(name);
    });

    setFormedTeams(nextTeams);
    setCurrentPairing([]);
    setLastLandedPlayer(null);
    setPendingRemovalId(null);
    sounds.playFanfare();
  };

  const assignableTeams: AssignableTeam[] = formedTeams.map((t, idx) => ({
    id: t.id,
    name: `Team ${idx + 1}`,
    color: t.color,
    players: t.playerNames,
  }));

  const handleAssignTeamsChange = (updated: AssignableTeam[]) => {
    setFormedTeams(
      updated.map(u => ({
        id: u.id,
        color: u.color,
        playerNames: u.players,
      }))
    );
  };

  // ==========================================
  // WHEEL CANVAS DRAWING
  // ==========================================
  const drawWheel = useCallback(
    (rotationAngle: number, pool: Player[], highlightPlayerId: string | null = null) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const width = canvas.width;
      const height = canvas.height;
      const centerX = width / 2;
      const centerY = height / 2;
      const radius = width / 2 - 12;

      ctx.clearRect(0, 0, width, height);

      if (pool.length === 0) {
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
        ctx.lineWidth = 4;
        ctx.strokeStyle = '#38bdf8';
        ctx.stroke();

        ctx.fillStyle = '#0369a1';
        ctx.font = 'bold 15px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('Alle teams compleet! ⛳', centerX, centerY);
        return;
      }

      const sliceAngle = (2 * Math.PI) / pool.length;

      pool.forEach((player, i) => {
        const startAngle = rotationAngle + i * sliceAngle;
        const endAngle = startAngle + sliceAngle;

        ctx.beginPath();
        ctx.moveTo(centerX, centerY);
        ctx.arc(centerX, centerY, radius, startAngle, endAngle);
        ctx.closePath();

        const isHighlighted = highlightPlayerId === player.id;
        const isAlt = i % 2 === 0;

        ctx.fillStyle = isHighlighted ? '#fef08a' : isAlt ? '#38bdf8' : '#84cc16';
        ctx.fill();

        ctx.lineWidth = isHighlighted ? 4 : 2.5;
        ctx.strokeStyle = isHighlighted ? '#ca8a04' : '#ffffff';
        ctx.stroke();

        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(startAngle + sliceAngle / 2);
        ctx.textAlign = 'right';
        ctx.fillStyle = isHighlighted ? '#713f12' : '#ffffff';
        const fontSize = pool.length > 30 ? 8 : pool.length > 20 ? 9 : pool.length > 12 ? 11 : 12;
        ctx.font = isHighlighted ? `bold ${fontSize + 1}px sans-serif` : `900 ${fontSize}px sans-serif`;
        ctx.shadowColor = 'rgba(0,0,0,0.35)';
        ctx.shadowBlur = 3;
        const maxLen = pool.length > 25 ? 8 : 12;
        const name =
          player.name.length > maxLen ? player.name.substring(0, maxLen - 1) + '…' : player.name;
        ctx.fillText(name, radius - 16, 4);
        ctx.restore();
      });

      ctx.beginPath();
      ctx.arc(centerX, centerY, radius, 0, 2 * Math.PI);
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#ffffff';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(centerX, centerY, radius + 2, 0, 2 * Math.PI);
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#38bdf8';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(centerX, centerY, 26, 0, 2 * Math.PI);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#38bdf8';
      ctx.stroke();

      ctx.fillStyle = '#0284c7';
      ctx.font = '900 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('DRAAI', centerX, centerY);

      ctx.save();
      ctx.shadowColor = 'rgba(0,0,0,0.3)';
      ctx.shadowBlur = 4;
      ctx.beginPath();
      ctx.moveTo(width - 2, centerY - 14);
      ctx.lineTo(width - 30, centerY);
      ctx.lineTo(width - 2, centerY + 14);
      ctx.closePath();
      ctx.fillStyle = '#ef4444';
      ctx.fill();
      ctx.restore();
    },
    []
  );

  useEffect(() => {
    if (activeTab === 'teams' && setupMode === 'wheel') {
      drawWheel(rotationAngleRef.current, remainingPool, lastLandedPlayer?.id || null);
    }
  }, [activeTab, setupMode, remainingPool, lastLandedPlayer, drawWheel]);

  const handleSpinOnePlayer = () => {
    if (isSpinning) return;

    let activePool = remainingPool;
    if (pendingRemovalId) {
      activePool = remainingPool.filter(p => p.id !== pendingRemovalId);
      setRemainingPool(activePool);
      setPendingRemovalId(null);
    }

    if (activePool.length === 0) return;

    if (players.length < teamSize) {
      setStatusText(`Voeg minimaal ${teamSize} spelers toe voor deze teamgrootte!`);
      sounds.playTick(350);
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
    if (forwardDelta < 0.25) {
      forwardDelta += 2 * Math.PI;
    }

    const finalAngle = currentAngle + 4 * 2 * Math.PI + forwardDelta;
    const duration = 2400;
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
        const pitch = 550 + Math.floor((1 - progress) * 550);
        sounds.playTick(pitch);
      }

      drawWheel(currentAngleNow, activePool, null);

      if (progress < 1) {
        animationFrameRef.current = requestAnimationFrame(animate);
      } else {
        setIsSpinning(false);
        setLastLandedPlayer(chosenPlayer);
        setPendingRemovalId(chosenPlayer.id);
        drawWheel(finalAngle, activePool, chosenPlayer.id);
        sounds.playReveal();

        const nextPairing = [...currentPairing, chosenPlayer];
        const nextPoolAfterChosen = activePool.filter(p => p.id !== chosenPlayer.id);

        if (nextPairing.length === teamSize || nextPoolAfterChosen.length === 0) {
          // Verwijder eventueel lege startteams bij eerste rad-team
          const nonEmptyExisting = formedTeams.filter(t => t.playerNames.length > 0);
          const colorIndex = nonEmptyExisting.length % TEAM_COLORS.length;
          const newTeam: Team = {
            id: `team-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
            playerNames: nextPairing.map(p => p.name),
            color: TEAM_COLORS[colorIndex],
          };

          setFormedTeams([...nonEmptyExisting, newTeam]);
          setCurrentPairing([]);
          setStatusText(
            nextPoolAfterChosen.length === 0 ? 'Alle teams zijn compleet gevormd!' : ''
          );
        } else {
          setCurrentPairing(nextPairing);
          setStatusText('');
        }
      }
    };

    animationFrameRef.current = requestAnimationFrame(animate);
  };

  const handleAutoSpinAll = () => {
    if (isSpinning) return;
    const unassigned = [...unassignedPlayers];
    if (unassigned.length === 0 && currentPairing.length === 0) return;

    sounds.playReveal();
    const shuffled = shuffle(unassigned);
    const nonEmptyExisting = formedTeams.filter(t => t.playerNames.length > 0);
    const newTeams: Team[] = [];
    let currentNames = currentPairing.map(p => p.name);

    shuffled.forEach(player => {
      currentNames.push(player.name);
      if (currentNames.length === teamSize) {
        const colorIndex = (nonEmptyExisting.length + newTeams.length) % TEAM_COLORS.length;
        newTeams.push({
          id: `team-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
          playerNames: [...currentNames],
          color: TEAM_COLORS[colorIndex],
        });
        currentNames = [];
      }
    });

    if (currentNames.length > 0) {
      if (nonEmptyExisting.length > 0 || newTeams.length > 0) {
        const target =
          newTeams.length > 0
            ? newTeams[newTeams.length - 1]
            : nonEmptyExisting[nonEmptyExisting.length - 1];
        target.playerNames.push(...currentNames);
      } else {
        newTeams.push({
          id: `team-${Date.now()}`,
          playerNames: currentNames,
          color: TEAM_COLORS[0],
        });
      }
    }

    setFormedTeams([...nonEmptyExisting, ...newTeams]);
    setRemainingPool([]);
    setCurrentPairing([]);
    setPendingRemovalId(null);
    setLastLandedPlayer(null);
    setStatusText('');
  };

  const validTeams = formedTeams.filter(t => t.playerNames.length > 0);
  const hasIncompleteTeams =
    formedTeams.length === 0 || formedTeams.some(t => t.playerNames.length === 0);
  const canStartTeams = !hasIncompleteTeams && validTeams.length >= 1;

  const handleConfirmAndStart = () => {
    if (!canStartTeams) {
      setStatusText(
        validTeams.length === 0
          ? 'Deel eerst spelers in bij een team om te starten!'
          : 'Vul elk leeg team met minimaal 1 speler (of verwijder het lege team)!'
      );
      sounds.playTick(300);
      return;
    }
    saveRememberedPlayers(players.map(p => p.name));
    sounds.playReveal();
    onConfirmTeams(validTeams, players);
  };

  const getTeamTypeLabel = (size: number) => {
    if (size === 1) return 'Solo (1)';
    if (size === 2) return "Duo's (2)";
    if (size === 3) return "Trio's (3)";
    return `${size}-tallen (${size})`;
  };

  const totalAssigned = validTeams.reduce((sum, t) => sum + t.playerNames.length, 0);
  const allTeamsDone = players.length > 0 && totalAssigned === players.length && validTeams.length > 0;

  return (
    <div className="w-full max-w-xl mx-auto px-4 pb-28 pt-3 space-y-4">
      {/* Top Header */}
      <div className="wii-card px-2 py-1 sm:py-1.5 rounded-2xl border-2 border-white/95 shadow-sm flex items-center justify-between gap-2 bg-white/95 backdrop-blur-md">
        <button
          type="button"
          onClick={onBackToHome}
          className="wii-btn-white px-2.5 py-1 rounded-xl text-xs font-black flex items-center gap-1 active:scale-95 transition-all shadow-2xs shrink-0 cursor-pointer"
          title="Terug naar menu"
        >
          <ChevronLeft className="w-3.5 h-3.5 stroke-[2.5]" />
          <span className="hidden xs:inline">Terug</span>
        </button>

        <div className="flex items-center justify-center">
          <div className="wii-btn-green text-[#14300a] px-3 py-1.5 rounded-xl inline-flex items-center justify-center gap-1.5 font-black shadow-xs border-2 border-white transition-transform shrink-0 leading-none">
            <span className="text-[11px] sm:text-xs font-black uppercase tracking-wider leading-none flex items-center">
              SPELERS &amp; TEAMS
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled
          className="wii-btn-white px-2.5 py-1 rounded-xl text-xs font-black flex items-center gap-1 opacity-30 pointer-events-none shadow-2xs shrink-0 select-none cursor-not-allowed"
          title="Volgende"
        >
          <span className="hidden xs:inline">Volgende</span>
          <ChevronRight className="w-3.5 h-3.5 stroke-[2.5]" />
        </button>
      </div>

      {/* 2-Tab Bar: 1. Spelers | 2. Teams maken */}
      <div className="wii-card p-1 rounded-full border-2 border-white shadow-md flex items-center w-full">
        <button
          type="button"
          onClick={() => {
            setActiveTab('players');
            sounds.playTick(700);
          }}
          className={`flex-1 py-2.5 px-3 rounded-full text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'players'
              ? 'wii-btn-green text-[#14300a] shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Users className="w-3.5 h-3.5 shrink-0" />
          <span>1. Spelers ({players.length})</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('teams');
            sounds.playTick(700);
          }}
          className={`flex-1 py-2.5 px-3 rounded-full text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
            activeTab === 'teams'
              ? 'wii-btn-green text-[#14300a] shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Shuffle className="w-3.5 h-3.5 shrink-0" />
          <span>2. Teams maken ({validTeams.length})</span>
        </button>
      </div>

      {/* TAB 1: SPELERS */}
      {activeTab === 'players' && (
        <PlayerRoster
          players={players.map(p => p.name)}
          onChange={handleRosterChange}
          min={1}
          max={40}
          theme="light"
          title="Huidige spelers"
          hint="Automatisch beschikbaar in alle spellen"
          accentButtonClass="wii-btn-green text-[#14300a] border-emerald-500"
          onProceed={() => setActiveTab('teams')}
          proceedLabel="Door naar Teams maken"
          proceedButtonClass="wii-btn-green text-[#14300a] border-emerald-600"
        />
      )}

      {/* TAB 2: TEAMS MAKEN */}
      {activeTab === 'teams' && (
        <div className="space-y-3.5">
          {/* Team Size Selector */}
          <div className="wii-card rounded-3xl p-4 space-y-3 border-2 border-white shadow-md">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-4 h-4 text-sky-600" />
                Personen per team:
              </span>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={teamSize <= 1}
                  onClick={() => {
                    setTeamSize(Math.max(1, teamSize - 1));
                    sounds.playTick(600);
                  }}
                  className="w-8 h-8 rounded-full wii-btn-red disabled:opacity-30 font-black text-base flex items-center justify-center active:scale-90 cursor-pointer"
                >
                  -
                </button>
                <span className="text-base font-black text-slate-900 font-mono min-w-[24px] text-center">
                  {teamSize}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setTeamSize(teamSize + 1);
                    sounds.playTick(600);
                  }}
                  className="w-8 h-8 rounded-full wii-btn-green font-black text-base flex items-center justify-center active:scale-90 cursor-pointer"
                >
                  +
                </button>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {[1, 2, 3, 4].map(size => (
                <button
                  key={size}
                  type="button"
                  onClick={() => {
                    setTeamSize(size);
                    sounds.playTick(700);
                  }}
                  className={`py-2 rounded-2xl font-black text-xs transition-all shadow-xs cursor-pointer ${
                    teamSize === size ? 'wii-btn-green text-[#14300a]' : 'wii-btn-white'
                  }`}
                >
                  {getTeamTypeLabel(size)}
                </button>
              ))}
            </div>
          </div>

          {/* Sub-method switcher: Slepen & Random vs Rad van Fortuin */}
          <div className="wii-card p-1 rounded-full border-2 border-white shadow-sm flex items-center">
            <button
              type="button"
              onClick={() => {
                setSetupMode('manual');
                sounds.playTick(700);
              }}
              className={`flex-1 py-2 rounded-full text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                setupMode === 'manual'
                  ? 'bg-sky-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Hand className="w-3.5 h-3.5" />
              <span>Slepen &amp; Random</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSetupMode('wheel');
                sounds.playTick(700);
              }}
              className={`flex-1 py-2 rounded-full text-xs font-black flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                setupMode === 'wheel'
                  ? 'bg-sky-500 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Dices className="w-3.5 h-3.5" />
              <span>Via Rad van Fortuin</span>
            </button>
          </div>

          {setupMode === 'wheel' && (
            <div className="flex flex-col items-center justify-center py-2 space-y-3.5">
              <div
                onClick={() => {
                  if (!isSpinning && !allTeamsDone) {
                    handleSpinOnePlayer();
                  }
                }}
                role="button"
                tabIndex={0}
                aria-label="Draai het rad voor de volgende speler"
                className={`relative w-64 h-64 sm:w-72 sm:h-72 select-none ${
                  !allTeamsDone && !isSpinning
                    ? 'cursor-pointer active:scale-95 transition-transform group'
                    : ''
                }`}
              >
                <div
                  className={`absolute inset-0 rounded-full bg-sky-300/40 blur-2xl transition-opacity duration-300 pointer-events-none transform-gpu ${
                    isSpinning ? 'opacity-100 scale-105' : 'opacity-40 group-hover:opacity-75'
                  }`}
                />
                <canvas
                  ref={canvasRef}
                  width={288}
                  height={288}
                  className={`relative z-10 w-full h-full rounded-full transition-transform drop-shadow-xl transform-gpu ${
                    isSpinning ? 'scale-102' : ''
                  }`}
                />
              </div>

              {statusText && (
                <p className="text-xs text-slate-800 text-center font-bold px-4 bg-white/70 py-1.5 rounded-xl border border-white shadow-2xs">
                  {statusText}
                </p>
              )}

              {!allTeamsDone && (
                <div className="w-full flex gap-2">
                  <button
                    type="button"
                    onClick={handleSpinOnePlayer}
                    disabled={isSpinning || players.length === 0}
                    className="wii-btn-green flex-1 h-12 rounded-2xl font-black text-sm flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-transform cursor-pointer disabled:opacity-40"
                  >
                    <Shuffle className={`w-4 h-4 ${isSpinning ? 'animate-spin' : ''}`} />
                    <span>
                      {isSpinning
                        ? 'Het rad draait...'
                        : currentPairing.length === 0
                          ? 'Draai volgende speler'
                          : 'Draai teamgenoot!'}
                    </span>
                  </button>
                  {unassignedPlayers.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAutoSpinAll}
                      disabled={isSpinning}
                      className="wii-btn-white px-4 h-12 rounded-2xl font-black text-xs flex items-center gap-1.5 shadow-md cursor-pointer active:scale-95"
                      title="Verdeel de rest meteen"
                    >
                      <Dices className="w-4 h-4 text-amber-600" />
                      <span>Rest afmaken</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Drag-and-drop TeamAssigner (altijd beschikbaar om aan te passen!) */}
          <TeamAssigner
            allPlayers={players.map(p => p.name)}
            teams={assignableTeams}
            onChangeTeams={handleAssignTeamsChange}
            onAddTeam={handleCreateNewTeamManual}
            maxTeams={12}
            onRemoveTeam={handleDeleteTeam}
            minTeams={1}
            onChangeTeamColor={handleChangeTeamColor}
            colorPalette={TEAM_COLORS}
            onShuffleTeams={handleRandomizeTeams}
            shuffleLabel={`Random teams (${getTeamTypeLabel(teamSize)})`}
            onGoToPlayersTab={() => setActiveTab('players')}
            theme="light"
          />
        </div>
      )}

      {/* Start Button */}
      <div className="pt-2">
        <button
          type="button"
          disabled={!canStartTeams}
          onClick={handleConfirmAndStart}
          className="wii-btn-green w-full h-15 rounded-3xl font-black text-base flex items-center justify-center gap-2 shadow-lg active:scale-[0.98] transition-transform disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <span>
            {validTeams.length === 0
              ? 'Deel eerst spelers in bij een team'
              : hasIncompleteTeams
                ? 'Vul elk leeg team (of verwijder het)'
                : `Start Hole 1 (${validTeams.length} ${validTeams.length === 1 ? 'team' : 'teams'})`}
          </span>
          <ArrowRight className="w-5 h-5 stroke-[2.5]" />
        </button>
      </div>
    </div>
  );
}
