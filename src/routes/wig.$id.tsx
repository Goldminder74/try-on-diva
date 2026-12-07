import { createFileRoute, Link, notFound, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Heart, ExternalLink, ArrowLeft } from "lucide-react";
import { Header } from "@/components/wigsmi/Header";
import { Footer } from "@/components/wigsmi/Footer";
import { WigCard } from "@/components/wigsmi/WigCard";
import {
  fetchWigById,
  fetchRelatedWigs,
  fetchFeaturedWigs,
  formatPrice,
  type Wig,
  isAffiliateLink,
} from "@/lib/wigs";
import { absoluteImage, pageUrl, productShareImage } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { useServerFn } from "@tanstack/react-start";
import { useAuth } from "@/contexts/auth-context";
import { getWishlistIds, toggleWishlist } from "@/lib/wishlist.functions";

export const Route = createFileRoute("/wig/$id")({
  staticData: { sitemap: true },
  loader: async ({ params }) => {
    const wig = await fetchWigById(params.id);
    if (!wig) {
      // Removed or unknown wig: keep the 404, but offer live wigs to try instead.
      const suggestions = await fetchFeaturedWigs(4).catch(() => [] as Wig[]);
      throw notFound({ data: { suggestions } });
    }
    const related = await fetchRelatedWigs(wig.style_type, wig.id, 4);
    return { wig, related };
  },
  head: ({ loaderData, params }) => {
    if (!loaderData)
      return {
        meta: [{ title: "Wig not found - Wigsmi" }, { name: "robots", content: "noindex" }],
      };
    const { wig } = loaderData;
    const url = pageUrl(`/wig/${encodeURIComponent(params.id)}`);
    const title = `${wig.name} - Wigsmi`;
    const description =
      wig.description || `Explore ${wig.name} from ${wig.retailer} and try it on with Wigsmi.`;
    const image = productShareImage(wig.images[0]);
    return {
      links: [{ rel: "canonical", href: url }],
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        { property: "og:type", content: "product" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(image
          ? [
              { property: "og:image", content: image },
              { name: "twitter:image", content: image },
            ]
          : []),
      ],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Product",
            name: wig.name,
            description,
            url,
            image: wig.images.map(absoluteImage),
            offers: {
              "@type": "Offer",
              price: wig.price,
              priceCurrency: wig.currency,
              url: wig.product_url || url,
              availability: wig.in_stock
                ? "https://schema.org/InStock"
                : "https://schema.org/OutOfStock",
              seller: { "@type": "Organization", name: wig.retailer },
            },
          }),
        },
      ],
    };
  },
  component: WigDetail,
  notFoundComponent: ({ data }) => {
    const suggestions = ((data as { suggestions?: Wig[] } | undefined)?.suggestions ?? []).slice(
      0,
      4,
    );
    return (
      <div className="min-h-screen bg-cream">
        <Header />
        <div className="mx-auto max-w-md px-5 pt-24 text-center">
          <h1 className="font-display text-4xl text-mahogany">This style is no longer listed.</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            Browse the wigs you can try on now, or read our wig buying guides.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              to="/catalog"
              className="inline-flex rounded-md bg-mahogany px-5 py-2 text-sm text-cream"
            >
              Browse the catalogue
            </Link>
            <Link
              to="/guides"
              className="inline-flex rounded-md border border-mahogany px-5 py-2 text-sm text-mahogany"
            >
              Read the guides
            </Link>
          </div>
        </div>
        {suggestions.length > 0 && (
          <section className="mx-auto max-w-6xl px-5 pb-24 pt-16">
            <h2 className="text-center font-display text-2xl text-mahogany">Try these instead</h2>
            <div className="mt-8 grid grid-cols-2 gap-4 md:grid-cols-4">
              {suggestions.map((w) => (
                <WigCard key={w.id} wig={w} />
              ))}
            </div>
          </section>
        )}
        {suggestions.length === 0 && <div className="pb-24" />}
        <Footer />
      </div>
    );
  },
  errorComponent: ({ error, reset }) => {
    const router = useRouter();
    return (
      <div className="min-h-screen bg-cream">
        <Header />
        <div className="mx-auto max-w-md px-5 py-24 text-center">
          <h1 className="font-display text-3xl text-mahogany">Couldn't load this wig.</h1>
          <p className="mt-2 text-sm text-muted-foreground">{(error as Error).message}</p>
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="mt-6 rounded-md bg-mahogany px-5 py-2 text-sm text-cream"
          >
            Try again
          </button>
        </div>
        <Footer />
      </div>
    );
  },
});

