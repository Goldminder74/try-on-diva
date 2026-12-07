import { useState, useMemo } from "react";
import { usePlanCurrency } from "@/hooks/usePlanCurrency";
import { formatPlanPrice, type PlanCurrency } from "@/lib/plan-prices";
import { createFileRoute } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { Header } from "@/components/wigsmi/Header";
import { Footer } from "@/components/wigsmi/Footer";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export const Route = createFileRoute("/faq")({
  staticData: { sitemap: true },
  head: () => ({
    links: [{ rel: "canonical", href: "https://wigsmi.com/faq" }],
    meta: [
      { property: "og:url", content: "https://wigsmi.com/faq" },
      { name: "twitter:card", content: "summary" },
      { property: "og:type", content: "website" },
      { title: "FAQ - Wigsmi" },
      {
        name: "description",
        content: "Answers to common questions for wig buyers and retailers using Wigsmi.",
      },
      { property: "og:title", content: "FAQ - Wigsmi" },
      {
        property: "og:description",
        content: "Answers to common questions for wig buyers and retailers using Wigsmi.",
      },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: [...BUYER_QA, ...RETAILER_QA].map((item) => ({
            "@type": "Question",
            name: item.q,
            acceptedAnswer: { "@type": "Answer", text: answer(item, "both") },
          })),
        }),
      },
    ],
  }),
  component: FAQPage,
});

type Tab = "buyers" | "retailers";

type PriceView = PlanCurrency | "both";

interface QA {
  q: string;
  /** Plain text, or text built from the visitor's currency so no amount is hard-coded. */
  a: string | ((price: (id: string) => string) => string);
}

/** A plan price in one currency, or in both ("£4.99 or $6.66") for structured data. */
function priceIn(view: PriceView) {
  return (id: string) =>
    view === "both"
      ? `${formatPlanPrice(id, "GBP")} or ${formatPlanPrice(id, "USD")}`
      : formatPlanPrice(id, view);
}

function answer(item: QA, view: PriceView): string {
  return typeof item.a === "string" ? item.a : item.a(priceIn(view));
}

const BUYER_QA: QA[] = [
  {
    q: "How does the try-on actually work?",
    a: "When retailer styles are available, upload a clear, front-facing selfie and choose a wig. Our AI generates an illustrative preview of the style on your photo. Results and generation times can vary.",
  },
  {
    q: "Will it actually look like me, or a generic model?",
    a: "The preview uses your own photo rather than a stand-in model. AI can still alter details or misrepresent colour, hairline and texture, so compare it with the retailer's real product photos.",
  },
  {
    q: "Is my photo safe?",
    a: "Yes. Your selfie is used only to create the try-on and is not saved. Your try-on results are stored privately and securely, never made public, and never sold or used to train any third-party AI model. You can delete any saved try-on, or your whole history, from your account at any time, and you can delete your account from Account settings. Deleting removes the images from our storage.",
  },
  {
    q: "How many try-ons do I get for free?",
    a: "You get 2 free try-ons a month without an account, and 5 every month once you create a free account - no card required. Each try-on gives you front, side and back views, and the count resets on the 1st of each month.",
  },
  {
    q: "What happens when I run out of free try-ons?",
    a: (p) =>
      `You can upgrade to Plus (${p("consumer_plus_monthly")}/month) for 35 try-ons a month, add a one-off pack of 10 extra try-ons for ${p("tryon_pack_10")}, or wait until your free try-ons reset next month.`,
  },
  {
    q: "How does the pack of 10 try-ons work?",
    a: (p) =>
      `It's a one-off purchase (${p("tryon_pack_10")}) on any plan - no subscription, no renewal, no card charged again. The 10 try-ons are added to your account and stay usable for 12 months. Your monthly allowance is always used first, so the pack only kicks in once that runs out.`,
  },
  {
    q: "What's the difference between Plus and Pro?",
    a: "Plus gives you 35 try-ons a month, and the style quiz. Pro gives you 100 try-ons a month plus everything in Plus, watermark-free downloads, full history and early access to new wig drops.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes, anytime from your account settings. You'll keep access until the end of your current billing period.",
  },
  {
    q: "Do you sell the wigs I try on?",
    a: "No. Wigsmi is a try-on and discovery platform. When you find a wig you love, you buy it directly from the retailer selling it.",
  },
  {
    q: "Why doesn't the wig I received look identical to the try-on?",
    a: "Try-on results are AI-generated previews to help you choose with confidence. Lighting, photo quality, and natural product variation mean the real wig may differ slightly from the preview.",
  },
  {
    q: "I'm not happy with my Plus or Pro subscription, can I get a refund?",
    a: "Yes. Email support@wigsmi.com within 30 days of any payment for a full refund.",
  },
];

