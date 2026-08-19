"use client";

import { sdk } from "@farcaster/miniapp-sdk";
import { Image as ImageIcon, Link2, Loader2, MessageSquare, Wand2, Activity, ShieldCheck } from "lucide-react";
import { useEffect, useState } from "react";
import { createPublicClient, formatUnits, http } from "viem";
import { base, baseSepolia, unichain, unichainSepolia } from "viem/chains";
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
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getConnectedWallet, type SupportedNetwork } from "@/lib/farcaster-wallet";
import { TOOLS, type Tool, type ToolId } from "@/lib/tools";

const NETWORK_CONFIG = {
  "base": { 
    name: "Base", 
    chain: base, 
    usdc: "0x833589fcd6edb6e08f4c7c32d4f71b54bda02913" as `0x${string}` 
  },
  "base-sepolia": { 
    name: "Base Sepolia", 
    chain: baseSepolia, 
    usdc: "0x036CbD53842c5426634e7929541eC2318f3dCF7e" as `0x${string}` 
  },
  "unichain": { 
    name: "Unichain", 
    chain: unichain as any, 
    usdc: "0x078D782b760474a361dDA0AF3839290b0EF57AD6" as `0x${string}` 
  },
  "unichain-sepolia": { 
    name: "Unichain Sepolia", 
    chain: unichainSepolia as any, 
    usdc: "0x31d0220469e10c4E71834a79b1f276d740d3768F" as `0x${string}` 
  },
} as const;

const ERC20_ABI = [{ inputs: [{ name: "account", type: "address" }], name: "balanceOf", outputs: [{ type: "uint256" }], stateMutability: "view", type: "function" }] as const;

