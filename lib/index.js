'use strict';

const util = require('./util');
const collect = require('./collect');
const sitespeed = require('./sitespeed');
const webpagetest = require('./webpagetest');
const Statistics = require('./statistics').Statistics;

function getDefaultFirstParty(hostname) {
  // An IP address has no main domain, so only that host is first party
  if (/^[\d.]+$/.test(hostname) || hostname.startsWith('[')) {
    return '^' + hostname.replace(/[.[\]]/g, '\\$&') + '$';
  }
  const mainDomain = util.getMainDomain(hostname);
  // Match the name only as a full part of the host name. '.*di.*' for
  // di.se also matched media.example.com and doubleclick.net.
  // The name must be in the domain and not in a subdomain of another
  // site: se-svt-endpoint.2cnt.net is not svt.se.
  const domainEnd = '(-[^.]*)?(\\.(co|com|org|net|ac|gov))?\\.[^.]+$';
  // Hack for ... Wikipedia!
  if (mainDomain === 'wikipedia') {
    return '(^|[.-])(wikipedia|wikimedia)' + domainEnd;
  }
  return '(^|[.-])' + mainDomain + domainEnd;
}

function cleanupStatistics(pages, config) {
  pages.forEach(page => {
    page.expireStats = page.expireStats.summarize();
    page.lastModifiedStats = page.lastModifiedStats.summarize();
    page.totalDomains = Object.keys(page.domains).length;
    if (!config.includeAssets) {
      page.assets = [];
    }
    if (!page.firstPartyRegEx) {
      page.firstParty = {};
      page.thirdParty = {};
    }
  });
}
/**
 * Convert a HAR object to a better page summary.
 * @module PageXray
 */

