"use client";

import { sdk } from "@farcaster/miniapp-sdk";
import { Image as ImageIcon, Link2, Loader2, MessageSquare, Wand2 } from "lucide-react";
import { useEffect, useState } from "react";
import { PicoHero } from "@/components/pico-logo";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { getConnectedWallet } from "@/lib/farcaster-wallet";
import { TOOLS, type Tool, type ToolId } from "@/lib/tools";

const ICONS: Record<ToolId, React.ComponentType<{ className?: string }>> = {
  image: ImageIcon,
  scrape: Link2,
  ask: Wand2,
  "summarize-thread": MessageSquare,
};

type Result =
  | { kind: "image"; url: string; prompt: string }
  | { kind: "text"; text: string; title?: string; sourceUrl?: string };

export function Launcher() {
  const [activeId, setActiveId] = useState<ToolId>(TOOLS[0].id);
  const [inputs, setInputs] = useState<Record<string, string>>({});
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [hasFarcasterHost, setHasFarcasterHost] = useState<boolean | null>(null);

  useEffect(() => {
    sdk.actions.ready().catch(() => {});
    // Detect whether we're inside a real Farcaster client. The SDK can return
    // a stub provider in a regular browser tab — it exists but throws on real
    // RPC calls. So we probe with eth_chainId (read-only, side-effect free).
    (async () => {
      try {
        const provider = await sdk.wallet.getEthereumProvider();
        if (!provider) return setHasFarcasterHost(false);
        await provider.request({ method: "eth_chainId" });
        setHasFarcasterHost(true);
      } catch {
        setHasFarcasterHost(false);
      }
    })();
  }, []);

  const tool = TOOLS.find((t) => t.id === activeId)!;

  function setField(name: string, value: string) {
    setInputs((prev) => ({ ...prev, [name]: value }));
  }

  async function run() {
    setError(null);
    setResult(null);

    const missing = tool.fields.filter(
      (f) => f.required && !inputs[f.name]?.trim(),
    );
    if (missing.length) {
      setError(`Missing: ${missing.map((m) => m.label).join(", ")}`);
      return;
    }

    setRunning(true);
    try {
      // Two distinct failure modes — connect (wallet not available, e.g.
      // browser tab outside Warpcast) and payment (x402 signing/settlement).
      // Both manifest as cryptic viem `RpcResponse.InternalError`s, so we
      // wrap each separately and translate them into actionable messages.
      let fetchWithPay: Awaited<ReturnType<typeof getConnectedWallet>>["fetchWithPay"];
      try {
        ({ fetchWithPay } = await getConnectedWallet());
      } catch (e) {
        console.error("[pico] wallet connect failed:", e);
        throw new Error(
          "Wallet not available. Open this Mini App inside Warpcast (or another Farcaster client) so payments can be signed.",
        );
      }

      const body = JSON.stringify(
        Object.fromEntries(
          tool.fields.map((f) => [f.name, inputs[f.name] ?? ""]),
        ),
      );
      let res: Response;
      try {
        res = await fetchWithPay(tool.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body,
        });
      } catch (e) {
        console.error("[pico] x402 payment failed:", e);
        // Surface the real error (wallet rejection, signing error, etc.)
        const reason = e instanceof Error ? e.message : String(e);
        throw new Error(`Payment failed: ${reason}`);
      }
      if (!res.ok) {
        let message = `Request failed (${res.status}).`;
        try {
          const data = await res.clone().json();
          // x402 payment-error body has { error, invalidReason }
          if (data?.invalidReason) {
            message = `Payment rejected: ${data.invalidReason}`;
          } else if (data?.error && typeof data.error === "string") {
            message = data.error;
          } else if (res.status === 402) {
            // Try payment-required header for more detail
            const hdr = res.headers.get("payment-required");
            if (hdr) {
              try {
                const decoded = JSON.parse(atob(hdr));
                message = `Payment required — ${decoded?.error ?? "unpaid"}`;
              } catch { /* ignore */ }
            }
          }
        } catch {
          const text = await res.text().catch(() => "");
          if (text) message = text.slice(0, 200);
        }
        throw new Error(message);
      }
      setResult((await res.json()) as Result);
    } catch (e) {
      console.error("[pico] run failed:", e);
      setError(e instanceof Error ? e.message : "Something went wrong.");
    } finally {
      setRunning(false);
    }
  }

  async function castResult() {
    if (!result) return;
    const text =
      result.kind === "image"
        ? `${result.prompt}\n\nmade with pico — pennies of AI, settled inline ↗`
        : `${result.text}${
            result.sourceUrl ? `\n\nsource: ${result.sourceUrl}` : ""
          }\n\nvia pico — pennies of AI, settled inline ↗`;
    const embeds: string[] = result.kind === "image" ? [result.url] : [];
    try {
      await sdk.actions.composeCast({ text, embeds: embeds as [string] });
    } catch {
      // Fallback for browsers / clients that don't support composeCast.
      const fallback = `https://warpcast.com/~/compose?text=${encodeURIComponent(text)}`;
      window.open(fallback, "_blank");
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 p-4">
      <header className="flex items-center justify-between">
        <PicoHero />
        <Badge variant="secondary" className="font-mono text-[10px]">
          {(process.env.NEXT_PUBLIC_X402_NETWORK?.trim() || "base-sepolia").replace("eip155:8453", "base").replace("eip155:84532", "base-sepolia")}
        </Badge>
      </header>

      {hasFarcasterHost === false && (
        <Alert>
          <AlertTitle>Open in Warpcast to pay</AlertTitle>
          <AlertDescription>
            pico settles via your Farcaster wallet. In a normal browser tab the
            wallet isn&apos;t available, so payments will fail. Add this URL as
            a Mini App embed in a cast and tap from there.
          </AlertDescription>
        </Alert>
      )}

      <Tabs value={activeId} onValueChange={(v) => setActiveId(v as ToolId)}>
        <TabsList className="grid w-full grid-cols-4">
          {TOOLS.map((t) => {
            const Icon = ICONS[t.id];
            return (
              <TabsTrigger key={t.id} value={t.id} className="gap-1.5">
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{t.label}</span>
              </TabsTrigger>
            );
          })}
        </TabsList>
      </Tabs>

      <ToolForm
        tool={tool}
        inputs={inputs}
        onChange={setField}
        onRun={run}
        running={running}
      />

      {error && (
        <Alert variant="destructive">
          <AlertTitle>Run failed</AlertTitle>
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      )}

      {running && <ResultSkeleton kind={tool.resultKind} />}
      {!running && result && (
        <ResultView result={result} onCast={castResult} />
      )}
    </div>
  );
}

