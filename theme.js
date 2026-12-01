// Keep palette values in one place. Button fills can be darker for white text.
const StudyTheme = (() => {
  const defaultColor = 'dusty-blue';
  const palettes = {
    'dusty-blue': ['Dusty Blue', '#6B8EB5', '#52769D', '#EBF1F7', '#4D6D90'],
    'cornflower-blue': ['Cornflower Blue', '#6485D8', '#4C6EC2', '#EDF1FC', '#4265B6'],
    'apple-blue': ['Apple Blue', '#007AFF', '#0062CC', '#E8F2FF', '#0068D9'],
    'slate-blue': ['Slate Blue', '#526D91', '#405879', '#E9EEF5', '#526D91'],
    'periwinkle-blue': ['Periwinkle Blue', '#788BD8', '#6174C1', '#EEF0FC', '#5669B6'],
    'ocean-blue': ['Ocean Blue', '#397DA8', '#2C668D', '#E8F2F8', '#30759F'],
    'original-purple': ['Original Purple', '#7461C8', '#6050AD', '#EAE5FA', '#7461C8'],
  };
  const modes = [['light', 'Light'], ['dark', 'Dark'], ['system', 'System']];

  const defaultCustom = palettes[defaultColor][1];
  const hex = value => typeof value === 'string' && /^#?[a-f0-9]{6}$/i.test(value.trim())
    ? '#' + value.trim().replace(/^#/, '').toUpperCase() : null;
  const rgb = value => value.slice(1).match(/../g).map(channel => parseInt(channel, 16));
  const toHex = channels => '#' + channels.map(channel => Math.round(channel).toString(16).padStart(2, '0')).join('').toUpperCase();
  function mix(first, second, weight) {
    const target = rgb(second);
    return toHex(rgb(first).map((channel, i) => channel * (1 - weight) + target[i] * weight));
  }

  function luminance(color) {
    return rgb(color).reduce((total, channel, index) => {
      const s = channel / 255;
      return total + [0.2126, 0.7152, 0.0722][index] * (s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4);
    }, 0);
  }

  function contrast(first, second) {
    const a = luminance(first) + 0.05;
    const b = luminance(second) + 0.05;
    return Math.max(a, b) / Math.min(a, b);
  }

  // Blend toward the light or dark endpoint until every adjacent color meets the target.
  function readable(color, backgrounds, ratio, toward) {
    let result = color;
    for (let step = 1; step <= 100 && backgrounds.some(bg => contrast(result, bg) < ratio); step++) {
      result = mix(color, toward, step / 100);
    }
    return result;
  }

  function customPalette(primary, dark) {
    const surface = dark ? '#23232E' : '#FFFFFF';
    const canvas = dark ? '#191921' : '#F6F7FA';
    const accent = mix(surface, primary, dark ? 0.17 : 0.12);
    const endpoint = dark ? '#FFFFFF' : '#000000';
    const buttonText = dark ? '#192538' : '#FFFFFF';
    const button = readable(primary, [buttonText], 4.5, endpoint);
    const hover = mix(button, endpoint, 0.15);
    const text = readable(primary, [accent, surface, canvas], 4.5, endpoint);
    const border = dark ? mix('#32323E', primary, .27) : '#E2E2EB';
    const ring = readable(primary, [accent, surface, canvas, border], 3, endpoint);
    return {
      palette: ['Custom', primary, hover, accent, button],
      overrides: {
        '--custom-button': button, '--custom-hover': hover, '--custom-accent': accent,
        '--custom-text': text, '--custom-ring': ring, '--custom-chart': ring,
        '--custom-selected': accent, '--custom-on-primary': buttonText,
      },
    };
  }

  function hsvFromHex(color, fallbackHue = 0) {
    const [r, g, b] = rgb(color).map(value => value / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const delta = max - min;
    const hue = delta === 0 ? fallbackHue
      : ((60 * (max === r ? (g - b) / delta : max === g ? 2 + (b - r) / delta : 4 + (r - g) / delta)) + 360) % 360;
    return { h: hue, s: max ? delta / max : 0, v: max };
  }

  function hexFromHsv({ h, s, v }) {
    const chroma = v * s;
    const sector = (h % 360) / 60;
    const secondary = chroma * (1 - Math.abs(sector % 2 - 1));
    const channels = [[chroma, secondary, 0], [secondary, chroma, 0], [0, chroma, secondary],
      [0, secondary, chroma], [secondary, 0, chroma], [chroma, 0, secondary]][Math.floor(sector)];
    return toHex(channels.map(channel => (channel + v - chroma) * 255));
  }

  function preferences(state, systemDark) {
    const color = state.themeColor === 'custom' || Object.hasOwn(palettes, state.themeColor) ? state.themeColor : defaultColor;
    const mode = modes.some(([value]) => value === state.theme) ? state.theme : 'light';
    const dark = mode === 'dark' || (mode === 'system' && systemDark);
    const resolved = color === 'custom' ? customPalette(hex(state.customThemeColor) ?? defaultCustom, dark) : { palette: palettes[color] };
    return { color, mode, dark, ...resolved };
  }

  return { palettes, modes, preferences, defaultCustom, hex, rgb, toHex, hsvFromHex, hexFromHsv, contrast };
})();
if (typeof module !== 'undefined') module.exports = StudyTheme;
