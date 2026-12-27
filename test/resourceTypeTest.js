'use strict';

const test = require('ava');
const pagexray = require('../lib/index');
const har = require('./helpers/har');

test('resourceType: copy _resourceType from a Chrome HAR to the asset', t => {
  const input = har.parseTestHar('sitespeed/browsertime-recalculate-style.har');
  input.log.entries[0]._resourceType = 'fetch';
  const pages = pagexray.convert(input, { includeAssets: true });
  t.is(pages[0].assets[0].resourceType, 'fetch');
});

test('resourceType: leave it out when the HAR does not have it', t => {
  const input = har.parseTestHar('sitespeed/browsertime-recalculate-style.har');
  for (const entry of input.log.entries) {
    delete entry._resourceType;
  }
  const pages = pagexray.convert(input, { includeAssets: true });
  t.is(pages[0].assets[0].resourceType, undefined);
});
