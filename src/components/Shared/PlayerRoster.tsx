import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ClipboardPaste, Plus, Trash2, Users, X } from 'lucide-react';
import { MiiAvatar } from '../../types';
import {
  loadMiiAvatars,
  loadRememberedPlayers,
  saveRememberedPlayers,
} from '../../utils/storage';
import { sounds } from '../../utils/audio';
import { MiiFace } from '../MiiMaker/MiiFace';
import { PlayerPickerDropdown } from '../MiiMaker/PlayerPickerDropdown';

const FALLBACK_COLORS = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b', '#a855f7', '#ec4899', '#14b8a6', '#f97316'];

function colorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  return FALLBACK_COLORS[hash % FALLBACK_COLORS.length];
}

/** Zoekt bij een spelersnaam het bijbehorende poppetje van het Spelers Pleintje. */
export function useAvatarLookup(refreshKey?: unknown) {
  const [avatarVersion, setAvatarVersion] = useState(0);

  useEffect(() => {
    const onUpdate = () => setAvatarVersion(v => v + 1);
    window.addEventListener('party_channels_avatars_updated', onUpdate);
    return () => window.removeEventListener('party_channels_avatars_updated', onUpdate);
  }, []);

  return useMemo(() => {
    const map = new Map<string, MiiAvatar>();
    loadMiiAvatars().forEach(avatar => map.set(avatar.name.trim().toLowerCase(), avatar));
    return (name: string) => map.get(name.trim().toLowerCase());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey, avatarVersion]);
}

interface PlayerBadgeProps {
  name: string;
  avatar?: MiiAvatar;
  size?: number;
  className?: string;
}

