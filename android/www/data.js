// Consoles Aero Launcher knows on Android
const SYSTEMS = [
  { id: 'ps1', name: 'PlayStation', label: 'PLAYSTATION', fam: 'PlayStation', color: '#8a8f98', photo: 'ps1', lr: 'Sony - PlayStation' },
  { id: 'ps2', name: 'PS2', label: 'PLAYSTATION 2', fam: 'PlayStation', color: '#1d3f9a', photo: 'ps2', lr: 'Sony - PlayStation 2' },
  { id: 'ps3', name: 'PS3', label: 'PLAYSTATION 3', fam: 'PlayStation', color: '#1f1f23', photo: 'ps3', lr: 'Sony - PlayStation 3' },
  { id: 'psp', name: 'PSP', label: 'PLAYSTATION PORTABLE', fam: 'PlayStation', color: '#2b2b2b', photo: 'psp', lr: 'Sony - PlayStation Portable' },
  { id: 'vita', name: 'PS Vita', label: 'PS VITA', fam: 'PlayStation', color: '#0a1f5c', photo: 'vita', lr: 'Sony - PlayStation Vita' },
  { id: 'nes', name: 'NES', label: 'NINTENDO NES', fam: 'Nintendo', color: '#b0122b', photo: 'nes', lr: 'Nintendo - Nintendo Entertainment System' },
  { id: 'snes', name: 'SNES', label: 'SUPER NINTENDO', fam: 'Nintendo', color: '#7b6fc4', photo: 'snes', lr: 'Nintendo - Super Nintendo Entertainment System' },
  { id: 'n64', name: 'N64', label: 'NINTENDO 64', fam: 'Nintendo', color: '#1f9a48', photo: 'n64', lr: 'Nintendo - Nintendo 64' },
  { id: 'gamecube', name: 'GameCube', label: 'NINTENDO GAMECUBE', fam: 'Nintendo', color: '#6a4fb6', photo: 'gamecube', lr: 'Nintendo - GameCube' },
  { id: 'wii', name: 'Wii', label: 'NINTENDO WII', fam: 'Nintendo', color: '#2aa7e0', photo: 'wii', lr: 'Nintendo - Wii' },
  { id: 'wiiu', name: 'Wii U', label: 'NINTENDO WII U', fam: 'Nintendo', color: '#0096c8', photo: 'wiiu', lr: 'Nintendo - Wii U' },
  { id: 'switch', name: 'Switch', label: 'NINTENDO SWITCH', fam: 'Nintendo', color: '#e60012', photo: 'switch', lr: '' },
  { id: 'gb', name: 'Game Boy', label: 'GAME BOY', fam: 'Nintendo', color: '#7d8a3c', photo: 'gb', lr: 'Nintendo - Game Boy' },
  { id: 'gbc', name: 'Game Boy Color', label: 'GAME BOY COLOR', fam: 'Nintendo', color: '#d6336c', photo: 'gbc', lr: 'Nintendo - Game Boy Color' },
  { id: 'gba', name: 'Game Boy Advance', label: 'GAME BOY ADVANCE', fam: 'Nintendo', color: '#5a3fa0', photo: 'gba', lr: 'Nintendo - Game Boy Advance' },
  { id: 'vb', name: 'Virtual Boy', label: 'VIRTUAL BOY', fam: 'Nintendo', color: '#9b0d0d', photo: 'vb', lr: 'Nintendo - Virtual Boy' },
  { id: 'ds', name: 'DS', label: 'NINTENDO DS', fam: 'Nintendo', color: '#8c939b', photo: 'ds', lr: 'Nintendo - Nintendo DS' },
  { id: '3ds', name: '3DS', label: 'NINTENDO 3DS', fam: 'Nintendo', color: '#d4202c', photo: '3ds', lr: 'Nintendo - Nintendo 3DS' },
  { id: 'xbox', name: 'Xbox', label: 'XBOX', fam: 'Xbox', color: '#2e7d32', photo: 'xbox', lr: 'Microsoft - Xbox' },
  { id: 'xbox360', name: 'Xbox 360', label: 'XBOX 360', fam: 'Xbox', color: '#5cb85c', photo: 'xbox360', lr: 'Microsoft - Xbox 360' },
  { id: 'md', name: 'Mega Drive', label: 'SEGA MEGA DRIVE', fam: 'Other', color: '#222', lr: 'Sega - Mega Drive - Genesis' },
  { id: 'sms', name: 'Master System', label: 'SEGA MASTER SYSTEM', fam: 'Other', color: '#333', lr: 'Sega - Master System - Mark III' },
  { id: 'gg', name: 'Game Gear', label: 'SEGA GAME GEAR', fam: 'Other', color: '#2b2b2b', lr: 'Sega - Game Gear' },
  { id: 'pce', name: 'PC Engine', label: 'PC ENGINE', fam: 'Other', color: '#c0392b', lr: 'NEC - PC Engine - TurboGrafx 16' },
  { id: 'ngp', name: 'Neo Geo Pocket', label: 'NEO GEO POCKET', fam: 'Other', color: '#444', lr: 'SNK - Neo Geo Pocket Color' },
  { id: 'ws', name: 'WonderSwan', label: 'WONDERSWAN', fam: 'Other', color: '#555', lr: 'Bandai - WonderSwan Color' },
  { id: 'atari2600', name: 'Atari 2600', label: 'ATARI 2600', fam: 'Other', color: '#7a4b1f', lr: 'Atari - 2600' },
];
const SYS = Object.fromEntries(SYSTEMS.map((s) => [s.id, s]));
// Emulators to suggest when none is installed for a console (Play Store / official sites)
const SUGGEST = {
  ps1: 'DuckStation', ps2: 'NetherSX2', psp: 'PPSSPP', gamecube: 'Dolphin', wii: 'Dolphin', switch: 'Eden', '3ds': 'Azahar', ds: 'melonDS or DraStic',
  nes: 'RetroArch', snes: 'RetroArch', n64: 'M64Plus FZ', gb: 'Pizza Boy GBC', gbc: 'Pizza Boy GBC', gba: 'Pizza Boy GBA', vita: 'Vita3K',
};
