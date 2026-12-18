import { useMemo, useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { SafeAreaTopScrim, setFailureNoticeText } from "@hatch/space-sdk/client";
import { MapViewer } from "@hatch/space-sdk/map";
import {
Award, Binoculars, Bird, Bug, Camera, Check, ChevronRight, CircleCheck,
Compass, Fish, Flower2, Footprints, Heart, ImagePlus, Landmark, Leaf,
MapPin, Mountain, PawPrint, Pencil, Plus, Rabbit, Search, Sparkles,
Stamp, Trash2, Trees, Trophy, X,
} from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api, type ApiResponse } from "./api";

const FIELDS = actionFields<typeof Actions>();

setFailureNoticeText((_error, message) => `操作没成功：${message}`);

type State = ApiResponse<typeof api, "getState">;
type Memorial = State["memorials"][number];
type Dex = State["dex"][number];
type StampItem = State["stamps"][number];
type Tab = "home" | "memorial" | "dex" | "stamps" | "map";
type PhotoChange =
  | undefined
  | null
  | { dataBase64: string; mimeType: string; previewUrl: string };

const MOODS = ["开心", "治愈", "兴奋", "平静", "感动", "疲惫但值得"];
const CATEGORIES = ["植物", "鸟类", "昆虫", "哺乳", "水生", "菌菇", "其他"];
const RARITIES = ["常见", "少见", "稀有", "传说"];
const STAMP_KINDS = ["景点", "车站", "博物馆", "展览", "活动", "其他"];

const CATEGORY_ICON: Record<string, ReactNode> = {
  植物: <Leaf size={22} />,
  鸟类: <Bird size={22} />,
  昆虫: <Bug size={22} />,
  哺乳: <Rabbit size={22} />,
  水生: <Fish size={22} />,
  菌菇: <Flower2 size={22} />,
  其他: <PawPrint size={22} />,
};

const RARITY_STYLE: Record<string, string> = {
  常见: "bg-[var(--surface-2)] text-[var(--dim)]",
  少见: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200",
  稀有: "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-200",
  传说: "bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200",
};

