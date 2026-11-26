import { useEffect, useRef, useState, type ChangeEvent, type PointerEvent } from "react";
import {
  ArrowDownToLine,
  ArrowLeftRight,
  Check,
  ChevronDown,
  Clock3,
  Eye,
  FileImage,
  HelpCircle,
  History,
  ImagePlus,
  Info,
  LoaderCircle,
  Maximize,
  Minus,
  MousePointer2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  UploadCloud,
  X,
  type LucideIcon,
} from "lucide-react";
import { Link } from "@tanstack/react-router";

import coastDemo from "@/assets/demo-coast.jpg";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { clearHistory, loadSettings, readHistory, saveHistory, saveSettings, type HistoryItem } from "@/lib/browser-history";
import { streamEditedImage } from "@/lib/stream-image";
import { formatBytes, validateImageUpload } from "@/lib/watermark-validation";

type Region = { x: number; y: number; width: number; height: number; description: string; confidence: number };
type WorkImage = { file: File; width: number; height: number };
type ToolMode = "add" | "remove" | "select";
type Notice = { title: string; description: string };
type Settings = ReturnType<typeof loadSettings>;

function useObjectUrl(blob: Blob | null) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    if (!blob) {
      setUrl("");
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

function IconButton({ icon: Icon, label, onClick, disabled = false }: { icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <Button type="button" variant="outline" size="icon" className="h-9 w-9 rounded-xl border-studio-line bg-studio-paper text-studio-muted hover:border-studio-line hover:bg-studio-canvas" aria-label={label} title={label} onClick={onClick} disabled={disabled}>
      <Icon className="size-[17px]" />
    </Button>
  );
}

function makeWatermarkMask(image: WorkImage, regions: Region[], brushStrokes: Array<{ x: number; y: number; radius: number; remove: boolean }>) {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Your browser could not prepare the edit mask.");
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.globalCompositeOperation = "destination-out";
  context.fillStyle = "#000000";
  regions.forEach((region) => {
    context.fillRect(region.x * canvas.width, region.y * canvas.height, region.width * canvas.width, region.height * canvas.height);
  });
  brushStrokes.forEach((stroke) => {
    context.beginPath();
    context.arc(stroke.x * canvas.width, stroke.y * canvas.height, stroke.radius, 0, Math.PI * 2);
    if (stroke.remove) {
      context.globalCompositeOperation = "source-over";
      context.fillStyle = "#ffffff";
    } else {
      context.globalCompositeOperation = "destination-out";
      context.fillStyle = "#000000";
    }
    context.fill();
  });
  context.globalCompositeOperation = "source-over";
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Your browser could not prepare the edit mask."))), "image/png");
  });
}

function busyTitle(status: string) {
  if (status === "analyzing") return "AI is inspecting your image";
  if (status === "masking") return "Preparing the selected-area mask";
  if (status === "editing") return "Reconstructing your selected area";
  if (status === "saving") return "Preparing your download";
  return status;
}

