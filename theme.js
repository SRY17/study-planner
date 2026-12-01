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

  function preferences(state, systemDark) {
    const color = Object.hasOwn(palettes, state.themeColor) ? state.themeColor : defaultColor;
    const mode = modes.some(([value]) => value === state.theme) ? state.theme : 'light';
    const dark = mode === 'dark' || (mode === 'system' && systemDark);
    return { color, mode, dark, palette: palettes[color] };
  }

  return { palettes, modes, preferences };
})();
if (typeof module !== 'undefined') module.exports = StudyTheme;
