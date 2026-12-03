import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useState, useRef, useEffect, useMemo } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Upload, RefreshCw, Sparkles } from "lucide-react";
import { Header } from "@/components/wigsmi/Header";
import { Footer } from "@/components/wigsmi/Footer";
import { WigTryOnEngine } from "@/components/try-on/WigTryOnEngine";
import { SelectedWigBanner } from "@/components/try-on/SelectedWigBanner";

import { TryOnResultActions } from "@/components/try-on/TryOnResultActions";
import { ResultBuyButton } from "@/components/try-on/ResultBuyButton";
import {
  fetchFeaturedWigs,
  fetchRetailerBySlug,
  fetchWigsByRetailerId,
  fetchWigById,
  type Wig,
} from "@/lib/wigs";
import { stashSelfie } from "@/lib/selfie-handoff";
import { getPublicWidgetData } from "@/lib/widget-public.functions";
import { generateAnonymousTryOn, getAnonymousTryOnStatus } from "@/lib/try-on.functions";
import { getOrCreateDeviceId, computeFingerprint } from "@/lib/anon-fingerprint";
import { blobToBase64 } from "@/hooks/useApplyWig";
import { useAuth } from "@/contexts/auth-context";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

type Search = { wig?: string; widget?: string; r?: string };

export const Route = createFileRoute("/try-on")({
  staticData: { sitemap: true },
  validateSearch: (s: Record<string, unknown>): Search => ({
    wig: typeof s.wig === "string" ? s.wig : undefined,
    widget: typeof s.widget === "string" ? s.widget : undefined,
    r: typeof s.r === "string" ? s.r : undefined,
  }),
  loaderDeps: ({ search: { widget, r } }) => ({ widget, r }),
  loader: ({ deps }) => loadInitialTryOnStyles(deps),
  errorComponent: TryOnError,
  notFoundComponent: TryOnNotFound,
  head: () => ({
    links: [{ rel: "canonical", href: "https://wigsmi.com/try-on" }],
    meta: [
      { name: "twitter:card", content: "summary_large_image" },
      { property: "og:type", content: "website" },
      { property: "og:url", content: "https://wigsmi.com/try-on" },
      { title: "Try a wig on - Wigsmi" },
      {
        name: "description",
        content:
          "Upload a selfie and see any wig on your skin in seconds. Free to try, no account needed.",
      },
      { property: "og:title", content: "Try a wig on - Wigsmi" },
      { property: "og:description", content: "Free virtual wig try-on built for Black women." },
    ],
  }),
  component: TryOn,
});

type RetailerScope = {
  id: string;
  display_name: string;
  logo_url: string | null;
  brand_primary: string | null;
};

async function loadInitialTryOnStyles(deps: { widget?: string; r?: string }): Promise<{
  list: Wig[];
  retailerScope: RetailerScope | null;
}> {
  if (deps.widget) {
    try {
      const data = await getPublicWidgetData({ data: { token: deps.widget } });
      if ("ok" in data && data.retailer) {
        return {
          retailerScope: {
            id: data.retailer.id,
            display_name: data.retailer.display_name,
            logo_url: data.retailer.logo_url,
            brand_primary: data.retailer.brand_primary ?? null,
          },
          list: data.wigs as unknown as Wig[],
        };
      }
    } catch {
      // Fall through to the public catalogue if a widget cannot be loaded.
    }
  }

  if (deps.r) {
    const retailer = await fetchRetailerBySlug(deps.r);
    if (retailer) {
      return {
        retailerScope: {
          id: retailer.id,
          display_name: retailer.display_name,
          logo_url: retailer.logo_url,
          brand_primary: retailer.brand_primary,
        },
        list: await fetchWigsByRetailerId(retailer.id, 24),
      };
    }
  }

  return { list: await fetchFeaturedWigs(9), retailerScope: null };
}

function TryOnError() {
  const router = useRouter();
  return (
    <div className="min-h-screen bg-cream">
      <Header />
      <div className="mx-auto max-w-xl px-5 py-20 text-center">
        <p className="font-display text-2xl text-mahogany">Styles could not be loaded.</p>
        <p className="mt-2 text-sm text-muted-foreground">
          Refresh the page or browse the catalogue.
        </p>
        <button
          onClick={() => router.invalidate()}
          className="mt-5 rounded-md bg-mahogany px-5 py-2 text-sm text-cream"
        >
          Try again
        </button>
      </div>
      <Footer />
    </div>
  );
}