const ICONS: Record<ToolId, React.ComponentType<{ className?: string }>> = {
  image: ImageIcon,
  scrape: Link2,
  ask: Wand2,
  "summarize-thread": MessageSquare,
  "swap-signal": Activity,
  safescore: ShieldCheck,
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
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const [usdcBalance, setUsdcBalance] = useState<string | null>(null);
  const [fid, setFid] = useState<string | null>(null);
  const [referral, setReferral] = useState<{ invited: number; credit: number } | null>(null);
  
  const [selectedNetwork, setSelectedNetwork] = useState<SupportedNetwork>(() => {
    const raw = (process.env.NEXT_PUBLIC_X402_NETWORK ?? "base-sepolia").trim().toLowerCase();
    if (raw === "base" || raw === "eip155:8453") return "base";
    if (raw === "unichain" || raw === "eip155:130") return "unichain";
    if (raw === "unichain-sepolia" || raw === "eip155:1301") return "unichain-sepolia";
    return "base-sepolia";
  });

  const config = NETWORK_CONFIG[selectedNetwork];
  const IS_MAINNET_CLIENT = selectedNetwork === "base" || selectedNetwork === "unichain";

  useEffect(() => {
    sdk.actions.ready().catch(() => {});
    (async () => {
      try {
        const provider = await sdk.wallet.getEthereumProvider();
        if (!provider) return setHasFarcasterHost(false);
        setHasFarcasterHost(true);
        
        // Use the selected network to get the wallet and balance
        const { address } = await getConnectedWallet(selectedNetwork);
        if (address) {
          setWalletAddress(address);
          try {
            const publicClient = createPublicClient({ chain: config.chain, transport: http() });
            const bal = await publicClient.readContract({
              address: config.usdc,
              abi: ERC20_ABI,
              functionName: "balanceOf",
              args: [address as `0x${string}`],
            });
            setUsdcBalance(formatUnits(bal, 6));
          } catch (e) {
            console.error("Balance check failed:", e);
            setUsdcBalance("?");
          }
        }
      } catch (e) {
        console.error("Wallet initialization failed:", e);
        setHasFarcasterHost(false);
      }
    })();
  }, [selectedNetwork, config.chain, config.usdc]);

  // Resolve FID and referral state
  useEffect(() => {
    (async () => {
      let myFid: string | null = null;
      try {
        const ctx = await sdk.context;
        const raw = ctx?.user?.fid;
        if (typeof raw === "number") myFid = String(raw);
      } catch {
        // Outside Warpcast — no FID context.
      }
      if (myFid) setFid(myFid);

      try {
        const params = new URLSearchParams(window.location.search);
        const refRaw = params.get("ref")?.trim();
        if (myFid && refRaw && /^[0-9]+$/.test(refRaw) && refRaw !== myFid) {
          await fetch("/api/referral", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ referrer: refRaw, referee: myFid }),
          }).catch(() => {});
        }
      } catch {
        /* ignore */
      }

      if (myFid) {
        try {
          const res = await fetch(`/api/referral?fid=${encodeURIComponent(myFid)}`);
          if (res.ok) setReferral(await res.json());
        } catch {
          /* ignore */
        }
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
      let fetchWithPay: Awaited<ReturnType<typeof getConnectedWallet>>["fetchWithPay"];
      try {
        ({ fetchWithPay } = await getConnectedWallet(selectedNetwork));
      } catch (e) {
        console.error("[pico] wallet connect failed:", e);
        throw new Error(
          "Wallet not available. Open this Mini App inside Warpcast so payments can be signed.",
        );
      }

      const body = JSON.stringify(
        Object.fromEntries(
          tool.fields.map((f) => [f.name, inputs[f.name] ?? ""]),
        ),
      );
      let res: Response;
      try {
        const headers: Record<string, string> = {
          "Content-Type": "application/json",
          "X-X402-Network": selectedNetwork, // Pass network to backend if needed
        };
        if (fid) headers["X-Pico-FID"] = fid;
        res = await fetchWithPay(tool.endpoint, {
          method: "POST",
          headers,
          body,
        });
      } catch (e) {
        console.error("[pico] x402 payment failed:", e);
        const reason = e instanceof Error ? e.message : String(e);
        throw new Error(`Payment failed: ${reason}`);
      }
      if (!res.ok) {
        let message = `Request failed (${res.status}).`;
        try {
          const data = await res.clone().json();
          if (data?.invalidReason) {
            message = `Payment rejected: ${data.invalidReason}`;
          } else if (data?.error && typeof data.error === "string") {
            message = data.error;
          } else if (res.status === 402) {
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
    const shareUrl = fid
      ? `${process.env.NEXT_PUBLIC_APP_URL ?? ""}?ref=${fid}`
      : process.env.NEXT_PUBLIC_APP_URL ?? "";
    const stamp = `made with pico — pennies of AI, settled inline ↗${
      shareUrl ? ` ${shareUrl}` : ""
    }`;
    const text =
      result.kind === "image"
        ? `${result.prompt}\n\n${stamp}`
        : `${result.text}${
            result.sourceUrl ? `\n\nsource: ${result.sourceUrl}` : ""
          }\n\n${stamp}`;
    const embeds: string[] = result.kind === "image" ? [result.url] : [];
    try {
      await sdk.actions.composeCast({ text, embeds: embeds as [string] });
    } catch {
      const fallback = `https://warpcast.com/~/compose?text=${encodeURIComponent(text)}`;
      window.open(fallback, "_blank");
    }
  }

  async function castInvite() {
    const shareUrl = fid
      ? `${process.env.NEXT_PUBLIC_APP_URL ?? "https://pico-silk.vercel.app"}?ref=${fid}`
      : process.env.NEXT_PUBLIC_APP_URL ?? "https://pico-silk.vercel.app";
    const text = `pico — pennies of AI on Farcaster.\n\npay $0.05, get a thing, post it.\n\n${shareUrl}`;
    try {
      await sdk.actions.composeCast({ text, embeds: [shareUrl] });
    } catch {
      window.open(
        `https://warpcast.com/~/compose?text=${encodeURIComponent(text)}`,
        "_blank",
      );
    }
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 p-4">
      <header className="flex items-center justify-between">
        <PicoHero />
        <div className="flex flex-col items-end gap-1.5">
          <Select value={selectedNetwork} onValueChange={(v) => setSelectedNetwork(v as SupportedNetwork)}>
            <SelectTrigger className="h-7 w-[130px] text-[10px] font-mono">
              <SelectValue placeholder="Network" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="base" className="text-[10px] font-mono">Base</SelectItem>
              <SelectItem value="base-sepolia" className="text-[10px] font-mono">Base Sepolia</SelectItem>
              <SelectItem value="unichain" className="text-[10px] font-mono">Unichain</SelectItem>
              <SelectItem value="unichain-sepolia" className="text-[10px] font-mono">Unichain Sepolia</SelectItem>
            </SelectContent>
          </Select>

          {fid && (
            <Button
              size="sm"
              variant="ghost"
              onClick={castInvite}
              className="h-7 px-2 text-[11px]"
              title={
                referral
                  ? `Invited: ${referral.invited} · Free calls: ${referral.credit}`
                  : "Invite friends — both get 2 free calls"
              }
            >
              Invite
              {referral && referral.invited > 0 ? (
                <span className="ml-1 text-muted-foreground">· {referral.invited}</span>
              ) : null}
            </Button>
          )}
        </div>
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

      {walletAddress && (
        <div className="rounded-lg border border-border bg-muted/30 px-3 py-2 text-xs space-y-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">Signing wallet</span>
            <span className="font-mono truncate max-w-[180px]">{walletAddress}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-muted-foreground">USDC balance</span>
            <span className={`font-mono font-medium ${parseFloat(usdcBalance ?? "0") < 0.1 ? "text-destructive" : "text-green-500"}`}>
              {usdcBalance ?? "…"} USDC
            </span>
          </div>
          {parseFloat(usdcBalance ?? "0") < 0.1 && (
            <div className="pt-1 text-destructive">
              ⚠ Not enough USDC.{" "}
              {IS_MAINNET_CLIENT ? (
                <span>Send USDC on {config.name} to this address to use pico.</span>
              ) : (
                <a
                  href={selectedNetwork.includes("unichain") ? "https://faucet.uniswap.org" : `https://faucet.circle.com/?address=${walletAddress}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  Get free testnet USDC →
                </a>
              )}
            </div>
          )}
        </div>
      )}


      <Tabs value={activeId} onValueChange={(v) => setActiveId(v as ToolId)}>
        <TabsList className="grid w-full grid-cols-5">
          {TOOLS.map((t) => {
            const Icon = ICONS[t.id];
            return (
              <TabsTrigger key={t.id} value={t.id} className="gap-1.5 px-2">
                <Icon className="h-4 w-4 shrink-0" />
                <span className="hidden md:inline truncate">{t.label}</span>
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

      {/* x402-list badge */}
      <div className="flex justify-center pt-2 pb-4">
        <a
          href="https://x402-list.com/services/pico?utm_source=badge&utm_medium=referral&utm_campaign=embed"
          target="_blank"
          rel="noopener noreferrer"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="https://x402-list.com/badge/pico.svg"
            alt="Listed on x402-list"
            height={28}
            className="h-7"
          />
        </a>
      </div>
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
