'use strict';

const test = require('ava');
const headers = require('../lib/headers');

test('headers.flatten: flatten HAR headers', t => {
  const harHeaders = [
    {name: 'header1', value: 'value1'},
    {name: 'header2', value: 'value2'},
    {name: 'HEADER3', value: 'value3'},
    {name: 'HEADER3', value: 'value4'}
  ];
  const expected = {
    header1: ['value1'],
    header2: ['value2'],
    header3: ['value3', 'value4']
  };
  t.deepEqual(headers.flatten(harHeaders), expected);
});

test('getTimeSinceLastModified: -1 for missing last-modified header', t => {
  t.is(headers.getTimeSinceLastModified({}), -1);
});

test('getTimeSinceLastModified: -1 for invalid last-modified header', t => {
  t.is(headers.getTimeSinceLastModified({'last-modified': ['xyz']}), -1);
});

test('getTimeSinceLastModified: positive time with only last-modified header', t => {
  const result = headers.getTimeSinceLastModified({
    'last-modified': ['Wed, 26 Aug 2015 12:37:50 GMT']
  });
  t.true(result > 0);
});

test('getTimeSinceLastModified: handle invalid date header', t => {
  // last-modified is kept comfortably in the future so the
  // `Date.now()` fallback (used when `date` is unparseable)
  // still yields a negative diff — exercising the fallback
  // path is the point of this test.
  const result = headers.getTimeSinceLastModified({
    'last-modified': ['Wed, 26 Aug 2099 12:37:50 GMT'],
    date: ['Wedding']
  });
  t.true(result < 0);
});

test('getTimeSinceLastModified: calculate diff between last-modified and date headers', t => {
  const result = headers.getTimeSinceLastModified({
    'last-modified': ['Wed, 26 Aug 2015 12:37:50 GMT'],
    date: ['Wed, 26 Aug 2015 12:37:51 GMT']
  });
  t.is(result, 1);
});

test('getExpires: 0 for empty headers', t => {
  t.is(headers.getExpires({}), 0);
});

test('getExpires: 0 when cache-control is no-cache', t => {
  t.is(headers.getExpires({'cache-control': ['no-cache']}), 0);
});

test('getExpires: 0 when cache-control is no-store', t => {
  t.is(headers.getExpires({'cache-control': ['no-store']}), 0);
});

test('getExpires: parse max-age from cache-control', t => {
  t.is(headers.getExpires({'cache-control': ['max-age=42']}), 42);
});

test('getExpires: handle invalid max-age from cache-control', t => {
  t.is(headers.getExpires({'cache-control': ['max-age=xyz42']}), 0);
});

test('getExpires: handle invalid expires header (xyz)', t => {
  t.is(headers.getExpires({expires: ['xyz']}), 0);
});

test('getExpires: handle multi-line expires header (nytimes.com)', t => {
  t.is(
    headers.getExpires({
      expires: ['Wed Sep 15 09:14:42 MDT 2010\nThu Sep 16 15:24:47 MDT 2010']
    }),
    0
  );
});

test('getExpires: handle numeric expires header (nytimes.com)', t => {
  t.is(headers.getExpires({expires: ['0']}), 0);
});

test('getExpires: an expires date in the past is 0', t => {
  t.is(headers.getExpires({expires: ['Wed, 26 Aug 2015 12:37:50 GMT']}), 0);
});

test('getExpires: count expires from the date of the response', t => {
  // An old HAR gave a large negative time, because the time was counted
  // from now and not from when the response was sent.
  t.is(
    headers.getExpires({
      date: ['Mon, 01 Jan 2024 00:00:00 GMT'],
      expires: ['Mon, 01 Jan 2024 01:00:00 GMT']
    }),
    3600
  );
});

test('getExpires: use expires when cache-control has no max-age', t => {
  t.is(
    headers.getExpires({
      'cache-control': ['public'],
      date: ['Mon, 01 Jan 2024 00:00:00 GMT'],
      expires: ['Mon, 01 Jan 2024 01:00:00 GMT']
    }),
    3600
  );
});

