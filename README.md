# plusplus.fit

The public site for [PlusPlus (++)](https://github.com/plusplusinc/plusplus). The site is one
editor pane: the home page is a short Swift file, `PlusPlus.swift`, that defines `++` and ends on
`you++`, with the tagline and the TestFlight email as comments. The privacy policy is a second
file, `Privacy.md`, and the support page a third, `Support.md`, on tabs beside it.

Hand-written static HTML, CSS, and one script, in the app's palette and faces (dark only, as the
app is). No build step, no dependencies.

## Layout

- `public/index.html`: the home page, opened on `PlusPlus.swift`
- `public/privacy/index.html`: the same document, opened on `Privacy.md`
- `public/support/index.html`: `Support.md` alone, the page the App Store's support link opens
- `public/style.css`: the one stylesheet
- `public/editor.js`: switches between the files a page holds in place and moves the caret; the tab
  of a file the page doesn't hold is a link, as every tab is without the script
- `public/_headers`: response headers for every page, including HSTS (six months, no preload)
- `public/og.png`: the image shown when a link to the site is shared
- `public/robots.txt`, `public/sitemap.xml`: for search engines
- `wrangler.jsonc`: Cloudflare Workers static-assets config, serving `public/` on both hostnames

The home and privacy pages each carry both of their files, so a change to either file's text goes
in both HTML files. Support's text is only in its own.

Each page's `<head>` carries its canonical URL, Open Graph tags, and JSON-LD structured data: the
site and the app on the home page, the page itself on each.

## Accessibility

The file is a list of lines that a screen reader reads in order. Blank lines and line numbers are
not announced, and the Markdown headings in `Privacy.md` and `Support.md` are marked as headings.
The caret and the highlighted line are visual only. Check a change with axe (WCAG 2.2 AA) before
merging; all three pages pass with no violations as of 2026-12-24.

## Preview

```sh
python3 -m http.server 8788 --directory public
```

## Hosting

The site is a Cloudflare Worker, `plusplus-fit`, with no script: it serves `public/` as static
assets. The domain's DNS is a Cloudflare zone.

- `plusplus.fit` is the address. `www.plusplus.fit` redirects to it (a redirect rule on the zone),
  and plain `http://` redirects to `https://` (the zone's Always Use HTTPS setting).
- A push to `main` deploys: the Worker is connected to this repo under Workers Builds, with no
  build command and `npx wrangler deploy` as the deploy command. Pull requests get a preview build.
- The domain is registered through Vercel, which renews it; its nameservers there are set to
  Cloudflare's.

To deploy by hand:

```sh
npx wrangler deploy
```

## License

MIT. See [LICENSE](LICENSE).