function WigDetail() {
  const { wig, related } = Route.useLoaderData();
  const [active, setActive] = useState(0);

  return (
    <div className="min-h-screen bg-cream">
      <Header />
      <div className="mx-auto w-full max-w-7xl px-5 py-8">
        <Link
          to="/catalog"
          className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-mahogany"
        >
          <ArrowLeft className="h-4 w-4" /> Catalogue
        </Link>

        <div className="mt-6 grid grid-cols-1 gap-10 md:grid-cols-2">
          {/* Gallery */}
          <div>
            <div className="aspect-square overflow-hidden rounded-xl bg-sand">
              <img src={wig.images[active]} alt={wig.name} className="h-full w-full object-cover" />
            </div>
            {wig.images.length > 1 && (
              <div className="mt-3 flex gap-2">
                {wig.images.map((src: string, i: number) => (
                  <Button
                    key={i}
                    variant="ghost"
                    aria-label={`View photo ${i + 1} of ${wig.name}`}
                    aria-pressed={i === active}
                    onClick={() => setActive(i)}
                    className={`h-16 w-16 overflow-hidden rounded-md border-2 p-0 ${i === active ? "border-mahogany" : "border-transparent"}`}
                  >
                    <img src={src} alt="" className="h-full w-full object-cover" />
                  </Button>
                ))}
              </div>
            )}
          </div>

          {/* Info */}
          <div>
            <p className="font-mono text-xs uppercase tracking-wider text-gold-dark">
              {wig.retailer}
            </p>
            <h1 className="mt-2 font-display text-4xl text-mahogany">{wig.name}</h1>
            <p className="mt-3 font-mono text-2xl text-foreground">
              {formatPrice(wig.price, wig.currency)}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              {[wig.style_type, wig.hair_texture, wig.hair_length, wig.hair_origin].map((t) => (
                <span
                  key={t}
                  className="rounded-full border border-border bg-card px-3 py-1 text-xs text-foreground"
                >
                  {t}
                </span>
              ))}
            </div>

            <p className="mt-6 leading-relaxed text-foreground/80">{wig.description}</p>

            <p className="mt-5 text-xs text-muted-foreground">
              <span className="font-mono text-gold-dark">{wig.try_on_count.toLocaleString()}</span>{" "}
              people have tried this on.
            </p>

            <div className="mt-7 space-y-3">
              <Link
                to="/try-on"
                search={{ wig: wig.id }}
                className="flex w-full items-center justify-center rounded-md bg-mahogany px-5 py-3 text-sm font-medium text-cream shadow-sm hover:bg-mahogany-soft"
              >
                Try this wig on
              </Link>
              <WishlistButton wigId={wig.id} />
              <a
                href={`/go/${wig.id}`}
                target="_blank"
                rel="nofollow sponsored noopener noreferrer"
                className="flex w-full items-center justify-center gap-2 rounded-md bg-gold px-5 py-3 text-sm font-medium text-mahogany hover:bg-gold-dark hover:text-cream"
              >
                <ExternalLink className="h-4 w-4" /> Buy from {wig.retailer}
              </a>
              {isAffiliateLink(wig.product_url) && (
                <p className="text-center text-xs text-muted-foreground">
                  Wigsmi earns a commission if you buy from {wig.retailer}.
                </p>
              )}
            </div>
          </div>
        </div>

        {/* Related */}
        {related.length > 0 && (
          <section className="mt-20">
            <h2 className="font-display text-2xl text-mahogany">You might also like</h2>
            <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
              {related.map((w: Wig) => (
                <WigCard key={w.id} wig={w} />
              ))}
            </div>
          </section>
        )}
      </div>
      <Footer />
    </div>
  );
}

function WishlistButton({ wigId }: { wigId: string }) {
  const { user } = useAuth();
  const toggle = useServerFn(toggleWishlist);
  const loadIds = useServerFn(getWishlistIds);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user) return;
    let live = true;
    loadIds()
      .then((r) => {
        if (live) setSaved(r.ids.includes(wigId));
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [user, wigId, loadIds]);

  const onClick = async () => {
    if (!user) {
      window.location.href = "/auth/login";
      return;
    }
    if (busy) return;
    setBusy(true);
    setSaved((v) => !v);
    try {
      const res = await toggle({ data: { wigId } });
      setSaved(res.saved);
    } catch {
      setSaved((v) => !v);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={saved}
      className="flex w-full items-center justify-center gap-2 rounded-md border border-mahogany bg-transparent px-5 py-3 text-sm font-medium text-mahogany hover:bg-mahogany hover:text-cream"
    >
      <Heart className={`h-4 w-4 ${saved ? "fill-current" : ""}`} />{" "}
      {saved ? "Saved" : "Save to wishlist"}
    </button>
  );
}