function ToolForm({
  tool,
  inputs,
  onChange,
  onRun,
  running,
}: {
  tool: Tool;
  inputs: Record<string, string>;
  onChange: (name: string, value: string) => void;
  onRun: () => void;
  running: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{tool.label}</CardTitle>
        <CardDescription>{tool.tagline}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {tool.fields.map((f) => (
          <div key={f.name} className="flex flex-col gap-2">
            <Label htmlFor={f.name}>{f.label}</Label>
            {f.type === "textarea" ? (
              <Textarea
                id={f.name}
                placeholder={f.placeholder}
                value={inputs[f.name] ?? ""}
                onChange={(e) => onChange(f.name, e.target.value)}
                rows={4}
              />
            ) : (
              <Input
                id={f.name}
                type={f.type === "url" ? "url" : "text"}
                placeholder={f.placeholder}
                value={inputs[f.name] ?? ""}
                onChange={(e) => onChange(f.name, e.target.value)}
              />
            )}
          </div>
        ))}
        <Separator />
        <div className="flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            Charged: <span className="font-mono">{tool.price}</span> USDC
          </span>
          <Button onClick={onRun} disabled={running}>
            {running ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Working…
              </>
            ) : (
              `Pay ${tool.price} & Run`
            )}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

function ResultSkeleton({ kind }: { kind: "image" | "text" }) {
  return (
    <Card>
      <CardContent className="pt-6">
        {kind === "image" ? (
          <Skeleton className="aspect-square w-full" />
        ) : (
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ResultView({
  result,
  onCast,
}: {
  result: Result;
  onCast: () => void;
}) {
  return (
    <Card>
      <CardContent className="flex flex-col gap-4 pt-6">
        {result.kind === "image" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={result.url}
            alt={result.prompt}
            className="w-full rounded-md border border-border"
          />
        ) : (
          <div className="whitespace-pre-wrap text-sm leading-relaxed">
            {result.text}
            {result.sourceUrl && (
              <div className="mt-3 truncate text-xs text-muted-foreground">
                {result.sourceUrl}
              </div>
            )}
          </div>
        )}
        <div className="flex justify-end">
          <Button variant="secondary" onClick={onCast}>
            Cast it
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