function todayStr(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function fmtDate(date: string): string {
  if (!date) return "未记日期";
  const [y = "", m = "", d = ""] = date.split("-");
  return `${y}年${Number(m)}月${Number(d)}日`;
}

async function fileToPhoto(file: File): Promise<{ dataBase64: string; mimeType: string; previewUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("这张照片读不出来，换一张 JPG 或 PNG 试试"));
      el.src = objectUrl;
    });
    const maxSide = 1280;
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) throw new Error("照片处理失败，请重试");
    ctx2d.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    const dataBase64 = dataUrl.split(",")[1] ?? "";
    if (!dataBase64) throw new Error("照片处理失败，请重试");
    return { dataBase64, mimeType: "image/jpeg", previewUrl: dataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function parseCoord(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

interface Badge {
  name: string;
  desc: string;
  icon: ReactNode;
  unlocked: boolean;
  progress: string;
}

function computeBadges(state: State): Badge[] {
  const mem = state.memorials.filter((m) => !m.isExample);
  const dex = state.dex.filter((d) => !d.isExample && d.status === "collected");
  const stamps = state.stamps.filter((s) => !s.isExample);
  const gotStamps = stamps.filter((s) => s.collected);
  const moods = new Set(mem.map((m) => m.mood));
  const places = new Set(
    [...mem, ...dex, ...gotStamps].map((e) => e.place.trim()).filter(Boolean),
  );
  const byCat = (c: string) => dex.filter((d) => d.category === c).length;
  const cats = new Set(dex.map((d) => d.category));
  const rare = dex.filter((d) => d.rarity === "稀有" || d.rarity === "传说").length;
  const defs: Array<[string, string, ReactNode, number, number]> = [
    ["初次出发", "记下第一张外出纪念照", <Footprints size={20} />, mem.length, 1],
    ["外出记录者", "纪念照达到 5 张", <Camera size={20} />, mem.length, 5],
    ["远行者", "纪念照达到 15 张", <Mountain size={20} />, mem.length, 15],
    ["心情收藏家", "收集 4 种不同心情", <Heart size={20} />, moods.size, 4],
    ["初次收录", "图鉴收录第一个物种", <Binoculars size={20} />, dex.length, 1],
    ["植物猎手", "收录 3 种植物", <Leaf size={20} />, byCat("植物"), 3],
    ["观鸟者", "收录 3 种鸟类", <Bird size={20} />, byCat("鸟类"), 3],
    ["昆虫收藏家", "收录 3 种昆虫", <Bug size={20} />, byCat("昆虫"), 3],
    ["博物学家", "图鉴覆盖 4 个类别", <Trees size={20} />, cats.size, 4],
    ["稀有发现", "遇见稀有或传说物种", <Sparkles size={20} />, rare, 1],
    ["图鉴大师", "图鉴收录达到 20 种", <Trophy size={20} />, dex.length, 20],
    ["第一枚章", "盖到第一枚纪念章", <Stamp size={20} />, gotStamps.length, 1],
    ["集章达人", "集齐 5 枚纪念章", <Award size={20} />, gotStamps.length, 5],
    ["足迹遍布", "在 5 个不同地点留下记录", <Compass size={20} />, places.size, 5],
  ];
  const badges = defs.map(([name, desc, icon, cur, goal]) => ({
    name, desc, icon,
    unlocked: cur >= goal,
    progress: `${Math.min(cur, goal)}/${goal}`,
  }));
  badges.push({
    name: "满册",
    desc: "印章册全部盖满",
    icon: <Landmark size={20} />,
    unlocked: stamps.length > 0 && gotStamps.length === stamps.length,
    progress: `${gotStamps.length}/${stamps.length}`,
  });
  return badges;
}

function Chip({
  active, onClick, children, label,
}: {
  active: boolean; onClick: () => void; children: ReactNode; label?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={active}
      onClick={onClick}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-sm transition-colors ${
        active
          ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]"
          : "border-[var(--border)] bg-[var(--surface)] text-[var(--dim)]"
      }`}
    >
      {children}
    </button>
  );
}

function Sheet({
  title, onClose, children,
}: {
  title: string; onClose: () => void; children: ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-black/45 sm:items-center" role="dialog" aria-label={title}>
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-[var(--surface)] pb-safe shadow-xl sm:rounded-3xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-dashed border-[var(--border)] bg-[var(--surface)] px-5 py-3">
          <h2 className="font-serif text-lg font-bold text-[var(--text)]">{title}</h2>
          <button type="button" aria-label="关闭" onClick={onClose} className="rounded-full p-2 text-[var(--dim)]">
            <X size={20} />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
      </div>
    </div>
  );
}

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-[var(--text)]">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-[var(--dim)]">{hint}</span> : null}
    </label>
  );
}

const inputCls =
  "w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 text-base text-[var(--text)] outline-none focus:border-[var(--accent)]";

function PhotoPicker({
  label, existingUrl, change, onChange,
}: {
  label: string;
  existingUrl: string | null;
  change: PhotoChange;
  onChange: (c: PhotoChange) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState("");
  const preview = change === null ? null : change ? change.previewUrl : existingUrl;
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    try {
      onChange(await fileToPhoto(file));
    } catch (err) {
      setError(err instanceof Error ? err.message : "照片处理失败");
    }
  };
  return (
    <div>
      <span className="mb-1 block text-sm font-medium text-[var(--text)]">{label}</span>
      <input ref={inputRef} type="file" accept="image/*" aria-label={label} className="hidden" onChange={pick} />
      {preview ? (
        <div className="relative overflow-hidden rounded-xl border border-[var(--border)]">
          <img src={preview} alt={`${label}预览`} className="h-44 w-full object-cover" />
          <div className="absolute right-2 top-2 flex gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="rounded-full bg-black/55 px-3 py-1.5 text-sm text-white"
            >
              换一张
            </button>
            <button
              type="button"
              aria-label={`移除${label}`}
              onClick={() => onChange(null)}
              className="rounded-full bg-black/55 p-1.5 text-white"
            >
              <Trash2 size={16} />
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="flex h-28 w-full flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface-2)] text-[var(--dim)]"
        >
          <ImagePlus size={24} />
          <span className="text-sm">添加照片</span>
        </button>
      )}
      {error ? <p className="mt-1 text-sm text-[var(--stamp)]">{error}</p> : null}
    </div>
  );
}

function CoordFields({
  lat, lng, setLat, setLng,
}: {
  lat: string; lng: string; setLat: (v: string) => void; setLng: (v: string) => void;
}) {
  return (
    <div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="纬度（可选）">
          <input aria-label="纬度" inputMode="decimal" placeholder="如 30.2741" className={inputCls} value={lat} onChange={(e) => setLat(e.target.value)} />
        </Field>
        <Field label="经度（可选）">
          <input aria-label="经度" inputMode="decimal" placeholder="如 120.1551" className={inputCls} value={lng} onChange={(e) => setLng(e.target.value)} />
        </Field>
      </div>
      <p className="mt-1 text-xs text-[var(--dim)]">填了坐标就会出现在「地图」页的标记里。在地图 App 里长按地点通常能看到坐标。</p>
    </div>
  );
}

function ExampleTag() {
  return (
    <span className="rounded bg-[var(--gold)] px-1.5 py-0.5 text-xs font-medium text-white">示例</span>
  );
}

function EmptyState({ icon, text, actionLabel, onAction }: {
  icon: ReactNode; text: string; actionLabel: string; onAction: () => void;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-6 py-10 text-center">
      <div className="text-[var(--dim)]">{icon}</div>
      <p className="text-sm leading-relaxed text-[var(--dim)]">{text}</p>
      <button
        type="button"
        onClick={onAction}
        className="rounded-full bg-[var(--accent)] px-5 py-2.5 font-medium text-[var(--on-accent)]"
      >
        {actionLabel}
      </button>
    </div>
  );
}

function CompareSlider({ targetUrl, actualUrl, name }: {
  targetUrl: string; actualUrl: string; name: string;
}) {
  const [pos, setPos] = useState(50);
  return (
    <div>
      <div className="relative overflow-hidden rounded-xl border border-[var(--border)]">
        <img src={targetUrl} alt={`${name}目标图`} className="h-64 w-full object-cover" />
        <div className="absolute inset-0 overflow-hidden" style={{ width: `${pos}%` }}>
          <img
            src={actualUrl}
            alt={`${name}实拍图`}
            className="h-64 max-w-none object-cover"
            style={{ width: `${10000 / Math.max(pos, 1)}%` }}
          />
        </div>
        <div className="absolute inset-y-0 w-0.5 bg-white shadow" style={{ left: `${pos}%` }} />
        <span className="absolute left-2 top-2 rounded bg-black/55 px-2 py-0.5 text-xs text-white">实拍</span>
        <span className="absolute right-2 top-2 rounded bg-black/55 px-2 py-0.5 text-xs text-white">目标</span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={pos}
        aria-label="照片比对滑杆"
        onChange={(e) => setPos(Number(e.target.value))}
        className="mt-2 w-full accent-[var(--stamp)]"
      />
      <p className="text-center text-xs text-[var(--dim)]">拖动滑杆比对实拍与目标图</p>
    </div>
  );
}

function useInvalidate() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ["state"] });
}

function photoArg(change: PhotoChange) {
  if (change === undefined) return undefined;
  if (change === null) return null;
  return { dataBase64: change.dataBase64, mimeType: change.mimeType };
}

function SaveBar({ saving, error, onSave, saveLabel }: {
  saving: boolean; error: string; onSave: () => void; saveLabel: string;
}) {
  return (
    <div className="mt-5">
      {error ? <p role="alert" className="mb-2 text-sm text-[var(--stamp)]">{error}</p> : null}
      <button
        type="button"
        disabled={saving}
        onClick={onSave}
        className="w-full rounded-full bg-[var(--accent)] py-3 text-base font-medium text-[var(--on-accent)] disabled:opacity-50"
      >
        {saving ? "保存中…" : saveLabel}
      </button>
    </div>
  );
}

function MemorialForm({ initial, onDone }: { initial: Memorial | null; onDone: () => void }) {
  const invalidate = useInvalidate();
  const [title, setTitle] = useState(initial?.title.replace(/^示例 · /, "") ?? "");
  const [date, setDate] = useState(initial?.date || todayStr());
  const [place, setPlace] = useState(initial?.place.replace(/^示例地点 · /, "") ?? "");
  const [mood, setMood] = useState(initial?.mood ?? "开心");
  const [companions, setCompanions] = useState(initial?.companions ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [favorite, setFavorite] = useState(initial?.favorite ?? false);
  const [photo, setPhoto] = useState<PhotoChange>(undefined);
  const [lat, setLat] = useState(initial?.lat != null ? String(initial.lat) : "");
  const [lng, setLng] = useState(initial?.lng != null ? String(initial.lng) : "");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api.saveMemorial({
        id: initial?.id,
        title: title.trim(), date, place: place.trim(), mood,
        companions: companions.trim(), note: note.trim(),
        photo: photoArg(photo),
        lat: parseCoord(lat), lng: parseCoord(lng), favorite,
      }),
    onSuccess: () => { invalidate(); onDone(); },
    onError: (e) => setError(e instanceof Error ? e.message : "保存失败，请重试"),
  });
  const submit = () => {
    if (!title.trim()) { setError("请填写标题，比如「河边野餐的下午」"); return; }
    if ((lat.trim() && parseCoord(lat) === null) || (lng.trim() && parseCoord(lng) === null)) {
      setError("坐标要填数字，比如纬度 30.2741、经度 120.1551"); return;
    }
    setError("");
    save.mutate();
  };
  return (
    <div className="space-y-4">
      <PhotoPicker label="纪念照" existingUrl={initial?.photoUrl ?? null} change={photo} onChange={setPhoto} />
      <Field label="标题">
        <input {...FIELDS.saveMemorial.title} aria-label="标题" placeholder="这次外出最想记住的是什么" className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="日期">
          <input aria-label="日期" type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="地点">
          <input {...FIELDS.saveMemorial.place} aria-label="地点" placeholder="去了哪里" className={inputCls} value={place} onChange={(e) => setPlace(e.target.value)} />
        </Field>
      </div>
      <div>
        <span className="mb-1.5 block text-sm font-medium text-[var(--text)]">心情</span>
        <div className="flex flex-wrap gap-2">
          {MOODS.map((m) => (
            <Chip key={m} active={mood === m} onClick={() => setMood(m)} label={`心情 ${m}`}>{m}</Chip>
          ))}
        </div>
      </div>
      <Field label="同行的人（可选）">
        <input {...FIELDS.saveMemorial.companions} aria-label="同行的人" placeholder="和谁一起去的" className={inputCls} value={companions} onChange={(e) => setCompanions(e.target.value)} />
      </Field>
      <Field label="小记（可选）">
        <textarea {...FIELDS.saveMemorial.note} aria-label="小记" rows={3} placeholder="当时发生了什么、天气如何、有什么小插曲" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <CoordFields lat={lat} lng={lng} setLat={setLat} setLng={setLng} />
      <label className="flex items-center gap-2 text-sm text-[var(--text)]">
        <input type="checkbox" checked={favorite} onChange={(e) => setFavorite(e.target.checked)} className="h-5 w-5 accent-[var(--stamp)]" />
        标为珍藏
      </label>
      <SaveBar saving={save.isPending} error={error} onSave={submit} saveLabel={initial ? "保存修改" : "收进纪念册"} />
    </div>
  );
}

function DexForm({ initial, onDone }: { initial: Dex | null; onDone: () => void }) {
  const invalidate = useInvalidate();
  const [name, setName] = useState(initial?.name.replace(/^示例 · /, "") ?? "");
  const [category, setCategory] = useState(initial?.category ?? "植物");
  const [rarity, setRarity] = useState(initial?.rarity ?? "常见");
  const [status, setStatus] = useState<"collected" | "wishlist">(initial?.status ?? "collected");
  const [place, setPlace] = useState(initial?.place.replace(/^示例地点 · /, "") ?? "");
  const [date, setDate] = useState(initial?.date || todayStr());
  const [features, setFeatures] = useState(initial?.features ?? "");
  const [note, setNote] = useState(initial?.note ?? "");
  const [photo, setPhoto] = useState<PhotoChange>(undefined);
  const [lat, setLat] = useState(initial?.lat != null ? String(initial.lat) : "");
  const [lng, setLng] = useState(initial?.lng != null ? String(initial.lng) : "");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api.saveDex({
        id: initial?.id,
        name: name.trim(), category, rarity, status,
        place: place.trim(), date: status === "wishlist" ? "" : date,
        features: features.trim(), note: note.trim(),
        photo: photoArg(photo),
        lat: parseCoord(lat), lng: parseCoord(lng),
      }),
    onSuccess: () => { invalidate(); onDone(); },
    onError: (e) => setError(e instanceof Error ? e.message : "保存失败，请重试"),
  });
  const submit = () => {
    if (!name.trim()) { setError("请填写名称，比如「银杏」或「白鹭」"); return; }
    if ((lat.trim() && parseCoord(lat) === null) || (lng.trim() && parseCoord(lng) === null)) {
      setError("坐标要填数字，比如纬度 30.2741、经度 120.1551"); return;
    }
    setError("");
    save.mutate();
  };
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="收录状态">
        <button
          type="button" aria-pressed={status === "collected"}
          onClick={() => setStatus("collected")}
          className={`rounded-xl border py-2.5 font-medium ${status === "collected" ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}
        >
          已遇见 · 收录
        </button>
        <button
          type="button" aria-pressed={status === "wishlist"}
          onClick={() => setStatus("wishlist")}
          className={`rounded-xl border py-2.5 font-medium ${status === "wishlist" ? "border-[var(--accent)] bg-[var(--accent)] text-[var(--on-accent)]" : "border-[var(--border)] text-[var(--dim)]"}`}
        >
          还没遇见 · 想找
        </button>
      </div>
      <PhotoPicker label="物种照片" existingUrl={initial?.photoUrl ?? null} change={photo} onChange={setPhoto} />
      <Field label="名称">
        <input {...FIELDS.saveDex.name} aria-label="名称" placeholder="动植物的名字，不确定可先写特征名" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div>
        <span className="mb-1.5 block text-sm font-medium text-[var(--text)]">类别</span>
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((c) => (
            <Chip key={c} active={category === c} onClick={() => setCategory(c)} label={`类别 ${c}`}>{c}</Chip>
          ))}
        </div>
      </div>
      <div>
        <span className="mb-1.5 block text-sm font-medium text-[var(--text)]">稀有度（自己评）</span>
        <div className="flex flex-wrap gap-2">
          {RARITIES.map((r) => (
            <Chip key={r} active={rarity === r} onClick={() => setRarity(r)} label={`稀有度 ${r}`}>{r}</Chip>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label={status === "wishlist" ? "想去哪里找" : "发现地点"}>
          <input {...FIELDS.saveDex.place} aria-label="发现地点" placeholder="在哪里遇见的" className={inputCls} value={place} onChange={(e) => setPlace(e.target.value)} />
        </Field>
        {status === "collected" ? (
          <Field label="发现日期">
            <input aria-label="发现日期" type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        ) : null}
      </div>
      <Field label="识别特征（可选）">
        <input {...FIELDS.saveDex.features} aria-label="识别特征" placeholder="比如：扇形叶、通体雪白、长腿长喙" className={inputCls} value={features} onChange={(e) => setFeatures(e.target.value)} />
      </Field>
      <Field label="观察小记（可选）">
        <textarea {...FIELDS.saveDex.note} aria-label="观察小记" rows={3} placeholder="它在做什么、你怎么发现它的" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <CoordFields lat={lat} lng={lng} setLat={setLat} setLng={setLng} />
      <SaveBar saving={save.isPending} error={error} onSave={submit} saveLabel={initial ? "保存修改" : status === "wishlist" ? "放进想找清单" : "收录进图鉴"} />
    </div>
  );
}

function StampForm({ initial, onDone }: { initial: StampItem | null; onDone: () => void }) {
  const invalidate = useInvalidate();
  const [name, setName] = useState(initial?.name.replace(/^示例 · /, "") ?? "");
  const [kind, setKind] = useState(initial?.kind ?? "景点");
  const [place, setPlace] = useState(initial?.place.replace(/^示例地点 · /, "") ?? "");
  const [collected, setCollected] = useState(initial?.collected ?? false);
  const [date, setDate] = useState(initial?.date || todayStr());
  const [note, setNote] = useState(initial?.note ?? "");
  const [targetPhoto, setTargetPhoto] = useState<PhotoChange>(undefined);
  const [actualPhoto, setActualPhoto] = useState<PhotoChange>(undefined);
  const [lat, setLat] = useState(initial?.lat != null ? String(initial.lat) : "");
  const [lng, setLng] = useState(initial?.lng != null ? String(initial.lng) : "");
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () =>
      api.saveStamp({
        id: initial?.id,
        name: name.trim(), kind, place: place.trim(), collected,
        date: collected ? date : "", note: note.trim(),
        targetPhoto: photoArg(targetPhoto),
        actualPhoto: photoArg(actualPhoto),
        lat: parseCoord(lat), lng: parseCoord(lng),
      }),
    onSuccess: () => { invalidate(); onDone(); },
    onError: (e) => setError(e instanceof Error ? e.message : "保存失败，请重试"),
  });
  const submit = () => {
    if (!name.trim()) { setError("请填写印章名称，比如「湿地公园纪念章」"); return; }
    if ((lat.trim() && parseCoord(lat) === null) || (lng.trim() && parseCoord(lng) === null)) {
      setError("坐标要填数字，比如纬度 30.2741、经度 120.1551"); return;
    }
    setError("");
    save.mutate();
  };
  return (
    <div className="space-y-4">
      <Field label="印章名称">
        <input {...FIELDS.saveStamp.name} aria-label="印章名称" placeholder="哪一枚章" className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div>
        <span className="mb-1.5 block text-sm font-medium text-[var(--text)]">类型</span>
        <div className="flex flex-wrap gap-2">
          {STAMP_KINDS.map((k) => (
            <Chip key={k} active={kind === k} onClick={() => setKind(k)} label={`类型 ${k}`}>{k}</Chip>
          ))}
        </div>
      </div>
      <Field label="盖章地点">
        <input {...FIELDS.saveStamp.place} aria-label="盖章地点" placeholder="在哪里能盖到（游客中心/售票处…）" className={inputCls} value={place} onChange={(e) => setPlace(e.target.value)} />
      </Field>
      <label className="flex items-center gap-2 text-sm text-[var(--text)]">
        <input type="checkbox" checked={collected} onChange={(e) => setCollected(e.target.checked)} className="h-5 w-5 accent-[var(--stamp)]" />
        已经盖到了
      </label>
      {collected ? (
        <Field label="盖章日期">
          <input aria-label="盖章日期" type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      ) : null}
      <div className="grid grid-cols-1 gap-4">
        <PhotoPicker label="目标图（想盖成的样子）" existingUrl={initial?.targetPhotoUrl ?? null} change={targetPhoto} onChange={setTargetPhoto} />
        <PhotoPicker label="实拍图（你盖到的章）" existingUrl={initial?.actualPhotoUrl ?? null} change={actualPhoto} onChange={setActualPhoto} />
      </div>
      <p className="text-xs text-[var(--dim)]">两张都传了之后，在印章详情里可以拖动滑杆比对。</p>
      <Field label="小记（可选）">
        <textarea {...FIELDS.saveStamp.note} aria-label="小记" rows={2} placeholder="印泥颜色、盖得清不清楚、找了多久" className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <CoordFields lat={lat} lng={lng} setLat={setLat} setLng={setLng} />
      <SaveBar saving={save.isPending} error={error} onSave={submit} saveLabel={initial ? "保存修改" : "放进印章册"} />
    </div>
  );
}

function ProfileForm({ bookName, ownerName, onDone }: {
  bookName: string; ownerName: string; onDone: () => void;
}) {
  const invalidate = useInvalidate();
  const [book, setBook] = useState(bookName);
  const [owner, setOwner] = useState(ownerName);
  const [error, setError] = useState("");
  const save = useMutation({
    mutationFn: () => api.saveProfile({ bookName: book.trim(), ownerName: owner.trim() }),
    onSuccess: () => { invalidate(); onDone(); },
    onError: (e) => setError(e instanceof Error ? e.message : "保存失败，请重试"),
  });
  return (
    <div className="space-y-4">
      <Field label="册子名" hint="比如「2026 外出收集册」，留空就用默认名。">
        <input {...FIELDS.saveProfile.bookName} aria-label="册子名" placeholder="给你的册子起个名字" className={inputCls} value={book} onChange={(e) => setBook(e.target.value)} />
      </Field>
      <Field label="收藏者昵称" hint="会显示在册子封面上，留空也可以。">
        <input {...FIELDS.saveProfile.ownerName} aria-label="收藏者昵称" placeholder="怎么称呼你" className={inputCls} value={owner} onChange={(e) => setOwner(e.target.value)} />
      </Field>
      <SaveBar saving={save.isPending} error={error} onSave={() => save.mutate()} saveLabel="保存" />
    </div>
  );
}

type SheetState =
  | { kind: "profile" }
  | { kind: "memorial-form"; item: Memorial | null }
  | { kind: "memorial-detail"; id: number }
  | { kind: "dex-form"; item: Dex | null }
  | { kind: "dex-detail"; id: number }
  | { kind: "stamp-form"; item: StampItem | null }
  | { kind: "stamp-detail"; id: number }
  | null;

function DetailActions({ onEdit, onDelete, deleting }: {
  onEdit: () => void; onDelete: () => void; deleting: boolean;
}) {
  const [confirming, setConfirming] = useState(false);
  return (
    <div className="mt-5 flex gap-3">
      <button type="button" onClick={onEdit} className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] py-2.5 font-medium text-[var(--text)]">
        <Pencil size={16} /> 编辑
      </button>
      {confirming ? (
        <button type="button" disabled={deleting} onClick={onDelete} className="flex flex-1 items-center justify-center gap-1.5 rounded-full bg-[var(--stamp)] py-2.5 font-medium text-white disabled:opacity-50">
          <Trash2 size={16} /> {deleting ? "删除中…" : "确认删除"}
        </button>
      ) : (
        <button type="button" onClick={() => setConfirming(true)} className="flex flex-1 items-center justify-center gap-1.5 rounded-full border border-[var(--border)] py-2.5 font-medium text-[var(--stamp)]">
          <Trash2 size={16} /> 删除
        </button>
      )}
    </div>
  );
}

