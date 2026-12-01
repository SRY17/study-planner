const test = require('node:test');
const assert = require('node:assert/strict');
const theme = require('../theme.js');

test('custom theme normalizes HEX, supports display modes and preserves presets', () => {
  assert.equal(theme.hex('aabbcc'), '#AABBCC');
  for (const value of ['#FFF', '#AABBCC00', 'green', null]) assert.equal(theme.hex(value), null);
  assert.equal(Object.keys(theme.palettes).length, 7);
  assert.equal(theme.preferences({ themeColor: 'slate-blue', customThemeColor: '#000000' }).palette[1], '#526D91');
  assert.equal(theme.preferences({ themeColor: 'custom', customThemeColor: 'invalid' }).palette[1], theme.defaultCustom);
  for (const system of [true, false]) {
    assert.equal(theme.preferences({ themeColor: 'custom', theme: 'system' }, system).dark, system);
  }
});

test('custom text, hover buttons, focus and charts meet WCAG contrast targets', () => {
  for (const color of ['#FFFFFF', '#000000', '#FEF1C2', '#001A33', '#FF0000', '#0000FF', '#00FF00', '#00FFFF', '#FF00FF', '#818181']) {
    assert.equal(theme.hexFromHsv(theme.hsvFromHex(color)), color);
    for (const mode of ['light', 'dark']) {
      const state = { themeColor: 'custom', customThemeColor: color, theme: mode };
      const { overrides: v } = theme.preferences(state);
      const surface = mode === 'dark' ? '#23232E' : '#FFFFFF';
      const canvas = mode === 'dark' ? '#191921' : '#F6F7FA';
      for (const fill of ['--custom-button', '--custom-hover']) {
        assert.ok(theme.contrast(v[fill], v['--custom-on-primary']) >= 4.5, color + mode + fill);
        assert.ok(theme.contrast(v[fill], surface) >= 3, color + mode + fill);
      }
      for (const background of [surface, canvas, v['--custom-selected']]) {
        assert.ok(theme.contrast(background, v['--custom-text']) >= 4.5, color + mode);
        assert.ok(theme.contrast(background, v['--custom-ring']) >= 3, color + mode);
        assert.ok(theme.contrast(background, v['--custom-chart']) >= 3, color + mode);
      }
    }
  }
});
