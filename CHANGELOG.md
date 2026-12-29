# CHANGELOG - PageXray

## 5.2.1 - 2026-12-29
### Fixed
* The default first party matches the main domain only in the domain of the host, not in a subdomain of another site. On svt.se, `(^|[.-])svt([.-]|$)` also matched the tracker host se-svt-endpoint.2cnt.net, so its requests and cookies were first party. Hosts like www.svt.se, cdn.svt.se, svt-static.se and svt.co.uk still match. If you do not set `--firstParty`, the first and third party numbers can change after the update. [#150](https://github.com/sitespeedio/pagexray/pull/150)

## 5.2.0 - 2026-12-27
### Added
* Each asset from a Chrome HAR now has `resourceType`, from `_resourceType` in the HAR: how the page asked for the response, for example `script`, `fetch` or `xhr`. Chrome sets it also when the HAR has only the first request headers, so you can find the responses that a script fetched. [#146](https://github.com/sitespeedio/pagexray/pull/146)

### Fixed
* The default first party now matches the main domain only as a whole part of the host name: `(^|[.-])sitespeed([.-]|$)` instead of `.*sitespeed.*`. A short domain matched unrelated hosts, for example `.*di.*` for di.se matched media.example.com and doubleclick.net, so the first and third party sizes, requests and cookies were wrong. If you do not set `--firstParty`, the first and third party numbers can change after the update. [#147](https://github.com/sitespeedio/pagexray/pull/147)
* Each third party cookie is now counted once per page in `cookieNamesThirdParties` and `thirdParty.cookies`. A third party that set the same cookie in many responses was counted once for each response. A cookie without a `Domain` attribute now belongs to the host that set it, so a host-only cookie from a third party is a third party cookie and not a first party cookie. [#148](https://github.com/sitespeedio/pagexray/pull/148)
* Responses with a `+json` type, like `application/manifest+json` and `application/ld+json`, are now `json` instead of `other`. MIME types are matched in any case, so `Text/HTML` is `html`. [#149](https://github.com/sitespeedio/pagexray/pull/149)

## 5.1.0 - 2026-12-04
### Changed
* PageXray has no dependencies any more: the command line uses `util.parseArgs` from Node.js instead of `minimist`. An unknown option now gives an error instead of being ignored. [#140](https://github.com/sitespeedio/pagexray/pull/140)
* The browser version (`npm run dist`, used by compare.sitespeed.io) is now built with esbuild instead of browserify, Babel and Terser. That removes about 330 development packages, and *pagexray.min.js* is 11 kB instead of 17 kB. It still works as a global `PageXray` and as a CommonJS module. [#140](https://github.com/sitespeedio/pagexray/pull/140)

### Fixed
* Stop the next cookie's name leaking into a `Domain=` attribute when a HAR concatenates multiple `Set-Cookie` response headers into one value joined by `\n`. The captured domain now stops at the newline. [#135](https://github.com/sitespeedio/pagexray/pull/135)
* The default first party regex for Wikipedia had an empty alternative (`.*wikipedia.*||.*wikimedia.*`), so it matched every URL and every request on a Wikipedia page was first party. `page.cookies` also only counted the first cookie of a newline-joined `Set-Cookie` value [#136](https://github.com/sitespeedio/pagexray/pull/136).
* Each page in a HAR now gets its own default first party. The default was made from the first page only, so in a HAR with pages on different sites (a sitespeed.io user journey, or several URLs in one Browsertime run) every request on the other sites was counted as third party. [#137](https://github.com/sitespeedio/pagexray/pull/137)
* A page on an IP address now has only that address as first party. The default regex for `127.0.0.1` was `.*0.*`, which matched every host with a 0 in the name. [#137](https://github.com/sitespeedio/pagexray/pull/137)
* Every cookie in a newline-joined `Set-Cookie` value is now checked for a third party domain, not only the first one. [#137](https://github.com/sitespeedio/pagexray/pull/137)
* A size of -1 in the HAR (a size that the browser does not know, for example the header size for HTTP/2 and HTTP/3 in Chrome) is no longer subtracted from the totals. The first party, third party and domain header sizes were negative for Chrome. [#138](https://github.com/sitespeedio/pagexray/pull/138)
* The cache time from `Expires` is now counted from the `Date` header of the response, not from when PageXray runs, so an old HAR gives the same result. An `Expires` date in the past gives 0 (the response is stale) instead of a negative time, and `Expires` is also used when `Cache-Control` has no `max-age`. A response with more than one `Cache-Control` header is read in full. [#138](https://github.com/sitespeedio/pagexray/pull/138)
* A HAR without `pages` (the field is optional in the HAR format) or with an empty `pages` list crashed. All requests are now one page. [#139](https://github.com/sitespeedio/pagexray/pull/139)
* `HTTP/2`, the version string that Firefox and other tools write, is now `h2`. It was classified as `h1`. HTTP/3 is now called `HTTP/3` in `httpVersion`, like `HTTP/2.0`; before it was `H3`. [#139](https://github.com/sitespeedio/pagexray/pull/139)
* Fonts with a query string in the URL, like `font.woff2?v=4`, and `.otf` fonts are now found from the file name when the server sends them as `application/octet-stream`. They were counted as `other`. [#139](https://github.com/sitespeedio/pagexray/pull/139)

## 5.0.0 - 2026-05-14

### Changed
* Node.js 22 is minumium.

### Fixed
* Classify `HTTP/3` / `HTTP/3.0` connections as `h3` (previously only the lowercase `h3` / `h3-29` shorthand was recognised — the canonical form fell through to `h1`) [#128](https://github.com/sitespeedio/pagexray/pull/128).
* Parse `Cache-Control` directives case-insensitively (RFC 7234 §5.2). `Max-Age=42` is now read as 42 instead of 0, and `No-Cache` / `No-Store` are honoured [#128](https://github.com/sitespeedio/pagexray/pull/128).
* Replace the deprecated `url.parse` (Node DEP0169) with the WHATWG `URL` parser in `getHostname` [#128](https://github.com/sitespeedio/pagexray/pull/128).
* Stop throwing in `getDocumentRequests` when a page has no matching entries — return an empty array instead [#128](https://github.com/sitespeedio/pagexray/pull/128).
* `missingCompression` was flagging every large text asset, including gzipped ones, because `headers.flatten` wraps values in arrays and the encoding check compared the array to a string. Unwrap before comparing, accept compound codings (`br, gzip`), and recognise `zstd` [#129](https://github.com/sitespeedio/pagexray/pull/129).
* Match the `Domain=` cookie attribute case-insensitively (RFC 6265 §5.2) so third-party cookies set with lowercase `domain=` are detected [#129](https://github.com/sitespeedio/pagexray/pull/129).
* Recognise common two-label public suffixes (`.co.jp`, `.com.br`, `.com.au`, ...) in `getMainDomain` so the auto-generated first-party regex isn't wrong for non-`.co.uk` country domains [#129](https://github.com/sitespeedio/pagexray/pull/129).
* `defaultContentTypes` now includes `favicon` so every page has a consistent shape (matches the example in the README) [#129](https://github.com/sitespeedio/pagexray/pull/129).
* `xml` is now considered for `missingCompression` reporting [#129](https://github.com/sitespeedio/pagexray/pull/129).
* `engines.node` bumped from `>=8.9.0` to `>=22.0.0` (the current Node.js LTS), and the GitHub Actions matrix now runs on Node 22 + 24 [#132](https://github.com/sitespeedio/pagexray/pull/132), [#133](https://github.com/sitespeedio/pagexray/pull/133).
* Test runner switched from Mocha + Chai to AVA, matching the rest of the sitespeed.io / browsertime ecosystem. Test helpers no longer depend on bluebird or lodash [#133](https://github.com/sitespeedio/pagexray/pull/133).
* ESLint upgraded from 8 to 9 with the new flat config (`eslint.config.js` replaces `.eslintrc.json` and `.eslintignore`) [#133](https://github.com/sitespeedio/pagexray/pull/133).
* All devDependencies bumped to current major versions: prettier 3, browserify 17, browserify-banner 2, @babel/core + preset-env 7.29, jsdoc 4. The abandoned `uglify-es` is replaced by `terser`, and `mkdirp` is dropped in favour of native `fs.mkdirSync({recursive:true})` in the browserify script [#133](https://github.com/sitespeedio/pagexray/pull/133).

### Added
* CLI can now read a HAR from stdin: `pagexray -` or piping into `pagexray` with no path argument [#131](https://github.com/sitespeedio/pagexray/pull/131).
* CLI prints a friendly error to stderr and exits 1 when the file is missing or the input isn't valid JSON (previously threw a raw Node stack trace) [#131](https://github.com/sitespeedio/pagexray/pull/131).
* README updated to drop the long-removed `cookieStats` example block and document fields added across 3.x / 4.x (`fullyLoaded`, `afterOnLoad`, `afterOnContentLoad`, `renderBlocking`, `googleWebVitals`, `cpu`, `firstPartyRegEx`) [#130](https://github.com/sitespeedio/pagexray/pull/130).

## 4.5.0 2026-05-12
### Added
* Surface page-level style recalculation work on `renderBlocking.recalculateStyle`
 (elements touched and duration before FCP/LCP) so consumers can show how much style
 work happened on the way to each
 paint milestone [#127](https://github.com/sitespeedio/pagexray/pull/127).

## 4.4.4 2023-08-31
### Fixed
* Added a safer header check [#125](https://github.com/sitespeedio/pagexray/pull/125).

## 4.4.3 2023-08-31
### Fixed
* If the meta section from a HAR file from Browsertime was missing, we didn't catch that. Fixed in [#124](https://github.com/sitespeedio/pagexray/pull/124).
* Update to latest minimist [#122](https://github.com/sitespeedio/pagexray/pull/122).

## 4.4.2 2022-05-05
### Fixed
* Added missing SSL timings to the time per domain [#117](https://github.com/sitespeedio/pagexray/pull/117)
## 4.4.1 2022-04-05
### Fixed
* Bumped minimist to 1.2.6
## 4.4.0 2022-02-04
### Added
* Fallback if mime types aren't mapped and use file endings. At the moment we fallback for some of the font types [#109](https://github.com/sitespeedio/pagexray/pull/109).

## 4.3.1 2021-07-21
### Added
* Added missing in_body_parser_blocking render blocking info for Chrome.

## 4.3.0 2021-06-02
### Added
* Include request method per asset [#105](https://github.com/sitespeedio/pagexray/pull/105).

## 4.2.0 2021-05-28
### Added
* Attach info about render blocking assets coming/working in Chrome 92 [#104](https://github.com/sitespeedio/pagexray/pull/104).

## 4.1.0 2021-04-08
### Added
* Attach Google Web Vitals data from Browsertime [#101](https://github.com/sitespeedio/pagexray/pull/101).

## 4.0.0 2020-12-12
### Changed
* The new header structure actually sucked. Instead follow other tools and flatten headers returning an array [#98](https://github.com/sitespeedio/pagexray/pull/98).

## 3.1.1 2020-12-11
### Fixed
* Ooops, missed to expose the third party cookie data [#97](https://github.com/sitespeedio/pagexray/pull/97).

## 3.1.0 2020-12-11
### Added
* Get third party domains for cookies [#96](https://github.com/sitespeedio/pagexray/pull/96).

## 3.0.0 2020-12-11
### Changed
* Request/response headers are now returned with name/value keys to handle headers with the same name. This will only affect you if you get assets from PageXray [#93](https://github.com/sitespeedio/pagexray/pull/93).

* Removed cookie statistics field since it was broken. Report number of first and third party cookies instead.
### Added
* PageXray can categorise connections as H3 [#95](https://github.com/sitespeedio/pagexray/pull/95).
### Fixed
* Getting cookies was broken. Fixed in [#92](https://github.com/sitespeedio/pagexray/pull/92), [#93](https://github.com/sitespeedio/pagexray/pull/93) and [#94](https://github.com/sitespeedio/pagexray/pull/94).

## 2.6.0 2020-11-13
### Added
* If an asset has the HTML/text content it will be added to the asset section [#90](https://github.com/sitespeedio/pagexray/pull/90).

## 2.5.10 2020-06-20
### Fixed
* Updated minimist to 1.2.5

## 2.5.9 2019-10-11
### Fixed
* Generic copy meta tag from sitespeed.io instead of specific fields [#80](https://github.com/sitespeedio/pagexray/pull/80).

## 2.5.8 2019-08-26
### Fixed
* Updated dependencies [#79](https://github.com/sitespeedio/pagexray/pull/79).

## 2.5.7 2019-05-26
### Fixed
* Fix for categorise Wikipedia first/third party correct [#76](https://github.com/sitespeedio/pagexray/pull/76)

## 2.5.6 2019-04-16
### Fixed
* Handle pages that doesn't have any requests [#75](https://github.com/sitespeedio/pagexray/pull/75).

## 2.5.5 2019-04-06
### Fixed
* Counting the amount of requests per page, was broken in some cases. The order of the entries in the HAR file used to matter, fixed in [#74](https://github.com/sitespeedio/pagexray/pull/74).

## 2.5.4 2019-03-04
### Fixed
* Test first party domain on the actual domain instead on the URL [#73](https://github.com/sitespeedio/pagexray/pull/73) since some measuring scripts include the URL in GET parameters that break the calculation.

## 2.5.3 2019-01-20
### Fixed
* Fixing null error with some tracking pixels , thank you [rohit-nar](https://github.com/rohit-nair) for the PR [#71](https://github.com/sitespeedio/pagexray/pull/71)

## 2.5.2 2019-01-09
### Fixed
* If the HAR contains a URL for a page, use that URL (to get the right URL for a SPA) [#69](https://github.com/sitespeedio/pagexray/pull/69)

## 2.5.1 2018-12-17
### Fixed
* Using a HAR file from Browsertime without meta data made converting fail.

## 2.5.0 2018-11-16
### Added
* If you don't add your own firstparty regex, we set a default one based on the hostname. If your hostname is www.sitespeed.io we will use *.sitespeed.* [#68](https://github.com/sitespeedio/pagexray/pull/68).

## 2.4.0 2018-10-05
### Added
* We missed video/audio/xml/pdf as content type so we categorised them as others. Lets be specific instead [#67](https://github.com/sitespeedio/pagexray/pull/67).

## 2.3.1 2018-05-15
### Fixed
* If one of the WebPageTest runs failed, PageXray was broken.

## 2.3.0 2018-05-12
### Added
* Count requests/size that happens after onContentLoad and onLoad.
* Calculate fullyLoaded.

## 2.2.2 2018-04-25
### Fixed
* Better way to handle URL redirects -> more correct and avoid errors.

## 2.2.1 2018-03-28
### Fixed
* Collect the size of 304 responses see [sitespeed.io #1963](https://github.com/sitespeedio/sitespeed.io/issues/1963)

## 2.2.0 2018-03-19
### Added
* Adding totalTime to results for each asset and domain [#59](https://github.com/sitespeedio/pagexray/pull/59).

## 2.1.0 2018-02-01
### Added
* Include CPU metrics from Browsertime. Also align the WebPageTest CPU metrics with Browsertime (cpu.events.* instead of cpu.*).

## 2.0.4 2018-01-17
### Fixed
* If the HTTP version is unknown in the HAR, categorize it as unknown instead of h1/empty [#54](https://github.com/sitespeedio/pagexray/pull/54).

## 2.0.3 2018-01-14
### Fixed
* WebPageTest HAR files sometimes has request with timings that probably is wrong [#52](https://github.com/sitespeedio/pagexray/pull/52)

## 2.0.2 2017-12-27
### Fixed
* Fixed infinite loop for getting redirects URLs [#50](https://github.com/sitespeedio/pagexray/issues/50).

## 2.0.1 2017-12-19
### Fixed
* Chrome strips everything after # in the URL in the HAR, Firefox keeps it. Handle both [#49](https://github.com/sitespeedio/pagexray/issues/49).

## 2.0.0 2017-11-10
### Added
* We moved to the NodeJS 8.x since it is now LTS.

### Fixed
* Har files that includes the same url loaded with different http version (h1 vs h2) are now parsed correctly.
* Handle redirects to paths (e.g. /foo) and convert to absolute urls.

## 1.0.1 2017-10-15
### Fixed
* Fix expires and timeSinceLastModified parsing for invalid dates.
* Avoid error if optional entry timings are missing in HAR.

## Added
* Get the PageXray version with --version.

## 1.0.0 2017-08-26
### Added
* You can now run PageXray in the browser! Check Github releases to download that version.
* If the HAR is generated with sitespeed.io > 5.4.3, we pickup some extra meta data: connection type, URL to the result page, URL to the video, URL to the screenshot. And we also add the browser and version if that is availible.
* Pickup firstParty/thirdParty config from the HAR, override with config.
* Collect timings per domain.
* Collect timings per timing type instead of total. This change is not backward compatible and you need to calculate the total yourself.

## 0.14.3 2017-06-23
### Fixed
* Collect assets that have 2XX status code instead of just strict 200. Thanks @vio for the PR.

##  0.14.2 2017-05-16
### Fixed
* Calculating timing for an assets included both SSL and Connect time, that is wrong since connect time includes SSL time.

## 0.14.1 2016-12-05
------------------------
### Fixed
* Making sure default content types values exist even if they don't

## 0.14.0 2016-11-27
### Added
* Added breakdown for first vs third party asset content types

## 0.13.1 2016-10-17
------------------------
### Fixed
* documentRedirects should be 0 when there's no redirects (not -1).
* Match fonts from Google Fonts.

## 0.13.0 2016-09-22
### Added
* Collect number of responses missing compression (that can be compressed)

### Fixed
* Get cookies from the request instead of the response (great @tobli!)

## 0.12.0 2016-09-14
### Added
* Collect cookie stats for a page (max/min median etc)
* Collect cookie stats for first vs third parties

## 0.11.0 2016-09-12
### Added
* Collect total download time for each response
* Collect number of cookies per asset

##  0.10.0 2016-09-01
### Changed
* Internal: We moved to airbnb eslint style rules.

### Added
* Collect total number of domains in totalDomain.

## 0.9.0 - 2016-05-20
### Changed
* Always report default content types (html, css, javascript etc) + add others. Before we only added the types that was in the HAR.

* Make sure content size is > -1 (sometimes Firefox HAR have assets that are -1 in size).

## 0.8.0 - 2016-05-15
### Changed
Even cleaner structure for first party vs third party assets.

## 0.7.0 - 2016-05-15
### Changed
New structure for domains to be able to support 1st vs 3rd party assets. Supply a regex for 1st party domains and you will get stats for 1st vs 3rd.

## 0.6.0 - 2016-04-18
### Fixed
* Fix content type matching for JSON.

### Changed
* Renamed 'others' content type to 'other' for consistency.

## 0.5.0 - 2016-04-17
### Changed
* New name new game. The project is now known as project PageXray.

## 0.4.0 - 2016-04-12
### Added
* Collect the full redirect chain

## 0.3.8 - 2016-03-02
### Fixed
* Removed console log.

## 0.3.7 - 2016-03-02
### Fixed
* Create statistics per page instead of take stats for all pages.
