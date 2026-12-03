import { Link } from "@tanstack/react-router";
import { ExternalLink } from "lucide-react";
import { formatPrice, isAffiliateLink, type Wig } from "@/lib/wigs";

/**
 * Buy button shown under a try-on result, so a shopper who likes the look can
 * go straight to the shop. Built like the wig page's Buy link: it goes through
 * /go (which counts the click), opens in a new tab and keeps rel nofollow
 * sponsored, with the same commission line for affiliate listings.
 */
export function ResultBuyButton({
  wig,
  retailerName,
  showDetailsLink = true,
}: {
  wig: Wig | null;
  retailerName?: string | null;
  showDetailsLink?: boolean;
}) {
  if (!wig || !wig.product_url) return null;
  const shop = wig.retailer || retailerName || "the shop";
  const priceNum = Number(wig.price);
  const hasPrice = Number.isFinite(priceNum) && priceNum > 0 && Boolean(wig.currency);

  return (
    <div className="mt-4 space-y-2">
      <a
        href={`/go/${wig.id}`}
        target="_blank"
        rel="nofollow sponsored noopener noreferrer"
        className="flex w-full items-center justify-center gap-2 rounded-md bg-gold px-5 py-3 text-sm font-medium text-mahogany hover:bg-gold-dark hover:text-cream"
      >
        <ExternalLink className="h-4 w-4" /> Buy from {shop}
        {hasPrice && <span className="opacity-80">· {formatPrice(priceNum, wig.currency)}</span>}
      </a>
      {isAffiliateLink(wig.product_url) && (
        <p className="text-center text-xs text-muted-foreground">
          Wigsmi earns a commission if you buy from {shop}.
        </p>
      )}
      {showDetailsLink && (
        <p className="text-center text-xs">
          <Link to="/wig/$id" params={{ id: wig.id }} className="text-mahogany underline">
            See wig details
          </Link>
        </p>
      )}
    </div>
  );
}

export default ResultBuyButton;
