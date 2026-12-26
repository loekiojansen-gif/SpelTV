import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  GripVertical,
  Palette,
  Plus,
  RotateCcw,
  Shuffle,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { sounds } from '../../utils/audio';
import { shuffle } from './hooks';
import { PlayerBadge, useAvatarLookup } from './PlayerRoster';

export interface AssignableTeam {
  id: string;
  name: string;
  color: string;
  players: string[];
  badge?: string;
}

export type TeamAssignerTheme = 'light' | 'dark' | 'emerald';

interface TeamAssignerProps {
  allPlayers: string[];
  teams: AssignableTeam[];
  onChangeTeams: (teams: AssignableTeam[]) => void;
  onRenameTeam?: (teamId: string, name: string) => void;
  onAddTeam?: () => void;
  maxTeams?: number;
  onRemoveTeam?: (teamId: string) => void;
  minTeams?: number;
  onChangeTeamColor?: (teamId: string, color: string) => void;
  colorPalette?: string[];
  /** Optionele override voor de Random knop (bijv. Pub Golf berekent aantal teams uit teamgrootte) */
  onShuffleTeams?: () => void;
  shuffleLabel?: string;
  onGoToPlayersTab?: () => void;
  theme?: TeamAssignerTheme;
  hideClearButton?: boolean;
}

const THEME_CFG: Record<
  TeamAssignerTheme,
  {
    poolCard: string;
    poolActive: string;
    poolHeading: string;
    poolEmpty: string;
    teamCard: string;
    teamHover: string;
    teamChip: string;
    poolChip: string;
    mutedText: string;
    secondaryBtn: string;
  }
> = {
  light: {
    poolCard: 'bg-white border-4 border-slate-200 text-slate-900 shadow-lg',
    poolActive: 'border-sky-400 bg-sky-50/70 ring-2 ring-sky-300',
    poolHeading: 'text-slate-600',
    poolEmpty: 'text-slate-400',
    teamCard: 'bg-white border-4 border-slate-200 text-slate-900 shadow-md',
    teamHover: 'border-sky-400 ring-2 ring-sky-300 bg-sky-50/40',
    teamChip: 'bg-slate-100 border-2 border-slate-200 text-slate-900',
    poolChip: 'bg-sky-50 border-2 border-sky-200 text-sky-950',
    mutedText: 'text-slate-500',
    secondaryBtn: 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-300',
  },
  dark: {
    poolCard: 'bg-slate-900/90 border-2 border-slate-700 text-white shadow-xl',
    poolActive: 'border-sky-400 bg-sky-950/50 ring-2 ring-sky-400/60',
    poolHeading: 'text-slate-300',
    poolEmpty: 'text-slate-400',
    teamCard: 'bg-slate-900/90 border-2 border-slate-700 text-white shadow-lg',
    teamHover: 'border-sky-400 ring-2 ring-sky-400/60 bg-sky-950/35',
    teamChip: 'bg-slate-800 border-2 border-slate-600 text-white',
    poolChip: 'bg-slate-800 border-2 border-slate-600 text-white',
    mutedText: 'text-slate-400',
    secondaryBtn: 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600',
  },
  emerald: {
    poolCard: 'bg-emerald-950/75 border-2 border-emerald-700/70 text-white shadow-xl',
    poolActive: 'border-amber-400 bg-emerald-900/80 ring-2 ring-amber-400/60',
    poolHeading: 'text-emerald-200',
    poolEmpty: 'text-emerald-200/70',
    teamCard: 'bg-emerald-950/80 border-2 border-emerald-700/70 text-white shadow-lg',
    teamHover: 'border-amber-400 ring-2 ring-amber-400/60 bg-emerald-900/75',
    teamChip: 'bg-emerald-900/90 border-2 border-emerald-600/70 text-white',
    poolChip: 'bg-emerald-900/90 border-2 border-emerald-600/70 text-white',
    mutedText: 'text-emerald-200/80',
    secondaryBtn: 'bg-emerald-900/80 hover:bg-emerald-800 text-emerald-100 border-emerald-600/70',
  },
};