function MetaRow({ icon, text }: { icon: ReactNode; text: string }) {
  if (!text) return null;
  return (
    <p className="flex items-center gap-1.5 text-sm text-[var(--dim)]">
      <span className="shrink-0">{icon}</span> {text}
    </p>
  );
}

function MemorialDetail({ item, openSheet, close }: {
  item: Memorial; openSheet: (s: SheetState) => void; close: () => void;
}) {
  const invalidate = useInvalidate();
  const del = useMutation({
    mutationFn: () => api.deleteMemorial({ id: item.id }),
    onSuccess: () => { invalidate(); close(); },
  });
  const fav = useMutation({
    mutationFn: () => api.toggleFavorite({ id: item.id, favorite: !item.favorite }),
    onSuccess: invalidate,
  });
  return (
    <div>
      {item.photoUrl ? (
        <img src={item.photoUrl} alt={item.title} className="mb-4 h-64 w-full rounded-xl object-cover" />
      ) : (
        <div className="paper-lines mb-4 flex h-40 items-center justify-center rounded-xl bg-[var(--surface-2)] text-[var(--dim)]">
          <Camera size={36} />
        </div>
      )}
      <div className="mb-2 flex items-start justify-between gap-3">
        <h3 className="font-serif text-xl font-bold text-[var(--text)]">{item.title}</h3>
        {item.isExample ? <ExampleTag /> : null}
      </div>
      <div className="space-y-1.5">
        <MetaRow icon={<MapPin size={15} />} text={item.place} />
        <MetaRow icon={<Heart size={15} />} text={`心情 · ${item.mood}${item.companions ? ` · 和${item.companions}一起` : ""}`} />
        <MetaRow icon={<Compass size={15} />} text={fmtDate(item.date)} />
        {item.lat != null && item.lng != null ? (
          <MetaRow icon={<MapPin size={15} />} text={`坐标 ${item.lat}, ${item.lng}（已标在地图页）`} />
        ) : null}
      </div>
      {item.note ? <p className="mt-3 whitespace-pre-wrap leading-relaxed text-[var(--text)]">{item.note}</p> : null}
      <button
        type="button"
        onClick={() => fav.mutate()}
        aria-pressed={item.favorite}
        className={`mt-4 flex items-center gap-1.5 rounded-full border px-4 py-2 text-sm font-medium ${
          item.favorite ? "border-[var(--stamp)] text-[var(--stamp)]" : "border-[var(--border)] text-[var(--dim)]"
        }`}
      >
        <Heart size={16} fill={item.favorite ? "currentColor" : "none"} />
        {item.favorite ? "已珍藏" : "标为珍藏"}
      </button>
      <DetailActions
        onEdit={() => openSheet({ kind: "memorial-form", item })}
        onDelete={() => del.mutate()}
        deleting={del.isPending}
      />
    </div>
  );
}

