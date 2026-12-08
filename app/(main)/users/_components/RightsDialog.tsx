'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { createClient } from '@/utils/supabase/client';

type Right = {
  right_code: string;
  module: string;
  description: string;
  sort_order: number;
};

type RightsUser = {
  id: string;
  email: string;
  role: string;
};

type Props = {
  user: RightsUser;
  onClose: () => void;
  onToast: (type: 'success' | 'error', text: string) => void;
};

// Ayos ng mga module sa dialog (ayon sa Student Guide §3.8)
const MODULE_ORDER = [
  'Customer',
  'Product',
  'Human Resources',
  'Sales',
  'Reports',
];

const MODULE_LABEL: Record<string, string> = {
  Customer: 'Customer Management',
  Product: 'Product Management',
  'Human Resources': 'Human Resources',
  Sales: 'Sales',
  Reports: 'Reports',
};

function sameSet(a: Set<string>, b: Set<string>) {
  if (a.size !== b.size) return false;
  for (const v of a) if (!b.has(v)) return false;
  return true;
}

export default function RightsDialog({ user, onClose, onToast }: Props) {
  const supabase = useMemo(() => createClient(), []);

  const [rights, setRights] = useState<Right[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [initial, setInitial] = useState<Set<string>>(new Set());
  const [enabledModules, setEnabledModules] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Itago ang pinakabagong onToast para hindi mag-reload ang rights sa bawat render ng parent
  const toastRef = useRef(onToast);
  useEffect(() => {
    toastRef.current = onToast;
  });

  // Kunin ang listahan ng rights at ang kasalukuyang rights ng user
  useEffect(() => {
    let cancelled = false;

    async function load() {
      const [rightsRes, userRightsRes] = await Promise.all([
        supabase
          .from('rights')
          .select('right_code, module, description, sort_order'),
        supabase
          .from('user_rights')
          .select('right_code')
          .eq('user_id', user.id),
      ]);

      if (cancelled) return;

      if (rightsRes.error || userRightsRes.error) {
        const msg = rightsRes.error?.message ?? userRightsRes.error?.message;
        toastRef.current('error', `Nabigong kunin ang rights: ${msg}`);
        setLoading(false);
        return;
      }

      const all = (rightsRes.data ?? []) as Right[];
      const current = new Set(
        (userRightsRes.data ?? []).map((r) => r.right_code as string)
      );
      const modulesOn = new Set(
        all.filter((r) => current.has(r.right_code)).map((r) => r.module)
      );

      setRights(all);
      setSelected(current);
      setInitial(new Set(current));
      setEnabledModules(modulesOn);
      setLoading(false);
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [supabase, user.id]);

  // Isara gamit ang Escape key
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, saving]);

  const grouped = useMemo(() => {
    const map = new Map<string, Right[]>();
    for (const r of rights) {
      if (!map.has(r.module)) map.set(r.module, []);
      map.get(r.module)!.push(r);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.sort_order - b.sort_order);
    }
    const known = MODULE_ORDER.filter((m) => map.has(m));
    const extra = [...map.keys()].filter((m) => !MODULE_ORDER.includes(m));
    return [...known, ...extra].map((m) => ({ module: m, items: map.get(m)! }));
  }, [rights]);

  const dirty = !sameSet(selected, initial);

  const toggleModule = (module: string, items: Right[], on: boolean) => {
    setEnabledModules((prev) => {
      const next = new Set(prev);
      if (on) next.add(module);
      else next.delete(module);
      return next;
    });
    if (!on) {
      // Kapag pinatay ang module, alisin lahat ng rights sa ilalim nito
      setSelected((prev) => {
        const next = new Set(prev);
        items.forEach((i) => next.delete(i.right_code));
        return next;
      });
    }
  };

  const toggleRight = (code: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const selectAll = (module: string, items: Right[]) => {
    setEnabledModules((prev) => new Set(prev).add(module));
    setSelected((prev) => {
      const next = new Set(prev);
      items.forEach((i) => next.add(i.right_code));
      return next;
    });
  };

  const selectNone = (items: Right[]) => {
    setSelected((prev) => {
      const next = new Set(prev);
      items.forEach((i) => next.delete(i.right_code));
      return next;
    });
  };

  const handleSave = async () => {
    setSaving(true);
    const { error } = await supabase.rpc('save_user_rights', {
      target_user: user.id,
      codes: [...selected],
    });
    setSaving(false);

    if (error) {
      onToast('error', `Nabigong i-save ang rights: ${error.message}`);
      return;
    }

    onToast('success', `Na-save ang rights ni ${user.email}.`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="rights-dialog-title"
    >
      <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between p-6 pb-3">
          <div>
            <h2
              id="rights-dialog-title"
              className="text-xl font-bold text-white"
            >
              Rights — {user.email}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              Role: <span className="uppercase">{user.role}</span>. I-tick ang
              module para i-on, tapos piliin ang mga puwede niyang gawin.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
            className="text-slate-400 hover:text-white text-lg leading-none cursor-pointer disabled:opacity-50"
          >
            ✕
          </button>
        </div>

        <div className="overflow-y-auto px-6 pb-2 space-y-4">
          {loading ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Loading rights...
            </p>
          ) : grouped.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              Walang nakitang rights. I-check kung na-run na ang SQL.
            </p>
          ) : (
            grouped.map(({ module, items }) => {
              const on = enabledModules.has(module);
              return (
                <fieldset
                  key={module}
                  className="border border-slate-800 rounded-lg p-4 bg-slate-950/40"
                >
                  <div className="flex items-center justify-between mb-3">
                    <label className="flex items-center gap-2 text-sm font-semibold text-white cursor-pointer">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={(e) =>
                          toggleModule(module, items, e.target.checked)
                        }
                        className="h-4 w-4 accent-emerald-500"
                      />
                      {MODULE_LABEL[module] ?? module}
                    </label>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => selectAll(module, items)}
                        className="px-2 py-1 rounded text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer"
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => selectNone(items)}
                        disabled={!on}
                        className="px-2 py-1 rounded text-xs bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        None
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2">
                    {items.map((r) => (
                      <label
                        key={r.right_code}
                        className={`flex items-center gap-2 text-sm ${
                          on
                            ? 'text-slate-200 cursor-pointer'
                            : 'text-slate-600 cursor-not-allowed'
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!on}
                          checked={selected.has(r.right_code)}
                          onChange={() => toggleRight(r.right_code)}
                          className="h-4 w-4 accent-emerald-500"
                        />
                        {r.description}
                      </label>
                    ))}
                  </div>
                </fieldset>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between gap-3 p-6 pt-4 border-t border-slate-800">
          <span className="text-xs text-slate-500">
            {selected.size} right{selected.size === 1 ? '' : 's'} selected
            {dirty ? ' · may hindi pa na-save' : ''}
          </span>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-sm rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving || loading || !dirty}
              className="px-4 py-2 text-sm rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-medium cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {saving ? 'Saving...' : 'Save Rights'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}