const RETAILER_QA: QA[] = [
  {
    q: "What does Wigsmi do for my store?",
    a: "We add a virtual try-on widget so shoppers can preview your permission-cleared wig styles on their own selfie, then visit your shop to buy. The preview is illustrative, not a guarantee of fit or colour.",
  },
  {
    q: "Do I have to pay Wigsmi commission on sales?",
    a: "Only if you turn it on. When it's on, a shopper who leaves a Wigsmi listing for your shop arrives with a reference code, and you log any order that came from one. You choose the rate between 8% and 15%, and nothing is charged automatically - you record each order in your portal.",
  },
  {
    q: "How long does setup take?",
    a: "Setup includes creating an account, adding permission-cleared wigs and exact product links, configuring your widget and testing it on your store. The time depends on your catalogue and website; we can help with your pilot setup.",
  },
  {
    q: "What platforms does the widget work on?",
    a: "Any website that lets you add your own HTML code, including Shopify, WooCommerce (WordPress), Wix and Squarespace. You paste two short lines of code where you want the try-on to appear. Squarespace needs a Business plan or above to allow custom code. If you are unsure about your platform, contact us at support@wigsmi.com.",
  },
  {
    q: "Do I need a credit card to start the free trial?",
    a: "No. Sign up and use the full platform for 1 month with no card required.",
  },
  {
    q: "What happens when my trial ends?",
    a: "You'll get reminder emails before it ends. If you don't subscribe to a plan, your wigs are automatically unpublished from the widget until you do. Your data and catalogue are kept, nothing is deleted.",
  },
  {
    q: "What are the paid plans?",
    a: (p) =>
      `Starter (${p("retailer_starter_monthly")}/month, up to 30 wigs), Growth (${p("retailer_growth_monthly")}/month, up to 150 wigs, full analytics), Pro (${p("retailer_scale_monthly")}/month, unlimited wigs, multi-store, priority support). Yearly billing saves 35%.`,
  },
  {
    q: "Can I upgrade or downgrade my plan later?",
    a: "Yes. Changes are prorated. Before switching to a smaller plan, unpublish any wigs above its limit. If a change is made through Stripe, excess listings are paused, not deleted.",
  },
  {
    q: "Do I keep ownership of my product images and descriptions?",
    a: "Yes, completely. You grant Wigsmi only the licence needed to display your catalogue to shoppers browsing the platform.",
  },
  {
    q: "Does Wigsmi reduce returns?",
    a: "Shoppers can preview a style on their own photo before they buy, so they choose with a clearer idea of how it may look. We do not yet have data on the effect on returns and make no promise about it.",
  },
  {
    q: "Who handles payments and is it secure?",
    a: "Payments are processed securely using Stripe. All prices include any applicable taxes. The final price and payment terms are shown at checkout. Contact support@wigsmi.com for help with your Wigsmi service.",
  },
  {
    q: "How do I get help if I'm stuck?",
    a: "Email support@wigsmi.com. Starter and Growth plans get email support, Pro gets priority phone support.",
  },
];

