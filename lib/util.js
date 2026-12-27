'use strict';

// Priorities list of matchers
const MIME_TYPE_MATCHERS = [
  [/^text\/html/, 'html'],
  [/^text\/plain/, 'plain'],
  [/^text\/css/, 'css'],
  [/^text\/xml/, 'xml'],
  [/javascript/, 'javascript'],
  [/flash/, 'flash'],
  [/^image\/x-icon/, 'favicon'],
  [/^image\/vnd.microsoft.icon/, 'favicon'],
  [/svg/, 'svg'],
  [/^image/, 'image'],
  [/^application\/.*font/, 'font'],
  [/^font\/.*/, 'font'],
  [/^application\/json/, 'json'],
  [/^application\/[^;]*\+json/, 'json'],
  [/^application\/xml/, 'xml'],
  [/^application\/pdf/, 'pdf'],
  [/^audio\/.*/, 'audio'],
  [/^video\/.*/, 'video'],
  [/^application\/ocsp-response/, 'oscp'],
  [/.*/, 'other'] // Always match 'other' if all else fails
];

const FILE_ENDINGS_MATCHERS = [
  [/\.woff$/, 'font'],
  [/\.woff2$/, 'font'],
  [/\.eot$/, 'font'],
  [/\.ttf$/, 'font'],
  [/\.otf$/, 'font'],
  [/.*/, 'other'] // Always
];

// Common two-label public suffixes. Not exhaustive — a full fix would
// consult the Public Suffix List, but this catches the cases that
// actually break the auto-generated firstParty regex in the wild.
const MULTI_PART_TLDS = new Set([
  'co.uk',
  'co.jp',
  'co.kr',
  'co.nz',
  'co.za',
  'co.in',
  'com.au',
  'com.br',
  'com.mx',
  'com.cn',
  'com.tw',
  'com.hk',
  'com.sg'
]);

// Chrome uses h2 and h3, Firefox HTTP/2 and some tools HTTP/2.0
function isHTTP2(version) {
  return ['h2', 'http/2', 'http/2.0'].includes(version.toLowerCase());
}

function isHTTP3(version) {
  const lower = version.toLowerCase();
  return lower.startsWith('h3') || lower.startsWith('http/3');
}

/**
 * Utilities for getting content from HAR:s.
 * @module util
 */
module.exports = {
  /**
   * Get the content type from mime type.
   * @param {string} mimeType The mimeType
   * @returns {string} the content type or 'other'.
   */
  getContentType: (mimeType, url) => {
    // MIME types are case-insensitive (RFC 9110 §8.3.1)
    const lowerMimeType = String(mimeType || '').toLowerCase();
    let type = MIME_TYPE_MATCHERS.find(matcher =>
      matcher[0].test(lowerMimeType)
    )[1];
    // Hack for woff that has mimetype application/octet-stream and others
    if (type === 'other') {
      // Fonts often have a version in the query string, like font.woff2?v=4
      const path = String(url || '').split(/[?#]/)[0];
      return FILE_ENDINGS_MATCHERS.find(matcher => matcher[0].test(path))[1];
    } else {
      return type;
    }
  },
  getHTTPVersion: version => {
    if (isHTTP2(version)) {
      return 'HTTP/2.0';
    } else if (isHTTP3(version)) {
      return 'HTTP/3';
    } else if (version.indexOf('spdy') > -1) {
      return version.toUpperCase();
    } else if (version === '') {
      return 'Unknown';
    }
    return version.toUpperCase();
  },

  getConnectionType: version => {
    if (isHTTP2(version)) {
      return 'h2';
    } else if (version.indexOf('spdy') > -1) {
      return 'spdy';
    } else if (version === '') {
      return 'Unknown';
    } else if (isHTTP3(version)) {
      return 'h3';
    }
    return 'h1';
  },
  /**
   * Get the hostname from a URL string.
   * @param {string} url The URL like https://www.example.com/hepp
   * @returns {string} the hostname
   */
  getHostname: url => {
    if (!url) {
      return '';
    }
    try {
      return new URL(url).hostname || '';
    } catch {
      return '';
    }
  },
  /**
   * Get the main domain from a hostname
   * www.sitespeed.io -> sitespeed
   * www.sitespeed.co.uk ->  sitespeed
   */
  getMainDomain: hostname => {
    let domain = hostname;

    if (hostname != null) {
      const parts = hostname.split('.').reverse();
      if (parts != null && parts.length > 1) {
        domain = parts[1] + '.' + parts[0];
        if (MULTI_PART_TLDS.has(domain.toLowerCase()) && parts.length > 2) {
          domain = parts[2] + '.' + domain;
        }
      }
    }
    return domain.split('.')[0];
  },
  /**
   * Get when the page is fully loaded
   * @param {Object} pageId
   * @param entries
   * @param {Object} pageStartDateTime
   */
  getFullyLoaded: (pageId, entries, pageStartDateTime) => {
    let pageEntries = Array.from(entries);
    pageEntries = Array.from(
      pageEntries.filter(entry => entry.pageref === pageId)
    );

    let pageEnd = 0;
    for (let entry of pageEntries) {
      let entryEnd =
        new Date(entry.startedDateTime).getTime() +
        entry.time -
        new Date(pageStartDateTime).getTime();
      if (entryEnd > pageEnd) {
        pageEnd = entryEnd;
      }
    }
    return pageEnd;
  },
  /**
   * Get main document requests (including redirects) for a HAR file.
   * @param entries
   * @param {Object} pageId
   * @returns {Object} redirect chain.
   */
  getDocumentRequests: (entries, pageId) => {
    let pageEntries = Array.from(entries);
    if (pageId) {
      pageEntries = Array.from(
        entries.filter(entry => entry.pageref === pageId)
      );
    }

    const requests = [];
    let entry;

    do {
      entry = pageEntries.shift();
      if (!entry) break;
      requests.push(entry);
    } while (entry.response.redirectURL);

    return requests;
  }
};