function DexDetail({ item, openSheet, close }: {
  item: Dex; openSheet: (s: SheetState) => void; close: () => void;
}) {
  const invalidate = useInvalidate();
  const del = useMutation({
    mutationFn: () => api.deleteDex({ id: item.id }),
    onSuccess: () => { invalidate(); close(); },
  });
  const setStatus = useMutation({
    mutationFn: (status: "collected" | "wishlist") => api.setDexStatus({ id: item.id, status }),
    onSuccess: invalidate,
  });
  return (
    <div>
      {item.photoUrl ? (
        <img src={item.photoUrl} alt={item.name} className="mb-4 h-64 w-full rounded-xl object-cover" />
      ) : (
        <div className="paper-lines mb-4 flex h-40 items-center justify-center rounded-xl bg-[var(--surface-2)] text-[var(--dim)]">
          <span className="scale-150">{CATEGORY_ICON[item.category] ?? <PawPrint size={24} />}</span>
        </div>
      )}
      <div className="mb-2 flex items-start justify-between gap-3">
        <h3 className="font-serif text-xl font-bold text-[var(--text)]">{item.name}</h3>
        {item.isExample ? <ExampleTag /> : null}
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--dim)]">{item.category}</span>
        <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${RARITY_STYLE[item.rarity] ?? RARITY_STYLE["常见"]}`}>{item.rarity}</span>
        <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--dim)]">
          {item.status === "collected" ? "已收录" : "想找"}
        </span>
      </div>
      <div className="space-y-1.5">
        <MetaRow icon={<MapPin size={15} />} text={item.place} />
        {item.status === "collected" ? <MetaRow icon={<Compass size={15} />} text={fmtDate(item.date)} /> : null}
        <MetaRow icon={<Binoculars size={15} />} text={item.features} />
        {item.lat != null && item.lng != null ? (
          <MetaRow icon={<MapPin size={15} />} text={`坐标 ${item.lat}, ${item.lng}（已标在地图页）`} />
        ) : null}
      </div>
      {item.note ? <p className="mt-3 whitespace-pre-wrap leading-relaxed text-[var(--text)]">{item.note}</p> : null}
      {item.status === "wishlist" ? (
        <button
          type="button"
          onClick={() => setStatus.mutate("collected")}
          className="mt-4 flex items-center gap-1.5 rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--on-accent)]"
        >
          <CircleCheck size={16} /> 遇见了，收录进图鉴
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setStatus.mutate("wishlist")}
          className="mt-4 rounded-full border border-[var(--border)] px-4 py-2 text-sm text-[var(--dim)]"
        >
          移回想找清单
        </button>
      )}
      <DetailActions
        onEdit={() => openSheet({ kind: "dex-form", item })}
        onDelete={() => del.mutate()}
        deleting={del.isPending}
      />
    </div>
  );
}

function StampDetail({ item, openSheet, close }: {
  item: StampItem; openSheet: (s: SheetState) => void; close: () => void;
}) {
  const invalidate = useInvalidate();
  const del = useMutation({
    mutationFn: () => api.deleteStamp({ id: item.id }),
    onSuccess: () => { invalidate(); close(); },
  });
  const toggle = useMutation({
    mutationFn: () => api.setStampCollected({ id: item.id, collected: !item.collected }),
    onSuccess: invalidate,
  });
  return (
    <div>
      {item.targetPhotoUrl && item.actualPhotoUrl ? (
        <div className="mb-4">
          <CompareSlider targetUrl={item.targetPhotoUrl} actualUrl={item.actualPhotoUrl} name={item.name} />
        </div>
      ) : item.actualPhotoUrl || item.targetPhotoUrl ? (
        <div className="mb-4">
          <img
            src={item.actualPhotoUrl ?? item.targetPhotoUrl ?? ""}
            alt={item.name}
            className="h-64 w-full rounded-xl object-cover"
          />
          <p className="mt-1.5 text-center text-xs text-[var(--dim)]">
            {item.actualPhotoUrl ? "实拍图 · 再补一张目标图就能滑动比对" : "目标图 · 盖到后传实拍图就能滑动比对"}
          </p>
        </div>
      ) : (
        <div className="paper-lines mb-4 flex h-40 items-center justify-center rounded-xl bg-[var(--surface-2)]">
          <span className={`flex h-24 w-24 items-center justify-center rounded-full font-serif text-sm font-bold ${
            item.collected ? "stamp-ring rotate-[-8deg] text-[var(--stamp)]" : "border-2 border-dashed border-[var(--border)] text-[var(--dim)]"
          }`}>
            {item.collected ? "已盖到" : "待盖章"}
          </span>
        </div>
      )}
      <div className="mb-2 flex items-start justify-between gap-3">
        <h3 className="font-serif text-xl font-bold text-[var(--text)]">{item.name}</h3>
        {item.isExample ? <ExampleTag /> : null}
      </div>
      <div className="space-y-1.5">
        <MetaRow icon={<Landmark size={15} />} text={item.kind} />
        <MetaRow icon={<MapPin size={15} />} text={item.place} />
        {item.collected ? <MetaRow icon={<Compass size={15} />} text={`盖于 ${fmtDate(item.date)}`} /> : null}
        {item.lat != null && item.lng != null ? (
          <MetaRow icon={<MapPin size={15} />} text={`坐标 ${item.lat}, ${item.lng}（已标在地图页）`} />
        ) : null}
      </div>
      {item.note ? <p className="mt-3 whitespace-pre-wrap leading-relaxed text-[var(--text)]">{item.note}</p> : null}
      <button
        type="button"
        onClick={() => toggle.mutate()}
        aria-pressed={item.collected}
        className={`mt-4 flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium ${
          item.collected
            ? "border border-[var(--stamp)] text-[var(--stamp)]"
            : "bg-[var(--stamp)] text-white"
        }`}
      >
        <Check size={16} /> {item.collected ? "已打勾（点此取消）" : "盖到了，打勾"}
      </button>
      <DetailActions
        onEdit={() => openSheet({ kind: "stamp-form", item })}
        onDelete={() => del.mutate()}
        deleting={del.isPending}
      />
    </div>
  );
}

function ProgressRing({ value, total }: { value: number; total: number }) {
  const pct = total > 0 ? value / total : 0;
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-24 w-24 shrink-0" role="img" aria-label={`徽章已点亮 ${value} 枚，共 ${total} 枚`}>
      <svg viewBox="0 0 84 84" className="h-24 w-24 -rotate-90">
        <circle cx="42" cy="42" r={r} fill="none" stroke="var(--border)" strokeWidth="7" />
        <circle
          cx="42" cy="42" r={r} fill="none"
          stroke="var(--stamp)" strokeWidth="7" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - pct)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="font-serif text-2xl font-black leading-none text-[var(--text)]">{value}</span>
        <span className="text-xs text-[var(--dim)]">/ {total} 徽章</span>
      </div>
    </div>
  );
}

function HomeSection({ state, openSheet, setTab }: {
  state: State; openSheet: (s: SheetState) => void; setTab: (t: Tab) => void;
}) {
  const badges = useMemo(() => computeBadges(state), [state]);
  const unlocked = badges.filter((b) => b.unlocked).length;
  const mem = state.memorials.filter((m) => !m.isExample);
  const dexGot = state.dex.filter((d) => !d.isExample && d.status === "collected");
  const dexWish = state.dex.filter((d) => !d.isExample && d.status === "wishlist");
  const stamps = state.stamps.filter((s) => !s.isExample);
  const stampsGot = stamps.filter((s) => s.collected);
  const places = new Set(
    [...mem, ...dexGot, ...stampsGot].map((e) => e.place.trim()).filter(Boolean),
  );
  const moodCounts = MOODS.map((m) => ({ mood: m, count: mem.filter((x) => x.mood === m).length }))
    .filter((x) => x.count > 0)
    .sort((a, b) => b.count - a.count);
  const maxMood = Math.max(1, ...moodCounts.map((x) => x.count));
  const recent = state.memorials.slice(0, 3);

  const bookCards: Array<{ tab: Tab; title: string; line: string; icon: ReactNode }> = [
    { tab: "memorial", title: "纪念照", line: `${mem.length} 张 · ${places.size} 个地点`, icon: <Camera size={22} /> },
    { tab: "dex", title: "生物图鉴", line: `已收录 ${dexGot.length} 种 · 想找 ${dexWish.length} 种`, icon: <Binoculars size={22} /> },
    { tab: "stamps", title: "印章册", line: `已盖 ${stampsGot.length}/${stamps.length} 枚`, icon: <Stamp size={22} /> },
  ];

  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-[var(--accent)] p-5 text-[var(--on-accent)] shadow-sm">
        <div className="flex items-center gap-5">
          <div className="rounded-full bg-[var(--surface)] p-1.5">
            <ProgressRing value={unlocked} total={badges.length} />
          </div>
          <div className="min-w-0">
            <p className="font-serif text-xl font-bold leading-snug">
              {state.profile.bookName || "外出纪念与图鉴收集"}
            </p>
            <p className="mt-1 text-sm opacity-80">
              {state.profile.ownerName ? `${state.profile.ownerName} 的收集册` : "把每次外出都收进册子里"}
            </p>
            <p className="mt-2 text-sm opacity-80">
              {unlocked === 0
                ? "记下第一张纪念照，点亮第一枚徽章。"
                : unlocked === badges.length
                  ? "徽章全部点亮，了不起的收藏家。"
                  : `还差 ${badges.length - unlocked} 枚徽章，继续出发吧。`}
            </p>
          </div>
        </div>
      </section>

      <section aria-label="三册入口" className="grid grid-cols-3 gap-3">
        {bookCards.map((card) => (
          <button
            key={card.tab}
            type="button"
            onClick={() => setTab(card.tab)}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 text-left shadow-sm"
          >
            <span className="text-[var(--accent)]">{card.icon}</span>
            <span className="mt-2 block font-serif font-bold text-[var(--text)]">{card.title}</span>
            <span className="mt-0.5 block text-xs leading-relaxed text-[var(--dim)]">{card.line}</span>
          </button>
        ))}
      </section>

      <section aria-label="收集徽章">
        <h2 className="mb-3 font-serif text-lg font-bold text-[var(--text)]">收集徽章</h2>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
          {badges.map((badge) => (
            <div
              key={badge.name}
              className={`flex flex-col items-center rounded-2xl border px-2 py-3.5 text-center ${
                badge.unlocked
                  ? "border-[var(--stamp)] bg-[var(--surface)]"
                  : "border-dashed border-[var(--border)] bg-[var(--surface)] opacity-55"
              }`}
            >
              <span className={`flex h-11 w-11 items-center justify-center rounded-full ${
                badge.unlocked ? "stamp-ring text-[var(--stamp)]" : "border border-[var(--border)] text-[var(--dim)]"
              }`}>
                {badge.icon}
              </span>
              <span className="mt-2 text-sm font-medium leading-tight text-[var(--text)]">{badge.name}</span>
              <span className="mt-0.5 text-xs leading-tight text-[var(--dim)]">{badge.desc}</span>
              <span className="mt-1 text-xs font-medium text-[var(--gold)]">{badge.progress}</span>
            </div>
          ))}
        </div>
      </section>

      {moodCounts.length > 0 ? (
        <section aria-label="心情分布" className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <h2 className="mb-3 font-serif text-lg font-bold text-[var(--text)]">外出心情</h2>
          <div className="space-y-2">
            {moodCounts.map(({ mood, count }) => (
              <div key={mood} className="flex items-center gap-3 text-sm">
                <span className="w-20 shrink-0 text-[var(--text)]">{mood}</span>
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-2)]">
                  <div className="h-full rounded-full bg-[var(--gold)]" style={{ width: `${(count / maxMood) * 100}%` }} />
                </div>
                <span className="w-8 text-right text-[var(--dim)]">{count} 次</span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {recent.length > 0 ? (
        <section aria-label="最近的纪念照">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-lg font-bold text-[var(--text)]">最近的纪念照</h2>
            <button type="button" onClick={() => setTab("memorial")} className="flex items-center text-sm text-[var(--dim)]">
              全部 <ChevronRight size={16} />
            </button>
          </div>
          <div className="space-y-3">
            {recent.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openSheet({ kind: "memorial-detail", id: item.id })}
                className="flex w-full items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 text-left shadow-sm"
              >
                {item.photoUrl ? (
                  <img src={item.photoUrl} alt="" className="h-16 w-16 shrink-0 rounded-xl object-cover" />
                ) : (
                  <span className="paper-lines flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-[var(--surface-2)] text-[var(--dim)]">
                    <Camera size={22} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate font-serif font-bold text-[var(--text)]">{item.title}</span>
                    {item.isExample ? <ExampleTag /> : null}
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">
                    {[item.place, item.mood, fmtDate(item.date)].filter(Boolean).join(" · ")}
                  </span>
                </span>
                {item.favorite ? <Heart size={18} className="shrink-0 text-[var(--stamp)]" fill="currentColor" /> : null}
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function SearchBox({ value, onChange, label }: {
  value: string; onChange: (v: string) => void; label: string;
}) {
  return (
    <div className="relative">
      <Search size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--dim)]" />
      <input
        aria-label={label}
        placeholder={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputCls} pl-10`}
      />
    </div>
  );
}

