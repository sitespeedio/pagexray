'use strict';

const util = require('./util');
const headers = require('./headers');

function getTiming(entry, field) {
  const timing = entry.timings[field];
  return Number.isFinite(timing) && timing !== -1
    ? Number(timing.toFixed(0))
    : 0;
}

function newContentData() {
  return {
    transferSize: 0,
    contentSize: 0,
    headerSize: 0,
    requests: 0
  };
}

function newContentDataWithTimings() {
  const content = newContentData();
  content.timings = {
    blocked: 0,
    dns: 0,
    ssl: 0,
    connect: 0,
    send: 0,
    wait: 0,
    receive: 0
  };
  content.totalTime = 0;
  return content;
}

function newRenderBlocking() {
  return {
    blocking: 0,
    potentiallyBlocking: 0,
    in_body_parser_blocking: 0
  };
}

/*
 * Collect information about a response (asset).
 * @private
 * @param {Object} entry The HAR entry.
 * @returns {Object} A simplified asset.
 */
module.exports = {
  asset: (entry, firstParty) => {
    const response = entry.response;
    const request = entry.request;
    const contentType = util.getContentType(
      response.content.mimeType,
      request.url
    );
    const content =
      response.content && response.content.text ? response.content.text : '';
    const timings = {
      blocked: getTiming(entry, 'blocked'),
      dns: getTiming(entry, 'dns'),
      ssl: getTiming(entry, 'ssl'),
      connect: getTiming(entry, 'connect'),
      send: getTiming(entry, 'send'),
      wait: getTiming(entry, 'wait'),
      receive: getTiming(entry, 'receive')
    };

    const totalTime =
      timings.blocked +
      timings.dns +
      timings.ssl +
      timings.connect +
      timings.send +
      timings.wait +
      timings.receive;

    const responseHeaders = headers.flatten(response.headers);
    const requestHeaders = headers.flatten(request.headers);
    const asset = {
      type: contentType,
      url: request.url,
      transferSize: response.bodySize,
      contentSize:
        response.content.size < 0 ? response.bodySize : response.content.size,
      headerSize: response.headersSize,
      expires: headers.getExpires(responseHeaders),
      status: response.status,
      timeSinceLastModified: headers.getTimeSinceLastModified(responseHeaders),
      cookieNames: headers.getCookieNames(response.headers),
      cookieNamesThirdParties: headers.getThirdPartyCookieNames(
        response.headers,
        firstParty,
        util.getHostname(request.url)
      ),
      httpVersion: util.getHTTPVersion(response.httpVersion),
      headers: {
        request: requestHeaders,
        response: responseHeaders
      },
      totalTime,
      timings,
      content,
      method: entry.request.method
    };

    if (entry._renderBlocking) {
      asset.renderBlocking = entry._renderBlocking;
    }
    // Chrome tells how the page asked for the response, for example fetch
    // or xhr. Chrome keeps it also when the HAR does not have all the
    // request headers.
    if (entry._resourceType) {
      asset.resourceType = entry._resourceType;
    }
    return asset;
  },

  /*
   * Collect information about the domain for the asset.
   * @param {Object} asset The asset.
   * @param {Object} domains The holder for the domain info.
   * @param {Object} the configuration object.
   * @returns {void}
   * @private
   */
  domainInfo: (asset, domains) => {
    const domain = util.getHostname(asset.url);
    const contentData = domains[domain] || newContentDataWithTimings();
    contentData.transferSize += Math.max(asset.transferSize, 0);
    contentData.contentSize += Math.max(asset.contentSize, 0);
    contentData.headerSize += Math.max(asset.headerSize, 0);
    contentData.requests += 1;
    contentData.totalTime += asset.totalTime;
    contentData.timings.blocked += asset.timings.blocked;
    contentData.timings.dns += asset.timings.dns;
    contentData.timings.ssl += asset.timings.ssl;
    contentData.timings.connect += asset.timings.connect;
    contentData.timings.send += asset.timings.send;
    contentData.timings.wait += asset.timings.wait;
    contentData.timings.receive += asset.timings.receive;

    domains[domain] = contentData;
  },

  /*
   * Collect the response code from a asset.
   * @param {Object} asset The asset.
   * @param {Object} responseCodes Where we keep all the response codes.
   * @returns {void}
   * @private
   */
  responseCode: (asset, responseCodes) => {
    const count = responseCodes[asset.status] || 0;

    responseCodes[asset.status] = count + 1;
  },
  /**
   * Check if the asset should be compressed but isn't.
   */
  missingCompression: (asset, myPage) => {
    // headers.flatten wraps every header value in an array, so the
    // lookup returns e.g. ["gzip"] — comparing that to the string
    // "gzip" always failed and every text asset > 2 KB was flagged
    // as uncompressed. Unwrap before checking, and accept compound
    // codings like "br, gzip".
    const raw = asset.headers.response['content-encoding'] || [];
    const encodings = (Array.isArray(raw) ? raw : [raw])
      .flatMap(v => String(v).split(','))
      .map(v => v.trim().toLowerCase());

    const couldBeCompressed = [
      'html',
      'plain',
      'json',
      'javascript',
      'css',
      'svg',
      'xml'
    ].includes(asset.type);
    const isCompressed = encodings.some(e =>
      ['gzip', 'br', 'deflate', 'zstd'].includes(e)
    );
    const isLargeFile = asset.contentSize > 2000;

    if (couldBeCompressed && isLargeFile && !isCompressed) {
      myPage.missingCompression += 1;
    }
  },
  /**
   * A set of default content type data that should always be included in reports
   */
  defaultContentTypes() {
    return {
      html: newContentData(),
      css: newContentData(),
      javascript: newContentData(),
      image: newContentData(),
      font: newContentData(),
      favicon: newContentData()
    };
  },
  /**
   * The empty renderBlocking object shape used before any per-asset
   * or page-level render-blocking data has been attached.
   */
  defaultRenderBlocking: newRenderBlocking,
  /*
   * Collect content type from an asset.
   * @param {Object} asset The asset.
   * @param {Object} contentTypes The holder for content types.
   * @returns {void}
   * @private
   */
  contentType: (asset, contentTypes) => {
    if (/^2\d{2}/.test(asset.status) || asset.status === 304) {
      const contentData = contentTypes[asset.type] || newContentData();

      contentData.requests += 1;
      // header vs content size?
      // Firefox sometimes has asset size -1 in HAR files
      contentData.transferSize += Math.max(asset.transferSize, 0);
      contentData.contentSize += Math.max(asset.contentSize, 0);
      contentData.headerSize += Math.max(asset.headerSize, 0);

      contentTypes[asset.type] = contentData;
    }
  }
};