function FAQAccordion({ tab, items }: { tab: Tab; items: QA[] }) {
  const { currency } = usePlanCurrency();
  return (
    <Accordion type="single" collapsible className="w-full">
      {items.map((item, i) => (
        <AccordionItem
          key={`${tab}-${i}`}
          value={`${tab}-${i}`}
          className="border-b border-border [&>div[data-state=closed]]:hidden"
        >
          <AccordionTrigger className="py-4 text-left text-sm font-medium text-mahogany hover:underline">
            {item.q}
          </AccordionTrigger>
          <AccordionContent forceMount className="pb-4 text-sm text-foreground/80">
            {answer(item, currency)}
          </AccordionContent>
        </AccordionItem>
      ))}
    </Accordion>
  );
}

function FAQPage() {
  const [tab, setTab] = useState<Tab>("buyers");
  const [query, setQuery] = useState("");

  const activeList = tab === "buyers" ? BUYER_QA : RETAILER_QA;
  const inactiveTab: Tab = tab === "buyers" ? "retailers" : "buyers";
  const inactiveList = tab === "buyers" ? RETAILER_QA : BUYER_QA;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return activeList;
    return activeList.filter(
      (item) => item.q.toLowerCase().includes(q) || answer(item, "both").toLowerCase().includes(q),
    );
  }, [activeList, query]);

  return (
    <div className="min-h-screen bg-cream">
      <Header />

      <section className="border-b border-border">
        <div className="mx-auto w-full max-w-3xl px-5 py-16 md:py-24">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-mahogany/30 bg-mahogany/5 px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-mahogany">
            Help centre
          </span>
          <h1 className="mt-5 font-display text-4xl text-mahogany md:text-5xl">
            Frequently asked questions
          </h1>
          <p className="mt-3 text-lg text-foreground/75">
            Everything you need to know about trying on wigs and selling with Wigsmi.
          </p>
        </div>
      </section>

      <section className="mx-auto w-full max-w-3xl px-5 py-12">
        {/* Search */}
        <div className="relative mb-8">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search frequently asked questions"
            placeholder="Search questions…"
            className="w-full rounded-md border border-border bg-input py-2.5 pl-9 pr-4 text-sm placeholder:text-muted-foreground focus:border-mahogany focus:outline-none focus:ring-2 focus:ring-mahogany/20"
          />
        </div>

        {/* Tabs */}
        <div className="mb-8 inline-flex rounded-full border border-border bg-card p-1">
          <button
            type="button"
            onClick={() => setTab("buyers")}
            className={`rounded-full px-5 py-1.5 text-xs font-medium transition-colors ${
              tab === "buyers"
                ? "bg-mahogany text-cream"
                : "text-foreground/70 hover:text-foreground"
            }`}
          >
            For wig buyers
          </button>
          <button
            type="button"
            onClick={() => setTab("retailers")}
            className={`rounded-full px-5 py-1.5 text-xs font-medium transition-colors ${
              tab === "retailers"
                ? "bg-mahogany text-cream"
                : "text-foreground/70 hover:text-foreground"
            }`}
          >
            For retailers
          </button>
        </div>

        {/* Accordion */}
        {filtered.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No questions match your search. Try a different keyword or browse the other tab.
          </p>
        ) : (
          <>
            <FAQAccordion tab={tab} items={filtered} />
            <div hidden>
              <FAQAccordion tab={inactiveTab} items={inactiveList} />
            </div>
          </>
        )}

        {/* Footer CTA */}
        <div className="mt-10 rounded-xl border border-border bg-card p-6 text-center shadow-[var(--shadow-card)]">
          <p className="font-display text-lg text-mahogany">Still have a question?</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Email{" "}
            <a
              href="mailto:support@wigsmi.com"
              className="text-mahogany underline underline-offset-4 hover:text-mahogany-soft"
            >
              support@wigsmi.com
            </a>
          </p>
        </div>
      </section>

      <Footer />
    </div>
  );
}
