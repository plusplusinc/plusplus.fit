# plusplus.fit

The public site for [PlusPlus (++)](https://github.com/plusplusinc/plusplus), a workout tracker for
iPhone and Apple Watch. The home page shows the app in three "sets" (write it, lift it, see what went
up), then the Watch, a few plain answers, and what `++` means. `you++` is a button, and it works.

Hand-written static HTML and CSS, in the app's palette and faces (dark only). No build step, no
dependencies, no cookies, no analytics. The only script is the few lines behind `you++`.

## Layout

- `public/index.html`: the home page
- `public/privacy/index.html`: the privacy policy, and the pattern for any page of words
- `public/style.css`: the one stylesheet, for every page. `main.page` styles plain HTML with no classes
- `public/shots/`: pictures of the app (below)
- `public/icon.svg`: the tab icon, the app icon's two pluses
- `public/og.png`: the image shown when a link to the site is shared
- `public/_headers`: response headers for every page, including HSTS (six months, no preload)
- `public/robots.txt`, `public/sitemap.xml`: for search engines
- `wrangler.jsonc`: Cloudflare Workers static-assets config, serving `public/` on both hostnames

A new page copies the header and footer from `privacy/`, and adds itself to the home page's footer and
the sitemap, where a `slot` comment marks a page's place.

## The way in

Every "Join the beta" button goes to `/#get`, the last block of the home page. When the app is in the
App Store, that block is the one place the store link goes.

## Pictures of the app

They come from the app's own snapshot tests in plusplusinc/plusplus (`82e9595`), at 3x, and share the
page's background, so they need no edge. The app's facts on the page were checked at the same commit.

- `set`: `CurrentExerciseSnapshotTests/shortNote`, with the Log set key from `WorkoutKeySnapshotTests/roles` under it
- `plan`: `ComponentSnapshotTests/severalExercises`
- `each-set`: `SetStepsSnapshotTests/repsVariable`
- `superset`: the top of `RailSupersetSnapshotTests/adjacentAtRest`
- `rest`: `RestSnapshotTests/betweenSets`
- `finished`: `FinishedSnapshotTests/allOffPlan`
- `log`: the top of `LogSnapshotTests/log`
- `watch-set`, `watch-rest`: the Watch simulator, from plusplus #316

The phone and Watch around them are drawn in CSS.

## Accessibility

Check a change with axe (WCAG 2.2 AA) before merging. Both pages pass with no violations at 320, 390,
768, and 1280 points wide as of 2026-12-25, and nothing scrolls sideways at twice the text size.

## Tools

`public/tools/plate-calculator/` is a calculator for home gyms: every weight someone's gear can make,
how to load it, and what to buy next. `weights.js` is the math, with no page code in it; `page.js`
is the page; `suggest.js` runs the slow part in a worker. A setup is saved in the visitor's browser,
and a shared link carries it after the `#`, which browsers don't send to the site. The math has
tests, which need Node 22 and nothing installed:

```sh
node --test
```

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