test('getExpires: max-age wins over expires', t => {
  t.is(
    headers.getExpires({
      'cache-control': ['max-age=60'],
      date: ['Mon, 01 Jan 2024 00:00:00 GMT'],
      expires: ['Mon, 01 Jan 2024 01:00:00 GMT']
    }),
    60
  );
});

test('getExpires: read every cache-control header', t => {
  t.is(headers.getExpires({'cache-control': ['public', 'max-age=60']}), 60);
});

test('getExpires: parse case-insensitive max-age (RFC 7234 §5.2)', t => {
  t.is(headers.getExpires({'cache-control': ['Max-Age=42']}), 42);
});

test('getExpires: respect case-insensitive no-cache', t => {
  t.is(headers.getExpires({'cache-control': ['No-Cache, Max-Age=42']}), 0);
});

test('getThirdPartyCookieNames: match Domain= case-insensitively', t => {
  // RFC 6265 §5.2: attribute names are case-insensitive. The previous
  // implementation split on the literal string "Domain=" and missed
  // cookies that used lowercase `domain=`.
  const harHeaders = [
    {name: 'Set-Cookie', value: 'sid=abc; domain=.tracker.io; Path=/'}
  ];
  t.deepEqual(
    headers.getThirdPartyCookieNames(harHeaders, '.*sitespeed.*'),
    [{name: 'sid', domain: '.tracker.io'}]
  );
});

test('getThirdPartyCookieNames: skip cookies whose domain matches first-party', t => {
  const harHeaders = [
    {name: 'Set-Cookie', value: 'sid=abc; Domain=.sitespeed.io; Path=/'}
  ];
  t.deepEqual(
    headers.getThirdPartyCookieNames(harHeaders, '.*sitespeed.*'),
    []
  );
});

test('getCookieNames: capture every cookie when Set-Cookie values are newline-joined', t => {
  // Mirrors the getThirdPartyCookieNames newline fix: some HARs
  // concatenate multiple Set-Cookie response headers into one value
  // joined by '\n'. Splitting on '=' alone would only return the first
  // cookie's name and under-count page.cookies.
  const harHeaders = [
    {name: 'Set-Cookie', value: 'UID=abc; Domain=.example.com\nUIDR=1453756870'}
  ];
  t.deepEqual(headers.getCookieNames(harHeaders), ['UID', 'UIDR']);
});

test('getThirdPartyCookieNames: do not let a newline-joined cookie leak into the domain', t => {
  // Some HARs concatenate two Set-Cookie headers into a single value
  // joined by '\n'. The captured Domain= attribute must stop at the
  // newline rather than swallowing the next cookie's name.
  const harHeaders = [
    {
      name: 'Set-Cookie',
      value: 'UID=abc; Domain=.scorecardresearch.com\nUIDR=1453756870'
    }
  ];
  t.deepEqual(
    headers.getThirdPartyCookieNames(harHeaders, '.*sitespeed.*'),
    [{name: 'UID', domain: '.scorecardresearch.com'}]
  );
});

test('getThirdPartyCookieNames: check every cookie when Set-Cookie values are newline-joined', t => {
  // Only the first cookie of a joined value was checked, so a third
  // party cookie after a first party cookie was missed.
  const harHeaders = [
    {
      name: 'Set-Cookie',
      value: 'a=1; Domain=.sitespeed.io\nb=2; Domain=.tracker.io'
    }
  ];
  t.deepEqual(headers.getThirdPartyCookieNames(harHeaders, '.*sitespeed.*'), [
    {name: 'b', domain: '.tracker.io'}
  ]);
});

test('getThirdPartyCookieNames: a cookie without Domain= belongs to the host that set it', t => {
  // A third party host that sets a host-only cookie sets a third party
  // cookie. It was not counted because the cookie has no Domain=.
  const harHeaders = [{name: 'Set-Cookie', value: 'uid=1; Path=/'}];
  t.deepEqual(
    headers.getThirdPartyCookieNames(
      harHeaders,
      '.*sitespeed.*',
      'pixel.tracker.io'
    ),
    [{name: 'uid', domain: 'pixel.tracker.io'}]
  );
  t.deepEqual(
    headers.getThirdPartyCookieNames(harHeaders, '.*sitespeed.*', 'www.sitespeed.io'),
    []
  );
});