/** Rond hoofdje: het eigen poppetje als dat bestaat, anders een gekleurde initiaal. */
export const PlayerBadge: React.FC<PlayerBadgeProps> = ({ name, avatar, size = 32, className = '' }) => {
  if (avatar) {
    return (
      <span className={`inline-flex shrink-0 ${className}`} style={{ width: size, height: size }}>
        <MiiFace avatar={avatar} size={size} showBorder={false} />
      </span>
    );
  }
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-black text-white border-2 border-white shadow-sm ${className}`}
      style={{ width: size, height: size, backgroundColor: colorForName(name), fontSize: size * 0.42 }}
    >
      {name.trim().charAt(0).toUpperCase() || '?'}
    </span>
  );
};

export type PlayerRosterTheme = 'light' | 'dark' | 'emerald' | 'amber';

const THEME_STYLES: Record<
  PlayerRosterTheme,
  {
    card: string;
    heading: string;
    hint: string;
    chip: string;
    chipRemove: string;
    quickLabel: string;
    quickBtn: string;
    emptyText: string;
    secondaryBtn: string;
  }
> = {
  light: {
    card: 'bg-white border-4 border-slate-200 text-slate-950 shadow-lg',
    heading: 'text-slate-600',
    hint: 'text-slate-500',
    chip: 'bg-slate-100 border-2 border-slate-200 text-slate-800',
    chipRemove: 'bg-white hover:bg-rose-100 text-slate-400 hover:text-rose-600 border border-slate-200',
    quickLabel: 'text-slate-500',
    quickBtn: 'bg-sky-50 hover:bg-sky-100 text-sky-900 border-sky-200',
    emptyText: 'text-slate-400',
    secondaryBtn: 'bg-slate-100 hover:bg-slate-200 text-slate-700 border-slate-200',
  },
  dark: {
    card: 'bg-slate-900/90 border-2 border-slate-700/80 text-white shadow-xl',
    heading: 'text-slate-200',
    hint: 'text-slate-400',
    chip: 'bg-slate-800 border-2 border-slate-600 text-white',
    chipRemove: 'bg-slate-900 hover:bg-rose-600 text-slate-300 hover:text-white border border-slate-600',
    quickLabel: 'text-slate-400',
    quickBtn: 'bg-slate-800 hover:bg-slate-700 text-slate-100 border-slate-600',
    emptyText: 'text-slate-400',
    secondaryBtn: 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600',
  },
  emerald: {
    card: 'bg-emerald-950/75 border-2 border-emerald-700/70 text-white shadow-xl',
    heading: 'text-emerald-200',
    hint: 'text-emerald-300/80',
    chip: 'bg-emerald-900/90 border-2 border-emerald-600/70 text-white',
    chipRemove: 'bg-emerald-950 hover:bg-rose-600 text-emerald-200 hover:text-white border border-emerald-700',
    quickLabel: 'text-emerald-200/80',
    quickBtn: 'bg-emerald-900/70 hover:bg-emerald-800 text-emerald-50 border-emerald-600/60',
    emptyText: 'text-emerald-200/70',
    secondaryBtn: 'bg-emerald-900/80 hover:bg-emerald-800 text-emerald-100 border-emerald-600/60',
  },
  amber: {
    card: 'bg-white/95 border-4 border-amber-200 text-amber-950 shadow-lg',
    heading: 'text-amber-800',
    hint: 'text-amber-700/80',
    chip: 'bg-amber-50 border-2 border-amber-200 text-amber-950',
    chipRemove: 'bg-white hover:bg-rose-100 text-amber-500 hover:text-rose-600 border border-amber-200',
    quickLabel: 'text-amber-700',
    quickBtn: 'bg-amber-50 hover:bg-amber-100 text-amber-900 border-amber-300',
    emptyText: 'text-amber-700/60',
    secondaryBtn: 'bg-amber-100/80 hover:bg-amber-200/80 text-amber-900 border-amber-300',
  },
};

interface PlayerRosterProps {
  players: string[];
  onChange: (players: string[]) => void;
  min?: number;
  max?: number;
  title?: string;
  hint?: string;
  /** Tailwind klassen voor de "Toevoegen" knop, zodat het bij het kanaal past */
  accentButtonClass?: string;
  theme?: PlayerRosterTheme;
  onProceed?: () => void;
  proceedLabel?: string;
  proceedButtonClass?: string;
}

export const PlayerRoster: React.FC<PlayerRosterProps> = ({
  players,
  onChange,
  min = 0,
  max = 20,
  title = 'Spelers',
  hint,
  accentButtonClass = 'bg-blue-600 hover:bg-blue-500 text-white border-blue-700',
  theme = 'light',
  onProceed,
  proceedLabel = 'Door naar Teams indelen',
  proceedButtonClass = 'bg-sky-500 hover:bg-sky-400 text-white border-sky-600',
}) => {
  const [input, setInput] = useState('');
  const [showBatch, setShowBatch] = useState(false);
  const [batchText, setBatchText] = useState('');
  const [syncVersion, setSyncVersion] = useState(0);

  useEffect(() => {
    const bump = () => setSyncVersion(v => v + 1);
    window.addEventListener('party_channels_avatars_updated', bump);
    window.addEventListener('party_channels_remembered_updated', bump);
    return () => {
      window.removeEventListener('party_channels_avatars_updated', bump);
      window.removeEventListener('party_channels_remembered_updated', bump);
    };
  }, []);

  const getAvatar = useAvatarLookup(`${players.join('|')}-${syncVersion}`);
  const isFull = players.length >= max;
  const styles = THEME_STYLES[theme];

  // Bekenden (Mii poppetjes + eerder gebruikte spelers) die nog niet in de huidige lijst staan
  const quickSuggestions = useMemo(() => {
    const normalizedCurrent = new Set(players.map(p => p.trim().toLowerCase()));
    const avatars = loadMiiAvatars();
    const remembered = loadRememberedPlayers();
    const seen = new Set<string>();
    const list: Array<{ name: string; avatar?: MiiAvatar }> = [];

    avatars.forEach(av => {
      const key = av.name.trim().toLowerCase();
      if (!key || normalizedCurrent.has(key) || seen.has(key)) return;
      seen.add(key);
      list.push({ name: av.name.trim(), avatar: av });
    });

    remembered.forEach(name => {
      const key = name.trim().toLowerCase();
      if (!key || normalizedCurrent.has(key) || seen.has(key)) return;
      seen.add(key);
      list.push({ name: name.trim(), avatar: getAvatar(name) });
    });

    return list.slice(0, 10);
  }, [players, getAvatar, syncVersion]);

  const addPlayer = (rawName: string) => {
    const name = rawName.trim().slice(0, 18);
    if (!name || isFull) return;
    if (players.some(p => p.toLowerCase() === name.toLowerCase())) {
      sounds.playTick(300);
      return;
    }
    saveRememberedPlayers([name]);
    onChange([...players, name]);
    sounds.playTick(800);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Ondersteun ook komma-gescheiden invoer in één keer (bijv. "Daan, Sophie, Bram")
    if (input.includes(',')) {
      addBatchNames(input);
      setInput('');
      return;
    }
    addPlayer(input);
    setInput('');
  };

  const addBatchNames = (raw: string) => {
    const candidates = raw
      .split(/[\n,;]+/)
      .map(s => s.trim().slice(0, 18))
      .filter(Boolean);
    if (candidates.length === 0) return;

    const existing = new Set(players.map(p => p.toLowerCase()));
    const toAdd: string[] = [];
    for (const candidate of candidates) {
      if (players.length + toAdd.length >= max) break;
      const key = candidate.toLowerCase();
      if (!existing.has(key)) {
        existing.add(key);
        toAdd.push(candidate);
      }
    }
    if (toAdd.length > 0) {
      saveRememberedPlayers(toAdd);
      onChange([...players, ...toAdd]);
      sounds.playTick(850);
    } else {
      sounds.playTick(300);
    }
  };

  const handleBatchApply = () => {
    addBatchNames(batchText);
    setBatchText('');
    setShowBatch(false);
  };

  const removePlayer = (name: string) => {
    onChange(players.filter(p => p !== name));
    sounds.playTick(500);
  };

  const clearAll = () => {
    if (players.length === 0) return;
    onChange([]);
    sounds.playTick(400);
  };

  const missing = Math.max(0, min - players.length);

  return (
    <div className={`rounded-3xl p-4 ${styles.card}`}>
      <div className="flex items-center justify-between gap-2 mb-2.5 flex-wrap">
        <span className={`text-xs font-black uppercase tracking-wider flex items-center gap-1.5 ${styles.heading}`}>
          <Users className="w-4 h-4 shrink-0" />
          <span>
            {title} ({players.length})
          </span>
        </span>
        <div className="flex items-center gap-1.5">
          {missing > 0 ? (
            <span className="text-[11px] font-black text-rose-700 bg-rose-100 border border-rose-300 px-2 py-0.5 rounded-full">
              Nog {missing} nodig
            </span>
          ) : (
            hint && <span className={`text-[11px] font-bold text-right ${styles.hint}`}>{hint}</span>
          )}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <input
          type="text"
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder={isFull ? 'Maximum bereikt' : 'Naam (of meerdere met komma)...'}
          disabled={isFull}
          maxLength={80}
          enterKeyHint="done"
          className="flex-1 min-w-0 px-3 py-2.5 text-sm font-bold rounded-xl outline-none disabled:opacity-50"
        />
        <button
          type="submit"
          disabled={isFull || !input.trim()}
          className={`px-3 py-2.5 rounded-xl font-black text-xs flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap active:scale-95 transition-all border-2 disabled:opacity-40 disabled:cursor-not-allowed ${accentButtonClass}`}
        >
          <Plus className="w-4 h-4" />
          <span className="hidden min-[380px]:inline">Toevoegen</span>
        </button>
        {!isFull && (
          <PlayerPickerDropdown
            compact
            existingNames={players}
            buttonLabel="Kies"
            buttonClassName="px-2.5 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border-2 border-sky-300 whitespace-nowrap shrink-0"
            onSelectPlayer={name => addPlayer(name)}
          />
        )}
      </form>

      {/* Snelle knoppen: Plak lijst / Alles wissen */}
      <div className="flex items-center justify-between gap-2 mt-2 flex-wrap">
        <button
          type="button"
          onClick={() => {
            sounds.playTick(550);
            setShowBatch(v => !v);
          }}
          className={`text-[11px] font-black px-2.5 py-1 rounded-lg border flex items-center gap-1 cursor-pointer transition-colors ${styles.secondaryBtn}`}
        >
          <ClipboardPaste className="w-3 h-3" />
          <span>{showBatch ? 'Sluit plakvak' : 'Meerdere namen plakken'}</span>
        </button>

        {players.length > 0 && (
          <button
            type="button"
            onClick={clearAll}
            className="text-[11px] font-black px-2.5 py-1 rounded-lg border border-rose-300/60 bg-rose-500/10 hover:bg-rose-500/20 text-rose-500 flex items-center gap-1 cursor-pointer transition-colors"
          >
            <Trash2 className="w-3 h-3" />
            <span>Alles wissen</span>
          </button>
        )}
      </div>

      {showBatch && (
        <div className="mt-2.5 p-2.5 rounded-2xl bg-slate-500/10 border border-slate-400/25 space-y-2">
          <textarea
            value={batchText}
            onChange={e => setBatchText(e.target.value)}
            rows={3}
            placeholder="Plak namen (elke naam op een nieuwe regel of met komma's)..."
            className="w-full px-3 py-2 rounded-xl text-xs font-bold outline-none resize-none"
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setShowBatch(false)}
              className={`px-3 py-1.5 rounded-xl text-xs font-black border cursor-pointer ${styles.secondaryBtn}`}
            >
              Annuleren
            </button>
            <button
              type="button"
              disabled={!batchText.trim() || isFull}
              onClick={handleBatchApply}
              className={`px-3 py-1.5 rounded-xl text-xs font-black border-2 cursor-pointer disabled:opacity-40 ${accentButtonClass}`}
            >
              Allemaal toevoegen
            </button>
          </div>
        </div>
      )}

      {/* Huidige actieve spelers */}
      {players.length > 0 ? (
        <div className="flex flex-wrap gap-1.5 mt-3">
          {players.map(name => (
            <span
              key={name}
              className={`inline-flex items-center gap-1.5 pl-1 pr-1.5 py-1 rounded-full text-xs font-black ${styles.chip}`}
            >
              <PlayerBadge name={name} avatar={getAvatar(name)} size={24} />
              <span className="max-w-28 truncate">{name}</span>
              <button
                type="button"
                onClick={() => removePlayer(name)}
                aria-label={`${name} verwijderen`}
                className={`w-5 h-5 rounded-full flex items-center justify-center cursor-pointer ${styles.chipRemove}`}
              >
                <X className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      ) : (
        <p className={`text-xs font-bold mt-3 text-center ${styles.emptyText}`}>
          Typ een naam, plak een lijstje of tik hieronder op een bekende speler.
        </p>
      )}

      {/* 1-tik suggesties van het Spelers Pleintje & eerder gebruikte spelers */}
      {!isFull && quickSuggestions.length > 0 && (
        <div className="mt-3 pt-2.5 border-t border-slate-400/20">
          <div className={`text-[10px] font-black uppercase tracking-wider mb-1.5 ${styles.quickLabel}`}>
            Snel toevoegen (tik):
          </div>
          <div className="flex flex-wrap gap-1.5">
            {quickSuggestions.map(item => (
              <button
                key={item.name}
                type="button"
                onClick={() => addPlayer(item.name)}
                className={`inline-flex items-center gap-1.5 pl-1 pr-2 py-1 rounded-full border text-[11px] font-black cursor-pointer active:scale-95 transition-transform ${styles.quickBtn}`}
              >
                <PlayerBadge name={item.name} avatar={item.avatar} size={20} />
                <span className="max-w-24 truncate">+ {item.name}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {onProceed && (
        <button
          type="button"
          onClick={() => {
            sounds.playTick(750);
            onProceed();
          }}
          className={`w-full mt-3.5 py-2.5 px-4 rounded-2xl border-2 font-black text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer active:scale-[0.98] transition-all shadow-sm ${proceedButtonClass}`}
        >
          <span>{proceedLabel}</span>
          <ArrowRight className="w-4 h-4 shrink-0" />
        </button>
      )}
    </div>
  );
};
