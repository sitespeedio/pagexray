'use strict';

const test = require('ava');
const pagexray = require('../lib/index');

function entry(url, setCookie) {
  return {
    pageref: 'page_0',
    startedDateTime: '2024-01-01T00:00:00.000Z',
    time: 10,
    request: { method: 'GET', url, headers: [] },
    response: {
      status: 200,
      httpVersion: 'http/1.1',
      headersSize: 0,
      bodySize: 0,
      content: { mimeType: 'image/gif', size: 0 },
      headers: setCookie ? [{ name: 'Set-Cookie', value: setCookie }] : [],
      redirectURL: ''
    },
    timings: {}
  };
}

test('Third party cookies: count a cookie that many responses set one time', t => {
  // Ad scripts set the same cookie again in each response, so the page
  // got the same cookie many times.
  const har = {
    log: {
      creator: { name: 'Browsertime' },
      pages: [
        {
          id: 'page_0',
          startedDateTime: '2024-01-01T00:00:00.000Z',
          pageTimings: { onLoad: 1000, onContentLoad: 800 }
        }
      ],
      entries: [
        entry('https://www.sitespeed.io/', 'session=1; Path=/'),
        entry('https://pixel.tracker.io/a', 'uid=1; Domain=.tracker.io'),
        entry('https://pixel.tracker.io/b', 'uid=2; Domain=.tracker.io'),
        entry('https://sync.ads.example/c', 'id=1; Path=/'),
        entry('https://sync.ads.example/d', 'id=1; Path=/')
      ]
    }
  };
  const page = pagexray.convert(har)[0];
  t.deepEqual(page.cookieNamesThirdParties, [
    { name: 'uid', domain: '.tracker.io' },
    { name: 'id', domain: 'sync.ads.example' }
  ]);
  t.is(page.thirdParty.cookies, 2);
  t.is(page.firstParty.cookies, 1);
});