export const TeamAssigner: React.FC<TeamAssignerProps> = ({
  allPlayers,
  teams,
  onChangeTeams,
  onRenameTeam,
  onAddTeam,
  maxTeams = 8,
  onRemoveTeam,
  minTeams = 2,
  onChangeTeamColor,
  colorPalette,
  onShuffleTeams,
  shuffleLabel = 'Random teams maken',
  onGoToPlayersTab,
  theme = 'light',
  hideClearButton = false,
}) => {
  const styles = THEME_CFG[theme];
  const getAvatar = useAvatarLookup(allPlayers.join('|'));
  const [selectedPlayer, setSelectedPlayer] = useState<string | null>(null);
  const [openColorTeamId, setOpenColorTeamId] = useState<string | null>(null);

  const [dragState, setDragState] = useState<{
    player: string | null;
    fromTeamId: string; // 'unassigned' of team.id
    isDragging: boolean;
    pointerX: number;
    pointerY: number;
    hoverTargetId: string | null;
  }>({
    player: null,
    fromTeamId: 'unassigned',
    isDragging: false,
    pointerX: 0,
    pointerY: 0,
    hoverTargetId: null,
  });

  const dragOriginRef = useRef<{
    player: string;
    fromTeamId: string;
    x: number;
    y: number;
  } | null>(null);
  const dragJustEndedRef = useRef(false);

  // Welke spelers uit allPlayers zitten nog in geen enkel team?
  const assignedSet = useMemo(() => {
    const s = new Set<string>();
    teams.forEach(t => t.players.forEach(p => s.add(p.trim().toLowerCase())));
    return s;
  }, [teams]);

  const unassignedPlayers = useMemo(
    () => allPlayers.filter(p => !assignedSet.has(p.trim().toLowerCase())),
    [allPlayers, assignedSet]
  );

  // Als geselecteerde speler niet meer bestaat, opheffen
  useEffect(() => {
    if (
      selectedPlayer &&
      !allPlayers.some(p => p.toLowerCase() === selectedPlayer.toLowerCase()) &&
      !assignedSet.has(selectedPlayer.toLowerCase())
    ) {
      setSelectedPlayer(null);
    }
  }, [allPlayers, assignedSet, selectedPlayer]);

  const movePlayer = (playerName: string, targetTeamId: string) => {
    const norm = playerName.trim().toLowerCase();
    const cleaned = teams.map(t => ({
      ...t,
      players: t.players.filter(p => p.trim().toLowerCase() !== norm),
    }));

    if (targetTeamId === 'unassigned') {
      onChangeTeams(cleaned);
      sounds.playTick(520);
      setSelectedPlayer(null);
      return;
    }

    const updated = cleaned.map(t =>
      t.id === targetTeamId ? { ...t, players: [...t.players, playerName] } : t
    );
    onChangeTeams(updated);
    sounds.playTick(820);
    setSelectedPlayer(null);
  };

  // Pointer-based drag & drop (werkt op zowel muis als mobiel touchscreen)
  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const origin = dragOriginRef.current;
      if (!origin) return;

      const dist = Math.hypot(e.clientX - origin.x, e.clientY - origin.y);
      if (!dragState.isDragging && dist <= 6) return;

      if (dragState.isDragging) {
        e.preventDefault();
      }

      const el = document.elementFromPoint(e.clientX, e.clientY);
      const dropZone = el?.closest<HTMLElement>('[data-drop-team-id]');
      const hoverId = dropZone?.getAttribute('data-drop-team-id') ?? null;

      setDragState(prev => ({
        player: origin.player,
        fromTeamId: origin.fromTeamId,
        isDragging: true,
        pointerX: e.clientX,
        pointerY: e.clientY,
        hoverTargetId: hoverId ?? prev.hoverTargetId,
      }));
    };

    const handlePointerUp = () => {
      const origin = dragOriginRef.current;
      dragOriginRef.current = null;
      if (!origin) return;

      if (dragState.isDragging) {
        const target = dragState.hoverTargetId;
        if (target && target !== origin.fromTeamId) {
          movePlayer(origin.player, target);
        } else {
          sounds.playTick(450);
        }
        dragJustEndedRef.current = true;
        window.setTimeout(() => {
          dragJustEndedRef.current = false;
        }, 120);
      }

      setDragState({
        player: null,
        fromTeamId: 'unassigned',
        isDragging: false,
        pointerX: 0,
        pointerY: 0,
        hoverTargetId: null,
      });
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerUp);
    };
  });

  const handleChipPointerDown = (
    e: React.PointerEvent,
    player: string,
    fromTeamId: string
  ) => {
    // Voorkom starten van drag als op het verwijderkruisje wordt geklikt
    if ((e.target as HTMLElement).closest('button[data-no-drag="true"]')) return;
    if (e.button !== 0 && e.pointerType === 'mouse') return;

    dragOriginRef.current = {
      player,
      fromTeamId,
      x: e.clientX,
      y: e.clientY,
    };
  };

  const handleChipClick = (e: React.MouseEvent, player: string) => {
    e.stopPropagation();
    if (dragJustEndedRef.current) return;
    sounds.playTick(650);
    setSelectedPlayer(prev => (prev === player ? null : player));
  };

  const handleDefaultShuffle = () => {
    if (allPlayers.length === 0 || teams.length === 0) {
      sounds.playTick(300);
      return;
    }
    const shuffled = shuffle(allPlayers);
    const buckets: string[][] = teams.map(() => []);
    shuffled.forEach((name, idx) => {
      buckets[idx % teams.length].push(name);
    });
    onChangeTeams(
      teams.map((t, i) => ({
        ...t,
        players: buckets[i],
      }))
    );
    setSelectedPlayer(null);
    sounds.playFanfare();
  };

  const handleClearTeams = () => {
    onChangeTeams(teams.map(t => ({ ...t, players: [] })));
    setSelectedPlayer(null);
    sounds.playTick(450);
  };

  const totalAssigned = teams.reduce((sum, t) => sum + t.players.length, 0);

  return (
    <div className="space-y-3">
      {/* Actiebalk bovenin */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (onShuffleTeams) {
              onShuffleTeams();
              setSelectedPlayer(null);
            } else {
              handleDefaultShuffle();
            }
          }}
          disabled={allPlayers.length === 0}
          className="flex-1 min-w-[170px] py-2.5 px-3.5 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white font-black text-xs sm:text-sm border-2 border-sky-400/60 shadow-md flex items-center justify-center gap-2 cursor-pointer active:scale-98 transition-all disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <Shuffle className="w-4 h-4 shrink-0" />
          <span>{shuffleLabel}</span>
        </button>

        {!hideClearButton && totalAssigned > 0 && (
          <button
            type="button"
            onClick={handleClearTeams}
            className={`py-2.5 px-3 rounded-2xl border font-black text-xs flex items-center gap-1.5 cursor-pointer active:scale-95 transition-all whitespace-nowrap shrink-0 ${styles.secondaryBtn}`}
            title="Haal alle spelers terug naar Nog niet ingedeeld"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Leegmaken</span>
          </button>
        )}

        {onAddTeam && teams.length < maxTeams && (
          <button
            type="button"
            onClick={() => {
              sounds.playTick(700);
              onAddTeam();
            }}
            className={`py-2.5 px-3 rounded-2xl border font-black text-xs flex items-center gap-1 cursor-pointer active:scale-95 transition-all whitespace-nowrap shrink-0 ${styles.secondaryBtn}`}
          >
            <Plus className="w-3.5 h-3.5 shrink-0" />
            <span>Extra Team</span>
          </button>
        )}
      </div>

      {/* Instructie / geselecteerde speler banner */}
      {allPlayers.length > 0 && (
        <div
          className={`text-[11px] font-bold px-3 py-1.5 rounded-xl flex items-center justify-between gap-2 ${
            selectedPlayer
              ? 'bg-sky-500 text-white shadow-sm'
              : `${styles.mutedText} bg-slate-500/10`
          }`}
        >
          <span>
            {selectedPlayer
              ? `Gekozen: "${selectedPlayer}" — tik nu op een team om te plaatsen`
              : 'Sleep een speler naar een team, of tik eerst op een speler en dan op een team.'}
          </span>
          {selectedPlayer && (
            <button
              type="button"
              onClick={() => setSelectedPlayer(null)}
              className="font-black underline shrink-0 cursor-pointer"
            >
              Annuleer
            </button>
          )}
        </div>
      )}

      {/* Nog niet ingedeeld pool */}
      <div
        data-drop-team-id="unassigned"
        onClick={() => {
          if (selectedPlayer) movePlayer(selectedPlayer, 'unassigned');
        }}
        className={`rounded-3xl p-3.5 transition-all ${styles.poolCard} ${
          (dragState.isDragging && dragState.hoverTargetId === 'unassigned') ||
          (selectedPlayer !== null)
            ? styles.poolActive
            : ''
        }`}
      >
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${styles.poolHeading}`}>
            <Users className="w-4 h-4 shrink-0" />
            <span>Nog niet ingedeeld ({unassignedPlayers.length})</span>
          </span>
          {onGoToPlayersTab && (
            <button
              type="button"
              onClick={e => {
                e.stopPropagation();
                sounds.playTick(600);
                onGoToPlayersTab();
              }}
              className="text-[11px] font-black text-sky-500 hover:text-sky-400 flex items-center gap-1 cursor-pointer shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Spelers wijzigen</span>
            </button>
          )}
        </div>

        {allPlayers.length === 0 ? (
          <div className="text-center py-4 space-y-2">
            <p className={`text-xs font-bold ${styles.poolEmpty}`}>
              Er zijn nog geen spelers ingevuld.
            </p>
            {onGoToPlayersTab && (
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  onGoToPlayersTab();
                }}
                className="px-3.5 py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-white font-black text-xs cursor-pointer inline-flex items-center gap-1.5 shadow-sm"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>Vul eerst spelers in</span>
              </button>
            )}
          </div>
        ) : unassignedPlayers.length === 0 ? (
          <p className={`text-xs font-bold py-1.5 text-center ${styles.poolEmpty}`}>
            Alle {allPlayers.length} spelers zijn ingedeeld! Sleep ze gerust tussen teams.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {unassignedPlayers.map(player => {
              const isSelected = selectedPlayer === player;
              const isBeingDragged = dragState.isDragging && dragState.player === player;
              return (
                <div
                  key={player}
                  onPointerDown={e => handleChipPointerDown(e, player, 'unassigned')}
                  onClick={e => handleChipClick(e, player)}
                  className={`touch-none select-none inline-flex items-center gap-1.5 pl-1 pr-2.5 py-1 rounded-full text-xs font-black cursor-grab active:cursor-grabbing transition-all ${
                    styles.poolChip
                  } ${isSelected ? 'ring-2 ring-sky-400 scale-105 shadow-md' : 'hover:scale-[1.02]'} ${
                    isBeingDragged ? 'opacity-35' : ''
                  }`}
                >
                  <GripVertical className="w-3 h-3 opacity-45 shrink-0" />
                  <PlayerBadge name={player} avatar={getAvatar(player)} size={22} />
                  <span className="max-w-28 truncate">{player}</span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Team Kaarten */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {teams.map(team => {
          const isDropHovered =
            dragState.isDragging &&
            dragState.hoverTargetId === team.id &&
            dragState.fromTeamId !== team.id;

          return (
            <div
              key={team.id}
              data-drop-team-id={team.id}
              onClick={() => {
                if (selectedPlayer) movePlayer(selectedPlayer, team.id);
              }}
              className={`rounded-3xl p-3.5 transition-all relative ${styles.teamCard} ${
                isDropHovered ? styles.teamHover : ''
              } ${selectedPlayer ? 'cursor-pointer hover:border-sky-400/80' : ''}`}
            >
              {/* Team Header */}
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {onChangeTeamColor && colorPalette && colorPalette.length > 0 ? (
                    <div className="relative shrink-0">
                      <button
                        type="button"
                        data-no-drag="true"
                        onClick={e => {
                          e.stopPropagation();
                          setOpenColorTeamId(prev => (prev === team.id ? null : team.id));
                        }}
                        className="w-6 h-6 rounded-full border-2 border-white shadow-sm cursor-pointer flex items-center justify-center"
                        style={{ backgroundColor: team.color }}
                        title="Kies teamkleur"
                      >
                        <Palette className="w-3 h-3 text-white drop-shadow" />
                      </button>
                      {openColorTeamId === team.id && (
                        <div
                          onClick={e => e.stopPropagation()}
                          className="absolute left-0 top-8 z-30 p-1.5 rounded-2xl bg-white border-2 border-slate-200 shadow-xl flex flex-wrap gap-1 w-32"
                        >
                          {colorPalette.map(col => (
                            <button
                              key={col}
                              type="button"
                              onClick={() => {
                                onChangeTeamColor(team.id, col);
                                setOpenColorTeamId(null);
                                sounds.playTick(650);
                              }}
                              className={`w-6 h-6 rounded-full border-2 cursor-pointer ${
                                team.color === col ? 'border-slate-900 scale-110' : 'border-white'
                              }`}
                              style={{ backgroundColor: col }}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <span
                      className="w-4 h-4 rounded-full shrink-0 border border-white/60 shadow-xs"
                      style={{ backgroundColor: team.color }}
                    />
                  )}

                  {onRenameTeam ? (
                    <input
                      type="text"
                      value={team.name}
                      onClick={e => e.stopPropagation()}
                      onChange={e => onRenameTeam(team.id, e.target.value)}
                      maxLength={22}
                      aria-label="Teamnaam"
                      className="flex-1 min-w-0 px-2.5 py-1 rounded-xl text-xs font-black outline-none"
                    />
                  ) : (
                    <span className="font-black text-sm truncate">
                      {team.badge ? `${team.badge} ` : ''}
                      {team.name}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className="text-[11px] font-black px-2 py-0.5 rounded-full text-white shadow-xs"
                    style={{ backgroundColor: team.color }}
                  >
                    {team.players.length}
                  </span>
                  {onRemoveTeam && teams.length > minTeams && (
                    <button
                      type="button"
                      data-no-drag="true"
                      onClick={e => {
                        e.stopPropagation();
                        sounds.playTick(400);
                        onRemoveTeam(team.id);
                      }}
                      className="w-6 h-6 rounded-full bg-rose-500/15 hover:bg-rose-500 text-rose-500 hover:text-white flex items-center justify-center cursor-pointer transition-colors"
                      title="Team verwijderen"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Spelers in dit team */}
              <div
                className="min-h-[52px] rounded-2xl p-2 border-2 border-dashed flex flex-wrap items-start gap-1.5 transition-colors"
                style={{
                  borderColor: isDropHovered ? team.color : `${team.color}55`,
                  backgroundColor: isDropHovered ? `${team.color}22` : `${team.color}0f`,
                }}
              >
                {team.players.length === 0 ? (
                  <span className={`text-xs font-bold m-auto py-1 ${styles.mutedText}`}>
                    {selectedPlayer ? `Tik om "${selectedPlayer}" hier te zetten` : 'Sleep spelers hierheen'}
                  </span>
                ) : (
                  team.players.map(player => {
                    const isSelected = selectedPlayer === player;
                    const isBeingDragged = dragState.isDragging && dragState.player === player;
                    return (
                      <div
                        key={player}
                        onPointerDown={e => handleChipPointerDown(e, player, team.id)}
                        onClick={e => handleChipClick(e, player)}
                        className={`touch-none select-none inline-flex items-center gap-1.5 pl-1 pr-1.5 py-1 rounded-full text-xs font-black cursor-grab active:cursor-grabbing transition-all ${
                          styles.teamChip
                        } ${isSelected ? 'ring-2 ring-sky-400 scale-105 shadow-md' : ''} ${
                          isBeingDragged ? 'opacity-35' : ''
                        }`}
                      >
                        <GripVertical className="w-3 h-3 opacity-45 shrink-0" />
                        <PlayerBadge name={player} avatar={getAvatar(player)} size={20} />
                        <span className="max-w-24 truncate">{player}</span>
                        <button
                          type="button"
                          data-no-drag="true"
                          onClick={e => {
                            e.stopPropagation();
                            movePlayer(player, 'unassigned');
                          }}
                          aria-label={`${player} uit team halen`}
                          className="w-4 h-4 rounded-full bg-rose-500/15 hover:bg-rose-500 text-rose-500 hover:text-white flex items-center justify-center cursor-pointer"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Zwevende speler-chip tijdens het slepen */}
      {dragState.isDragging && dragState.player && (
        <div
          className="fixed pointer-events-none z-50 -translate-x-1/2 -translate-y-1/2 select-none"
          style={{ left: dragState.pointerX, top: dragState.pointerY }}
        >
          <div className="inline-flex items-center gap-2 pl-1.5 pr-3 py-1.5 rounded-full bg-slate-900 text-white border-2 border-sky-400 shadow-2xl scale-110">
            <PlayerBadge name={dragState.player} avatar={getAvatar(dragState.player)} size={24} />
            <span className="text-xs font-black">{dragState.player}</span>
          </div>
        </div>
      )}
    </div>
  );
};
