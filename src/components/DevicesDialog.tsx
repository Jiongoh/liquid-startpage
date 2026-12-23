import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Check,
  Cloud,
  CloudOff,
  Copy,
  Globe,
  KeyRound,
  Laptop,
  Link2,
  LogOut,
  Pencil,
  QrCode,
  RefreshCw,
  Smartphone,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { makeQrSvg } from "@/lib/qr";
import {
  bootstrapExtensionWithAdmin,
  createPairCode,
  extractPairingCodeInput,
  fetchDevices,
  isCloudOrigin,
  isExtensionContext,
  loadExtensionAuth,
  logoutCurrentDevice,
  pairExtensionWithCode,
  renameDevice,
  revokeDevice,
  type AuthorizedDevice,
  type PairCodeResult,
  type SyncStatus,
} from "@/lib/sync";

interface DevicesDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  syncStatus: SyncStatus;
  syncVersion: number;
  onForceSync: () => void;
  onPaired?: () => void;
}

const CLIENT_TYPE_LABELS: Record<AuthorizedDevice["clientType"], string> = {
  "safari-mac": "Mac Safari",
  "safari-ios": "iOS Safari",
  "edge-ext": "Edge 扩展",
  web: "其他浏览器",
};

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 60) return "刚刚活跃";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)} 分钟前`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)} 小时前`;
  return `${Math.floor(diffSec / 86400)} 天前`;
}

function DeviceIcon({ type }: { type: AuthorizedDevice["clientType"] }) {
  if (type === "safari-ios") return <Smartphone className="size-4" />;
  if (type === "safari-mac" || type === "edge-ext") {
    return <Laptop className="size-4" />;
  }
  return <Globe className="size-4" />;
}

