import { useEffect, useState } from "react";
import { Clock3, SlidersHorizontal, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { clearHistory, loadSettings, pruneHistory, saveSettings } from "@/lib/browser-history";

type Settings = ReturnType<typeof loadSettings>;

export function SettingsView() {
  const [settings, setSettings] = useState<Settings>({ retentionHours: 24, quality: "high", brushSize: 24 });
  const [cleared, setCleared] = useState(false);

  useEffect(() => setSettings(loadSettings()), []);

  function update(next: Settings) {
    setSettings(next);
    saveSettings(next);
  }

  async function removeHistory() {
    await clearHistory();
    setCleared(true);
  }

  return (
    <div className="space-y-8">
      <section className="grid gap-2 sm:grid-cols-[220px_1fr] sm:items-center">
        <label className="text-sm font-semibold text-studio-ink" htmlFor="page-quality">Image quality</label>
        <div>
          <select id="page-quality" value={settings.quality} onChange={(event) => update({ ...settings, quality: event.target.value as Settings["quality"] })} className="h-10 w-full rounded-xl border border-studio-line bg-studio-paper px-3 text-sm text-studio-ink outline-none focus:border-studio-brand sm:max-w-sm">
            <option value="medium">Balanced</option><option value="high">High quality</option><option value="max">Maximum detail</option>
          </select>
          <p className="mt-2 text-xs text-studio-muted">Affects future edits. Maximum detail may take longer.</p>
        </div>
      </section>
      <section className="grid gap-2 sm:grid-cols-[220px_1fr] sm:items-center">
        <label className="flex items-center gap-2 text-sm font-semibold text-studio-ink" htmlFor="page-retention"><Clock3 className="size-4 text-studio-brand" />History retention</label>
        <div>
          <select id="page-retention" value={settings.retentionHours} onChange={(event) => { const retentionHours = Number(event.target.value); update({ ...settings, retentionHours }); void pruneHistory(retentionHours); }} className="h-10 w-full rounded-xl border border-studio-line bg-studio-paper px-3 text-sm text-studio-ink outline-none focus:border-studio-brand sm:max-w-sm">
            <option value={24}>24 hours</option><option value={72}>3 days</option><option value={168}>7 days</option>
          </select>
          <p className="mt-2 text-xs text-studio-muted">Recent results are stored in this browser only and removed automatically.</p>
        </div>
      </section>
      <section className="grid gap-2 sm:grid-cols-[220px_1fr] sm:items-center">
        <label className="flex items-center gap-2 text-sm font-semibold text-studio-ink"><SlidersHorizontal className="size-4 text-studio-brand" />Brush size</label>
        <div className="flex max-w-sm items-center gap-4"><Slider aria-label="Brush size" value={[settings.brushSize]} min={8} max={56} step={1} onValueChange={([size]) => update({ ...settings, brushSize: size ?? 24 })} /><span className="w-12 text-right text-xs tabular-nums text-studio-muted">{settings.brushSize}px</span></div>
      </section>
      <section className="flex flex-col justify-between gap-4 border-t border-studio-line pt-7 sm:flex-row sm:items-center">
        <div><h2 className="text-sm font-semibold text-studio-ink">Clear recent edits</h2><p className="mt-1 text-xs text-studio-muted">Delete saved originals and results from this browser.</p></div>
        <Button type="button" variant="outline" className="h-10 rounded-xl border-studio-line text-xs font-semibold" onClick={() => void removeHistory()} disabled={cleared}><Trash2 className="size-3.5" />{cleared ? "History cleared" : "Clear history"}</Button>
      </section>
      <p className="rounded-xl border border-studio-success-line bg-studio-success-soft px-4 py-3 text-xs leading-5 text-studio-brand-deep">This browser stores your settings locally. Image uploads and results are sent to Lovable AI only when you request analysis or removal.</p>
    </div>
  );
}