function MemorialSection({ state, openSheet }: {
  state: State; openSheet: (s: SheetState) => void;
}) {
  const [query, setQuery] = useState("");
  const [mood, setMood] = useState("全部");
  const [onlyFav, setOnlyFav] = useState(false);
  const items = state.memorials.filter((m) => {
    if (mood !== "全部" && m.mood !== mood) return false;
    if (onlyFav && !m.favorite) return false;
    const q = query.trim();
    if (q && !`${m.title}${m.place}${m.note}${m.companions}`.includes(q)) return false;
    return true;
  });
  return (
    <div className="space-y-4">
      <SearchBox value={query} onChange={setQuery} label="搜索纪念照（标题 / 地点 / 小记）" />
      <div className="flex gap-2 overflow-x-auto pb-1" aria-label="按心情筛选">
        {["全部", ...MOODS].map((m) => (
          <Chip key={m} active={mood === m} onClick={() => setMood(m)} label={`心情筛选 ${m}`}>{m}</Chip>
        ))}
        <Chip active={onlyFav} onClick={() => setOnlyFav(!onlyFav)} label="只看珍藏">只看珍藏</Chip>
      </div>
      {state.memorials.length === 0 ? (
        <EmptyState
          icon={<Camera size={36} />}
          text="还没有纪念照。下次外出拍一张，记下地点和心情，收进这里。"
          actionLabel="记第一张纪念照"
          onAction={() => openSheet({ kind: "memorial-form", item: null })}
        />
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--dim)]">这个筛选下没有纪念照，换个心情或清空搜索试试。</p>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openSheet({ kind: "memorial-detail", id: item.id })}
              className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] text-left shadow-sm"
            >
              {item.photoUrl ? (
                <img src={item.photoUrl} alt={item.title} className="h-44 w-full object-cover" />
              ) : (
                <span className="paper-lines flex h-32 w-full items-center justify-center bg-[var(--surface-2)] text-[var(--dim)]">
                  <Camera size={30} />
                </span>
              )}
              <span className="block p-4">
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-serif text-lg font-bold text-[var(--text)]">{item.title}</span>
                  {item.isExample ? <ExampleTag /> : null}
                  {item.favorite ? <Heart size={17} className="shrink-0 text-[var(--stamp)]" fill="currentColor" /> : null}
                </span>
                <span className="mt-1 block text-sm text-[var(--dim)]">
                  {[item.place, fmtDate(item.date)].filter(Boolean).join(" · ")}
                </span>
                <span className="mt-2 inline-block rounded-full bg-[var(--surface-2)] px-2.5 py-1 text-xs text-[var(--dim)]">
                  心情 · {item.mood}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function DexSection({ state, openSheet }: {
  state: State; openSheet: (s: SheetState) => void;
}) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("全部");
  const [statusFilter, setStatusFilter] = useState<"all" | "collected" | "wishlist">("all");
  const items = state.dex.filter((d) => {
    if (category !== "全部" && d.category !== category) return false;
    if (statusFilter !== "all" && d.status !== statusFilter) return false;
    const q = query.trim();
    if (q && !`${d.name}${d.place}${d.features}${d.note}`.includes(q)) return false;
    return true;
  });
  const got = state.dex.filter((d) => !d.isExample && d.status === "collected").length;
  const wish = state.dex.filter((d) => !d.isExample && d.status === "wishlist").length;
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <p className="font-serif text-lg font-bold text-[var(--text)]">
          已收录 {got} 种 · 想找 {wish} 种
        </p>
        <div className="mt-3 grid grid-cols-4 gap-2 text-center sm:grid-cols-7">
          {CATEGORIES.map((c) => {
            const n = state.dex.filter((d) => !d.isExample && d.status === "collected" && d.category === c).length;
            return (
              <button
                key={c}
                type="button"
                aria-label={`只看${c}`}
                aria-pressed={category === c}
                onClick={() => setCategory(category === c ? "全部" : c)}
                className={`rounded-xl px-1 py-2 ${category === c ? "bg-[var(--accent)] text-[var(--on-accent)]" : "bg-[var(--surface-2)] text-[var(--dim)]"}`}
              >
                <span className="flex justify-center">{CATEGORY_ICON[c]}</span>
                <span className="mt-1 block text-xs">{c} {n}</span>
              </button>
            );
          })}
        </div>
      </div>
      <SearchBox value={query} onChange={setQuery} label="搜索图鉴（名称 / 地点 / 特征）" />
      <div className="flex gap-2" aria-label="按状态筛选">
        <Chip active={statusFilter === "all"} onClick={() => setStatusFilter("all")} label="全部状态">全部</Chip>
        <Chip active={statusFilter === "collected"} onClick={() => setStatusFilter("collected")} label="已收录">已收录</Chip>
        <Chip active={statusFilter === "wishlist"} onClick={() => setStatusFilter("wishlist")} label="想找">想找</Chip>
        {category !== "全部" ? (
          <Chip active onClick={() => setCategory("全部")} label="清除类别筛选">{category} ×</Chip>
        ) : null}
      </div>
      {state.dex.length === 0 ? (
        <EmptyState
          icon={<Binoculars size={36} />}
          text="图鉴还空着。散步时遇见的花、鸟、虫子，都可以手动收录进来。"
          actionLabel="收录第一个物种"
          onAction={() => openSheet({ kind: "dex-form", item: null })}
        />
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--dim)]">这个筛选下没有条目，换个类别或清空搜索试试。</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {items.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openSheet({ kind: "dex-detail", id: item.id })}
              className={`overflow-hidden rounded-2xl border bg-[var(--surface)] text-left shadow-sm ${
                item.status === "wishlist" ? "border-dashed border-[var(--border)]" : "border-[var(--border)]"
              }`}
            >
              {item.photoUrl ? (
                <img src={item.photoUrl} alt={item.name} className={`h-28 w-full object-cover ${item.status === "wishlist" ? "opacity-70 grayscale" : ""}`} />
              ) : (
                <span className="paper-lines flex h-24 w-full items-center justify-center bg-[var(--surface-2)] text-[var(--dim)]">
                  {CATEGORY_ICON[item.category] ?? <PawPrint size={22} />}
                </span>
              )}
              <span className="block p-3">
                <span className="flex items-center gap-1.5">
                  <span className="min-w-0 flex-1 truncate font-serif font-bold text-[var(--text)]">{item.name}</span>
                  {item.isExample ? <ExampleTag /> : null}
                </span>
                <span className="mt-1.5 flex flex-wrap gap-1.5">
                  <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-xs text-[var(--dim)]">{item.category}</span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${RARITY_STYLE[item.rarity] ?? RARITY_STYLE["常见"]}`}>{item.rarity}</span>
                  {item.status === "wishlist" ? (
                    <span className="rounded-full bg-[var(--surface-2)] px-2 py-0.5 text-xs text-[var(--gold)]">想找</span>
                  ) : null}
                </span>
                {item.place ? <span className="mt-1.5 block truncate text-xs text-[var(--dim)]">{item.place}</span> : null}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function StampsSection({ state, openSheet }: {
  state: State; openSheet: (s: SheetState) => void;
}) {
  const invalidate = useInvalidate();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "got" | "todo">("all");
  const toggle = useMutation({
    mutationFn: (item: StampItem) => api.setStampCollected({ id: item.id, collected: !item.collected }),
    onSuccess: invalidate,
  });
  const real = state.stamps.filter((s) => !s.isExample);
  const got = real.filter((s) => s.collected).length;
  const items = state.stamps.filter((s) => {
    if (filter === "got" && !s.collected) return false;
    if (filter === "todo" && s.collected) return false;
    const q = query.trim();
    if (q && !`${s.name}${s.place}${s.kind}`.includes(q)) return false;
    return true;
  });
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <div className="flex items-baseline justify-between">
          <p className="font-serif text-lg font-bold text-[var(--text)]">已盖 {got} / {real.length} 枚</p>
          <p className="text-sm text-[var(--dim)]">
            {real.length === 0 ? "先把想盖的章列进来" : got === real.length ? "满册啦" : `还差 ${real.length - got} 枚`}
          </p>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-[var(--surface-2)]" role="progressbar" aria-valuenow={got} aria-valuemax={real.length} aria-label="集章进度">
          <div
            className="h-full rounded-full bg-[var(--stamp)] transition-all"
            style={{ width: real.length ? `${(got / real.length) * 100}%` : "0%" }}
          />
        </div>
      </div>
      <SearchBox value={query} onChange={setQuery} label="搜索印章（名称 / 地点）" />
      <div className="flex gap-2" aria-label="按收集状态筛选">
        <Chip active={filter === "all"} onClick={() => setFilter("all")} label="全部印章">全部</Chip>
        <Chip active={filter === "got"} onClick={() => setFilter("got")} label="已盖到">已盖到</Chip>
        <Chip active={filter === "todo"} onClick={() => setFilter("todo")} label="还没盖">还没盖</Chip>
      </div>
      {state.stamps.length === 0 ? (
        <EmptyState
          icon={<Stamp size={36} />}
          text="印章册还空着。把想去盖的纪念章先列进来，盖到一枚就打一个勾。"
          actionLabel="添加第一枚印章"
          onAction={() => openSheet({ kind: "stamp-form", item: null })}
        />
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-sm text-[var(--dim)]">这个筛选下没有印章。</p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {items.map((item) => (
            <div key={item.id} className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 shadow-sm">
              <button
                type="button"
                aria-label={item.collected ? `取消打勾 ${item.name}` : `打勾 ${item.name}`}
                aria-pressed={item.collected}
                onClick={() => toggle.mutate(item)}
                className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-full font-serif text-xs font-bold transition-transform ${
                  item.collected
                    ? "stamp-ring rotate-[-8deg] text-[var(--stamp)]"
                    : "border-2 border-dashed border-[var(--border)] text-[var(--dim)]"
                }`}
              >
                {item.collected ? (
                  <span className="flex flex-col items-center"><Check size={18} />已盖到</span>
                ) : (
                  "点我打勾"
                )}
              </button>
              <button
                type="button"
                onClick={() => openSheet({ kind: "stamp-detail", id: item.id })}
                className="min-w-0 flex-1 text-left"
              >
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 truncate font-serif font-bold text-[var(--text)]">{item.name}</span>
                  {item.isExample ? <ExampleTag /> : null}
                </span>
                <span className="mt-0.5 block truncate text-sm text-[var(--dim)]">
                  {[item.kind, item.place].filter(Boolean).join(" · ")}
                </span>
                <span className="mt-0.5 block text-xs text-[var(--dim)]">
                  {item.collected
                    ? `盖于 ${fmtDate(item.date)}${item.targetPhotoUrl && item.actualPhotoUrl ? " · 可照片比对" : ""}`
                    : item.targetPhotoUrl ? "已有目标图，等实拍比对" : "还没盖"}
                </span>
              </button>
              {(item.actualPhotoUrl ?? item.targetPhotoUrl) ? (
                <img src={item.actualPhotoUrl ?? item.targetPhotoUrl ?? ""} alt="" className="h-14 w-14 shrink-0 rounded-xl object-cover" />
              ) : null}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface MapEntry {
  key: string;
  label: string;
  sub: string;
  lat: number | null;
  lng: number | null;
  place: string;
  open: () => void;
}

function MapSection({ state, openSheet }: {
  state: State; openSheet: (s: SheetState) => void;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const entries: MapEntry[] = [
    ...state.memorials.map((m) => ({
      key: `m-${m.id}`, label: m.title, sub: `纪念照 · ${m.place || fmtDate(m.date)}`,
      lat: m.lat, lng: m.lng, place: m.place,
      open: () => openSheet({ kind: "memorial-detail", id: m.id }),
    })),
    ...state.dex.map((d) => ({
      key: `d-${d.id}`, label: d.name, sub: `图鉴 · ${d.category}${d.place ? ` · ${d.place}` : ""}`,
      lat: d.lat, lng: d.lng, place: d.place,
      open: () => openSheet({ kind: "dex-detail", id: d.id }),
    })),
    ...state.stamps.map((s) => ({
      key: `s-${s.id}`, label: s.name, sub: `印章 · ${s.collected ? "已盖到" : "还没盖"}${s.place ? ` · ${s.place}` : ""}`,
      lat: s.lat, lng: s.lng, place: s.place,
      open: () => openSheet({ kind: "stamp-detail", id: s.id }),
    })),
  ];
  const pinned = entries.filter(
    (e): e is MapEntry & { lat: number; lng: number } => e.lat != null && e.lng != null,
  );
  const unpinned = entries.filter((e) => e.lat == null || e.lng == null);
  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
        <h2 className="font-serif text-lg font-bold text-[var(--text)]">足迹地图</h2>
        <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
          给纪念照、图鉴条目或印章填上经纬度坐标，就会标记到这张地图上。已标记 {pinned.length} 处。
        </p>
      </div>
      {pinned.length > 0 && !unavailable ? (
        <div className="overflow-hidden rounded-2xl border border-[var(--border)]">
          <MapViewer
            places={pinned.map((e) => ({ label: e.label, lat: e.lat, lng: e.lng }))}
            selectedIndex={selected}
            onSelectPlace={setSelected}
            onUnavailable={() => setUnavailable(true)}
            className="h-80 w-full"
          />
        </div>
      ) : (
        <div className="paper-lines flex h-44 flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] px-6 text-center">
          <MapPin size={30} className="text-[var(--dim)]" />
          <p className="text-sm leading-relaxed text-[var(--dim)]">
            {unavailable
              ? "地图暂时加载不出来，下面的地点清单照样能用。"
              : "还没有带坐标的记录。编辑任意条目，填上纬度和经度，这里就会出现标记。"}
          </p>
        </div>
      )}
      {pinned.length > 0 ? (
        <section aria-label="已标记地点">
          <h3 className="mb-2 font-serif font-bold text-[var(--text)]">已标记（{pinned.length}）</h3>
          <div className="space-y-2">
            {pinned.map((entry, i) => (
              <div
                key={entry.key}
                className={`flex items-center gap-3 rounded-2xl border bg-[var(--surface)] p-3 ${
                  selected === i ? "border-[var(--stamp)]" : "border-[var(--border)]"
                }`}
              >
                <button
                  type="button"
                  aria-label={`在地图上定位 ${entry.label}`}
                  onClick={() => setSelected(selected === i ? null : i)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--accent)] font-serif font-bold text-[var(--on-accent)]"
                >
                  {i + 1}
                </button>
                <button type="button" onClick={entry.open} className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-medium text-[var(--text)]">{entry.label}</span>
                  <span className="block truncate text-sm text-[var(--dim)]">{entry.sub}</span>
                </button>
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${entry.lat},${entry.lng}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)]"
                >
                  在地图打开
                </a>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      {unpinned.length > 0 ? (
        <section aria-label="未标记地点">
          <h3 className="mb-2 font-serif font-bold text-[var(--text)]">还没填坐标（{unpinned.length}）</h3>
          <div className="space-y-2">
            {unpinned.map((entry) => (
              <div key={entry.key} className="flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-2)] text-[var(--dim)]">
                  <MapPin size={17} />
                </span>
                <button type="button" onClick={entry.open} className="min-w-0 flex-1 text-left">
                  <span className="block truncate font-medium text-[var(--text)]">{entry.label}</span>
                  <span className="block truncate text-sm text-[var(--dim)]">{entry.sub}</span>
                </button>
                {entry.place ? (
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(entry.place)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="shrink-0 rounded-full border border-[var(--border)] px-3 py-1.5 text-sm text-[var(--dim)]"
                  >
                    查地点
                  </a>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}

const TABS: Array<{ id: Tab; label: string; icon: ReactNode }> = [
  { id: "home", label: "总览", icon: <Compass size={21} /> },
  { id: "memorial", label: "纪念照", icon: <Camera size={21} /> },
  { id: "dex", label: "图鉴", icon: <Binoculars size={21} /> },
  { id: "stamps", label: "印章册", icon: <Stamp size={21} /> },
  { id: "map", label: "地图", icon: <MapPin size={21} /> },
];

export function App() {
  const invalidate = useInvalidate();
  const [tab, setTab] = useState<Tab>("home");
  const [sheet, setSheet] = useState<SheetState>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const stateQuery = useQuery({
    queryKey: ["state"],
    queryFn: () => api.getState({}),
  });
  const clearExamples = useMutation({
    mutationFn: () => api.clearExamples({}),
    onSuccess: () => { invalidate(); setConfirmClear(false); },
  });
  const state = stateQuery.data;

  const addAction = () => {
    if (tab === "dex") setSheet({ kind: "dex-form", item: null });
    else if (tab === "stamps") setSheet({ kind: "stamp-form", item: null });
    else setSheet({ kind: "memorial-form", item: null });
  };
  const addLabel = tab === "dex" ? "收录物种" : tab === "stamps" ? "添加印章" : "记纪念照";

  return (
    <div className="min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-32 pt-4">
        {stateQuery.isPending ? (
          <p className="py-16 text-center text-[var(--dim)]">正在打开册子…</p>
        ) : stateQuery.isError || !state ? (
          <div className="py-16 text-center">
            <p className="text-[var(--dim)]">册子没打开成功。</p>
            <button
              type="button"
              onClick={() => stateQuery.refetch()}
              className="mt-3 rounded-full bg-[var(--accent)] px-5 py-2.5 font-medium text-[var(--on-accent)]"
            >
              重新打开
            </button>
          </div>
        ) : (
          <>
            <header className="mb-5 flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h1 className="truncate font-serif text-2xl font-black">
                  {state.profile.bookName || "外出纪念与图鉴收集"}
                </h1>
                <p className="mt-0.5 text-sm text-[var(--dim)]">
                  {state.profile.ownerName
                    ? `${state.profile.ownerName} 的外出收集册`
                    : "纪念照 · 生物图鉴 · 印章册"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSheet({ kind: "profile" })}
                className="shrink-0 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2 text-sm text-[var(--dim)]"
              >
                册子设置
              </button>
            </header>

            {!state.profile.onboarded ? (
              <section aria-label="首次设置" className="mb-5 rounded-3xl border-2 border-dashed border-[var(--gold)] bg-[var(--surface)] p-5">
                <h2 className="font-serif text-lg font-bold">先给册子起个名字</h2>
                <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">
                  这是你的外出收集册：纪念照记地点和心情，图鉴手动收录遇见的动植物，印章册打勾收集、还能照片比对。先填册子名和昵称，之后随时能改。
                </p>
                <div className="mt-4">
                  <ProfileForm bookName="" ownerName="" onDone={() => undefined} />
                </div>
              </section>
            ) : null}

            {state.exampleCount > 0 ? (
              <div className="mb-5 flex items-center gap-3 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
                <p className="flex-1 text-sm leading-relaxed text-[var(--dim)]">
                  册子里有 {state.exampleCount} 条带「示例」标记的条目，是用来看格式的。
                </p>
                {confirmClear ? (
                  <button
                    type="button"
                    disabled={clearExamples.isPending}
                    onClick={() => clearExamples.mutate()}
                    className="shrink-0 rounded-full bg-[var(--stamp)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
                  >
                    {clearExamples.isPending ? "清空中…" : "确认清空示例"}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="shrink-0 rounded-full border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--stamp)]"
                  >
                    清空示例
                  </button>
                )}
              </div>
            ) : null}

            {tab === "home" ? <HomeSection state={state} openSheet={setSheet} setTab={setTab} /> : null}
            {tab === "memorial" ? <MemorialSection state={state} openSheet={setSheet} /> : null}
            {tab === "dex" ? <DexSection state={state} openSheet={setSheet} /> : null}
            {tab === "stamps" ? <StampsSection state={state} openSheet={setSheet} /> : null}
            {tab === "map" ? <MapSection state={state} openSheet={setSheet} /> : null}
          </>
        )}
      </main>

      {state && tab !== "map" && tab !== "home" ? (
        <button
          type="button"
          onClick={addAction}
          aria-label={addLabel}
          className="fixed bottom-safe-offset-24 right-4 z-30 flex items-center gap-1.5 rounded-full bg-[var(--stamp)] px-5 py-3.5 font-medium text-white shadow-lg sm:right-[max(1rem,calc(50%-23rem))]"
        >
          <Plus size={19} /> {addLabel}
        </button>
      ) : null}

      <nav aria-label="册子导航" className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)] pb-safe">
        <div className="mx-auto grid max-w-3xl grid-cols-5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              aria-label={t.label}
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => setTab(t.id)}
              className={`flex flex-col items-center gap-0.5 py-2.5 text-xs ${
                tab === t.id ? "font-bold text-[var(--accent)]" : "text-[var(--dim)]"
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          ))}
        </div>
      </nav>

      {state && sheet?.kind === "profile" ? (
        <Sheet title="册子设置" onClose={() => setSheet(null)}>
          <ProfileForm
            bookName={state.profile.bookName}
            ownerName={state.profile.ownerName}
            onDone={() => setSheet(null)}
          />
        </Sheet>
      ) : null}
      {state && sheet?.kind === "memorial-form" ? (
        <Sheet title={sheet.item ? "编辑纪念照" : "记一张纪念照"} onClose={() => setSheet(null)}>
          <MemorialForm initial={sheet.item} onDone={() => setSheet(null)} />
        </Sheet>
      ) : null}
      {state && sheet?.kind === "dex-form" ? (
        <Sheet title={sheet.item ? "编辑图鉴条目" : "收录物种"} onClose={() => setSheet(null)}>
          <DexForm initial={sheet.item} onDone={() => setSheet(null)} />
        </Sheet>
      ) : null}
      {state && sheet?.kind === "stamp-form" ? (
        <Sheet title={sheet.item ? "编辑印章" : "添加印章"} onClose={() => setSheet(null)}>
          <StampForm initial={sheet.item} onDone={() => setSheet(null)} />
        </Sheet>
      ) : null}
      {state && sheet?.kind === "memorial-detail" ? (
        (() => {
          const item = state.memorials.find((m) => m.id === sheet.id);
          return item ? (
            <Sheet title="纪念照" onClose={() => setSheet(null)}>
              <MemorialDetail item={item} openSheet={setSheet} close={() => setSheet(null)} />
            </Sheet>
          ) : null;
        })()
      ) : null}
      {state && sheet?.kind === "dex-detail" ? (
        (() => {
          const item = state.dex.find((d) => d.id === sheet.id);
          return item ? (
            <Sheet title="图鉴条目" onClose={() => setSheet(null)}>
              <DexDetail item={item} openSheet={setSheet} close={() => setSheet(null)} />
            </Sheet>
          ) : null;
        })()
      ) : null}
      {state && sheet?.kind === "stamp-detail" ? (
        (() => {
          const item = state.stamps.find((s) => s.id === sheet.id);
          return item ? (
            <Sheet title="印章详情" onClose={() => setSheet(null)}>
              <StampDetail item={item} openSheet={setSheet} close={() => setSheet(null)} />
            </Sheet>
          ) : null;
        })()
      ) : null}
    </div>
  );
}
