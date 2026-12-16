// Default systems. Everything can be changed in the launcher's Settings.
// args: {rom} = full path to the game file, {romdir} = its folder, {romname} = file name without extension (or title ID for Vita)
// ext special values: 'ps3-folder', 'ps4-folder', 'vita-folder' scan game folders instead of files; [] = add games manually.
module.exports = [
  // ---------- PlayStation ----------
  { id: 'ps1',  family: 'PlayStation', name: 'PlayStation',   label: 'PLAYSTATION',          color: '#8a8f98', ext: ['.cue', '.chd', '.pbp', '.m3u'], emu: 'DuckStation', args: '-batch -fullscreen "{rom}"', libretro: 'Sony - PlayStation' },
  { id: 'ps2',  family: 'PlayStation', name: 'PS2',           label: 'PLAYSTATION 2',        color: '#1d3f9a', ext: ['.iso', '.chd', '.cso'], emu: 'PCSX2', args: '-fullscreen -nogui "{rom}"', libretro: 'Sony - PlayStation 2' },
  { id: 'ps3',  family: 'PlayStation', name: 'PS3',           label: 'PLAYSTATION 3',        color: '#1f1f23', ext: ['ps3-folder'], emu: 'RPCS3', args: '--no-gui "{rom}"', libretro: 'Sony - PlayStation 3' },
  { id: 'ps4',  family: 'PlayStation', name: 'PS4',           label: 'PLAYSTATION 4',        color: '#00439c', ext: ['ps4-folder'], emu: 'shadPS4', args: '-g "{rom}"', libretro: '' },
  { id: 'ps5',  family: 'PlayStation', name: 'PS5',           label: 'PLAYSTATION 5',        color: '#e8e8ee', dark: true, ext: [], emu: '', args: '', libretro: '' },
  { id: 'psp',  family: 'PlayStation', name: 'PSP',           label: 'PLAYSTATION PORTABLE', color: '#2b2b2b', ext: ['.iso', '.cso', '.pbp'], emu: 'PPSSPP', args: '--fullscreen "{rom}"', libretro: 'Sony - PlayStation Portable' },
  { id: 'vita', family: 'PlayStation', name: 'PS Vita',       label: 'PS VITA',              color: '#0a1f5c', ext: ['vita-folder'], emu: 'Vita3K', args: '-r {romname}', libretro: 'Sony - PlayStation Vita' },

  // ---------- Nintendo home ----------
  { id: 'nes',      family: 'Nintendo', name: 'NES',          label: 'NINTENDO NES',         color: '#b0122b', ext: ['.nes'], emu: 'Mesen', args: '--fullscreen "{rom}"', libretro: 'Nintendo - Nintendo Entertainment System' },
  { id: 'snes',     family: 'Nintendo', name: 'SNES',         label: 'SUPER NINTENDO',       color: '#7b6fc4', ext: ['.sfc', '.smc'], emu: 'Snes9x', args: '-fullscreen "{rom}"', libretro: 'Nintendo - Super Nintendo Entertainment System' },
  { id: 'n64',      family: 'Nintendo', name: 'N64',          label: 'NINTENDO 64',          color: '#1f9a48', ext: ['.z64', '.n64', '.v64'], emu: 'simple64 / Project64', args: '"{rom}"', libretro: 'Nintendo - Nintendo 64' },
  { id: 'gamecube', family: 'Nintendo', name: 'GameCube',     label: 'NINTENDO GAMECUBE',    color: '#6a4fb6', ext: ['.iso', '.rvz', '.gcm', '.gcz', '.ciso'], emu: 'Dolphin', args: '-b -e "{rom}"', libretro: 'Nintendo - GameCube' },
  { id: 'wii',      family: 'Nintendo', name: 'Wii',          label: 'NINTENDO WII',         color: '#2aa7e0', ext: ['.wbfs', '.iso', '.rvz', '.wia', '.gcz', '.ciso', '.wad'], emu: 'Dolphin', args: '-b -e "{rom}"', libretro: 'Nintendo - Wii' },
  { id: 'wiiu',     family: 'Nintendo', name: 'Wii U',        label: 'NINTENDO WII U',       color: '#0096c8', ext: ['.wua', '.wud', '.wux', '.rpx'], emu: 'Cemu', args: '-f -g "{rom}"', libretro: 'Nintendo - Wii U' },
  { id: 'switch',   family: 'Nintendo', name: 'Switch',       label: 'NINTENDO SWITCH',      color: '#e60012', ext: ['.nsp', '.xci'], emu: 'Ryujinx / Eden', args: '"{rom}"', libretro: '' },
  { id: 'switch2',  family: 'Nintendo', name: 'Switch 2',     label: 'NINTENDO SWITCH 2',    color: '#c8001a', ext: [], emu: '', args: '', libretro: '' },
  // ---------- Nintendo handheld ----------
  { id: 'gb',       family: 'Nintendo', name: 'Game Boy',     label: 'GAME BOY',             color: '#7d8a3c', ext: ['.gb'], emu: 'mGBA', args: '-f "{rom}"', libretro: 'Nintendo - Game Boy' },
  { id: 'gbc',      family: 'Nintendo', name: 'Game Boy Color', label: 'GAME BOY COLOR',     color: '#d6336c', ext: ['.gbc'], emu: 'mGBA', args: '-f "{rom}"', libretro: 'Nintendo - Game Boy Color' },
  { id: 'gba',      family: 'Nintendo', name: 'Game Boy Advance', label: 'GAME BOY ADVANCE', color: '#5a3fa0', ext: ['.gba'], emu: 'mGBA', args: '-f "{rom}"', libretro: 'Nintendo - Game Boy Advance' },
  { id: 'vb',       family: 'Nintendo', name: 'Virtual Boy',  label: 'VIRTUAL BOY',          color: '#9b0d0d', ext: ['.vb', '.vboy'], emu: 'Mednafen', args: '"{rom}"', libretro: 'Nintendo - Virtual Boy' },
  { id: 'ds',       family: 'Nintendo', name: 'DS',           label: 'NINTENDO DS',          color: '#8c939b', ext: ['.nds'], emu: 'melonDS', args: '"{rom}"', libretro: 'Nintendo - Nintendo DS' },
  { id: '3ds',      family: 'Nintendo', name: '3DS',          label: 'NINTENDO 3DS',         color: '#d4202c', ext: ['.3ds', '.cci', '.cxi', '.3dsx'], emu: 'Azahar', args: '"{rom}"', libretro: 'Nintendo - Nintendo 3DS' },

  // ---------- Xbox ----------
  { id: 'xbox',     family: 'Xbox', name: 'Xbox',             label: 'XBOX',                 color: '#2e7d32', ext: ['.iso', '.xiso'], emu: 'xemu', args: '-full-screen -dvd_path "{rom}"', libretro: 'Microsoft - Xbox' },
  { id: 'xbox360',  family: 'Xbox', name: 'Xbox 360',         label: 'XBOX 360',             color: '#5cb85c', ext: ['.iso', '.xex', '.zar'], emu: 'Xenia Canary', args: '--fullscreen "{rom}"', libretro: 'Microsoft - Xbox 360' },
  { id: 'xboxone',  family: 'Xbox', name: 'Xbox One',         label: 'XBOX ONE',             color: '#107c10', ext: [], emu: '', args: '', libretro: '' },
  { id: 'xboxseries', family: 'Xbox', name: 'Xbox Series X|S', label: 'XBOX SERIES X|S',     color: '#0e5c0e', ext: [], emu: '', args: '', libretro: '' },
];