module.exports = {
  /**
   * Convert one HAR to a page. Use this when you are interested
   * of one specific run in a HAR.
   * @param {Object} har The HAR to process.
   * @param {Number} index The index of the HAR file of the run that will be converted.
   * @param {Object} config The config object.
   * @returns {Array} The converted page object.
   */
  convertIndex: (har, index, config) => {
    // TODO in the future only convert that specific run to save time
    const pages = module.exports.convert(har, config);
    return pages[index];
  },

  /**
   * Convert a HAR object to an array of pages.
   * @param {Object} har The HAR to process.
   * @param {Object} config The config object.
   * @returns {Array} The converted page objects.
   */

  convert: (har, config) => {
    config = config || {};

    const pages = [];
    let currentPage = {};
    const testedPages = {};
    let firstParty;
    // The pages field is optional in a HAR
    const harPages = har.log.pages || [];
    const firstHarPage = harPages[0] || {};

    if (
      config.firstParty ||
      (firstHarPage._meta && firstHarPage._meta.firstParty)
    ) {
      firstParty = config.firstParty || firstHarPage._meta.firstParty;
    }

    function sortByTime(a, b) {
      // We can "fix" this later by checking entry.pageref
      // and for WebPagetest use entry._run
      return (
        new Date(a.startedDateTime).getTime() -
        new Date(b.startedDateTime).getTime()
      );
    }

    const entries = Array.from(har.log.entries);
    // Sometimes WebPageTest has request in run number 2
    // that has timings from run number 1
    if (har.log.creator.name !== 'WebPagetest') {
      entries.sort(sortByTime);
    }

    // Summarize the timings for all pages
    const pageTimings = {};
    const pageUrls = {};
    for (let page of harPages) {
      const pageStartTime = new Date(page.startedDateTime).getTime();
      pageTimings[page.id] = {
        onLoad: pageStartTime + page.pageTimings.onLoad,
        onContentLoad: pageStartTime + page.pageTimings.onContentLoad
      };
      // Browsertime adds the URL to make sure we use the browsers URL
      // for SPA:s
      if (page._url) {
        pageUrls[page.id] = page._url;
      }
    }
    entries.forEach(entry => {
      if (!testedPages[entry.pageref]) {
        const requests = util.getDocumentRequests(entries, entry.pageref);

        const finalEntry = requests.pop();
        const redirectChain = requests.map(entry => entry.request.url);
        const httpVersion = finalEntry.response.httpVersion;
        const finalUrl = finalEntry.request.url;
        const baseDomain = util.getHostname(finalUrl);
        // If there is no setup for a first party setup,
        // then use a default one
        // Each page gets its own default, because the pages in one HAR
        // can be on different sites.
        const pageFirstParty = firstParty || getDefaultFirstParty(baseDomain);
        currentPage = {
          url: pageUrls[entry.pageref]
            ? pageUrls[entry.pageref]
            : entry.request.url,
          meta: { browser: {}, startedDateTime: entry.startedDateTime },
          finalUrl,
          baseDomain: baseDomain,
          firstPartyRegEx: pageFirstParty,
          documentRedirects: redirectChain.length,
          redirectChain,
          transferSize: 0,
          contentSize: 0,
          headerSize: 0,
          requests: 0,
          cookieNames: [],
          cookieNamesThirdParties: [],
          cookies: 0,
          missingCompression: 0,
          fullyLoaded: util.getFullyLoaded(
            entry.pageref,
            entries,
            entry.startedDateTime
          ),
          httpType: util.getConnectionType(httpVersion),
          httpVersion: util.getHTTPVersion(httpVersion),
          contentTypes: collect.defaultContentTypes(),
          assets: [],
          responseCodes: {},
          firstParty: {
            cookies: 0,
            contentTypes: collect.defaultContentTypes()
          },
          thirdParty: {
            cookies: 0,
            contentTypes: collect.defaultContentTypes()
          },
          domains: {},
          expireStats: new Statistics(),
          lastModifiedStats: new Statistics(),
          afterOnContentLoad: {
            requests: 0,
            transferSize: 0,
            contentTypes: collect.defaultContentTypes()
          },
          afterOnLoad: {
            requests: 0,
            transferSize: 0,
            contentTypes: collect.defaultContentTypes()
          }
        };

        if (har.log.browser && har.log.browser.name) {
          currentPage.meta.browser.name = har.log.browser.name;
        }
        if (har.log.browser && har.log.browser.version) {
          currentPage.meta.browser.version = har.log.browser.version;
        }

        testedPages[entry.pageref] = currentPage;
        pages.push(currentPage);
      } else {
        currentPage = testedPages[entry.pageref];
      }

      const asset = collect.asset(entry, currentPage.firstPartyRegEx);
      currentPage.expireStats.add(asset.expires);
      if (asset.timeSinceLastModified !== -1) {
        currentPage.lastModifiedStats.add(asset.timeSinceLastModified);
      }

      currentPage.assets.push(asset);
      collect.domainInfo(asset, currentPage.domains, config);
      collect.responseCode(asset, currentPage.responseCodes);
      collect.contentType(asset, currentPage.contentTypes);
      collect.missingCompression(asset, currentPage);

      if (asset.renderBlocking) {
        if (!currentPage.renderBlocking) {
          currentPage.renderBlocking = collect.defaultRenderBlocking();
        }
        if (asset.renderBlocking === 'potentially_blocking') {
          currentPage.renderBlocking.potentiallyBlocking += 1;
        } else if (asset.renderBlocking === 'blocking') {
          currentPage.renderBlocking.blocking += 1;
        } else if (asset.renderBlocking === 'in_body_parser_blocking') {
          currentPage.renderBlocking.in_body_parser_blocking += 1;
        }
      }

      // A HAR uses -1 for a size that it does not know, for example the
      // header size for HTTP/2 in Chrome. Do not subtract it.
      currentPage.transferSize += Math.max(entry.response.bodySize, 0);
      currentPage.contentSize += Math.max(
        entry.response.content.size < 0
          ? entry.response.bodySize
          : entry.response.content.size,
        0
      );
      currentPage.headerSize += Math.max(entry.response.headersSize, 0);

      const entryStart = new Date(entry.startedDateTime).getTime();
      if (
        pageTimings[entry.pageref] &&
        entryStart > pageTimings[entry.pageref].onLoad
      ) {
        currentPage.afterOnLoad.requests += 1;
        currentPage.afterOnLoad.transferSize += Math.max(
          entry.response.bodySize,
          0
        );
        collect.contentType(asset, currentPage.afterOnLoad.contentTypes);
      }
      if (
        pageTimings[entry.pageref] &&
        entryStart > pageTimings[entry.pageref].onContentLoad
      ) {
        currentPage.afterOnContentLoad.requests += 1;
        currentPage.afterOnContentLoad.transferSize += Math.max(
          entry.response.bodySize,
          0
        );
        collect.contentType(asset, currentPage.afterOnContentLoad.contentTypes);
      }
      // A third party can set the same cookie in many responses: count
      // each name and domain one time for the page.
      const newThirdPartyCookies = [];
      for (const cookie of asset.cookieNamesThirdParties) {
        const seen = [
          ...currentPage.cookieNamesThirdParties,
          ...newThirdPartyCookies
        ].some(c => c.name === cookie.name && c.domain === cookie.domain);
        if (!seen) {
          newThirdPartyCookies.push(cookie);
        }
      }
      // add first/third party info
      if (currentPage.firstPartyRegEx) {
        // is it a third party asset?
        let stats = currentPage.thirdParty;
        if (util.getHostname(asset.url).match(currentPage.firstPartyRegEx)) {
          stats = currentPage.firstParty;
        }

        stats.requests = stats.requests + 1 || 1;
        stats.transferSize =
          (stats.transferSize || 0) + Math.max(asset.transferSize, 0);
        stats.contentSize =
          (stats.contentSize || 0) + Math.max(asset.contentSize, 0);
        stats.headerSize =
          (stats.headerSize || 0) + Math.max(asset.headerSize, 0);
        collect.contentType(asset, stats.contentTypes);
        currentPage.firstParty.cookies +=
          asset.cookieNames.length - asset.cookieNamesThirdParties.length;
        currentPage.thirdParty.cookies += newThirdPartyCookies.length;
      }
      if (asset.cookieNames.length > 0) {
        currentPage.cookieNames.push(...asset.cookieNames);
        currentPage.cookies += asset.cookieNames.length;
      }
      currentPage.cookieNamesThirdParties.push(...newThirdPartyCookies);
      currentPage.requests += 1;
    });

    // cleanup the stats
    cleanupStatistics(pages, config);

    // If we have that extra meta field in the HAR, we are pretty sure
    // it is generated using sitespeed.io/browsertime, so add those
    // extra metrics
    if (firstHarPage._meta) {
      sitespeed.addMetrics(har, pages);
    } else if (har.log.creator.name === 'WebPagetest') {
      webpagetest.addMetrics(har, pages);
    }
    return pages;
  }
};
