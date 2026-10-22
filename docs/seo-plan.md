# TradeGin V2 — Comprehensive Search Engine Optimization (SEO) Strategy

## 1. Technical SEO Architecture
- **Rendering Model**: Hybrid SSR / SSG using Next.js App Router for zero-latency crawler indexation.
- **Dynamic Meta Tags**: Automated `generateMetadata` exports on all product and category pages.
- **Dynamic XML Sitemap**: `app/sitemap.ts` dynamically indexes all live eBooks, Courses, Categories, and Educational articles.
- **Robots Control**: `app/robots.ts` allows indexation of public catalog while disallowing `/admin`, `/api`, and `/dashboard`.
- **OpenGraph & Twitter Cards**: Dynamic preview tags with rich financial imagery and clear value propositions.
- **Canonical URLs**: Every page self-references its canonical URL to avoid duplicate content penalties.

---

## 2. Schema.org Structured Data Specifications
1. **Organization Schema**:
   - Brand: TradeGin
   - Tagline: "Learn. Trade. Win."
   - URL, logo, and social handles embedded on root layout.
2. **Product Schema (eBooks)**:
   - `@type`: `Book` / `Product`
   - Attributes: `name`, `description`, `image`, `offers: { price, priceCurrency: "INR", availability }`.
3. **Course Schema (Courses)**:
   - `@type`: `Course`
   - Attributes: `name`, `description`, `provider`, `hasCourseInstance`, `courseCode`.
4. **FAQPage Schema**:
   - Injected on `/faq` with accordion question/answer structured markup.
5. **BreadcrumbList Schema**:
   - Hierarchical trail: Home > Categories > [Category] > [Product Name].

---

## 3. Content & Keyword Strategy
- Targeting high-intent educational search queries: "technical analysis course India", "options trading price action ebook", "risk management for intraday trading".
- Disclaimers strictly avoid forbidden claims (no "guaranteed profits" or "get rich quick"), adhering to SEBI guidelines and Google E-E-A-T principles.