function TryOnNotFound() {
  return (
    <div className="min-h-screen bg-cream">
      <Header />
      <div className="mx-auto max-w-xl px-5 py-20 text-center">
        <p className="font-display text-2xl text-mahogany">Try-on page not found.</p>
        <Link to="/try-on" className="mt-5 inline-block text-mahogany underline">
          Start a try-on
        </Link>
      </div>
      <Footer />
    </div>
  );
}

function TryOn() {
  const initialData = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const fetchWidget = useServerFn(getPublicWidgetData);
  const runAnonGenerate = useServerFn(generateAnonymousTryOn);
  const fetchAnonStatus = useServerFn(getAnonymousTryOnStatus);

  const [list, setList] = useState<Wig[]>(initialData.list);
  // The picker has three states so a slow or failed load never reads as an
  // empty catalogue. The initial list is already server-rendered.
  const [listStatus, setListStatus] = useState<"loading" | "ready" | "error">("ready");
  const [retailerScope, setRetailerScope] = useState<RetailerScope | null>(
    initialData.retailerScope,
  );
  const [showAll, setShowAll] = useState(false);
  const skipInitialListLoad = useRef(true);

  const [photo, setPhoto] = useState<File | null>(null);
  const [wig, setWig] = useState<Wig | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<string | null>(null);

  // Anonymous one-free-try-on state.
  const [anonReady, setAnonReady] = useState(false);
  const [deviceId, setDeviceId] = useState<string>("");
  const [fingerprint, setFingerprint] = useState<string>("");
  const [anonUsed, setAnonUsed] = useState(false);
  // Free try-on sets left before an account is required (2 per month to start).
  const [anonRemaining, setAnonRemaining] = useState<number | null>(null);
  // Why the free allowance ran out: this device's monthly allowance, or the
  // per-network safety cap.
  const [anonReason, setAnonReason] = useState<"device" | "network">("device");
  const [applying, setApplying] = useState(false);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [views, setViews] = useState<Record<"front" | "side" | "back", string | null>>({
    front: null,
    side: null,
    back: null,
  });
  const [activeView, setActiveView] = useState<"front" | "side" | "back">("front");
  // Set when a freshly uploaded selfie should generate as soon as we're ready.
  const [pendingAuto, setPendingAuto] = useState(false);

  // Two prompts: (a) post-result "create account" prompt, (b) hard wall on second try.
  const [postPromptOpen, setPostPromptOpen] = useState(false);
  const [wallPromptOpen, setWallPromptOpen] = useState(false);

  const scoped = Boolean(search.widget || search.r) && !showAll;

  // Resolve deviceId + fingerprint + existing anon usage once on mount.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const id = getOrCreateDeviceId();
      const fp = await computeFingerprint();
      if (cancelled) return;
      setDeviceId(id);
      setFingerprint(fp);
      try {
        const status = await fetchAnonStatus({
          data: { deviceId: id, fingerprintHash: fp },
        });
        if (!cancelled) {
          setAnonUsed(Boolean(status?.used));
          setAnonRemaining(status?.remaining ?? null);
          if (status?.reason) setAnonReason(status.reason);
        }
      } catch {
        /* non-fatal - apply will revalidate server-side */
      }
      if (!cancelled) setAnonReady(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [fetchAnonStatus]);

  // After a result is generated, give the user a moment to enjoy it.
  // Open the soft prompt after 4s OR on the first meaningful interaction.
  useEffect(() => {
    if (!resultUrl || user) return;
    let opened = false;
    const open = () => {
      if (opened) return;
      opened = true;
      setPostPromptOpen(true);
    };
    const timer = window.setTimeout(open, 4000);
    const onScroll = () => open();
    const onClick = () => open();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("click", onClick, { capture: true });
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("click", onClick, { capture: true } as any);
    };
  }, [resultUrl, user]);

  // Load catalogue based on URL scope (widget token, retailer slug, or full).
  // The first list already came from the loader, so only later scope changes
  // need a browser-side request.
  useEffect(() => {
    if (skipInitialListLoad.current) {
      skipInitialListLoad.current = false;
      return;
    }
    let cancelled = false;

    async function loadList() {
      if (search.widget && !showAll) {
        try {
          const data = await fetchWidget({ data: { token: search.widget } });
          if (cancelled) return;
          if ("ok" in data && data.retailer) {
            setRetailerScope({
              id: data.retailer.id,
              display_name: data.retailer.display_name,
              logo_url: data.retailer.logo_url,
              brand_primary: data.retailer.brand_primary ?? null,
            });
            setList(data.wigs as unknown as Wig[]);
            return;
          }
        } catch {
          /* fall through */
        }
      }

      if (search.r && !showAll) {
        const retailer = await fetchRetailerBySlug(search.r);
        if (cancelled) return;
        if (retailer) {
          setRetailerScope({
            id: retailer.id,
            display_name: retailer.display_name,
            logo_url: retailer.logo_url,
            brand_primary: retailer.brand_primary,
          });
          const wigs = await fetchWigsByRetailerId(retailer.id, 24);
          if (!cancelled) setList(wigs);
          return;
        }
      }

      setRetailerScope(null);
      const wigs = await fetchFeaturedWigs(9);
      if (!cancelled) setList(wigs);
    }

    async function load() {
      setListStatus("loading");
      try {
        await loadList();
        if (!cancelled) setListStatus("ready");
      } catch {
        if (!cancelled) {
          setList([]);
          setListStatus("error");
        }
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [search.widget, search.r, showAll, fetchWidget]);

  // Only preselect a wig when the URL names one (e.g. arriving from the
  // catalogue). Otherwise the visitor picks a style themselves, which is what
  // decides when generation starts:
  //   - wig chosen first  -> generation starts as soon as the selfie lands
  //   - selfie first      -> generation starts as soon as a wig is chosen
  const initialWigId = search.wig;
  const desiredWig = useMemo(() => {
    if (!initialWigId || list.length === 0) return null;
    return list.find((w) => w.id === initialWigId) ?? null;
  }, [list, initialWigId]);

  useEffect(() => {
    if (desiredWig && !wig) setWig(desiredWig);
  }, [desiredWig, wig]);

  // The catalogue can link to any style, including one outside the shortlist
  // shown here. Fetch it directly so the visitor lands with that exact style
  // already chosen instead of an empty picker.
  useEffect(() => {
    if (!initialWigId || wig || desiredWig) return;
    let cancelled = false;
    fetchWigById(initialWigId).then((w) => {
      if (cancelled || !w) return;
      setWig(w);
      setList((prev) => (prev.some((p) => p.id === w.id) ? prev : [w, ...prev]));
    });
    return () => {
      cancelled = true;
    };
  }, [initialWigId, wig, desiredWig]);

  // Choosing a style. When a selfie is already uploaded, this is the trigger
  // that starts generation.
  const onSelectWig = (w: Wig) => {
    setWig(w);
    setResultUrl(null);
    setViews({ front: null, side: null, back: null });
    if (photo && !applying) setPendingAuto(true);
  };

  const onFile = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      setError("File too large - max 10MB.");
      return;
    }
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) {
      setError("Use JPEG, PNG or WebP.");
      return;
    }
    setError(null);
    setResultUrl(null);
    setViews({ front: null, side: null, back: null });
    setPhoto(f);
    // Uploading a selfie immediately starts the try-on: the user never sees a
    // raw selfie + wig-photo composite.
    setPendingAuto(true);
  };

  const runAnonymousTryOn = async () => {
    if (!wig?.images?.[0]) {
      setError("This wig has no product image.");
      return;
    }
    if (!photo) {
      setError("Upload a selfie first.");
      return;
    }
    setError(null);
    setApplying(true);
    try {
      const userPhotoBase64 = await blobToBase64(photo);
      const toAbsolute = (u: string) => new URL(u, window.location.origin).href;
      const wigImageUrl = toAbsolute(wig.images[0]);
      const out = await runAnonGenerate({
        data: {
          deviceId,
          fingerprintHash: fingerprint,
          userPhotoBase64,
          userPhotoMimeType: photo.type as "image/jpeg" | "image/png" | "image/webp",
          wigId: wig.id,
          wigImageUrl,
          wigImageUrls: (wig.images ?? []).slice(0, 4).map(toAbsolute),

          wigName: wig.name,
          wigStyleType: wig.style_type || "wig",
          wigColour: wig.colors?.[0] || "natural",
        },
      });
      if (out.alreadyUsed) {
        setAnonUsed(true);
        setAnonReason(out.reason ?? "device");
        setWallPromptOpen(true);
        return;
      }
      setResultUrl(out.signedUrl);
      setViews({
        front: out.views?.front ?? out.signedUrl,
        side: out.views?.side ?? null,
        back: out.views?.back ?? null,
      });
      setActiveView("front");
      const left = typeof out.remaining === "number" ? out.remaining : 0;
      setAnonRemaining(left);
      setAnonUsed(left <= 0);
      // Don't open the prompt immediately - let the user see their result first.
      // The prompt is opened by a 4s timer or any user interaction (see effect below).
    } catch (err) {
      setError(
        err instanceof Error && /limit reached/i.test(err.message)
          ? err.message
          : "Something went wrong generating your try-on. Please try again in a moment.",
      );
    } finally {
      setApplying(false);
    }
  };

  const onApply = async () => {
    if (!wig) {
      setError("Pick a wig first.");
      return;
    }
    if (!photo) {
      setError("Upload a selfie first.");
      return;
    }
    setError(null);
    if (authLoading) return;

    // Signed-in users continue in the app, carrying the selfie with them so
    // they never have to upload the same photo twice.
    if (user) {
      stashSelfie(photo);
      navigate({ to: "/app/try-on", search: { wig: wig.id } });
      return;
    }

    // Anonymous users:
    if (!anonReady) return; // still resolving fingerprint
    if (anonUsed) {
      setWallPromptOpen(true);
      return;
    }
    await runAnonymousTryOn();
  };

  // Auto-run the try-on right after a selfie is uploaded, once auth + the
  // anonymous check have resolved.
  useEffect(() => {
    if (!pendingAuto || !photo || !wig || applying) return;
    if (authLoading) return;
    if (!user && !anonReady) return;
    setPendingAuto(false);
    void onApply();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingAuto, photo, wig, applying, authLoading, user, anonReady]);

  // Preserve wig + scope across the auth round-trip.
  const redirectTarget = (() => {
    const params = new URLSearchParams();
    if (wig) params.set("wig", wig.id);
    if (search.widget) params.set("widget", search.widget);
    if (search.r) params.set("r", search.r);
    const qs = params.toString();
    return qs ? `/try-on?${qs}` : "/try-on";
  })();

  const accent = retailerScope?.brand_primary || undefined;

  return (
    <div className="min-h-screen bg-cream">
      <Header />
      <div className="mx-auto w-full max-w-6xl px-5 py-10">
        {scoped && retailerScope && (
          <div
            className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-card p-4"
            style={accent ? { borderColor: `${accent}33` } : undefined}
          >
            <div className="flex items-center gap-3">
              {retailerScope.logo_url && (
                <img
                  src={retailerScope.logo_url}
                  alt=""
                  className="h-10 w-10 rounded-full object-cover"
                />
              )}
              <div>
                <p className="font-mono text-[11px] uppercase tracking-wider text-gold-dark">
                  Try on by
                </p>
                <p className="font-display text-lg text-mahogany">{retailerScope.display_name}</p>
              </div>
            </div>
            <button
              onClick={() => setShowAll(true)}
              className="text-xs underline-offset-4 hover:underline text-foreground/70"
            >
              Browse all styles on Wigsmi
            </button>
          </div>
        )}

        {!scoped && (search.widget || search.r) && (
          <div className="mb-6">
            <button
              onClick={() => setShowAll(false)}
              className="text-xs text-mahogany underline-offset-4 hover:underline"
            >
              ← Back to the retailer's styles
            </button>
          </div>
        )}

        <div className="max-w-xl">
          <p className="font-mono text-xs uppercase tracking-wider text-gold-dark">Free try-on</p>
          <h1 className="mt-1 font-display text-4xl text-mahogany md:text-5xl">See it on you.</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Tip: results improve with bright, even lighting and a clear front-facing selfie.
          </p>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-[1fr_360px]">
          <div>
            <SelectedWigBanner wig={wig} hasResult={Boolean(resultUrl)} hasPhoto={Boolean(photo)} />
            {resultUrl ? (
              <>
                <div className="relative overflow-hidden rounded-xl border border-border bg-card">
                  <img
                    src={views[activeView] ?? resultUrl}
                    alt={`Your try-on result, ${activeView} view`}
                    className="w-full object-contain"
                  />
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {(["front", "side", "back"] as const).map((v) => (
                    <button
                      key={v}
                      onClick={() => setActiveView(v)}
                      disabled={!views[v]}
                      className={`rounded-md border px-3 py-1.5 text-xs font-medium capitalize transition-colors disabled:opacity-40 ${
                        activeView === v
                          ? "border-gold bg-gold text-mahogany"
                          : "border-border bg-card text-mahogany hover:border-mahogany"
                      }`}
                    >
                      {v} view
                    </button>
                  ))}
                  <span className="text-xs text-muted-foreground">
                    Front, side and back, all in one try-on.
                  </span>
                </div>
                <ResultBuyButton
                  wig={wig}
                  retailerName={retailerScope?.display_name}
                  showDetailsLink={!scoped}
                />
                <TryOnResultActions
                  resultUrl={views[activeView] ?? resultUrl}
                  wigName={wig?.name}
                />
              </>
            ) : (
              <WigTryOnEngine photo={photo} wig={wig} skinTone={4} />
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                onClick={() => fileRef.current?.click()}
                disabled={applying}
                className="inline-flex items-center gap-2 rounded-md border border-mahogany bg-transparent px-4 py-2 text-sm font-medium text-mahogany hover:bg-mahogany hover:text-cream disabled:opacity-50"
              >
                <Upload className="h-4 w-4" /> {photo ? "Change photo" : "Upload selfie"}
              </button>
              {(photo || resultUrl) && (
                <button
                  onClick={() => {
                    setPhoto(null);
                    setResultUrl(null);
                    setViews({ front: null, side: null, back: null });
                    setError(null);
                  }}
                  disabled={applying}
                  className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-sm text-muted-foreground hover:border-mahogany disabled:opacity-50"
                >
                  <RefreshCw className="h-4 w-4" /> Reset
                </button>
              )}
              <button
                onClick={onApply}
                disabled={!wig || applying}
                className="inline-flex items-center gap-2 rounded-md bg-gold px-4 py-2 text-sm font-medium text-mahogany hover:bg-gold-dark hover:text-cream disabled:opacity-50"
                style={accent && scoped ? { backgroundColor: accent, color: "#fff" } : undefined}
              >
                {applying ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" /> Generating…
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" /> Apply wig
                  </>
                )}
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) => onFile(e.target.files?.[0])}
              />
            </div>
            {error && <p className="mt-3 text-sm text-error">{error}</p>}
          </div>

          <aside>
            <div className="mb-3 flex items-center justify-between">
              <p className="font-mono text-xs uppercase tracking-wider text-gold-dark">
                {scoped && retailerScope ? `${retailerScope.display_name} styles` : "Choose a wig"}
              </p>
              {scoped && (
                <button
                  onClick={() => setShowAll(true)}
                  className="text-[11px] text-foreground/60 hover:text-mahogany underline-offset-4 hover:underline"
                >
                  Show all
                </button>
              )}
              {!scoped && (search.widget || search.r) && (
                <button
                  onClick={() => setShowAll(false)}
                  className="text-[11px] text-foreground/60 hover:text-mahogany underline-offset-4 hover:underline"
                >
                  Back to retailer
                </button>
              )}
            </div>
            {listStatus === "loading" ? (
              <p
                role="status"
                className="rounded-md border border-border bg-card p-4 text-xs text-muted-foreground"
              >
                Loading styles...
              </p>
            ) : listStatus === "error" ? (
              <p
                role="alert"
                className="rounded-md border border-border bg-card p-4 text-xs text-muted-foreground"
              >
                Styles could not be loaded. Refresh the page or browse the catalogue.
              </p>
            ) : list.length === 0 ? (
              <p className="rounded-md border border-border bg-card p-4 text-xs text-muted-foreground">
                No published styles yet.
              </p>
            ) : (
              <div className="grid grid-cols-3 gap-3">
                {list.map((w: Wig) => (
                  <Link
                    key={w.id}
                    to="/wig/$id"
                    params={{ id: w.id }}
                    onClick={(event) => {
                      event.preventDefault();
                      onSelectWig(w);
                    }}
                    className={`group overflow-hidden rounded-md border-2 text-left transition-all ${
                      wig?.id === w.id
                        ? "border-gold"
                        : "border-transparent hover:border-mahogany/40"
                    }`}
                  >
                    <img
                      src={w.images[0]}
                      alt={w.name}
                      className="aspect-square w-full object-cover"
                    />
                    <div className="px-1 py-1.5">
                      <p className="text-[11px] leading-tight break-words text-foreground">
                        {w.name}
                      </p>
                      {!scoped && (
                        <p className="mt-0.5 text-[10px] leading-tight break-words text-muted-foreground">
                          {w.retailer}
                        </p>
                      )}
                    </div>
                  </Link>
                ))}
              </div>
            )}
            {(!scoped || list.length === 0) && (
              <div className="mt-3">
                <Link
                  to="/catalog"
                  className="text-xs text-mahogany underline-offset-4 hover:underline"
                >
                  Browse all styles
                </Link>
                <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
                  Pick any style in the catalogue and press Try this wig on.
                </p>
              </div>
            )}
            <p className="mt-5 rounded-md border border-gold/30 bg-gold/10 p-3 font-mono text-[11px] leading-relaxed text-gold-dark">
              {user
                ? "Tap Apply wig to generate your AI try-on."
                : anonUsed
                  ? "Create a free account to keep trying - 5 free try-ons every month."
                  : anonRemaining !== null && anonRemaining < 2
                    ? (
                        <>
                          You have {anonRemaining} free try-on{anonRemaining === 1 ? "" : "s"} left,
                          no sign-up needed. After that,{" "}
                          <Link to="/auth/signup" className="underline">
                            create a free account
                          </Link>{" "}
                          for 5 free try-ons every month.
                        </>
                      )
                    : (
                        <>
                          Your first 2 try-ons are free, no sign-up needed. After that,{" "}
                          <Link to="/auth/signup" className="underline">
                            create a free account
                          </Link>{" "}
                          for 5 free try-ons every month.
                        </>
                      )}
            </p>
          </aside>
        </div>
      </div>

      {/* Post-result soft prompt - bottom sheet that does NOT cover the result */}
      {postPromptOpen && !user && resultUrl && (
        <div
          role="dialog"
          aria-label="Create a free account"
          className="fixed inset-x-0 bottom-0 z-40 animate-slide-in-bottom border-t border-gold/40 bg-cream/95 px-5 py-4 shadow-[0_-10px_30px_-15px_rgba(0,0,0,0.25)] backdrop-blur-md"
        >
          <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="font-display text-lg text-mahogany">Love what you see?</p>
              <p className="text-sm text-foreground/75">
                Create a free account for 5 try-ons every month. No card needed.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setPostPromptOpen(false)}
                className="rounded-md border border-border bg-card px-4 py-2 text-sm text-muted-foreground hover:border-mahogany"
              >
                Maybe later
              </button>
              <button
                onClick={() =>
                  navigate({ to: "/auth/signup", search: { redirect: redirectTarget } })
                }
                className="rounded-md bg-mahogany px-4 py-2 text-sm font-medium text-cream hover:bg-mahogany-soft"
              >
                Create free account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hard wall on second anonymous attempt */}
      <AlertDialog open={wallPromptOpen} onOpenChange={setWallPromptOpen}>
        <AlertDialogContent className="bg-cream">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl text-mahogany">
              Create a free account to keep going.
            </AlertDialogTitle>
            <AlertDialogDescription className="text-foreground/75">
              {anonReason === "network"
                ? "You've used the free try-ons available here this month. Create a free account for 5 try-ons every month - no card needed."
                : "You've used your 2 free try-ons for this month. Create a free account for 5 try-ons every month - no card needed."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="border-border">Not now</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => navigate({ to: "/auth/login", search: { redirect: redirectTarget } })}
              className="border border-mahogany bg-transparent text-mahogany hover:bg-mahogany hover:text-cream"
            >
              Log in
            </AlertDialogAction>
            <AlertDialogAction
              onClick={() => navigate({ to: "/auth/signup", search: { redirect: redirectTarget } })}
              className="bg-mahogany text-cream hover:bg-mahogany-soft"
            >
              Create account
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Footer />
    </div>
  );
}
