"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronDown, Eye, Loader2, LogOut, User, Wallet } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Identicon } from "@/components/stellar/Identicon";
import { truncateKey } from "@/lib/stellar/strkey";
import { getClientNetwork } from "@/lib/stellar/clientConfig";
import { cn } from "@/lib/utils";

const STORAGE_KEY = "wallet_address";

let kitReady = false;

// kit is browser-only and heavy, load it on first click
async function loadKit() {
  const [{ StellarWalletsKit, Networks }, { defaultModules }] = await Promise.all([
    import("@creit.tech/stellar-wallets-kit"),
    import("@creit.tech/stellar-wallets-kit/modules/utils"),
  ]);
  if (!kitReady) {
    StellarWalletsKit.init({
      // every wallet the kit can load without extra setup
      modules: defaultModules(),
      network:
        getClientNetwork().id === "mainnet" ? Networks.PUBLIC : Networks.TESTNET,
    });
    kitReady = true;
  }
  return StellarWalletsKit;
}

// wallet connect via Stellar Wallets Kit, in our own dialog
export function WalletButton() {
  const [address, setAddress] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    setAddress(localStorage.getItem(STORAGE_KEY));
  }, []);

  function connected(address: string) {
    localStorage.setItem(STORAGE_KEY, address);
    setAddress(address);
    setOpen(false);
  }

  async function disconnect() {
    localStorage.removeItem(STORAGE_KEY);
    setAddress(null);
    if (kitReady) {
      const { StellarWalletsKit } = await import(
        "@creit.tech/stellar-wallets-kit"
      );
      StellarWalletsKit.disconnect().catch(() => {});
    }
  }

  if (!address) {
    return (
      <>
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground transition-opacity duration-150 hover:opacity-90"
        >
          <Wallet className="size-3.5" aria-hidden="true" />
          Connect
        </button>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogContent>{open && <WalletPicker onConnected={connected} />}</DialogContent>
        </Dialog>
      </>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-border px-2.5 py-1 text-xs transition-colors duration-150 hover:bg-surface-2"
          aria-label="Wallet menu"
        >
          <Identicon address={address} size={14} className="rounded-[2px]" />
          <span className="font-mono">{truncateKey(address)}</span>
          <ChevronDown className="size-3 text-dim" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link href={`/account/${address}`} className="text-sm">
            <User className="size-3.5" aria-hidden="true" />
            My account
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onClick={disconnect} className="text-sm">
          <LogOut className="size-3.5" aria-hidden="true" />
          Disconnect
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface KitWallet {
  id: string;
  name: string;
  icon: string;
  url: string;
  isAvailable: boolean;
}

type Wallets = { state: "loading" } | { state: "failed" } | { state: "ready"; list: KitWallet[] };

// the wallets this browser can open now as cards, the rest as install links
function WalletPicker({ onConnected }: { onConnected: (address: string) => void }) {
  const [wallets, setWallets] = useState<Wallets>({ state: "loading" });
  const [connecting, setConnecting] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    loadKit()
      .then((kit) => kit.refreshSupportedWallets())
      .then((list) => live && setWallets({ state: "ready", list }))
      .catch(() => live && setWallets({ state: "failed" }));
    return () => {
      live = false;
    };
  }, []);

  async function connect(wallet: KitWallet) {
    setConnecting(wallet.id);
    setFailed(null);
    try {
      const kit = await loadKit();
      kit.setWallet(wallet.id);
      const { address } = await kit.fetchAddress();
      onConnected(address);
    } catch {
      setFailed(`${wallet.name} didn't share an address. Unlock it and approve the request, then try again.`);
    } finally {
      setConnecting(null);
    }
  }

  const list = wallets.state === "ready" ? wallets.list : [];
  const ready = list.filter((w) => w.isAvailable);
  const missing = list.filter((w) => !w.isAvailable);

  return (
    <>
      <div className="flex flex-col gap-1 border-b border-border p-5 pr-14">
        <DialogTitle>Connect a wallet</DialogTitle>
        <DialogDescription>Pick the wallet that holds your account.</DialogDescription>
      </div>

      <div className="flex flex-col gap-5 overflow-y-auto p-5">
        {wallets.state === "loading" && (
          <div className="grid grid-cols-2 gap-3" aria-busy="true" aria-label="Loading wallets">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} className="h-[108px] rounded-lg" />
            ))}
          </div>
        )}

        {wallets.state === "failed" && (
          <p role="alert" className="py-6 text-center text-sm text-dim">
            Couldn&apos;t load the wallet list. Close this and try again.
          </p>
        )}

        {wallets.state === "ready" && (
          <>
            <section className="flex flex-col gap-2.5">
              <h3 className="text-xs font-medium text-dim">Ready in this browser</h3>
              {ready.length === 0 ? (
                <p className="rounded-lg border border-dashed border-border p-4 text-sm text-dim">
                  No wallet found in this browser. Install one below, then reload the page.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  {ready.map((w) => (
                    <button
                      key={w.id}
                      type="button"
                      onClick={() => connect(w)}
                      disabled={connecting !== null}
                      aria-busy={connecting === w.id}
                      className={cn(
                        "group flex cursor-pointer flex-col items-start gap-3 rounded-lg border border-border bg-surface-2/40 p-4 text-left transition-colors duration-150",
                        "hover:border-gold/60 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden",
                        "disabled:cursor-default disabled:opacity-50 aria-busy:border-gold/60 aria-busy:opacity-100",
                      )}
                    >
                      <WalletIcon wallet={w} className="size-10" />
                      <span className="flex w-full items-center justify-between gap-2">
                        <span className="truncate text-sm font-medium">{w.name}</span>
                        {connecting === w.id ? (
                          <Loader2 className="size-3.5 shrink-0 animate-spin text-gold motion-reduce:animate-none" aria-hidden="true" />
                        ) : (
                          <span className="flex shrink-0 items-center gap-1.5 text-xs text-dim">
                            <span className="size-1.5 rounded-full bg-ok" aria-hidden="true" />
                            Ready
                          </span>
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              {failed && (
                <p role="alert" className="text-xs text-fail">
                  {failed}
                </p>
              )}
            </section>

            {missing.length > 0 && (
              <section className="flex flex-col gap-2.5">
                <h3 className="text-xs font-medium text-dim">More wallets</h3>
                <div className="grid grid-cols-2 gap-2">
                  {missing.map((w) => (
                    <a
                      key={w.id}
                      href={w.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Install ${w.name}`}
                      className="group flex min-h-11 items-center gap-2.5 rounded-lg border border-border px-3 py-2 transition-colors duration-150 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden"
                    >
                      <WalletIcon wallet={w} className="size-6" />
                      <span className="min-w-0 flex-1 truncate text-sm">{w.name}</span>
                      <span className="flex shrink-0 items-center gap-0.5 text-xs text-dim group-hover:text-foreground">
                        Install
                        <ArrowUpRight className="size-3" aria-hidden="true" />
                      </span>
                    </a>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>

      <p className="flex items-center gap-2 border-t border-border px-5 py-3 text-xs text-dim">
        <Eye className="size-3.5 shrink-0" aria-hidden="true" />
        Read-only: we only see your public address, and never ask you to sign anything.
      </p>
    </>
  );
}

function WalletIcon({ wallet, className }: { wallet: KitWallet; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={wallet.icon} alt="" className={cn("shrink-0 rounded-lg object-contain", className)} loading="lazy" />
  );
}
