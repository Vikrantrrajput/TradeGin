# TradeGin Private Bundled PDFs

Files inside `private-assets/pdfs/` are packaged exclusively into server-side Netlify/Next.js Node.js functions via `next.config.ts` (`outputFileTracingIncludes`) and `netlify.toml` (`[functions].included_files`).

- **NEVER** move paid PDFs into `public/` or `static/`.
- Every PDF must be explicitly registered in `lib/bundled-pdfs.ts` before it can be assigned in `/admin/ebooks` or served to verified purchasers.
- **Size Limits (Netlify Serverless Constraints):** Keep each PDF at `<= 15 MB` (safely below Netlify's 20 MB streaming response ceiling) and combined bundle PDFs comfortably below `40 MB` so the unzipped function stays well under AWS Lambda / Netlify's 250 MB bundle ceiling.