export function DevicesDialog({
  open,
  onOpenChange,
  syncStatus,
  syncVersion,
  onForceSync,
  onPaired,
}: DevicesDialogProps) {
  const isExt = isExtensionContext();
  const [extConnected, setExtConnected] = useState<boolean>(() => isCloudOrigin());
  const cloudEnabled = isExt ? extConnected : isCloudOrigin();
  const [devices, setDevices] = useState<AuthorizedDevice[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Extension initial pairing form state
  const [extOrigin, setExtOrigin] = useState<string>(
    () => loadExtensionAuth()?.origin || ""
  );
  const [extMode, setExtMode] = useState<"pair" | "admin">("pair");
  const [extCode, setExtCode] = useState("");
  const [extAdminSecret, setExtAdminSecret] = useState("");
  const [extDeviceName, setExtDeviceName] = useState("Windows Edge");
  const [extPairing, setExtPairing] = useState(false);

  // Pair code generation state (for enrolling additional browsers)
  const [newName, setNewName] = useState("iPhone Safari");
  const [newClientType, setNewClientType] =
    useState<AuthorizedDevice["clientType"]>("safari-ios");
  const [creatingPair, setCreatingPair] = useState(false);
  const [pairResult, setPairResult] = useState<PairCodeResult | null>(null);
  const [copiedKey, setCopiedKey] = useState<"code" | "url" | null>(null);

  // Inline rename state
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const loadDeviceList = useCallback(async () => {
    if (!isCloudOrigin()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchDevices();
      setDevices(res.devices || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "加载设备列表失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      const connected = isCloudOrigin();
      setExtConnected(connected);
      setExtOrigin((prev) => prev || loadExtensionAuth()?.origin || "");
      setPairResult(null);
      setCopiedKey(null);
      setRenamingId(null);
      setError(null);
      if (connected) {
        loadDeviceList();
      }
    }
  }, [open, loadDeviceList]);

  const handleExtensionConnect = async (e: FormEvent) => {
    e.preventDefault();
    setExtPairing(true);
    setError(null);
    try {
      if (extMode === "pair") {
        await pairExtensionWithCode(extOrigin, extCode, extDeviceName);
      } else {
        await bootstrapExtensionWithAdmin(
          extOrigin,
          extAdminSecret,
          extDeviceName
        );
      }
      setExtCode("");
      setExtAdminSecret("");
      setExtConnected(true);
      onPaired?.();
      await loadDeviceList();
    } catch (err) {
      setError(err instanceof Error ? err.message : "连接云端失败");
    } finally {
      setExtPairing(false);
    }
  };

  const handleGeneratePairCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!cloudEnabled) return;
    setCreatingPair(true);
    setError(null);
    try {
      const res = await createPairCode(
        newName.trim() || "New Browser",
        newClientType
      );
      setPairResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "生成配对码失败");
    } finally {
      setCreatingPair(false);
    }
  };

  const handleCopy = async (kind: "code" | "url", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(kind);
      window.setTimeout(() => setCopiedKey(null), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCommitRename = async (id: string) => {
    const trimmed = renameValue.trim();
    setRenamingId(null);
    if (!trimmed) return;
    try {
      await renameDevice(id, trimmed);
      setDevices((prev) =>
        prev.map((d) => (d.id === id ? { ...d, name: trimmed } : d))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "重命名失败");
    }
  };

  const handleRevoke = async (dev: AuthorizedDevice) => {
    if (dev.isCurrent) return;
    try {
      await revokeDevice(dev.id, false);
      setDevices((prev) => prev.filter((d) => d.id !== dev.id));
    } catch (err) {
      setError(err instanceof Error ? err.message : "吊销设备失败");
    }
  };

  const handleLogoutCurrent = async () => {
    if (!cloudEnabled) return;
    await logoutCurrentDevice(false);
    if (isExt) {
      setExtConnected(false);
      setDevices([]);
      onPaired?.();
      return;
    }
    window.location.reload();
  };

  const qrSvg = pairResult ? makeQrSvg(pairResult.pairUrl) : "";
  const connectedOrigin = isExt ? loadExtensionAuth()?.origin : "";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-ui-interactive="true"
        className="glass-liquid [--glass-liquid-opacity:72%] dark:[--glass-liquid-opacity:76%] [--glass-liquid-blur:22px] sm:max-w-lg max-h-[84dvh] overflow-y-auto overflow-x-hidden rounded-[26px] sm:rounded-[28px] border-0 p-4 sm:p-6 text-zinc-900 dark:text-zinc-50 [--foreground:oklch(0.145_0_0)] [--muted-foreground:oklch(0.42_0.01_286)] dark:[--foreground:oklch(0.985_0_0)] dark:[--muted-foreground:oklch(0.76_0.01_286)] shadow-[0_24px_60px_rgba(15,23,42,0.18),inset_0_1px_1px_rgba(255,255,255,0.88)] dark:shadow-[0_28px_64px_rgba(0,0,0,0.62),inset_0_1px_1px_rgba(255,255,255,0.22)]"
      >
        <DialogHeader className="min-w-0 pr-6 text-left">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            {syncStatus === "offline" ? (
              <CloudOff className="size-4.5 text-amber-500" />
            ) : (
              <Cloud className="size-4.5 text-sky-500" />
            )}
            <span>云同步与已授权浏览器</span>
          </DialogTitle>
          <DialogDescription className="text-xs text-zinc-600 dark:text-zinc-400">
            书签磁贴顺序与大小、默认搜索引擎及外观设置会实时同步至 Cloudflare D1。
          </DialogDescription>
        </DialogHeader>

        {/* Sync Status Banner */}
        <div className="flex min-w-0 items-center justify-between gap-2.5 rounded-2xl bg-white/40 dark:bg-white/6 px-3 py-2.5 ring-1 ring-inset ring-zinc-900/8 dark:ring-white/10">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <span
              className={`size-2 shrink-0 rounded-full ${
                syncStatus === "synced"
                  ? "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.7)]"
                  : syncStatus === "syncing"
                    ? "bg-sky-500 animate-pulse"
                    : syncStatus === "local"
                      ? "bg-zinc-400"
                      : "bg-amber-500"
              }`}
            />
            <div className="min-w-0 flex-1">
              <div className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-50">
                {syncStatus === "synced" &&
                  `已连接 Cloudflare D1（版本 v${syncVersion}）`}
                {syncStatus === "syncing" && "正在与 Cloudflare D1 同步…"}
                {syncStatus === "local" && "本地开发预览模式（仅保存到本机）"}
                {syncStatus === "offline" && "离线缓存模式（联网后自动同步）"}
                {syncStatus === "unauthorized" &&
                  (isExt
                    ? "扩展模式未配对云端（当前仅本地保存）"
                    : "当前浏览器未授权或已失效")}
              </div>
              <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                {cloudEnabled
                  ? connectedOrigin
                    ? `Edge 扩展直连：${connectedOrigin}`
                    : "Local-First 架构：本地秒开，修改防抖单次写入"
                  : isExt
                    ? "输入你的 Cloudflare 域名与配对码即可与 Safari 实时同步"
                    : "部署到线上 Cloudflare Workers 域名后将自动接管 D1 同步与设备配对"}
              </div>
            </div>
          </div>

          {cloudEnabled && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onForceSync}
              className="h-8 rounded-full px-3 text-xs gap-1.5 shrink-0"
            >
              <RefreshCw
                className={`size-3.5 ${syncStatus === "syncing" ? "animate-spin" : ""}`}
              />
              <span>同步</span>
            </Button>
          )}
        </div>

        {error && (
          <div className="rounded-xl bg-red-500/12 px-3 py-2 text-xs text-red-600 dark:text-red-400">
            {error}
          </div>
        )}

        <Separator className="bg-zinc-900/10 dark:bg-white/12" />

        {/* Extension Pairing Flow (only when running inside MV3 extension and not yet connected) */}
        {isExt && !cloudEnabled ? (
          <form onSubmit={handleExtensionConnect} className="min-w-0 space-y-3">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
              <Link2 className="size-3.5" />
              <span>连接你的云端起始页（Edge / Chrome 扩展配对）</span>
            </div>

            <div className="space-y-1">
              <Label htmlFor="ext-origin" className="text-[11px]">
                你的线上起始页域名
              </Label>
              <Input
                id="ext-origin"
                type="text"
                required
                value={extOrigin}
                onChange={(e) => setExtOrigin(e.target.value)}
                placeholder="例如 https://home.example.com"
                className="h-9 rounded-xl text-xs bg-white/45 dark:bg-white/8 border-zinc-900/12 dark:border-white/14"
              />
            </div>

            <Tabs
              value={extMode}
              onValueChange={(v) => setExtMode(v as "pair" | "admin")}
            >
              <TabsList className="grid w-full grid-cols-2 h-8">
                <TabsTrigger value="pair" className="text-xs gap-1.5">
                  <QrCode className="size-3.5" />
                  <span>5 分钟配对码</span>
                </TabsTrigger>
                <TabsTrigger value="admin" className="text-xs gap-1.5">
                  <KeyRound className="size-3.5" />
                  <span>主恢复密钥</span>
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {extMode === "pair" ? (
              <div className="space-y-1">
                <Label htmlFor="ext-code" className="text-[11px]">
                  一次性配对码（在已授权的 Safari 中生成）
                </Label>
                <Input
                  id="ext-code"
                  type="text"
                  required
                  value={extCode}
                  onChange={(e) => setExtCode(e.target.value)}
                  onBlur={() => {
                    if (extCode.trim()) setExtCode(extractPairingCodeInput(extCode));
                  }}
                  placeholder="XXXX-XXXX（或直接粘贴完整配对链接）"
                  className="h-9 rounded-xl font-mono tracking-widest uppercase text-xs bg-white/45 dark:bg-white/8 border-zinc-900/12 dark:border-white/14"
                />
              </div>
            ) : (
              <div className="space-y-1">
                <Label htmlFor="ext-admin" className="text-[11px]">
                  主恢复密钥 (ADMIN_SECRET)
                </Label>
                <Input
                  id="ext-admin"
                  type="password"
                  required
                  value={extAdminSecret}
                  onChange={(e) => setExtAdminSecret(e.target.value)}
                  placeholder="输入部署时设置的 ADMIN_SECRET"
                  className="h-9 rounded-xl text-xs bg-white/45 dark:bg-white/8 border-zinc-900/12 dark:border-white/14"
                />
              </div>
            )}

            <div className="space-y-1">
              <Label htmlFor="ext-dev-name" className="text-[11px]">
                当前浏览器备注名
              </Label>
              <Input
                id="ext-dev-name"
                type="text"
                maxLength={40}
                value={extDeviceName}
                onChange={(e) => setExtDeviceName(e.target.value)}
                placeholder="例如 Windows Edge"
                className="h-9 rounded-xl text-xs bg-white/45 dark:bg-white/8 border-zinc-900/12 dark:border-white/14"
              />
            </div>

            <Button
              type="submit"
              disabled={extPairing}
              className="w-full h-9 rounded-full bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 text-xs font-medium"
            >
              {extPairing ? "正在验证并同步数据…" : "授权并连接云同步"}
            </Button>
          </form>
        ) : (
        <>
        {/* Authorized Devices List */}
        <div className="min-w-0 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-200">
              已授权设备 {cloudEnabled ? `(${devices.length})` : ""}
            </span>
            {cloudEnabled && (
              <button
                type="button"
                onClick={loadDeviceList}
                className="shrink-0 text-[11px] text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
              >
                刷新列表
              </button>
            )}
          </div>

          {!cloudEnabled ? (
            <div className="rounded-2xl bg-white/30 dark:bg-white/5 px-4 py-3 text-xs text-zinc-600 dark:text-zinc-400">
              当前处于 <code className="font-mono">localhost</code> 本地预览，已授权设备列表与单次配对码接口将在部署到你的线上域名后实时生效。
            </div>
          ) : loading ? (
            <div className="py-4 text-center text-xs text-zinc-500">
              正在读取已授权浏览器…
            </div>
          ) : (
            <div className="space-y-2">
              {devices.map((dev) => (
                <div
                  key={dev.id}
                  className="flex items-center justify-between gap-2 rounded-2xl bg-white/38 dark:bg-white/6 px-3.5 py-2.5 ring-1 ring-inset ring-zinc-900/6 dark:ring-white/10"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-zinc-900/6 dark:bg-white/10 text-zinc-700 dark:text-zinc-200">
                      <DeviceIcon type={dev.clientType} />
                    </span>
                    <div className="min-w-0 flex-1">
                      {renamingId === dev.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleCommitRename(dev.id);
                          }}
                          className="flex items-center gap-1.5"
                        >
                          <Input
                            autoFocus
                            value={renameValue}
                            onChange={(e) => setRenameValue(e.target.value)}
                            onBlur={() => handleCommitRename(dev.id)}
                            className="h-7 rounded-lg text-xs bg-white/70 dark:bg-zinc-900/70"
                          />
                        </form>
                      ) : (
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-medium text-zinc-900 dark:text-zinc-50">
                            {dev.name}
                          </span>
                          {dev.isCurrent && (
                            <span className="shrink-0 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300">
                              当前设备
                            </span>
                          )}
                        </div>
                      )}
                      <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                        {CLIENT_TYPE_LABELS[dev.clientType] || dev.clientType} ·{" "}
                        {formatRelativeTime(dev.lastSeenAt)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      title="重命名设备"
                      onClick={() => {
                        setRenamingId(dev.id);
                        setRenameValue(dev.name);
                      }}
                      className="inline-flex size-7 items-center justify-center rounded-full text-zinc-500 hover:bg-zinc-900/8 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-white/12 dark:hover:text-white cursor-pointer"
                    >
                      <Pencil className="size-3.5" />
                    </button>
                    {!dev.isCurrent && (
                      <button
                        type="button"
                        title="吊销该浏览器访问权限"
                        onClick={() => handleRevoke(dev)}
                        className="inline-flex size-7 items-center justify-center rounded-full text-red-500/80 hover:bg-red-500/12 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <Separator className="bg-zinc-900/10 dark:bg-white/12" />

        {/* Enroll New Browser via 5-min Single-Use Code + Local SVG QR */}
        <form onSubmit={handleGeneratePairCode} className="min-w-0 space-y-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200">
            <QrCode className="size-3.5" />
            <span>授权新浏览器（5 分钟单次配对码）</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <Label htmlFor="pair-device-name" className="text-[11px]">
                新设备名称
              </Label>
              <Input
                id="pair-device-name"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="如 iPhone Safari / Windows Edge"
                className="h-9 rounded-xl text-xs bg-white/45 dark:bg-white/8 border-zinc-900/12 dark:border-white/14"
              />
            </div>

            <div className="space-y-1">
              <Label className="text-[11px]">客户端类型</Label>
              <Tabs
                value={newClientType}
                onValueChange={(v) =>
                  setNewClientType(v as AuthorizedDevice["clientType"])
                }
              >
                <TabsList className="grid w-full grid-cols-3 h-9">
                  <TabsTrigger value="safari-ios" className="text-[11px]">
                    iOS
                  </TabsTrigger>
                  <TabsTrigger value="safari-mac" className="text-[11px]">
                    Mac
                  </TabsTrigger>
                  <TabsTrigger value="edge-ext" className="text-[11px]">
                    Edge
                  </TabsTrigger>
                </TabsList>
              </Tabs>
            </div>
          </div>

          <Button
            type="submit"
            disabled={!cloudEnabled || creatingPair}
            className="w-full h-9 rounded-full bg-zinc-900 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200 text-xs font-medium"
          >
            {creatingPair ? "正在生成配对码…" : "生成一次性配对码与二维码"}
          </Button>
        </form>

        {pairResult && (
          <div className="rounded-2xl bg-white/55 dark:bg-white/8 p-4 space-y-3 ring-1 ring-inset ring-zinc-900/10 dark:ring-white/12">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              {qrSvg && (
                <div
                  className="size-32 shrink-0 overflow-hidden rounded-xl bg-white p-1.5 shadow-sm"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              )}
              <div className="min-w-0 flex-1 space-y-2 text-center sm:text-left">
                <div className="font-mono text-2xl font-bold tracking-[0.14em] text-zinc-950 dark:text-white">
                  {pairResult.code}
                </div>
                <p className="text-[11px] text-zinc-600 dark:text-zinc-300 leading-relaxed">
                  5 分钟内单次有效。iPhone 请用系统「相机」扫码，或在 Safari 中手动输入上方配对码。
                </p>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 pt-0.5">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleCopy("code", pairResult.code)}
                    className="h-7 rounded-full text-xs gap-1"
                  >
                    {copiedKey === "code" ? (
                      <Check className="size-3" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    <span>{copiedKey === "code" ? "已复制" : "复制配对码"}</span>
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => handleCopy("url", pairResult.pairUrl)}
                    className="h-7 rounded-full text-xs gap-1"
                  >
                    {copiedKey === "url" ? (
                      <Check className="size-3" />
                    ) : (
                      <Copy className="size-3" />
                    )}
                    <span>{copiedKey === "url" ? "已复制" : "复制配对链接"}</span>
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}

        {cloudEnabled && (
          <div className="flex justify-end pt-1">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={handleLogoutCurrent}
              className="rounded-full text-xs text-zinc-500 hover:text-red-600 gap-1.5"
            >
              <LogOut className="size-3.5" />
              <span>{isExt ? "断开当前扩展同步" : "锁定当前浏览器"}</span>
            </Button>
          </div>
        )}
        </>
        )}
      </DialogContent>
    </Dialog>
  );
}