export function WatermarkWorkspace() {
  const [settings, setSettings] = useState<Settings>(() => ({ retentionHours: 24, quality: "high", brushSize: 24 }));
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [image, setImage] = useState<WorkImage | null>(null);
  const [regions, setRegions] = useState<Region[]>([]);
  const [strokes, setStrokes] = useState<Array<{ x: number; y: number; radius: number; remove: boolean }>>([]);
  const [processedBlob, setProcessedBlob] = useState<Blob | null>(null);
  const [processedUrl, setProcessedUrl] = useState("");
  const [processedFile, setProcessedFile] = useState<File | null>(null);
  const [mode, setMode] = useState<ToolMode>("add");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [showMask, setShowMask] = useState(true);
  const [comparePosition, setComparePosition] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [compareMode, setCompareMode] = useState(false);
  const [authorized, setAuthorized] = useState(false);
  const [gatewayRunId, setGatewayRunId] = useState("");
  const [advancedSettings, setAdvancedSettings] = useState(false);
  const [supportOpen, setSupportOpen] = useState(false);
  const [strokeActive, setStrokeActive] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const imageNode = useRef<HTMLImageElement>(null);
  const canvasNode = useRef<HTMLCanvasElement>(null);
  const originalUrl = useObjectUrl(image?.file ?? null);

  const displayImageUrl = processedUrl || originalUrl;

  useEffect(() => {
    const frame = requestAnimationFrame(() => setSettings(loadSettings()));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    let alive = true;
    void readHistory(settings.retentionHours).then((items) => {
      if (alive) setHistory(items);
    }).catch(() => {
      if (alive) setHistory([]);
    });
    return () => { alive = false; };
  }, [settings.retentionHours, processedBlob]);

  useEffect(() => {
    if (!image || !canvasNode.current) return;
    const canvas = canvasNode.current;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    const width = image.width;
    const height = image.height;
    canvas.width = Math.round(rect.width * window.devicePixelRatio);
    canvas.height = Math.round(rect.height * window.devicePixelRatio);
    ctx.scale(canvas.width / rect.width, canvas.height / rect.height);
    ctx.clearRect(0, 0, rect.width, rect.height);
    const fitScale = Math.min(rect.width / width, rect.height / height);
    const drawnWidth = width * fitScale;
    const drawnHeight = height * fitScale;
    const offsetX = (rect.width - drawnWidth) / 2;
    const offsetY = (rect.height - drawnHeight) / 2;
    if (showMask) {
      regions.forEach((region) => {
        const x = offsetX + region.x * drawnWidth;
        const y = offsetY + region.y * drawnHeight;
        const boxWidth = region.width * drawnWidth;
        const boxHeight = region.height * drawnHeight;
        ctx.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--mask-suggestion-fill").trim();
        ctx.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue("--mask-suggestion-line").trim();
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.fillRect(x, y, boxWidth, boxHeight);
        ctx.strokeRect(x, y, boxWidth, boxHeight);
        ctx.setLineDash([]);
      });
      strokes.forEach((stroke) => {
        const radius = stroke.radius * fitScale;
        ctx.beginPath();
        ctx.arc(offsetX + stroke.x * drawnWidth, offsetY + stroke.y * drawnHeight, radius, 0, Math.PI * 2);
        ctx.fillStyle = stroke.remove ? getComputedStyle(document.documentElement).getPropertyValue("--mask-suggestion-fill").trim() : getComputedStyle(document.documentElement).getPropertyValue("--mask-add-fill").trim();
        ctx.strokeStyle = stroke.remove ? getComputedStyle(document.documentElement).getPropertyValue("--mask-suggestion-line").trim() : getComputedStyle(document.documentElement).getPropertyValue("--mask-add-line").trim();
        ctx.lineWidth = 1.5;
        ctx.fill();
        ctx.stroke();
      });
    }
  }, [image, regions, strokes, showMask]);

  useEffect(() => {
    if (!image || !processedBlob) {
      setProcessedUrl("");
      return;
    }
    const url = URL.createObjectURL(processedBlob);
    setProcessedUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [image, processedBlob]);

  function changeSettings(next: Settings) {
    setSettings(next);
    saveSettings(next);
  }

  async function loadImage(file: File) {
    const validation = validateImageUpload(file);
    if (!validation.ok) {
      setError(validation.message);
      return;
    }
    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => {
      URL.revokeObjectURL(url);
      if (!probe.naturalWidth || !probe.naturalHeight) {
        setError("This image could not be opened. Try another file.");
        return;
      }
      if (probe.naturalWidth > 12_000 || probe.naturalHeight > 12_000 || probe.naturalWidth * probe.naturalHeight > 40_000_000) {
        setError("Choose an image up to 12,000 pixels on each side and 40 megapixels total.");
        return;
      }
      void (async () => {
        try {
          const bitmap = await createImageBitmap(file);
          const canvas = document.createElement("canvas");
          canvas.width = bitmap.width;
          canvas.height = bitmap.height;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("This image could not be prepared for editing.");
          context.drawImage(bitmap, 0, 0);
          bitmap.close();
          const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("This image could not be prepared for editing.")), "image/png"));
          if (blob.size > 20 * 1024 * 1024) throw new Error("This image expands past 20 MB when prepared for editing. Try a smaller image.");
          const normalized = new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.png`, { type: "image/png" });
          setImage({ file: normalized, width: canvas.width, height: canvas.height });
          setRegions([]);
          setStrokes([]);
          setProcessedBlob(null);
          setProcessedFile(null);
          setError("");
          setAuthorized(false);
          setGatewayRunId("");
          setCompareMode(false);
          setMode("add");
          setShowMask(true);
        } catch (error) {
          setError(error instanceof Error ? error.message : "This image could not be prepared for editing.");
        }
      })();
    };
    probe.onerror = () => {
      URL.revokeObjectURL(url);
      setError("This image could not be opened. Try another file.");
    };
    probe.src = url;
  }

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) void loadImage(file);
    event.target.value = "";
  }

  async function detectWatermarks() {
    if (!image) return;
    setBusy("analyzing");
    setError("");
    setRegions([]);
    setStrokes([]);
    try {
      const form = new FormData();
      form.set("image", image.file, image.file.name);
      const response = await fetch("/api/detect-watermarks", { method: "POST", body: form });
      const data = await response.json() as { regions?: Region[]; error?: string };
      setGatewayRunId(response.headers.get("X-Lovable-AIG-Run-ID") ?? "");
      if (!response.ok) throw new Error(data.error || "Image analysis failed. Please try again.");
      const nextRegions = (data.regions ?? []).filter((region) => region.width > 0 && region.height > 0);
      setRegions(nextRegions);
      setNotice(nextRegions.length ? {
        title: `${nextRegions.length} possible ${nextRegions.length === 1 ? "watermark area" : "watermark areas"} detected`,
        description: "Review the highlighted areas, then adjust the selection before removing anything.",
      } : {
        title: "No likely watermark found",
        description: "You can still select an area yourself with the Add Area brush.",
      });
      setStrokes([]);
      setMode("add");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Image analysis failed. Please try again.");
    } finally {
      setBusy("");
    }
  }

  function positionInImage(event: PointerEvent<HTMLDivElement>) {
    const node = imageNode.current;
    const imageRect = node?.getBoundingClientRect();
    if (!node || !imageRect || !image) return null;
    const x = Math.min(1, Math.max(0, (event.clientX - imageRect.left) / imageRect.width));
    const y = Math.min(1, Math.max(0, (event.clientY - imageRect.top) / imageRect.height));
    const fitScale = Math.min(imageRect.width / image.width, imageRect.height / image.height);
    return { x, y, radius: settings.brushSize / Math.max(1, image.width * fitScale) };
  }

  function paint(event: PointerEvent<HTMLDivElement>) {
    if (!strokeActive || mode === "select") return;
    const next = positionInImage(event);
    if (!next) return;
    setStrokes((current) => [...current, { ...next, remove: mode === "remove" }]);
  }

  async function removeWatermark() {
    if (!image || (!regions.length && !strokes.some((stroke) => !stroke.remove))) return;
    if (!authorized) {
      setError("Please confirm you own this image or have permission to edit it.");
      return;
    }
    setError("");
    setProcessedBlob(null);
    setProcessedFile(null);
    try {
      setBusy("masking");
      const mask = await makeWatermarkMask(image, regions, strokes);
      const form = new FormData();
      form.set("image", image.file, image.file.name);
      form.set("mask", mask, "selected-watermark-mask.png");
      form.set("quality", settings.quality);
      form.set("permissionConfirmed", "true");
      form.set("prompt", "Remove only the selected watermark within the transparent mask. Reconstruct those masked pixels using the immediately surrounding image content. Preserve the entire rest of the image exactly as provided, including subject, composition, text outside the mask, color, lighting and details. Do not alter, crop, resize or add content outside the mask.");
      let finalDataUrl = "";
      setBusy("editing");
      await streamEditedImage(form, (src, isFinal) => {
        if (isFinal) finalDataUrl = src;
      }, gatewayRunId || undefined);
      if (!finalDataUrl) throw new Error("Image editing ended without a finished image.");
      const imageResponse = await fetch(finalDataUrl);
      const receivedBlob = await imageResponse.blob();
      const bitmap = await createImageBitmap(receivedBlob);
      let result = receivedBlob;
      if (bitmap.width !== image.width || bitmap.height !== image.height || receivedBlob.type !== "image/png") {
        const canvas = document.createElement("canvas");
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Your browser could not prepare the finished image.");
        context.drawImage(bitmap, 0, 0, image.width, image.height);
        result = await new Promise<Blob>((resolve, reject) => canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("Your browser could not prepare the finished image.")), "image/png"));
      }
      bitmap.close();
      if (!result.size || !result.type.startsWith("image/")) throw new Error("The image editor returned an invalid result.");
      setProcessedBlob(result);
      setProcessedFile(new File([result], `${image.file.name.replace(/\.[^.]+$/, "")}-cleaned.png`, { type: result.type }));
      setCompareMode(true);
      setMode("select");
      setComparePosition(50);
      const record: HistoryItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
        createdAt: Date.now(),
        title: image.file.name,
        original: image.file,
        processed: result,
        width: image.width,
        height: image.height,
        quality: settings.quality,
      };
      await saveHistory(record, settings.retentionHours);
      setHistory((current) => [record, ...current.filter((item) => item.id !== record.id)].slice(0, 6));
      setNotice({ title: "Selected area reconstructed", description: "Review the result before saving it to your device." });
    } catch (error) {
      setError(error instanceof Error ? error.message : "Image editing failed. Please try again.");
    } finally {
      setBusy("");
    }
  }

  function exportImage(format: "png" | "jpeg") {
    if (!processedBlob || !processedFile) return;
    setBusy("saving");
    setError("");
    void (async () => {
      try {
        let blob = processedBlob;
        let extension = "png";
        if (format === "jpeg") {
          const bitmap = await createImageBitmap(processedBlob);
          const canvas = document.createElement("canvas");
          canvas.width = image?.width ?? bitmap.width;
          canvas.height = image?.height ?? bitmap.height;
          const context = canvas.getContext("2d");
          if (!context) throw new Error("Your browser could not prepare the JPG download.");
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, canvas.width, canvas.height);
          context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((result) => result ? resolve(result) : reject(new Error("Your browser could not create a JPG.")), "image/jpeg", 0.94));
          bitmap.close();
          extension = "jpg";
        }
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = `${processedFile.name.replace(/\.[^.]+$/, "")}.${extension}`;
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      } catch (error) {
        setError(error instanceof Error ? error.message : "The image could not be downloaded.");
      } finally {
        setBusy("");
      }
    })();
  }

  async function emptyHistory() {
    try {
      await clearHistory();
      setHistory([]);
      setNotice({ title: "Recent edits cleared", description: "All saved image history was removed from this browser." });
    } catch {
      setError("Your local image history could not be cleared.");
    }
  }

  function restoreHistory(item: HistoryItem) {
    const restored = new File([item.original], item.title, { type: item.original.type });
    setImage({ file: restored, width: item.width, height: item.height });
    setProcessedBlob(item.processed);
    setProcessedFile(new File([item.processed], `${item.title.replace(/\.[^.]+$/, "")}-cleaned.png`, { type: item.processed.type }));
    setRegions([]);
    setStrokes([]);
    setCompareMode(true);
    setError("");
    setAuthorized(false);
  }

  function resetImage() {
    setImage(null);
    setRegions([]);
    setStrokes([]);
    setProcessedBlob(null);
    setProcessedFile(null);
    setError("");
    setAuthorized(false);
    setGatewayRunId("");
    setCompareMode(false);
  }

  function openDemo() {
    void fetch(coastDemo)
      .then((response) => response.blob())
      .then((blob) => loadImage(new File([blob], "coastal-view.png", { type: "image/png" })))
      .catch(() => setError("The sample image could not be opened."));
  }

  const hasSelection = regions.length > 0 || strokes.some((stroke) => !stroke.remove);
  const imageDimensions = image ? `${image.width.toLocaleString()} × ${image.height.toLocaleString()} px` : "";
  const imageName = image?.file.name ?? "";

  return (
    <div className="min-h-screen bg-studio-canvas text-studio-ink">
      <header className="workspace-topbar sticky top-0 z-40 border-b border-studio-line/80 bg-studio-paper/95 backdrop-blur">
        <div className="mx-auto flex h-[68px] max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8">
          <a href="#workspace" className="flex min-w-0 items-center gap-3" aria-label="AI Watermark Remover home">
            <span className="brand-mark"><Sparkles className="size-[19px]" /></span>
            <span className="font-semibold tracking-normal text-studio-ink">AI Watermark Remover</span>
            <span className="hidden rounded-full border border-studio-success-line bg-studio-success-soft px-2 py-0.5 text-[10px] font-semibold uppercase text-studio-brand sm:inline-flex">Studio</span>
          </a>
          <nav className="hidden items-center gap-6 text-[13px] font-medium text-studio-muted md:flex" aria-label="Main navigation">
            <a className="transition-colors hover:text-studio-ink" href="#workspace">Workspace</a>
            <a className="transition-colors hover:text-studio-ink" href="#recent">Recent edits</a>
            <a className="transition-colors hover:text-studio-ink" href="#faq">Help & FAQ</a>
          </nav>
          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" size="icon" className="size-9 rounded-lg text-studio-muted" aria-label="Open help and contact details" onClick={() => setSupportOpen(true)}><HelpCircle className="size-[18px]" /></Button>
            <Button asChild type="button" variant="outline" className="h-9 rounded-xl border-studio-line px-3 text-xs font-semibold text-studio-ink"><Link to="/settings"><span>Settings</span><ChevronDown className="size-3.5 sm:ml-1" /></Link></Button>
          </div>
        </div>
      </header>

      <main id="workspace" className="mx-auto max-w-[1440px] px-5 pb-16 pt-7 sm:px-8 lg:pt-9">
        <section className="workspace-titlebar mb-6 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="eyebrow mb-2 flex items-center gap-2"><span className="eyebrow-dot" />YOUR IMAGE, YOUR CALL</p>
            <h1 className="max-w-[790px] font-serif text-[30px] leading-[1.13] tracking-normal text-studio-ink sm:text-[38px]">Remove watermarks from your own images with AI.</h1>
            <p className="mt-3 max-w-[660px] text-sm leading-6 text-studio-muted">Select a visible mark, review the mask, and reconstruct only that area while leaving the rest untouched.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-[11px] font-medium text-studio-muted"><ShieldCheck className="size-4 text-studio-brand" /> Private by design <span className="mx-1 h-3 w-px bg-studio-line" /> Files aren’t retained on our servers</div>
        </section>

        <section className="studio-shell overflow-hidden rounded-[10px] border border-studio-line bg-studio-paper shadow-[0_10px_45px_-34px_var(--studio-shadow)]">
          <div className="studio-header flex items-center justify-between gap-4 border-b border-studio-line px-5 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <div className="step-number">01</div>
              <div className="min-w-0"><h2 className="text-[14px] font-semibold text-studio-ink">Image editor</h2><p className="mt-0.5 text-[11px] text-studio-muted">{image ? imageName : "Upload an image or try a sample"}</p></div>
            </div>
            {image ? <div className="flex items-center gap-2"><span className="hidden text-[11px] text-studio-muted sm:inline">{imageDimensions}</span><IconButton icon={RefreshCw} label="Process another image" onClick={resetImage} /></div> : <span className="rounded-full border border-studio-line px-2.5 py-1 text-[10px] font-semibold text-studio-muted">Private session</span>}
          </div>

          {!image ? (
            <div className="upload-stage p-5 sm:p-8">
              <div className={`upload-dropzone group flex min-h-[350px] flex-col items-center justify-center px-5 py-12 text-center sm:min-h-[390px] ${isDragging ? "is-dragging" : ""}`} onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (event.currentTarget === event.target) setIsDragging(false); }} onDrop={(event) => { event.preventDefault(); setIsDragging(false); const file = event.dataTransfer.files[0]; if (file) void loadImage(file); }}>
                <input ref={fileInput} className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" onChange={onFileChange} aria-label="Choose an image" />
                <span className="upload-icon-wrap"><UploadCloud className="size-6" /></span>
                <p className="mt-6 font-serif text-[23px] text-studio-ink">Bring your image into focus.</p>
                <p className="mt-2 text-sm text-studio-muted">Drop a file here, or choose one from your device</p>
                <div className="mt-5 flex flex-wrap justify-center gap-2 text-[10px] font-medium text-studio-muted"><span className="format-chip">JPG</span><span className="format-chip">PNG</span><span className="format-chip">WEBP</span><span className="format-chip">Up to 20 MB</span></div>
                <div className="mt-7 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
                  <Button type="button" variant="default" className="h-11 rounded-xl px-5 font-semibold shadow-none" onClick={() => fileInput.current?.click()}><ImagePlus className="size-4" />Upload image</Button>
                  <Button type="button" variant="outline" className="h-11 rounded-xl border-studio-line px-5 font-semibold text-studio-ink" onClick={openDemo}><Eye className="size-4" />Try a sample</Button>
                </div>
                <p className="mt-5 flex items-center gap-1.5 text-[11px] text-studio-muted"><ShieldCheck className="size-3.5 text-studio-brand" /> AI processing is requested only when you start an analysis or edit.</p>
              </div>
              <div className="mt-7 flex flex-col justify-between gap-3 border-t border-studio-line-soft pt-5 text-xs sm:flex-row sm:items-center">
                <div className="flex items-center gap-2 text-studio-muted"><Info className="size-4 text-studio-brand" /><span>Please upload only images you own or have permission to modify.</span></div>
                <a href="#faq" className="flex items-center gap-1.5 font-semibold text-studio-muted hover:text-studio-ink">How it works <ArrowLeftRight className="size-3.5" /></a>
              </div>
            </div>
          ) : (
            <div className="editor-grid grid min-h-[500px] lg:grid-cols-[minmax(0,1fr)_322px]">
              <div className="canvas-column min-w-0 border-b border-studio-line lg:border-b-0 lg:border-r">
                <div className="canvas-toolbar flex min-h-[57px] flex-wrap items-center justify-between gap-3 border-b border-studio-line-soft px-4 py-2.5 sm:px-5">
                  <div className="flex items-center gap-1.5">
                    <Button type="button" variant="ghost" size="sm" className={`tool-chip ${mode === "select" ? "active" : ""}`} aria-pressed={mode === "select"} onClick={() => setMode("select")}><MousePointer2 className="size-3.5" /><span>Select</span></Button>
                    <Button type="button" variant="ghost" size="sm" className={`tool-chip ${mode === "add" ? "active" : ""}`} aria-pressed={mode === "add"} onClick={() => setMode("add")}><Plus className="size-3.5" /><span>Add area</span></Button>
                    <Button type="button" variant="ghost" size="sm" className={`tool-chip ${mode === "remove" ? "active" : ""}`} aria-pressed={mode === "remove"} onClick={() => setMode("remove")}><Minus className="size-3.5" /><span>Remove area</span></Button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <IconButton icon={Eye} label={showMask ? "Hide mask" : "Show mask"} onClick={() => setShowMask((visible) => !visible)} />
                    <span className="mx-0.5 h-5 w-px bg-studio-line" />
                    <IconButton icon={Minus} label="Zoom out" onClick={() => setZoom((current) => Math.max(0.5, Number((current - 0.25).toFixed(2))))} disabled={zoom <= 0.5} />
                    <span className="w-10 text-center text-[10px] font-semibold tabular-nums text-studio-muted">{Math.round(zoom * 100)}%</span>
                    <IconButton icon={Plus} label="Zoom in" onClick={() => setZoom((current) => Math.min(2, Number((current + 0.25).toFixed(2))))} disabled={zoom >= 2} />
                    <IconButton icon={Maximize} label="Full-screen image" onClick={() => setFullscreen(true)} />
                  </div>
                </div>
                <div className="canvas-viewport relative flex min-h-[360px] items-center justify-center overflow-hidden p-5 sm:min-h-[490px]" onPointerDown={(event) => { if (mode !== "select") { setStrokeActive(true); event.currentTarget.setPointerCapture(event.pointerId); paint(event); } }} onPointerMove={paint} onPointerUp={() => setStrokeActive(false)} onPointerCancel={() => setStrokeActive(false)} style={{ cursor: mode === "select" ? "default" : mode === "add" ? "crosshair" : "not-allowed" }}>
                  <div className="relative flex max-h-[540px] max-w-full items-center justify-center" style={{ transform: `scale(${zoom})`, transition: "transform 180ms ease" }}>
                    {compareMode && processedUrl ? (
                      <div className="compare-frame relative overflow-hidden rounded-[4px] shadow-md" ref={(node) => { if (node) imageNode.current = node.querySelector("img") as HTMLImageElement; }}>
                        <img src={processedUrl} alt="AI-edited image" className="block max-h-[540px] max-w-full select-none object-contain" draggable={false} />
                        <div className="compare-before absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - comparePosition}% 0 0)` }}>
                          {originalUrl && <img src={originalUrl} alt="Original image" className="block max-h-[540px] max-w-none select-none object-contain" draggable={false} />}
                        </div>
                        <div className="absolute inset-y-0 z-10 w-px bg-studio-paper shadow-[0_0_0_1px_var(--compare-border)]" style={{ left: `${comparePosition}%` }} aria-hidden="true"><span className="compare-knob absolute left-1/2 top-1/2 grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border border-studio-inverse/70 bg-studio-paper text-studio-ink shadow-lg"><ArrowLeftRight className="size-4" /></span></div>
                        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-between px-3"><span className="compare-label">Original</span><span className="compare-label">Edited</span></div>
                        <input className="compare-range absolute inset-x-0 bottom-0 z-30 h-6 w-full cursor-ew-resize opacity-0" aria-label="Before and after comparison" type="range" min="0" max="100" value={comparePosition} onChange={(event) => setComparePosition(Number(event.target.value))} />
                      </div>
                    ) : (
                      <div className="relative max-h-[540px] max-w-full overflow-hidden rounded-[4px] shadow-md">
                        {originalUrl && <img ref={imageNode} src={originalUrl} alt="Your image, with selected areas highlighted" className="block max-h-[540px] max-w-full select-none object-contain" draggable={false} />}
                        <canvas ref={canvasNode} className="pointer-events-none absolute inset-0 h-full w-full" aria-label="Selected watermark areas" />
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex flex-col justify-between gap-3 border-t border-studio-line-soft px-4 py-3 sm:flex-row sm:items-center sm:px-5">
                  <p className="flex items-center gap-2 text-[11px] text-studio-muted"><span className="mask-key" />Selected area only <span className="mx-0.5 h-3 w-px bg-studio-line" /> {imageDimensions}</p>
                  {image && <Slider aria-label="Brush size" className="brush-slider w-full max-w-[155px]" value={[settings.brushSize]} min={8} max={56} step={1} onValueChange={([size]) => changeSettings({ ...settings, brushSize: size ?? 24 })} />}
                </div>
              </div>

              <aside className="tool-panel flex min-w-0 flex-col px-5 py-5 sm:px-6 lg:sticky lg:top-[69px] lg:max-h-[calc(100vh-69px)] lg:overflow-y-auto">
                <div className="flex items-center justify-between"><h3 className="text-[13px] font-semibold text-studio-ink">Removal workflow</h3><span className="rounded-full border border-studio-success-line bg-studio-success-soft px-2 py-0.5 text-[9px] font-semibold text-studio-brand">AI POWERED</span></div>
                <ol className="mt-5 space-y-4">
                  <li className="flex gap-3"><span className="workflow-step complete"><Check className="size-3.5" /></span><div><p className="text-xs font-semibold text-studio-ink">Image uploaded</p><p className="mt-0.5 text-[10px] text-studio-muted">{imageName} · {formatBytes(image.file.size)}</p></div></li>
                  <li className="flex gap-3"><span className={`workflow-step ${regions.length || strokes.length ? "complete" : busy === "analyzing" ? "working" : ""}`}>{busy === "analyzing" ? <LoaderCircle className="size-3.5 animate-spin" /> : regions.length || strokes.length ? <Check className="size-3.5" /> : <span>2</span>}</span><div><p className="text-xs font-semibold text-studio-ink">Review selected areas</p><p className="mt-0.5 text-[10px] text-studio-muted">{regions.length ? `${regions.length} suggested area${regions.length === 1 ? "" : "s"} · adjust with brushes` : "Scan automatically or paint the mark"}</p></div></li>
                  <li className="flex gap-3"><span className={`workflow-step ${processedUrl ? "complete" : busy === "editing" || busy === "masking" ? "working" : ""}`}>{busy === "editing" || busy === "masking" ? <LoaderCircle className="size-3.5 animate-spin" /> : processedUrl ? <Check className="size-3.5" /> : <span>3</span>}</span><div><p className="text-xs font-semibold text-studio-ink">Reconstruct the mark</p><p className="mt-0.5 text-[10px] text-studio-muted">Only the transparent mask is editable</p></div></li>
                </ol>

                <div className="mt-5 border-t border-studio-line-soft pt-5">
                  <div className="flex items-center justify-between gap-2"><div><h4 className="text-xs font-semibold text-studio-ink">Watermark selection</h4><p className="mt-1 text-[10px] leading-4 text-studio-muted">Automatic suggestions are editable before any changes.</p></div></div>
                  <Button type="button" variant="outline" className="mt-3 h-9 w-full rounded-xl border-studio-line text-xs font-semibold text-studio-ink" onClick={detectWatermarks} disabled={Boolean(busy)}><Sparkles className="size-3.5 text-studio-brand" />{busy === "analyzing" ? "Inspecting image…" : "Find watermark areas"}</Button>
                  <div className="mt-3 flex items-start gap-2 rounded-xl bg-studio-warning-soft/80 px-3 py-2.5 text-[10px] leading-[1.55] text-studio-warning-ink"><Info className="mt-0.5 size-3.5 shrink-0 text-studio-warning-ink" /><p>Review every suggestion. Select only a watermark on an image you own or have permission to modify.</p></div>
                  {regions.length > 0 && <div className="mt-3 space-y-2">{regions.map((region, index) => <div key={`${region.x}-${region.y}-${index}`} className="flex items-center justify-between gap-3 border-b border-studio-line-soft py-2 text-[10px]"><span className="min-w-0 truncate text-studio-muted">{region.description}</span><button type="button" className="shrink-0 font-semibold text-studio-muted underline underline-offset-2 hover:text-studio-ink" onClick={() => setRegions((items) => items.filter((_, itemIndex) => itemIndex !== index))}>Exclude</button></div>)}</div>}
                  {(regions.length > 0 || strokes.length > 0) && <Button type="button" variant="ghost" className="mt-1 h-8 px-1 text-[10px] text-studio-muted" onClick={() => { setRegions([]); setStrokes([]); setProcessedBlob(null); setProcessedFile(null); setError(""); }}>Clear selection</Button>}
                </div>

                {processedUrl ? <div className="mt-5 border-t border-studio-line-soft pt-5"><div className="flex items-center justify-between"><h4 className="text-xs font-semibold text-studio-ink">Review & download</h4><button type="button" className="text-[10px] font-semibold text-studio-brand" onClick={() => setCompareMode((current) => !current)}>{compareMode ? "Original view" : "Compare"}</button></div><div className="mt-3 grid grid-cols-2 gap-2"><Button type="button" variant="default" className="h-10 rounded-xl px-2 text-[11px] font-semibold" onClick={() => exportImage("png")} disabled={Boolean(busy)}><ArrowDownToLine className="size-3.5" />PNG</Button><Button type="button" variant="outline" className="h-10 rounded-xl border-studio-line px-2 text-[11px] font-semibold" onClick={() => exportImage("jpeg")} disabled={Boolean(busy)}>JPG</Button></div><p className="mt-2 text-[10px] leading-4 text-studio-muted">{imageDimensions} · {processedFile?.type.toUpperCase().replace("IMAGE/", "")}</p></div> : (
                  <div className="mt-5 border-t border-studio-line-soft pt-5"><label className="text-xs font-semibold text-studio-ink" htmlFor="quality-setting">Image quality</label><select id="quality-setting" className="mt-2 h-9 w-full rounded-xl border border-studio-line bg-studio-paper px-3 text-xs font-medium text-studio-ink outline-none focus:border-studio-brand focus:ring-2 focus:ring-studio-brand/15" value={settings.quality} onChange={(event) => changeSettings({ ...settings, quality: event.target.value as Settings["quality"] })}><option value="medium">Balanced</option><option value="high">High quality</option><option value="max">Maximum detail</option></select><p className="mt-1.5 text-[10px] text-studio-muted">Higher settings may take longer to finish.</p></div>
                )}

                <div className="mt-5 flex items-start gap-2 border-t border-studio-line-soft pt-5"><Checkbox id="authorized-image" checked={authorized} onCheckedChange={(checked) => setAuthorized(checked === true)} className="mt-0.5" /><label htmlFor="authorized-image" className="cursor-pointer text-[10px] leading-[1.6] text-studio-muted">I own this image or have permission to edit it.</label></div>
                <Button type="button" variant="default" className="mt-4 h-11 w-full rounded-xl font-semibold" onClick={() => void removeWatermark()} disabled={!hasSelection || Boolean(busy) || !authorized}><Sparkles className="size-4" />{busy === "editing" ? "Reconstructing selected area…" : "Remove selected watermark"}</Button>
                <p className="mt-2 text-center text-[9px] leading-4 text-studio-muted">The original image and mask are securely sent to AI for this edit.</p>
              </aside>
            </div>
          )}

          {(error || notice) && <div className={`mx-5 mb-5 flex items-start justify-between gap-3 rounded-xl px-4 py-3 sm:mx-6 ${error ? "border border-destructive/20 bg-destructive/5" : "border border-studio-success-line bg-studio-success-soft/70"}`} role={error ? "alert" : "status"}><div className="flex items-start gap-2.5">{error ? <Info className="mt-0.5 size-4 shrink-0 text-destructive" /> : <Check className="mt-0.5 size-4 shrink-0 text-studio-brand" />}<div><p className={`text-xs font-semibold ${error ? "text-destructive" : "text-studio-brand-deep"}`}>{error || notice?.title}</p>{!error && <p className="mt-1 text-[11px] leading-4 text-studio-brand-deep/80">{notice?.description}</p>}</div></div><button type="button" aria-label="Dismiss message" className="text-studio-subtle hover:text-studio-ink" onClick={() => { setError(""); setNotice(null); }}><X className="size-4" /></button></div>}
        </section>

        <section id="recent" className="mt-10 border-t border-studio-line pt-7">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end"><div><p className="eyebrow mb-2">YOUR RECENT WORK</p><h2 className="font-serif text-[25px] text-studio-ink">Recently edited</h2><p className="mt-1.5 text-xs text-studio-muted">Saved privately in this browser and automatically removed after your chosen retention period.</p></div><div className="flex items-center gap-2"><Button type="button" variant="outline" className="h-9 rounded-xl border-studio-line px-3 text-xs font-semibold text-studio-muted" onClick={() => setAdvancedSettings(true)}><Clock3 className="size-3.5" />{settings.retentionHours}h retention</Button>{history.length > 0 && <IconButton icon={Trash2} label="Clear recent edits" onClick={() => void emptyHistory()} />}</div></div>
          {history.length ? <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{history.map((item) => <HistoryTile key={item.id} item={item} onRestore={() => restoreHistory(item)} />)}</div> : <div className="mt-5 flex min-h-[92px] items-center gap-3 border-y border-studio-line/80 py-5 text-xs text-studio-muted"><span className="grid size-10 place-items-center rounded-xl border border-studio-line bg-studio-paper"><History className="size-4 text-studio-subtle" /></span><span>Your finished images will appear here for this browser only.</span></div>}
        </section>

        <section id="faq" className="mt-11 border-t border-studio-line pt-7">
          <div className="grid gap-8 md:grid-cols-[minmax(170px,0.65fr)_minmax(0,1.35fr)]"><div><p className="eyebrow mb-2">A FEW DETAILS</p><h2 className="font-serif text-[25px] leading-tight text-studio-ink">Edit with clarity.<br />Keep your image yours.</h2><p className="mt-3 max-w-[280px] text-xs leading-5 text-studio-muted">Only the selected area is editable; AI uses surrounding image context to reconstruct it. After processing, source and result stay in this browser’s history.</p></div><div className="divide-y divide-studio-line border-y border-studio-line">{[
            ["What happens when I scan an image?", "AI looks for likely overlaid text and logo marks and offers editable suggestions. You can also paint your own area."],
            ["Will the edit remove any text in the picture?", "Only the selected region is requested for editing. AI may not preserve every pixel outside the mask exactly, so compare the result before downloading."],
            ["Where are my images stored?", `They are processed for your request and saved only in this browser, on this device, for up to ${settings.retentionHours} hours. Clear them at any time from Recent edits.`],
            ["Who can use this tool?", "Use it only for images you own or have clear permission to modify. It is not intended to bypass licensing or creator ownership marks."],
          ].map(([question, answer]) => <details key={question} className="group py-3.5"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-xs font-semibold text-studio-ink"><span>{question}</span><Plus className="size-3.5 shrink-0 text-studio-subtle transition-transform group-open:rotate-45" /></summary><p className="mt-2.5 max-w-[620px] text-[11px] leading-[1.7] text-studio-muted">{answer}</p></details>)}</div></div>
        </section>

        <footer className="mt-9 flex flex-col justify-between gap-2 border-t border-studio-line pt-4 text-[10px] text-studio-muted sm:flex-row"><span>© 2026 AI Watermark Remover · Edit only images you’re authorized to modify.</span><div className="flex gap-4"><button type="button" className="hover:text-studio-ink" onClick={() => setSupportOpen(true)}>Contact</button><button type="button" className="hover:text-studio-ink" onClick={() => setNotice({ title: "Privacy summary", description: "Uploaded images are sent securely only to process your selected edit. Finished results and local history stay in this browser and expire automatically." })}>Privacy</button><button type="button" className="hover:text-studio-ink" onClick={() => setNotice({ title: "Terms summary", description: "By editing, you confirm you have permission to modify the image and agree not to use the tool to bypass licensing or ownership marks." })}>Terms</button></div></footer>
      </main>

      <Dialog open={advancedSettings} onOpenChange={setAdvancedSettings}><DialogContent className="max-w-[430px] rounded-2xl border-studio-line bg-studio-paper"><DialogHeader><DialogTitle className="font-serif text-2xl">Studio settings</DialogTitle><DialogDescription>Control image quality and local storage for this browser.</DialogDescription></DialogHeader><div className="mt-4 space-y-5"><div><label className="text-xs font-semibold text-studio-ink" htmlFor="settings-quality">Image quality</label><select id="settings-quality" className="mt-2 h-10 w-full rounded-xl border border-studio-line bg-studio-paper px-3 text-sm text-studio-ink outline-none focus:border-studio-brand" value={settings.quality} onChange={(event) => changeSettings({ ...settings, quality: event.target.value as Settings["quality"] })}><option value="medium">Balanced</option><option value="high">High quality</option><option value="max">Maximum detail</option></select></div><div><label className="text-xs font-semibold text-studio-ink" htmlFor="retention">Automatic history removal</label><select id="retention" className="mt-2 h-10 w-full rounded-xl border border-studio-line bg-studio-paper px-3 text-sm text-studio-ink outline-none focus:border-studio-brand" value={settings.retentionHours} onChange={(event) => changeSettings({ ...settings, retentionHours: Number(event.target.value) })}><option value={24}>After 24 hours</option><option value={72}>After 3 days</option><option value={168}>After 7 days</option></select></div><div className="rounded-xl border border-studio-success-line bg-studio-success-soft/60 p-3 text-[11px] leading-5 text-studio-brand-deep">Images and recent edits are stored in this browser only. They are never publicly available, and you can clear them whenever you like.</div></div></DialogContent></Dialog>

      <Dialog open={fullscreen} onOpenChange={setFullscreen}><DialogContent className="max-h-[96vh] max-w-[96vw] overflow-auto rounded-xl border-studio-line bg-studio-overlay p-4 sm:p-6"><DialogHeader><DialogTitle className="flex items-center justify-between gap-3 font-sans text-sm text-studio-inverse">{compareMode ? "Before & after" : imageName}<span className="font-normal text-studio-subtle">{imageDimensions}</span></DialogTitle><DialogDescription className="sr-only">Full-screen view of your image and current selected regions.</DialogDescription></DialogHeader><div className="flex min-h-[60vh] items-center justify-center">{compareMode && processedUrl ? <div className="relative max-h-[78vh] max-w-full overflow-hidden"><img src={processedUrl} alt="Processed image" className="block max-h-[78vh] max-w-full object-contain" /><div className="absolute inset-0 overflow-hidden" style={{ clipPath: `inset(0 ${100 - comparePosition}% 0 0)` }}>{originalUrl && <img src={originalUrl} alt="Original image" className="block max-h-[78vh] max-w-none object-contain" />}</div></div> : displayImageUrl && <img src={displayImageUrl} alt="Selected image, full-screen" className="max-h-[78vh] max-w-full object-contain" />}</div>{processedUrl && <Slider aria-label="Before and after comparison" value={[comparePosition]} min={0} max={100} onValueChange={([position]) => setComparePosition(position ?? 50)} />}</DialogContent></Dialog>

      <Dialog open={supportOpen} onOpenChange={setSupportOpen}><DialogContent className="max-w-[390px] rounded-2xl border-studio-line"><DialogHeader><DialogTitle className="font-serif text-2xl">Need a hand?</DialogTitle><DialogDescription>We haven’t set a support email for this studio yet.</DialogDescription></DialogHeader><p className="mt-3 rounded-xl bg-studio-canvas p-4 text-xs leading-5 text-studio-muted">For now, you can find answers in the Help & FAQ section. Contact details will appear here once configured.</p><Button type="button" variant="outline" className="mt-2 rounded-xl" onClick={() => { setSupportOpen(false); document.querySelector("#faq")?.scrollIntoView({ behavior: "smooth" }); }}>Browse frequently asked questions</Button></DialogContent></Dialog>

      {busy && <div className="fixed inset-x-0 bottom-0 z-50 flex items-center justify-center gap-2 border-t border-studio-brand-deep/10 bg-studio-brand px-4 py-3 text-xs font-semibold text-studio-inverse shadow-lg" role="status"><LoaderCircle className="size-4 animate-spin" />{busyTitle(busy)}<span className="ml-1 hidden font-normal text-studio-brand-light sm:inline">This may take a little while.</span></div>}
    </div>
  );
}

function HistoryTile({ item, onRestore }: { item: HistoryItem; onRestore: () => void }) {
  const url = useObjectUrl(item.processed);
  return <button type="button" className="group overflow-hidden rounded-lg border border-studio-line bg-studio-paper text-left transition-shadow hover:shadow-md" onClick={onRestore}><div className="relative aspect-[4/3] overflow-hidden bg-studio-surface">{url && <img src={url} alt="" className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]" />}<span className="absolute right-2 top-2 grid size-6 place-items-center rounded-full bg-studio-paper/90 text-studio-muted shadow-sm"><FileImage className="size-3.5" /></span></div><div className="px-2.5 py-2"><p className="truncate text-[10px] font-semibold text-studio-ink">{item.title}</p><p className="mt-1 text-[9px] text-studio-muted">{new Date(item.createdAt).toLocaleString([], { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p></div></button>;
}